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

-- 3) First user can always claim ownership (fixes "No store access yet" for the first account)
create or replace function public.claim_invite() returns boolean
language plpgsql security definer set search_path = public as $$
declare s uuid; e text;
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from members where user_id = auth.uid()) then return true; end if;
  select email into e from auth.users where id = auth.uid();

  select id into s from stores order by created_at limit 1;
  if s is null then
    insert into stores (name) values ('My Store') returning id into s;
  end if;

  -- No members yet (first sign-up happened before the trigger existed): become owner
  if not exists (select 1 from members where store_id = s) then
    insert into store_settings (store_id) values (s) on conflict do nothing;
    insert into category_settings (store_id, category, t_days, d_max, k) values
      (s,'Dairy',3,0.40,1.5),(s,'Bakery',3,0.40,1.5),(s,'Fresh produce',3,0.40,1.5),
      (s,'Packaged snacks',14,0.30,2),(s,'Beverages',14,0.30,2),
      (s,'Dry staples',30,0.25,2),(s,'Canned goods',30,0.25,2)
    on conflict do nothing;
    insert into members (user_id, store_id, role, email) values (auth.uid(), s, 'owner', e);
    return true;
  end if;

  -- Otherwise: join only if the owner invited this email
  select store_id into s from staff_invites where lower(email) = lower(e) limit 1;
  if s is null then return false; end if;
  insert into members (user_id, store_id, role, email) values (auth.uid(), s, 'staff', e);
  return true;
end $$;

-- ───────────── API role privileges ─────────────
-- Some Supabase projects don't grant table access to the API roles automatically
-- ("permission denied for table ..."). RLS above still scopes every row to the user's store.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;

-- ───────────── Only the owner may set price overrides ─────────────
-- RLS already limits formula settings to the owner; this closes the same gap for per-batch overrides,
-- which staff could otherwise set by calling the API directly.
create or replace function public.guard_override() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_owner() then
    if tg_op = 'INSERT' then
      if new.override_price is not null or new.override_reason is not null then
        raise exception 'Only the store owner can override prices.';
      end if;
    elsif new.override_price is distinct from old.override_price
       or new.override_reason is distinct from old.override_reason then
      raise exception 'Only the store owner can override prices.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_override on batches;
create trigger guard_override before insert or update on batches
  for each row execute function public.guard_override();
