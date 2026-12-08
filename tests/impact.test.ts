import { describe, expect, it } from 'vitest';
import { computeImpact, dailySeries, mergeDaily, mergeImpacts, type AdjRow } from '../lib/impact';
import { kgFromPack, effectiveKg } from '../lib/weight';

const day = (iso: string) => iso.slice(0, 10);
const adjs: AdjRow[] = [
  { at: '2026-12-07T10:00:00Z', quantity: 2, reason: 'sold', unit_price: 30, discount: 0.3, category: 'Dairy', unit_weight_kg: 0.5 },
  { at: '2026-12-07T11:00:00Z', quantity: 3, reason: 'donated', unit_price: null, discount: 0, category: 'Bakery', unit_weight_kg: 0 },
  { at: '2026-12-07T12:00:00Z', quantity: 1, reason: 'discarded', unit_price: null, discount: 0, category: 'Canned goods', unit_weight_kg: 0.4 },
  { at: '2026-12-06T12:00:00Z', quantity: 4, reason: 'sold', unit_price: 50, discount: 0, category: 'Dairy', unit_weight_kg: 0.5 },
];

describe('impact counts every category and every donation', () => {
  const imp = computeImpact(adjs, 0.2, {});
  it('counts whole items per category even with no weight', () => {
    expect(imp.byCategory['Dairy'].rescuedUnits).toBe(2);       // only the discounted sale counts as rescued
    expect(imp.byCategory['Bakery'].donatedUnits).toBe(3);
    expect(imp.byCategory['Canned goods'].wastedUnits).toBe(1);
  });
  it('reports how many items had no weight', () => {
    expect(imp.noWeightUnits).toBe(3);
  });
  it('shows donations in the daily chart data', () => {
    const d = dailySeries(adjs, 0.2, {}, 3, day, '2026-12-07');
    const last = d[d.length - 1];
    expect(last.date).toBe('2026-12-07');
    expect(last.donatedUnits).toBe(3);
    expect(last.wastedUnits).toBe(1);
    expect(last.units).toBe(2);
  });
});

describe('several shops add up', () => {
  it('merges totals and categories', () => {
    const a = computeImpact(adjs, 0.2, {}), b = computeImpact(adjs, 0.2, {});
    const m = mergeImpacts([a, b]);
    expect(m.R).toBe(a.R * 2);
    expect(m.byCategory['Bakery'].donatedUnits).toBe(6);
    expect(m.noWeightUnits).toBe(6);
  });
  it('merges daily points', () => {
    const d1 = dailySeries(adjs, 0.2, {}, 2, day, '2026-12-07');
    const m = mergeDaily([d1, d1]);
    expect(m[1].donatedUnits).toBe(6);
  });
});

describe('weight from pack size', () => {
  const cases: [string, number][] = [
    ['500 ml', 0.5], ['1 L', 1], ['250g', 0.25], ['1kg', 1], ['6 x 50 g', 0.3], ['2x1L', 2], ['200 GM', 0.2], ['12 pcs', 0], ['', 0],
  ];
  for (const [txt, kg] of cases) it(txt || '(empty)', () => expect(kgFromPack(txt)).toBe(kg));
  it('prefers the weight that was typed', () => {
    expect(effectiveKg(0.75, '500 ml')).toBe(0.75);
    expect(effectiveKg(0, '500 ml')).toBe(0.5);
  });
});
