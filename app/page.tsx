'use client';
import Link from 'next/link';
import { Basket, Carrot, Milk, Tomato } from '@/components/Art';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import LiveNumbers from '@/components/LiveNumbers';
import { useT } from '@/components/LangProvider';

const FAQ = ['q1', 'q3', 'q4', 'q7', 'q8'];

export default function Home() {
  const t = useT();
  const steps = [
    { art: <Carrot className="w-10 h-10" />, n: '1', k: 'h1' },
    { art: <Milk className="w-10 h-10" />, n: '2', k: 'h2' },
    { art: <Tomato className="w-10 h-10" />, n: '3', k: 'h3' },
  ];
  return (
    <main className="min-h-dvh flex flex-col">
      <SiteNav />

      <section className="max-w-5xl w-full mx-auto px-4 grid md:grid-cols-2 gap-8 items-center py-8 md:py-14">
        <div>
          <p className="text-moss uppercase tracking-widest text-xs mb-3">{t('hm.kicker')}</p>
          <h1 className="text-4xl md:text-6xl leading-[1.05]">{t('hm.title1')}<br />{t('hm.title2')}</h1>
          <p className="mt-4 text-lg text-bark/85 max-w-md">{t('hm.sub')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/stock" className="btn-primary px-6 py-3 text-base">{t('hm.cta.staff')}</Link>
            <Link href="/deals" className="btn-ghost px-6 py-3 text-base">{t('hm.cta.deals')}</Link>
          </div>
        </div>
        <div className="relative">
          <div className="absolute inset-6 rounded-full bg-sand/70 blur-2xl" />
          <Basket className="relative w-full max-w-xs md:max-w-md mx-auto" />
        </div>
      </section>

      <section id="how" className="bg-cream border-t border-sand scroll-mt-14">
        <div className="max-w-5xl mx-auto px-4 py-10">
          <h2 className="text-2xl mb-5">{t('hm.how')}</h2>
          <div className="grid sm:grid-cols-3 gap-6">
            {steps.map((f) => (
              <div key={f.k} className="flex gap-3">
                {f.art}
                <div><h3 className="text-lg"><span className="text-moss">{f.n}.</span> {t(`hm.${f.k}.t`)}</h3><p className="text-sm text-bark/80">{t(`hm.${f.k}.d`)}</p></div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm"><Link href="/help" className="underline">{t('hm.guide')}</Link></p>
        </div>
      </section>

      <LiveNumbers />

      <section className="max-w-3xl w-full mx-auto px-4 py-8" aria-label={t('hm.faq')}>
        <h2 className="text-2xl mb-3">{t('hm.faq')}</h2>
        <div className="space-y-2">
          {FAQ.map((k) => (
            <details key={k} className="card !p-4 group">
              <summary className="cursor-pointer font-medium list-none flex justify-between gap-3">{t(`hp.${k}`)}<span className="text-bark/60 group-open:rotate-45 transition">+</span></summary>
              <p className="text-sm text-bark/85 mt-2">{t(`hp.a${k.slice(1)}`)}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="flex-1" />
      <SiteFooter />
    </main>
  );
}
