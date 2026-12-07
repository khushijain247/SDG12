// Weight of one pack in kg, read from text like "500 ml", "1.5 kg" or "6 x 200 g" (1 ml counts as 1 g). Empty if unreadable.
export function weightFromQuantity(q?: string): string {
const t = (q ?? '').toLowerCase().replace(/×/g, 'x');
const unit = (u: string) => (u === 'g' || u === 'gm' || u === 'gms' || u === 'gram' || u === 'grams' || u === 'ml' ? 0.001 : 1);
const multi = t.match(/(\d+)\s*x\s*([\d.]+)\s*(kg|gms?|grams?|g|litres?|ltr|l|ml)\b/); // "6 x 200 g"
if (multi) return String(+(+multi[1] * parseFloat(multi[2]) * unit(multi[3])).toFixed(3));
const m = t.match(/([\d.]+)\s*(kg|gms?|grams?|g|litres?|ltr|l|ml)\b/);
if (!m) return '';
return String(+(parseFloat(m[1]) * unit(m[2])).toFixed(3));
}
