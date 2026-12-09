-- Removes "Unidades neste fatiamento" / "Máximo por mesa" from products — the pricing formula no
-- longer divides anything by a plate/batch size (see 20261208000030). Before dropping the columns,
-- bake the existing units_in_slice division into each affected product's own numbers so its
-- current price doesn't change:
--   - model_grams/support_grams (per-unit material) were divided by units_in_slice: divide them
--     here too, once, so the stored value is already "per unit".
--   - slice_time_raw/prep_time_raw/color_changes represented a whole plate of units_in_slice
--     copies: divide them the same way, so a product still reads as "time/trocas for 1 peça".
--   - purge_grams/tower_grams are untouched: they were already a full, undivided per-plate amount,
--     which is exactly what "per unit, printed alone" means after this change.
update product_filaments pf
set model_grams = pf.model_grams / p.units_in_slice,
    support_grams = pf.support_grams / p.units_in_slice
from products p
where pf.product_id = p.id and p.units_in_slice > 1;

update products
set slice_time_raw = round(slice_time_minutes / units_in_slice, 2)::text,
    prep_time_raw = round(prep_time_minutes / units_in_slice, 2)::text,
    color_changes = round(color_changes / units_in_slice)
where units_in_slice > 1;

alter table products drop column units_in_slice;
alter table products drop column max_per_plate;

comment on column product_filaments.purge_grams is 'g, the full color-change waste of printing this one piece.';
comment on column product_filaments.tower_grams is 'g, the full color-change waste of printing this one piece.';
