'use client';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { inr, pct } from '@/lib/pricing';
import { Basket, CategoryIcon, Leaf } from '@/components/Art';
import { daysLabel } from '@/components/ui';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { useLang } from '@/lib/i18n';
import { directionsLink, osmEmbed, telLink, validLatLng, whatsappLink } from '@/lib/geo';
import { fmtDate } from '@/lib/time';

type Deal = { id: string; name: string; brand: string | null; category: string; pack: string | null; photo: string | null; mrp: number; price: number; discount: number; expiry: string; hoursLeft: number; left: number; startsOn?: string; atFloor?: boolean };
type Store = { id?: string; name: string; city: string | null; slug?: string | null; phone?: string; address?: string; hours?: string; lat?: number | null; lng?: number | null };
type Payload = { store: Store | null; shops?: { id: string; name: string; city: string | null; slug: string | null }[]; deals: Deal[]; upcoming?: Deal[]; error?: string; updated?: string };

function Contact({ s }: { s: Store }) {
  const { t } = useLang();
  const where = [s.address, s.city].filter(Boolean).join(', ');
  const hasPin = validLatLng(s.lat, s.lng);
  const dir = hasPin || where ? directionsLink({ lat: s.lat, lng: s.lng, text: `${s.name} ${where}` }) : '';
  const call = telLink(s.phone), wa = whatsappLink(s.phone);
  if (!s.phone && !where && !s.hours && !hasPin) return null;
  return (
    <section className="bg-cream border-b border-sand" aria-label="Shop contact details">
      <div className="max-w-4xl mx-auto px-4 py-4 grid gap-4 sm:grid-cols-[1fr_auto] items-start text-sm">
        <div className="space-y-2 min-w-0">
          <div className="space-y-0.5">
            {where && <div><span className="text-bark/70">{t('deals.where')}: </span>{where}</div>}
            {s.hours && <div><span className="text-bark/70">{t('deals.open')}: </span>{s.hours}</div>}
            {s.phone && <div><span className="text-bark/70">{t('deals.phone')}: </span>{s.phone}</div>}
          </div>
          <div className="flex flex-wrap gap-2">
            {call && <a href={call} className="btn-primary">{t('deals.callShop')}</a>}
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost">{t('c.whatsapp')}</a>}
            {dir && <a href={dir} target="_blank" rel="noreferrer" className="btn-ghost">{t('c.directions')}</a>}
          </div>
        </div>
        {hasPin && (
          <iframe title={t('deals.map')} src={osmEmbed({ lat: s.lat!, lng: s.lng! })} loading="lazy"
            className="w-full sm:w-64 h-36 rounded-xl border border-sand" />
        )}
      </div>
    </section>
  );
}

function DealCard({ d, soon }: { d: Deal; soon?: boolean }) {
  const { t, tc } = useLang();
  return (
    <li className="card flex gap-3 items-center">
      {d.photo ? <img src={d.photo} alt="" className="w-16 h-16 rounded-xl object-cover" /> :
        <div className="w-16 h-16 rounded-xl bg-cream grid place-items-center"><CategoryIcon category={d.category} className="w-11 h-11" /></div>}
      <div className="flex-1 min-w-0">
        <div className="font-medium leading-tight">{d.name}</div>
        <div className="text-xs text-bark/70">{[d.brand, d.pack, tc(d.category)].filter(Boolean).join(' · ')}</div>
        <div className="flex items-baseline gap-2 mt-1">
          <span className="font-display text-xl">{inr(d.price)}</span>
          {!soon && <><s className="text-xs text-bark/60">{inr(d.mrp)}</s><span className="chip bg-clay/15 text-clay">−{pct(d.discount)}</span></>}
        </div>
        <div className="text-xs text-bark/75 mt-0.5">
          {soon && d.startsOn && !d.atFloor ? `${t('deals.from')}: ${fmtDate(d.startsOn)} · ` : ''}{daysLabel(d.hoursLeft)} · {d.left} {t('c.left')}
        </div>
      </div>
    </li>
  );
}

