'use client';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { inr, pct, type PricedBatch } from '@/lib/pricing';
import { CategoryIcon, Tomato } from '@/components/Art';
import { Empty, PageTitle, Sheet, StatusChip, daysLabel } from '@/components/ui';

type Ev = { at: string; price: number; discount: number; source: string; reason: string | null };

export default function PricesPage() {
  const { priced, store, member, reload } = useStore();
  const [onlyDisc, setOnlyDisc] = useState(true);
  const [selId, setSelId] = useState<string | null>(null);
  const sel = useMemo(() => (selId ? priced.find((b) => b.id === selId && b.quantity > 0) ?? null : null), [selId, priced]);

  const rows = priced
    .filter((b) => b.quantity > 0 && b.result.price != null)
    .filter((b) => !onlyDisc || b.result.discount > 0)
    .sort((a, b) => a.hoursLeft - b.hoursLeft);

  const today = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div>
      <div className="no-print">
        <PageTitle title="Prices" sub="Live from the markdown rule" right={<button className="btn-ghost" onClick={() => window.print()}>Print shelf list</button>} />
        <div className="flex gap-2 mb-4">
          <button className={`tab ${onlyDisc ? 'tab-on' : ''}`} onClick={() => setOnlyDisc(true)}>Discounted</button>
          <button className={`tab ${!onlyDisc ? 'tab-on' : ''}`} onClick={() => setOnlyDisc(false)}>All prices</button>
        </div>
      </div>

      {/* Print header */}
      <div className="hidden print:block mb-4">
        <h1 className="text-2xl">{store?.name} · Save food deals</h1>
        <p className="text-sm">Shelf prices as of {today}. Discounts reduce food waste (SDG 12.3).</p>
      </div>

      {!rows.length ? (
        <Empty art={<Tomato />} title={onlyDisc ? 'No markdowns right now' : 'No priced stock'}>{onlyDisc ? 'Everything is selling at MRP.' : 'Add stock to see prices.'}</Empty>
      ) : (
        <div className="card !p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-cream text-left text-xs uppercase tracking-wide text-bark/80">
              <tr><th className="p-3">Item</th><th className="p-3 hidden sm:table-cell">Expiry</th><th className="p-3 text-right">MRP</th><th className="p-3 text-right">Price</th></tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="border-t border-sand hover:bg-cream/60 cursor-pointer" onClick={() => setSelId(b.id)}>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <CategoryIcon category={b.product.category} className="w-7 h-7 shrink-0 no-print" />
                      <div className="min-w-0">
                        <div className="font-medium truncate">{b.product.name}</div>
                        <div className="text-xs text-bark/70 no-print">
                          {b.result.source === 'override' && <span className="chip bg-mustard/30 mr-1">Override</span>}
                          {b.result.floorApplied && <span className="chip bg-sand mr-1">Floor</span>}
                          {b.result.freshCapApplied && <span className="chip bg-sage/30 mr-1">Fresh cap</span>}
                          <span className="sm:hidden">{daysLabel(b.hoursLeft)}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 hidden sm:table-cell"><StatusChip s={b.status} /> <span className="text-xs ml-1">{daysLabel(b.hoursLeft)}</span></td>
                  <td className="p-3 text-right text-bark/70">{b.result.discount > 0 ? <s>{inr(b.product.mrp)}</s> : inr(b.product.mrp)}</td>
                  <td className="p-3 text-right">
                    <div className="font-display text-base">{inr(b.result.price)}</div>
                    {b.result.discount > 0 && <div className="text-xs text-clay">−{pct(b.result.discount)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sel && <PriceSheet key={sel.id} b={sel} canOverride={member.role === 'owner'} onClose={() => setSelId(null)} onDone={() => { setSelId(null); reload(); }} />}
    </div>
  );
}

function PriceSheet({ b, canOverride, onClose, onDone }: { b: PricedBatch; canOverride: boolean; onClose: () => void; onDone: () => void }) {
  const [hist, setHist] = useState<Ev[] | null>(null);
  const [price, setPrice] = useState(String(b.override_price ?? b.result.price ?? ''));
  const [reason, setReason] = useState(b.override_reason ?? '');
  const [floor, setFloor] = useState(b.floor_price != null ? String(b.floor_price) : '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase().from('price_events').select('at,price,discount,source,reason').eq('batch_id', b.id).order('at', { ascending: false }).limit(50)
      .then(({ data }) => setHist((data ?? []) as Ev[]));
  }, [b.id]);

  async function saveOverride(clear = false) {
    const p = +price;
    if (!clear && (!(p > 0) || p > b.product.mrp)) { setErr(`Price must be between ₹0.5 and MRP ${inr(b.product.mrp)}.`); return; }
    if (!clear && !reason.trim()) { setErr('Give a reason. Every override is logged.'); return; }
    setBusy(true);
    const { error } = await supabase().from('batches').update(clear
      ? { override_price: null, override_reason: null }
      : { override_price: Math.round(p * 2) / 2, override_reason: reason.trim() }).eq('id', b.id);
    setBusy(false);
    if (error) setErr(error.message); else onDone();
  }

  async function saveFloor() {
    setBusy(true);
    const { error } = await supabase().from('batches').update({ floor_price: floor === '' ? null : +floor }).eq('id', b.id);
    setBusy(false);
    if (error) setErr(error.message); else onDone();
  }

  const r = b.result;
  return (
    <Sheet open onClose={onClose} title={b.product.name}>
      <div className="rounded-2xl bg-cream p-4 mb-4 text-sm space-y-1">
        <div className="flex justify-between"><span>MRP (ceiling)</span><span>{inr(b.product.mrp)}</span></div>
        <div className="flex justify-between"><span>Rule discount d</span><span>{pct(r.ruleDiscount)} (max {pct(b.params.d_max)})</span></div>
        <div className="flex justify-between"><span>Raw price</span><span>{inr(Math.round(r.raw * 100) / 100)}</span></div>
        <div className="flex justify-between"><span>Floor</span><span>{inr(b.floor_price ?? b.cost_price)}{b.floor_price == null ? ' (cost)' : ' (salvage)'}</span></div>
        <div className="flex justify-between font-medium text-base pt-1 border-t border-sand"><span>Price now</span><span>{inr(r.price)}</span></div>
        <p className="text-xs text-bark/70 pt-1">Window {b.params.t_days} days · k {b.params.k} · {daysLabel(b.hoursLeft)}</p>
      </div>

      {canOverride ? (
        <div className="space-y-3 mb-5">
          <h3 className="text-base">Manual override</h3>
          <div className="grid grid-cols-3 gap-2">
            <input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="₹" />
            <input className="input col-span-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" />
          </div>
          <div className="flex gap-2">
            <button className="btn-clay flex-1" disabled={busy} onClick={() => saveOverride()}>Set price</button>
            {b.override_price != null && <button className="btn-ghost" disabled={busy} onClick={() => saveOverride(true)}>Back to rule</button>}
          </div>
          <h3 className="text-base pt-2">Salvage floor</h3>
          <div className="flex gap-2">
            <input className="input" inputMode="decimal" value={floor} onChange={(e) => setFloor(e.target.value)} placeholder={`Cost ₹${b.cost_price}`} />
            <button className="btn-ghost shrink-0" disabled={busy} onClick={saveFloor}>Save floor</button>
          </div>
          {err && <p className="text-sm text-rust">{err}</p>}
        </div>
      ) : <p className="text-xs text-bark/70 mb-4">Only the owner can override prices.</p>}

      <h3 className="text-base mb-2">Price history</h3>
      {!hist?.length ? <p className="text-sm text-bark/70">No changes logged yet.</p> : (
        <ul className="text-sm divide-y divide-sand">
          {hist.map((e, i) => (
            <li key={i} className="py-2 flex gap-2">
              <span className="text-bark/70 w-32 shrink-0">{new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              <span className="flex-1">{e.source === 'override' ? `Override: ${e.reason ?? ''}` : 'Rule'}</span>
              <span className="font-medium">{inr(Number(e.price))}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
