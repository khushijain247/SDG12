// Works out the weight of one pack from text such as "500 ml", "1 L", "250g" or "6 x 50 g".
// Used so the impact numbers (kg saved) don't silently ignore items entered without a weight.
// Liquids are counted as 1 litre = 1 kg, which is close enough for milk, juice and oil.
const UNIT: Record<string, number> = {
  kg: 1, kgs: 1, kilo: 1, kilos: 1, g: 0.001, gm: 0.001, gms: 0.001, gram: 0.001, grams: 0.001,
  l: 1, ltr: 1, ltrs: 1, litre: 1, litres: 1, liter: 1, liters: 1, ml: 0.001,
};
const U = '(kgs?|kilos?|gms?|grams?|g|ltrs?|litres?|liters?|l|ml)';

export function kgFromPack(pack?: string | null): number {
  const s = (pack ?? '').toLowerCase().replace(/,/g, '.');
  const multi = s.match(new RegExp(`(\\d+)\\s*[x×*]\\s*(\\d*\\.?\\d+)\\s*${U}\\b`));
  if (multi) return round3(+multi[1] * +multi[2] * UNIT[multi[3]]);
  const one = s.match(new RegExp(`(\\d*\\.?\\d+)\\s*${U}\\b`));
  if (one) return round3(+one[1] * UNIT[one[2]]);
  return 0;
}
const round3 = (n: number) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0);

/** The weight to use for a product: what was entered, otherwise what the pack size says. */
export const effectiveKg = (unitWeightKg: number | null | undefined, pack?: string | null) =>
  Number(unitWeightKg) > 0 ? Number(unitWeightKg) : kgFromPack(pack);
