'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase } from '@/lib/supabase';
import Login from '@/components/Login';
import { StoreProvider, useStore, type Member } from '@/components/StoreContext';
import { Leaf } from '@/components/Art';

const NAV = [
  { href: '/scan', label: 'Scan', icon: 'M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M7 9v6M10 9v6M13 9v6M16 9v6' },
  { href: '/stock', label: 'Stock', icon: 'M4 7l8-4 8 4-8 4-8-4zM4 7v10l8 4 8-4V7M12 11v10' },
  { href: '/prices', label: 'Prices', icon: 'M3 12l9-9h8v8l-9 9-8-8zM15.5 8.5h.01' },
  { href: '/report', label: 'Report', icon: 'M5 20c0-8 5-14 15-16-1 10-7 15-15 16zM5 20c3-4 6-7 10-10' },
];

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

const SETTINGS = { href: '/settings', label: 'Settings' };

function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { store, member, priced, live, error, reload, session } = useStore();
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
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs text-bark/70" title={live ? 'Live: changes from other devices appear instantly' : 'Reconnecting… refreshing every 30 s'}>
              <i className={`w-2 h-2 rounded-full inline-block ${live ? 'bg-moss animate-pulse' : 'bg-mustard'}`} />
              <span className="hidden sm:inline">{live ? 'Live' : 'Syncing'}</span>
            </span>
            {alerts > 0 && <Link href="/stock?f=urgent" className="chip bg-rust text-cream">{alerts} need action</Link>}
            <div className="relative">
              <button className="w-9 h-9 rounded-full bg-sand text-bark font-medium grid place-items-center hover:bg-sage/40" aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                {initial}
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                  <div className="absolute right-0 mt-2 w-56 z-40 bg-paper border border-sand rounded-2xl shadow-lg py-1 overflow-hidden">
                    <div className="px-4 py-2 text-xs text-bark/70 border-b border-sand truncate">{session.user.email} · <span className="capitalize">{member.role}</span></div>
                    <Link href="/settings" className={item}>Settings</Link>
                    <Link href="/" className={item}>Home page</Link>
                    <a href="/deals" target="_blank" rel="noreferrer" className={item}>Public deals page ↗</a>
                    <button className={`${item} border-t border-sand text-rust`} onClick={() => supabase().auth.signOut()}>Sign out</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        {error && (
          <div className="bg-rust/10 text-rust text-sm px-4 py-2 text-center">
            Couldn’t sync: {error}. <button className="underline" onClick={() => reload()}>Retry</button>
          </div>
        )}
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5">{children}</main>

      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-20 bg-cream border-t border-sand grid grid-cols-4 pb-[env(safe-area-inset-bottom)]" aria-label="Main">
        {NAV.map((n) => {
          const on = path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${on ? 'text-olive font-medium' : 'text-bark/70'}`}>
              <Icon d={n.icon} />
              {n.label}
            </Link>
          );
        })}
      </nav>
    </div>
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
  if (!member) {
    return (
      <main className="max-w-md mx-auto p-6 card mt-10 space-y-3">
        <h1 className="text-xl">No store access yet</h1>
        <p className="text-sm">Signed in as {session.user.email}. Ask the store owner to add this email under Settings → Staff, then refresh this page.</p>
        {memberErr && <p className="text-sm text-rust break-words"><b>Database error:</b> {memberErr}</p>}
        <p className="text-xs text-bark/70 break-all">User id: {session.user.id}<br />Supabase project: {(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace('https://', '')}</p>
        <button className="btn-primary" onClick={() => window.location.reload()}>Try again</button>
        <button className="btn-ghost" onClick={() => supabase().auth.signOut()}>Sign out</button>
      </main>
    );
  }
  return (
    <StoreProvider session={session} member={member}>
      <Shell>{children}</Shell>
    </StoreProvider>
  );
}
