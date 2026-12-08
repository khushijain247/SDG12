'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isConfigured, supabase } from '@/lib/supabase';
import { Leaf } from '@/components/Art';
import { LangSwitch, useT } from '@/components/LangProvider';

const LINKS = [
  { href: '/', key: 'pub.home' },
  { href: '/deals', key: 'pub.deals' },
  { href: '/impact', key: 'pub.impact' },
  { href: '/#how', key: 'pub.how' },
  { href: '/help', key: 'pub.help' },
];

/** Navigation bar for the public pages (home, deals, 404). The signed-in app has its own bar. */
export default function SiteNav() {
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => { setOpen(false); }, [path]);

  useEffect(() => {
    if (!isConfigured()) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSignedIn(!!s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const active = (href: string) => (href === '/' ? path === '/' : href.startsWith('/#') ? false : path.startsWith(href));
  const cta = signedIn ? t('pub.dash') : t('pub.staff');

  return (
    <header className="no-print sticky top-0 z-30 bg-paper/90 backdrop-blur border-b border-sand">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-3">
        <Link href="/" className="flex items-center gap-2" aria-label="Save Food home">
          <Leaf className="w-7 h-7" />
          <span className="font-display text-lg leading-none">Save Food</span>
        </Link>

        <nav className="hidden md:flex gap-1 ml-6" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={active(l.href) ? 'page' : undefined}
              className={`px-3 py-1.5 rounded-full text-sm ${active(l.href) ? 'bg-olive text-cream' : 'text-bark hover:bg-sand'}`}>
              {t(l.key)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <LangSwitch />
          <Link href="/stock" className="btn-primary !py-1.5 hidden sm:inline-flex">{cta}</Link>
          <button className="md:hidden p-2 rounded-full hover:bg-sand text-bark" aria-label={t('pub.menu')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <nav className="md:hidden border-t border-sand bg-paper px-4 py-2 flex flex-col" aria-label="Mobile">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={`py-3 border-b border-sand/70 last:border-0 ${active(l.href) ? 'text-olive font-medium' : 'text-bark'}`}>
              {t(l.key)}
            </Link>
          ))}
          <Link href="/stock" className="py-3 text-olive font-medium">{cta}</Link>
        </nav>
      )}
    </header>
  );
}
