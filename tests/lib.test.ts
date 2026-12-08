import { describe, expect, it } from 'vitest';
import { computePrice, statusFor, round05, priceInventory } from '../lib/pricing';
import { parseGS1 } from '../lib/gs1';
import { guessExpiry } from '../lib/ocrDate';
import { computeImpact } from '../lib/impact';
import { parseCSV } from '../lib/csv';

const dairy = { t_days: 3, d_max: 0.4, k: 1.5, delta: 0.85 };

describe('pricing — spec worked example', () => {
  it('36 h → ₹43.0', () => {
    const r = computePrice({ mrp: 50, cost: 38, hoursLeft: 36, params: dairy });
    expect(r.ruleDiscount).toBeCloseTo(0.1414, 3);
    expect(r.raw).toBeCloseTo(42.93, 2);
    expect(r.price).toBe(43);
    expect(r.floorApplied).toBe(false);
  });
  it('12 h → floor ₹38', () => {
    const r = computePrice({ mrp: 50, cost: 38, hoursLeft: 12, params: dairy });
    expect(r.ruleDiscount).toBeCloseTo(0.3043, 3);
    expect(r.price).toBe(38);
    expect(r.floorApplied).toBe(true);
  });
  it('no discount outside window, never above MRP', () => {
    expect(computePrice({ mrp: 50, cost: 38, hoursLeft: 100, params: dairy }).price).toBe(50);
    expect(computePrice({ mrp: 50, cost: 60, hoursLeft: 10, params: dairy }).price).toBe(50);
  });
  it('expired → no price', () => {
    expect(computePrice({ mrp: 50, cost: 38, hoursLeft: -1, params: dairy }).price).toBeNull();
  });
  it('salvage floor below cost', () => {
    expect(computePrice({ mrp: 50, cost: 38, floor: 20, hoursLeft: 12, params: dairy }).price).toBe(35);
  });
  it('stock pressure: will sell out anyway → no markdown', () => {
    const r = computePrice({ mrp: 50, cost: 10, hoursLeft: 36, params: dairy, stock: 0, lambda: 10 });
    expect(r.price).toBe(50);
  });
  it('fresher batch cap δ·P_fresh', () => {
    const r = computePrice({ mrp: 50, cost: 10, hoursLeft: 60, params: dairy, freshPrice: 50 });
    expect(r.price).toBe(42.5);
    expect(r.freshCapApplied).toBe(true);
  });
  it('override and rounding', () => {
    expect(computePrice({ mrp: 50, cost: 38, hoursLeft: 12, params: dairy, override: 30 }).price).toBe(30);
    expect(round05(42.74)).toBe(42.5);
    expect(round05(42.76)).toBe(43);
  });
  it('status bands', () => {
    expect(statusFor(200, 3)).toBe('Fresh');
    expect(statusFor(100, 3)).toBe('Watch');
    expect(statusFor(50, 3)).toBe('Markdown');
    expect(statusFor(10, 3)).toBe('Critical');
    expect(statusFor(0, 3)).toBe('Expired');
  });
  it('priceInventory applies fresher-batch rule', () => {
    const now = new Date('2026-12-05T10:00:00+05:30');
    const product = { id: 'p', barcode: null, name: 'Milk', brand: null, category: 'Dairy', pack_size: null, unit_weight_kg: 0.5, mrp: 50, avg_daily_sales: null, photo_url: null };
    const b = (id: string, exp: string) => ({ id, product_id: 'p', expiry_date: exp, lot: null, quantity: 5, received_qty: 5, cost_price: 10, floor_price: null, override_price: null, override_reason: null, created_at: '' });
    const out = priceInventory([product], [b('old', '2026-12-07'), b('new', '2026-12-20')], [{ category: 'Dairy', ...dairy, ef_kgco2e_per_kg: null }], now);
    expect(out.find((x) => x.id === 'old')!.result.freshCapApplied).toBe(true);
  });
});

describe('GS1', () => {
  it('raw DataMatrix with GS separator', () => {
    const r = parseGS1('01089012345678901726123110LOT42');
    expect(r?.barcode).toBe('8901234567890');
    expect(r?.expiry).toBe('2026-12-31');
    expect(r?.lot).toBe('LOT42');
  });
  it('lot before expiry with GS', () => {
    const r = parseGS1(']d2010890123456789010AB12\x1d17270100');
    expect(r?.lot).toBe('AB12');
    expect(r?.expiry).toBe('2027-01-31');
  });
  it('human readable', () => {
    const r = parseGS1('(01)08901234567890(17)270215(10)X9');
    expect(r?.expiry).toBe('2027-02-15');
    expect(r?.lot).toBe('X9');
  });
  it('plain EAN is not GS1', () => expect(parseGS1('8901234567890')).toBeNull());
});

