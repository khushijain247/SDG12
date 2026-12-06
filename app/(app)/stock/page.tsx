'use client';
// Dashboard (Stock) page. Put this file at: app/(app)/stock/page.tsx
// Goal: a first-time user always sees what to do next, in plain words.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useStore } from '@/components/StoreContext';
import { CATEGORIES, inr, pct, type PricedBatch, type Status } from '@/lib/pricing';
import { CategoryIcon, Basket, Leaf } from '@/components/Art';
import { Sheet, daysLabel } from '@/components/ui';
import { fmtDate, todayIST } from '@/lib/time';

type Filter = 'All' | 'Urgent' | Status;

// Plain-language names for the internal statuses
const PLAIN: Record<Status, { label: string; chip: string; hint: string; hintTone: string }> = {
  Fresh: { label: 'Fresh', chip: 'bg-sage/30 text-olive', hint: '', hintTone: '' },
  Watch: { label: 'Expiring soon', chip: 'bg-mustard/25 text-[#8a6417]', hint: 'Price will drop soon', hintTone: 'text-bark/80' },
  Markdown: { label: 'Discounted', chip: 'bg-clay/15 text-clay', hint: 'Price has dropped. Check the shelf label', hintTone: 'text-clay' },
  Critical: { label: 'Last day', chip: 'bg-rust text-cream', hint: 'Sell today or donate', hintTone: 'text-rust' },
  Expired: { label: 'Expired', chip: 'bg-bark/15 text-bark', hint: 'Take off the shelf', hintTone: 'text-rust' },
};

const FILTERS: { k: Filter; label: string }[] = [
  { k: 'All', label: 'Everything' },
  { k: 'Urgent', label: 'Needs action' },
  { k: 'Markdown', label: 'Discounted' },
  { k: 'Watch', label: 'Expiring soon' },
  { k: 'Fresh', label: 'Fresh' },
  { k: 'Expired', label: 'Expired' },
];

const OTHER_REASONS = [
  { r: 'donated', label: 'Donated', help: 'Gave it away', done: 'donated' },
  { r: 'damaged', label: 'Damaged', help: 'Broken or spoiled', done: 'marked damaged' },
  { r: 'discarded', label: 'Thrown away', help: 'Binned it', done: 'thrown away' },
] as const;

function Chip({ s }: { s: Status }) {
  return <span className={`chip ${PLAIN[s].chip}`}>{PLAIN[s].label}</span>;
}