function Inner() {
  const { t, tc } = useLang();
  const shopParam = useSearchParams().get('shop');
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sort, setSort] = useState<'expiry' | 'disc' | 'price'>('expiry');

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/deals${shopParam ? `?shop=${encodeURIComponent(shopParam)}` : ''}`, { cache: 'no-store' });
      const j = await r.json();
      setData((prev) => (j.error && prev?.deals ? prev : j)); // keep showing the last good list if a refresh fails
      setFailed(!!j.error);
    } catch {
      setData((prev) => prev ?? { store: null, deals: [], error: 'Could not load deals.' });
      setFailed(true);
    }
  }, [shopParam]);

  // Live-ish: refresh every 30 s, and straight away when the tab becomes visible again
  useEffect(() => {
    load();
    const i = setInterval(load, 30_000);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', load);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', load); };
  }, [load]);

  const cats = useMemo(() => Array.from(new Set((data?.deals ?? []).map((d) => d.category))), [data]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.deals ?? [])
      .filter((d) => (!cat || d.category === cat) && (!needle || `${d.name} ${d.brand ?? ''}`.toLowerCase().includes(needle)))
      .sort((a, b) => sort === 'disc' ? b.discount - a.discount : sort === 'price' ? a.price - b.price : a.hoursLeft - b.hoursLeft);
  }, [data, q, cat, sort]);

  return (
    <main className="min-h-dvh">
      <SiteNav />
      <header className="bg-olive text-cream">
        <div className="max-w-4xl mx-auto px-4 py-8 md:py-12 flex items-center gap-4">
          <div className="flex-1">
            <p className="text-sage text-sm uppercase tracking-widest">{t('deals.tag')}</p>
            <h1 className="text-3xl md:text-5xl mt-1">{data?.store?.name ?? t('deals.title')}</h1>
            <p className="mt-2 text-cream/85 max-w-md">{t('deals.sub')}{data?.store?.city ? ` ${data.store.city}.` : ''}</p>
            {(data?.shops?.length ?? 0) > 1 && (
              <label className="inline-block mt-3">
                <span className="sr-only">{t('deals.pickShop')}</span>
                <select className="rounded-full bg-cream text-bark text-sm px-3 py-1.5" value={data?.store?.slug ?? data?.store?.id ?? ''}
                  onChange={(e) => { window.location.href = `/deals?shop=${encodeURIComponent(e.target.value)}`; }}>
                  {data!.shops!.map((s) => <option key={s.id} value={s.slug ?? s.id}>{s.name}{s.city ? ` · ${s.city}` : ''}</option>)}
                </select>
              </label>
            )}
          </div>
          <Basket className="hidden sm:block w-44 shrink-0" />
        </div>
      </header>

      {data?.store && <Contact s={data.store} />}

      <section className="max-w-4xl mx-auto px-4 py-6">
        {!data ? (
          <div className="grid place-items-center py-16"><Leaf className="w-10 h-10 animate-pulse" /></div>
        ) : data.error ? (
          <p className="card text-center">{data.error}</p>
        ) : (
          <>
            {data.deals.length > 0 && (
              <div className="flex flex-wrap gap-2 items-center mb-4">
                <input className="input !w-auto flex-1 min-w-[10rem]" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('deals.searchPh')} aria-label={t('deals.searchPh')} />
                <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label={t('deals.sort')}>
                  <option value="expiry">{t('deals.sortExpiry')}</option><option value="disc">{t('deals.sortDisc')}</option><option value="price">{t('deals.sortPrice')}</option>
                </select>
                {cats.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto w-full pb-1">
                    <button className={`tab ${!cat ? 'tab-on' : ''}`} onClick={() => setCat('')}>{t('c.all')}</button>
                    {cats.map((c) => <button key={c} className={`tab ${cat === c ? 'tab-on' : ''}`} onClick={() => setCat(c)}>{tc(c)}</button>)}
                  </div>
                )}
              </div>
            )}

            {!data.deals.length ? (
              <div className="card text-center py-12"><Leaf className="w-16 h-16 mx-auto mb-3" /><h2 className="text-xl">{t('deals.none')}</h2><p className="text-sm text-bark/80">{t('deals.noneSub')}</p></div>
            ) : !shown.length ? (
              <p className="card text-center">{t('prices.noMatch')} <button className="underline" onClick={() => { setQ(''); setCat(''); }}>{t('c.clear')}</button></p>
            ) : (
              <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{shown.map((d) => <DealCard key={d.id} d={d} />)}</ul>
            )}

            {(data.upcoming?.length ?? 0) > 0 && (
              <div className="mt-8">
                <h2 className="text-xl">{t('deals.soon')}</h2>
                <p className="text-sm text-bark/75 mb-3">{t('deals.soonSub')}</p>
                <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{data.upcoming!.map((d) => <DealCard key={d.id} d={d} soon />)}</ul>
              </div>
            )}
          </>
        )}
        {data?.updated && (
          <p className="text-xs text-bark/70 text-center mt-6 flex items-center justify-center gap-1.5">
            <i className={`w-2 h-2 rounded-full inline-block ${failed ? 'bg-mustard' : 'bg-moss animate-pulse'}`} />
            {failed ? 'Showing the last update, retrying…' : t('deals.updates')} · {new Date(data.updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
          </p>
        )}
        <p className="text-xs text-bark/70 text-center mt-2">{t('deals.howto')}</p>
      </section>
      <SiteFooter />
    </main>
  );
}

export default function DealsPage() {
  return <Suspense><Inner /></Suspense>;
}
