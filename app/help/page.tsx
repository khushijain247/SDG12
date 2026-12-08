'use client';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { useT } from '@/components/LangProvider';

const STEPS = [1, 2, 3, 4, 5, 6];
const QA = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const LABELS: [string, string][] = [
  ['bg-sage/30 text-olive', 'fresh'], ['bg-mustard/25 text-[#8a6417]', 'soon'], ['bg-clay/15 text-clay', 'disc'], ['bg-rust text-cream', 'last'], ['bg-bark/15 text-bark', 'exp'],
];

export default function Help() {
  const t = useT();
  return (
    <main className="min-h-dvh flex flex-col">
      <SiteNav />
      <header className="bg-olive text-cream">
        <div className="max-w-3xl mx-auto px-4 py-8">
          <h1 className="text-3xl md:text-4xl">{t('hp.title')}</h1>
          <p className="opacity-90 mt-1">{t('hp.sub')}</p>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 py-6 space-y-8">
        <section>
          <h2 className="text-xl mb-3">{t('hp.start')}</h2>
          <ol className="space-y-3">
            {STEPS.map((i) => (
              <li key={i} className="card !p-4 flex gap-3">
                <span className="w-8 h-8 shrink-0 rounded-full bg-olive text-cream grid place-items-center font-medium">{i}</span>
                <div><div className="font-medium">{t(`hp.s${i}.t`)}</div><div className="text-sm text-bark/80">{t(`hp.s${i}.d`)}</div></div>
              </li>
            ))}
          </ol>
          <div className="mt-4"><Link href="/stock" className="btn-primary">{t('hp.open')}</Link></div>
        </section>

        <section>
          <h2 className="text-xl mb-3">{t('hp.labels')}</h2>
          <div className="card !p-4 text-sm space-y-2">
            {LABELS.map(([cls, k]) => <p key={k}><span className={`chip ${cls} mr-2`}>{t(`st.${k === 'fresh' ? 'Fresh' : k === 'soon' ? 'Watch' : k === 'disc' ? 'Markdown' : k === 'last' ? 'Critical' : 'Expired'}`)}</span>{t(`hp.l.${k}`)}</p>)}
          </div>
        </section>

        <section>
          <h2 className="text-xl mb-3">{t('hp.qa')}</h2>
          <div className="space-y-2">
            {QA.map((i) => (
              <details key={i} className="card !p-4 group">
                <summary className="cursor-pointer font-medium list-none flex justify-between gap-3">{t(`hp.q${i}`)}<span className="text-bark/60 group-open:rotate-45 transition">+</span></summary>
                <p className="text-sm text-bark/85 mt-2">{t(`hp.a${i}`)}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
      <div className="flex-1" />
      <SiteFooter />
    </main>
  );
}
