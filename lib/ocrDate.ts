// Find the most likely expiry date in OCR text from a pack photo.
// Handles: 15/12/2026, 15-12-26, 15.12.26, 15 DEC 2026, 15DEC26, DEC 2026, 12/2026, 12/26, "EXP 12 2026",
// "BEST BEFORE 6 MONTHS FROM PACKING" (with a packing / MFG date), and common OCR slips (O↔0, I/l↔1, S↔5, B↔8).
const MONTHS: Record<string, number> = {
JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12,
};
const MON = '(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)';
const EXP_WORDS = /(EXPIRY DATE|EXPIRES|EXPIRY|EXPIRE|EXP\.?|USE BY|USE BEFORE|BEST BEFORE|BEST BY|BBE|B\/B|BB|CONSUME BEFORE|CONSUME BY)/g;
const MFG_WORDS = /(MANUFACTURING DATE|MANUFACTURED|MFG\.?|MFD\.?|PKD\.?|PACKED ON|PACKED|PACKING DATE|DATE OF PACKING|DATE OF MANUFACTURE|MANUF)/g;
const iso = (y: number, m: number, d: number) => {
if (y < 100) y += 2000;
if (m < 1 || m > 12 || y < 2000 || y > 2100) return null;
const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
if (d === 0) d = last;
if (d < 1 || d > last) return null;
return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
/** Fix letters that OCR often reads in place of digits, but only inside date-looking tokens. */
export function cleanOcr(text: string): string {
const swap: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', '|': '1', S: '5', B: '8', Z: '2'
};
return text
.toUpperCase()
.replace(/[‐‑‒–—−]/g, '-')
.replace(/[,;:](?=\s*\d)/g, ' ')
// tokens made only of digit-like characters joined by / - . (needs at least one real digit)
.replace(/(?<![A-Z0-9])[0-9OQDIL|SBZ]{1,4}(?:[\/\-.][0-9OQDIL|SBZ]{1,4}){1,2}(?![A-Z0-9])/g, (tok) =>
/\d/.test(tok) ? tok.replace(/[OQDIL|SBZ]/g, (c) => swap[c]) : tok)
.replace(/(?<=\d)[OQ](?=\d)|(?<=\d)[OQ](?![A-Z])|(?<![A-Z])[OQ](?=\d)/g, '0');
}
export type Found = { date: string; index: number; weak?: boolean };
export function findDates(text: string, now: Date = new Date()): Found[] {
const t = cleanOcr(text);
const out: Found[] = [];
let m: RegExpExecArray | null;
const push = (d: string | null, i: number, weak = false) => d && out.push({ date: d, index: i, weak });
const yNow = now.getUTCFullYear();
const dmy = /(?<!\d)(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})(?!\d)/g;
while ((m = dmy.exec(t))) push(iso(+m[3], +m[2], +m[1]), m.index);
const dMonY = new RegExp(`(?<!\\d)(\\d{1,2})[\\s\\-\\/.]*${MON}[A-Z]*[\\s\\-\\/.,]*(\\d{4}|\\d{2})(?!\\d)`, 'g');
while ((m = dMonY.exec(t))) push(iso(+m[3], MONTHS[m[2]], +m[1]), m.index);
const monY = new RegExp(`(?<!\\d[\\s\\-\\/.]*)\\b${MON}[A-Z]*[\\s\\-\\/.,]*(\\d{4}|\\d{2})(?!\\d)`, 'g');
while ((m = monY.exec(t))) push(iso(+m[2], MONTHS[m[1]], 0), m.index);
const my4 = /(?<![\d\/\-.])(\d{1,2})[\/\-. ](20\d{2})(?!\d)/g; // 12/2026, "12 2026"
while ((m = my4.exec(t))) push(iso(+m[2], +m[1], 0), m.index);
// 12/26: ambiguous with prices like 12.50, so it only counts when the year is near and it is the only kind of date found
const my2 = /(?<![\d\/\-.])(0?[1-9]|1[0-2])[\/\-.](\d{2})(?![\d\/\-.])/g;
while ((m = my2.exec(t))) {
const y = 2000 + +m[2];
if (y >= yNow - 1 && y <= yNow + 8) push(iso(y, +m[1], 0), m.index, true);
}
return out;
}
const addMonths = (isoDate: string, n: number) => {
const [y, mo, d] = isoDate.split('-').map(Number);
const tot = mo - 1 + n;
const yy = y + Math.floor(tot / 12), mm = ((tot % 12) + 12) % 12 + 1;
const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
return iso(yy, mm, Math.min(d, last));
};
const addDays = (isoDate: string, n: number) => new Date(new Date(`${isoDate}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
/** "BEST BEFORE 6 MONTHS FROM PACKING" + a packing date → the expiry date. */
function relativeExpiry(t: string, dates: Found[]): string | null {
const rel = /(?:BEST BEFORE|USE BY|USE BEFORE|EXPIRY|CONSUME(?: WITHIN)?|WITHIN|BEFORE)[^0-9]{0,12}(\d{1,3})\s*(MONTHS?|MTHS?|DAYS?|YEARS?|YRS?|M)\b[^0-9]{0,30}(?:FROM|OF|AFTER)/.exec(t);
if (!rel) return null;
const mfgKw = new RegExp(MFG_WORDS.source, 'g');
let k: RegExpExecArray | null, best: Found | null = null, bestDist = 60;
while ((k = mfgKw.exec(t))) {
for (const d of dates) { const dist = d.index - k.index; if (dist >= 0 && dist < bestDist) { best = d; bestDist
= dist; } }
}
if (!best) return null;
const n = +rel[1], u = rel[2];
if (/^D/.test(u)) return addDays(best.date, n);
if (/^Y/.test(u)) return addMonths(best.date, n * 12);
return addMonths(best.date, n);
}
export type Guess = { date: string; how: 'keyword' | 'relative' | 'latest' | 'weak' };
export function guessExpiryDetail(text: string, now: Date = new Date()): Guess | null {
const t = cleanOcr(text);
const all = findDates(text, now);
const strong = all.filter((d) => !d.weak);
const pool = strong.length ? strong : all;
if (!pool.length) return null;
// 1) packing date + "best before N months"
const rel = relativeExpiry(t, pool);
const mfgKw = new RegExp(MFG_WORDS.source, 'g');
const mfgIdx: number[] = [];
let k: RegExpExecArray | null;
while ((k = mfgKw.exec(t))) mfgIdx.push(k.index);
const nearMfg = (d: Found) => mfgIdx.some((i) => d.index - i >= 0 && d.index - i < 30) && !EXP_RE_NEAR(t, d);
// 2) a date right after an expiry word
// when the pack says "best before N months from packing", only an explicit EXP word may override the calculation
const kw = new RegExp(rel ? '(EXPIRY DATE|EXPIRES|EXPIRY|EXPIRE|EXP\\.?)' : EXP_WORDS.source, 'g');
let best: { date: string; dist: number; weak: boolean } | null = null;
while ((k = kw.exec(t))) {
for (const d of pool) {
const dist = d.index - k.index;
if (dist >= 0 && dist < 45 && (!best || dist < best.dist)) best = { date: d.date, dist, weak: !!d.weak };
}
}
if (best) return { date: best.date, how: 'keyword' };
if (rel) return { date: rel, how: 'relative' };
// 3) no keyword: ignore dates that follow a manufacture / packed word, take the latest of the rest
const rest = pool.filter((d) => !nearMfg(d));
const use = (rest.length ? rest : pool).map((d) => d.date).sort();
return { date: use[use.length - 1], how: strong.length ? 'latest' : 'weak' };
}
function EXP_RE_NEAR(t: string, d: Found): boolean {
const kw = new RegExp(EXP_WORDS.source, 'g');
let k: RegExpExecArray | null;
while ((k = kw.exec(t))) { const dist = d.index - k.index; if (dist >= 0 && dist < 45) return true; }
return false;
}
export function guessExpiry(text: string, now: Date = new Date()): string | null {
return guessExpiryDetail(text, now)?.date ?? null;
}