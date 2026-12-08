'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { Basket, CategoryIcon, Leaf } from '@/components/Art';
import { daysLabel } from '@/components/ui';
import { useT } from '@/components/LangProvider';
import { inr, pct } from '@/lib/pricing';
import { directionsUrl, distanceKm, formatKm, getPosition, hasPoint, osmEmbedUrl, telHref, whatsappUrl, type LatLng } from '@/lib/geo';
import { usePolling } from '@/lib/usePolling';

type Item = {
  id: string; name: string; brand: string | null; category: string; pack: string | null; photo: string | null;
  mrp: number; price: number; discount: number; expiry: string; hoursLeft: number; left: number; dropsInDays: number;
};
type Hit = Item & { shopId: string; shopName: string; shopCity: string | null; lat: number | null; lng: number | null };
type SortKey = 'soon' | 'low' | 'disc' | 'name';
const SORTS: Record<SortKey, (a: Item, b: Item) => number> = {
  soon: (a, b) => a.hoursLeft - b.hoursLeft,
  low: (a, b) => a.price - b.price,
  disc: (a, b) => b.discount - a.discount || a.price - b.price,
  name: (a, b) => a.name.localeCompare(b.name),
};
type Shop = { id: string; name: string; city: string | null; lat: number | null; lng: number | null; deals: number; onShelf: number };
type Store = { id: string; name: string; city: string | null; phone: string; address: string; hours: string; lat: number | null; lng: number | null };
type Api = { shops?: Shop[]; store?: Store | null; items?: Item[]; results?: Hit[]; counts?: { onShelf: number; deals: number }; updated?: string; error?: string; detail?: string };

