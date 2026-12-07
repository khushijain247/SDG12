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
import { LangSwitch, useLang, type Key } from '@/lib/i18n';
const NAV: { 
    href: string; label: string; key: Key; icon: string
 }[] = [
{ href: '/scan', 
label: 'Scan', 
key: 'nav.scan', 
icon: 'M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M7 9v6M10 9v6M13 9v6M16 9v6'
 },
{ href: '/stock', 
label: 'Stock', 
key: 'nav.stock', 
icon: 'M4 7l8-4 8 4-8 4-8-4zM4 7v10l8 4 8-4V7M12 11v10' 
},
{ href: '/prices',
 label: 'Prices', 
 key: 'nav.prices', 
 icon: 'M3 12l9-9h8v8l-9 9-8-8zM15.5 8.5h.01'
 },
{ href: '/report', 
    label: 'Report', 
    key: 'nav.report', 
    icon: 'M5 20C5 12 10 6 20 4C19 14 13 19 5 20ZM5 20C8 16 11 13 15 10'
 },
{ href: '/donations', 
    label: 'Donate', 
    key: 'nav.donate', 
    icon: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z' 
},
];
function Icon({ d }: { d: string }) {
return <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}
const SETTINGS: { href: string; label: string; key: Key } = { href: '/settings', label: 'Settings', key: 'nav.settings' };
function Shell({ children }: { children: React.ReactNode }) {
const path = usePathname();
const { store, member, priced, live, error, reload, session, online, pending, uploadNow, notice, dismissNotice, needsUpdate } = useStore();
const { t } = useLang();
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
<LangSwitch />
<span className="flex items-center gap-1.5 text-xs text-bark/70" title={live ? 'Live: changes from other devices appear instantly' : 'Reconnecting… refreshing every 30 s'}>
<i className={`w-2 h-2 rounded-full inline-block ${
    live ? 'bg-moss animate-pulse' : 'bg-mustard'}`} 
/>
<span className="hidden sm:inline">{live ? 'Live' : 'Syncing'}</span>
</span>
{alerts > 0 && <Link href="/stock?f=urgent" className="chip bg-rust text-cream">{alerts} need action</Link>}
<Link href="/help" className="h-9 px-3 rounded-full bg-cream border border-sand text-sm text-bark grid
place-items-center hover:bg-sand" aria-label="Help: how this works">
<span className="hidden sm:inline">How this works</span><span className="sm:hidden font-medium">?</span>
</Link>
<div className="relative">
<button className="w-9 h-9 rounded-full bg-sand text-bark font-medium grid place-items-center hover:bg-sage/40" aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
{initial}
</button>
{menu && (
<>
<div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
<div className="absolute right-0 mt-2 w-56 z-40 bg-paper border border-sand rounded-2xl shadow-lg
py-1 overflow-hidden">
<div className="px-4 py-2 text-xs text-bark/70 border-b border-sand truncate">{session.user.email} · <span className="capitalize">{member.role}</span></div>
<Link href="/settings" className={item}>Settings</Link>
<Link href="/help" className={item}>Help: how this works</Link>
<Link href="/" className={item}>Home page</Link>
<a href="/deals" target="_blank" rel="noreferrer" className={item}>Public deals page ↗</a>
<button className={`${item} border-t border-sand text-rust`} onClick={() => supabase().auth.signOut()}>Sign out</button>
</div>
</>
)}
</div>
</div>
</div>
{!online && (
<div role="status" className="bg-mustard/25 text-[#6b4d0f] text-sm px-4 py-2 text-center">
No internet. You can keep working: sales are saved on this phone and uploaded automatically when you’re
back online.
</div>
)}
{online && pending > 0 && (
<div role="status" className="bg-sage/30 text-olive text-sm px-4 py-2 text-center">
{pending} saved sale{pending === 1 ? '' : 's'} waiting to upload. <button className="underline" onClick={() => uploadNow()}>Upload now</button>
</div>
)}
{online && error && (
<div className="bg-rust/10 text-rust text-sm px-4 py-2 text-center">
Couldn’t refresh your data. {error} <button className="underline" onClick={() => reload()}>Try again</button>
</div>
)}
{notice && (
<div role="alert" className="bg-rust/10 text-rust text-sm px-4 py-2 text-center">
{notice} <button className="underline" onClick={dismissNotice}>OK</button>
</div>
)}
{needsUpdate && member.role === 'owner' && (
<div className="bg-mustard/25 text-[#6b4d0f] text-sm px-4 py-2 text-center">
One-time update needed: open Supabase → SQL Editor and run <code>supabase/migration-friendly.sql</code>
and then <code>supabase/migration-v3.sql</code> to switch on Undo, shop location, donation contacts and co-owners.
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
const [copied, setCopied] = useState(false);
const [checking, setChecking] = useState(false);
async function copy() {
try { await navigator.clipboard.writeText(email); setCopied(true); setTimeout(() => setCopied(false), 2500); }
catch { /* ignore */ }
}
return (
<main className="max-w-md mx-auto p-4 mt-6 space-y-4">
<div className="card space-y-3">
<h1 className="text-xl">You’re signed in, but not added to a store yet</h1>
<p className="text-sm">Your account <b>{email}</b> was created. To use the shop’s stock and prices, the <b>
store owner</b> has to add you first.</p>
<ol className="text-sm space-y-2 list-decimal pl-5">
<li>Send your email address to the store owner.
<div><button className="btn-ghost mt-1" onClick={copy}>{copied ? 'Copied ✓' : 'Copy my email'}</button>
</div>
</li>
<li>Ask them to open <b>Settings → Team</b> and add it under “Invite staff”.</li>
<li>Then tap “Check again” below. You don’t need to sign up again.</li>
</ol>
<button className="btn-primary w-full" disabled={checking} onClick={() => { setChecking(true); window.location.reload(); }}>{checking ? 'Checking…' : 'Check again'}</button>
<button className="btn-ghost w-full" onClick={() => supabase().auth.signOut()}>Sign out</button>
<p className="text-xs text-bark/70">
Are you the owner? Use the very first account created for this store.{' '}
<Link href="/help" className="underline">Read the help page</Link>.</p>
</div>
{dbError && (
<details className="text-xs text-bark/70 px-1">
<summary className="cursor-pointer">Technical details (for whoever set up the app)</summary>
<p className="mt-1 break-words">{friendlyError(dbError)}</p>
<p className="mt-1 break-words">Original message: {dbError}</p>
</details>
)}
</main>
);
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<
    Session | null | undefined
  >(undefined);

  const [member, setMember] = useState<
    Member | null | undefined
  >(undefined);

  const [memberErr, setMemberErr] = useState<
    string | null
  >(null);

  const [memberUserId, setMemberUserId] = useState<
    string | null
  >(null);

  const [authError, setAuthError] = useState<
    string | null
  >(null);

  const userId = session?.user.id;

  // Authentication
  useEffect(() => {
    if (!isConfigured()) return;

    const sb = supabase();
    let active = true;
    let authChanged = false;

    sb.auth.getSession()
      .then(({ data, error }) => {
        if (!active || authChanged) return;

        if (error) {
          setAuthError(error.message);
          setSession(null);
          return;
        }

        setSession(data.session);
      })
      .catch((error) => {
        if (!active || authChanged) return;
        setAuthError(String(error));
        setSession(null);
      });

    const { data: sub } = sb.auth.onAuthStateChange(
      (_event, newSession) => {
        if (!active) return;
        authChanged = true;
        setAuthError(null);
        setSession(newSession);
      }
    );

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Fetch store membership
  useEffect(() => {
    let cancelled = false;

    setMemberErr(null);
    setMemberUserId(null);

    if (!userId) {
      setMember(undefined);
      return;
    }

    const currentUserId = userId;
    setMember(undefined);

    async function loadMember() {
      try {
        const sb = supabase();

        const getMember = () =>
          sb
            .from('members')
            .select('*')
            .eq('user_id', currentUserId)
            .maybeSingle();

        const first = await getMember();

        if (first.error) {
          throw first.error;
        }

        let data = first.data;

        if (!data) {
          const { data: ok, error: rpcErr } =
            await sb.rpc('claim_invite');

          if (rpcErr) {
            throw rpcErr;
          }

          if (ok) {
            const again = await getMember();

            if (again.error) {
              throw again.error;
            }

            data = again.data;
          }
        }

        if (!cancelled) {
          setMember(data as Member | null);
          setMemberUserId(currentUserId);
        }
      } catch (error) {
        if (!cancelled) {
          const message =
            error &&
            typeof error === 'object' &&
            'message' in error
              ? String(error.message)
              : String(error);

          setMemberErr(message);
          setMember(null);
          setMemberUserId(currentUserId);
        }
      }
    }

    loadMember();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Supabase configuration check
  if (!isConfigured()) {
    return (
      <main className="max-w-md mx-auto p-6 card mt-10">
        <h1 className="text-xl mb-2">
          Almost there
        </h1>

        <p className="text-sm">
          Add <code>NEXT_PUBLIC_SUPABASE_URL</code>
          {' '}and{' '}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>
          {' '}in Vercel → Settings → Environment
          Variables, then redeploy.
        </p>
      </main>
    );
  }

  // Loading state
  if (
    session === undefined ||
    (session &&
      (member === undefined ||
        memberUserId !== userId))
  ) {
    return (
      <div
        className="min-h-dvh grid place-items-center"
        role="status"
        aria-label="Loading"
      >
        <Leaf className="w-12 h-12 animate-pulse" />
      </div>
    );
  }

  // Authentication error
  if (authError) {
    return (
      <main className="max-w-md mx-auto p-6 card mt-10">
        <h1 className="text-xl mb-2">
          Unable to sign in
        </h1>

        <p className="text-sm text-rust">
          {friendlyError(authError)}
        </p>

        <button
          className="btn-primary w-full mt-4"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
      </main>
    );
  }

  // Not logged in
  if (!session) {
    return <Login />;
  }

  // Membership database error
  if (memberErr) {
    return (
      <main className="max-w-md mx-auto p-6 card mt-10">
        <h1 className="text-xl mb-2">
          Unable to load your store
        </h1>

        <p className="text-sm text-rust">
          {friendlyError(memberErr)}
        </p>

        <button
          className="btn-primary w-full mt-4"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>

        <button
          className="btn-ghost w-full mt-2"
          onClick={() => supabase().auth.signOut()}
        >
          Sign out
        </button>
      </main>
    );
  }

  // Logged in but not a store member
  if (!member) {
    return (
      <NoAccess
        email={session.user.email ?? ''}
        dbError={memberErr}
      />
    );
  }

  // Main application
  return (
    <StoreProvider
      key={session.user.id}
      session={session}
      member={member}
      >
      <Shell>{children}</Shell>
    </StoreProvider>
  );
}
