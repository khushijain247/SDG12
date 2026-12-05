// SDG 12 impact formulas (spec: "SDG 12 impact formulas")
export type AdjRow = {
  at: string; quantity: number; reason: 'sold' | 'damaged' | 'donated' | 'discarded';
  unit_price: number | null; discount: number | null; category: string; unit_weight_kg: number;
};

export type CategoryImpact = { rescuedKg: number; donatedKg: number; wastedKg: number; co2e: number | null };
export type Impact = {
  R: number; Radj: number; W: number; M: number; E: number; donatedKg: number;
  discarded: number; damaged: number; missingEF: string[]; byCategory: Record<string, CategoryImpact>;
};

export function computeImpact(adjs: AdjRow[], pFull: number, ef: Record<string, number | null>): Impact {
  const by: Record<string, CategoryImpact> = {};
  const cat = (c: string) => (by[c] ??= { rescuedKg: 0, donatedKg: 0, wastedKg: 0, co2e: 0 });
  let R = 0, M = 0, donatedKg = 0, discarded = 0, damaged = 0;
  const keep = 1 - pFull;

  for (const a of adjs) {
    const w = Number(a.unit_weight_kg) || 0;
    const c = cat(a.category);
    if (a.reason === 'sold' && (a.discount ?? 0) > 0) {
      R += a.quantity;
      c.rescuedKg += keep * a.quantity * w;
      M += keep * a.quantity * Number(a.unit_price ?? 0);
    } else if (a.reason === 'donated') {
      // donated counted once, in D — never also as a rescued sale
      c.donatedKg += a.quantity * w;
      donatedKg += a.quantity * w;
    } else if (a.reason === 'discarded') {
      discarded += a.quantity;
      c.wastedKg += a.quantity * w;
    } else if (a.reason === 'damaged') {
      damaged += a.quantity;
      c.wastedKg += a.quantity * w;
    }
  }

  let W = 0, E = 0;
  const missingEF: string[] = [];
  for (const [name, c] of Object.entries(by)) {
    const Wc = c.rescuedKg + c.donatedKg;
    W += Wc;
    const f = ef[name];
    if (f == null) { c.co2e = null; if (Wc > 0) missingEF.push(name); }
    else { c.co2e = Wc * f; E += c.co2e; }
  }
  return { R, Radj: keep * R, W, M, E, donatedKg, discarded, damaged, missingEF, byCategory: by };
}

export function periodStart(p: 'today' | 'week' | 'month' | 'all', now = new Date()): Date | null {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (p === 'today') return d;
  if (p === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; } // Monday
  if (p === 'month') { d.setDate(1); return d; }
  return null;
}
