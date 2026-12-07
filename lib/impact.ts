// SDG 12 impact formulas (spec: "SDG 12 impact formulas")
export type AdjRow = {
at: string; quantity: number; reason: 'sold' | 'damaged' | 'donated' | 'discarded';
unit_price: number | null; discount: number | null; category: string; unit_weight_kg: number;
recipient?: string | null; // who a donation went to (partner name or typed name)
};
export type CategoryImpact = {
rescuedKg: number; donatedKg: number; wastedKg: number; co2e: number | null;
/** units that counted as rescued, donated, discarded or damaged */
units: number;
/** of those, units whose pack weight is 0 / not entered (they count as 0 kg) */
noWeightUnits: number;
};
export type Impact = {
R: number; Radj: number; W: number; M: number; E: number; donatedKg: number;
discarded: number; damaged: number; missingEF: string[]; byCategory: Record<string, CategoryImpact>;
byRecipient: Record<string, { kg: number; units: number }>;
};
export function computeImpact(adjs: AdjRow[], pFull: number, ef: Record<string, number | null>): Impact {
const by: Record<string, CategoryImpact> = {};
const cat = (c: string) => (by[c] ??= { rescuedKg: 0, donatedKg: 0, wastedKg: 0, co2e: 0, units: 0, noWeightUnits: 0 });
const byRecipient: Record<string, { kg: number; units: number }> = {};
const count = (c: CategoryImpact, q: number, w: number) => { c.units += q; if (!(w > 0)) c.noWeightUnits += q; };
let R = 0, M = 0, donatedKg = 0, discarded = 0, damaged = 0;
const keep = 1 - pFull;
for (const a of adjs) {
const w = Number(a.unit_weight_kg) || 0;
const c = cat(a.category);
if (a.reason === 'sold' && (a.discount ?? 0) > 0) {
R += a.quantity;
count(c, a.quantity, w);
c.rescuedKg += keep * a.quantity * w;
M += keep * a.quantity * Number(a.unit_price ?? 0);
} else if (a.reason === 'donated') {
// donated counted once, in D — never also as a rescued sale
count(c, a.quantity, w);
c.donatedKg += a.quantity * w;
donatedKg += a.quantity * w;
const who = (a.recipient ?? '').trim() || 'Not recorded';
const r = (byRecipient[who] ??= { kg: 0, units: 0 });
r.kg += a.quantity * w; r.units += a.quantity;
} else if (a.reason === 'discarded') {
discarded += a.quantity;
count(c, a.quantity, w);
c.wastedKg += a.quantity * w;
} else if (a.reason === 'damaged') {
damaged += a.quantity;
count(c, a.quantity, w);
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
return { R, Radj: keep * R, W, M, E, donatedKg, discarded, damaged, missingEF, byCategory: by, byRecipient };
}
export function periodStart(p: 'today' | 'week' | 'month' | 'all', now = new Date()): Date | null {
const d = new Date(now);
d.setHours(0, 0, 0, 0);
if (p === 'today') return d;
if (p === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; } // Monday
if (p === 'month') { d.setDate(1); return d; }
return null;
}
// ───────────── Time series for the impact graphs ─────────────
export type SeriesPoint = { key: string; label: string; sub: string; good: number; bad: number; units: number };
const IST_MS = 5.5 * 3600_000;
/** YYYY-MM-DD of an instant in India time. */
const istDay = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
/**
* Daily (last 30 days) or monthly (last 12 months) totals in kg.
* good = rescued (after the p_full adjustment) + donated, bad = discarded + damaged. units = rescued + donated uni
ts.
* Always returns every bucket, including empty ones, so the chart has a steady x-axis.
*/
export function buildSeries(adjs: AdjRow[], pFull: number, mode: 'daily' | 'monthly', now = new Date()): SeriesPoint[] {
const keep = 1 - pFull;
const keys: SeriesPoint[] = [];
const nowIst = new Date(now.getTime() + IST_MS);
if (mode === 'daily') {
for (let i = 29; i >= 0; i--) {
const d = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() - i));
const key = d.toISOString().slice(0, 10);
keys.push({ key, label: String(d.getUTCDate()), sub: d.toLocaleDateString('en-IN', { day: 'numeric', month:
'short', timeZone: 'UTC' }), good: 0, bad: 0, units: 0 });
}
} else {
for (let i = 11; i >= 0; i--) {
const d = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth() - i, 1));
keys.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }), sub: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }), good: 0, bad:
0, units: 0 });
}
}
const idx = new Map(keys.map((k, i) => [k.key, i]));
for (const a of adjs) {
const day = istDay(new Date(a.at));
const i = idx.get(mode === 'daily' ? day : day.slice(0, 7));
if (i == null) continue;
const w = Number(a.unit_weight_kg) || 0;
if (a.reason === 'sold' && (a.discount ?? 0) > 0) { keys[i].good += keep * a.quantity * w; keys[i].units += a.quantity; }
else if (a.reason === 'donated') { keys[i].good += a.quantity * w; keys[i].units += a.quantity; }
else if (a.reason === 'discarded' || a.reason === 'damaged') keys[i].bad += a.quantity * w;
}
return keys.map((k) => ({ ...k, good: +k.good.toFixed(3), bad: +k.bad.toFixed(3) }));
}
