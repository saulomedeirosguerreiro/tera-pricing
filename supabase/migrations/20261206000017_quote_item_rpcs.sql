-- Locks down quote_items writes behind two SECURITY DEFINER RPCs instead of direct INSERT/UPDATE.
--
-- Why: quote_items.cost_breakdown_snapshot carries the full per-unit cost/margin breakdown (the
-- same data operation_profiles already hides from `operator`). The RLS this table got in
-- 20261206000013 was "any member can insert/update freely" — fine for quantity/custom-total, but
-- it let a client write ANY cost_breakdown_snapshot it wanted, and let anyone (including
-- `operator`) read it straight off the base table. This migration:
--   1. extracts the per-quantity pricing formula already in calculate_quote_tiers() into a
--      private helper, _compute_quote_for_item(), that also returns the per-unit cost breakdown;
--   2. adds add_quote_item()/set_quote_item_total(), the only two ways to write quote_items now —
--      both run with the function owner's privilege, so an `operator` can price and add an item
--      without ever reading operation_profiles themselves;
--   3. restricts quote_items_select to owner/admin (it has the cost breakdown) and drops the
--      insert/update policies entirely;
--   4. adds quote_item_lines, a security_barrier view with every column except
--      cost_breakdown_snapshot, open to any org member — this is what the UI lists from,
--      regardless of role, so there is one read path instead of a per-role branch.

-- 1. Composite return type shared by the tiers RPC and the single-item helper.
create type quote_calc_result as (
  quantity numeric,
  price numeric,
  total numeric,
  retail numeric,
  per_plate integer,
  plates integer,
  hours numeric,
  days numeric,
  waste_pct numeric,
  warnings text[],
  errors text[],
  -- per-unit cost breakdown — never returned by calculate_quote_tiers(), only consumed by
  -- add_quote_item() for cost_breakdown_snapshot. See the "never expose" list in
  -- docs/04-motor-de-calculo.md.
  unit_cost numeric,
  material numeric,
  waste numeric,
  energy numeric,
  machine numeric,
  labor numeric,
  packaging numeric,
  failure numeric,
  taxes numeric,
  guard numeric,
  profit numeric
);

-- 2. Single-quantity twin of calculate_quote_tiers()'s per-iteration body (same formula, same
-- field names as src/lib/calc/quote.ts). Private: no grant to authenticated, callable only by
-- other SECURITY DEFINER functions in this file (and calculate_quote_tiers, rewritten below).
create or replace function _compute_quote_for_item(p_product_id uuid, p_quantity numeric)
returns quote_calc_result
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_product products;
  v_profile operation_profiles;
  v_filament product_filaments;

  v_k numeric;
  v_part_g numeric := 0;
  v_part_cost numeric := 0;
  v_waste_g numeric := 0;
  v_waste_cost numeric := 0;
  v_prep numeric;
  v_total_min numeric;
  v_swap_min numeric;
  v_unit_min numeric;
  v_warnings text[] := '{}';
  v_plate_labor_each numeric;

  v_q numeric;
  v_per integer;
  v_full integer;
  v_rest integer;
  v_plates_count integer;

  v_full_minutes numeric; v_full_grams numeric; v_full_material numeric; v_full_energy numeric; v_full_machine numeric;
  v_rest_minutes numeric := 0; v_rest_grams numeric := 0; v_rest_material numeric := 0; v_rest_energy numeric := 0; v_rest_machine numeric := 0;

  v_material numeric; v_waste numeric; v_energy numeric; v_machine numeric; v_plate_labor_total numeric;
  v_prod numeric; v_fail_rate numeric; v_failure numeric;
  v_labor numeric; v_packaging numeric; v_cost numeric; v_unit_cost numeric;
  v_deduct numeric; v_errors text[] := '{}'; v_cascade boolean; v_guard_u numeric; v_cost_guard numeric;
  v_denom numeric; v_gross numeric; v_raw numeric; v_price numeric; v_taxes_u numeric; v_profit_u numeric;
  v_hours numeric; v_grams numeric; v_waste_g_total numeric;
  v_result quote_calc_result;