function StockInner() {
  const { priced, batches, loading, reload, store, undoAdjustment } = useStore();
  const params = useSearchParams();
  const [filter, setFilter] = useState<Filter>(params.get('f') === 'urgent' ? 'Urgent' : 'All');
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; undoId: string | null } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // The message stays long enough to tap Undo after a mistake
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undoId ? 9000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function undo() {
    if (!toast?.undoId) return;
    setUndoBusy(true);
    try {
      await undoAdjustment(toast.undoId);
      setToast({ msg: 'Undone. The items are back on your shelf.', undoId: null });
      reload();
    } catch (e: any) {
      setToast({ msg: e?.message ?? 'Couldn’t undo. Please try again.', undoId: null });
    }
    setUndoBusy(false);
  }

  const live = useMemo(() => priced.filter((b) => b.quantity > 0), [priced]);
  // always the freshest copy; closes itself if the batch sells out on another device
  const sel = useMemo(() => (selId ? live.find((b) => b.id === selId) ?? null : null), [selId, live]);

  const count = (s: Status) => live.filter((b) => b.status === s).length;
  const expired = count('Expired');
  const lastDay = count('Critical');
  const urgent = expired + lastDay;
  const discounted = count('Markdown');
  const newlyCheaper = live.filter((b) => b.status === 'Markdown' && b.hoursLeft > 24 * (b.params.t_days - 1)).length;
  const units = live.reduce((s, b) => s + b.quantity, 0);

  const cats = CATEGORIES.filter((c) => live.some((b) => b.product.category === c));

  const list = useMemo(() => live
    .filter((b) => filter === 'All' || (filter === 'Urgent' ? b.status === 'Critical' || b.status === 'Expired' : b.status === filter))
    .filter((b) => cat === 'All' || b.product.category === cat)
    .filter((b) => !q || `${b.product.name} ${b.product.brand ?? ''} ${b.product.barcode ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.hoursLeft - b.hoursLeft), [live, filter, cat, q]);

  const showList = (f: Filter) => {
    setFilter(f); setCat('All'); setQ('');
    setTimeout(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  if (loading) return <div className="grid place-items-center py-20"><Leaf className="w-10 h-10 animate-pulse" /></div>;

  const today = fmtDate(todayIST(), { weekday: 'long', day: 'numeric', month: 'long' });
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  // ───────── First visit: nothing added yet ─────────
  if (!batches.length) {
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div>
          <h1 className="text-2xl md:text-3xl">Welcome{store?.name ? `, ${store.name}` : ''}</h1>
          <p className="text-sm text-bark/80">Let’s get your first product in. It takes about a minute.</p>
        </div>
        <section className="card space-y-4">
          <ol className="space-y-4">
            {[
              { t: 'Scan the barcode', d: 'Use your phone camera. No barcode? You can type the product in.' },
              { t: 'Check the expiry date', d: 'The app reads it for you. Just confirm it matches the pack.' },
              { t: 'Save', d: 'Prices drop automatically as the date gets close. You don’t have to do anything.' },
            ].map((s, i) => (
              <li key={s.t} className="flex gap-3">
                <span className="w-8 h-8 shrink-0 rounded-full bg-olive text-cream grid place-items-center font-medium">{i + 1}</span>
                <div><div className="font-medium">{s.t}</div><div className="text-sm text-bark/80">{s.d}</div></div>
              </li>
            ))}
          </ol>
          <Link href="/scan" className="btn-primary w-full py-3.5 text-base">Add my first product</Link>
        </section>
        <Basket className="w-40 mx-auto opacity-80" />
      </div>
    );
  }

  // ───────── What needs doing now ─────────
  const tasks: { key: string; tone: string; big: string; title: string; body: string; cta: string; onClick?: () => void; href?: string }[] = [];
  if (expired > 0) tasks.push({
    key: 'expired', tone: 'bg-rust/10 border-rust/30 text-rust', big: String(expired),
    title: `${plural(expired, 'item has', 'items have')} expired`,
    body: 'Take them off the shelf now, then tap each one and record it as thrown away or donated.',
    cta: 'Show me', onClick: () => showList('Expired'),
  });
  if (lastDay > 0) tasks.push({
    key: 'last', tone: 'bg-clay/10 border-clay/30 text-clay', big: String(lastDay),
    title: `${plural(lastDay, 'item expires', 'items expire')} today`,
    body: 'Sell them today at the lower price, or donate them.',
    cta: 'Show me', onClick: () => showList('Critical'),
  });
  if (newlyCheaper > 0) tasks.push({
    key: 'labels', tone: 'bg-mustard/15 border-mustard/40 text-[#8a6417]', big: String(newlyCheaper),
    title: `${plural(newlyCheaper, 'item just got', 'items just got')} cheaper`,
    body: 'Update the price labels on the shelf so customers see the new price.',
    cta: 'Print price list', href: '/prices',
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-end gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl">Today</h1>
          <p className="text-sm text-bark/80">{today}{store?.name ? ` · ${store.name}` : ''}</p>
        </div>
        <Link href="/scan" className="btn-primary ml-auto">+ Add new stock</Link>
      </div>

      {/* To-do */}
      {tasks.length > 0 ? (
        <section aria-label="What to do now" className="space-y-2">
          <h2 className="text-base font-medium text-bark">What to do now</h2>
          {tasks.map((t) => (
            <div key={t.key} className={`card !p-4 flex items-center gap-4 border ${t.tone.split(' ').slice(0, 2).join(' ')}`}>
              <div className={`font-display text-3xl w-12 text-center ${t.tone.split(' ')[2]}`}>{t.big}</div>
              <div className="flex-1 min-w-0">
                <div className="font-medium">{t.title}</div>
                <div className="text-sm text-bark/80">{t.body}</div>
              </div>
              {t.href
                ? <Link href={t.href} className="btn-ghost shrink-0">{t.cta}</Link>
                : <button className="btn-ghost shrink-0" onClick={t.onClick}>{t.cta}</button>}
            </div>
          ))}
        </section>
      ) : live.length > 0 ? (
        <section className="card !p-4 flex items-center gap-4 bg-sage/20 border-sage/50">
          <Leaf className="w-10 h-10 shrink-0" />
          <div>
            <div className="font-medium">You’re all caught up</div>
            <div className="text-sm text-bark/80">Nothing needs attention right now. Got a delivery? Tap “Add new stock”.</div>
          </div>
        </section>
      ) : null}

      {/* Quick numbers */}
      {live.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="card !p-3 text-center"><div className="font-display text-2xl">{units}</div><div className="text-xs text-bark/75">items on the shelf</div></div>
          <button onClick={() => showList('Urgent')} className="card !p-3 text-center hover:border-moss">
            <div className={`font-display text-2xl ${urgent ? 'text-rust' : ''}`}>{urgent}</div><div className="text-xs text-bark/75">need action</div>
          </button>
          <button onClick={() => showList('Markdown')} className="card !p-3 text-center hover:border-moss">
            <div className="font-display text-2xl text-clay">{discounted}</div><div className="text-xs text-bark/75">discounted now</div>
          </button>
        </div>
      )}

      {/* Stock list */}
      <section ref={listRef} className="scroll-mt-20 space-y-3">
        <div>
          <h2 className="text-lg">Your stock</h2>
          <p className="text-sm text-bark/80">Closest to expiry first. Tap an item to record a sale, donation or discard.</p>
        </div>

        {live.length > 0 && (
          <div className="space-y-2 no-print">
            <input className="input" placeholder="Search by name, brand or barcode" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search stock" />
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
              {FILTERS.map(({ k, label }) => {
                const n = k === 'All' ? live.length : k === 'Urgent' ? urgent : count(k);
                return (
                  <button key={k} onClick={() => setFilter(k)} className={`tab ${filter === k ? 'tab-on' : ''}`}>
                    {label}<span className="opacity-60 ml-1">{n}</span>
                  </button>
                );
              })}
            </div>
            {cats.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
                {['All', ...cats].map((c) => (
                  <button key={c} onClick={() => setCat(c)} className={`tab text-xs ${cat === c ? 'tab-on' : ''}`}>{c === 'All' ? 'All types' : c}</button>
                ))}
              </div>
            )}
          </div>
        )}

        {!live.length ? (
          <div className="card text-center py-10">
            <Basket className="w-24 mx-auto mb-3" />
            <h3 className="text-lg mb-1">Your shelf is empty</h3>
            <p className="text-sm text-bark/80 mb-4">Add the items you have in stock and the app will track their expiry for you.</p>
            <Link href="/scan" className="btn-primary">Add new stock</Link>
          </div>
        ) : !list.length ? (
          <div className="card text-center py-8">
            <h3 className="text-lg mb-1">Nothing matches</h3>
            <p className="text-sm text-bark/80 mb-3">Try a different filter or search.</p>
            <button className="btn-ghost" onClick={() => { setFilter('All'); setCat('All'); setQ(''); }}>Show everything</button>
          </div>
        ) : (
          <ul className="space-y-2">
            {list.map((b) => {
              const p = PLAIN[b.status];
              return (
                <li key={b.id}>
                  <button onClick={() => setSelId(b.id)} className="w-full card !p-3 flex items-center gap-3 text-left hover:border-moss transition">
                    {b.product.photo_url
                      ? <img src={b.product.photo_url} alt="" className="w-12 h-12 rounded-xl object-cover" />
                      : <div className="w-12 h-12 rounded-xl bg-cream grid place-items-center"><CategoryIcon category={b.product.category} /></div>}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{b.product.name}</div>
                      <div className="text-xs text-bark/75 truncate">{b.quantity} left · {b.product.pack_size ?? b.product.category}</div>
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <Chip s={b.status} />
                        <span className="text-xs text-bark/80">{daysLabel(b.hoursLeft)}</span>
                      </div>
                      {p.hint && <div className={`text-xs mt-1 font-medium ${p.hintTone}`}>{p.hint}</div>}
                    </div>
                    <div className="text-right shrink-0">
                      {b.result.price == null ? <span className="text-xs text-bark/70">Not for sale</span> : (
                        <>
                          <div className="font-display text-lg">{inr(b.result.price)}</div>
                          {b.result.discount > 0 && <div className="text-xs"><s className="text-bark/60">{inr(b.product.mrp)}</s> <span className="text-clay font-medium">{pct(b.result.discount)} off</span></div>}
                        </>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AdjustSheet
        key={sel?.id ?? 'none'}
        batch={sel}
        onClose={() => setSelId(null)}
        onDone={(msg, undoId) => { setSelId(null); setToast({ msg, undoId }); reload(); }}
      />

      {toast && (
        <div role="status" className="fixed bottom-24 md:bottom-6 inset-x-0 mx-auto w-fit max-w-[92%] bg-soil text-cream text-sm pl-4 pr-2 py-2 rounded-full shadow-lg z-50 flex items-center gap-3">
          <span>{toast.msg}</span>
          {toast.undoId && (
            <button onClick={undo} disabled={undoBusy} className="shrink-0 rounded-full bg-cream text-soil font-medium px-3 py-1.5 disabled:opacity-60">
              {undoBusy ? 'Undoing…' : 'Undo'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function AdjustSheet({ batch, onClose, onDone }: { batch: PricedBatch | null; onClose: () => void; onDone: (msg: string, undoId: string | null) => void }) {
  const { recordAdjustment } = useStore();
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!batch) return null;
  const expired = batch.status === 'Expired';
  const hint = PLAIN[batch.status].hint;

  async function record(reason: 'sold' | 'donated' | 'damaged' | 'discarded', done: string) {
    if (!batch) return;
    if (reason === 'sold' && expired) { setErr('Expired items can’t be sold.'); return; }
    setBusy(true); setErr(null);
    const n = Math.min(qty, batch.quantity);
    try {
      const out = await recordAdjustment({
        batch_id: batch.id, quantity: n, reason,
        unit_price: reason === 'sold' ? batch.result.price : null,
        discount: reason === 'sold' ? Number(batch.result.discount.toFixed(4)) : 0,
        label: `${n} × ${batch.product.name}`,
      });
      const text = `${n} × ${batch.product.name} ${done}`;
      onDone(out.queued ? `${text}. Saved on this phone, will upload when online` : text, out.id);
    } catch (e: any) {
      setBusy(false);
      setErr(e?.message ?? 'Couldn’t save. Please try again.');
    }
  }

  return (
    <Sheet open onClose={onClose} title={batch.product.name}>
      <div className="flex items-center gap-2 mb-1 text-sm">
        <Chip s={batch.status} /> <span>{daysLabel(batch.hoursLeft)}</span>
        <span className="ml-auto">{batch.quantity} left</span>
      </div>
      {hint && <p className={`text-sm font-medium mb-3 ${PLAIN[batch.status].hintTone}`}>{hint}</p>}

      <div className="grid grid-cols-3 gap-2 text-center text-sm mb-5">
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">Original price</div>{inr(batch.product.mrp)}</div>
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">Price today</div><b>{inr(batch.result.price)}</b></div>
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">Expires</div>{fmtDate(batch.expiry_date)}</div>
      </div>

      <h3 className="text-base mb-1">What happened to these items?</h3>
      <label className="label" htmlFor="qty">How many?</label>
      <div className="flex items-center gap-3 mb-4">
        <button className="btn-ghost w-12 h-12 !p-0 text-xl" aria-label="One less" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
        <input id="qty" className="input text-center text-xl font-display" inputMode="numeric" value={qty}
          onChange={(e) => setQty(Math.max(1, Math.min(batch.quantity, +e.target.value.replace(/\D/g, '') || 1)))} />
        <button className="btn-ghost w-12 h-12 !p-0 text-xl" aria-label="One more" onClick={() => setQty(Math.min(batch.quantity, qty + 1))}>+</button>
        <button className="text-sm underline text-bark shrink-0" onClick={() => setQty(batch.quantity)}>All {batch.quantity}</button>
      </div>

      <div className="space-y-2">
        <button className="btn-primary w-full py-3.5 text-base" disabled={busy || expired} onClick={() => record('sold', 'sold')}>
          {expired ? 'Can’t sell expired items' : `Sold${qty > 1 ? ` ${qty}` : ''} at ${inr(batch.result.price)} each${qty > 1 && batch.result.price != null ? ` (${inr(batch.result.price * qty)})` : ''}`}
        </button>
        <div className="grid grid-cols-3 gap-2">
          {OTHER_REASONS.map(({ r, label, help, done }) => (
            <button key={r} className="btn-ghost !flex-col !gap-0 !py-2.5" disabled={busy} onClick={() => record(r, done)}>
              <span>{label}</span><span className="text-[11px] font-normal text-bark/70">{help}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-bark/70 mt-3">
        {expired
          ? 'Expired food should be thrown away. Donate only if food safety rules allow it.'
          : 'This updates your stock and your impact numbers. Tapped the wrong one? You can undo it right after.'}
      </p>
      {err && <p className="text-sm text-rust mt-3" role="alert">{err}</p>}
    </Sheet>
  );
}

export default function StockPage() {
  return <Suspense><StockInner /></Suspense>;
}
