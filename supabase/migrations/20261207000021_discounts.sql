-- Descontos: per item (on the unit price) and per document (on items + 3D modeling), each either
-- a percentage ('percent', 0–100) or a fixed amount in R$ ('amount').
--
-- Additive only, so the app currently in production keeps working before the front-end ships:
--   1. quote_items.list_total_snapshot is the line total BEFORE the item discount (the suggested or
--      typed-in total). total_snapshot stays the line's final value — now after the discount — so
--      every reader (list, dashboard, margin, PDF, WhatsApp, customers) already gets it right.
--      A trigger fills list_total_snapshot on insert, so add_quote_item()/add_quick_quote_item()
--      need no change.
--   2. quote_items.discount_kind/discount_value: the item discount. 'amount' is per unit.
--   3. quotes.discount_kind/discount_value: the document discount, saved with the header form
--      (quotes already allows direct updates by members). Applied on the client, in
--      src/lib/quotes/totals.ts, like the modeling total.
--   4. set_quote_item_discount() is the only way to set an item discount (quote_items has no update
--      policy since 20261206000017); set_quote_item_total() now keeps the discount applied.
--   5. quote_item_lines gains the three new item columns (appended at the end).

-- 1–2. quote_items -------------------------------------------------------------------------------
alter table quote_items add column list_total_snapshot numeric;
update quote_items set list_total_snapshot = total_snapshot;
alter table quote_items
  alter column list_total_snapshot set not null,
  add constraint quote_items_list_total_nonneg check (list_total_snapshot >= 0);

alter table quote_items
  add column discount_kind text,
  add column discount_value numeric,
  add constraint quote_items_discount_kind_valid check (discount_kind in ('percent', 'amount')),
  add constraint quote_items_discount_value_nonneg check (discount_value >= 0),
  add constraint quote_items_discount_pair check ((discount_kind is null) = (discount_value is null)),
  add constraint quote_items_discount_percent_max
    check (discount_kind is distinct from 'percent' or discount_value <= 100);

comment on column quote_items.list_total_snapshot is
  'Line total before the item discount (suggested or typed-in total). total_snapshot = this minus the discount.';
comment on column quote_items.discount_kind is
  'Item discount: percent (of the unit price) or amount (R$ per unit). Null = no discount.';

create or replace function _quote_items_fill_list_total()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.list_total_snapshot := coalesce(new.list_total_snapshot, new.total_snapshot);
  return new;
end;
$$;

create trigger trg_quote_items_fill_list_total
  before insert on quote_items
  for each row execute function _quote_items_fill_list_total();

-- 3. quotes --------------------------------------------------------------------------------------
alter table quotes
  add column discount_kind text,
  add column discount_value numeric,
  add constraint quotes_discount_kind_valid check (discount_kind in ('percent', 'amount')),
  add constraint quotes_discount_value_nonneg check (discount_value >= 0),
  add constraint quotes_discount_pair check ((discount_kind is null) = (discount_value is null)),
  add constraint quotes_discount_percent_max
    check (discount_kind is distinct from 'percent' or discount_value <= 100);

comment on column quotes.discount_kind is
  'Document discount on items + 3D modeling: percent or amount (R$, capped at the subtotal). Applied client-side by quoteTotal().';

-- 4. Item discount math + RPCs -------------------------------------------------------------------
create or replace function _apply_item_discount(
  p_list_total numeric, p_quantity numeric, p_kind text, p_value numeric
)
returns numeric
language sql
immutable
set search_path = pg_catalog, public
as $$
  select greatest(0, round(case
    when p_kind = 'percent' then p_list_total * (1 - p_value / 100)
    when p_kind = 'amount' then p_list_total - p_value * p_quantity
    else p_list_total
  end, 2));
$$;

revoke all on function _apply_item_discount(numeric, numeric, text, numeric) from public, anon, authenticated;

create or replace function set_quote_item_discount(p_item_id uuid, p_kind text, p_value numeric)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_item quote_items;
  v_org_id uuid;
begin
  select qi.* into v_item from quote_items qi where qi.id = p_item_id;
  if v_item is null then
    raise exception 'quote item not found';
  end if;
  select q.organization_id into v_org_id from quotes q where q.id = v_item.quote_id;
  if not is_org_member(v_org_id) then
    raise exception 'not a member of this organization';
  end if;

  if p_kind is null then
    update quote_items set
      discount_kind = null,
      discount_value = null,
      total_snapshot = list_total_snapshot
    where id = p_item_id;
    return;
  end if;

  if p_kind not in ('percent', 'amount') then
    raise exception 'invalid discount kind';
  end if;
  if p_value is null or p_value < 0 then
    raise exception 'discount must not be negative';
  end if;
  if p_kind = 'percent' and p_value > 100 then
    raise exception 'discount must not exceed 100%%';
  end if;
  if p_kind = 'amount' and p_value * v_item.quantity > v_item.list_total_snapshot + 0.005 then
    raise exception 'discount must not exceed the unit price';
  end if;

  update quote_items set
    discount_kind = p_kind,
    discount_value = p_value,
    total_snapshot = _apply_item_discount(list_total_snapshot, quantity, p_kind, p_value)
  where id = p_item_id;
end;
$$;

comment on function set_quote_item_discount(uuid, text, numeric) is
  'Sets (or, with p_kind null, removes) an item discount: percent of the unit price or R$ per unit. Recomputes total_snapshot from list_total_snapshot.';

revoke all on function set_quote_item_discount(uuid, text, numeric) from public, anon;
grant execute on function set_quote_item_discount(uuid, text, numeric) to authenticated;

-- set_quote_item_total(): the typed/suggested total becomes the list total; the item discount, if
-- any, stays applied on top of it (an 'amount' larger than the new unit price floors at 0).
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
    list_total_snapshot = v_total,
    unit_price_snapshot = v_total / quantity,
    total_snapshot = _apply_item_discount(v_total, quantity, discount_kind, discount_value),
    is_custom_total = (p_custom_total is not null)
  where id = p_item_id;
end;
$$;

comment on function set_quote_item_total(uuid, numeric) is
  'Sets a custom list total for a quote item, or (null) reverts to the suggested total; the item discount stays applied. Never touches cost_breakdown_snapshot.';

-- 5. View ----------------------------------------------------------------------------------------
create or replace view quote_item_lines
  with (security_barrier = true)
  as
  select
    qi.id, qi.quote_id, qi.product_id, qi.product_name_snapshot, qi.quantity,
    qi.unit_price_snapshot, qi.total_snapshot, qi.is_custom_total, qi.suggested_total_snapshot,
    qi.created_at, qi.image_path,
    qi.list_total_snapshot, qi.discount_kind, qi.discount_value
  from quote_items qi
  join quotes q on q.id = qi.quote_id
  where is_org_member(q.organization_id);

grant select on quote_item_lines to authenticated;
