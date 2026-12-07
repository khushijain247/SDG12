'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

type All = { R: number; W: number; M: number } | null;

// Real numbers from the shop, shown on the home page. Hidden until there is something to show.
export default function LiveNumbers() {
  const [all, setAll] = useState<All>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/impact', { cache: 'no-store' }).then((r) => r.json()).then((j) => {
      const a = j?.periods?.all;
      if (alive && a && (a.R > 0 || a.W > 0)) setAll({ R: a.R, W: a.W, M: a.M });
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!all) return null;
  const kg = (n: number) => (n >= 100 ? `${Math.round(n)} kg` : `${Math.round(n * 10) / 10} kg`);
  const tiles = [
    { v: Math.round(all.R).toLocaleString('en-IN'), l: 'items sold instead of thrown away' },
    { v: kg(all.W), l: 'of food saved from the bin' },
    { v: '₹' + Math.round(all.M).toLocaleString('en-IN'), l: 'earned back from discounted sales' },
  ];
  return (
    <section className="max-w-5xl mx-auto px-4 py-8" aria-label="Our results so far">
      <h2 className="text-xl mb-3">What we’ve saved so far</h2>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((t) => (
          <div key={t.l} className="card text-center !p-3"><div className="font-display text-2xl md:text-3xl">{t.v}</div><div className="text-xs md:text-sm text-bark/80">{t.l}</div></div>
        ))}
      </div>
      <p className="text-sm mt-3"><Link href="/impact" className="underline">See the full numbers</Link></p>
    </section>
  );
}