begin
  select * into v_product from products where id = p_product_id;
  if v_product is null then
    raise exception 'product not found';
  end if;

  if not is_org_member(v_product.organization_id) then
    raise exception 'not a member of this organization';
  end if;

  select * into v_profile from operation_profiles where id = v_product.operation_profile_id;

  v_k := greatest(1, round(coalesce(v_product.units_in_slice, 1)));
  for v_filament in select * from product_filaments where product_id = p_product_id loop
    declare
      v_price_per_gram numeric := coalesce(v_filament.price_per_kg, v_profile.filament_price_kg) / 1000;
      v_pg numeric := (v_filament.model_grams + v_filament.support_grams) / v_k;
      v_wg numeric := v_filament.purge_grams + v_filament.tower_grams;
    begin
      v_part_g := v_part_g + v_pg;
      v_part_cost := v_part_cost + v_pg * v_price_per_gram;
      v_waste_g := v_waste_g + v_wg;
      v_waste_cost := v_waste_cost + v_wg * v_price_per_gram;
    end;
  end loop;

  v_prep := v_product.prep_time_minutes;
  v_total_min := v_product.slice_time_minutes;
  v_swap_min := coalesce(v_product.color_changes, 0) * v_profile.swap_seconds / 60;
  v_unit_min := (v_total_min - v_prep - v_swap_min) / v_k;
  if v_unit_min <= 0 then
    v_warnings := array_append(v_warnings, format(
      'O tempo das trocas (%s × %s s) passa do tempo total do fatiamento. Reduza o "tempo por troca" em Custos da operação. Por enquanto, as trocas foram ignoradas no tempo.',
      v_product.color_changes, v_profile.swap_seconds));
    v_swap_min := 0;
    v_unit_min := greatest(0, (v_total_min - v_prep) / v_k);
  end if;

  v_plate_labor_each := (v_profile.plate_setup_min / 60) * v_profile.labor_rate_hour;

  v_q := greatest(1, round(p_quantity));
  v_per := greatest(1, least(round(coalesce(v_product.max_per_plate, v_k)), v_q));
  v_full := floor(v_q / v_per);
  v_rest := v_q % v_per;
  v_plates_count := v_full + (case when v_rest > 0 then 1 else 0 end);

  v_full_minutes := v_prep + v_swap_min + v_per * v_unit_min;
  v_full_grams := v_per * v_part_g + v_waste_g;
  v_full_material := v_per * v_part_cost;
  v_full_energy := (v_full_minutes / 60) * v_profile.printer_watts / 1000 * v_profile.kwh_price;
  v_full_machine := (v_full_minutes / 60) *
    (v_profile.printer_price / greatest(1, v_profile.printer_life_hours) + v_profile.maintenance_hour);

  if v_rest > 0 then
    v_rest_minutes := v_prep + v_swap_min + v_rest * v_unit_min;
    v_rest_grams := v_rest * v_part_g + v_waste_g;
    v_rest_material := v_rest * v_part_cost;
    v_rest_energy := (v_rest_minutes / 60) * v_profile.printer_watts / 1000 * v_profile.kwh_price;
    v_rest_machine := (v_rest_minutes / 60) *
      (v_profile.printer_price / greatest(1, v_profile.printer_life_hours) + v_profile.maintenance_hour);
  else
    v_rest_minutes := 0; v_rest_grams := 0; v_rest_material := 0; v_rest_energy := 0; v_rest_machine := 0;
  end if;

  v_material := v_full * v_full_material + v_rest_material;
  v_waste := v_plates_count * v_waste_cost;
  v_energy := v_full * v_full_energy + v_rest_energy;
  v_machine := v_full * v_full_machine + v_rest_machine;
  v_plate_labor_total := v_plates_count * v_plate_labor_each;

  v_prod := v_material + v_waste + v_energy + v_machine + v_plate_labor_total;
  v_fail_rate := least(0.9, greatest(0, v_profile.fail_rate_pct / 100));
  v_failure := v_prod * v_fail_rate / (1 - v_fail_rate);

  v_labor := v_plate_labor_total
    + (v_q * v_product.post_processing_min / 60) * v_profile.labor_rate_hour
    + (v_profile.order_setup_min / 60) * v_profile.labor_rate_hour;
  v_packaging := v_q * v_product.packaging_cost;
  v_cost := v_material + v_waste + v_energy + v_machine + v_labor + v_packaging + v_failure;
  v_unit_cost := v_cost / v_q;

  v_deduct := (v_profile.tax_pct + v_profile.fees_pct + v_profile.commission_pct) / 100;
  v_cascade := v_profile.price_mode is distinct from 'margin';
  v_guard_u := case when v_cascade then v_unit_cost * v_profile.guard_pct / 100 else 0 end;
  v_cost_guard := v_unit_cost + v_guard_u;

  if v_cascade then
    v_gross := v_cost_guard * (1 + v_profile.profit_pct / 100);
    if v_profile.tax_on_top = 'yes' and 1 - v_deduct <= 0.01 then
      v_errors := array_append(v_errors, 'Impostos + taxas + comissão somam 100% ou mais do preço. Reduza algum deles.');
    end if;
    v_raw := case
      when v_profile.tax_on_top = 'yes' then (case when 1 - v_deduct > 0.01 then v_gross / (1 - v_deduct) else null end)
      else v_gross
    end;
  else
    v_denom := 1 - v_deduct - v_profile.margin_pct / 100;
    if v_denom <= 0.01 then
      v_errors := array_append(v_errors, 'Impostos + taxas + margem somam 100% ou mais do preço. Reduza algum deles.');
    end if;
    v_raw := case when v_denom > 0.01 then v_unit_cost / v_denom else null end;
  end if;

  v_price := case
    when v_raw is null then null
    when v_profile.round_step = 0 then v_raw
    else ceil(v_raw / v_profile.round_step - 1e-9) * v_profile.round_step
  end;

  v_taxes_u := coalesce(v_price, 0) * v_deduct;
  v_profit_u := coalesce(v_price, 0) - v_cost_guard - v_taxes_u;
  if v_cascade and v_price is not null and v_profit_u < 0 then
    v_errors := array_append(v_errors, 'Os impostos são maiores que o lucro. Aumente o lucro ou some os impostos ao preço.');
  end if;

  v_hours := (v_full * v_full_minutes + v_rest_minutes) / 60;
  v_grams := v_full * v_full_grams + v_rest_grams;
  v_waste_g_total := v_plates_count * v_waste_g;

  v_result.quantity := v_q;
  v_result.price := v_price;
  v_result.total := case when v_price is null then null else v_price * v_q end;
  v_result.retail := case when v_price is null then null else ceil(v_price * v_profile.reseller_markup - 1e-9) end;
  v_result.per_plate := v_per;
  v_result.plates := v_plates_count;
  v_result.hours := v_hours;
  v_result.days := v_hours / (greatest(1, v_profile.machines) * greatest(1, v_profile.hours_per_day));
  v_result.waste_pct := case when v_grams = 0 then 0 else v_waste_g_total / v_grams end;
  v_result.warnings := v_warnings;
  v_result.errors := v_errors;
  v_result.unit_cost := v_unit_cost;
  v_result.material := v_material / v_q;
  v_result.waste := v_waste / v_q;
  v_result.energy := v_energy / v_q;
  v_result.machine := v_machine / v_q;
  v_result.labor := v_labor / v_q;
  v_result.packaging := v_packaging / v_q;
  v_result.failure := v_failure / v_q;
  v_result.taxes := v_taxes_u;
  v_result.guard := v_guard_u;
  v_result.profit := v_profit_u;
  return v_result;