describe('OCR date', () => {
  it('prefers date after EXP', () => {
    expect(guessExpiry('MFD 01/11/2026 EXP 15/12/2026 MRP 50')).toBe('2026-12-15');
  });
  it('month-year', () => expect(guessExpiry('BEST BEFORE DEC 2026')).toBe('2026-12-31'));
  it('falls back to latest', () => expect(guessExpiry('10.10.26  10.01.27')).toBe('2027-01-10'));
});

describe('impact', () => {
  it('formulas and donation counted once', () => {
    const r = computeImpact([
      { at: '', quantity: 10, reason: 'sold', unit_price: 40, discount: 0.2, category: 'Dairy', unit_weight_kg: 0.5 },
      { at: '', quantity: 5, reason: 'sold', unit_price: 50, discount: 0, category: 'Dairy', unit_weight_kg: 0.5 },
      { at: '', quantity: 4, reason: 'donated', unit_price: null, discount: 0, category: 'Bakery', unit_weight_kg: 0.25 },
      { at: '', quantity: 2, reason: 'discarded', unit_price: null, discount: 0, category: 'Dairy', unit_weight_kg: 0.5 },
    ], 0.2, { Dairy: 3, Bakery: null });
    expect(r.R).toBe(10);
    expect(r.Radj).toBe(8);
    expect(r.W).toBeCloseTo(4 + 1);
    expect(r.M).toBeCloseTo(320);
    expect(r.E).toBeCloseTo(12);
    expect(r.missingEF).toEqual(['Bakery']);
    expect(r.discarded).toBe(2);
  });
});

describe('csv', () => {
  it('quotes', () => {
    expect(parseCSV('name,mrp\n"Bread, brown",40\n')).toEqual([{ name: 'Bread, brown', mrp: '40' }]);
  });
});

import { todayIST, fmtDate } from '../lib/time';
describe('IST helpers', () => {
  it('uses the IST calendar day, not UTC', () => {
    // 20:00 UTC on 1 Mar = 01:30 IST on 2 Mar
    expect(todayIST(new Date('2026-03-01T20:00:00Z'))).toBe('2026-03-02');
    expect(todayIST(new Date('2026-03-01T10:00:00Z'))).toBe('2026-03-01');
  });
  it('formats a date without shifting the day', () => {
    expect(fmtDate('2026-12-31', { day: 'numeric', month: 'short' })).toMatch(/31/);
  });
});

import { periodStartIST } from '../lib/time';
describe('periodStartIST', () => {
  // Wed 4 Mar 2026, 10:00 IST
  const now = new Date('2026-03-04T04:30:00Z');
  it('today starts at IST midnight', () => expect(periodStartIST('today', now)!.toISOString()).toBe('2026-03-03T18:30:00.000Z'));
  it('week starts on Monday', () => expect(periodStartIST('week', now)!.toISOString()).toBe('2026-03-01T18:30:00.000Z'));
  it('month starts on the 1st', () => expect(periodStartIST('month', now)!.toISOString()).toBe('2026-02-28T18:30:00.000Z'));
  it('all time has no start', () => expect(periodStartIST('all', now)).toBeNull());
});

describe('OCR date: harder labels', () => {
  const cases: [string, string | null][] = [
    ['EXP 12/26', '2026-12-31'],
    ['EXP: 12/2026', '2026-12-31'],
    ['MFD: 05 NOV 2026 BEST BEFORE 6 MONTHS FROM MANUFACTURE', '2027-05-05'],
    ['PKD 12/09/2026 USE BY 12/10/2026', '2026-10-12'],
    ['EXP 15/1O/2026', '2026-10-15'],
    ['MFG 01/11/2026', null],
    ['Pkd 03 Oct 26  Exp 02 Apr 27', '2027-04-02'],
    ['USE BY 2027-03-18', '2027-03-18'],
    ['B.NO A12 MFG 10-2026 EXP 04-2027 MRP Rs 35', '2027-04-30'],
  ];
  for (const [txt, want] of cases) it(txt, () => expect(guessExpiry(txt)).toBe(want));
});
