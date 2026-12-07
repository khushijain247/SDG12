// Server-side helpers for the public pages (/deals, /impact). Used with the service-role client only.
import type { SupabaseClient } from '@supabase/supabase-js';
export type PublicShop = {
id: string; name: string; city: string | null; phone: string; address: string; hours: string;
lat: number | null; lng: number | null; slug: string | null;
};
const TIERS = [
'id,name,city,phone,address,hours,lat,lng,slug,created_at', // after migration-v3.sql
'id,name,city,phone,address,hours,created_at', // after migration-friendly.sql
'id,name,city,created_at', // oldest database
];
/**
* Pick the shop to show. `?shop=` may be a shop id or slug; with no parameter the oldest shop is used
* (same behaviour as before, so single-shop installs are unchanged). Works on databases that have not run the newe
st migrations.
*/
export async function resolveShop(sb: SupabaseClient, param: string | null): Promise<{ shop: PublicShop | null; error: boolean }> {
for (const cols of TIERS) {
let q = sb.from('stores').select(cols).order('created_at').limit(1);
if (param) {
const isUuid = /^[0-9a-f-]{36}$/i.test(param);
if (isUuid) q = q.eq('id', param);
else if (cols.includes('slug')) q = q.eq('slug', param);
else return { shop: null, error: false };
}
const { data, error } = await q.maybeSingle();
if (error) { if (/column|schema cache/i.test(error.message)) continue; return { shop: null, error: true }; }
const d = data as any;
if (!d) return { shop: null, error: false };
return {
shop: {
id: d.id, name: d.name, city: d.city ?? null, phone: d.phone ?? '', address: d.address ?? '', hours: d.hours ?? '',lat: d.lat ?? null, lng: d.lng ?? null, slug: d.slug ?? null,
},
error: false,
};
}
return { shop: null, error: true };
}
/** All shops for the "choose a shop" picker. Empty on older databases. */
export async function listShops(sb: SupabaseClient): Promise<{ id: string; name: string; city: string | null; slug:
string | null }[]> {
for (const cols of ['id,name,city,slug,created_at', 'id,name,city,created_at']) {
const { data, error } = await sb.from('stores').select(cols).order('created_at').limit(200);
if (!error) return (data as any[]).map((d) => ({ id: d.id, name: d.name, city: d.city ?? null, slug: d.slug ??
null }));
}
return [];
}
