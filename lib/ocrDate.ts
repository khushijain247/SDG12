// Find the most likely expiry date in OCR text from a pack photo.
const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12,
};
const iso = (y: number, m: number, d: number) => {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || y < 2000 || y > 2100) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d === 0) d = last;
  if (d < 1 || d > last) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

export function findDates(text: string): { date: string; index: number }[] {
  const t = text.toUpperCase().replace(/[Oo](?=\d)/g, '0');
  const out: { date: string; index: number }[] = [];
  let m: RegExpExecArray | null;
  const push = (d: string | null, i: number) => d && out.push({ date: d, index: i });

  const dmy = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/g;
  while ((m = dmy.exec(t))) push(iso(+m[3], +m[2], +m[1]), m.index);

  const dMonY = /\b(\d{1,2})[\s\-\/.]*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)[A-Z]*[\s\-\/.,]*(\d{2,4})\b/g;
  while ((m = dMonY.exec(t))) push(iso(+m[3], MONTHS[m[2]], +m[1]), m.index);

  const monY = /(?<!\d[\s\-\/.]*)\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)[A-Z]*[\s\-\/.,]*(\d{2,4})\b/g;
  while ((m = monY.exec(t))) push(iso(+m[2], MONTHS[m[1]], 0), m.index);

  const my = /(?<![\d\/\-.])\b(\d{1,2})[\/\-.](\d{4})\b/g;
  while ((m = my.exec(t))) push(iso(+m[2], +m[1], 0), m.index);
  return out;
}

export function guessExpiry(text: string): string | null {
  const dates = findDates(text);
  if (!dates.length) return null;
  const t = text.toUpperCase();
  const kw = /(EXP|EXPIRY|USE BY|USE BEFORE|BEST BEFORE|BB|BBE)/g;
  let k: RegExpExecArray | null;
  let best: { date: string; dist: number } | null = null;
  while ((k = kw.exec(t))) {
    for (const d of dates) {
      const dist = d.index - k.index;
      if (dist >= 0 && dist < 40 && (!best || dist < best.dist)) best = { date: d.date, dist };
    }
  }
  if (best) return best.date;
  return dates.map((d) => d.date).sort().at(-1)!; // latest date (mfg date comes earlier)
}
