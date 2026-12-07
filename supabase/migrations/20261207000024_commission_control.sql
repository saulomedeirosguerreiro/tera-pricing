-- Controle de comissões.
--
-- Additive:
--   1. sellers.default_commission_rate: each seller's own % (5–10). Existing sellers get the
--      organization's current default; organizations.default_commission_rate becomes only the
--      suggestion for new sellers.
--   2. quotes.status gains 'cancelled' (orders only): a closed sale that was undone. Different from
--      'rejected' (the customer declined before closing).
--   3. Commission state on the quote row (a quote and its order are the same row):
--        commission_status  null = no commission | pending | paid | cancelled
--        commission_base    order total (items + modeling − document discount)
--        commission_amount  round(base × rate / 100, 2)
--        sold_at            when the order was accepted (report period)
--        commission_paid_at / commission_paid_by
--      Kept by trigger, never written by the app directly:
--        * order + accepted + seller  -> pending, recomputed on every change of the order/items;
--        * pending order -> cancelled  -> cancelled (back to accepted -> pending again);
--        * left accepted any other way -> null (the sale never closed);
--        * paid is frozen: later changes to the order do not touch it (the UI flags the mismatch).
--      Only mark_commissions_paid()/undo_commission_payment() (owner/admin) change payment state.

-- 1. sellers -------------------------------------------------------------------------------------
alter table sellers
  add column default_commission_rate numeric not null default 7
    check (default_commission_rate between 5 and 10);

update sellers s
set default_commission_rate = o.default_commission_rate
from organizations o
where o.id = s.organization_id;

comment on column sellers.default_commission_rate is
  'Seller''s default commission % (5–10), pre-filled when the seller is picked on a quote/order.';
comment on column organizations.default_commission_rate is
  'Suggested commission % for new sellers (5–10, default 7). Each seller has its own %.';

-- 2. status 'cancelled' ----------------------------------------------------------------------------
alter table quotes drop constraint quotes_status_check;
alter table quotes
  add constraint quotes_status_check
    check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired', 'cancelled')),
  add constraint quotes_cancelled_is_order check (status <> 'cancelled' or doc_type = 'order');

-- 3. commission state ------------------------------------------------------------------------------
alter table quotes
  add column commission_status text check (commission_status in ('pending', 'paid', 'cancelled')),
  add column commission_base numeric,
  add column commission_amount numeric,
  add column sold_at timestamptz,
  add column commission_paid_at date,
  add column commission_paid_by uuid references auth.users(id) on delete set null;

create index idx_quotes_commission on quotes(organization_id, commission_status, sold_at);

comment on column quotes.commission_status is
  'null = no commission; pending/paid/cancelled. Maintained by trg_quotes_commission.';
comment on column quotes.commission_base is 'Order total the commission was computed on.';
comment on column quotes.commission_amount is 'Commission R$; frozen once paid.';
comment on column quotes.sold_at is 'When the order was accepted (commission report period).';

-- Same rule as src/lib/quotes/totals.ts quoteTotal(): items (already discounted) + modeling
-- (fixed, or hours × own rate or the org default) − document discount (percent rounded to cents,
-- capped at the subtotal).
create or replace function _quote_total(
  p_quote_id uuid,
  p_org_id uuid,
  p_modeling_on boolean,
  p_modeling_mode text,
  p_modeling_hours numeric,
  p_modeling_rate numeric,
  p_modeling_fixed numeric,
  p_discount_kind text,
  p_discount_value numeric
)
returns numeric
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_items numeric;
  v_modeling numeric := 0;
  v_subtotal numeric;
  v_discount numeric := 0;
begin
  select coalesce(sum(total_snapshot), 0) into v_items from quote_items where quote_id = p_quote_id;

  if p_modeling_on then
    if p_modeling_mode = 'fixed' then
      v_modeling := p_modeling_fixed;
    else
      v_modeling := p_modeling_hours * coalesce(
        p_modeling_rate,
        (select default_model_rate from organizations where id = p_org_id)
      );
    end if;
  end if;

  v_subtotal := v_items + v_modeling;
  if v_subtotal > 0 and p_discount_value is not null and p_discount_value > 0 then
    if p_discount_kind = 'percent' then
      v_discount := round(v_subtotal * p_discount_value / 100, 2);
    elsif p_discount_kind = 'amount' then
      v_discount := p_discount_value;
    end if;
    v_discount := least(v_subtotal, greatest(0, v_discount));
  end if;

  return v_subtotal - v_discount;
end;
$$;

revoke all on function _quote_total(uuid, uuid, boolean, text, numeric, numeric, numeric, text, numeric)
  from public, anon, authenticated;

