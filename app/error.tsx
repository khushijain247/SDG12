'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useT } from '@/components/LangProvider';

// Shown instead of a blank screen if a page crashes. The person can retry without losing their place.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="min-h-dvh grid place-items-center px-4">
      <div className="card text-center max-w-md space-y-3">
        <h1 className="text-2xl">{t('err.page.title')}</h1>
        <p className="text-sm text-bark/80">{t('err.page.body')}</p>
        <div className="flex gap-2 justify-center">
          <button className="btn-primary" onClick={() => reset()}>{t('common.tryAgain')}</button>
          <Link href="/" className="btn-ghost">{t('pub.home')}</Link>
        </div>
      </div>
    </main>
  );
}
