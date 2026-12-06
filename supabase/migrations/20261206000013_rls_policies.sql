-- All RLS policies for the schema, gathered in one file for auditability. RLS was already
-- enabled on every table in its own migration; this is the only place that grants access.
-- Anonymous (anon) role: no policy anywhere references it, and is_org_member() is false when
-- auth.uid() is null, so anon is implicitly denied on every table.

-- ---------------------------------------------------------------- organizations
-- No INSERT policy: organizations are only created via create_organization_with_owner(),
-- which runs SECURITY DEFINER and bypasses RLS. Direct inserts by regular clients are refused.
create policy organizations_select on organizations
  for select using (is_org_member(id));

create policy organizations_update on organizations
  for update using (is_org_member(id, array['owner', 'admin']))
  with check (is_org_member(id, array['owner', 'admin']));

create policy organizations_delete on organizations
  for delete using (is_org_member(id, array['owner']));

-- ---------------------------------------------------------------- organization_members
-- No INSERT policy: membership rows are only created by create_organization_with_owner() (first
-- owner) or accept_invitation() (everyone else), both SECURITY DEFINER. This keeps membership
-- creation funneled through the two audited, controlled paths instead of a raw table insert.
create policy organization_members_select on organization_members
  for select using (is_org_member(organization_id));

create policy organization_members_update on organization_members
  for update using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));

create policy organization_members_delete on organization_members
  for delete using (is_org_member(organization_id, array['owner', 'admin']));

-- ---------------------------------------------------------------- invitations
-- No INSERT/UPDATE policy: invitations are only written by create_invitation() and
-- accept_invitation() (both SECURITY DEFINER), so token hashing/expiry always happens
-- server-side and acceptance always grants exactly the stored role.
create policy invitations_select on invitations
  for select using (is_org_member(organization_id, array['owner', 'admin']));

create policy invitations_delete on invitations
  for delete using (is_org_member(organization_id, array['owner', 'admin']));

-- ---------------------------------------------------------------- operation_profiles
-- owner/admin only, per the product decision confirmed in Fase 0 ("colaboradores... não a
-- composição interna de custo"). Operators get the cost-free operation_profile_options view
-- instead (defined in 20261206000006_operation_profiles.sql).
create policy operation_profiles_select on operation_profiles
  for select using (is_org_member(organization_id, array['owner', 'admin']));

create policy operation_profiles_insert on operation_profiles
  for insert with check (is_org_member(organization_id, array['owner', 'admin']));

create policy operation_profiles_update on operation_profiles
  for update using (is_org_member(organization_id, array['owner', 'admin']))
  with check (is_org_member(organization_id, array['owner', 'admin']));

create policy operation_profiles_delete on operation_profiles
  for delete using (is_org_member(organization_id, array['owner', 'admin']));

-- ---------------------------------------------------------------- products
-- Any role in the org (matrix: "Criar/editar produtos e filamentos" is checked for all three).
create policy products_select on products
  for select using (is_org_member(organization_id));

create policy products_insert on products
  for insert with check (is_org_member(organization_id));

create policy products_update on products
  for update using (is_org_member(organization_id))
  with check (is_org_member(organization_id));

create policy products_delete on products
  for delete using (is_org_member(organization_id));

-- ---------------------------------------------------------------- product_filaments
-- No organization_id column here; membership is checked through the parent product.
create policy product_filaments_select on product_filaments
  for select using (
    exists (select 1 from products p where p.id = product_filaments.product_id and is_org_member(p.organization_id))
  );

create policy product_filaments_insert on product_filaments
  for insert with check (
    exists (select 1 from products p where p.id = product_filaments.product_id and is_org_member(p.organization_id))
  );

create policy product_filaments_update on product_filaments
  for update using (
    exists (select 1 from products p where p.id = product_filaments.product_id and is_org_member(p.organization_id))
  ) with check (
    exists (select 1 from products p where p.id = product_filaments.product_id and is_org_member(p.organization_id))
  );

create policy product_filaments_delete on product_filaments
  for delete using (
    exists (select 1 from products p where p.id = product_filaments.product_id and is_org_member(p.organization_id))
  );

-- ---------------------------------------------------------------- customers
-- Any role in the org — a customer is not cost/margin data, unlike operation_profiles.
create policy customers_select on customers
  for select using (is_org_member(organization_id));

create policy customers_insert on customers
  for insert with check (is_org_member(organization_id));

create policy customers_update on customers
  for update using (is_org_member(organization_id))
  with check (is_org_member(organization_id));

create policy customers_delete on customers
  for delete using (is_org_member(organization_id));

-- ---------------------------------------------------------------- quotes
-- Any role in the org (matrix: "Criar/editar orçamentos e pedidos" checked for all three).
create policy quotes_select on quotes
  for select using (is_org_member(organization_id));

create policy quotes_insert on quotes
  for insert with check (is_org_member(organization_id));

create policy quotes_update on quotes
  for update using (is_org_member(organization_id))
  with check (is_org_member(organization_id));

create policy quotes_delete on quotes
  for delete using (is_org_member(organization_id));

-- ---------------------------------------------------------------- quote_items
-- No organization_id column here either; membership is checked through the parent quote.
create policy quote_items_select on quote_items
  for select using (
    exists (select 1 from quotes q where q.id = quote_items.quote_id and is_org_member(q.organization_id))
  );

create policy quote_items_insert on quote_items
  for insert with check (
    exists (select 1 from quotes q where q.id = quote_items.quote_id and is_org_member(q.organization_id))
  );

create policy quote_items_update on quote_items
  for update using (
    exists (select 1 from quotes q where q.id = quote_items.quote_id and is_org_member(q.organization_id))
  ) with check (
    exists (select 1 from quotes q where q.id = quote_items.quote_id and is_org_member(q.organization_id))
  );

create policy quote_items_delete on quote_items
  for delete using (
    exists (select 1 from quotes q where q.id = quote_items.quote_id and is_org_member(q.organization_id))
  );