-- security definer: it calls _quote_total(), which the app itself cannot call.
create or replace function _quotes_commission()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payment_rpc boolean := coalesce(current_setting('app.commission_payment', true), '') = 'on';
  v_was_open boolean;
begin
  -- The app never writes commission state directly; only the payment functions do.
  if tg_op = 'INSERT' then
    new.commission_status := null;
    new.commission_base := null;
    new.commission_amount := null;
    new.sold_at := null;
    new.commission_paid_at := null;
    new.commission_paid_by := null;
  elsif not v_payment_rpc then
    new.commission_status := old.commission_status;
    new.commission_base := old.commission_base;
    new.commission_amount := old.commission_amount;
    new.sold_at := old.sold_at;
    new.commission_paid_at := old.commission_paid_at;
    new.commission_paid_by := old.commission_paid_by;
  end if;

  -- Paid commissions are frozen.
  if new.commission_status = 'paid' then
    return new;
  end if;

  v_was_open := new.commission_status in ('pending', 'cancelled');

  if new.doc_type = 'order' and new.status = 'accepted'
     and new.seller_id is not null and new.commission_rate is not null then
    new.commission_status := 'pending';
    new.sold_at := coalesce(new.sold_at, now());
    new.commission_base := _quote_total(
      new.id, new.organization_id, new.modeling_on, new.modeling_mode, new.modeling_hours,
      new.modeling_rate, new.modeling_fixed, new.discount_kind, new.discount_value
    );
    new.commission_amount := round(new.commission_base * new.commission_rate / 100, 2);
  elsif new.status = 'cancelled' and v_was_open then
    new.commission_status := 'cancelled';
  else
    new.commission_status := null;
    new.commission_base := null;
    new.commission_amount := null;
    new.sold_at := null;
  end if;
  return new;
end;
$$;

-- Runs after trg_quotes_clear_commission (triggers fire in name order).
create trigger trg_quotes_commission
  before insert or update on quotes
  for each row execute function _quotes_commission();

-- Item changes (add/edit/discount/delete, all through RPCs) recompute a pending commission.
create or replace function _quote_items_touch_commission()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update quotes set updated_at = now()
  where id = coalesce(new.quote_id, old.quote_id) and commission_status = 'pending';
  return null;
end;
$$;

create trigger trg_quote_items_commission
  after insert or update or delete on quote_items
  for each row execute function _quote_items_touch_commission();

-- 4. payment (owner/admin) -------------------------------------------------------------------------
create or replace function _is_org_manager(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from organization_members
    where organization_id = p_org_id and user_id = auth.uid() and role in ('owner', 'admin')
  );
$$;

create or replace function mark_commissions_paid(p_quote_ids uuid[], p_paid_on date)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
begin
  if p_paid_on is null then
    raise exception 'payment date is required';
  end if;
  if exists (
    select 1 from quotes
    where id = any(p_quote_ids) and not _is_org_manager(organization_id)
  ) then
    raise exception 'only owners and admins can pay commissions';
  end if;

  perform set_config('app.commission_payment', 'on', true);
  update quotes set
    commission_status = 'paid',
    commission_paid_at = p_paid_on,
    commission_paid_by = auth.uid()
  where id = any(p_quote_ids) and commission_status = 'pending';
  get diagnostics v_count = row_count;
  perform set_config('app.commission_payment', 'off', true);
  return v_count;
end;
$$;

create or replace function undo_commission_payment(p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_org_id uuid;
begin
  select organization_id into v_org_id from quotes where id = p_quote_id;
  if v_org_id is null or not _is_org_manager(v_org_id) then
    raise exception 'only owners and admins can change commission payments';
  end if;

  -- Back to pending; the trigger then re-derives it from the order as it is now.
  perform set_config('app.commission_payment', 'on', true);
  update quotes set
    commission_status = 'pending',
    commission_paid_at = null,
    commission_paid_by = null
  where id = p_quote_id and commission_status = 'paid';
  perform set_config('app.commission_payment', 'off', true);
end;
$$;

revoke all on function mark_commissions_paid(uuid[], date) from public, anon;
revoke all on function undo_commission_payment(uuid) from public, anon;
grant execute on function mark_commissions_paid(uuid[], date) to authenticated;
grant execute on function undo_commission_payment(uuid) to authenticated;

-- 5. existing data: accepted orders with a seller become pending ----------------------------------
-- sold_at = the order's last update (best available date); updated_at itself is left untouched.
alter table quotes disable trigger trg_quotes_updated_at;
select set_config('app.commission_payment', 'on', true);
update quotes set sold_at = updated_at
where doc_type = 'order' and status = 'accepted' and seller_id is not null;
select set_config('app.commission_payment', 'off', true);
alter table quotes enable trigger trg_quotes_updated_at;
