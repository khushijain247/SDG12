-- Run once in Supabase → SQL Editor on your EXISTING project.
-- (Fresh installs get this from schema.sql.) Safe to run more than once.

-- 1) Oversell guard
create or replace function public.apply_adjustment() returns trigger
language plpgsql security definer set search_path = public as $$
declare cur integer;
begin
  select quantity into cur from batches
   where id = new.batch_id and store_id = new.store_id for update;
  if cur is null then raise exception 'Batch not found'; end if;
  if new.quantity > cur then
    raise exception 'Only % left in stock. Another device may have just updated it.', cur;
  end if;
  update batches set quantity = quantity - new.quantity
   where id = new.batch_id and store_id = new.store_id;
  return new;
end $$;

-- 2) Realtime
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['stores','products','batches','category_settings','store_settings','stock_adjustments'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
