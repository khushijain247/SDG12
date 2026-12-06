'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import { CategoryIcon, Leaf, Carrot, Tomato, Bread } from '@/components/Art';
import { inr } from '@/lib/pricing';
import type { Impact } from '@/lib/impact';

type Period = 'today' | 'week' | 'month' | 'all';
type PeriodData = Impact & { received: number; wastage: number | null };
type Payload = { store: { name: string; city: string | null } | null; pFull?: number; efSource?: string; periods: Record<Period, PeriodData> | null; updated?: string; error?: string };

const PERIODS: { p: Period; label: string }[] = [
  { p: 'today', label: 'Today' }, { p: 'week', label: 'This week' }, { p: 'month', label: 'This month' }, { p: 'all', label: 'All time' },
];
const kg = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg`;
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });

export default function PublicImpactPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<Period>('month');

  const load = useCallback(async () => {
    try {
      const j: Payload = await (await fetch('/api/impact', { cache: 'no-store' })).json();
      setData((prev) => (j.error && prev?.periods ? prev : j));
      setFailed(!!j.error);
    } catch {
      setData((prev) => prev ?? { store: null, periods: null, error: 'Could not load impact numbers.' });
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 30_000);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis); };
  }, [load]);

  const imp = data?.periods?.[period];
  const cats = imp ? Object.entries(imp.byCategory).filter(([, c]) => c.rescuedKg + c.donatedKg + c.wastedKg > 0) : [];
  const maxKg = Math.max(0.001, ...cats.map(([, c]) => Math.max(c.rescuedKg + c.donatedKg, c.wastedKg)));

  const tiles = imp ? [
    { label: 'Units rescued', value: num(imp.R), sub: 'sold at a markdown instead of binned', art: <Carrot className="w-10 h-10" /> },
    { label: 'Waste avoided', value: kg(imp.W), sub: `${kg(imp.donatedKg)} donated`, art: <Leaf className="w-10 h-10" /> },
    { label: 'Money recovered', value: inr(Math.round(imp.M)), sub: 'from markdown sales', art: <Bread className="w-10 h-10" /> },
    { label: 'CO₂e avoided', value: kg(imp.E), sub: imp.missingEF.length ? 'some factors not set' : 'from emission factors', art: <Tomato className="w-10 h-10" /> },
  ] : [];

  return (
    <main className="min-h-dvh">
      <SiteNav />
      <header className="bg-olive text-cream">
        <div className="max-w-5xl mx-auto px-4 py-8">
          <p className="text-sm opacity-80">SDG 12.3 · Less food wasted</p>
          <h1 className="text-3xl md:text-4xl">Our impact</h1>
          <p className="opacity-90 mt-1">{data?.store ? `${data.store.name}${data.store.city ? `, ${data.store.city}` : ''}` : 'Food rescued instead of wasted'}</p>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6">
        {!data ? (
          <div className="grid place-items-center py-16"><Leaf className="w-10 h-10 animate-pulse" /></div>
        ) : data.error && !data.periods ? (
          <div className="card text-center py-10"><p className="mb-3">{data.error}</p><button className="btn-ghost" onClick={load}>Try again</button></div>
        ) : !imp ? (
          <div className="card text-center py-12"><Leaf className="w-16 h-16 mx-auto mb-3" /><h2 className="text-xl">No numbers yet</h2><p className="text-sm text-bark/80">They appear as soon as the store records its first sale or donation.</p></div>
        ) : (
          <>
            <div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-4 px-4">
              {PERIODS.map(({ p, label }) => <button key={p} onClick={() => setPeriod(p)} className={`tab ${period === p ? 'tab-on' : ''}`}>{label}</button>)}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              {tiles.map((t) => (
                <div key={t.label} className="card relative overflow-hidden">
                  <div className="absolute -right-1 -bottom-1 opacity-25">{t.art}</div>
                  <div className="text-xs uppercase tracking-wide text-bark/75">{t.label}</div>
                  <div className="font-display text-2xl md:text-3xl mt-1">{t.value}</div>
                  <div className="text-xs text-bark/70 mt-0.5">{t.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-3 gap-3 mb-4">
              <div className="card md:col-span-2">
                <h2 className="text-lg mb-3">Rescued vs wasted by category</h2>
                {!cats.length ? <p className="text-sm text-bark/70">Nothing recorded for this period yet.</p> : (
                  <ul className="space-y-3">
                    {cats.map(([c, v]) => (
                      <li key={c} className="flex items-center gap-3">
                        <CategoryIcon category={c} className="w-7 h-7 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm mb-1">{c}</div>
                          <div className="flex items-center gap-2 text-xs">
                            <div className="h-2.5 rounded-full bg-olive" style={{ width: `${((v.rescuedKg + v.donatedKg) / maxKg) * 70}%` }} />
                            <span>{kg(v.rescuedKg + v.donatedKg)}</span>
                          </div>
                          <div className="flex items-center gap-2 text-xs mt-1">
                            <div className="h-2.5 rounded-full bg-clay/70" style={{ width: `${(v.wastedKg / maxKg) * 70}%` }} />
                            <span className="text-bark/75">{kg(v.wastedKg)}</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-4 text-xs mt-4 text-bark/80">
                  <span className="flex items-center gap-1"><i className="w-3 h-3 rounded-full bg-olive inline-block" />Rescued + donated</span>
                  <span className="flex items-center gap-1"><i className="w-3 h-3 rounded-full bg-clay/70 inline-block" />Discarded or damaged</span>
                </div>
              </div>

              <div className="card">
                <h2 className="text-lg mb-1">Wastage rate</h2>
                <div className="font-display text-4xl text-clay">{imp.wastage == null ? '—' : `${(imp.wastage * 100).toFixed(1)}%`}</div>
                <p className="text-xs text-bark/70 mt-1">Units discarded ÷ units received in this period.</p>
              </div>
            </div>

            <p className="text-xs text-bark/70 leading-relaxed">
              Assumption: {data.pFull != null ? `${Math.round(data.pFull * 100)}%` : 'some'} of discounted sales would have sold at full price anyway, so only the rest is counted as rescued.
              Donated items are counted once, in donated weight. Emission factors: {data.efSource || 'not set'}. Method reference: UNEP Food Waste Index Report 2024.
              {imp.missingEF.length > 0 && <> CO₂e excludes {imp.missingEF.join(', ')} (no emission factor set).</>}
            </p>
            {data.updated && (
              <p className="text-xs text-bark/70 text-center mt-5 flex items-center justify-center gap-1.5">
                <i className={`w-2 h-2 rounded-full inline-block ${failed ? 'bg-mustard' : 'bg-moss animate-pulse'}`} />
                {failed ? 'Showing the last update, retrying…' : 'Updates automatically'} · {new Date(data.updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
              </p>
            )}
            <div className="text-center mt-6"><Link href="/deals" className="btn-ghost">See today’s deals</Link></div>
          </>
        )}
      </div>
    </main>
  );
}
