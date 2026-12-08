-- OPTIONAL. Fills in the "CO₂ saved per kg of food" numbers so the Impact page can show CO₂ avoided.
-- Run once in Supabase → SQL Editor. It only fills categories that are still empty, so it never overwrites
-- numbers you typed yourself in Settings.
--
-- Source of these values: carbon-intensity figures (kg CO2e per kg of food) reported by Foodsteps in the
-- University of Cambridge "Food & Drink Purchasing Report 2023". They describe UK purchasing, so treat them as a
-- reasonable starting point and replace them with Indian figures (for example from FAO or WRAP) when you have them.
--   Dairy 4.16 · Bakery 3.07 · Drinks 3.06 · Grains 3.09 · Vegetables 1.35 and Fruit 1.28 (Fresh produce uses 1.32, their average)
-- "Packaged snacks" and "Canned goods" have no matching published figure, so they are left empty on purpose:
-- set them in Settings → (food type) → More options when you find a source.

update category_settings c
   set ef_kgco2e_per_kg = v.ef
  from (values ('Dairy', 4.16), ('Bakery', 3.07), ('Beverages', 3.06), ('Fresh produce', 1.32), ('Dry staples', 3.09)) as v(category, ef)
 where c.category = v.category and c.ef_kgco2e_per_kg is null;

update store_settings
   set ef_source = 'Foodsteps carbon intensities via University of Cambridge Food & Drink Purchasing Report 2023 (UK data, used as a proxy)'
 where ef_source is null or ef_source in ('', 'Not set');
