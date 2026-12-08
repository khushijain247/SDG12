'use client';
import Link from 'next/link';
import { useT } from './LangProvider';

export default function SiteFooter() {
  const t = useT();
  return (
    <footer className="no-print border-t border-sand bg-cream mt-10">
      <div className="max-w-5xl mx-auto px-4 py-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-bark items-center">
        <span className="font-display text-base">Save Food</span>
        <Link href="/deals" className="underline">{t('pub.deals')}</Link>
        <Link href="/impact" className="underline">{t('pub.impact')}</Link>
        <Link href="/help" className="underline">{t('pub.help')}</Link>
        <Link href="/stock" className="underline">{t('pub.staff')}</Link>
        <span className="text-xs text-bark/70 sm:ml-auto">{t('footer.tag')}</span>
      </div>
    </footer>
  );
}
