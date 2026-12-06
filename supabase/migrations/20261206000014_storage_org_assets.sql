-- org-assets: single Storage bucket for every tenant-owned image (company logo, product photos,
-- customer photos). Public read because the quote PDF that embeds these images is seen/printed
-- by the end client outside the app (same reasoning as the plan doc, section 3 "Storage").
-- Every object path is prefixed by organization_id (e.g. "<org_id>/logo/x.png",
-- "<org_id>/products/<id>.jpg", "<org_id>/customers/<id>.jpg"), so write policies key off
-- storage.foldername(name)[1] the same way every table-level RLS policy keys off organization_id.
insert into storage.buckets (id, name, public)
values ('org-assets', 'org-assets', true)
on conflict (id) do nothing;

create policy org_assets_read on storage.objects
  for select using (bucket_id = 'org-assets');

-- Second path segment ("logo" | "products" | "customers" | ...) decides who may write: branding
-- (the company logo) is owner/admin-only per the Fase 0 role matrix, everything else (product and
-- customer photos) is open to any member of the org, same as the products/customers tables
-- themselves.
create policy org_assets_insert on storage.objects
  for insert with check (
    bucket_id = 'org-assets'
    and is_org_member((storage.foldername(name))[1]::uuid)
    and (
      (storage.foldername(name))[2] is distinct from 'logo'
      or is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
    )
  );

create policy org_assets_update on storage.objects
  for update using (
    bucket_id = 'org-assets'
    and is_org_member((storage.foldername(name))[1]::uuid)
  )
  with check (
    bucket_id = 'org-assets'
    and is_org_member((storage.foldername(name))[1]::uuid)
    and (
      (storage.foldername(name))[2] is distinct from 'logo'
      or is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
    )
  );

create policy org_assets_delete on storage.objects
  for delete using (
    bucket_id = 'org-assets'
    and is_org_member((storage.foldername(name))[1]::uuid)
    and (
      (storage.foldername(name))[2] is distinct from 'logo'
      or is_org_member((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
    )
  );
