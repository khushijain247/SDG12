'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import SiteNav from '@/components/SiteNav';
import { Leaf, Carrot, Tomato, Bread } from '@/components/Art';
import { CategoryBars, DataTable, TrendChart, type CatRow } from '@/components/Charts';
import { inr, CATEGORIES } from '@/lib/pricing';
import type { Impact, SeriesPoint } from '@/lib/impact';
import { useLang, type Key } from '@/lib/i18n';
type Period = 'today' | 'week' | 'month' | 'all';
type PeriodData = Impact & { received: number; wastage: number | null };
type Shop = { id: string; name: string; city: string | null; slug: string | null };
type Payload = {
store: (Shop) | null; shops?: Shop[]; pFull?: number; efSource?: string; periods: Record<Period, PeriodData> | null;
series?: { daily: SeriesPoint[]; monthly: SeriesPoint[] }; updated?: string; error?: string;
};
const PERIODS: { p: Period; key: Key }[] = [
{ p: 'today', key: 'impact.today' }, { p: 'week', key: 'impact.week' }, { p: 'month', key: 'impact.month' }, { p:'all', key: 'impact.all' },
];
const kg = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg`;
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });
function Inner() {
const { t, tc } = useLang();
const shopParam = useSearchParams().get('shop');
const [data, setData] = useState<Payload | null>(null);
const [failed, setFailed] = useState(false);
const [period, setPeriod] = useState<Period>('month');
const [asTable, setAsTable] = useState(false);
const load = useCallback(async () => {
try {
const j: Payload = await (await fetch(`/api/impact${shopParam ? `?shop=${encodeURIComponent(shopParam)}` :''}`, { cache: 'no-store' })).json();
setData((prev) => (j.error && prev?.periods ? prev : j));
setFailed(!!j.error);
} catch {
setData((prev) => prev ?? { store: null, periods: null, error: 'Could not load impact numbers.' });
setFailed(true);
}
}, [shopParam]);
useEffect(() => {
load();
const i = setInterval(load, 30_000);
const vis = () => { if (document.visibilityState === 'visible') load(); };
document.addEventListener('visibilitychange', vis);
return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis); };
}, [load]);
const imp = data?.periods?.[period];
// Every food type that had any activity, in the shop's usual order, then anything unexpected (e.g. "Other").
const order = [...CATEGORIES as readonly string[], ...Object.keys(imp?.byCategory ?? {}).filter((c) => !(CATEGORIES as readonly string[]).includes(c))];
const rows: CatRow[] = imp ? order
.map((c) => ({ c, v: imp.byCategory[c] }))
.filter(({ v }) => v && v.units > 0)
.map(({ c, v }) => ({
key: c, label: tc(c), good: v.rescuedKg + v.donatedKg, bad: v.wastedKg, units: v.units,note: v.noWeightUnits > 0 ? `${v.units} ${t('impact.units')}${v.noWeightUnits === v.units ? ` · ${t('impact.noWeight')}` : ''}` : `${v.units} ${t('impact.units')}`,
})) : [];
const idle = imp ? order.filter((c) => !imp.byCategory[c] || imp.byCategory[c].units === 0).filter((c) => (CATEGORIES as readonly string[]).includes(c)) : [];
const daily = period !== 'all';
const series = (daily ? data?.series?.daily : data?.series?.monthly) ?? [];
const trendPoints = series.map((s) => ({ label: s.label, sub: s.sub, good: s.good, bad: s.bad }));
const recipients = imp ? Object.entries(imp.byRecipient ?? {}).sort((a, b) => b[1].units - a[1].units) : [];
const tiles = imp ? [
{ label: t('impact.rescued'), value: num(imp.R), sub: t('impact.rescuedSub'), art: <Carrot className="w-10 h-10" /> },
{ label: t('impact.avoided'), value: kg(imp.W), sub: `${kg(imp.donatedKg)} ${t('impact.donated')}`, art: <Leaf className="w-10 h-10" /> },
{ label: t('impact.money'), value: inr(Math.round(imp.M)), sub: t('impact.moneySub'), art: <Bread className="w10 h-10" /> },
{ label: t('impact.co2'), value: kg(imp.E), sub: imp.missingEF.length ? t('impact.co2Missing') : t('impact.co2Sub'), art: <Tomato className="w-10 h-10" /> },
] : [];
return (
<main className="min-h-dvh">
<SiteNav />
<header className="bg-olive text-cream">
<div className="max-w-5xl mx-auto px-4 py-8">
<p className="text-sm opacity-80">{t('impact.tag')}</p>
<h1 className="text-3xl md:text-4xl">{t('impact.title')}</h1>
<p className="opacity-90 mt-1">{data?.store ? `${data.store.name}${data.store.city ? `, ${data.store.city}` : ''}` : ''}</p>
{(data?.shops?.length ?? 0) > 1 && (
<label className="inline-block mt-3">
<span className="sr-only">{t('deals.pickShop')}</span>
<select className="rounded-full bg-cream text-bark text-sm px-3 py-1.5" value={data?.store?.slug ?? data?.store?.id ?? ''}
onChange={(e) => { window.location.href = `/impact?shop=${encodeURIComponent(e.target.value)}`; }}>
{data!.shops!.map((s) => <option key={s.id} value={s.slug ?? s.id}>{s.name}{s.city ? ` · ${s.city}`: ''}</option>)}
</select>
</label>
)}
</div>
</header>
<div className="max-w-5xl mx-auto px-4 py-6">
{!data ? (
<div className="grid place-items-center py-16"><Leaf className="w-10 h-10 animate-pulse" /></div>
) : data.error && !data.periods ? (
<div className="card text-center py-10"><p className="mb-3">{data.error}</p><button className="btn-ghost"
onClick={load}>{t('c.tryAgain')}</button></div>
) : !imp ? (
<div className="card text-center py-12"><Leaf className="w-16 h-16 mx-auto mb-3" /><h2 className="text-x
l">{t('impact.noNumbers')}</h2><p className="text-sm text-bark/80">They appear as soon as the store records its first sale or donation.</p></div>
) : (
<>
<div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-4 px-4">
{PERIODS.map(({ p, key }) => <button key={p} onClick={() => setPeriod(p)} className={`tab ${period === p ? 'tab-on' : ''}`}>{t(key)}</button>)}
</div>
<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
{tiles.map((x, i) => (
<div key={i} className="card relative overflow-hidden">
<div className="absolute -right-1 -bottom-1 opacity-25">{x.art}</div>
<div className="text-xs uppercase tracking-wide text-bark/75">{x.label}</div>
<div className="font-display text-2xl md:text-3xl mt-1">{x.value}</div>
<div className="text-xs text-bark/70 mt-0.5">{x.sub}</div>
</div>
))}
</div>
{/* Over time */}
<section className="card mb-4">
<div className="flex items-center gap-2 mb-2">
<h2 className="text-lg">{t('impact.trend')} <span className="text-sm text-bark/70 font-sans">· {daily ? t('impact.trendDaily') : t('impact.trendMonthly')}</span></h2>
<button className="ml-auto text-xs underline text-bark" onClick={() => setAsTable((v) => !v)}>{asTable ? t('c.chart') : t('c.table')}</button>
</div>
{asTable ? (
<DataTable head={['', t('impact.rescuedDonated') + ' (kg)', t('impact.wasted') + ' (kg)']} rows={series.map((s) => [s.sub, s.good, s.bad])} />
) : (
<TrendChart data={trendPoints} unit="kg" goodLabel={t('impact.rescuedDonated')} badLabel={t('impact.wasted')} title={t('impact.trend')} />
)}
</section>
<div className="grid md:grid-cols-3 gap-3 mb-4">
<div className="card md:col-span-2">
<div className="flex items-center gap-2 mb-3">
<h2 className="text-lg">{t('impact.byCat')}</h2>
</div>
{!rows.length ? <p className="text-sm text-bark/70">{t('impact.nothing')}</p> : <CategoryBars rows=
{rows} unit="kg" goodLabel={t('impact.rescuedDonated')} badLabel={t('impact.wasted')} />}
{rows.some((r) => r.note?.includes(t('impact.noWeight'))) && (
<p className="text-xs text-bark/70 mt-3">Some items have no pack weight yet, so they show as 0 kg. Staff can add it under Add stock → Change product details.</p>
)}
{rows.length > 0 && idle.length > 0 && <p className="text-xs text-bark/60 mt-2">No activity this pe
riod: {idle.map(tc).join(', ')}.</p>}
</div>
<div className="space-y-3">
<div className="card">
<h2 className="text-lg mb-1">{t('impact.wastage')}</h2>
<div className="font-display text-4xl text-clay">{imp.wastage == null ? '—' : `${(imp.wastage * 100).toFixed(1)}%`}</div>
<p className="text-xs text-bark/70 mt-1">{t('impact.wastageSub')}</p>
</div>
{recipients.length > 0 && (
<div className="card">
<h2 className="text-lg mb-2">{t('impact.donatedTo')}</h2>
<ul className="text-sm space-y-1">
{recipients.slice(0, 6).map(([who, v]) => <li key={who} className="flex justify-between gap2"><span className="truncate">{who}</span><span className="text-bark/80 tabular-nums">{v.units} {t('impact.units')}
{v.kg > 0 ? ` · ${kg(v.kg)}` : ''}</span></li>)}
</ul>
</div>
)}
</div>
</div>
<p className="text-xs text-bark/70 leading-relaxed">
Assumption: {data.pFull != null ? `${Math.round(data.pFull * 100)}%` : 'some'} of discounted sales would have sold at full price anyway, so only the rest is counted as rescued.
Donated items are counted once, in donated weight. Emission factors: {data.efSource || 'not set'}. Method reference: UNEP Food Waste Index Report 2024.
{imp.missingEF.length > 0 && <> CO₂e excludes {imp.missingEF.map(tc).join(', ')} (no emission factorset).</>}
</p>
{data.updated && (
<p className="text-xs text-bark/70 text-center mt-5 flex items-center justify-center gap-1.5">
<i className={`w-2 h-2 rounded-full inline-block ${failed ? 'bg-mustard' : 'bg-moss animate-pulse'}
`} />
{failed ? 'Showing the last update, retrying…' : t('deals.updates')} · {new Date(data.updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
</p>
)}
<div className="text-center mt-6"><Link href="/deals" className="btn-ghost">{t('impact.seeDeals')}</Link></div>
</>
)}
</div>
</main>
);
}
export default function PublicImpactPage() {
return <Suspense><Inner /></Suspense>;
}
