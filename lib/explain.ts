import { computePrice, inr, pct, type CategoryParams, type PricedBatch } from './pricing';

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

/** One plain sentence on why a batch costs what it costs today. */
export function whyPrice(b: PricedBatch): string {
  const r = b.result;
  if (r.price == null) return 'This item has expired, so it can’t be sold.';
  if (r.source === 'override') return 'You set this price by hand, so the automatic rule is switched off for this batch.';
  const left = b.daysLeft <= 1 ? 'expires today or tomorrow' : `has ${b.daysLeft} days left`;
  if (r.floorApplied) return `The rule wanted a lower price, but this is the lowest price you allow (${inr(b.floor_price ?? b.cost_price)}), so it stops here.`;
  if (r.freshCapApplied) return 'Kept lower than the newer stock of the same product, so customers prefer to buy the older pack first.';
  if (r.discount <= 0) return `No discount yet. Discounting starts ${b.params.t_days} days before expiry.`;
  return `${pct(r.discount)} off because it ${left}. The closer to expiry, the bigger the discount, up to ${pct(b.params.d_max)}.`;
}
