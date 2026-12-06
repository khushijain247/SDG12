-- Run once in Supabase → SQL Editor on your EXISTING project. Safe to run more than once.
-- (Fresh installs already get this from schema.sql.)
-- Adds: shop contact details, "Undo" for sales, and safe re-sending of sales saved while offline.

-- 1) Shop contact details shown on the public deals page
alter table stores add column if not exists phone text default '';
alter table stores add column if not exists address text default '';
alter table stores add column if not exists hours text default '';

-- 2) A unique id per sale lets the app (a) undo it and (b) re-send it after being offline
--    without ever recording it twice.
alter table stock_adjustments add column if not exists client_id uuid;
create unique index if not exists stock_adjustments_client_id_idx
  on stock_adjustments (client_id) where client_id is not null;

-- 3) Undo = delete the record. Deleting puts the items back on the shelf.
create or replace function public.restore_adjustment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update batches set quantity = quantity + old.quantity
   where id = old.batch_id and store_id = old.store_id;
  return old;
end $$;
drop trigger if exists on_stock_adjustment_undo on stock_adjustments;
create trigger on_stock_adjustment_undo after delete on stock_adjustments
  for each row execute function public.restore_adjustment();

grant select, insert, update, delete on all tables in schema public to authenticated;
