// Find the most likely expiry date in text read (OCR) from a pack photo.
const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12,
};
const MON = '(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)[A-Z]*';

const iso = (y: number, m: number, d: number) => {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || y < 2020 || y > 2100) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d === 0) d = last;
  if (d < 1 || d > last) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** Upper-case and repair typical OCR slips. Every replacement is one character for one character, so positions stay the same. */
export function cleanOcr(text: string): string {
  return text.toUpperCase()
    .replace(/(?<=\d)[O]|[O](?=\d)/g, '0')       // 1O/12/2O26 → 10/12/2026
    .replace(/(?<=\d)[IL|](?=\d)/g, '1')          // 2|/12 → 21/12
    .replace(/[‐‑‒–—−]/g, '-');
}

export function findDates(text: string): { date: string; index: number }[] {
  const t = cleanOcr(text);
  const out: { date: string; index: number }[] = [];
  let m: RegExpExecArray | null;
  const push = (d: string | null, i: number) => d && out.push({ date: d, index: i });

  const ymd = /\b(20\d{2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\b/g;
  while ((m = ymd.exec(t))) push(iso(+m[1], +m[2], +m[3]), m.index);

  const dmy = /\b(\d{1,2})\s*[\/\-.:,]\s*(\d{1,2})\s*[\/\-.:,]\s*(\d{4}|\d{2})\b/g;
  while ((m = dmy.exec(t))) push(iso(+m[3], +m[2], +m[1]), m.index);

  const dmySpaced = /\b(\d{1,2}) (\d{1,2}) (20\d{2})\b/g;
  while ((m = dmySpaced.exec(t))) push(iso(+m[3], +m[2], +m[1]), m.index);

  const dMonY = new RegExp(`\\b(\\d{1,2})[\\s\\-\\/.]*${MON}[\\s\\-\\/.,']*(\\d{2,4})\\b`, 'g');
  while ((m = dMonY.exec(t))) push(iso(+m[3], MONTHS[m[2]], +m[1]), m.index);

  const monY = new RegExp(`(?<!\\d[\\s\\-\\/.]*)\\b${MON}[\\s\\-\\/.,']*(\\d{2,4})\\b`, 'g');
  while ((m = monY.exec(t))) push(iso(+m[2], MONTHS[m[1]], 0), m.index);

  const my = /(?<![\d\/\-.])\b(\d{1,2})[\/\-.](\d{4})\b/g;
  while ((m = my.exec(t))) push(iso(+m[2], +m[1], 0), m.index);

  // the same date can be found by two patterns: keep one
  const seen = new Set<string>();
  return out.filter((d) => (seen.has(d.date + d.index) ? false : (seen.add(d.date + d.index), true)));
}

const addMonths = (dateIso: string, n: number) => {
  const [y, m, d] = dateIso.split('-').map(Number);
  const total = m - 1 + n;
  const ty = y + Math.floor(total / 12), tm = (total % 12) + 1;
  return iso(ty, tm, Math.min(d, new Date(Date.UTC(ty, tm, 0)).getUTCDate()));
};
const addDays = (dateIso: string, n: number) => new Date(Date.parse(dateIso + 'T00:00:00Z') + n * 86400_000).toISOString().slice(0, 10);

export type ExpiryGuess = { date: string | null; confidence: 'high' | 'low' | 'none'; candidates: string[] };

const EXP_KW = /(EXPIRY|EXPIRES|EXPIRE|EXP|USE BY|USE BEFORE|BEST BEFORE|BEST BY|CONSUME BEFORE|BBE|BB)/g;
const MFG_KW = /(MFG|MFD|MANUFACTURED|MANUFACTURING|MANUFACTURE|PKD|PACKED|PACKING|PKG|DOM)/g;

function keywordPositions(t: string, re: RegExp) {
  const out: number[] = [];
  const r = new RegExp(re.source, 'g');
  let k: RegExpExecArray | null;
  while ((k = r.exec(t))) out.push(k.index + k[0].length);
  return out;
}

export function guessExpiryDetailed(text: string): ExpiryGuess {
  const t = cleanOcr(text);
  const dates = findDates(text);
  const expEnds = keywordPositions(t, EXP_KW), mfgEnds = keywordPositions(t, MFG_KW);

  // nearest keyword before each date decides whether it is an expiry date or a manufacturing date
  const labelled = dates.map((d) => {
    const near = (ends: number[]) => ends.filter((e) => e <= d.index + 1 && d.index - e < 40).map((e) => d.index - e).sort((a, b) => a - b)[0];
    const e = near(expEnds), m = near(mfgEnds);
    const kind: 'exp' | 'mfg' | 'none' = e != null && (m == null || e <= m) ? 'exp' : m != null ? 'mfg' : 'none';
    return { ...d, kind, dist: e ?? 999 };
  });

  const exp = labelled.filter((d) => d.kind === 'exp').sort((a, b) => a.dist - b.dist);
  if (exp.length) return { date: exp[0].date, confidence: 'high', candidates: [...new Set(exp.map((d) => d.date))] };

  // "EXP 12/26" style: month and two-digit year right after an expiry keyword
  const mmYY = /(EXPIRY|EXPIRES|EXPIRE|EXP|USE BY|BEST BEFORE|BEST BY|BBE|BB)[^0-9]{0,14}(\d{1,2})\s*[\/\-. ]\s*(\d{2}|\d{4})(?![\d])/g;
  let m: RegExpExecArray | null;
  while ((m = mmYY.exec(t))) {
    const d = iso(+m[3], +m[2], 0);
    if (d) return { date: d, confidence: 'high', candidates: [d] };
  }

  // "best before 6 months from manufacture" + a manufacturing date
  const mfg = labelled.filter((d) => d.kind === 'mfg').sort((a, b) => a.index - b.index)[0];
  const rel = /(\d{1,3})\s*(MONTHS?|MTHS?|DAYS?)\b/.exec(t);
  if (mfg && rel && /(BEFORE|FROM|OF|USE|BEST|EXP)/.test(t)) {
    const n = +rel[1];
    const d = /^D/.test(rel[2]) ? addDays(mfg.date, n) : addMonths(mfg.date, n);
    if (d && n > 0 && n <= 60) return { date: d, confidence: 'high', candidates: [d] };
  }

  // no keyword found: the latest date that is not a manufacturing date (manufacturing comes first)
  const rest = labelled.filter((d) => d.kind !== 'mfg').map((d) => d.date).sort();
  if (rest.length) return { date: rest[rest.length - 1], confidence: 'low', candidates: [...new Set(rest)].reverse() };
  return { date: null, confidence: 'none', candidates: [] };
}

export const guessExpiry = (text: string): string | null => guessExpiryDetailed(text).date;
