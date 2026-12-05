'use client';
import { useCallback, useEffect, useState } from 'react';
import { inr, pct } from '@/lib/pricing';
import { Basket, CategoryIcon, Leaf } from '@/components/Art';
import { daysLabel } from '@/components/ui';
import SiteNav from '@/components/SiteNav';

type Deal = { id: string; name: string; brand: string | null; category: string; pack: string | null; photo: string | null; mrp: number; price: number; discount: number; expiry: string; hoursLeft: number; left: number };

export default function DealsPage() {
  const [data, setData] = useState<{ store: { name: string; city: string | null } | null; deals: Deal[]; error?: string; updated?: string } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/deals', { cache: 'no-store' });
      const j = await r.json();
      setData((prev) => (j.error && prev?.deals ? prev : j)); // keep showing the last good list if a refresh fails
      setFailed(!!j.error);
    } catch {
      setData((prev) => prev ?? { store: null, deals: [], error: 'Could not load deals.' });
      setFailed(true);
    }
  }, []);

  // Live-ish: refresh every 30 s, and straight away when the tab becomes visible again
  useEffect(() => {
    load();
    const i = setInterval(load, 30_000);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', load);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', load); };
  }, [load]);

  return (
    <main className="min-h-dvh">
      <SiteNav />
      <header className="bg-olive text-cream">
        <div className="max-w-4xl mx-auto px-4 py-8 md:py-12 flex items-center gap-4">
          <div className="flex-1">
            <p className="text-sage text-sm uppercase tracking-widest">Save food deals</p>
            <h1 className="text-3xl md:text-5xl mt-1">{data?.store?.name ?? 'Fresh today, gone tomorrow'}</h1>
            <p className="mt-2 text-cream/85 max-w-md">Good food close to its date, priced lower so it gets eaten, not thrown away. Every item here helps halve food waste (UN SDG 12.3).</p>
          </div>
          <Basket className="hidden sm:block w-44 shrink-0" />
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 py-6">
        {!data ? (
          <div className="grid place-items-center py-16"><Leaf className="w-10 h-10 animate-pulse" /></div>
        ) : data.error ? (
          <p className="card text-center">{data.error}</p>
        ) : !data.deals.length ? (
          <div className="card text-center py-12"><Leaf className="w-16 h-16 mx-auto mb-3" /><h2 className="text-xl">No deals right now</h2><p className="text-sm text-bark/80">Check back later. Markdowns appear as dates get close.</p></div>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.deals.map((d) => (
              <li key={d.id} className="card flex gap-3 items-center">
                {d.photo ? <img src={d.photo} alt="" className="w-16 h-16 rounded-xl object-cover" /> :
                  <div className="w-16 h-16 rounded-xl bg-cream grid place-items-center"><CategoryIcon category={d.category} className="w-11 h-11" /></div>}
                <div className="flex-1 min-w-0">
                  <div className="font-medium leading-tight">{d.name}</div>
                  <div className="text-xs text-bark/70">{[d.brand, d.pack].filter(Boolean).join(' · ')}</div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="font-display text-xl">{inr(d.price)}</span>
                    <s className="text-xs text-bark/60">{inr(d.mrp)}</s>
                    <span className="chip bg-clay/15 text-clay">−{pct(d.discount)}</span>
                  </div>
                  <div className="text-xs text-bark/75 mt-0.5">{daysLabel(d.hoursLeft)} · {d.left} left</div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {data?.updated && (
          <p className="text-xs text-bark/70 text-center mt-6 flex items-center justify-center gap-1.5">
            <i className={`w-2 h-2 rounded-full inline-block ${failed ? 'bg-mustard' : 'bg-moss animate-pulse'}`} />
            {failed ? 'Showing the last update, retrying…' : 'Updates automatically'} · {new Date(data.updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
          </p>
        )}
        <p className="text-xs text-bark/60 text-center mt-2">Prices never exceed MRP. Expired items are never sold.</p>
      </section>
    </main>
  );
}
