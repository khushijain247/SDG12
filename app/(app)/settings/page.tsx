'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { CATEGORIES, type SettingRow } from '@/lib/pricing';
import { CategoryIcon } from '@/components/Art';
import { PageTitle } from '@/components/ui';

export default function SettingsPage() {
  const { member, store, settings, storeSettings, reload, session, loading } = useStore();
  const owner = member.role === 'owner';
  const [name, setName] = useState(store?.name ?? '');
  const [city, setCity] = useState(store?.city ?? '');
  const [rows, setRows] = useState<SettingRow[]>(settings);
  const [pFull, setPFull] = useState(String(storeSettings.p_full));
  const [efSource, setEfSource] = useState(storeSettings.ef_source);
  const [invites, setInvites] = useState<string[]>([]);
  const [team, setTeam] = useState<{ email: string; role: string }[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  // Don't overwrite what the owner is typing when a live update arrives; sync only while the form is untouched.
  const dirty = useRef(false);
  const touch = () => { dirty.current = true; };
  useEffect(() => { if (!dirty.current) setRows(settings); }, [settings]);
  useEffect(() => {
    if (dirty.current) return;
    setName(store?.name ?? ''); setCity(store?.city ?? '');
    setPFull(String(storeSettings.p_full)); setEfSource(storeSettings.ef_source);
  }, [store, storeSettings]);
  useEffect(() => {
    const sb = supabase();
    sb.from('members').select('email,role').then(({ data }) => setTeam((data ?? []) as any));
    if (owner) sb.from('staff_invites').select('email').then(({ data }) => setInvites((data ?? []).map((d) => d.email)));
  }, [owner]);

  const upd = (cat: string, k: keyof SettingRow, v: string) => {
    touch();
    setRows((rs) => rs.map((r) => (r.category === cat ? { ...r, [k]: v === '' ? null : +v } : r)));
  };

  async function save() {
    setMsg(null);
    const sb = supabase();
    const bad = rows.find((r) => !(r.t_days > 0) || !(r.d_max >= 0 && r.d_max <= 0.9) || !(r.k > 0) || !(r.delta > 0 && r.delta <= 1));
    if (bad) { setMsg(`Check the values for ${bad.category}.`); return; }
    if (!(+pFull >= 0 && +pFull <= 1) || pFull.trim() === '') { setMsg('p_full must be a number between 0 and 1.'); return; }
    const results = await Promise.all([
      sb.from('stores').update({ name, city }).eq('id', store!.id),
      sb.from('store_settings').update({ p_full: +pFull, ef_source: efSource }).eq('store_id', store!.id),
      ...rows.map((r) => sb.from('category_settings').update({ t_days: r.t_days, d_max: r.d_max, k: r.k, delta: r.delta, ef_kgco2e_per_kg: r.ef_kgco2e_per_kg }).eq('store_id', store!.id).eq('category', r.category)),
    ]);
    const err = results.find((r) => r.error)?.error;
    setMsg(err ? err.message : 'Saved. Prices updated.');
    if (!err) dirty.current = false;
    reload();
  }

  async function invite() {
    const e = newEmail.trim().toLowerCase();
    if (!e) return;
    const { error } = await supabase().from('staff_invites').insert({ store_id: store!.id, email: e });
    if (error) setMsg(error.message); else { setInvites([...invites, e]); setNewEmail(''); }
  }
  async function uninvite(e: string) {
    await supabase().from('staff_invites').delete().eq('email', e).eq('store_id', store!.id);
    setInvites(invites.filter((x) => x !== e));
  }

  const sorted = CATEGORIES.map((c) => rows.find((r) => r.category === c)).filter(Boolean) as SettingRow[];

  if (loading) return <div className="grid place-items-center py-20 text-bark/70 text-sm">Loading settings…</div>;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <PageTitle title="Settings" sub={owner ? 'Owner' : 'View only: ask the owner to change these'} />

      <section className="card grid sm:grid-cols-2 gap-3">
        <div><label className="label">Store name</label><input className="input" disabled={!owner} value={name} onChange={(e) => { touch(); setName(e.target.value); }} /></div>
        <div><label className="label">City</label><input className="input" disabled={!owner} value={city ?? ''} onChange={(e) => { touch(); setCity(e.target.value); }} /></div>
      </section>

      <section className="card">
        <h2 className="text-lg mb-1">Markdown rules by category</h2>
        <p className="text-xs text-bark/70 mb-3">T = days before expiry that discounting starts · d_max = max discount (0.4 = 40%) · k = steepness · δ = cap vs a fresher batch · EF = kg CO₂e per kg of food</p>
        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-sm min-w-[560px]">
            <thead className="text-xs text-bark/75 text-left"><tr><th className="py-2">Category</th><th>T</th><th>d_max</th><th>k</th><th>δ</th><th>EF</th></tr></thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.category} className="border-t border-sand">
                  <td className="py-2 pr-2"><div className="flex items-center gap-2"><CategoryIcon category={r.category} className="w-6 h-6" />{r.category}</div></td>
                  {(['t_days', 'd_max', 'k', 'delta', 'ef_kgco2e_per_kg'] as const).map((k) => (
                    <td key={k} className="pr-2"><input className="input !py-1.5 !px-2 w-20" inputMode="decimal" disabled={!owner} value={r[k] ?? ''} onChange={(e) => upd(r.category, k, e.target.value)} placeholder={k === 'ef_kgco2e_per_kg' ? 'not set' : ''} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card grid sm:grid-cols-3 gap-3">
        <div>
          <label className="label">p_full</label>
          <input className="input" inputMode="decimal" disabled={!owner} value={pFull} onChange={(e) => { touch(); setPFull(e.target.value); }} />
          <p className="text-xs text-bark/70 mt-1">Share of discounted sales you think would have sold at full price anyway (0–1).</p>
        </div>
        <div className="sm:col-span-2">
          <label className="label">Emission factor source</label>
          <input className="input" disabled={!owner} value={efSource} onChange={(e) => { touch(); setEfSource(e.target.value); }} placeholder="e.g. WRAP 2023, Table 4" />
          <p className="text-xs text-bark/70 mt-1">Printed on every impact report. Use published figures (WRAP, FAO) and name the year.</p>
        </div>
      </section>

      {owner && (
        <div className="flex items-center gap-3">
          <button className="btn-primary" onClick={save}>Save settings</button>
          {msg && <span className="text-sm">{msg}</span>}
        </div>
      )}

      <section className="card">
        <h2 className="text-lg mb-3">Staff</h2>
        <ul className="text-sm space-y-1 mb-3">
          {team.map((t) => <li key={t.email} className="flex justify-between"><span>{t.email}</span><span className="chip bg-sand capitalize">{t.role}</span></li>)}
          {invites.filter((i) => !team.some((t) => t.email?.toLowerCase() === i)).map((i) => (
            <li key={i} className="flex justify-between items-center"><span className="text-bark/70">{i} · invited</span>
              <button className="text-xs underline" onClick={() => uninvite(i)}>Remove</button></li>
          ))}
        </ul>
        {owner && (
          <div className="flex gap-2">
            <input className="input" type="email" placeholder="staff@email.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <button className="btn-ghost shrink-0" onClick={invite}>Invite</button>
          </div>
        )}
        <p className="text-xs text-bark/70 mt-2">Invited staff sign up with that email on this site. They can scan, log stock and see prices.</p>
      </section>

      <div className="flex justify-between items-center text-sm text-bark/80">
        <span>{session.user.email}</span>
        <button className="btn-ghost" onClick={() => supabase().auth.signOut()}>Sign out</button>
      </div>
    </div>
  );
}
