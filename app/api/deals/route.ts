import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_PARAMS, priceInventory } from '@/lib/pricing';
import { todayIST } from '@/lib/time';
import { listShops, resolveShop } from '@/lib/shop';
// Always computed fresh: prices step down with the clock. The CDN may reuse a response for a few seconds only.
export const dynamic = 'force-dynamic';
const HEADERS = { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30' };
// Public: prices computed on the server so cost prices are never sent to the browser.
// ?shop=<id or slug> picks a shop when there are several. Without it the oldest shop is shown (as before).
export async function GET(req: Request) {
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) return NextResponse.json({ error: 'Deals page not configured (SUPABASE_SERVICE_ROLE_KEY missing).' }, { status: 503 });
const sb = createClient(url, key, { auth: { persistSession: false } });
const { shop: store, error: se } = await resolveShop(sb, new URL(req.url).searchParams.get('shop'));
if (se) return NextResponse.json({ error: 'Could not load deals.' }, { status: 500 });
const shops = await listShops(sb);
if (!store) return NextResponse.json({ store: null, shops, deals: [], upcoming: [], updated: new Date().toISOString() }, { headers: HEADERS });
const [p, b, s] = await Promise.all([
sb.from('products').select('*').eq('store_id', store.id),
sb.from('batches').select('*').eq('store_id', store.id).gt('quantity', 0).gte('expiry_date', todayIST()),
sb.from('category_settings').select('*').eq('store_id', store.id),
]);
if (p.error || b.error || s.error) return NextResponse.json({ error: 'Could not load deals.' }, { status: 500 });
const priced = priceInventory(
(p.data ?? []).map((x) => ({ ...x, mrp: +x.mrp, unit_weight_kg: +x.unit_weight_kg })),
(b.data ?? []).map((x) => ({ ...x, cost_price: +x.cost_price })),
(s.data ?? []).map((x) => ({ ...x, t_days: +x.t_days, d_max: +x.d_max, k: +x.k, delta: +x.delta })),
);
const live = priced.filter((d) => d.result.price != null);
const toDeal = (d: (typeof priced)[number]) => ({
id: d.id, name: d.product.name, brand: d.product.brand, category: d.product.category, pack: d.product.pack_size,
photo: d.product.photo_url, mrp: d.product.mrp, price: d.result.price, discount: d.result.discount,
expiry: d.expiry_date, hoursLeft: d.hoursLeft, left: d.quantity,
});
const deals = live.filter((d) => d.result.discount > 0).sort((a, b) => a.hoursLeft - b.hoursLeft).map(toDeal);
// Items that are on the shelf but not discounted yet, with the date their price starts to fall.
// This keeps the page useful on days when nothing is in its discount window.
const upcoming = live
.filter((d) => d.result.discount <= 0 && d.result.source === 'rule')
.map((d) => {
const T = (d.params ?? DEFAULT_PARAMS).t_days;
const start = new Date(new Date(`${d.expiry_date}T12:00:00+05:30`).getTime() - T * 86_400_000);
return { ...toDeal(d), startsOn: start.toISOString().slice(0, 10), atFloor: d.result.floorApplied };
})
.sort((a, b) => a.startsOn.localeCompare(b.startsOn))
.slice(0, 12);
return NextResponse.json({
store: { id: store.id, name: store.name, city: store.city, slug: store.slug, phone: store.phone, address: store.address, hours: store.hours, lat: store.lat, lng: store.lng },
shops, deals, upcoming, updated: new Date().toISOString(),
}, { headers: HEADERS });
}
