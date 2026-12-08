'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase } from '@/lib/supabase';
import Login from '@/components/Login';
import { StoreProvider, useStore, type Member } from '@/components/StoreContext';
import { Leaf } from '@/components/Art';
import { friendlyError } from '@/lib/messages';
import { LangSwitch, useT } from '@/components/LangProvider';

const NAV = [
  { href: '/scan', key: 'nav.scan', icon: 'M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M7 9v6M10 9v6M13 9v6M16 9v6' },
  { href: '/stock', key: 'nav.stock', icon: 'M4 7l8-4 8 4-8 4-8-4zM4 7v10l8 4 8-4V7M12 11v10' },
  { href: '/prices', key: 'nav.prices', icon: 'M3 12l9-9h8v8l-9 9-8-8zM15.5 8.5h.01' },
  { href: '/donate', key: 'nav.donate', icon: 'M12 21s-7-4.6-9.5-9A5.5 5.5 0 0112 6.2 5.5 5.5 0 0121.5 12c-2.5 4.4-9.5 9-9.5 9z' },
  { href: '/report', key: 'nav.report', icon: 'M5 20c0-8 5-14 15-16-1 10-7 15-15 16zM5 20c3-4 6-7 10-10' },
];

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

const SETTINGS = { href: '/settings', key: 'nav.settings' };

