'use client';
import { useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { parseGS1 } from '@/lib/gs1';
import { readExpiryFromPhoto } from '@/lib/ocrRead';
import { kgFromPack } from '@/lib/weight';
import { parseCSV } from '@/lib/csv';
import { CATEGORIES, DEFAULT_PARAMS, computePrice, hoursUntil, inr, statusFor, type ProductRow } from '@/lib/pricing';
import { CategoryIcon, Carrot, Tomato, Jar } from '@/components/Art';
import { PageTitle, Sheet, StatusChip, daysLabel } from '@/components/ui';
import { fmtDate, todayIST } from '@/lib/time';
import { friendlyError, isNetworkError } from '@/lib/messages';
import { useT } from '@/components/LangProvider';

const Scanner = dynamic(() => import('@/components/Scanner'), { ssr: false });

type Form = {
  barcode: string; name: string; brand: string; category: string; pack_size: string; unit_weight_kg: string;
  mrp: string; expiry_date: string; lot: string; quantity: string; cost_price: string;
};
const EMPTY: Form = { barcode: '', name: '', brand: '', category: '', pack_size: '', unit_weight_kg: '', mrp: '', expiry_date: '', lot: '', quantity: '1', cost_price: '' };

function weightFromQuantity(q?: string): string {
  const k = kgFromPack(q);
  return k > 0 ? String(k) : '';
}

export default function ScanPage() {
  const t = useT();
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
  const [ocrPct, setOcrPct] = useState(0);
  const [ocrSaw, setOcrSaw] = useState<string | null>(null);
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
      setLookup(t('s.look.known'));
      return;
    }
    setKnown(null);
    setForm(f);
    if (!/^\d{8,14}$/.test(code)) { setLookup(t('s.look.notCode')); return; }
    setLookup(t('s.look.busy'));
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,quantity`);
      const j = await r.json();
      if (j.status === 1 && j.product?.product_name) {
        setForm((cur) => cur && ({ ...cur, name: j.product.product_name, brand: (j.product.brands ?? '').split(',')[0], pack_size: j.product.quantity ?? '', unit_weight_kg: weightFromQuantity(j.product.quantity) }));
        setLookup(t('s.look.found'));
      } else setLookup(t('s.look.unknown'));
    } catch { setLookup(t('s.look.offline')); }
  }

  async function runOCR(file: File) {
    setOcrBusy(true); setOcrPct(0); setOcrSaw(null);
    try {
      const r = await readExpiryFromPhoto(file, setOcrPct);
      if (r.date) {
        set('expiry_date', r.date);
        flash(r.confidence === 'high' ? t('s.ocr.ok') : t('ocr.low', { date: fmtDate(r.date) }));
      } else {
        setOcrSaw(r.text ? r.text.replace(/\s+/g, ' ').slice(0, 140) : '');
        flash(t('s.ocr.none'));
      }
    } catch (e) { flash(isNetworkError(e) ? t('ocr.offline') : t('s.ocr.fail')); }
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
    !form.name.trim() && t('s.m.name'), !form.category && t('s.m.kind'), !(+form.mrp > 0) && t('s.m.mrp'),
    !form.expiry_date && t('s.m.expiry'), !(+form.quantity > 0) && t('s.m.qty'), (form.cost_price === '' || +form.cost_price < 0) && t('s.m.cost'),
    (form.cost_price !== '' && +form.cost_price > +form.mrp && +form.mrp > 0) && t('s.m.costHigh'),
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
        pack_size: form.pack_size || null, unit_weight_kg: +form.unit_weight_kg || kgFromPack(form.pack_size) || 0, mrp: +form.mrp,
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
      flash(t('s.saved', { n: form.quantity, name: form.name }));
      setForm(null); setKnown(null); setEditing(false); setPhoto(null); setConfirm(false); setLookup(null);
      reload();
    } catch (e: any) {
      flash(isNetworkError(e) ? t('s.noNet') : friendlyError(e));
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
            pack_size: r.pack_size || null, unit_weight_kg: +r.unit_weight_kg || kgFromPack(r.pack_size) || 0, mrp: +r.mrp,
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
    flash(bad ? t('s.importedSkipped', { n: ok, m: bad }) : t('s.imported', { n: ok }));
    reload();
  }

  const minDate = todayIST();

  return (
    <div className="max-w-xl mx-auto">
      <PageTitle title={t('s.title')} sub={t('s.sub')} />

      {!form && !scanning && (
        <div className="space-y-3">
          <button onClick={() => setScanning(true)} className="w-full card flex items-center gap-4 text-left hover:border-moss transition">
            <div className="w-16 h-16 rounded-2xl bg-sage/30 grid place-items-center"><Carrot className="w-11 h-11" /></div>
            <div><div className="font-display text-xl">{t('s.scan')}</div><div className="text-sm text-bark/80">{t('s.scanSub')}</div></div>
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => { setKnown(null); setEditing(false); setLookup(null); setForm({ ...EMPTY }); }} className="card text-left hover:border-moss">
              <Tomato className="w-9 h-9 mb-2" /><div className="font-medium">{t('s.type')}</div><div className="text-xs text-bark/70">{t('s.typeSub')}</div>
            </button>
            <label className="card text-left hover:border-moss cursor-pointer">
              <Jar className="w-9 h-9 mb-2" /><div className="font-medium">{t('s.many')}</div><div className="text-xs text-bark/70">{t('s.manySub')}</div>
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsvRows(parseCSV(await f.text())); e.target.value = ''; }} />
            </label>
          </div>
          <details className="text-sm text-bark/80 px-1">
            <summary className="cursor-pointer">{t('s.csvHow')}</summary>
            <code className="block mt-2 text-xs bg-cream p-2 rounded-lg overflow-x-auto">barcode,name,brand,category,pack_size,unit_weight_kg,mrp,cost_price,quantity,expiry_date,lot</code>
            <p className="mt-1 text-xs">{t('s.csvHelp', { cats: CATEGORIES.join(', ') })}</p>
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
              <h2 className="text-lg">{known ? known.name : t('s.about')}</h2>
            </div>
            {(!known || editing) && (
              <>
                <div><label className="label">{t('s.name')}</label><input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={t('s.namePh')} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label">{t('s.brand')}</label><input className="input" value={form.brand} onChange={(e) => set('brand', e.target.value)} /></div>
                  <div><label className="label">{t('s.barcode')}</label><input className="input" inputMode="numeric" value={form.barcode} onChange={(e) => set('barcode', e.target.value)} /></div>
                </div>
                <div>
                  <label className="label">{t('s.kind')}</label>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((c) => (
                      <button key={c} type="button" onClick={() => set('category', c)} className={`tab ${form.category === c ? 'tab-on' : ''}`}>{t(`cat.${c}`)}</button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div><label className="label">{t('s.pack')}</label><input className="input" value={form.pack_size} onChange={(e) => set('pack_size', e.target.value)} onBlur={() => { if (!(+form.unit_weight_kg > 0)) { const w = weightFromQuantity(form.pack_size); if (w) set('unit_weight_kg', w); } }} placeholder={t('s.packPh')} /></div>
                  <div><label className="label">{t('s.weight')}</label><input className="input" inputMode="decimal" value={form.unit_weight_kg} onChange={(e) => set('unit_weight_kg', e.target.value)} placeholder="0.5" /><p className="text-xs text-bark/70 mt-1">{t('s.weightHint')}</p></div>
                  <div><label className="label">{t('s.mrp')}</label><input className="input" inputMode="decimal" value={form.mrp} onChange={(e) => set('mrp', e.target.value)} /></div>
                </div>
                <div><label className="label">{t('s.photo')}</label><input type="file" accept="image/*" capture="environment" className="text-sm" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></div>
              </>
            )}
            {known && !editing && (
              <div className="flex gap-3 items-end">
                <div className="flex-1"><label className="label">{t('s.mrpShort')}</label><input className="input" inputMode="decimal" value={form.mrp} onChange={(e) => set('mrp', e.target.value)} /></div>
                <button className="text-sm underline text-bark pb-3" onClick={() => setEditing(true)}>{t('s.change')}</button>
              </div>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg">{t('s.delivery')}</h2>
            <div>
              <label className="label">{t('s.expiry')}</label>
              <div className="flex gap-2">
                <input type="date" className="input" min={minDate} value={form.expiry_date} onChange={(e) => set('expiry_date', e.target.value)} />
                <button type="button" className="btn-ghost shrink-0" disabled={ocrBusy} onClick={() => ocrInput.current?.click()}>{ocrBusy ? t('ocr.reading', { pct: ocrPct }) : t('s.readPhoto')}</button>
                <input ref={ocrInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) runOCR(f); e.target.value = ''; }} />
              </div>
              <p className="text-xs text-bark/70 mt-1">{t('ocr.tips')}</p>
              {ocrSaw != null && <p className="text-xs text-bark/80 mt-1">{ocrSaw ? t('ocr.saw', { text: ocrSaw }) : t('ocr.sawNothing')}</p>}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className="label">{t('s.qty')}</label><input className="input" inputMode="numeric" value={form.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} /></div>
              <div><label className="label">{t('s.cost')}</label><input className="input" inputMode="decimal" value={form.cost_price} onChange={(e) => set('cost_price', e.target.value)} />{+form.cost_price > +form.mrp && +form.mrp > 0 && <p className="text-xs text-rust mt-1">{t('s.costHigh')}</p>}</div>
              <div><label className="label">{t('s.lot')}</label><input className="input" value={form.lot} onChange={(e) => set('lot', e.target.value)} /></div>
            </div>
          </section>

          {!valid && missing.length > 0 && <p className="text-sm text-bark/80">{t('s.need', { list: missing.join(', ') })}</p>}
          <div className="flex gap-3">
            <button className="btn-ghost flex-1" onClick={() => { setForm(null); setKnown(null); setEditing(false); setLookup(null); }}>{t('common.cancel')}</button>
            <button className="btn-primary flex-[2]" disabled={!valid} onClick={() => setConfirm(true)}>{t('s.review')}</button>
          </div>
        </div>
      )}

      <Sheet open={confirm && !!form && !!preview} onClose={() => setConfirm(false)} title={t('s.checkTitle')}>
        {form && preview && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <CategoryIcon category={form.category} className="w-12 h-12" />
              <div>
                <div className="font-medium">{form.quantity} × {form.name}</div>
                <div className="text-sm text-bark/80">{t('s.expiresOn', { date: fmtDate(form.expiry_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) })}</div>
              </div>
            </div>
            <div className="rounded-2xl bg-cream p-4 text-center">
              <div className="font-display text-3xl">{daysLabel(preview.h, t)}</div>
              <div className="mt-2 flex justify-center gap-2 items-center"><StatusChip s={preview.status} />
                <span className="text-sm">{t('s.priceToday', { p: inr(preview.price) })}</span></div>
              <p className="text-xs text-bark/70 mt-2">{t('s.discStarts', { n: preview.T })}</p>
            </div>
            {preview.h < 24 * 2 && <p className="text-sm text-rust">{t('s.verySoon')}</p>}
            {!(+form.unit_weight_kg > 0) && <p className="text-sm text-bark">{t('s.noWeight')}</p>}
            <div className="flex gap-3">
              <button className="btn-ghost flex-1" onClick={() => setConfirm(false)}>{t('s.fix')}</button>
              <button className="btn-primary flex-[2]" disabled={busy} onClick={save}>{busy ? t('common.saving') : t('s.saveOk')}</button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!csvRows} onClose={() => setCsvRows(null)} title={t('s.csvTitle')}>
        <p className="text-sm mb-4">{t('s.csvFound', { n: csvRows?.length ?? 0 })}</p>
        <button className="btn-primary w-full" disabled={busy || !csvRows?.length} onClick={importCSV}>{busy ? t('s.adding') : t('s.addAll')}</button>
      </Sheet>

      {toast && <div className="fixed bottom-24 md:bottom-6 inset-x-0 mx-auto w-fit max-w-[90%] bg-soil text-cream text-sm px-4 py-2.5 rounded-full shadow-lg z-50">{toast}</div>}
    </div>
  );
}
