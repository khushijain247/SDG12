import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { priceInventory } from '@/lib/pricing';
import { todayIST } from '@/lib/time';

export const dynamic = 'force-dynamic';
const HEADERS = { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30' };

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: 'Deals page not configured (SUPABASE_SERVICE_ROLE_KEY missing).' }, { status: 503 });
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });

  const { data: stores, error: se } = await sb.from('stores').select('id,name,city').order('created_at', { ascending: false });
  if (se) return NextResponse.json({ error: 'Could not load deals.' }, { status: 500 });
  if (!stores || stores.length === 0) {
    return NextResponse.json({ store: null, deals: [], updated: new Date().toISOString() }, { headers: HEADERS });
  }

  let store = stores[0];
  for (const candidate of stores) {
    const { count } = await sb
      .from('batches')
      .select('id', { count: 'exact', head: true })
      .eq('store_id', candidate.id)
      .gt('quantity', 0);
    if ((count ?? 0) > 0) {
      store = candidate;
      break;
    }
  }

  const [b, s] = await Promise.all([
    sb.from('batches').select('*').eq('store_id', store.id).gt('quantity', 0).gte('expiry_date', todayIST()),
    sb.from('category_settings').select('*').eq('store_id', store.id),
  ]);
  if (b.error || s.error) return NextResponse.json({ error: 'Could not load deals.' }, { status: 500 });

  const productIds = Array.from(new Set((b.data ?? []).map((x) => x.product_id).filter(Boolean)));
  const p = productIds.length
    ? await sb.from('products').select('*').in('id', productIds)
    : { data: [], error: null };
  if (p.error) return NextResponse.json({ error: 'Could not load deals.' }, { status: 500 });

  const priced = priceInventory(
    (p.data ?? []).map((x) => ({ ...x, mrp: +x.mrp, unit_weight_kg: +x.unit_weight_kg })),
    (b.data ?? []).map((x) => ({ ...x, cost_price: +x.cost_price })),
    (s.data ?? []).map((x) => ({ ...x, t_days: +x.t_days, d_max: +x.d_max, k: +x.k, delta: +x.delta })),
  );

  const deals = priced
    .filter((d) => d.result.price != null && d.result.discount > 0)
    .sort((a, b) => a.hoursLeft - b.hoursLeft)
    .map((d) => ({
      id: d.id, name: d.product.name, brand: d.product.brand, category: d.product.category, pack: d.product.pack_size,
      photo: d.product.photo_url, mrp: d.product.mrp, price: d.result.price, discount: d.result.discount,
      expiry: d.expiry_date, hoursLeft: d.hoursLeft, left: d.quantity,
    }));

  return NextResponse.json({ store: { name: store.name, city: store.city }, deals, updated: new Date().toISOString() }, { headers: HEADERS });
}
