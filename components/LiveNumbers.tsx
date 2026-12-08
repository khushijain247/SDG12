'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useT } from './LangProvider';
import { usePolling } from '@/lib/usePolling';
import type { ImpactPayload } from '@/lib/impactData';

// Real numbers from the public shops, shown on the home page. Hidden until there is something to show.
export default function LiveNumbers() {
  const t = useT();
  const [all, setAll] = useState<{ items: number; kg: number; money: number } | null>(null);
  usePolling(async () => {
    try {
      const j: { payload?: ImpactPayload | null } = await (await fetch('/api/impact', { cache: 'no-store' })).json();
      const a = j.payload?.periods.all;
      if (!a) return;
      const donated = Object.values(a.byCategory).reduce((s, c) => s + c.donatedUnits, 0);
      const items = a.R + donated;
      setAll(items > 0 || a.W > 0 ? { items, kg: a.W, money: a.M } : null);
    } catch { /* keep showing the last numbers */ }
  }, 30_000);
  if (!all) return null;
  const kg = (n: number) => `${n >= 100 ? Math.round(n) : Math.round(n * 10) / 10} kg`;
  const tiles = [
    { v: Math.round(all.items).toLocaleString('en-IN'), l: t('hm.live.items') },
    { v: kg(all.kg), l: t('hm.live.kg') },
    { v: '₹' + Math.round(all.money).toLocaleString('en-IN'), l: t('hm.live.money') },
  ];
  return (
    <section className="max-w-5xl mx-auto px-4 py-8" aria-label={t('hm.live')}>
      <h2 className="text-xl mb-3">{t('hm.live')}</h2>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((x) => (
          <div key={x.l} className="card text-center !p-3"><div className="font-display text-2xl md:text-3xl">{x.v}</div><div className="text-xs md:text-sm text-bark/80">{x.l}</div></div>
        ))}
      </div>
      <p className="text-sm mt-3"><Link href="/impact" className="underline">{t('hm.live.more')}</Link></p>
    </section>
  );
}
