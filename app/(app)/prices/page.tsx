'use client';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { inr, pct, type PricedBatch } from '@/lib/pricing';
import { whyPrice } from '@/lib/explain';
import { friendlyError } from '@/lib/messages';
import { CategoryIcon, Tomato } from '@/components/Art';
import { Empty, PageTitle, Sheet, StatusChip, daysLabel } from '@/components/ui';
import { CATEGORIES } from '@/lib/pricing';
import { useLang } from '@/lib/i18n';
import type { Status } from '@/lib/pricing';
type Ev = { at: string; price: number; discount: number; source: string; reason: string | null };
type SortKey = 'expiry' | 'disc' | 'low' | 'high' | 'name';
const STATUSES: Status[] = ['Fresh', 'Watch', 'Markdown', 'Critical'];
const PAGE = 40;
export default function PricesPage() {
const { priced, store, member, reload } = useStore();
const { t, tc, ts } = useLang();
const [onlyDisc, setOnlyDisc] = useState(true);
const [q, setQ] = useState('');
const [cat, setCat] = useState('');
const [status, setStatus] = useState<'' | Status>('');
const [minDisc, setMinDisc] = useState(0);
const [sort, setSort] = useState<SortKey>('expiry');
const [limit, setLimit] = useState(PAGE);
const [selId, setSelId] = useState<string | null>(null);
const sel = useMemo(() => (selId ? priced.find((b) => b.id === selId && b.quantity > 0) ?? null : null), [selId,priced]);
const live = useMemo(() => priced.filter((b) => b.quantity > 0 && b.result.price != null), [priced]);
const rows = useMemo(() => {
const needle = q.trim().toLowerCase();
const list = live
.filter((b) => !onlyDisc || b.result.discount > 0)
.filter((b) => !cat || b.product.category === cat)
.filter((b) => !status || b.status === status)
.filter((b) => b.result.discount * 100 >= minDisc)
.filter((b) => !needle || `${b.product.name} ${b.product.brand ?? ''} ${b.product.barcode ?? ''}`.toLowerCase().includes(needle));
const cmp: Record<SortKey, (a: PricedBatch, b: PricedBatch) => number> = {
expiry: (a, b) => a.hoursLeft - b.hoursLeft,
disc: (a, b) => b.result.discount - a.result.discount || a.hoursLeft - b.hoursLeft,
low: (a, b) => (a.result.price ?? 0) - (b.result.price ?? 0),
high: (a, b) => (b.result.price ?? 0) - (a.result.price ?? 0),
name: (a, b) => a.product.name.localeCompare(b.product.name),
};
return list.sort(cmp[sort]);
}, [live, onlyDisc, cat, status, minDisc, q, sort]);
const filtered = q !== '' || cat !== '' || status !== '' || minDisc > 0;
const clear = () => { setQ(''); setCat(''); setStatus(''); setMinDisc(0); setLimit(PAGE); };
const visible = rows.slice(0, limit);
const catsInStock = CATEGORIES.filter((c) => live.some((b) => b.product.category === c));
const today = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
return (
<div>
<div className="no-print">
<PageTitle title={t('prices.title')} sub={t('prices.sub')} right={<button className="btn-ghost" onClick={()=> { setLimit(1e9); setTimeout(() => window.print(), 80); }}>{t('prices.print')}</button>} />
<div className="flex gap-2 mb-3">
<button className={`tab ${onlyDisc ? 'tab-on' : ''}`} onClick={() => { setOnlyDisc(true); setLimit(PAGE);
}}>{t('prices.onlyDisc')}</button>
<button className={`tab ${!onlyDisc ? 'tab-on' : ''}`} onClick={() => { setOnlyDisc(false); setLimit(PAGE); }}>{t('prices.allItems')}</button>
</div>
{/* Filters: always one row at the top, so nobody has to scroll to find an item */}
<div className="card !p-3 mb-3 sticky top-14 z-10 space-y-2">
<div className="flex flex-wrap gap-2">
<input className="input !w-auto flex-[2] min-w-[12rem]" type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder={t('prices.search')} aria-label={t('prices.search')} />
<select className="input !w-auto flex-1 min-w-[9rem]" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label={t('prices.sort')}>
<option value="expiry">{t('prices.sortExpiry')}</option><option value="disc">{t('prices.sortDisc')}</option>
<option value="low">{t('prices.sortPriceLow')}</option><option value="high">{t('prices.sortPriceHigh')}</option><option value="name">{t('prices.sortName')}</option>
</select>
<select className="input !w-auto flex-1 min-w-[9rem]" value={status} onChange={(e) => { setStatus(e.target.value as any); setLimit(PAGE); }} aria-label={t('prices.status')}>
<option value="">{t('prices.status')}: {t('c.all')}</option>
{STATUSES.map((s) => <option key={s} value={s}>{ts(s)}</option>)}
</select>
<select className="input !w-auto flex-1 min-w-[9rem]" value={minDisc} onChange={(e) => { setMinDisc(+e.
target.value); setLimit(PAGE); }} aria-label={t('prices.maxDisc')}>
<option value={0}>{t('prices.maxDisc')}: 0%</option>
{[10, 20, 30, 40].map((n) => <option key={n} value={n}>{t('prices.maxDisc')}: {n}%</option>)}
</select>
</div>
<div className="flex gap-2 overflow-x-auto pb-0.5">
<button className={`tab ${!cat ? 'tab-on' : ''}`} onClick={() => { setCat(''); setLimit(PAGE); }}>{t
('c.all')}</button>
{catsInStock.map((c) => <button key={c} className={`tab ${cat === c ? 'tab-on' : ''}`} onClick={() => {
setCat(c); setLimit(PAGE); }}>{tc(c)}</button>)}
</div>
<div className="flex items-center gap-3 text-xs text-bark/75">
<span>{t('c.showing')} {Math.min(visible.length, rows.length)} {t('c.of')} {rows.length} {t('c.items')}
</span>
{filtered && <button className="underline" onClick={clear}>{t('c.clear')}</button>}
</div>
</div>
</div>
{/* Print header */}
<div className="hidden print:block mb-4">
<h1 className="text-2xl">{store?.name} · Today’s deals</h1>
<p className="text-sm">Prices as of {today}. Buying close-to-date food helps reduce food waste.</p>
</div>
{!rows.length ? (
<Empty art={<Tomato />} title={filtered ? t('prices.noMatch') : onlyDisc ? t('prices.nothingDisc') : 'No items to price yet'}>{filtered ? <button className="underline" onClick={clear}>{t('c.clear')}</button> : onlyDisc ?'Everything is selling at its full printed price. Discounts appear here as dates get close.' : 'Add some stock andits prices will show up here.'}</Empty>
) : (
<div className="card !p-0 overflow-hidden">
<table className="w-full text-sm">
<thead className="bg-cream text-left text-xs uppercase tracking-wide text-bark/80">
<tr><th className="p-3">Item</th><th className="p-3 hidden sm:table-cell">{t('prices.expires')}</th><
th className="p-3 text-right">{t('c.mrp')}</th><th className="p-3 text-right">{t('c.today')}</th></tr>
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
{b.result.source === 'override' && <span className="chip bg-mustard/30 mr-1">Price set by you</span>}
{b.result.floorApplied && <span className="chip bg-sand mr-1">Lowest price reached</span>}
{b.result.freshCapApplied && <span className="chip bg-sage/30 mr-1">Cheaper than newer stock</span>}
<span className="sm:hidden">{daysLabel(b.hoursLeft)}</span>
</div>
</div>
</div>
</td>
<td className="p-3 hidden sm:table-cell"><StatusChip s={b.status} label={ts(b.status)} /> <span className="text-xs ml-1">{daysLabel(b.hoursLeft)}</span></td>
<td className="p-3 text-right text-bark/70">{b.result.discount > 0 ? <s>{inr(b.product.mrp)}</s>: inr(b.product.mrp)}</td>
<td className="p-3 text-right">
<div className="font-display text-base">{inr(b.result.price)}</div>
{b.result.discount > 0 && <div className="text-xs text-clay">−{pct(b.result.discount)}</div>}
</td>
</tr>
))}
</tbody>
</table>
{rows.length > visible.length && <div className="p-3 text-center no-print"><button className="btn-ghost"onClick={() => setLimit((l) => l + PAGE)}>{t('prices.showMore')} ({rows.length - visible.length})</button></div>}
</div>
)}
{sel && <PriceSheet key={sel.id} b={sel} canOverride={member.role === 'owner'} onClose={() => setSelId(null)}onDone={() => { setSelId(null); reload(); }} />}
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
if (!clear && (!(p > 0) || p > b.product.mrp)) { setErr(`The price must be more than ₹0 and not more than the o
riginal price (${inr(b.product.mrp)}).`); return; }
if (!clear && !reason.trim()) { setErr('Please write a short reason, for example “festival offer”. It is saved in the price history.'); return; }
setBusy(true);
const { error } = await supabase().from('batches').update(clear? { override_price: null, override_reason: null }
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
<div className="flex justify-between font-medium text-base"><span>Price today</span><span>{inr(r.price)}</span></div>
<p className="text-sm text-bark/90 pb-1">{whyPrice(b)}</p>
<div className="flex justify-between border-t border-sand pt-1"><span>Original price (MRP)</span><span>{inr
(b.product.mrp)}</span></div>
<div className="flex justify-between"><span>Discount from the rule</span><span>{pct(r.ruleDiscount)} <span
className="text-bark/70">(up to {pct(b.params.d_max)})</span></span></div>
<div className="flex justify-between"><span>Lowest price you allow</span><span>{inr(b.floor_price ?? b.cost_price)}<span className="text-bark/70">{b.floor_price == null ? ' (what you paid)' : ' (set by you)'}</span></span>
</div>
<p className="text-xs text-bark/70 pt-1">{daysLabel(b.hoursLeft)} · discounting starts {b.params.t_days} da
ys before expiry</p>
</div>
{canOverride ? (
<div className="space-y-3 mb-5">
<div>
<h3 className="text-base">Set the price yourself</h3>
<p className="text-xs text-bark/70">Use this for a special offer. The automatic rule stops for this bat
ch until you switch it back.</p>
</div>
<div className="grid grid-cols-3 gap-2">
<input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="₹ price" aria-label="Price in rupees" />
<input className="input col-span-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why? (required)" aria-label="Reason" />
</div>
<div className="flex gap-2">
<button className="btn-clay flex-1" disabled={busy} onClick={() => saveOverride()}>Use this price</button>
{b.override_price != null && <button className="btn-ghost" disabled={busy} onClick={() => saveOverride
(true)}>Go back to automatic</button>}
</div>
<div className="pt-2">
<h3 className="text-base">Lowest price I’ll accept</h3>
<p className="text-xs text-bark/70">The price will never drop below this. If you leave it empty, the lo
west price is what you paid for the item.</p>
</div>
<div className="flex gap-2">
<input className="input" inputMode="decimal" value={floor} onChange={(e) => setFloor(e.target.value)} placeholder={`What you paid: ₹${b.cost_price}`} aria-label="Lowest price in rupees" />
<button className="btn-ghost shrink-0" disabled={busy} onClick={saveFloor}>Save</button>
</div>
{err && <p className="text-sm text-rust" role="alert">{err}</p>}
</div>
) : <p className="text-xs text-bark/70 mb-4">Only the owner can change prices by hand.</p>}
<h3 className="text-base mb-2">How the price has changed</h3>
{!hist?.length ? <p className="text-sm text-bark/70">No changes yet.</p> : (
<ul className="text-sm divide-y divide-sand">
{hist.map((e, i) => (
<li key={i} className="py-2 flex gap-2">
<span className="text-bark/70 w-32 shrink-0">{new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
<span className="flex-1">{e.source === 'override' ? `Set by you: ${e.reason ?? ''}` : 'Automatic'}</span>
<span className="font-medium">{inr(Number(e.price))}</span>
</li>
))}
</ul>
)}
</Sheet>
);
}
