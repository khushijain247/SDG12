// SDG 12 impact formulas (spec: "SDG 12 impact formulas")
export type AdjRow = {
  at: string; quantity: number; reason: 'sold' | 'damaged' | 'donated' | 'discarded';
  unit_price: number | null; discount: number | null; category: string; unit_weight_kg: number;
};

export type CategoryImpact = {
  rescuedKg: number; donatedKg: number; wastedKg: number; co2e: number | null;
  /** whole items (always meaningful, even when no weight was entered) */
  rescuedUnits: number; donatedUnits: number; wastedUnits: number;
};
export type Impact = {
  R: number; Radj: number; W: number; M: number; E: number; donatedKg: number;
  discarded: number; damaged: number; missingEF: string[]; byCategory: Record<string, CategoryImpact>;
  /** items counted above that have no weight (kg numbers undercount them) */
  noWeightUnits: number;
};

export function computeImpact(adjs: AdjRow[], pFull: number, ef: Record<string, number | null>): Impact {
  const by: Record<string, CategoryImpact> = {};
  const cat = (c: string) => (by[c] ??= { rescuedKg: 0, donatedKg: 0, wastedKg: 0, co2e: 0, rescuedUnits: 0, donatedUnits: 0, wastedUnits: 0 });
  let R = 0, M = 0, donatedKg = 0, discarded = 0, damaged = 0, noWeightUnits = 0;
  const keep = 1 - pFull;

  for (const a of adjs) {
    const w = Number(a.unit_weight_kg) || 0;
    const c = cat(a.category);
    const counted = (a.reason === 'sold' && (a.discount ?? 0) > 0) || a.reason !== 'sold';
    if (counted && w === 0) noWeightUnits += a.quantity;
    if (a.reason === 'sold' && (a.discount ?? 0) > 0) {
      R += a.quantity; c.rescuedUnits += a.quantity;
      c.rescuedKg += keep * a.quantity * w;
      M += keep * a.quantity * Number(a.unit_price ?? 0);
    } else if (a.reason === 'donated') {
      // donated counted once, in D — never also as a rescued sale
      c.donatedKg += a.quantity * w; c.donatedUnits += a.quantity;
      donatedKg += a.quantity * w;
    } else if (a.reason === 'discarded') {
      discarded += a.quantity; c.wastedUnits += a.quantity;
      c.wastedKg += a.quantity * w;
    } else if (a.reason === 'damaged') {
      damaged += a.quantity; c.wastedUnits += a.quantity;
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
  return { R, Radj: keep * R, W, M, E, donatedKg, discarded, damaged, missingEF, byCategory: by, noWeightUnits };
}

export function periodStart(p: 'today' | 'week' | 'month' | 'all', now = new Date()): Date | null {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (p === 'today') return d;
  if (p === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; } // Monday
  if (p === 'month') { d.setDate(1); return d; }
  return null;
}

/** One entry per day for the last `days` days (IST), oldest first. Used for the Impact graphs. */
export type DayPoint = { date: string; saved: number; wasted: number; money: number; units: number; donatedUnits: number; wastedUnits: number };

export function dailySeries(adjs: AdjRow[], pFull: number, ef: Record<string, number | null>, days: number, dayOf: (iso: string) => string, today: string): DayPoint[] {
  const [y, m, d] = today.split('-').map(Number);
  const dates: string[] = [];
  for (let i = days - 1; i >= 0; i--) dates.push(new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10));
  const groups = new Map<string, AdjRow[]>(dates.map((x) => [x, []]));
  for (const a of adjs) { const g = groups.get(dayOf(a.at)); if (g) g.push(a); }
  return dates.map((date) => {
    const imp = computeImpact(groups.get(date)!, pFull, ef);
    const cs = Object.values(imp.byCategory);
    const sum = (f: (c: CategoryImpact) => number) => cs.reduce((s, c) => s + f(c), 0);
    return { date, saved: imp.W, wasted: sum((c) => c.wastedKg), money: imp.M, units: imp.R, donatedUnits: sum((c) => c.donatedUnits), wastedUnits: sum((c) => c.wastedUnits) };
  });
}

/** Add several shops' results together (for the public "all shops" view). */
export function mergeImpacts(list: Impact[]): Impact {
  const out: Impact = { R: 0, Radj: 0, W: 0, M: 0, E: 0, donatedKg: 0, discarded: 0, damaged: 0, missingEF: [], byCategory: {}, noWeightUnits: 0 };
  const missing = new Set<string>();
  for (const i of list) {
    out.R += i.R; out.Radj += i.Radj; out.W += i.W; out.M += i.M; out.E += i.E; out.donatedKg += i.donatedKg;
    out.discarded += i.discarded; out.damaged += i.damaged; out.noWeightUnits += i.noWeightUnits;
    i.missingEF.forEach((m) => missing.add(m));
    for (const [name, c] of Object.entries(i.byCategory)) {
      const o = (out.byCategory[name] ??= { rescuedKg: 0, donatedKg: 0, wastedKg: 0, co2e: 0, rescuedUnits: 0, donatedUnits: 0, wastedUnits: 0 });
      o.rescuedKg += c.rescuedKg; o.donatedKg += c.donatedKg; o.wastedKg += c.wastedKg;
      o.rescuedUnits += c.rescuedUnits; o.donatedUnits += c.donatedUnits; o.wastedUnits += c.wastedUnits;
      o.co2e = o.co2e == null || c.co2e == null ? (c.co2e == null && c.rescuedKg + c.donatedKg > 0 ? null : o.co2e) : o.co2e + c.co2e;
    }
  }
  out.missingEF = [...missing];
  return out;
}

export function mergeDaily(lists: DayPoint[][]): DayPoint[] {
  if (!lists.length) return [];
  return lists[0].map((p, i) => lists.reduce((acc, l) => ({
    date: p.date, saved: acc.saved + l[i].saved, wasted: acc.wasted + l[i].wasted, money: acc.money + l[i].money,
    units: acc.units + l[i].units, donatedUnits: acc.donatedUnits + l[i].donatedUnits, wastedUnits: acc.wastedUnits + l[i].wastedUnits,
  }), { date: p.date, saved: 0, wasted: 0, money: 0, units: 0, donatedUnits: 0, wastedUnits: 0 }));
}
