// Reads an expiry date from a photo of a pack, in the browser.
// Phone photos are big and the date is often small, faint ink-jet print, so we clean the picture
// up and try several ways of reading it instead of one.
import { guessExpiryDetailed, type ExpiryGuess } from './ocrDate';

export type OcrResult = ExpiryGuess & { text: string };
type Pass = { crop?: [number, number, number, number]; mode: 'gray' | 'otsu' | 'inv'; psm: '6' | '11' };

const PASSES: Pass[] = [
  { mode: 'gray', psm: '11' },
  { mode: 'otsu', psm: '6' },
  { crop: [0.1, 0.25, 0.8, 0.5], mode: 'gray', psm: '6' },   // date is usually aimed at the middle
  { mode: 'inv', psm: '11' },
  { crop: [0.1, 0.25, 0.8, 0.5], mode: 'otsu', psm: '7' as any },
];

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}

function render(src: ImageBitmap | HTMLImageElement, p: Pass): HTMLCanvasElement {
  const sw = 'width' in src ? src.width : 0, sh = 'height' in src ? src.height : 0;
  const [cx, cy, cw, ch] = p.crop ?? [0, 0, 1, 1];
  const x = Math.round(sw * cx), y = Math.round(sh * cy), w = Math.round(sw * cw), h = Math.round(sh * ch);
  // text reads best when characters are roughly 30 px tall: shrink huge photos, enlarge small crops
  const target = 1800;
  const scale = Math.min(2.5, target / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src as CanvasImageSource, x, y, w, h, 0, 0, c.width, c.height);

  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data, n = c.width * c.height;
  const gray = new Uint8ClampedArray(n);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < n; i++) { const v = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]); gray[i] = v; hist[v]++; }

  // stretch contrast between the 2nd and 98th percentile
  const pct = (q: number) => { let s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= n * q) return v; } return 255; };
  const lo = pct(0.02), hi = Math.max(lo + 1, pct(0.98));
  for (let i = 0; i < n; i++) gray[i] = Math.max(0, Math.min(255, ((gray[i] - lo) * 255) / (hi - lo)));

  let thr = -1;
  if (p.mode !== 'gray') {
    const h2 = new Array(256).fill(0); for (let i = 0; i < n; i++) h2[gray[i] | 0]++;
    let sum = 0; for (let v = 0; v < 256; v++) sum += v * h2[v];
    let sB = 0, wB = 0, best = 0; thr = 128;
    for (let v = 0; v < 256; v++) { wB += h2[v]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += v * h2[v]; const mB = sB / wB, mF = (sum - sB) / wF; const between = wB * wF * (mB - mF) ** 2; if (between > best) { best = between; thr = v; } }
  }
  for (let i = 0; i < n; i++) {
    let v = gray[i];
    if (thr >= 0) { v = v > thr ? 255 : 0; if (p.mode === 'inv') v = 255 - v; }
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** onProgress gets 0–100. Throws if the reader could not start (for example no internet on first use). */
export async function readExpiryFromPhoto(file: File, onProgress?: (pct: number) => void): Promise<OcrResult> {
  const { createWorker } = await import('tesseract.js');
  let passIndex = 0;
  const worker: any = await (createWorker as any)('eng', 1, {
    logger: (m: any) => {
      if (m?.status === 'recognizing text' && typeof m.progress === 'number') onProgress?.(Math.round(((passIndex + m.progress) / PASSES.length) * 100));
    },
  });
  let all = '';
  let best: OcrResult = { date: null, confidence: 'none', candidates: [], text: '' };
  try {
    const src = await loadBitmap(file);
    for (; passIndex < PASSES.length; passIndex++) {
      const p = PASSES[passIndex];
      await worker.setParameters({ tessedit_pageseg_mode: p.psm, preserve_interword_spaces: '1', user_defined_dpi: '300' });
      const { data } = await worker.recognize(render(src, p));
      all += '\n' + (data?.text ?? '');
      const guess = guessExpiryDetailed(all);
      best = { ...guess, text: all.trim() };
      if (guess.confidence === 'high') break;
    }
  } finally { try { await worker.terminate(); } catch { /* ignore */ } }
  onProgress?.(100);
  return best;
}
