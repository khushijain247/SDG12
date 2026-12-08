// One place that turns raw sales records into the numbers shown on BOTH the public Impact page
// and the owner's Report page. Both pages render the same component from this same payload,
// so they can never disagree.
import type { SupabaseClient } from '@supabase/supabase-js';
import { computeImpact, dailySeries, mergeDaily, mergeImpacts, type AdjRow, type DayPoint, type Impact } from './impact';
import { fetchAll } from './fetchAll';
import { dayIST, periodStartIST, todayIST } from './time';
import { effectiveKg } from './weight';

export type Period = 'today' | 'week' | 'month' | 'all';
export const PERIODS: Period[] = ['today', 'week', 'month', 'all'];
export type PeriodData = Impact & { received: number; wastage: number | null };
export type ImpactPayload = {
  /** the shops included in these numbers */
  shops: { id: string; name: string; city: string | null }[];
  periods: Record<Period, PeriodData>;
  daily: DayPoint[];
  pFull: number | null;
  efSource: string;
  updated: string;
};

export async function buildImpact(sb: SupabaseClient, shops: { id: string; name: string; city: string | null }[]): Promise<ImpactPayload> {
  const ids = shops.map((s) => s.id);
  const [ss, cs, adjRaw, batches] = await Promise.all([
    sb.from('store_settings').select('store_id,p_full,ef_source').in('store_id', ids),
    sb.from('category_settings').select('store_id,category,ef_kgco2e_per_kg').in('store_id', ids),
    fetchAll((a, b) => sb.from('stock_adjustments')
      .select('id,store_id,at,quantity,reason,unit_price,discount,batches(products(category,unit_weight_kg,pack_size))')
      .in('store_id', ids).order('id').range(a, b)),
    fetchAll((a, b) => sb.from('batches').select('id,store_id,received_qty,created_at').in('store_id', ids).order('id').range(a, b)),
  ]);
  if (ss.error) throw new Error(ss.error.message);
  if (cs.error) throw new Error(cs.error.message);

  const today = todayIST();
  const perShop = shops.map((shop) => {
    const settings = (ss.data ?? []).find((x: any) => x.store_id === shop.id);
    const pFull = Number(settings?.p_full ?? 0.2);
    const ef: Record<string, number | null> = Object.fromEntries(
      (cs.data ?? []).filter((c: any) => c.store_id === shop.id).map((c: any) => [c.category, c.ef_kgco2e_per_kg == null ? null : Number(c.ef_kgco2e_per_kg)]));
    const adjs: AdjRow[] = adjRaw.filter((a: any) => a.store_id === shop.id).map((a: any) => ({
      at: a.at, quantity: a.quantity, reason: a.reason,
      unit_price: a.unit_price == null ? null : Number(a.unit_price), discount: a.discount == null ? 0 : Number(a.discount),
      category: a.batches?.products?.category ?? 'Other',
      // items entered without a weight still count: we read it from the pack size ("500 ml" → 0.5 kg)
      unit_weight_kg: effectiveKg(a.batches?.products?.unit_weight_kg, a.batches?.products?.pack_size),
    }));
    const recv = batches.filter((b: any) => b.store_id === shop.id);
    return { pFull, efSource: settings?.ef_source ?? '', ef, adjs, recv };
  });

  const periods = {} as Record<Period, PeriodData>;
  for (const p of PERIODS) {
    const from = periodStartIST(p);
    const inRange = (iso: string) => !from || new Date(iso) >= from;
    const imp = mergeImpacts(perShop.map((s) => computeImpact(s.adjs.filter((a) => inRange(a.at)), s.pFull, s.ef)));
    const received = perShop.reduce((sum, s) => sum + s.recv.filter((b: any) => inRange(b.created_at)).reduce((t: number, b: any) => t + b.received_qty, 0), 0);
    periods[p] = { ...imp, received, wastage: received ? imp.discarded / received : null };
  }

  const daily = mergeDaily(perShop.map((s) => dailySeries(s.adjs, s.pFull, s.ef, 30, dayIST, today)));
  const pf = [...new Set(perShop.map((s) => s.pFull))];
  const sources = [...new Set(perShop.map((s) => s.efSource).filter((x) => x && x !== 'Not set'))];

  return {
    shops, periods, daily,
    pFull: pf.length === 1 ? pf[0] : null,
    efSource: sources.join('; '),
    updated: new Date().toISOString(),
  };
}