export default function DealsPage() {
  const t = useT();
  const [data, setData] = useState<Api | null>(null);
  const [failed, setFailed] = useState(false);
  const [shop, setShop] = useState<string | null>(null);
  const [tab, setTab] = useState<'deals' | 'all'>('deals');
  const [me, setMe] = useState<LatLng | null>(null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [cat, setCat] = useState('all');
  const [sort, setSort] = useState<SortKey>('soon');
  useEffect(() => { const h = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(h); }, [q]);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (shop) qs.set('shop', shop);
      if (dq.length >= 2) qs.set('q', dq);
      const j: Api = await (await fetch(`/api/deals${qs.toString() ? `?${qs}` : ''}`, { cache: 'no-store' })).json();
      setData((prev) => (j.error && prev?.items ? prev : j));
      setFailed(!!j.error);
    } catch {
      setData((prev) => prev ?? { error: 'network' });
      setFailed(true);
    }
  }, [shop, dq]);

  // refresh every 15 s, when the tab is shown again, and when the internet returns
  usePolling(load, 15_000, [shop, dq]);

  async function locate() {
    setLocating(true); setLocMsg(null);
    try { setMe(await getPosition()); }
    catch (e: any) { setLocMsg(e?.message === 'denied' ? t('dl.locate.denied') : t('dl.locate.fail')); }
    setLocating(false);
  }

  const store = data?.store ?? null;
  const items = data?.items ?? [];
  const deals = items.filter((i) => i.discount > 0);
  const searching = dq.length >= 2;
  const hits = data?.results ?? [];
  const cats = useMemo(() => Array.from(new Set(items.map((i) => i.category))).sort(), [items]);
  const shown = useMemo(
    () => [...(tab === 'deals' ? deals : items)].filter((i) => cat === 'all' || i.category === cat).sort(SORTS[sort]),
    [tab, deals, items, cat, sort],
  );
  const shops = useMemo(() => {
    const list = [...(data?.shops ?? [])];
    if (me) list.sort((a, b) => (hasPoint(a) ? distanceKm(me, a) : 1e9) - (hasPoint(b) ? distanceKm(me, b) : 1e9));
    return list;
  }, [data?.shops, me]);
  const away = store && me && hasPoint(store) ? formatKm(distanceKm(me, store)) : null;

  return (
    <main className="min-h-dvh flex flex-col">
      <SiteNav />
      <header className="bg-olive text-cream">
        <div className="max-w-4xl mx-auto px-4 py-8 md:py-12 flex items-center gap-4">
          <div className="flex-1">
            <p className="text-sage text-sm uppercase tracking-widest">{t('dl.kicker')}</p>
            <h1 className="text-3xl md:text-5xl mt-1">{store?.name ?? t('dl.fresh')}</h1>
            <p className="mt-2 text-cream/85 max-w-md">{t('dl.intro')}{store?.city ? ` ${store.city}.` : ''}</p>
          </div>
          <Basket className="hidden sm:block w-44 shrink-0" />
        </div>
      </header>

      {shops.length > 1 && (
        <nav aria-label={t('dl.shop.pick')} className="border-b border-sand bg-paper">
          <div className="max-w-4xl mx-auto px-4 py-3 flex gap-2 overflow-x-auto">
            {shops.map((s) => {
              const d = me && hasPoint(s) ? formatKm(distanceKm(me, s)) : null;
              return (
                <button key={s.id} onClick={() => setShop(s.id)} className={`tab shrink-0 ${store?.id === s.id ? 'tab-on' : ''}`}>
                  {s.name}{s.city ? ` · ${s.city}` : ''} <span className="opacity-70">({s.deals}){d ? ` · ${d}` : ''}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {store && <Contact s={store} away={away} locate={locate} locating={locating} locMsg={locMsg} />}

      <section className="max-w-4xl w-full mx-auto px-4 py-6 flex-1">
        {!data ? (
          <div className="grid place-items-center py-16"><Leaf className="w-10 h-10 animate-pulse" /></div>
        ) : data.error && !data.items ? (
          <div className="card text-center space-y-2">
            <p>{data.error === 'not_configured' ? t('pub.notConfigured') : t('dl.error')}</p>
            {data.detail && <p className="text-xs text-bark/60 break-words">{data.detail}</p>}
            <button className="btn-ghost" onClick={load}>{t('common.tryAgain')}</button>
          </div>
        ) : !store ? (
          <div className="card text-center py-12"><Leaf className="w-16 h-16 mx-auto mb-3" /><h2 className="text-xl">{t('dl.noShops.title')}</h2><p className="text-sm text-bark/80">{t('dl.noShops.body')}</p></div>
        ) : (
          <>
            <div className="mb-4">
              <label htmlFor="q" className="sr-only">{t('dl.search.label')}</label>
              <div className="relative">
                <input id="q" type="search" className="input pr-20" placeholder={t('dl.search.ph')} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
                {q && <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-sm underline px-2 py-1" onClick={() => setQ('')}>{t('dl.search.clear')}</button>}
              </div>
            </div>

            {searching ? (
              hits.length ? (
                <>
                  <p className="text-sm text-bark/80 mb-3">{t('dl.search.results', { n: hits.length })}</p>
                  <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {hits.map((h) => {
                      const d = me && hasPoint(h) ? formatKm(distanceKm(me, h)) : null;
                      return (
                        <ItemCard key={`${h.shopId}-${h.id}`} d={h} t={t}
                          shop={<button className="text-xs underline text-left" onClick={() => { setShop(h.shopId); setQ(''); setTab('deals'); }}>{h.shopName}{h.shopCity ? ` · ${h.shopCity}` : ''}{d ? ` · ${d}` : ''}</button>} />
                      );
                    })}
                  </ul>
                </>
              ) : (
                <div className="card text-center py-10"><Leaf className="w-12 h-12 mx-auto mb-2" /><p>{t('dl.search.none', { q: dq })}</p></div>
              )
            ) : (
              <>
                <div className="flex gap-2 mb-3">
                  <button className={`tab ${tab === 'deals' ? 'tab-on' : ''}`} onClick={() => setTab('deals')}>{t('dl.tab.deals')} ({deals.length})</button>
                  <button className={`tab ${tab === 'all' ? 'tab-on' : ''}`} onClick={() => setTab('all')}>{t('dl.tab.all')} ({items.length})</button>
                </div>
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <div className="flex gap-2 overflow-x-auto -mx-1 px-1">
                    {['all', ...cats].map((c) => (
                      <button key={c} className={`tab shrink-0 ${cat === c ? 'tab-on' : ''}`} onClick={() => setCat(c)}>{c === 'all' ? t('dl.cat.all') : t(`cat.${c}`)}</button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-sm sm:ml-auto">
                    <span className="text-bark/70">{t('dl.sort.label')}</span>
                    <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                      {(['soon', 'low', 'disc', 'name'] as SortKey[]).map((k) => <option key={k} value={k}>{t(`dl.sort.${k}`)}</option>)}
                    </select>
                  </label>
                </div>
                {!shown.length ? (
                  <div className="card text-center py-12">
                    <Leaf className="w-16 h-16 mx-auto mb-3" />
                    <h2 className="text-xl">{tab === 'deals' ? t('dl.empty.deals.title') : t('dl.empty.all.title')}</h2>
                    <p className="text-sm text-bark/80">{tab === 'deals' ? t('dl.empty.deals.body', { n: items.length }) : t('dl.empty.all.body')}</p>
                    {tab === 'deals' && items.length > 0 && <button className="btn-ghost mt-4" onClick={() => { setTab('all'); setCat('all'); }}>{t('dl.tab.all')}</button>}
                  </div>
                ) : (
                  <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {shown.map((d) => <ItemCard key={d.id} d={d} t={t} />)}
                  </ul>
                )}
              </>
            )}
          </>
        )}
        {data?.updated && (
          <p className="text-xs text-bark/70 text-center mt-6 flex items-center justify-center gap-1.5">
            <i className={`w-2 h-2 rounded-full inline-block ${failed ? 'bg-mustard' : 'bg-moss animate-pulse'}`} />
            {failed ? t('im.stale') : t('im.live')} · {new Date(data.updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
          </p>
        )}
        <p className="text-xs text-bark/70 text-center mt-2">{t('dl.how')}</p>
      </section>
      <SiteFooter />
    </main>
  );
}

function ItemCard({ d, t, shop }: { d: Item; t: ReturnType<typeof useT>; shop?: React.ReactNode }) {
  return (
    <li className="card flex gap-3 items-center">
      {d.photo ? <img src={d.photo} alt="" className="w-16 h-16 rounded-xl object-cover" loading="lazy" /> :
        <div className="w-16 h-16 rounded-xl bg-cream grid place-items-center"><CategoryIcon category={d.category} className="w-11 h-11" /></div>}
      <div className="flex-1 min-w-0">
        <div className="font-medium leading-tight">{d.name}</div>
        <div className="text-xs text-bark/70">{[d.brand, d.pack].filter(Boolean).join(' · ')}</div>
        <div className="flex items-baseline gap-2 mt-1 flex-wrap">
          <span className="font-display text-xl">{inr(d.price)}</span>
          {d.discount > 0 && <><s className="text-xs text-bark/60">{inr(d.mrp)}</s><span className="chip bg-clay/15 text-clay">−{pct(d.discount)}</span></>}
        </div>
        <div className="text-xs text-bark/75 mt-0.5">
          {daysLabel(d.hoursLeft, t)} · {t('dl.left', { n: d.left })}
          {d.discount === 0 && <> · {d.dropsInDays > 0 ? t('dl.dropsIn', { n: d.dropsInDays }) : t('dl.dropsSoon')}</>}
        </div>
        {shop && <div className="mt-1">{shop}</div>}
      </div>
    </li>
  );
}

function Contact({ s, away, locate, locating, locMsg }: { s: Store; away: string | null; locate: () => void; locating: boolean; locMsg: string | null }) {
  const t = useT();
  const where = [s.address, s.city].filter(Boolean).join(', ');
  const tel = telHref(s.phone), wa = whatsappUrl(s.phone);
  const point = hasPoint(s);
  if (!s.phone && !where && !s.hours && !point) return null;
  return (
    <section className="bg-cream border-b border-sand" aria-label={t('dl.contact.title')}>
      <div className="max-w-4xl mx-auto px-4 py-4 grid md:grid-cols-[1fr_320px] gap-4 items-start text-sm">
        <div className="space-y-2 min-w-0">
          <div className="space-y-0.5">
            {where && <div><span className="text-bark/70">{t('dl.contact.where')}: </span>{where}{away && <span className="chip bg-sage/30 text-olive ml-2">{t('dl.dist', { d: away })}</span>}</div>}
            {s.hours && <div><span className="text-bark/70">{t('dl.contact.open')}: </span>{s.hours}</div>}
            {s.phone && <div><span className="text-bark/70">{t('dl.contact.phone')}: </span>{s.phone}</div>}
          </div>
          <div className="flex flex-wrap gap-2">
            {tel && <a href={tel} className="btn-primary">{t('dl.call')}</a>}
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost">{t('common.whatsapp')}</a>}
            {(point || where) && <a href={directionsUrl({ lat: s.lat, lng: s.lng, label: `${s.name} ${where}` })} target="_blank" rel="noreferrer" className="btn-ghost">{t('common.directions')}</a>}
            {point && !away && <button className="btn-ghost" onClick={locate} disabled={locating}>{locating ? t('dl.locating') : t('dl.locate')}</button>}
          </div>
          {locMsg && <p role="alert" className="text-xs text-rust">{locMsg}</p>}
        </div>
        {point && (
          <iframe title={t('dl.map')} src={osmEmbedUrl({ lat: s.lat!, lng: s.lng! })} className="w-full h-40 rounded-2xl border border-sand" loading="lazy" referrerPolicy="no-referrer" />
        )}
      </div>
    </section>
  );
}
