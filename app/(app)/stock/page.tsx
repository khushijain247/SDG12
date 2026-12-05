'use client';
import { Suspense, useMemo, useState } from 'react';
import { fmtDate } from '@/lib/time';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { CATEGORIES, inr, pct, type PricedBatch, type Status } from '@/lib/pricing';
import { CategoryIcon, Basket, Leaf } from '@/components/Art';
import { Empty, PageTitle, Sheet, StatusChip, daysLabel } from '@/components/ui';

const STATUSES: Status[] = ['Critical', 'Markdown', 'Watch', 'Fresh', 'Expired'];
const REASONS = [
  { r: 'sold', label: 'Sold', tone: 'btn-primary' },
  { r: 'donated', label: 'Donated', tone: 'btn-ghost' },
  { r: 'damaged', label: 'Damaged', tone: 'btn-ghost' },
  { r: 'discarded', label: 'Discarded', tone: 'btn-ghost' },
] as const;

function StockInner() {
  const { priced, loading, reload } = useStore();
  const params = useSearchParams();
  const [status, setStatus] = useState<Status | 'All' | 'Urgent'>(params.get('f') === 'urgent' ? 'Urgent' : 'All');
  const [cat, setCat] = useState<string>('All');
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState<string | null>(null);

  const live = useMemo(() => priced.filter((b) => b.quantity > 0), [priced]);
  // always the freshest copy, so quantity/price update under an open sheet; closes itself if the batch sells out elsewhere
  const sel = useMemo(() => (selId ? live.find((b) => b.id === selId) ?? null : null), [selId, live]);
  const list = useMemo(() => live
    .filter((b) => status === 'All' || (status === 'Urgent' ? b.status === 'Critical' || b.status === 'Expired' : b.status === status))
    .filter((b) => cat === 'All' || b.product.category === cat)
    .filter((b) => !q || `${b.product.name} ${b.product.brand ?? ''} ${b.product.barcode ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.hoursLeft - b.hoursLeft), [live, status, cat, q]);

  const count = (s: Status) => live.filter((b) => b.status === s).length;
  const enteringMarkdown = live.filter((b) => b.status === 'Markdown' && b.hoursLeft > 24 * (b.params.t_days - 1)).length;

  if (loading) return <div className="grid place-items-center py-20"><Leaf className="w-10 h-10 animate-pulse" /></div>;

  return (
    <div>
      <PageTitle title="Stock" sub="Soonest to expire first" right={<Link href="/scan" className="btn-primary">+ Add</Link>} />

      {/* Alerts */}
      {(count('Critical') > 0 || count('Expired') > 0 || enteringMarkdown > 0) && (
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          {count('Expired') > 0 && (
            <button onClick={() => setStatus('Expired')} className="card text-left border-bark/30">
              <div className="text-2xl font-display">{count('Expired')}</div>
              <div className="text-sm">expired. Move to discard or donation review.</div>
            </button>
          )}
          {count('Critical') > 0 && (
            <button onClick={() => setStatus('Critical')} className="card text-left bg-rust/10 border-rust/30">
              <div className="text-2xl font-display text-rust">{count('Critical')}</div>
              <div className="text-sm">on their last day. Sell or donate today.</div>
            </button>
          )}
          {enteringMarkdown > 0 && (
            <button onClick={() => setStatus('Markdown')} className="card text-left bg-clay/10 border-clay/30">
              <div className="text-2xl font-display text-clay">{enteringMarkdown}</div>
              <div className="text-sm">just entered markdown. Update shelf prices.</div>
            </button>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="space-y-2 mb-4 no-print">
        <input className="input" placeholder="Search name, brand or barcode" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
          {(['All', ...STATUSES] as const).map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={`tab ${status === s ? 'tab-on' : ''}`}>
              {s}{s !== 'All' && <span className="opacity-60 ml-1">{count(s)}</span>}
            </button>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
          {['All', ...CATEGORIES].map((c) => (
            <button key={c} onClick={() => setCat(c)} className={`tab text-xs ${cat === c ? 'tab-on' : ''}`}>{c}</button>
          ))}
        </div>
      </div>

      {!live.length ? (
        <Empty art={<Basket />} title="Your shelf is empty">Scan your first product to start tracking expiry.<div className="mt-4"><Link href="/scan" className="btn-primary">Scan a product</Link></div></Empty>
      ) : !list.length ? (
        <Empty art={<Leaf />} title="Nothing here">No batches match these filters.</Empty>
      ) : (
        <ul className="space-y-2">
          {list.map((b) => (
            <li key={b.id}>
              <button onClick={() => setSelId(b.id)} className="w-full card !p-3 flex items-center gap-3 text-left hover:border-moss transition">
                {b.product.photo_url
                  ? <img src={b.product.photo_url} alt="" className="w-12 h-12 rounded-xl object-cover" />
                  : <div className="w-12 h-12 rounded-xl bg-cream grid place-items-center"><CategoryIcon category={b.product.category} /></div>}
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{b.product.name}</div>
                  <div className="text-xs text-bark/75 truncate">{b.quantity} in stock · {b.product.pack_size ?? b.product.category}{b.lot ? ` · Lot ${b.lot}` : ''}</div>
                  <div className="mt-1 flex items-center gap-2"><StatusChip s={b.status} /><span className="text-xs text-bark/80">{daysLabel(b.hoursLeft)}</span></div>
                </div>
                <div className="text-right shrink-0">
                  {b.result.price == null ? <span className="text-xs text-bark/70">No price</span> : (
                    <>
                      <div className="font-display text-lg">{inr(b.result.price)}</div>
                      {b.result.discount > 0 && <div className="text-xs"><s className="text-bark/60">{inr(b.product.mrp)}</s> <span className="text-clay font-medium">−{pct(b.result.discount)}</span></div>}
                    </>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <AdjustSheet key={sel?.id ?? 'none'} batch={sel} onClose={() => setSelId(null)} onDone={() => { setSelId(null); reload(); }} />
    </div>
  );
}

function AdjustSheet({ batch, onClose, onDone }: { batch: PricedBatch | null; onClose: () => void; onDone: () => void }) {
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!batch) return null;
  const expired = batch.status === 'Expired';

  async function adjust(reason: (typeof REASONS)[number]['r']) {
    if (!batch) return;
    if (reason === 'sold' && expired) { setErr('Expired stock cannot be sold.'); return; }
    setBusy(true); setErr(null);
    const n = Math.min(qty, batch.quantity);
    const { error } = await supabase().from('stock_adjustments').insert({
      batch_id: batch.id, quantity: n, reason,
      unit_price: reason === 'sold' ? batch.result.price : null,
      discount: reason === 'sold' ? Number(batch.result.discount.toFixed(4)) : 0,
    });
    setBusy(false);
    if (error) setErr(error.message); else { setQty(1); onDone(); }
  }

  return (
    <Sheet open onClose={onClose} title={batch.product.name}>
      <div className="flex items-center gap-2 mb-4 text-sm">
        <StatusChip s={batch.status} /> <span>{daysLabel(batch.hoursLeft)}</span>
        <span className="ml-auto">{batch.quantity} in stock</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-sm mb-5">
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">MRP</div>{inr(batch.product.mrp)}</div>
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">Now</div><b>{inr(batch.result.price)}</b></div>
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">Expiry</div>{fmtDate(batch.expiry_date)}</div>
      </div>

      <label className="label">How many?</label>
      <div className="flex items-center gap-3 mb-5">
        <button className="btn-ghost w-12 h-12 !p-0 text-xl" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
        <input className="input text-center text-xl font-display" inputMode="numeric" value={qty} onChange={(e) => setQty(Math.max(1, Math.min(batch.quantity, +e.target.value.replace(/\D/g, '') || 1)))} />
        <button className="btn-ghost w-12 h-12 !p-0 text-xl" onClick={() => setQty(Math.min(batch.quantity, qty + 1))}>+</button>
        <button className="text-sm underline text-bark shrink-0" onClick={() => setQty(batch.quantity)}>All</button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {REASONS.map(({ r, label, tone }) => (
          <button key={r} className={`${tone} ${r === 'sold' ? 'col-span-2 py-3.5 text-base' : ''}`} disabled={busy || (r === 'sold' && expired)} onClick={() => adjust(r)}>
            {label}{r === 'sold' && !expired ? ` at ${inr(batch.result.price)}` : ''}
          </button>
        ))}
      </div>
      {expired && <p className="text-xs text-bark/70 mt-3">Expired. Discard it, or donate it only if food safety rules allow.</p>}
      {err && <p className="text-sm text-rust mt-3">{err}</p>}
    </Sheet>
  );
}

export default function StockPage() {
  return <Suspense><StockInner /></Suspense>;
}
