'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/messages';
import { LangSwitch, useT } from './LangProvider';
import { Basket } from './Art';

type Mode = 'in' | 'up' | 'forgot';

export function PasswordField({ id, label, value, onChange, autoComplete, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string }) {
  const [show, setShow] = useState(false);
  const t = useT();
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} className="input pr-16" type={show ? 'text' : 'password'} required minLength={6} value={value}
          onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-sm text-bark underline px-2 py-1">
          {show ? t('login.hide') : t('login.show')}
        </button>
      </div>
      {hint && <p className="text-xs text-bark/70 mt-1">{hint}</p>}
    </div>
  );
}

export default function Login() {
  const t = useT();
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [intent, setIntent] = useState<'owner' | 'staff' | ''>('');

  function switchTo(m: Mode) { setMode(m); setMsg(null); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const sb = supabase();
      const cleanEmail = email.trim();
      if (mode === 'forgot') {
        const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) setMsg({ text: friendlyError(error), ok: false });
        else setMsg({ ok: true, text: t('login.sentReset') });
      } else if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) setMsg({ text: friendlyError(error), ok: false });
      } else {
        if (!intent) { setMsg({ text: t('login.intent.need'), ok: false }); setBusy(false); return; }
        const { data, error } = await sb.auth.signUp({ email: cleanEmail, password, options: { data: { intent } } });
        if (error) setMsg({ text: friendlyError(error), ok: false });
        else if (!data.session) setMsg({ ok: true, text: t('login.sentConfirm') });
      }
    } catch (err) {
      setMsg({ text: friendlyError(err), ok: false });
    }
    setBusy(false);
  }

  const title = mode === 'in' ? t('login.signin') : mode === 'up' ? t('login.create') : t('login.resetTitle');

  return (
    <main className="min-h-dvh grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-between"><Link href="/" className="text-sm text-bark underline">{t('login.back')}</Link><LangSwitch /></div>
        <Basket className="w-40 mx-auto mb-3" />
        <h1 className="text-3xl text-center mb-1">Save Food</h1>
        <p className="text-center text-bark/80 mb-5">{t('login.tagline')}</p>
        <form onSubmit={submit} className="card space-y-3">
          <h2 className="text-lg">{title}</h2>
          {mode === 'forgot' && <p className="text-sm text-bark/80">{t('login.resetIntro')}</p>}
          <div>
            <label className="label" htmlFor="email">{t('login.email')}</label>
            <input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
          </div>
          {mode === 'up' && (
            <fieldset className="space-y-2">
              <legend className="label">{t('login.intent.q')}</legend>
              {([['owner', 'login.intent.owner', 'login.intent.ownerHelp'], ['staff', 'login.intent.staff', 'login.intent.staffHelp']] as const).map(([v, label, help]) => (
                <label key={v} className={`flex gap-3 items-start rounded-xl border px-3 py-2 cursor-pointer ${intent === v ? 'border-olive bg-sage/20' : 'border-sand'}`}>
                  <input type="radio" name="intent" className="mt-1" checked={intent === v} onChange={() => setIntent(v)} />
                  <span><span className="block text-sm font-medium">{t(label)}</span><span className="block text-xs text-bark/70">{t(help)}</span></span>
                </label>
              ))}
            </fieldset>
          )}
          {mode !== 'forgot' && (
            <PasswordField id="password" label={t('login.password')} value={password} onChange={setPassword}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              hint={mode === 'up' ? t('login.pwHint') : undefined} />
          )}
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm rounded-xl px-3 py-2 ${msg.ok ? 'bg-sage/25 text-olive' : 'bg-rust/10 text-rust'}`}>{msg.text}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? t('login.wait') : mode === 'in' ? t('login.signin') : mode === 'up' ? t('login.btnCreate') : t('login.btnReset')}
          </button>
          {mode === 'in' && (
            <button type="button" className="text-sm text-bark underline w-full" onClick={() => switchTo('forgot')}>{t('login.forgot')}</button>
          )}
          <button type="button" className="text-sm text-bark underline w-full" onClick={() => switchTo(mode === 'in' ? 'up' : 'in')}>
            {mode === 'in' ? t('login.toCreate') : mode === 'up' ? t('login.toSignin') : t('login.toBack')}
          </button>
        </form>
        <div className="text-xs text-bark/75 text-center mt-4 space-y-1">
          <p>{t('login.ownerNote')}</p>
          <p>{t('login.staffNote')}</p>
          <p><Link href="/help" className="underline">{t('login.needHelp')}</Link></p>
        </div>
      </div>
    </main>
  );
}
