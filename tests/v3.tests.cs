import { describe, expect, it } from 'vitest';
import { buildSeries, computeImpact, type AdjRow } from '../lib/impact';
import { guessExpiry } from '../lib/ocrDate';
import { distanceKm, parseOverpass, phoneDigits, sortByDistance, telLink, whatsappLink } from '../lib/geo';
const now = new Date('2026-12-07T10:00:00Z');
const row = (o: Partial<AdjRow>): AdjRow => ({ at: '2026-12-06T10:00:00Z', quantity: 1, reason: 'sold', unit_price:
40, discount: 0.2, category: 'Dairy', unit_weight_kg: 0.5, ...o });
describe('impact: every category shows, not only dairy', () => {
const r = computeImpact([
row({ category: 'Dairy', quantity: 4 }),
row({ category: 'Bakery', quantity: 3, unit_weight_kg: 0.25 }),
row({ category: 'Beverages', quantity: 2, unit_weight_kg: 0 }), // weight never entered
row({ category: 'Dry staples', reason: 'discarded', quantity: 1, unit_weight_kg: 1, discount: 0 }),
row({ category: 'Canned goods', reason: 'donated', quantity: 5, unit_weight_kg: 0.4, discount: 0, recipient: 'Robin Hood Army' }),
row({ category: 'Fresh produce', quantity: 9, discount: 0 }), // full-price sale: not an impact row
], 0.2, {});
it('counts units per category even when the weight is 0', () => {
expect(r.byCategory['Beverages'].units).toBe(2);
expect(r.byCategory['Beverages'].noWeightUnits).toBe(2);
expect(r.byCategory['Dairy'].units).toBe(4);
expect(r.byCategory['Bakery'].rescuedKg).toBeCloseTo(0.8 * 3 * 0.25);
expect(r.byCategory['Dry staples'].wastedKg).toBe(1);
expect(r.byCategory['Canned goods'].donatedKg).toBeCloseTo(2);
});
it('full-price sales have no impact units', () => expect(r.byCategory['Fresh produce'].units).toBe(0));
it('tracks who donations went to', () => expect(r.byRecipient['Robin Hood Army']).toEqual({ kg: 2, units: 5 }));
});
describe('impact time series', () => {
const adjs = [
row({ at: '2026-12-06T10:00:00Z', quantity: 10 }), // 8 kg after p_full 0.2 →0.8*10*0.5 = 4
row({ at: '2026-12-06T12:00:00Z', reason: 'discarded', quantity: 2, discount: 0 }), // 1 kg wasted
row({ at: '2026-11-15T10:00:00Z', quantity: 2 }),
];
it('daily has 30 steady buckets ending today (IST)', () => {
const d = buildSeries(adjs, 0.2, 'daily', now);
expect(d).toHaveLength(30);
expect(d[29].key).toBe('2026-12-07');
const y = d.find((p) => p.key === '2026-12-06')!;
expect(y.good).toBeCloseTo(4); expect(y.bad).toBeCloseTo(1);
});
it('monthly has 12 buckets', () => {
const m = buildSeries(adjs, 0.2, 'monthly', now);
expect(m).toHaveLength(12);
expect(m.find((p) => p.key === '2026-11')!.good).toBeCloseTo(0.8);
});
it('a sale just after IST midnight lands on the IST day', () => {
const d = buildSeries([row({ at: '2026-12-06T19:00:00Z', quantity: 1 })], 0, 'daily', now); // 00:30 IST on the
7th
expect(d.find((p) => p.key === '2026-12-07')!.good).toBeCloseTo(0.5);
});
});
describe('expiry date from photo text', () => {
const g = (t: string) => guessExpiry(t, now);
it.each([
['EXP: 08/27 MRP Rs 12.50', '2027-08-31'],
['MRP 12.50 INCL TAXES', null],
['PKD 15 NOV 2026 BEST BEFORE 6 MONTHS FROM PACKING', '2027-05-15'],
['USE BY 3 DAYS FROM PKD 05/12/2026', '2026-12-08'],
['EXP 2O/I2/2O26', '2026-12-20'],
['EXP 12DEC26', '2026-12-12'],
['Exp. Date: 12 2027', '2027-12-31'],
['B.NO A123 MFG 20/08/25 BB 19/02/27', '2027-02-19'],
])('%s', (t, want) => expect(g(t as string)).toBe(want));
});
describe('geo helpers', () => {
it('haversine: Bengaluru MG Road → Majestic ≈ 3–4 km', () => {
const km = distanceKm({ lat: 12.9756, lng: 77.6068 }, { lat: 12.9767, lng: 77.5713 });
expect(km).toBeGreaterThan(3.5); expect(km).toBeLessThan(4.5);
});
it('sorts nearest first, unknown locations last', () => {
const s = sortByDistance([{ n: 'far', lat: 13.2, lng: 77.6 }, { n: 'none', lat: null, lng: null }, { n: 'near',
lat: 12.98, lng: 77.6 }], { lat: 12.97, lng: 77.6 });
expect(s.map((x) => x.n)).toEqual(['near', 'far', 'none']);
});
it('phone links add +91 to 10-digit numbers', () => {
expect(phoneDigits('98765 43210')).toBe('919876543210');
expect(telLink('098765 43210')).toBe('tel:+919876543210');
expect(whatsappLink('+91 98765 43210', 'hi there')).toBe('https://wa.me/919876543210?text=hi%20there');
expect(telLink('')).toBe('');
});
it('parses Overpass results, drops unnamed ones, sorts by distance', () => {
const json = { elements: [
{ type: 'node', id: 1, lat: 12.99, lon: 77.6, tags: { name: 'City Food Bank', amenity: 'food_bank', phone: '+91 80 1234 5678; +91 99999 99999', 'addr:street': 'MG Road' } },
{ type: 'way', id: 2, center: { lat: 12.971, lon: 77.601 }, tags: { name: 'Hope Shelter', social_facility: 'shelter' } },
{ type: 'node', id: 3, lat: 12.98, lon: 77.6, tags: { amenity: 'food_bank' } },
] };
const r = parseOverpass(json, { lat: 12.97, lng: 77.6 });
expect(r.map((p) => p.name)).toEqual(['Hope Shelter', 'City Food Bank']);
expect(r[1].kind).toBe('food_bank'); expect(r[1].phone).toBe('+91 80 1234 5678'); expect(r[0].kind).toBe('shelter');
});
});