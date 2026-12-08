'use client';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { useT } from '@/components/LangProvider';
import { CATEGORIES, inr, pct, type PricedBatch } from '@/lib/pricing';
import { whyPrice } from '@/lib/explain';
import { friendlyError } from '@/lib/messages';
import { CategoryIcon, Tomato } from '@/components/Art';
import { Empty, PageTitle, Sheet, StatusChip, daysLabel } from '@/components/ui';

type Ev = { at: string; price: number; discount: number; source: string; reason: string | null };
type StatusFilter = 'all' | 'discounted' | 'Watch' | 'Critical';
type Sort = 'expiry' | 'discount' | 'low' | 'high' | 'name';
const PAGE = 25;
const STATUS_FILTERS: StatusFilter[] = ['discounted', 'Critical', 'Watch', 'all'];
const SORTS: Sort[] = ['expiry', 'discount', 'low', 'high', 'name'];

export default function PricesPage() {
  const t = useT();
  const { priced, store, member, reload } = useStore();
  const [status, setStatus] = useState<StatusFilter>('discounted');
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('expiry');
  const [shown, setShown] = useState(PAGE);
  const [selId, setSelId] = useState<string | null>(null);
  const sel = useMemo(() => (selId ? priced.find((b) => b.id === selId && b.quantity > 0) ?? null : null), [selId, priced]);

  // Reset the "show more" window whenever the filters change
  useEffect(() => { setShown(PAGE); }, [status, cat, q, sort]);

  const base = useMemo(() => priced.filter((b) => b.quantity > 0 && b.result.price != null), [priced]);
  const cats = CATEGORIES.filter((c) => base.some((b) => b.product.category === c));

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = base
      .filter((b) => status === 'all' || (status === 'discounted' ? b.result.discount > 0 : b.status === status))
      .filter((b) => cat === 'All' || b.product.category === cat)
      .filter((b) => !needle || `${b.product.name} ${b.product.brand ?? ''}`.toLowerCase().includes(needle));
    const price = (b: PricedBatch) => b.result.price ?? 0;
    out.sort((a, b) =>
      sort === 'discount' ? b.result.discount - a.result.discount
      : sort === 'low' ? price(a) - price(b)
      : sort === 'high' ? price(b) - price(a)
      : sort === 'name' ? a.product.name.localeCompare(b.product.name)
      : a.hoursLeft - b.hoursLeft);
    return out;
  }, [base, status, cat, q, sort]);

  const filtered = status !== 'discounted' || cat !== 'All' || q !== '' || sort !== 'expiry';
  const clear = () => { setStatus('discounted'); setCat('All'); setQ(''); setSort('expiry'); };
  const visible = rows.slice(0, shown);
  const today = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const count = (f: StatusFilter) => base.filter((b) => f === 'all' || (f === 'discounted' ? b.result.discount > 0 : b.status === f)).length;

  return (
    <div>
      <div className="no-print">
        <PageTitle title={t('p.title')} sub={t('p.sub')} right={<button className="btn-ghost" onClick={() => window.print()}>{t('p.print')}</button>} />

        {/* Filters stay in view while scrolling a long list */}
        <div className="sticky top-14 z-10 -mx-4 px-4 py-2 mb-3 bg-paper/95 backdrop-blur border-b border-sand space-y-2">
          <div className="flex gap-2">
            <input className="input" type="search" placeholder={t('p.search')} aria-label={t('p.search')} value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="input !w-auto shrink-0" aria-label={t('p.sort')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {SORTS.map((s) => <option key={s} value={s}>{t(`p.sort.${s}`)}</option>)}
            </select>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-4 px-4">
            {STATUS_FILTERS.map((f) => (
              <button key={f} className={`tab ${status === f ? 'tab-on' : ''}`} onClick={() => setStatus(f)}>
                {f === 'all' ? t('p.f.all') : t(`p.f.${f}`)}<span className="opacity-60 ml-1">{count(f)}</span>
              </button>
            ))}
          </div>
          {cats.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-4 px-4">
              {['All', ...cats].map((c) => (
                <button key={c} className={`tab text-xs ${cat === c ? 'tab-on' : ''}`} onClick={() => setCat(c)}>{c === 'All' ? t('d.allTypes') : t(`cat.${c}`)}</button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-bark/75">
            <span>{t('p.showing', { n: visible.length, m: rows.length })}</span>
            {filtered && <button className="underline" onClick={clear}>{t('p.clear')}</button>}
          </div>
        </div>
      </div>

      <div className="hidden print:block mb-4">
        <h1 className="text-2xl">{t('p.printTitle', { name: store?.name ?? '' })}</h1>
        <p className="text-sm">{t('p.printSub', { when: today })}</p>
      </div>

      {!rows.length ? (
        base.length === 0
          ? <Empty art={<Tomato />} title={t('p.noneAllTitle')}>{t('p.noneAllBody')}</Empty>
          : filtered
            ? <Empty art={<Tomato />} title={t('p.noneFiltered')}><button className="btn-ghost mt-2" onClick={clear}>{t('p.clear')}</button></Empty>
            : <Empty art={<Tomato />} title={t('p.noneDiscTitle')}>{t('p.noneDiscBody')}</Empty>
      ) : (
        <>
          <div className="card !p-0 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-cream text-left text-xs uppercase tracking-wide text-bark/80">
                <tr><th className="p-3">{t('p.th.item')}</th><th className="p-3 hidden sm:table-cell">{t('p.th.expires')}</th><th className="p-3 text-right">{t('p.th.original')}</th><th className="p-3 text-right">{t('p.th.today')}</th></tr>
              </thead>
              <tbody>
                {visible.map((b) => (
                  <tr key={b.id} className="border-t border-sand hover:bg-cream/60 cursor-pointer" onClick={() => setSelId(b.id)}>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <CategoryIcon category={b.product.category} className="w-7 h-7 shrink-0 no-print" />
                        <div className="min-w-0">
                          <div className="font-medium truncate">{b.product.name}</div>
                          <div className="text-xs text-bark/70 no-print">
                            {b.result.source === 'override' && <span className="chip bg-mustard/30 mr-1">{t('p.chip.set')}</span>}
                            {b.result.floorApplied && <span className="chip bg-sand mr-1">{t('p.chip.floor')}</span>}
                            {b.result.freshCapApplied && <span className="chip bg-sage/30 mr-1">{t('p.chip.fresh')}</span>}
                            <span className="sm:hidden">{daysLabel(b.hoursLeft, t)}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 hidden sm:table-cell"><StatusChip s={b.status} /> <span className="text-xs ml-1">{daysLabel(b.hoursLeft, t)}</span></td>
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
          {rows.length > shown && (
            <div className="text-center mt-3 no-print">
              <button className="btn-ghost" onClick={() => setShown((n) => n + PAGE)}>{t('p.more', { n: Math.min(PAGE, rows.length - shown) })}</button>
            </div>
          )}
        </>
      )}

      {sel && <PriceSheet key={sel.id} b={sel} canOverride={member.role === 'owner'} onClose={() => setSelId(null)} onDone={() => { setSelId(null); reload(); }} />}
    </div>
  );
}

function PriceSheet({ b, canOverride, onClose, onDone }: { b: PricedBatch; canOverride: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT();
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
    if (!clear && (!(p > 0) || p > b.product.mrp)) { setErr(t('p.errRange', { mrp: inr(b.product.mrp) })); return; }
    if (!clear && !reason.trim()) { setErr(t('p.errReason')); return; }
    setBusy(true);
    const { error } = await supabase().from('batches').update(clear
      ? { override_price: null, override_reason: null }
      : { override_price: Math.round(p * 2) / 2, override_reason: reason.trim() }).eq('id', b.id);
    setBusy(false);
    if (error) setErr(friendlyError(error)); else onDone();
  }

  async function saveFloor() {
    setBusy(true);
    const { error } = await supabase().from('batches').update({ floor_price: floor === '' ? null : +floor }).eq('id', b.id);
    setBusy(false);
    if (error) setErr(friendlyError(error)); else onDone();
  }

  const r = b.result;
  return (
    <Sheet open onClose={onClose} title={b.product.name}>
      <div className="rounded-2xl bg-cream p-4 mb-4 text-sm space-y-1">
        <div className="flex justify-between font-medium text-base"><span>{t('p.sh.today')}</span><span>{inr(r.price)}</span></div>
        <p className="text-sm text-bark/90 pb-1">{whyPrice(b, t)}</p>
        <div className="flex justify-between border-t border-sand pt-1"><span>{t('p.sh.mrp')}</span><span>{inr(b.product.mrp)}</span></div>
        <div className="flex justify-between"><span>{t('p.sh.rule')}</span><span>{pct(r.ruleDiscount)} <span className="text-bark/70">({t('p.sh.upTo', { p: pct(b.params.d_max) })})</span></span></div>
        <div className="flex justify-between"><span>{t('p.sh.lowest')}</span><span>{inr(b.floor_price ?? b.cost_price)}<span className="text-bark/70"> ({b.floor_price == null ? t('p.sh.paid') : t('p.sh.bySet')})</span></span></div>
        <p className="text-xs text-bark/70 pt-1">{daysLabel(b.hoursLeft, t)} · {t('p.sh.starts', { n: b.params.t_days })}</p>
      </div>

      {canOverride ? (
        <div className="space-y-3 mb-5">
          <div>
            <h3 className="text-base">{t('p.hand.title')}</h3>
            <p className="text-xs text-bark/70">{t('p.hand.sub')}</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={t('p.hand.price')} aria-label={t('p.hand.price')} />
            <input className="input col-span-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('p.hand.why')} aria-label={t('p.hand.why')} />
          </div>
          <div className="flex gap-2">
            <button className="btn-clay flex-1" disabled={busy} onClick={() => saveOverride()}>{t('p.hand.use')}</button>
            {b.override_price != null && <button className="btn-ghost" disabled={busy} onClick={() => saveOverride(true)}>{t('p.hand.auto')}</button>}
          </div>
          <div className="pt-2">
            <h3 className="text-base">{t('p.floor.title')}</h3>
            <p className="text-xs text-bark/70">{t('p.floor.sub')}</p>
          </div>
          <div className="flex gap-2">
            <input className="input" inputMode="decimal" value={floor} onChange={(e) => setFloor(e.target.value)} placeholder={t('p.floor.ph', { n: b.cost_price })} aria-label={t('p.floor.title')} />
            <button className="btn-ghost shrink-0" disabled={busy} onClick={saveFloor}>{t('common.save')}</button>
          </div>
          {err && <p className="text-sm text-rust" role="alert">{err}</p>}
        </div>
      ) : <p className="text-xs text-bark/70 mb-4">{t('p.ownerOnly')}</p>}

      <h3 className="text-base mb-2">{t('p.hist')}</h3>
      {!hist?.length ? <p className="text-sm text-bark/70">{t('p.histNone')}</p> : (
        <ul className="text-sm divide-y divide-sand">
          {hist.map((e, i) => (
            <li key={i} className="py-2 flex gap-2">
              <span className="text-bark/70 w-32 shrink-0">{new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              <span className="flex-1">{e.source === 'override' ? t('p.histHand', { reason: e.reason ?? '' }) : t('p.histAuto')}</span>
              <span className="font-medium">{inr(Number(e.price))}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
