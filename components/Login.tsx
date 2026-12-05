'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Basket } from './Art';

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabase();
    const { data, error } = mode === 'in'
      ? await sb.auth.signInWithPassword({ email, password })
      : await sb.auth.signUp({ email, password });
    if (error) setMsg(error.message);
    else if (mode === 'up' && !data.session) setMsg('Check your email to confirm, then sign in.');
    setBusy(false);
  }

  return (
    <main className="min-h-dvh grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="text-sm text-bark underline">← Back to home</Link>
        <Basket className="w-48 mx-auto mb-4" />
        <h1 className="text-3xl text-center mb-1">Save Food</h1>
        <p className="text-center text-bark/80 mb-6">Sell food, not waste.</p>
        <form onSubmit={submit} className="card space-y-3">
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
          </div>
          {msg && <p className="text-sm text-rust">{msg}</p>}
          <button className="btn-primary w-full" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
          <button type="button" className="text-sm text-bark underline w-full" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
            {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
          </button>
        </form>
        <p className="text-xs text-bark/70 text-center mt-4">The first account becomes the store owner. Staff need an invite from the owner.</p>
      </div>
    </main>
  );
}