end;
$$;

comment on function _compute_quote_for_item(uuid, numeric) is
  'Private: single-quantity twin of calculate_quote_tiers(), also returning the per-unit cost breakdown. Only add_quote_item() and calculate_quote_tiers() call it — never granted to authenticated directly.';

-- 3. calculate_quote_tiers() rewritten to call the shared helper instead of duplicating the
-- formula; still only ever projects the safe columns.
create or replace function calculate_quote_tiers(p_product_id uuid, p_quantities integer[])
returns table (
  quantity integer,
  price numeric,
  total numeric,
  retail numeric,
  per_plate integer,
  plates integer,
  hours numeric,
  days numeric,
  waste_pct numeric,
  warnings text[],
  errors text[]
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_raw_q integer;
  v_r quote_calc_result;
begin
  foreach v_raw_q in array p_quantities loop
    v_r := _compute_quote_for_item(p_product_id, v_raw_q);
    quantity := v_raw_q;
    price := v_r.price;
    total := v_r.total;
    retail := v_r.retail;
    per_plate := v_r.per_plate;
    plates := v_r.plates;
    hours := v_r.hours;
    days := v_r.days;
    waste_pct := v_r.waste_pct;
    warnings := v_r.warnings;
    errors := v_r.errors;
    return next;
  end loop;
end;
$$;

comment on function calculate_quote_tiers(uuid, integer[]) is
  'Operator-safe pricing: delegates to _compute_quote_for_item() and returns only price/total/retail/timing per quantity — never cost or margin fields. See docs/04-motor-de-calculo.md.';

-- 4. add_quote_item(): the only way to insert a quote_items row. Works for every role, including
-- operator, because the cost data is read inside this SECURITY DEFINER function, not by the
-- caller. p_custom_total overrides the suggested total (same semantics as the original sketch's
-- editable "Total do item" field) — unit_price_snapshot is derived from it, not the other way
-- round, matching index.html's quoteData(): price = total/qty.
create or replace function add_quote_item(
  p_quote_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_custom_total numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_quote quotes;
  v_product products;
  v_result quote_calc_result;
  v_total numeric;
  v_unit_price numeric;
  v_is_custom boolean;
  v_item_id uuid;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'quantity must be greater than zero';
  end if;

  select * into v_quote from quotes where id = p_quote_id;
  if v_quote is null then
    raise exception 'quote not found';
  end if;
  if not is_org_member(v_quote.organization_id) then
    raise exception 'not a member of this organization';
  end if;

  select * into v_product from products
    where id = p_product_id and organization_id = v_quote.organization_id;
  if v_product is null then
    raise exception 'product not found in this organization';
  end if;

  v_result := _compute_quote_for_item(p_product_id, p_quantity);
  if v_result.price is null then
    raise exception 'cannot price this product: %', array_to_string(v_result.errors, '; ');
  end if;

  v_is_custom := p_custom_total is not null;
  v_total := coalesce(p_custom_total, v_result.total);
  v_unit_price := v_total / v_result.quantity;

  insert into quote_items (
    quote_id, product_id, product_name_snapshot, quantity,
    unit_price_snapshot, total_snapshot, is_custom_total, suggested_total_snapshot,
    cost_breakdown_snapshot
  ) values (
    p_quote_id, p_product_id, v_product.name, v_result.quantity,
    v_unit_price, v_total, v_is_custom, v_result.total,
    jsonb_build_object(
      'unit_cost', v_result.unit_cost,
      'material', v_result.material,
      'waste', v_result.waste,
      'energy', v_result.energy,
      'machine', v_result.machine,
      'labor', v_result.labor,
      'packaging', v_result.packaging,
      'failure', v_result.failure,
      'taxes', v_result.taxes,
      'guard', v_result.guard,
      'profit', v_result.profit,
      'warnings', to_jsonb(v_result.warnings),
      'errors', to_jsonb(v_result.errors)
    )
  ) returning id into v_item_id;

  return v_item_id;
end;
$$;

comment on function add_quote_item(uuid, uuid, numeric, numeric) is
  'Only way to create a quote_items row. Prices the product via _compute_quote_for_item() (SECURITY DEFINER), so operator can add items without reading operation_profiles. See docs/05-orcamentos.md.';

-- 5. set_quote_item_total(): the only way to update a quote_items row — either sets a custom
-- total or (p_custom_total = null) reverts to the suggested total already stored at insert time.
-- Never touches cost_breakdown_snapshot/suggested_total_snapshot.
create or replace function set_quote_item_total(p_item_id uuid, p_custom_total numeric)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_item quote_items;
  v_org_id uuid;
  v_total numeric;
begin
  select qi.* into v_item from quote_items qi where qi.id = p_item_id;
  if v_item is null then
    raise exception 'quote item not found';
  end if;
  select q.organization_id into v_org_id from quotes q where q.id = v_item.quote_id;
  if not is_org_member(v_org_id) then
    raise exception 'not a member of this organization';
  end if;
  if p_custom_total is not null and p_custom_total < 0 then
    raise exception 'total must not be negative';
  end if;

  v_total := coalesce(p_custom_total, v_item.suggested_total_snapshot);

  update quote_items set
    total_snapshot = v_total,
    unit_price_snapshot = v_total / quantity,
    is_custom_total = (p_custom_total is not null)
  where id = p_item_id;
end;
$$;

comment on function set_quote_item_total(uuid, numeric) is
  'Only way to update a quote_items row. null reverts to the suggested total (the original sketch''s "↺" button); never touches cost_breakdown_snapshot.';

-- 6. Tighten quote_items RLS: no more direct insert/update, select restricted to owner/admin
-- (it still has cost_breakdown_snapshot). quote_items_delete is unchanged (any member of the
-- quote's organization may remove a line item).
drop policy if exists quote_items_insert on quote_items;
drop policy if exists quote_items_update on quote_items;
drop policy if exists quote_items_select on quote_items;

create policy quote_items_select on quote_items
  for select using (
    exists (
      select 1 from quotes q
      where q.id = quote_items.quote_id and is_org_member(q.organization_id, array['owner', 'admin'])
    )
  );

-- 7. quote_item_lines: every quote_items column except cost_breakdown_snapshot, open to any
-- member of the quote's organization. This is what the app lists and renders from — one read
-- path for every role, instead of branching the UI on role the way the product simulator does.
create view quote_item_lines
  with (security_barrier = true)
  as
  select
    qi.id, qi.quote_id, qi.product_id, qi.product_name_snapshot, qi.quantity,
    qi.unit_price_snapshot, qi.total_snapshot, qi.is_custom_total, qi.suggested_total_snapshot,
    qi.created_at
  from quote_items qi
  join quotes q on q.id = qi.quote_id
  where is_org_member(q.organization_id);

comment on view quote_item_lines is
  'quote_items without cost_breakdown_snapshot, for any org member to read regardless of role. See docs/05-orcamentos.md.';

grant select on quote_item_lines to authenticated;
