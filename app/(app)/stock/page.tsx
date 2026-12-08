'use client';
// Dashboard (Stock) page. Goal: a first-time user always sees what to do next, in plain words and in their language.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useStore } from '@/components/StoreContext';
import { useT } from '@/components/LangProvider';
import { CATEGORIES, inr, pct, type PricedBatch, type Status } from '@/lib/pricing';
import { CategoryIcon, Basket, Leaf } from '@/components/Art';
import { Sheet, daysLabel } from '@/components/ui';
import { fmtDate, todayIST } from '@/lib/time';

type Filter = 'All' | 'Urgent' | Status;

const CHIP: Record<Status, string> = {
  Fresh: 'bg-sage/30 text-olive', Watch: 'bg-mustard/25 text-[#8a6417]', Markdown: 'bg-clay/15 text-clay',
  Critical: 'bg-rust text-cream', Expired: 'bg-bark/15 text-bark',
};
const HINT_TONE: Record<Status, string> = { Fresh: '', Watch: 'text-bark/80', Markdown: 'text-clay', Critical: 'text-rust', Expired: 'text-rust' };
const FILTERS: Filter[] = ['All', 'Urgent', 'Markdown', 'Watch', 'Fresh', 'Expired'];
const REASONS = ['donated', 'damaged', 'discarded'] as const;

function Chip({ s }: { s: Status }) {
  const t = useT();
  return <span className={`chip ${CHIP[s]}`}>{t(`st.${s}`)}</span>;
}

