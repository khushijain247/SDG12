// Three languages: English, Hindi (हिन्दी) and Kannada (ಕನ್ನಡ).
// Text lives in lib/dict.ts as key → [English, Hindi, Kannada]. A missing translation falls back to English.
import { D } from './dict';

export type Lang = 'en' | 'hi' | 'kn';
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' }, { code: 'hi', label: 'हिन्दी' }, { code: 'kn', label: 'ಕನ್ನಡ' },
];
const IDX: Record<Lang, number> = { en: 0, hi: 1, kn: 2 };
export const STORAGE_KEY = 'savefood-lang';

let current: Lang = 'en';
export const getLang = () => current;
export const setCurrentLang = (l: Lang) => { current = l; };

export function translate(key: string, vars?: Record<string, string | number>, lang: Lang = current): string {
  const row = D[key];
  let s = (row && (row[IDX[lang]] || row[0])) || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
/** Use outside React components (for example in error messages). */
export const tr = (key: string, vars?: Record<string, string | number>) => translate(key, vars);

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'hi' || saved === 'kn') return saved;
  } catch { /* blocked storage */ }
  const n = (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase();
  if (n.startsWith('hi')) return 'hi';
  if (n.startsWith('kn')) return 'kn';
  return 'en';
}
