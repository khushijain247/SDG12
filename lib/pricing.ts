// Rule-based expiry pricing (spec: "Dynamic pricing formula")
//   u = clamp(1 - h / (24T), 0, 1)
//   d = d_max · u^k                (optionally · stock pressure)
//   P = min(MRP, max(P_floor, round_0.5(MRP·(1-d))))

export const CATEGORIES = [
  'Dairy', 'Bakery', 'Fresh produce', 'Packaged snacks', 'Beverages', 'Dry staples', 'Canned goods',
] as const;
export type Category = (typeof CATEGORIES)[number];

export type CategoryParams = { t_days: number; d_max: number; k: number; delta: number };
export type Status = 'Fresh' | 'Watch' | 'Markdown' | 'Critical' | 'Expired';

export const round05 = (x: number) => Math.round(x * 2) / 2;
const floor05 = (x: number) => Math.floor(x * 2 + 1e-9) / 2;

/** Hours left until the end of the expiry day, Indian Standard Time. */
export function hoursUntil(expiryDate: string, now: Date = new Date()): number {
  const end = new Date(`${expiryDate}T23:59:59+05:30`);
  return (end.getTime() - now.getTime()) / 3_600_000;
}

export function urgency(h: number, T: number): number {
  return Math.min(1, Math.max(0, 1 - h / (24 * T)));
}

export function statusFor(h: number, T: number): Status {
  if (h <= 0) return 'Expired';
  if (h < 24) return 'Critical';
  if (h < 24 * T) return 'Markdown';
  if (h < 48 * T) return 'Watch';
  return 'Fresh';
}

export type PriceInput = {
  mrp: number;
  cost: number;
  floor?: number | null;        // salvage value set by owner; default = cost
  hoursLeft: number;
  params: CategoryParams;
  stock?: number | null;        // S
  lambda?: number | null;       // avg units sold per day
  freshPrice?: number | null;   // price of a newer batch of the same product on sale
  override?: number | null;
};

export type PriceResult = {
  price: number | null;         // null = expired, never show a price
  discount: number;             // effective discount vs MRP (0..1)
  ruleDiscount: number;         // d from the formula
  raw: number;
  floorApplied: boolean;
  freshCapApplied: boolean;
  source: 'rule' | 'override';
};

export function computePrice(i: PriceInput): PriceResult {
  const { mrp, params, hoursLeft: h } = i;
  if (h <= 0) {
    return { price: null, discount: 0, ruleDiscount: 0, raw: 0, floorApplied: false, freshCapApplied: false, source: 'rule' };
  }
  if (i.override != null) {
    const p = Math.min(mrp, i.override);
    return { price: p, discount: 1 - p / mrp, ruleDiscount: 0, raw: p, floorApplied: false, freshCapApplied: false, source: 'override' };
  }

  const u = urgency(h, params.t_days);
  let d = params.d_max * Math.pow(u, params.k);

  // Optional stock-pressure rule
  if (i.lambda != null && i.lambda > 0 && i.stock != null) {
    const dRem = (i.lambda * h) / 24;
    const factor = dRem === 0 ? (i.stock > 0 ? 1 : 0) : Math.min(1, i.stock / dRem);
    d *= factor;
  }
  d = Math.min(d, params.d_max);

  const raw = mrp * (1 - d);
  let p = round05(raw);

  // Optional fresher-batch cap: P_old ≤ δ · P_fresh, only inside the markdown window
  let freshCapApplied = false;
  if (i.freshPrice != null && u > 0) {
    const cap = floor05(params.delta * i.freshPrice);
    if (p > cap) { p = cap; freshCapApplied = true; }
  }

  const floor = i.floor ?? i.cost;
  let floorApplied = false;
  if (p < floor) { p = floor; floorApplied = true; }
  p = Math.min(mrp, p);

  return { price: p, discount: Math.max(0, 1 - p / mrp), ruleDiscount: d, raw, floorApplied, freshCapApplied, source: 'rule' };
}

// ───── Price a whole inventory (needed for the fresher-batch rule) ─────
export type ProductRow = {
  id: string; barcode: string | null; name: string; brand: string | null; category: string;
  pack_size: string | null; unit_weight_kg: number; mrp: number; avg_daily_sales: number | null; photo_url: string | null;
};
export type BatchRow = {
  id: string; product_id: string; expiry_date: string; lot: string | null; quantity: number; received_qty: number;
  cost_price: number; floor_price: number | null; override_price: number | null; override_reason: string | null; created_at: string;
};
export type SettingRow = CategoryParams & { category: string; ef_kgco2e_per_kg: number | null };

export type PricedBatch = BatchRow & {
  product: ProductRow; hoursLeft: number; daysLeft: number; status: Status; params: CategoryParams; result: PriceResult;
};

export const DEFAULT_PARAMS: CategoryParams = { t_days: 3, d_max: 0.4, k: 1.5, delta: 0.85 };

export function priceInventory(products: ProductRow[], batches: BatchRow[], settings: SettingRow[], now = new Date()): PricedBatch[] {
  const pmap = new Map(products.map((p) => [p.id, p]));
  const smap = new Map(settings.map((s) => [s.category, s]));
  const base = batches
    .filter((b) => pmap.has(b.product_id))
    .map((b) => {
      const product = pmap.get(b.product_id)!;
      const params = smap.get(product.category) ?? DEFAULT_PARAMS;
      const hoursLeft = hoursUntil(b.expiry_date, now);
      return { ...b, product, params, hoursLeft, daysLeft: Math.ceil(hoursLeft / 24), status: statusFor(hoursLeft, params.t_days) };
    });

  const priceOf = (b: (typeof base)[number], freshPrice: number | null) =>
    computePrice({
      mrp: Number(b.product.mrp), cost: Number(b.cost_price), floor: b.floor_price, hoursLeft: b.hoursLeft,
      params: b.params, stock: b.quantity, lambda: b.product.avg_daily_sales, freshPrice,
      override: b.override_price,
    });

  // Freshest on-shelf batch per product
  const freshest = new Map<string, (typeof base)[number]>();
  for (const b of base) {
    if (b.quantity <= 0 || b.hoursLeft <= 0) continue;
    const cur = freshest.get(b.product_id);
    if (!cur || b.hoursLeft > cur.hoursLeft) freshest.set(b.product_id, b);
  }

  return base.map((b) => {
    const f = freshest.get(b.product_id);
    const freshPrice = f && f.id !== b.id && f.hoursLeft > b.hoursLeft ? priceOf(f, null).price : null;
    return { ...b, result: priceOf(b, freshPrice) };
  });
}

export const inr = (n: number | null | undefined) =>
  n == null ? '—' : '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const pct = (d: number) => `${Math.round(d * 100)}%`;
