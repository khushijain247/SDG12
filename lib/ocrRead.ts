// Read an expiry date from a photo of a pack. Browser only.
// Printed dates are small, low-contrast and often dot-matrix or embossed, so one plain OCR pass on a 12-megapixel photo often
// finds nothing. We (1) shrink and clean the photo, (2) try several versions of it, (3) stop as soon as a date next to an
// "EXP / BEST BEFORE" word is found.
import { guessExpiryDetail, type Guess } from './ocrDate';
export type OcrResult = { guess: Guess | null; text: string };
async function toBitmap(file: File): Promise<ImageBitmap> {
try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
catch { return await createImageBitmap(file); }
}
type Variant = 'gray' | 'binary' | 'binary-invert';
/** Grayscale + contrast stretch (and optionally Otsu black/white), scaled so the longest side is `maxSide`. */
function render(bmp: ImageBitmap, variant: Variant, maxSide: number): HTMLCanvasElement {
const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
const c = document.createElement('canvas');
c.width = w; c.height = h;
const ctx = c.getContext('2d', { willReadFrequently: true })!;
ctx.drawImage(bmp, 0, 0, w, h);
const img = ctx.getImageData(0, 0, w, h);
const d = img.data;
const gray = new Uint8ClampedArray(w * h);
const hist = new Array(256).fill(0);
for (let i = 0, p = 0; i < d.length; i += 4, p++) {
const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
gray[p] = g; hist[g]++;
}
// stretch between the 1st and 99th percentile
const total = w * h; let lo = 0, hi = 255, acc = 0;
for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.01) { lo = v; break; } }
acc = 0;
for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.01) { hi = v; break; } }
const span = Math.max(1, hi - lo);
for (let p = 0; p < gray.length; p++) gray[p] = Math.max(0, Math.min(255, ((gray[p] - lo) * 255) / span));
let thr = -1;
if (variant !== 'gray') {
const h2 = new Array(256).fill(0);
for (let p = 0; p < gray.length; p++) h2[gray[p] | 0]++;
let sum = 0; for (let v = 0; v < 256; v++) sum += v * h2[v];
let wB = 0, sB = 0, best = 0;
for (let v = 0; v < 256; v++) {
wB += h2[v]; if (!wB) continue;
const wF = total - wB; if (!wF) break;
sB += v * h2[v];
const mB = sB / wB, mF = (sum - sB) / wF, between = wB * wF * (mB - mF) ** 2;
if (between > best) { best = between; thr = v; }
}
}
for (let i = 0, p = 0; i < d.length; i += 4, p++) {
let g = gray[p];
if (variant !== 'gray') { g = g > thr ? 255 : 0; if (variant === 'binary-invert') g = 255 - g; }
d[i] = d[i + 1] = d[i + 2] = g; d[i + 3] = 255;
}
ctx.putImageData(img, 0, 0);
return c;
}
const PASSES: { variant: Variant; maxSide: number; psm: string }[] = [
{ variant: 'gray', maxSide: 1800, psm: '6' },
{ variant: 'binary', maxSide: 2200, psm: '11' },
{ variant: 'binary-invert', maxSide: 2200, psm: '11' },
{ variant: 'gray', maxSide: 1200, psm: '11' },
];
export async function readExpiryFromPhoto(file: File, onStep?: (n: number, of: number) => void): Promise<OcrResult>
{
const { createWorker } = await import('tesseract.js');
const bmp = await toBitmap(file);
const worker = await createWorker('eng');
let allText = '';
let fallback: Guess | null = null;
try {
for (let i = 0; i < PASSES.length; i++) {
onStep?.(i + 1, PASSES.length);
const p = PASSES[i];
await worker.setParameters({ tessedit_pageseg_mode: p.psm as any, preserve_interword_spaces: '1', user_defined_dpi: '300' } as any);
const { data } = await worker.recognize(render(bmp, p.variant, p.maxSide));
allText += '\n' + data.text;
const g = guessExpiryDetail(data.text);
if (g && (g.how === 'keyword' || g.how === 'relative')) return { guess: g, text: allText };
if (g && !fallback) fallback = g;
}
// combine every pass: a date may be split across passes ("EXP" in one, the digits in another)
const combined = guessExpiryDetail(allText);
return { guess: combined ?? fallback, text: allText };
} finally {
await worker.terminate();
bmp.close?.();
}
}
