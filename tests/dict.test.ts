import { describe, expect, it } from 'vitest';
import { D } from '../lib/dict';

const slots = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort().join(',');
const KEEP_ENGLISH = /^(NGO|OK|WhatsApp|Save Food|[A-Z][A-Z0-9 ]*|\d.*)$/;

describe('translations', () => {
  const entries = Object.entries(D);
  it('has plenty of strings', () => expect(entries.length).toBeGreaterThan(500));
  it('keeps the same {placeholders} in all three languages', () => {
    const bad = entries.filter(([, [en, hi, kn]]) => slots(en) !== slots(hi) || slots(en) !== slots(kn)).map(([k]) => k);
    expect(bad).toEqual([]);
  });
  it('Hindi uses Devanagari and Kannada uses Kannada script', () => {
    const noHi = entries.filter(([, [en, hi]]) => !/[\u0900-\u097F]/.test(hi) && !KEEP_ENGLISH.test(en)).map(([k]) => k);
    const noKn = entries.filter(([, [en, , kn]]) => !/[\u0C80-\u0CFF]/.test(kn) && !KEEP_ENGLISH.test(en)).map(([k]) => k);
    expect(noHi).toEqual([]);
    expect(noKn).toEqual([]);
  });
});
