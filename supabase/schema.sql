-- Save Food — expiry-based dynamic pricing for small grocers
-- Paste this whole file into Supabase → SQL Editor → Run (once).

create extension if not exists pgcrypto;

-- ───────────── Core tables ─────────────
create table if not exists stores (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My Store',
  city text default '',
  created_at timestamptz default now()
);

create table if not exists members (
  user_id uuid primary key references auth.users on delete cascade,
  store_id uuid not null references stores on delete cascade,
  role text not null default 'staff' check (role in ('owner','staff')),
  email text,
  created_at timestamptz default now()
);

create table if not exists staff_invites (
  store_id uuid not null references stores on delete cascade,
  email text not null,
  created_at timestamptz default now(),
  primary key (store_id, email)
);

-- Helper functions (security definer so RLS can call them without recursion)
create or replace function public.my_store() returns uuid
language sql stable security definer set search_path = public as $$
  select store_id from members where user_id = auth.uid()
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and role = 'owner')
$$;

-- Allowed categories (excluded: medicines, cosmetics, raw meat & fish, infant food)
create table if not exists category_settings (
  store_id uuid not null default public.my_store() references stores on delete cascade,
  category text not null check (category in
    ('Dairy','Bakery','Fresh produce','Packaged snacks','Beverages','Dry staples','Canned goods')),
  t_days numeric not null check (t_days > 0),
  d_max numeric not null check (d_max >= 0 and d_max <= 0.9),
  k numeric not null check (k > 0),
  delta numeric not null default 0.85 check (delta > 0 and delta <= 1),
  ef_kgco2e_per_kg numeric,               -- emission factor; must come from a published source
  primary key (store_id, category)
);

create table if not exists store_settings (
  store_id uuid primary key default public.my_store() references stores on delete cascade,
  p_full numeric not null default 0.2 check (p_full >= 0 and p_full <= 1),
  ef_source text not null default 'Not set: add a published source (e.g. WRAP or FAO) and year'
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null default public.my_store() references stores on delete cascade,
  barcode text,
  name text not null,
  brand text,
  category text not null,
  pack_size text,
  unit_weight_kg numeric not null default 0 check (unit_weight_kg >= 0),
  mrp numeric not null check (mrp > 0),
  avg_daily_sales numeric check (avg_daily_sales >= 0),   -- λ for stock-pressure rule (optional)
  photo_url text,
  created_at timestamptz default now(),
  unique (store_id, barcode)
);

create table if not exists batches (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null default public.my_store() references stores on delete cascade,
  product_id uuid not null references products on delete cascade,
  expiry_date date not null,
  lot text,
  quantity integer not null check (quantity >= 0),
  received_qty integer not null check (received_qty >= 0),
  cost_price numeric not null check (cost_price >= 0),
  floor_price numeric check (floor_price >= 0),     -- salvage value; null = cost price
  override_price numeric check (override_price > 0),
  override_reason text,
  created_at timestamptz default now()
);
create index if not exists batches_expiry_idx on batches (store_id, expiry_date);

create table if not exists price_events (
  id bigserial primary key,
  store_id uuid not null default public.my_store() references stores on delete cascade,
  batch_id uuid not null references batches on delete cascade,
  at timestamptz not null default now(),
  price numeric not null,
  discount numeric not null,
  source text not null check (source in ('rule','override')),
  reason text
);
create index if not exists price_events_batch_idx on price_events (batch_id, at desc);

create table if not exists stock_adjustments (
  id bigserial primary key,
  store_id uuid not null default public.my_store() references stores on delete cascade,
  batch_id uuid not null references batches on delete cascade,
  at timestamptz not null default now(),
  quantity integer not null check (quantity > 0),
  reason text not null check (reason in ('sold','damaged','donated','discarded')),
  unit_price numeric,          -- price charged (sold only)
  discount numeric default 0   -- discount fraction at time of sale
);
create index if not exists stock_adj_idx on stock_adjustments (store_id, at desc);

-- ───────────── New user → membership ─────────────
-- First person to sign up becomes owner (and the store is created).
-- After that, only emails the owner has invited get staff access.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  select id into s from stores order by created_at limit 1;
  if s is null then
    insert into stores (name) values ('My Store') returning id into s;
    insert into store_settings (store_id) values (s);
    insert into category_settings (store_id, category, t_days, d_max, k) values
      (s,'Dairy',3,0.40,1.5),(s,'Bakery',3,0.40,1.5),(s,'Fresh produce',3,0.40,1.5),
      (s,'Packaged snacks',14,0.30,2),(s,'Beverages',14,0.30,2),
      (s,'Dry staples',30,0.25,2),(s,'Canned goods',30,0.25,2);
    insert into members (user_id, store_id, role, email) values (new.id, s, 'owner', new.email);
  elsif not exists (select 1 from members where store_id = s) then
    insert into members (user_id, store_id, role, email) values (new.id, s, 'owner', new.email);
  elsif exists (select 1 from staff_invites where store_id = s and lower(email) = lower(new.email)) then
    insert into members (user_id, store_id, role, email) values (new.id, s, 'staff', new.email);
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets someone who signed up before being invited join once the owner adds their email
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

-- Stock change keeps batch quantity in sync.
-- Locks the batch row and refuses to remove more than is left, so two devices
-- selling the last unit at the same moment cannot both succeed.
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
drop trigger if exists on_stock_adjustment on stock_adjustments;
create trigger on_stock_adjustment after insert on stock_adjustments
  for each row execute function public.apply_adjustment();

-- ───────────── Row level security ─────────────
alter table stores enable row level security;
alter table members enable row level security;
alter table staff_invites enable row level security;
alter table category_settings enable row level security;
alter table store_settings enable row level security;
alter table products enable row level security;
alter table batches enable row level security;
alter table price_events enable row level security;
alter table stock_adjustments enable row level security;

drop policy if exists "store read" on stores;
create policy "store read" on stores for select using (id = public.my_store());
drop policy if exists "store owner update" on stores;
create policy "store owner update" on stores for update using (id = public.my_store() and public.is_owner());

drop policy if exists "members read" on members;
create policy "members read" on members for select using (store_id = public.my_store());

drop policy if exists "invites owner" on staff_invites;
create policy "invites owner" on staff_invites for all
  using (store_id = public.my_store() and public.is_owner())
  with check (store_id = public.my_store() and public.is_owner());

do $$
declare t text;
begin
  foreach t in array array['category_settings','store_settings'] loop
    execute format('drop policy if exists "read" on %I', t);
    execute format('create policy "read" on %I for select using (store_id = public.my_store())', t);
    execute format('drop policy if exists "owner write" on %I', t);
    execute format('create policy "owner write" on %I for update using (store_id = public.my_store() and public.is_owner()) with check (store_id = public.my_store())', t);
  end loop;
  foreach t in array array['products','batches','price_events','stock_adjustments'] loop
    execute format('drop policy if exists "members all" on %I', t);
    execute format('create policy "members all" on %I for all using (store_id = public.my_store()) with check (store_id = public.my_store())', t);
  end loop;
end $$;

-- ───────────── Product photos ─────────────
insert into storage.buckets (id, name, public) values ('product-photos','product-photos', true)
  on conflict (id) do nothing;
drop policy if exists "members upload photos" on storage.objects;
create policy "members upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos' and public.my_store() is not null);

-- ───────────── Realtime ─────────────
-- Lets every open device see changes from the others instantly (RLS still applies).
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

-- ───────────── Update: location, undo, donations, several owners, team management ─────────────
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
