-- Orçamento/pedido rápido (⚡): documentos cujos itens são digitados na hora — nome, preço por
-- unidade, quantidade e imagem opcional — sem produto do catálogo e sem o motor de preço.
--
-- Additive only, so the current app keeps working before the front-end ships:
--   1. quotes.is_quick marks the document mode (existing rows = standard);
--   2. quote_items.image_path holds a quick item's own picture (catalog items keep using
--      products.image_path); product_id stays null for quick items, as it already is for deleted
--      products;
--   3. quote_item_lines gains image_path (appended — a view can only grow at the end);
--   4. add_quick_quote_item() is the only way to insert a quick item, mirroring add_quote_item():
--      quote_items has no insert policy since 20261206000017.
-- A quick item has no cost data: cost_breakdown_snapshot stays '{}', so dashboard margin (which
-- skips lines without unit_cost) is never inflated by it.

alter table quotes add column is_quick boolean not null default false;

comment on column quotes.is_quick is
  'Orçamento/pedido rápido: items are typed in (name, unit price, quantity, optional image) via add_quick_quote_item() instead of priced from catalog products.';

alter table quote_items add column image_path text;

comment on column quote_items.image_path is
  'Optional picture of a quick item, in org-assets under <organization_id>/quote-items/. Null for catalog items (they use products.image_path).';

create or replace view quote_item_lines
  with (security_barrier = true)
  as
  select
    qi.id, qi.quote_id, qi.product_id, qi.product_name_snapshot, qi.quantity,
    qi.unit_price_snapshot, qi.total_snapshot, qi.is_custom_total, qi.suggested_total_snapshot,
    qi.created_at, qi.image_path
  from quote_items qi
  join quotes q on q.id = qi.quote_id
  where is_org_member(q.organization_id);

grant select on quote_item_lines to authenticated;

create or replace function add_quick_quote_item(
  p_quote_id uuid,
  p_name text,
  p_unit_price numeric,
  p_quantity numeric default 1,
  p_image_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_quote quotes;
  v_name text := trim(coalesce(p_name, ''));
  v_total numeric;
  v_item_id uuid;
begin
  if v_name = '' then
    raise exception 'item name is required';
  end if;
  if p_unit_price is null or p_unit_price < 0 then
    raise exception 'unit price must not be negative';
  end if;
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
  if not v_quote.is_quick then
    raise exception 'quick items can only be added to a quick quote';
  end if;
  if p_image_path is not null
     and p_image_path not like v_quote.organization_id::text || '/quote-items/%' then
    raise exception 'invalid image path';
  end if;

  v_total := round(p_unit_price * p_quantity, 2);

  insert into quote_items (
    quote_id, product_id, product_name_snapshot, quantity,
    unit_price_snapshot, total_snapshot, is_custom_total, suggested_total_snapshot,
    cost_breakdown_snapshot, image_path
  ) values (
    p_quote_id, null, v_name, p_quantity,
    p_unit_price, v_total, false, v_total,
    '{}'::jsonb, p_image_path
  ) returning id into v_item_id;

  return v_item_id;
end;
$$;

comment on function add_quick_quote_item(uuid, text, numeric, numeric, text) is
  'Only way to create a quick quote item (quotes.is_quick): typed name/unit price/quantity, total = round(price × qty, 2), no product and no cost breakdown. set_quote_item_total() and the existing delete policy still apply.';

revoke all on function add_quick_quote_item(uuid, text, numeric, numeric, text) from public, anon;
grant execute on function add_quick_quote_item(uuid, text, numeric, numeric, text) to authenticated;
