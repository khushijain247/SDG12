import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { buildImpact } from '@/lib/impactData';
import { listedShops, serviceClientEnv } from '@/lib/publicShops';

// Public, read-only, aggregated numbers only (no individual sales, no cost prices).
export const dynamic = 'force-dynamic';
const HEADERS = { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' };

// ?shop=<id>  → one shop;   no parameter → all shops that chose to be public
export async function GET(req: Request) {
  const { url, key } = serviceClientEnv();
  if (!url || !key) return NextResponse.json({ error: 'not_configured', detail: 'SUPABASE_SERVICE_ROLE_KEY is missing on the server.' }, { status: 503 });
  try {
    const sb = createClient(url, key, { auth: { persistSession: false } });
    const shops = await listedShops(sb);
    const want = new URL(req.url).searchParams.get('shop');
    const chosen = want && want !== 'all' ? shops.filter((s) => s.id === want) : shops;
    const list = shops.map((s) => ({ id: s.id, name: s.name, city: s.city }));
    if (!chosen.length) return NextResponse.json({ allShops: list, payload: null, updated: new Date().toISOString() }, { headers: HEADERS });
    const payload = await buildImpact(sb, chosen.map((s) => ({ id: s.id, name: s.name, city: s.city })));
    return NextResponse.json({ allShops: list, selected: want && want !== 'all' ? want : 'all', payload, updated: payload.updated }, { headers: HEADERS });
  } catch (e: any) {
    return NextResponse.json({ error: 'failed', detail: String(e?.message ?? e) }, { status: 500 });
  }
}
