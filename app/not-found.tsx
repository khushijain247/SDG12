'use client';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { Leaf } from '@/components/Art';
import { useT } from '@/components/LangProvider';

export default function NotFound() {
  const t = useT();
  return (
    <main className="min-h-dvh flex flex-col">
      <SiteNav />
      <div className="flex-1 grid place-items-center px-4 py-16">
        <div className="card text-center max-w-md">
          <Leaf className="w-16 h-16 mx-auto mb-3" />
          <h1 className="text-2xl mb-1">{t('nf.title')}</h1>
          <p className="text-sm text-bark/80 mb-4">{t('nf.body')}</p>
          <Link href="/" className="btn-primary">{t('pub.home')}</Link>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
