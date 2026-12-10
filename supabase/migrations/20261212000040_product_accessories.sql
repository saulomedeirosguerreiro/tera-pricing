-- Acessórios/embalagens: produtos do catálogo que não são impressos. Têm só um preço de venda
-- fixo — sem filamento, sem tempo de fatiamento, sem modelo de operação e sem custo. No orçamento
-- entram pelo mesmo add_quote_item(), com preço fixo × quantidade, e ficam fora da margem (o
-- snapshot de custo fica '{}', como nos itens do orçamento rápido).

-- 1. products: tipo, preço de venda e modelo de operação opcional.
alter table products
  add column kind text not null default 'print' check (kind in ('print', 'accessory')),
  add column sale_price numeric check (sale_price is null or sale_price >= 0);

-- Um acessório não usa modelo de operação. Guardar um modelo "escondido" nele bloquearia a
-- exclusão desse modelo (FK ON DELETE RESTRICT) sem que o usuário entendesse o motivo.
alter table products alter column operation_profile_id drop not null;

alter table products
  add constraint products_print_has_profile
    check (kind = 'accessory' or operation_profile_id is not null),
  add constraint products_accessory_has_price
    check (kind = 'print' or sale_price is not null);

comment on column products.kind is
  '''print'' = peça impressa, precificada pelo motor de cálculo. ''accessory'' = acessório/embalagem comprado pronto, vendido pelo sale_price fixo.';
comment on column products.sale_price is
  'R$ por unidade. Só para kind = ''accessory''; NULL nos produtos impressos (o preço deles vem do motor).';
comment on table products is
  'Produto do catálogo. Impresso (kind = ''print'') sempre tem operation_profile (ON DELETE RESTRICT: o app reatribui os produtos antes de excluir um modelo). Acessório (kind = ''accessory'') não tem modelo: usa sale_price.';

-- 2. _compute_quote_for_item(): acessório sai cedo com o preço fixo. O caminho do produto
-- impresso é idêntico ao da migration 20261208000030.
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

  -- Acessório/embalagem: preço de venda fixo, sem produção. Os campos de custo ficam NULL de
  -- propósito — não há custo cadastrado, então nada de margem pode ser derivado desta linha.
  if v_product.kind = 'accessory' then
    v_q := greatest(1, round(p_quantity));
    v_result.quantity := v_q;
    v_result.price := v_product.sale_price;
    v_result.total := v_product.sale_price * v_q;
    v_result.retail := null;
    v_result.hours := 0;
    v_result.days := 0;
    v_result.waste_pct := 0;
    v_result.warnings := '{}';
    v_result.errors := '{}';
    return v_result;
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

-- create or replace preserva os privilégios, mas o helper é SECURITY DEFINER e devolve custo:
-- repetir o revoke aqui garante que ele nunca fique exposto (lição de docs/05-orcamentos.md).
revoke all on function _compute_quote_for_item(uuid, numeric) from public, anon, authenticated;

comment on function _compute_quote_for_item(uuid, numeric) is
  'Private: single-quantity twin of calculate_quote_tiers(), also returning the per-unit cost breakdown. Accessories (products.kind = ''accessory'') short-circuit to their fixed sale_price with NULL cost fields. Only add_quote_item() and calculate_quote_tiers() call it — never granted to authenticated directly.';

-- 3. add_quote_item(): acessório grava cost_breakdown_snapshot = '{}'. Sem a chave unit_cost a
-- linha fica fora da margem no dashboard e no resumo do orçamento, em vez de contar como 100% lucro.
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
  v_snapshot jsonb;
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

  v_snapshot := case
    when v_product.kind = 'accessory' then '{}'::jsonb
    else jsonb_build_object(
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
  end;

  insert into quote_items (
    quote_id, product_id, product_name_snapshot, quantity,
    unit_price_snapshot, total_snapshot, is_custom_total, suggested_total_snapshot,
    cost_breakdown_snapshot
  ) values (
    p_quote_id, p_product_id, v_product.name, v_result.quantity,
    v_unit_price, v_total, v_is_custom, v_result.total,
    v_snapshot
  ) returning id into v_item_id;

  return v_item_id;
end;
$$;
