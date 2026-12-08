import { computePrice, inr, pct, type CategoryParams, type PricedBatch } from './pricing';
import { tr } from './i18n';

/** "With 3 days left" style examples for the Settings page, using the numbers being typed. */
export function previewPrices(params: CategoryParams, mrp = 100) {
  const T = params.t_days;
  if (!(T > 0)) return [];
  const days = Array.from(new Set([Math.max(1, Math.round(T)), Math.max(1, Math.round(T / 2)), 1])).sort((a, b) => b - a);
  return days.map((d) => {
    const r = computePrice({ mrp, cost: 0, hoursLeft: d * 24, params });
    return { days: d, price: r.price ?? mrp, off: r.discount };
  });
}

export function previewSentence(label: string, params: CategoryParams, mrp = 100): string {
  const rows = previewPrices(params, mrp);
  if (!rows.length) return '';
  return rows.map((r) => `${r.days} day${r.days === 1 ? '' : 's'} left: ${inr(r.price)}${r.off > 0 ? ` (${pct(r.off)} off)` : ''}`).join(' · ');
}

/** One plain sentence on why a batch costs what it costs today, in the chosen language. */
export function whyPrice(b: PricedBatch, tt: (key: string, vars?: Record<string, string | number>) => string = tr): string {
  const r = b.result;
  if (r.price == null) return tt('why.expired');
  if (r.source === 'override') return tt('why.hand');
  if (r.floorApplied) return tt('why.floor', { p: inr(b.floor_price ?? b.cost_price) });
  if (r.freshCapApplied) return tt('why.fresh');
  if (r.discount <= 0) return tt('why.none', { n: b.params.t_days });
  if (b.daysLeft <= 1) return tt('why.soon', { p: pct(r.discount), max: pct(b.params.d_max) });
  return tt('why.days', { p: pct(r.discount), d: b.daysLeft, max: pct(b.params.d_max) });
}
