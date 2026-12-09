-- Removes plate-batching from the pricing formula: every unit is now priced on its own (no
-- sharing of purge/tower waste or setup time across a "mesa"), so the per-unit price is constant
-- regardless of order quantity — quantity only scales the total and the lead-time estimate.
-- Twin of the src/lib/calc/base.ts + src/lib/calc/quote.ts rewrite; see that commit for the
-- TypeScript side of this same change.

-- 1. quote_calc_result loses the per-plate fields; nothing else about its shape changes.
alter type quote_calc_result drop attribute per_plate;
alter type quote_calc_result drop attribute plates;

-- 2. _compute_quote_for_item(): no more plate split. The per-unit cost (material/waste/energy/
-- machine/labor/packaging/failure) is computed once and is quantity-independent; `p_quantity`
-- only scales total/hours/days.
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

  v_part_g numeric := 0;
  v_part_cost numeric := 0;
  v_waste_g numeric := 0;
  v_waste_cost numeric := 0;
  v_prep numeric;
  v_total_min numeric;
  v_swap_min numeric;
  v_unit_min numeric;
  v_warnings text[] := '{}';

  v_minutes numeric;
  v_hours_unit numeric;
  v_q numeric;

  v_material numeric; v_waste numeric; v_energy numeric; v_machine numeric; v_labor numeric; v_packaging numeric;
  v_prod numeric; v_fail_rate numeric; v_failure numeric; v_unit_cost numeric;
  v_deduct numeric; v_errors text[] := '{}'; v_cascade boolean; v_guard_u numeric; v_cost_guard numeric;
  v_denom numeric; v_gross numeric; v_raw numeric; v_price numeric; v_taxes_u numeric; v_profit_u numeric;
  v_grams numeric;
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

  -- Every unit is printed on its own: material/waste/time are each unit's own full amount.
  for v_filament in select * from product_filaments where product_id = p_product_id loop
    declare
      v_price_per_gram numeric := coalesce(v_filament.price_per_kg, v_profile.filament_price_kg) / 1000;
      v_pg numeric := v_filament.model_grams + v_filament.support_grams;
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
  v_unit_min := v_total_min - v_prep - v_swap_min;
  if v_unit_min <= 0 then
    v_warnings := array_append(v_warnings, format(
      'O tempo das trocas (%s × %s s) passa do tempo total do fatiamento. Reduza o "tempo por troca" em Custos da operação. Por enquanto, as trocas foram ignoradas no tempo.',
      v_product.color_changes, v_profile.swap_seconds));
    v_swap_min := 0;
    v_unit_min := greatest(0, v_total_min - v_prep);
  end if;

  v_minutes := v_prep + v_swap_min + v_unit_min;
  v_hours_unit := v_minutes / 60;

  v_material := v_part_cost;
  v_waste := v_waste_cost;
  v_energy := v_hours_unit * v_profile.printer_watts / 1000 * v_profile.kwh_price;
  v_machine := v_hours_unit *
    (v_profile.printer_price / greatest(1, v_profile.printer_life_hours) + v_profile.maintenance_hour);
  v_labor := (v_profile.plate_setup_min + v_profile.order_setup_min + v_product.post_processing_min) / 60
    * v_profile.labor_rate_hour;
  v_packaging := v_product.packaging_cost;

  v_prod := v_material + v_waste + v_energy + v_machine + v_labor;
  v_fail_rate := least(0.9, greatest(0, v_profile.fail_rate_pct / 100));
  v_failure := v_prod * v_fail_rate / (1 - v_fail_rate);

  v_unit_cost := v_material + v_waste + v_energy + v_machine + v_labor + v_packaging + v_failure;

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

  v_q := greatest(1, round(p_quantity));
  v_grams := v_part_g + v_waste_g;

  v_result.quantity := v_q;
  v_result.price := v_price;
  v_result.total := case when v_price is null then null else v_price * v_q end;
  v_result.retail := case when v_price is null then null else ceil(v_price * v_profile.reseller_markup - 1e-9) end;
  v_result.hours := v_hours_unit * v_q;
  v_result.days := (v_hours_unit * v_q) / (greatest(1, v_profile.machines) * greatest(1, v_profile.hours_per_day));
  v_result.waste_pct := case when v_grams = 0 then 0 else v_waste_g / v_grams end;
  v_result.warnings := v_warnings;
  v_result.errors := v_errors;
  v_result.unit_cost := v_unit_cost;
  v_result.material := v_material;
  v_result.waste := v_waste;
  v_result.energy := v_energy;
  v_result.machine := v_machine;
  v_result.labor := v_labor;
  v_result.packaging := v_packaging;
  v_result.failure := v_failure;
  v_result.taxes := v_taxes_u;
  v_result.guard := v_guard_u;
  v_result.profit := v_profit_u;
  return v_result;
end;
$$;

comment on function _compute_quote_for_item(uuid, numeric) is
  'Private: single-quantity twin of calculate_quote_tiers(), also returning the per-unit cost breakdown. No more plate-batching — the per-unit cost is constant regardless of quantity. Only add_quote_item() and calculate_quote_tiers() call it — never granted to authenticated directly.';

-- 3. calculate_quote_tiers(): same delegation as before, just projecting the (now smaller) safe
-- column set. Postgres can't CREATE OR REPLACE a function into a different RETURNS TABLE shape,
-- so the old one is dropped first.
drop function if exists calculate_quote_tiers(uuid, integer[]);

create function calculate_quote_tiers(p_product_id uuid, p_quantities integer[])
returns table (
  quantity integer,
  price numeric,
  total numeric,
  retail numeric,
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
  'Operator-safe pricing: delegates to _compute_quote_for_item() and returns only price/total/retail/timing per quantity — never cost or margin fields. No more plate-batching: price is constant regardless of quantity. See docs/04-motor-de-calculo.md.';
