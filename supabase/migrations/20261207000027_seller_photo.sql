-- Foto do vendedor: path in the org-assets bucket (public read; any member of the org may write
-- under <org_id>/..., same as the sellers table itself). The check keeps it inside the seller's
-- own organization folder.
alter table sellers
  add column image_path text
    constraint sellers_image_path_in_org
    check (image_path is null or image_path like organization_id::text || '/sellers/%');

comment on column sellers.image_path is
  'Seller photo in the org-assets bucket (<org_id>/sellers/<seller_id>-<ts>.webp).';
