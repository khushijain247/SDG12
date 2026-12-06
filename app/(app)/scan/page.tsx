'use client';
import { useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { parseGS1 } from '@/lib/gs1';
import { guessExpiry } from '@/lib/ocrDate';
import { parseCSV } from '@/lib/csv';
import { CATEGORIES, DEFAULT_PARAMS, computePrice, hoursUntil, inr, statusFor, type ProductRow } from '@/lib/pricing';
import { CategoryIcon, Carrot, Tomato, Jar } from '@/components/Art';
import { PageTitle, Sheet, StatusChip, daysLabel } from '@/components/ui';
import { fmtDate, todayIST } from '@/lib/time';
import { friendlyError, isNetworkError } from '@/lib/messages';

const Scanner = dynamic(() => import('@/components/Scanner'), { ssr: false });

type Form = {
  barcode: string; name: string; brand: string; category: string; pack_size: string; unit_weight_kg: string;
  mrp: string; expiry_date: string; lot: string; quantity: string; cost_price: string;
};
const EMPTY: Form = { barcode: '', name: '', brand: '', category: '', pack_size: '', unit_weight_kg: '', mrp: '', expiry_date: '', lot: '', quantity: '1', cost_price: '' };

function weightFromQuantity(q?: string): string {
  const m = q?.toLowerCase().match(/([\d.]+)\s*(kg|g|l|ml|ltr|litre)/);
  if (!m) return '';
  const n = parseFloat(m[1]);
  return String(m[2] === 'g' || m[2] === 'ml' ? n / 1000 : n);
}

export default function ScanPage() {
  const { products, settings, reload } = useStore();
  const [scanning, setScanning] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [known, setKnown] = useState<ProductRow | null>(null);
  const [editing, setEditing] = useState(false); // editing a known product's details (keeps known.id so we update, never duplicate)
  const [lookup, setLookup] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [csvRows, setCsvRows] = useState<Record<string, string>[] | null>(null);
  const ocrInput = useRef<HTMLInputElement>(null);

  const set = (k: keyof Form, v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 4500); };

  async function handleCode(raw: string) {
    setScanning(false);
    setEditing(false);
    const gs1 = parseGS1(raw);
    const code = gs1?.barcode ?? raw.trim();
    const f: Form = { ...EMPTY, barcode: code, expiry_date: gs1?.expiry ?? gs1?.bestBefore ?? '', lot: gs1?.lot ?? '' };

    const mine = products.find((p) => p.barcode === code);
    if (mine) {
      setKnown(mine);
      setForm({ ...f, name: mine.name, brand: mine.brand ?? '', category: mine.category, pack_size: mine.pack_size ?? '', unit_weight_kg: String(mine.unit_weight_kg), mrp: String(mine.mrp) });
      setLookup('You’ve added this product before. Just enter the expiry date and how many you received.');
      return;
    }
    setKnown(null);
    setForm(f);
    if (!/^\d{8,14}$/.test(code)) { setLookup('This doesn’t look like a product barcode. Please fill in the details yourself.'); return; }
    setLookup('Looking up this product…');
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,quantity`);
      const j = await r.json();
      if (j.status === 1 && j.product?.product_name) {
        setForm((cur) => cur && ({ ...cur, name: j.product.product_name, brand: (j.product.brands ?? '').split(',')[0], pack_size: j.product.quantity ?? '', unit_weight_kg: weightFromQuantity(j.product.quantity) }));
        setLookup('Found it. Please check the details are right.');
      } else setLookup('We don’t know this product yet. Fill it in once and the app will remember it next time.');
    } catch { setLookup('No internet, so we couldn’t look it up. Please type the details.'); }
  }

  async function runOCR(file: File) {
    setOcrBusy(true);
    try {
      const { recognize } = await import('tesseract.js');
      const { data } = await recognize(file, 'eng');
      const d = guessExpiry(data.text);
      if (d) { set('expiry_date', d); flash('Date read from the photo. Please check it matches the pack.'); }
      else flash('Couldn’t read a date from that photo. Please pick it yourself.');
    } catch { flash('Couldn’t read the photo. Please pick the date yourself.'); }
    setOcrBusy(false);
  }

  const preview = useMemo(() => {
    if (!form?.expiry_date || !form.mrp || !form.category) return null;
    const params = settings.find((s) => s.category === form.category) ?? DEFAULT_PARAMS;
    const h = hoursUntil(form.expiry_date);
    const r = computePrice({ mrp: +form.mrp, cost: +(form.cost_price || 0), hoursLeft: h, params });
    return { h, status: statusFor(h, params.t_days), price: r.price, T: params.t_days };
  }, [form, settings]);

  const valid = form && form.name.trim() && form.category && +form.mrp > 0 && form.expiry_date && +form.quantity > 0 && form.cost_price !== '' && +form.cost_price >= 0 && +form.cost_price <= +form.mrp;

  const missing = form ? [
    !form.name.trim() && 'product name', !form.category && 'what kind of food it is', !(+form.mrp > 0) && 'printed price',
    !form.expiry_date && 'expiry date', !(+form.quantity > 0) && 'how many', (form.cost_price === '' || +form.cost_price < 0) && 'what you paid',
    (form.cost_price !== '' && +form.cost_price > +form.mrp && +form.mrp > 0) && 'a cost that’s not above the printed price',
  ].filter(Boolean) as string[] : [];

  async function save() {
    if (!form) return;
    setBusy(true);
    const sb = supabase();
    try {
      let productId = known?.id;
      let photo_url: string | null = null;
      if (photo) {
        const path = `${crypto.randomUUID()}-${photo.name.replace(/[^\w.]/g, '')}`;
        const up = await sb.storage.from('product-photos').upload(path, photo);
        if (!up.error) photo_url = sb.storage.from('product-photos').getPublicUrl(path).data.publicUrl;
      }
      const prod = {
        barcode: form.barcode || null, name: form.name.trim(), brand: form.brand || null, category: form.category,
        pack_size: form.pack_size || null, unit_weight_kg: +form.unit_weight_kg || 0, mrp: +form.mrp,
        ...(photo_url ? { photo_url } : {}),
      };
      if (productId) {
        const { error } = await sb.from('products').update(prod).eq('id', productId);
        if (error) throw error;
      } else {
        const { data, error } = await sb.from('products').insert(prod).select('id').single();
        if (error) throw error;
        productId = data.id;
      }
      const { error } = await sb.from('batches').insert({
        product_id: productId, expiry_date: form.expiry_date, lot: form.lot || null,
        quantity: +form.quantity, received_qty: +form.quantity, cost_price: +form.cost_price,
      });
      if (error) throw error;
      flash(`Saved: ${form.quantity} × ${form.name}`);
      setForm(null); setKnown(null); setEditing(false); setPhoto(null); setConfirm(false); setLookup(null);
      reload();
    } catch (e: any) {
      flash(isNetworkError(e) ? 'No internet, so this wasn’t saved. Please try again when you’re online.' : friendlyError(e));
    }
    setBusy(false);
  }

  async function importCSV() {
    if (!csvRows) return;
    setBusy(true);
    const sb = supabase();
    let ok = 0, bad = 0;
    const cache = new Map(products.map((p) => [p.barcode || p.name.toLowerCase(), p.id]));
    for (const r of csvRows) {
      try {
        const cat = CATEGORIES.find((c) => c.toLowerCase() === (r.category ?? '').toLowerCase());
        if (!r.name || !cat || !(+r.mrp > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(r.expiry_date ?? '')) throw 0;
        const key = r.barcode || r.name.toLowerCase();
        let pid = cache.get(key);
        if (!pid) {
          const { data, error } = await sb.from('products').insert({
            barcode: r.barcode || null, name: r.name, brand: r.brand || null, category: cat,
            pack_size: r.pack_size || null, unit_weight_kg: +r.unit_weight_kg || 0, mrp: +r.mrp,
          }).select('id').single();
          if (error) throw error;
          pid = data.id as string; cache.set(key, pid);
        }
        const q = Math.max(1, Math.round(+r.quantity || 1));
        const { error } = await sb.from('batches').insert({ product_id: pid, expiry_date: r.expiry_date, lot: r.lot || null, quantity: q, received_qty: q, cost_price: +r.cost_price || 0 });
        if (error) throw error;
        ok++;
      } catch { bad++; }
    }
    setBusy(false); setCsvRows(null);
    flash(`Added ${ok} item${ok === 1 ? '' : 's'}${bad ? `. ${bad} row${bad === 1 ? ' was' : 's were'} skipped because something was missing or wrong` : ''}`);
    reload();
  }

  const minDate = todayIST();

  return (
    <div className="max-w-xl mx-auto">
      <PageTitle title="Add stock" sub="Scan the barcode, check the expiry date, then save." />

      {!form && !scanning && (
        <div className="space-y-3">
          <button onClick={() => setScanning(true)} className="w-full card flex items-center gap-4 text-left hover:border-moss transition">
            <div className="w-16 h-16 rounded-2xl bg-sage/30 grid place-items-center"><Carrot className="w-11 h-11" /></div>
            <div><div className="font-display text-xl">Scan the barcode</div><div className="text-sm text-bark/80">Point your phone camera at the barcode on the pack</div></div>
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => { setKnown(null); setEditing(false); setLookup(null); setForm({ ...EMPTY }); }} className="card text-left hover:border-moss">
              <Tomato className="w-9 h-9 mb-2" /><div className="font-medium">Type it in</div><div className="text-xs text-bark/70">No barcode, or loose items</div>
            </button>
            <label className="card text-left hover:border-moss cursor-pointer">
              <Jar className="w-9 h-9 mb-2" /><div className="font-medium">Add many at once</div><div className="text-xs text-bark/70">Upload a spreadsheet (CSV file)</div>
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsvRows(parseCSV(await f.text())); e.target.value = ''; }} />
            </label>
          </div>
          <details className="text-sm text-bark/80 px-1">
            <summary className="cursor-pointer">How should my spreadsheet look?</summary>
            <code className="block mt-2 text-xs bg-cream p-2 rounded-lg overflow-x-auto">barcode,name,brand,category,pack_size,unit_weight_kg,mrp,cost_price,quantity,expiry_date,lot</code>
            <p className="mt-1 text-xs">The first row must have these column names. Write dates like 2026-12-31 (year-month-day). The category must be one of: {CATEGORIES.join(', ')}.</p>
          </details>
        </div>
      )}

      {scanning && <Scanner onResult={handleCode} onClose={() => setScanning(false)} />}

      {form && (
        <div className="space-y-4">
          {lookup && <p className="text-sm bg-sand/60 rounded-xl px-3 py-2">{lookup}</p>}

          <section className="card space-y-3">
            <div className="flex items-center gap-3">
              {form.category ? <CategoryIcon category={form.category} /> : <Carrot className="w-9 h-9" />}
              <h2 className="text-lg">{known ? known.name : 'About the product'}</h2>
            </div>
            {(!known || editing) && (
              <>
                <div><label className="label">Product name *</label><input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Amul Taaza Milk" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label">Brand</label><input className="input" value={form.brand} onChange={(e) => set('brand', e.target.value)} /></div>
                  <div><label className="label">Barcode</label><input className="input" inputMode="numeric" value={form.barcode} onChange={(e) => set('barcode', e.target.value)} /></div>
                </div>
                <div>
                  <label className="label">What kind of food is it? *</label>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((c) => (
                      <button key={c} type="button" onClick={() => set('category', c)} className={`tab ${form.category === c ? 'tab-on' : ''}`}>{c}</button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div><label className="label">Pack size</label><input className="input" value={form.pack_size} onChange={(e) => set('pack_size', e.target.value)} placeholder="500 ml" /></div>
                  <div><label className="label">Weight of one pack (kg)</label><input className="input" inputMode="decimal" value={form.unit_weight_kg} onChange={(e) => set('unit_weight_kg', e.target.value)} placeholder="0.5" /></div>
                  <div><label className="label">Printed price (MRP) ₹ *</label><input className="input" inputMode="decimal" value={form.mrp} onChange={(e) => set('mrp', e.target.value)} /></div>
                </div>
                <div><label className="label">Photo (optional)</label><input type="file" accept="image/*" capture="environment" className="text-sm" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></div>
              </>
            )}
            {known && !editing && (
              <div className="flex gap-3 items-end">
                <div className="flex-1"><label className="label">Printed price (MRP) ₹</label><input className="input" inputMode="decimal" value={form.mrp} onChange={(e) => set('mrp', e.target.value)} /></div>
                <button className="text-sm underline text-bark pb-3" onClick={() => setEditing(true)}>Change product details</button>
              </div>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg">This delivery</h2>
            <div>
              <label className="label">Expiry date *</label>
              <div className="flex gap-2">
                <input type="date" className="input" min={minDate} value={form.expiry_date} onChange={(e) => set('expiry_date', e.target.value)} />
                <button type="button" className="btn-ghost shrink-0" disabled={ocrBusy} onClick={() => ocrInput.current?.click()}>{ocrBusy ? 'Reading…' : 'Read from photo'}</button>
                <input ref={ocrInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) runOCR(f); e.target.value = ''; }} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className="label">How many? *</label><input className="input" inputMode="numeric" value={form.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} /></div>
              <div><label className="label">You paid ₹ (each) *</label><input className="input" inputMode="decimal" value={form.cost_price} onChange={(e) => set('cost_price', e.target.value)} />{+form.cost_price > +form.mrp && +form.mrp > 0 && <p className="text-xs text-rust mt-1">That’s more than the printed price. Please check.</p>}</div>
              <div><label className="label">Batch no. (optional)</label><input className="input" value={form.lot} onChange={(e) => set('lot', e.target.value)} /></div>
            </div>
          </section>

          {!valid && missing.length > 0 && <p className="text-sm text-bark/80">Still needed: {missing.join(', ')}.</p>}
          <div className="flex gap-3">
            <button className="btn-ghost flex-1" onClick={() => { setForm(null); setKnown(null); setEditing(false); setLookup(null); }}>Cancel</button>
            <button className="btn-primary flex-[2]" disabled={!valid} onClick={() => setConfirm(true)}>Check and save</button>
          </div>
        </div>
      )}

      <Sheet open={confirm && !!form && !!preview} onClose={() => setConfirm(false)} title="Check before saving">
        {form && preview && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <CategoryIcon category={form.category} className="w-12 h-12" />
              <div>
                <div className="font-medium">{form.quantity} × {form.name}</div>
                <div className="text-sm text-bark/80">Expires {fmtDate(form.expiry_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
              </div>
            </div>
            <div className="rounded-2xl bg-cream p-4 text-center">
              <div className="font-display text-3xl">{daysLabel(preview.h)}</div>
              <div className="mt-2 flex justify-center gap-2 items-center"><StatusChip s={preview.status} />
                <span className="text-sm">Price today {inr(preview.price)}</span></div>
              <p className="text-xs text-bark/70 mt-2">Discounts start {preview.T} days before expiry.</p>
            </div>
            {preview.h < 24 * 2 && <p className="text-sm text-rust">That is very soon. Double-check the date on the pack.</p>}
            {!(+form.unit_weight_kg > 0) && <p className="text-sm text-bark">You didn’t enter the weight of one pack, so this item won’t count towards the kilograms saved in your impact numbers.</p>}
            <div className="flex gap-3">
              <button className="btn-ghost flex-1" onClick={() => setConfirm(false)}>Go back and fix</button>
              <button className="btn-primary flex-[2]" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Looks right, save'}</button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!csvRows} onClose={() => setCsvRows(null)} title="Add many items at once">
        <p className="text-sm mb-4">We found {csvRows?.length ?? 0} row{csvRows?.length === 1 ? '' : 's'}. Each row is added as a new delivery. Products you already have are matched by barcode or name.</p>
        <button className="btn-primary w-full" disabled={busy || !csvRows?.length} onClick={importCSV}>{busy ? 'Adding…' : 'Add them all'}</button>
      </Sheet>

      {toast && <div className="fixed bottom-24 md:bottom-6 inset-x-0 mx-auto w-fit max-w-[90%] bg-soil text-cream text-sm px-4 py-2.5 rounded-full shadow-lg z-50">{toast}</div>}
    </div>
  );
}
