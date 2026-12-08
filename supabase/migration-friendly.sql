-- ═══════════════════════════════════════════════════════════════════════════
-- Save Food: ONE-TIME UPDATE. Paste into Supabase → SQL Editor → Run.
-- Safe to run more than once. It includes everything from the earlier
-- migration-friendly.sql and migration-v3.sql, so you only need THIS file.
--
-- Adds:  shop location + contact details · Undo for sales · safe offline uploads ·
--        donation partners + "who received it" · several separate shop owners ·
--        team management (make owner / remove) · "show my shop on the public page" switch
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) Shop details (shown on the public deals page; location is used for maps and distance)
alter table stores add column if not exists phone   text default '';
alter table stores add column if not exists address text default '';
alter table stores add column if not exists hours   text default '';
alter table stores add column if not exists lat double precision;
alter table stores add column if not exists lng double precision;
alter table stores add column if not exists listed boolean not null default true;

-- 2) Every sale gets its own id (needed for Undo and for safe re-sending after being offline),
--    and a donation can note who received it.
alter table stock_adjustments add column if not exists client_id uuid;
create unique index if not exists stock_adjustments_client_id_idx
  on stock_adjustments (client_id) where client_id is not null;
alter table stock_adjustments add column if not exists recipient text;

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

-- 4) Your own list of NGOs / food banks / shelters
create table if not exists donation_partners (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null default public.my_store() references stores on delete cascade,
  name text not null,
  kind text not null default 'NGO',
  phone text default '',
  address text default '',
  hours text default '',
  notes text default '',
  lat double precision,
  lng double precision,
  created_at timestamptz default now()
);
create index if not exists donation_partners_store_idx on donation_partners (store_id, name);
alter table donation_partners enable row level security;
drop policy if exists "members all" on donation_partners;
create policy "members all" on donation_partners for all
  using (store_id = public.my_store()) with check (store_id = public.my_store());

-- 5) Invites can be for a helper ("staff") or a second owner ("owner")
alter table staff_invites add column if not exists role text not null default 'staff';
alter table staff_invites drop constraint if exists staff_invites_role_check;
alter table staff_invites add constraint staff_invites_role_check check (role in ('owner','staff'));

-- 6) Several separate owners: anyone who creates an account as "I run a shop" gets their OWN shop.
--    Someone invited by email joins that shop instead (as staff or owner, as invited).
create or replace function public.seed_shop(uid uuid, mail text, shop_name text default 'My Store') returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  -- a leftover shop that nobody owns (very first sign-up of an older install) is adopted first
  select x.id into s from stores x
   where not exists (select 1 from members m where m.store_id = x.id)
   order by x.created_at limit 1;
  if s is null then
    insert into stores (name) values (coalesce(nullif(trim(shop_name), ''), 'My Store')) returning id into s;
  end if;
  insert into store_settings (store_id) values (s) on conflict do nothing;
  insert into category_settings (store_id, category, t_days, d_max, k) values
    (s,'Dairy',3,0.40,1.5),(s,'Bakery',3,0.40,1.5),(s,'Fresh produce',3,0.40,1.5),
    (s,'Packaged snacks',14,0.30,2),(s,'Beverages',14,0.30,2),
    (s,'Dry staples',30,0.25,2),(s,'Canned goods',30,0.25,2)
  on conflict do nothing;
  insert into members (user_id, store_id, role, email) values (uid, s, 'owner', mail)
  on conflict (user_id) do nothing;
  return s;
end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv record; intent text;
begin
  intent := coalesce(new.raw_user_meta_data ->> 'intent', '');
  select store_id, role into inv from staff_invites
   where lower(email) = lower(new.email) order by created_at limit 1;
  if found then
    insert into members (user_id, store_id, role, email) values (new.id, inv.store_id, inv.role, new.email)
    on conflict (user_id) do nothing;
  elsif intent = 'owner'
     or not exists (select 1 from stores)
     or exists (select 1 from stores x where not exists (select 1 from members m where m.store_id = x.id)) then
    perform public.seed_shop(new.id, new.email);
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- For people who signed up BEFORE the owner invited them (or who chose "owner" earlier)
drop function if exists public.claim_invite();
create or replace function public.claim_invite() returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); mail text; intent text; inv record;
begin
  if uid is null then return false; end if;
  if exists (select 1 from members where user_id = uid) then return true; end if;
  select email, coalesce(raw_user_meta_data ->> 'intent', '') into mail, intent from auth.users where id = uid;
  select store_id, role into inv from staff_invites where lower(email) = lower(mail) order by created_at limit 1;
  if found then
    insert into members (user_id, store_id, role, email) values (uid, inv.store_id, inv.role, mail)
    on conflict (user_id) do nothing;
    return true;
  end if;
  if intent = 'owner'
     or not exists (select 1 from stores)
     or exists (select 1 from stores x where not exists (select 1 from members m where m.store_id = x.id)) then
    perform public.seed_shop(uid, mail);
    return true;
  end if;
  return false;
end $$;

-- A signed-in person with no shop can start their own ("I run a shop" button)
create or replace function public.create_my_shop(shop_name text default 'My Store') returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); mail text;
begin
  if uid is null then return false; end if;
  if exists (select 1 from members where user_id = uid) then return false; end if;
  select email into mail from auth.users where id = uid;
  perform public.seed_shop(uid, mail, shop_name);
  return true;
end $$;

-- 7) Team management (owner only). A shop always keeps at least one owner.
create or replace function public.set_member_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_store();
begin
  if not public.is_owner() then raise exception 'Only the store owner can do this.'; end if;
  if new_role not in ('owner','staff') then raise exception 'Unknown role.'; end if;
  if not exists (select 1 from members where user_id = target and store_id = s) then raise exception 'That person is not in your shop.'; end if;
  if new_role = 'staff' and not exists (select 1 from members where store_id = s and role = 'owner' and user_id <> target) then
    raise exception 'A shop needs at least one owner.';
  end if;
  update members set role = new_role where user_id = target and store_id = s;
end $$;

create or replace function public.remove_member(target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_store(); mail text;
begin
  if not public.is_owner() then raise exception 'Only the store owner can do this.'; end if;
  select lower(email) into mail from members where user_id = target and store_id = s;
  if mail is null and not exists (select 1 from members where user_id = target and store_id = s) then raise exception 'That person is not in your shop.'; end if;
  if (select role from members where user_id = target and store_id = s) = 'owner'
     and not exists (select 1 from members where store_id = s and role = 'owner' and user_id <> target) then
    raise exception 'A shop needs at least one owner.';
  end if;
  delete from members where user_id = target and store_id = s;
  if mail is not null then delete from staff_invites where store_id = s and lower(email) = mail; end if;
end $$;

-- 8) Live updates: every table the screens watch (safe to run when some are already added)
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['stores','products','batches','category_settings','store_settings','stock_adjustments','donation_partners','members','staff_invites'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- 9) Permissions
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
