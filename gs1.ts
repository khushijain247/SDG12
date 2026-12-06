// Parse GS1 DataMatrix / GS1-128 element strings for GTIN, expiry and lot.
const GS = '\x1d';
const FIXED: Record<string, number> = { '00': 18, '01': 14, '02': 14, '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '20': 2 };
const VARIABLE = new Set(['10', '21', '22', '30', '37', '90', '91', '92', '93', '94', '95', '96', '97', '98', '99']);

export type GS1Data = { gtin?: string; barcode?: string; expiry?: string; bestBefore?: string; lot?: string; serial?: string };

function gs1Date(yymmdd: string): string | undefined {
  if (!/^\d{6}$/.test(yymmdd)) return undefined;
  const y = 2000 + Number(yymmdd.slice(0, 2));
  const m = Number(yymmdd.slice(2, 4));
  let d = Number(yymmdd.slice(4, 6));
  if (m < 1 || m > 12) return undefined;
  if (d === 0) d = new Date(Date.UTC(y, m, 0)).getUTCDate(); // DD=00 → last day of month
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parseGS1(input: string): GS1Data | null {
  let s = input.trim().replace(/^\][A-Za-z]\d/, ''); // symbology identifier e.g. ]d2, ]C1
  const fields: Record<string, string> = {};

  if (s.includes('(')) {
    const re = /\((\d{2,4})\)([^(]*)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) fields[m[1]] = m[2].replace(GS, '').trim();
  } else {
    const looksGS1 = s.includes(GS) || (/^(01|02)\d{14}/.test(s) && s.length > 16);
    if (!looksGS1) return null;
    s = s.replace(/^\x1d/, '');
    let guard = 0;
    while (s.length && guard++ < 20) {
      const ai = s.slice(0, 2);
      if (FIXED[ai]) {
        fields[ai] = s.slice(2, 2 + FIXED[ai]);
        s = s.slice(2 + FIXED[ai]).replace(/^\x1d/, '');
      } else if (VARIABLE.has(ai)) {
        const end = s.indexOf(GS);
        fields[ai] = end === -1 ? s.slice(2) : s.slice(2, end);
        s = end === -1 ? '' : s.slice(end + 1);
      } else if (/^3[1-6]\d\d/.test(s.slice(0, 4))) {
        s = s.slice(10).replace(/^\x1d/, ''); // measures: 4-digit AI + 6 digits
      } else break;
    }
  }

  const out: GS1Data = {};
  const gtin = fields['01'] ?? fields['02'];
  if (gtin) {
    out.gtin = gtin;
    out.barcode = gtin.startsWith('0') ? gtin.slice(1) : gtin; // GTIN-14 → EAN-13
  }
  if (fields['17']) out.expiry = gs1Date(fields['17']);
  if (fields['15']) out.bestBefore = gs1Date(fields['15']);
  if (fields['10']) out.lot = fields['10'];
  if (fields['21']) out.serial = fields['21'];
  return out.gtin || out.expiry || out.bestBefore ? out : null;
}
