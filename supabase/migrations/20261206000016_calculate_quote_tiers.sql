-- calculate_quote_tiers: server-side twin of src/lib/calc/quote.ts (the TypeScript port of
-- Calc.quote from the original sketch). Exists because `operator` cannot read operation_profiles
-- (cost/margin data, owner/admin-only per RLS) but still needs to see the suggested price and B2B
-- tiers table for a product — something has to run the pricing formula with access to the cost
-- data and hand back only the safe, derived numbers. SECURITY DEFINER reads operation_profiles
-- and product_filaments across RLS; is_org_member() is checked explicitly first so this can never
-- leak another organization's product.
--
-- Only ever returns: quantity, price, total, retail, per_plate, plates, hours, days, waste_pct,
-- warnings, errors. Never unit_cost, break_even, the per-unit cost breakdown ("parts"), guard,
-- profit, profit_pct, profit_on_cost or cost_guard — those reveal cost or margin, the exact thing
-- RLS already blocks on operation_profiles. If this function's result set ever grows a column,
-- check docs/04-motor-de-calculo.md's "never expose" list before adding it.
--
-- A NaN in the TypeScript engine (e.g. taxes+fees+margin >= 100%, surfaced via `errors`) maps to
-- SQL NULL here for `price`/`total`/`retail` (Postgres numeric has no NaN) — the UI already
-- renders "—" for a non-finite price, so NULL is handled the same way.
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

  v_raw_q integer;
  v_q integer;
  v_per integer;
  v_full integer;
  v_rest integer;
  v_plates_count integer;

  -- Plate shape at n = per ("full" plates, all identical) and n = rest (the one partial plate,
  -- if any) — computed once per distinct n instead of looping per individual plate, since every
  -- "full" plate is mathematically identical (same simplification the TS engine's plate() calls
  -- would otherwise just repeat `full` times).
  v_full_minutes numeric; v_full_grams numeric; v_full_material numeric; v_full_energy numeric; v_full_machine numeric;
  v_rest_minutes numeric := 0; v_rest_grams numeric := 0; v_rest_material numeric := 0; v_rest_energy numeric := 0; v_rest_machine numeric := 0;

  v_material numeric; v_waste numeric; v_energy numeric; v_machine numeric; v_plate_labor_total numeric;
  v_prod numeric; v_fail_rate numeric; v_failure numeric;
  v_labor numeric; v_packaging numeric; v_cost numeric; v_unit_cost numeric;
  v_deduct numeric; v_errors text[]; v_cascade boolean; v_guard_u numeric; v_cost_guard numeric;
  v_denom numeric; v_gross numeric; v_raw numeric; v_price numeric; v_taxes_u numeric; v_profit_u numeric;
  v_hours numeric; v_grams numeric; v_waste_g_total numeric;
begin
  select * into v_product from products where id = p_product_id;
  if v_product is null then
    raise exception 'product not found';
  end if;

  if not is_org_member(v_product.organization_id) then
    raise exception 'not a member of this organization';
  end if;

  select * into v_profile from operation_profiles where id = v_product.operation_profile_id;

  -- base(): accumulate per-unit part grams/cost and per-plate waste grams/cost across filaments.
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

  foreach v_raw_q in array p_quantities loop
    v_errors := '{}';
    v_q := greatest(1, round(v_raw_q));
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

    quantity := v_q;
    price := v_price;
    total := case when v_price is null then null else v_price * v_q end;
    retail := case when v_price is null then null else ceil(v_price * v_profile.reseller_markup - 1e-9) end;
    per_plate := v_per;
    plates := v_plates_count;
    hours := v_hours;
    days := v_hours / (greatest(1, v_profile.machines) * greatest(1, v_profile.hours_per_day));
    waste_pct := case when v_grams = 0 then 0 else v_waste_g_total / v_grams end;
    warnings := v_warnings;
    errors := v_errors;
    return next;
  end loop;
end;
$$;

comment on function calculate_quote_tiers(uuid, integer[]) is
  'Operator-safe pricing: runs the same formula as src/lib/calc/quote.ts server-side (with access to operation_profiles cost data) and returns only price/total/retail/timing per quantity — never cost or margin fields. See docs/04-motor-de-calculo.md.';