function Shell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const path = usePathname();
  const { store, member, priced, live, error, reload, session, online, pending, uploadNow, notice, dismissNotice, needsUpdate } = useStore();
  const [menu, setMenu] = useState(false);
  const alerts = priced.filter((b) => b.quantity > 0 && (b.status === 'Critical' || b.status === 'Expired')).length;
  const initial = (session.user.email ?? '?').charAt(0).toUpperCase();

  useEffect(() => { setMenu(false); }, [path]);

  const item = 'block w-full text-left px-4 py-2.5 text-sm text-bark hover:bg-sand';

  return (
    <div className="min-h-dvh pb-24 md:pb-8">
      <header className="no-print sticky top-0 z-20 bg-paper/90 backdrop-blur border-b border-sand">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-3">
          <Link href="/stock" className="flex items-center gap-2">
            <Leaf className="w-7 h-7" />
            <span className="font-display text-lg leading-none">{store?.name ?? 'Save Food'}</span>
          </Link>
          <nav className="hidden md:flex gap-1 ml-6" aria-label="Main">
            {[...NAV, SETTINGS].map((n) => (
              <Link key={n.href} href={n.href} aria-current={path.startsWith(n.href) ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-full text-sm ${path.startsWith(n.href) ? 'bg-olive text-cream' : 'text-bark hover:bg-sand'}`}>
                {t(n.key)}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs text-bark/70" title={live ? t('status.liveTip') : t('status.syncTip')}>
              <i className={`w-2 h-2 rounded-full inline-block ${live ? 'bg-moss animate-pulse' : 'bg-mustard'}`} />
              <span className="hidden sm:inline">{live ? t('status.live') : t('status.syncing')}</span>
            </span>
            {alerts > 0 && <Link href="/stock?f=urgent" className="chip bg-rust text-cream">{t('alerts.needAction', { n: alerts })}</Link>}
            <LangSwitch className="hidden sm:block" />
            <Link href="/help" className="h-9 px-3 rounded-full bg-cream border border-sand text-sm text-bark grid place-items-center hover:bg-sand" aria-label={t('menu.help')}>
              <span className="hidden sm:inline">{t('nav.howItWorks')}</span><span className="sm:hidden font-medium">?</span>
            </Link>
            <div className="relative">
              <button className="w-9 h-9 rounded-full bg-sand text-bark font-medium grid place-items-center hover:bg-sage/40" aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                {initial}
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                  <div className="absolute right-0 mt-2 w-56 z-40 bg-paper border border-sand rounded-2xl shadow-lg py-1 overflow-hidden">
                    <div className="px-4 py-2 text-xs text-bark/70 border-b border-sand truncate">{session.user.email} · <span className="capitalize">{member.role}</span></div>
                    <div className="px-4 py-2 sm:hidden border-b border-sand"><LangSwitch /></div>
                    <Link href="/settings" className={item}>{t('nav.settings')}</Link>
                    <Link href="/help" className={item}>{t('menu.help')}</Link>
                    <Link href="/" className={item}>{t('menu.home')}</Link>
                    <a href="/deals" target="_blank" rel="noreferrer" className={item}>{t('menu.deals')}</a>
                    <button className={`${item} border-t border-sand text-rust`} onClick={() => supabase().auth.signOut()}>{t('menu.signout')}</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        {!online && (
          <div role="status" className="bg-mustard/25 text-[#6b4d0f] text-sm px-4 py-2 text-center">
            {t('banner.offline')}
          </div>
        )}
        {online && pending > 0 && (
          <div role="status" className="bg-sage/30 text-olive text-sm px-4 py-2 text-center">
            {pending === 1 ? t('banner.pending.one') : t('banner.pending.many', { n: pending })} <button className="underline" onClick={() => uploadNow()}>{t('banner.uploadNow')}</button>
          </div>
        )}
        {online && error && (
          <div className="bg-rust/10 text-rust text-sm px-4 py-2 text-center">
            {t('banner.refreshFail')} {error} <button className="underline" onClick={() => reload()}>{t('common.tryAgain')}</button>
          </div>
        )}
        {notice && (
          <div role="alert" className="bg-rust/10 text-rust text-sm px-4 py-2 text-center">
            {notice} <button className="underline" onClick={dismissNotice}>{t('common.ok')}</button>
          </div>
        )}
        {needsUpdate && member.role === 'owner' && (
          <div className="bg-mustard/25 text-[#6b4d0f] text-sm px-4 py-2 text-center">
            {t('banner.update')}
          </div>
        )}
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5">{children}</main>

      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-20 bg-cream border-t border-sand grid grid-cols-5 pb-[env(safe-area-inset-bottom)]" aria-label="Main">
        {NAV.map((n) => {
          const on = path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${on ? 'text-olive font-medium' : 'text-bark/70'}`}>
              <Icon d={n.icon} />
              {t(n.key)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}


function NoAccess({ email, dbError }: { email: string; dbError: string | null }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startErr, setStartErr] = useState<string | null>(null);
  async function startShop() {
    setStarting(true); setStartErr(null);
    const { error } = await supabase().rpc('create_my_shop', { shop_name: 'My Store' });
    if (error) { setStartErr(friendlyError(error)); setStarting(false); } else window.location.reload();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(email); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* ignore */ }
  }
  return (
    <main className="max-w-md mx-auto p-4 mt-6 space-y-4">
      <div className="card space-y-3">
        <div className="flex justify-end"><LangSwitch /></div>
        <h1 className="text-xl">{t('noaccess.title')}</h1>
        <p className="text-sm">{t('noaccess.body', { email })}</p>
        <ol className="text-sm space-y-2 list-decimal pl-5">
          <li>{t('noaccess.s1')}
            <div><button className="btn-ghost mt-1" onClick={copy}>{copied ? t('noaccess.copied') : t('noaccess.copy')}</button></div>
          </li>
          <li>{t('noaccess.s2')}</li>
          <li>{t('noaccess.s3')}</li>
        </ol>
        <button className="btn-primary w-full" disabled={checking} onClick={() => { setChecking(true); window.location.reload(); }}>{checking ? t('noaccess.checking') : t('noaccess.check')}</button>
        <button className="btn-ghost w-full" disabled={starting} onClick={startShop}>{starting ? t('common.loading') : t('noaccess.startShop')}</button>
        {startErr && <p role="alert" className="text-xs text-rust">{startErr}</p>}
        <button className="btn-ghost w-full" onClick={() => supabase().auth.signOut()}>{t('menu.signout')}</button>
        <p className="text-xs text-bark/70">{t('noaccess.owner')} <Link href="/help" className="underline">{t('login.needHelp')}</Link></p>
      </div>
      {dbError && (
        <details className="text-xs text-bark/70 px-1">
          <summary className="cursor-pointer">{t('noaccess.tech')}</summary>
          <p className="mt-1 break-words">{friendlyError(dbError)}</p>
          <p className="mt-1 break-words">Original message: {dbError}</p>
        </details>
      )}
    </main>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [member, setMember] = useState<Member | null | undefined>(undefined);
  const [memberErr, setMemberErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured()) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setMember(session === null ? null : undefined); return; }
    (async () => {
      const sb = supabase();
      const get = () => sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle();
      const first = await get();
      let data = first.data;
      let err: string | null = first.error?.message ?? null;
      if (!data) {
        const { data: ok, error: rpcErr } = await sb.rpc('claim_invite');
        if (rpcErr) err = rpcErr.message;
        if (ok) { const again = await get(); data = again.data; err = again.error?.message ?? null; }
      }
      setMemberErr(err);
      setMember(data as Member | null);
    })();
  }, [session]);

  if (!isConfigured()) {
    return (
      <main className="max-w-md mx-auto p-6 card mt-10">
        <h1 className="text-xl mb-2">Almost there</h1>
        <p className="text-sm">Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Vercel → Settings → Environment Variables, then redeploy.</p>
      </main>
    );
  }
  if (session === undefined || (session && member === undefined)) {
    return <div className="min-h-dvh grid place-items-center"><Leaf className="w-12 h-12 animate-pulse" /></div>;
  }
  if (!session) return <Login />;
  if (!member) return <NoAccess email={session.user.email ?? ''} dbError={memberErr} />;
  return (
    <StoreProvider session={session} member={member}>
      <Shell>{children}</Shell>
    </StoreProvider>
  );
}
