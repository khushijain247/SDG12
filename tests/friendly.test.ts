import { describe, expect, it } from 'vitest';
import { friendlyError, isNetworkError } from '../lib/messages';
import { previewPrices, whyPrice } from '../lib/explain';
import { pendingByBatch, type Adjustment } from '../lib/offline';
import { priceInventory } from '../lib/pricing';

const dairy = { t_days: 3, d_max: 0.4, k: 1.5, delta: 0.85 };

describe('friendly errors', () => {
  it('translates login errors', () => {
    expect(friendlyError({ message: 'Invalid login credentials' })).toMatch(/Forgot password/);
    expect(friendlyError({ message: 'Email not confirmed' })).toMatch(/confirm your email/i);
    expect(friendlyError({ message: 'User already registered' })).toMatch(/Sign in/);
  });
  it('recognises a dropped connection', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError({ message: 'Only 2 left in stock.' })).toBe(false);
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/No internet/);
  });
  it('never shows an empty message', () => {
    expect(friendlyError(undefined)).toMatch(/try again/i);
  });
});

describe('settings preview', () => {
  it('gives no discount at the start of the window and more later', () => {
    const rows = previewPrices(dairy);
    expect(rows[0].days).toBe(3);
    expect(rows[0].price).toBe(100);
    const last = rows[rows.length - 1];
    expect(last.days).toBe(1);
    expect(last.price).toBeLessThan(100);
    expect(last.off).toBeLessThanOrEqual(0.4);
  });
  it('returns nothing for half-typed input', () => {
    expect(previewPrices({ ...dairy, t_days: NaN })).toEqual([]);
  });
});

describe('offline queue helpers', () => {
  it('adds up what is already promised per batch', () => {
    const q = [
      { client_id: 'a', batch_id: 'b1', quantity: 2 }, { client_id: 'b', batch_id: 'b1', quantity: 1 }, { client_id: 'c', batch_id: 'b2', quantity: 4 },
    ] as Adjustment[];
    const m = pendingByBatch(q);
    expect(m.get('b1')).toBe(3);
    expect(m.get('b2')).toBe(4);
  });
});

describe('price explanation', () => {
  it('explains a discount in plain words', () => {
    const product: any = { id: 'p', name: 'Milk', category: 'Dairy', mrp: 50, unit_weight_kg: 0.5, barcode: null, brand: null, pack_size: null, avg_daily_sales: null, photo_url: null };
    const batch: any = { id: 'b', product_id: 'p', expiry_date: '2099-01-01', quantity: 3, received_qty: 3, cost_price: 20, floor_price: null, override_price: null, override_reason: null, lot: null, created_at: '' };
    const [pb] = priceInventory([product], [batch], [{ category: 'Dairy', ...dairy, ef_kgco2e_per_kg: null }], new Date('2098-12-31T08:00:00+05:30'));
    expect(whyPrice(pb)).toMatch(/off/);
  });
});
