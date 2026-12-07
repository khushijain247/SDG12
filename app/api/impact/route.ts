import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { buildSeries, computeImpact, type AdjRow } from '@/lib/impact';
import { fetchAll } from '@/lib/fetchAll';
import { periodStartIST } from '@/lib/time';
import { listShops, resolveShop } from '@/lib/shop';
// Public, read-only, aggregated numbers only (no individual sales, no cost prices).
export const dynamic = 'force-dynamic';
const HEADERS = { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' };
const PERIODS = ['today', 'week', 'month', 'all'] as const;
export async function GET(req: Request) {
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) return NextResponse.json({ error: 'Impact page not configured (SUPABASE_SERVICE_ROLE_KEY missing).' }, { status: 503 });
try {
const sb = createClient(url, key, { auth: { persistSession: false } });
const { shop: store, error: se } = await resolveShop(sb, new URL(req.url).searchParams.get('shop'));
if (se) throw new Error('store');
const shops = await listShops(sb);
if (!store) return NextResponse.json({ store: null, shops, periods: null, updated: new Date().toISOString() },
{ headers: HEADERS });
const baseCols = 'id,at,quantity,reason,unit_price,discount,batches(products(category,unit_weight_kg))';
const fetchAdj = (cols: string) => fetchAll((a, b) => sb.from('stock_adjustments').select(cols).eq('store_id',
store.id).order('id').range(a, b));
const [ss, cs, adjRaw, batches] = await Promise.all([
sb.from('store_settings').select('p_full,ef_source').eq('store_id', store.id).maybeSingle(),
sb.from('category_settings').select('category,ef_kgco2e_per_kg').eq('store_id', store.id),
// newer databases also return who a donation went to; older ones fall back to the plain query
fetchAdj(`${baseCols},recipient_name,donation_partners(name)`).catch(() => fetchAdj(baseCols)),
fetchAll((a, b) => sb.from('batches').select('id,received_qty,created_at').eq('store_id', store.id).order('id').range(a, b)),
]);
if (ss.error || cs.error) throw new Error((ss.error ?? cs.error)!.message);
const pFull = Number(ss.data?.p_full ?? 0.2);
const ef: Record<string, number | null> = Object.fromEntries((cs.data ?? []).map((c) => [c.category, c.ef_kgco2e_per_kg == null ? null : Number(c.ef_kgco2e_per_kg)]));
const adjs: AdjRow[] = (adjRaw as any[]).map((a) => ({
at: a.at, quantity: a.quantity, reason: a.reason,
unit_price: a.unit_price == null ? null : Number(a.unit_price), discount: a.discount == null ? 0 : Number(a.discount),
category: a.batches?.products?.category ?? 'Other', unit_weight_kg: Number(a.batches?.products?.unit_weight_kg ?? 0),
recipient: a.recipient_name || a.donation_partners?.name || null,
}));
const periods: Record<string, unknown> = {};
for (const p of PERIODS) {
const from = periodStartIST(p);
const inRange = (iso: string) => !from || new Date(iso) >= from;
const imp = computeImpact(adjs.filter((a) => inRange(a.at)), pFull, ef);
const received = batches.filter((b: any) => inRange(b.created_at)).reduce((s: number, b: any) => s + b.received_qty, 0);
periods[p] = { ...imp, received, wastage: received ? imp.discarded / received : null };
}
return NextResponse.json({
store: { id: store.id, name: store.name, city: store.city, slug: store.slug }, shops,
pFull, efSource: ss.data?.ef_source ?? '', periods,
series: { daily: buildSeries(adjs, pFull, 'daily'), monthly: buildSeries(adjs, pFull, 'monthly') },
updated: new Date().toISOString(),
}, { headers: HEADERS });
} catch {
return NextResponse.json({ error: 'Could not load impact numbers.' }, { status: 500 });
}
}
