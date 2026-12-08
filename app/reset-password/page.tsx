'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { isConfigured, supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/messages';
import { PasswordField } from '@/components/Login';
import { Basket } from '@/components/Art';
import { LangSwitch, useT } from '@/components/LangProvider';

// The link in the "reset password" email lands here. Supabase signs the person in temporarily
// so they are allowed to choose a new password.
export default function ResetPassword() {
  const t = useT();
  const [ready, setReady] = useState(false);
  const [waited, setWaited] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isConfigured()) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => { if (data.session) setReady(true); });
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => { if (event === 'PASSWORD_RECOVERY' || s) setReady(true); });
    const t = setTimeout(() => setWaited(true), 4000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw.length < 6) { setMsg(t('reset.short')); return; }
    if (pw !== pw2) { setMsg(t('reset.mismatch')); return; }
    setBusy(true);
    const { error } = await supabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg(friendlyError(error)); else setDone(true);
  }

  return (
    <main className="min-h-dvh grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Basket className="w-32 mx-auto mb-3" />
        <div className="flex justify-end mb-2"><LangSwitch /></div>
        <h1 className="text-2xl text-center mb-4">{t('reset.title')}</h1>
        <div className="card space-y-3">
          {done ? (
            <>
              <p className="text-sm bg-sage/25 text-olive rounded-xl px-3 py-2" role="status">{t('reset.done')}</p>
              <Link href="/stock" className="btn-primary w-full">{t('reset.open')}</Link>
            </>
          ) : !ready ? (
            waited ? (
              <>
                <p className="text-sm">{t('reset.expired')}</p>
                <Link href="/stock" className="btn-primary w-full">{t('reset.newLink')}</Link>
                <p className="text-xs text-bark/70">{t('reset.newLinkHint')}</p>
              </>
            ) : <p className="text-sm text-bark/80">{t('reset.checking')}</p>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <PasswordField id="pw" label={t('reset.newPw')} value={pw} onChange={setPw} autoComplete="new-password" hint={t('login.pwHint')} />
              <PasswordField id="pw2" label={t('reset.again')} value={pw2} onChange={setPw2} autoComplete="new-password" />
              {msg && <p role="alert" className="text-sm bg-rust/10 text-rust rounded-xl px-3 py-2">{msg}</p>}
              <button className="btn-primary w-full" disabled={busy}>{busy ? t('common.saving') : t('reset.save')}</button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
