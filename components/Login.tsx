'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/messages';
import { Basket } from './Art';

type Mode = 'in' | 'up' | 'forgot';

export function PasswordField({ id, label, value, onChange, autoComplete, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} className="input pr-16" type={show ? 'text' : 'password'} required minLength={6} value={value}
          onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-sm text-bark underline px-2 py-1">
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {hint && <p className="text-xs text-bark/70 mt-1">{hint}</p>}
    </div>
  );
}

export default function Login() {
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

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
        else setMsg({ ok: true, text: 'If this email has an account, we’ve sent a link to choose a new password. Check your inbox and spam folder.' });
      } else if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) setMsg({ text: friendlyError(error), ok: false });
      } else {
        const { data, error } = await sb.auth.signUp({ email: cleanEmail, password });
        if (error) setMsg({ text: friendlyError(error), ok: false });
        else if (!data.session) setMsg({ ok: true, text: 'Almost done. We’ve emailed you a link. Open it to confirm, then come back and sign in.' });
      }
    } catch (err) {
      setMsg({ text: friendlyError(err), ok: false });
    }
    setBusy(false);
  }

  const title = mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create your account' : 'Reset your password';

  return (
    <main className="min-h-dvh grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="text-sm text-bark underline">← Back to home</Link>
        <Basket className="w-40 mx-auto mb-3" />
        <h1 className="text-3xl text-center mb-1">Save Food</h1>
        <p className="text-center text-bark/80 mb-5">Sell food, not waste.</p>
        <form onSubmit={submit} className="card space-y-3">
          <h2 className="text-lg">{title}</h2>
          {mode === 'forgot' && <p className="text-sm text-bark/80">Enter the email you signed up with. We’ll send you a link to choose a new password.</p>}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
          </div>
          {mode !== 'forgot' && (
            <PasswordField id="password" label="Password" value={password} onChange={setPassword}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              hint={mode === 'up' ? 'At least 6 characters.' : undefined} />
          )}
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm rounded-xl px-3 py-2 ${msg.ok ? 'bg-sage/25 text-olive' : 'bg-rust/10 text-rust'}`}>{msg.text}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}
          </button>
          {mode === 'in' && (
            <button type="button" className="text-sm text-bark underline w-full" onClick={() => switchTo('forgot')}>Forgot password?</button>
          )}
          <button type="button" className="text-sm text-bark underline w-full" onClick={() => switchTo(mode === 'in' ? 'up' : 'in')}>
            {mode === 'in' ? 'New here? Create an account' : mode === 'up' ? 'Already have an account? Sign in' : '← Back to sign in'}
          </button>
        </form>
        <div className="text-xs text-bark/75 text-center mt-4 space-y-1">
          <p><b>Store owner?</b> The first account created becomes the owner.</p>
          <p><b>Staff?</b> Use the same email your owner invited, then create your account.</p>
          <p><Link href="/help" className="underline">Need help?</Link></p>
        </div>
      </div>
    </main>
  );
}