function StockInner() {
  const t = useT();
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
    const timer = setTimeout(() => setToast(null), toast.undoId ? 9000 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function undo() {
    if (!toast?.undoId) return;
    setUndoBusy(true);
    try {
      await undoAdjustment(toast.undoId);
      setToast({ msg: t('toast.undone'), undoId: null });
      reload();
    } catch (e: any) {
      setToast({ msg: e?.message ?? t('toast.undoFail'), undoId: null });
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
  // close to expiry but still at full price: the lowest allowed price blocks the discount
  const stuck = live.filter((b) => b.hoursLeft > 0 && b.hoursLeft < 48 && b.result.source === 'rule' && b.result.price != null && b.result.discount === 0);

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
  const one = (n: number, k: string) => (n === 1 ? t(`${k}.one`) : t(`${k}.many`, { n }));

  // ───────── First visit: nothing added yet ─────────
  if (!batches.length) {
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div>
          <h1 className="text-2xl md:text-3xl">{t('d.welcome')}{store?.name ? `, ${store.name}` : ''}</h1>
          <p className="text-sm text-bark/80">{t('d.welcomeSub')}</p>
        </div>
        <section className="card space-y-4">
          <ol className="space-y-4">
            {[1, 2, 3].map((i) => (
              <li key={i} className="flex gap-3">
                <span className="w-8 h-8 shrink-0 rounded-full bg-olive text-cream grid place-items-center font-medium">{i}</span>
                <div><div className="font-medium">{t(`d.step${i}t`)}</div><div className="text-sm text-bark/80">{t(`d.step${i}d`)}</div></div>
              </li>
            ))}
          </ol>
          <Link href="/scan" className="btn-primary w-full py-3.5 text-base">{t('d.addFirst')}</Link>
        </section>
        <Basket className="w-40 mx-auto opacity-80" />
      </div>
    );
  }

  // ───────── What needs doing now ─────────
  type Task = { key: string; tone: string; big: string; title: string; body: string; cta: string; onClick?: () => void; href?: string; extra?: boolean };
  const tasks: Task[] = [];
  if (expired > 0) tasks.push({
    key: 'expired', tone: 'bg-rust/10 border-rust/30 text-rust', big: String(expired),
    title: one(expired, 'd.expiredTitle'), body: t('d.expiredBody'), cta: t('d.show'), onClick: () => showList('Expired'), extra: true,
  });
  if (lastDay > 0) tasks.push({
    key: 'last', tone: 'bg-clay/10 border-clay/30 text-clay', big: String(lastDay),
    title: one(lastDay, 'd.lastTitle'), body: t('d.lastBody'), cta: t('d.show'), onClick: () => showList('Critical'), extra: true,
  });
  if (newlyCheaper > 0) tasks.push({
    key: 'labels', tone: 'bg-mustard/15 border-mustard/40 text-[#8a6417]', big: String(newlyCheaper),
    title: one(newlyCheaper, 'd.cheaperTitle'), body: t('d.cheaperBody'), cta: t('d.printList'), href: '/prices',
  });

  return (
    <div className="space-y-5">
      <div className="flex items-end gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl">{t('d.today')}</h1>
          <p className="text-sm text-bark/80">{today}{store?.name ? ` · ${store.name}` : ''}</p>
        </div>
        <Link href="/scan" className="btn-primary ml-auto">{t('d.addNew')}</Link>
      </div>

      {stuck.length > 0 && (
        <section role="alert" className="card !p-4 border border-mustard/60 bg-mustard/15 flex items-center gap-4">
          <div className="font-display text-3xl w-12 text-center text-[#8a6417]">{stuck.length}</div>
          <div className="flex-1 min-w-0">
            <div className="font-medium">{t('d.stuck.title')}</div>
            <div className="text-sm text-bark/80">{t('d.stuck.body', { names: stuck.slice(0, 3).map((b) => b.product.name).join(', ') })}</div>
          </div>
          <Link href="/prices" className="btn-ghost shrink-0">{t('d.stuck.cta')}</Link>
        </section>
      )}

      {tasks.length > 0 ? (
        <section aria-label={t('d.todo')} className="space-y-2">
          <h2 className="text-base font-medium text-bark">{t('d.todo')}</h2>
          {tasks.map((k) => (
            <div key={k.key} className={`card !p-4 flex items-center gap-4 border ${k.tone.split(' ').slice(0, 2).join(' ')}`}>
              <div className={`font-display text-3xl w-12 text-center ${k.tone.split(' ')[2]}`}>{k.big}</div>
              <div className="flex-1 min-w-0">
                <div className="font-medium">{k.title}</div>
                <div className="text-sm text-bark/80">{k.body}</div>
                {k.extra && <Link href="/donate" className="text-sm underline text-bark inline-block mt-1">{t('d.donateCta')}</Link>}
              </div>
              {k.href
                ? <Link href={k.href} className="btn-ghost shrink-0">{k.cta}</Link>
                : <button className="btn-ghost shrink-0" onClick={k.onClick}>{k.cta}</button>}
            </div>
          ))}
        </section>
      ) : live.length > 0 ? (
        <section className="card !p-4 flex items-center gap-4 bg-sage/20 border-sage/50">
          <Leaf className="w-10 h-10 shrink-0" />
          <div>
            <div className="font-medium">{t('d.caught')}</div>
            <div className="text-sm text-bark/80">{t('d.caughtSub')}</div>
          </div>
        </section>
      ) : null}

      {live.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div className="card !p-3 text-center"><div className="font-display text-2xl">{units}</div><div className="text-xs text-bark/75">{t('d.onShelf')}</div></div>
          <button onClick={() => showList('Urgent')} className="card !p-3 text-center hover:border-moss">
            <div className={`font-display text-2xl ${urgent ? 'text-rust' : ''}`}>{urgent}</div><div className="text-xs text-bark/75">{t('d.needAction')}</div>
          </button>
          <button onClick={() => showList('Markdown')} className="card !p-3 text-center hover:border-moss">
            <div className="font-display text-2xl text-clay">{discounted}</div><div className="text-xs text-bark/75">{t('d.discountedNow')}</div>
          </button>
        </div>
      )}

      <section ref={listRef} className="scroll-mt-20 space-y-3">
        <div>
          <h2 className="text-lg">{t('d.yourStock')}</h2>
          <p className="text-sm text-bark/80">{t('d.stockSub')}</p>
        </div>

        {live.length > 0 && (
          <div className="space-y-2 no-print">
            <input className="input" placeholder={t('d.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('d.search')} />
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
              {FILTERS.map((k) => {
                const n = k === 'All' ? live.length : k === 'Urgent' ? urgent : count(k);
                return (
                  <button key={k} onClick={() => setFilter(k)} className={`tab ${filter === k ? 'tab-on' : ''}`}>
                    {k === 'All' || k === 'Urgent' ? t(`f.${k}`) : t(`st.${k}`)}<span className="opacity-60 ml-1">{n}</span>
                  </button>
                );
              })}
            </div>
            {cats.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
                {['All', ...cats].map((c) => (
                  <button key={c} onClick={() => setCat(c)} className={`tab text-xs ${cat === c ? 'tab-on' : ''}`}>{c === 'All' ? t('d.allTypes') : t(`cat.${c}`)}</button>
                ))}
              </div>
            )}
          </div>
        )}

        {!live.length ? (
          <div className="card text-center py-10">
            <Basket className="w-24 mx-auto mb-3" />
            <h3 className="text-lg mb-1">{t('d.emptyShelf')}</h3>
            <p className="text-sm text-bark/80 mb-4">{t('d.emptyShelfSub')}</p>
            <Link href="/scan" className="btn-primary">{t('d.addNewPlain')}</Link>
          </div>
        ) : !list.length ? (
          <div className="card text-center py-8">
            <h3 className="text-lg mb-1">{t('d.noMatch')}</h3>
            <p className="text-sm text-bark/80 mb-3">{t('d.noMatchSub')}</p>
            <button className="btn-ghost" onClick={() => { setFilter('All'); setCat('All'); setQ(''); }}>{t('d.showAll')}</button>
          </div>
        ) : (
          <ul className="space-y-2">
            {list.map((b) => {
              const hint = b.status === 'Fresh' ? '' : t(`hint.${b.status}`);
              return (
                <li key={b.id}>
                  <button onClick={() => setSelId(b.id)} className="w-full card !p-3 flex items-center gap-3 text-left hover:border-moss transition">
                    {b.product.photo_url
                      ? <img src={b.product.photo_url} alt="" className="w-12 h-12 rounded-xl object-cover" />
                      : <div className="w-12 h-12 rounded-xl bg-cream grid place-items-center"><CategoryIcon category={b.product.category} /></div>}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{b.product.name}</div>
                      <div className="text-xs text-bark/75 truncate">{t('d.left', { n: b.quantity })} · {b.product.pack_size ?? t(`cat.${b.product.category}`)}</div>
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <Chip s={b.status} />
                        <span className="text-xs text-bark/80">{daysLabel(b.hoursLeft, t)}</span>
                      </div>
                      {hint && <div className={`text-xs mt-1 font-medium ${HINT_TONE[b.status]}`}>{hint}</div>}
                    </div>
                    <div className="text-right shrink-0">
                      {b.result.price == null ? <span className="text-xs text-bark/70">{t('d.notForSale')}</span> : (
                        <>
                          <div className="font-display text-lg">{inr(b.result.price)}</div>
                          {b.result.discount > 0 && <div className="text-xs"><s className="text-bark/60">{inr(b.product.mrp)}</s> <span className="text-clay font-medium">{t('d.off', { p: pct(b.result.discount) })}</span></div>}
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
              {undoBusy ? t('toast.undoing') : t('toast.undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function AdjustSheet({ batch, onClose, onDone }: { batch: PricedBatch | null; onClose: () => void; onDone: (msg: string, undoId: string | null) => void }) {
  const t = useT();
  const { recordAdjustment, partners } = useStore();
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [recipient, setRecipient] = useState('');
  if (!batch) return null;
  const expired = batch.status === 'Expired';
  const hint = batch.status === 'Fresh' ? '' : t(`hint.${batch.status}`);

  async function record(reason: 'sold' | 'donated' | 'damaged' | 'discarded') {
    if (!batch) return;
    if (reason === 'sold' && expired) { setErr(t('sale.expiredCant')); return; }
    setBusy(true); setErr(null);
    const n = Math.min(qty, batch.quantity);
    try {
      const out = await recordAdjustment({
        batch_id: batch.id, quantity: n, reason,
        unit_price: reason === 'sold' ? batch.result.price : null,
        discount: reason === 'sold' ? Number(batch.result.discount.toFixed(4)) : 0,
        label: `${n} × ${batch.product.name}`,
        recipient: reason === 'donated' ? recipient.trim() || null : null,
      });
      const text = `${n} × ${batch.product.name} ${t(`done.${reason}`)}`;
      onDone(out.queued ? `${text}. ${t('toast.queued')}` : text, out.id);
    } catch (e: any) {
      setBusy(false);
      setErr(e?.message ?? t('toast.saveFail'));
    }
  }

  const price = batch.result.price;
  const soldLabel = expired ? t('sale.cantSell')
    : qty > 1 && price != null ? t('sale.soldMany', { q: qty, p: inr(price), total: inr(price * qty) })
    : t('sale.soldOne', { p: inr(price) });

  return (
    <Sheet open onClose={onClose} title={batch.product.name}>
      <div className="flex items-center gap-2 mb-1 text-sm">
        <Chip s={batch.status} /> <span>{daysLabel(batch.hoursLeft, t)}</span>
        <span className="ml-auto">{t('d.left', { n: batch.quantity })}</span>
      </div>
      {hint && <p className={`text-sm font-medium mb-3 ${HINT_TONE[batch.status]}`}>{hint}</p>}

      <div className="grid grid-cols-3 gap-2 text-center text-sm mb-5">
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">{t('sale.original')}</div>{inr(batch.product.mrp)}</div>
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">{t('sale.today')}</div><b>{inr(price)}</b></div>
        <div className="bg-cream rounded-xl p-2"><div className="text-xs text-bark/70">{t('sale.expires')}</div>{fmtDate(batch.expiry_date)}</div>
      </div>

      <h3 className="text-base mb-1">{t('sale.what')}</h3>
      <label className="label" htmlFor="qty">{t('sale.howMany')}</label>
      <div className="flex items-center gap-3 mb-4">
        <button className="btn-ghost w-12 h-12 !p-0 text-xl" aria-label={t('sale.less')} onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
        <input id="qty" className="input text-center text-xl font-display" inputMode="numeric" value={qty}
          onChange={(e) => setQty(Math.max(1, Math.min(batch.quantity, +e.target.value.replace(/\D/g, '') || 1)))} />
        <button className="btn-ghost w-12 h-12 !p-0 text-xl" aria-label={t('sale.more')} onClick={() => setQty(Math.min(batch.quantity, qty + 1))}>+</button>
        <button className="text-sm underline text-bark shrink-0" onClick={() => setQty(batch.quantity)}>{t('sale.allN', { n: batch.quantity })}</button>
      </div>

      <div className="space-y-2">
        <button className="btn-primary w-full py-3.5 text-base" disabled={busy || expired} onClick={() => record('sold')}>{soldLabel}</button>
        <div className="grid grid-cols-3 gap-2">
          {REASONS.map((r) => (
            <button key={r} className="btn-ghost !flex-col !gap-0 !py-2.5" disabled={busy} onClick={() => record(r)}>
              <span>{t(`reason.${r}`)}</span><span className="text-[11px] font-normal text-bark/70">{t(`reason.${r}Help`)}</span>
            </button>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="recip">{t('sale.recipient')}</label>
          <input id="recip" className="input" list="partner-names" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder={t('sale.recipientPh')} />
          <datalist id="partner-names">{partners.map((p) => <option key={p.id} value={p.name} />)}</datalist>
        </div>
      </div>

      <p className="text-xs text-bark/70 mt-3">{expired ? t('sale.expiredNote') : t('sale.note')}</p>
      {err && <p className="text-sm text-rust mt-3" role="alert">{err}</p>}
    </Sheet>
  );
}

export default function StockPage() {
  return <Suspense><StockInner /></Suspense>;
}
