'use client';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import ImpactView from '@/components/ImpactView';
import { useT } from '@/components/LangProvider';
import { usePolling } from '@/lib/usePolling';
import type { ImpactPayload } from '@/lib/impactData';

type Api = { allShops?: { id: string; name: string; city: string | null }[]; selected?: string; payload?: ImpactPayload | null; error?: string; detail?: string };

export default function PublicImpactPage() {
  const t = useT();
  const [api, setApi] = useState<Api | null>(null);
  const [failed, setFailed] = useState(false);
  const [shop, setShop] = useState('all');

  const load = useCallback(async () => {
    try {
      const j: Api = await (await fetch(`/api/impact?shop=${encodeURIComponent(shop)}`, { cache: 'no-store' })).json();
      setApi((prev) => (j.error && prev?.payload ? prev : j));
      setFailed(!!j.error);
    } catch {
      setApi((prev) => prev ?? { error: 'network' });
      setFailed(true);
    }
  }, [shop]);

  // refresh every 15 s, when the tab is shown again, and when the internet returns
  usePolling(load, 15_000, [shop]);

  const shops = api?.allShops ?? [];
  const title = api?.payload && api.payload.shops.length === 1
    ? `${api.payload.shops[0].name}${api.payload.shops[0].city ? `, ${api.payload.shops[0].city}` : ''}`
    : t('im.shop.all');

  const toolbar = shops.length > 1 && (
    <div className="flex items-center gap-2 mb-4">
      <label htmlFor="shop" className="text-sm text-bark/80">{t('im.shop.label')}</label>
      <select id="shop" className="input !w-auto" value={shop} onChange={(e) => setShop(e.target.value)}>
        <option value="all">{t('im.shop.all')}</option>
        {shops.map((s) => <option key={s.id} value={s.id}>{s.name}{s.city ? ` · ${s.city}` : ''}</option>)}
      </select>
    </div>
  );

  return (
    <main className="min-h-dvh flex flex-col">
      <SiteNav />
      <header className="bg-olive text-cream">
        <div className="max-w-5xl mx-auto px-4 py-8">
          <p className="text-sm opacity-80">{t('im.hero.kicker')}</p>
          <h1 className="text-3xl md:text-4xl">{t('im.hero.title')}</h1>
          <p className="opacity-90 mt-1">{api?.payload ? title : t('im.hero.sub')}</p>
        </div>
      </header>
      <div className="max-w-5xl w-full mx-auto px-4 py-6 flex-1">
        {api && !api.payload && !api.error ? (
          <div className="card text-center py-12"><h2 className="text-xl">{t('im.empty.title')}</h2><p className="text-sm text-bark/80">{t('im.empty.body')}</p></div>
        ) : (
          <ImpactView
            mode="public" data={api?.payload ?? null} failed={failed} onRetry={load} toolbar={toolbar}
            error={api?.error ? (api.error === 'not_configured' ? t('pub.notConfigured') : t('im.error')) : null}
          />
        )}
        <div className="text-center mt-6"><Link href="/deals" className="btn-ghost">{t('im.deals')}</Link></div>
      </div>
      <SiteFooter />
    </main>
  );
}
