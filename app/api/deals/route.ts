import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { priceInventory } from '@/lib/pricing';
import { fetchAll } from '@/lib/fetchAll';
import { listedShops, serviceClientEnv } from '@/lib/publicShops';
import { todayIST } from '@/lib/time';

// Always computed fresh: prices step down with the clock. The CDN may reuse a response for a few seconds only.
export const dynamic = 'force-dynamic';
const HEADERS = { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' };

// Public: prices computed on the server so cost prices are never sent to the browser.
//   ?shop=<id>   which shop to show (default: the shop with the most deals right now)
// Returns EVERY item still on the shelf (with its discount, 0 if none yet), so items that expire
// within hours are never hidden; the page splits them into "Deals" and "Everything on the shelf".
export async function GET(req: Request) {
  const { url, key } = serviceClientEnv();
  if (!url || !key) return NextResponse.json({ error: 'not_configured', detail: 'SUPABASE_SERVICE_ROLE_KEY is missing on the server.' }, { status: 503 });

  try {
    const sb = createClient(url, key, { auth: { persistSession: false } });
    const shops = await listedShops(sb);
    if (!shops.length) return NextResponse.json({ shops: [], store: null, items: [], counts: { onShelf: 0, deals: 0 }, updated: new Date().toISOString() }, { headers: HEADERS });

    const ids = shops.map((s) => s.id);
    const [p, b, s] = await Promise.all([
      fetchAll((a, z) => sb.from('products').select('*').in('store_id', ids).order('id').range(a, z)),
      fetchAll((a, z) => sb.from('batches').select('*').in('store_id', ids).gt('quantity', 0).gte('expiry_date', todayIST()).order('id').range(a, z)),
      sb.from('category_settings').select('*').in('store_id', ids),
    ]);
    if (s.error) throw new Error(s.error.message);

    const perShop = shops.map((shop) => {
      const priced = priceInventory(
        p.filter((x: any) => x.store_id === shop.id).map((x: any) => ({ ...x, mrp: +x.mrp, unit_weight_kg: +x.unit_weight_kg })),
        b.filter((x: any) => x.store_id === shop.id).map((x: any) => ({ ...x, cost_price: +x.cost_price })),
        (s.data ?? []).filter((x: any) => x.store_id === shop.id).map((x: any) => ({ ...x, t_days: +x.t_days, d_max: +x.d_max, k: +x.k, delta: +x.delta })),
      ).filter((d) => d.result.price != null && d.quantity > 0);
      return { shop, priced };
    });

    const summary = perShop.map(({ shop, priced }) => ({
      id: shop.id, name: shop.name, city: shop.city, lat: shop.lat, lng: shop.lng,
      deals: priced.filter((d) => d.result.discount > 0).length, onShelf: priced.length,
    }));
    summary.sort((a, z) => z.deals - a.deals || z.onShelf - a.onShelf);

    const want = new URL(req.url).searchParams.get('shop');
    const chosenId = want && ids.includes(want) ? want : summary[0].id;
    const chosen = perShop.find((x) => x.shop.id === chosenId)!;

    const toItem = (d: any) => ({
      id: d.id, name: d.product.name, brand: d.product.brand, category: d.product.category, pack: d.product.pack_size,
      photo: d.product.photo_url, mrp: d.product.mrp, price: d.result.price, discount: d.result.discount,
      expiry: d.expiry_date, hoursLeft: d.hoursLeft, left: d.quantity,
      // days until the automatic discount starts (only for items not discounted yet)
      dropsInDays: d.result.discount > 0 ? 0 : Math.max(0, Math.ceil((d.hoursLeft - 24 * d.params.t_days) / 24)),
    });
    const items = chosen.priced
      .sort((a, z) => (z.result.discount > 0 ? 1 : 0) - (a.result.discount > 0 ? 1 : 0) || a.hoursLeft - z.hoursLeft)
      .map(toItem);

    // ?q=milk → matching items from EVERY public shop, cheapest first (so a customer can compare prices)
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 60);
    let results: any[] | undefined;
    if (q.length >= 2) {
      const words = q.split(/\s+/);
      results = [];
      for (const { shop, priced } of perShop) {
        for (const d of priced) {
          const hay = `${d.product.name} ${d.product.brand ?? ''} ${d.product.category} ${d.product.pack_size ?? ''}`.toLowerCase();
          if (words.every((w) => hay.includes(w))) results.push({ ...toItem(d), shopId: shop.id, shopName: shop.name, shopCity: shop.city, lat: shop.lat, lng: shop.lng });
        }
      }
      results.sort((a, z) => a.price - z.price || a.hoursLeft - z.hoursLeft);
      results = results.slice(0, 100);
    }

    return NextResponse.json({
      shops: summary, store: chosen.shop, items, results,
      counts: { onShelf: items.length, deals: items.filter((i) => i.discount > 0).length },
      updated: new Date().toISOString(),
    }, { headers: HEADERS });
  } catch (e: any) {
    return NextResponse.json({ error: 'failed', detail: String(e?.message ?? e) }, { status: 500 });
  }
}
