-- Save Food v3 migration
-- Run once in Supabase -> SQL Editor on your EXISTING project. Safe to run more than once (idempotent).
-- Fresh installs: run schema.sql first, then this file.
-- Adds: shop location, donation partners (NGO list), donation recipient on donations,
-- co-owners (several owners per shop), staff names, optional multi-shop sign-up,
-- and a one-time back-fill of pack weights so the impact charts show every category.
-- ───────────── 1) Shop location + public slug ─────────────
alter table stores add column if not exists lat double precision check (lat between -90 and 90);
alter table stores add column if not exists lng double precision check (lng between -180 and 180);
alter table stores add column if not exists pincode text default '';
alter table stores add column if not exists slug text;
update stores
set slug = lower(regexp_replace(coalesce(nullif(name, ''), 'shop'), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr
(id::text, 1, 4)
where slug is null;
create unique index if not exists stores_slug_idx on stores (slug);
-- ───────────── 2) Team: names, roles, invites with a role ─────────────
alter table members add column if not exists full_name text default '';
alter table members add column if not exists phone text default '';
-- Older rows may have no email saved: copy it from the sign-in record.
update members m set email = u.email
from auth.users u
where u.id = m.user_id and (m.email is null or m.email = '');
alter table staff_invites add column if not exists role text not null default 'staff';
do $$ begin
if not exists (select 1 from pg_constraint where conname = 'staff_invites_role_check') then
alter table staff_invites add constraint staff_invites_role_check check (role in ('owner','staff'));
end if;
end $$;
-- Owners can change a teammate's role and details, and remove teammates, inside their own shop.
drop policy if exists "members owner update" on members;
create policy "members owner update" on members for update
using (store_id = public.my_store() and public.is_owner())
with check (store_id = public.my_store());
drop policy if exists "members owner delete" on members;
create policy "members owner delete" on members for delete
using (store_id = public.my_store() and public.is_owner() and user_id <> auth.uid());
-- Everyone may edit their own name/phone (but not their role, see the guard below).
drop policy if exists "members self update" on members;
create policy "members self update" on members for update
using (user_id = auth.uid()) with check (user_id = auth.uid());
-- A shop can never be left without an owner, and only an owner may change roles.
create or replace function public.guard_members() returns trigger
language plpgsql security definer set search_path = public as $$
begin
if tg_op = 'UPDATE' then
if new.role is distinct from old.role or new.store_id is distinct from old.store_id then
if auth.uid() is not null and not public.is_owner() then
raise exception 'Only an owner can change roles.';
end if;
if old.role = 'owner' and new.role <> 'owner'
and not exists (select 1 from members where store_id = old.store_id and role = 'owner' and user_id <> old.
user_id) then
raise exception 'Every shop needs at least one owner. Make someone else an owner first.';
end if;
end if;
return new;
else -- DELETE
if old.role = 'owner'
and not exists (select 1 from members where store_id = old.store_id and role = 'owner' and user_id <> old.user_id) then
raise exception 'Every shop needs at least one owner. Make someone else an owner first.';
end if;
return old;
end if;
end $$;
drop trigger if exists guard_members on members;
create trigger guard_members before update or delete on members
for each row execute function public.guard_members();
-- ───────────── 3) Several shops, each with its own owner (opt-in) ─────────────
create table if not exists platform_settings (key text primary key, value text not null);
insert into platform_settings (key, value) values ('allow_new_shops', 'false') on conflict do nothing;
alter table platform_settings enable row level security; -- no policies: only server code / SQL editor can touch it
create or replace function public.create_shop_for(uid uuid, mail text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
insert into stores (name) values ('My Store') returning id into s;
update stores set slug = 'shop-' || substr(s::text, 1, 8) where id = s;
insert into store_settings (store_id) values (s);
insert into category_settings (store_id, category, t_days, d_max, k) values
(s,'Dairy',3,0.40,1.5),(s,'Bakery',3,0.40,1.5),(s,'Fresh produce',3,0.40,1.5),
(s,'Packaged snacks',14,0.30,2),(s,'Beverages',14,0.30,2),
(s,'Dry staples',30,0.25,2),(s,'Canned goods',30,0.25,2);
insert into members (user_id, store_id, role, email) values (uid, s, 'owner', mail);
return s;
end $$;
-- New sign-up rules:
-- 1. invited email -> joins the inviting shop with the invited role (owner or staff)
-- 2. no shop exists -> becomes owner of the first shop (as before)
-- 3. otherwise -> gets their own shop ONLY IF allow_new_shops = 'true'
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv record;
begin
select store_id, role into inv from staff_invites where lower(email) = lower(new.email) order by created_at limit
1;
if found then
insert into members (user_id, store_id, role, email) values (new.id, inv.store_id, inv.role, new.email)
on conflict (user_id) do nothing;
elsif not exists (select 1 from stores) then
perform public.create_shop_for(new.id, new.email);
elsif exists (select 1 from platform_settings where key = 'allow_new_shops' and value = 'true') then
perform public.create_shop_for(new.id, new.email);
end if;
return new;
end $$;
create or replace function public.claim_invite() returns boolean
language plpgsql security definer set search_path = public as $$
declare e text; inv record;
begin
if auth.uid() is null then return false; end if;
if exists (select 1 from members where user_id = auth.uid()) then return true; end if;
select email into e from auth.users where id = auth.uid();
select store_id, role into inv from staff_invites where lower(email) = lower(e) order by created_at limit 1;
if found then
insert into members (user_id, store_id, role, email) values (auth.uid(), inv.store_id, inv.role, e)
on conflict (user_id) do nothing;
return true;
end if;
if not exists (select 1 from stores)
or exists (select 1 from platform_settings where key = 'allow_new_shops' and value = 'true') then
perform public.create_shop_for(auth.uid(), e);
return true;
end if;
return false;
end $$;
-- To let anyone who signs up open their own separate shop, run this line (and 'false' to turn it off again):
-- update platform_settings set value = 'true' where key = 'allow_new_shops';
-- ───────────── 4) Donation partners (NGO / food-bank contact list) ─────────────
create table if not exists donation_partners (
id uuid primary key default gen_random_uuid(),
store_id uuid not null default public.my_store() references stores on delete cascade,
name text not null,
kind text not null default 'ngo' check (kind in ('ngo','food_bank','shelter','community_kitchen','temple','schoo
l','other')),
contact_person text default '',
phone text default '',
whatsapp text default '',
email text default '',
address text default '',
city text default '',
lat double precision check (lat between -90 and 90),
lng double precision check (lng between -180 and 180),
hours text default '',
accepts text default '', -- e.g. "packaged food, dry staples; no cooked food"
notes text default '',
source text not null default 'manual' check (source in ('manual','osm')),
osm_id text, -- OpenStreetMap id when saved from the "find nearby" search
active boolean not null default true,
created_at timestamptz default now()
);
create index if not exists donation_partners_store_idx on donation_partners (store_id, active);
create unique index if not exists donation_partners_osm_idx on donation_partners (store_id, osm_id) where osm_id is
not null;
alter table donation_partners enable row level security;
drop policy if exists "members all" on donation_partners;
create policy "members all" on donation_partners for all
using (store_id = public.my_store()) with check (store_id = public.my_store());
-- ───────────── 5) Donation recipient on each donation ─────────────
alter table stock_adjustments add column if not exists donation_partner_id uuid references donation_partners on delete set null;
alter table stock_adjustments add column if not exists recipient_name text; -- kept even if the partner is later deleted
alter table stock_adjustments add column if not exists recipient_note text;
create index if not exists stock_adj_partner_idx on stock_adjustments (donation_partner_id) where donation_partner_id is not null;
-- ───────────── 6) Realtime for the new table ─────────────
do $$
begin
if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'publ
ic' and tablename = 'donation_partners') then
alter publication supabase_realtime add table public.donation_partners;
end if;
end $$;
-- ───────────── 7) Back-fill pack weights ─────────────
-- Items with weight 0 count as 0 kg, so their category never showed on the impact charts.
-- This reads "500 ml", "1 kg", "250 g", "1.5 L" and multi-packs like "6 x 200 g" from pack_size (1 ml counts as 1g).
-- Anything it cannot read stays 0: fix those in the app (Add stock -> Change product details).
update products p
set unit_weight_kg = round((x.m[1])::numeric * (x.m[2])::numeric * case x.m[3]
when 'kg' then 1 when 'l' then 1 when 'ltr' then 1 when 'litre' then 1 else 0.001 end, 3)
from (select id, regexp_match(lower(pack_size), '([0-9]+)\s*[x×*]\s*([0-9]+\.?[0-9]*)\s*(kg|gm|g|litre|ltr|l|ml)
\y') as m
from products where coalesce(unit_weight_kg, 0) = 0 and pack_size is not null) x
where x.id = p.id and x.m is not null and (x.m[1])::numeric > 0 and (x.m[2])::numeric > 0;
update products p
set unit_weight_kg = round((x.m[1])::numeric * case x.m[2]
when 'kg' then 1 when 'l' then 1 when 'ltr' then 1 when 'litre' then 1 else 0.001 end, 3)
from (select id, regexp_match(lower(pack_size), '([0-9]+\.?[0-9]*)\s*(kg|gm|g|litre|ltr|l|ml)\y') as m
from products where coalesce(unit_weight_kg, 0) = 0 and pack_size is not null
and lower(pack_size) !~ '[0-9]\s*[x×*]\s*[0-9]') x
where x.id = p.id and x.m is not null and (x.m[1])::numeric > 0;
-- ───────────── 8) Privileges for the new objects ─────────────
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
