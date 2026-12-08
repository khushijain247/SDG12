'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { useT } from '@/components/LangProvider';
import { CATEGORIES, inr, pct, type CategoryParams, type SettingRow } from '@/lib/pricing';
import { previewPrices } from '@/lib/explain';
import { friendlyError } from '@/lib/messages';
import { geocode, getPosition, hasPoint, osmEmbedUrl } from '@/lib/geo';
import { fmtDate } from '@/lib/time';
import { CategoryIcon } from '@/components/Art';
import { PageTitle } from '@/components/ui';

// What the owner types (all as text, so half-typed numbers are fine)
type Draft = { t_days: string; d_pct: string; k: string; delta_pct: string; ef: string };
type Person = { user_id: string; email: string | null; role: 'owner' | 'staff'; created_at?: string };
type Invite = { email: string; role: 'owner' | 'staff' };

const SPEEDS = [1, 1.5, 2, 3];
const toDraft = (r: SettingRow): Draft => ({
  t_days: String(r.t_days), d_pct: String(Math.round(r.d_max * 1000) / 10), k: String(r.k),
  delta_pct: String(Math.round(r.delta * 1000) / 10), ef: r.ef_kgco2e_per_kg == null ? '' : String(r.ef_kgco2e_per_kg),
});
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const paramsOf = (d: Draft): CategoryParams => ({ t_days: num(d.t_days), d_max: num(d.d_pct) / 100, k: num(d.k), delta: num(d.delta_pct) / 100 });

export default function SettingsPage() {
  const t = useT();
  const { member, store, settings, storeSettings, reload, session, loading } = useStore();
  const owner = member.role === 'owner';
  const [shop, setShop] = useState({ name: '', city: '', phone: '', address: '', hours: '', listed: true });
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [pFull, setPFull] = useState('');
  const [efSource, setEfSource] = useState('');
  const [team, setTeam] = useState<Person[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'staff' | 'owner'>('staff');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [teamMsg, setTeamMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  // Don't overwrite what the owner is typing when a live update arrives; sync only while the form is untouched.
  const dirty = useRef(false);
  const touch = () => { dirty.current = true; setMsg(null); };
  useEffect(() => {
    if (dirty.current) return;
    setShop({ name: store?.name ?? '', city: store?.city ?? '', phone: store?.phone ?? '', address: store?.address ?? '', hours: store?.hours ?? '', listed: store?.listed !== false });
    setPoint(hasPoint(store) ? { lat: store!.lat as number, lng: store!.lng as number } : null);
    setDrafts(Object.fromEntries(settings.map((r) => [r.category, toDraft(r)])));
    setPFull(String(Math.round(storeSettings.p_full * 1000) / 10));
    setEfSource(storeSettings.ef_source);
  }, [store, settings, storeSettings]);

  const loadTeam = async () => {
    const sb = supabase();
    const m = await sb.from('members').select('user_id,email,role,created_at').order('created_at');
    setTeam((m.data ?? []) as Person[]);
    if (owner) {
      const i = await sb.from('staff_invites').select('email,role');
      // older databases have no role column: treat every invite as staff
      if (i.error) { const j = await sb.from('staff_invites').select('email'); setInvites((j.data ?? []).map((d: any) => ({ email: d.email, role: 'staff' as const }))); }
      else setInvites((i.data ?? []).map((d: any) => ({ email: d.email, role: d.role === 'owner' ? 'owner' : 'staff' })));
    }
  };
  useEffect(() => { loadTeam(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [owner]);

  const setField = (cat: string, k: keyof Draft, v: string) => { touch(); setDrafts((d) => ({ ...d, [cat]: { ...d[cat], [k]: v } })); };
  const setShopField = (k: keyof typeof shop, v: string | boolean) => { touch(); setShop((s) => ({ ...s, [k]: v })); };

  async function useHere() {
    setLocBusy(true); setLocMsg(null);
    try { setPoint(await getPosition()); touch(); setLocMsg(t('set.locSaved')); }
    catch (e: any) { setLocMsg(e?.message === 'denied' ? t('set.locDenied') : t('set.locFail')); }
    setLocBusy(false);
  }
  async function fromAddress() {
    setLocBusy(true); setLocMsg(null);
    try {
      const p = await geocode([shop.address, shop.city].filter(Boolean).join(', '));
      if (p) { setPoint(p); touch(); setLocMsg(t('set.locSaved')); } else setLocMsg(t('set.locNotFound'));
    } catch { setLocMsg(t('set.locFail')); }
    setLocBusy(false);
  }

  function check(): string | null {
    for (const c of CATEGORIES) {
      const d = drafts[c]; if (!d) continue;
      const p = paramsOf(d); const name = t(`cat.${c}`);
      if (!(p.t_days > 0)) return t('set.v.days', { c: name });
      if (!(p.d_max >= 0 && p.d_max <= 0.9)) return t('set.v.max', { c: name });
      if (!(p.k > 0)) return t('set.v.speed', { c: name });
      if (!(p.delta > 0 && p.delta <= 1)) return t('set.v.older', { c: name });
      if (d.ef.trim() !== '' && !(num(d.ef) >= 0)) return t('set.v.co2', { c: name });
    }
    const pf = num(pFull);
    if (!(pf >= 0 && pf <= 100)) return t('set.v.anyway');
    if (!shop.name.trim()) return t('set.v.name');
    return null;
  }

  async function save() {
    setMsg(null);
    const problem = check();
    if (problem) { setMsg({ text: problem, ok: false }); return; }
    setSaving(true);
    try {
      const sb = supabase();
      const results = await Promise.all([
        sb.from('stores').update({
          name: shop.name.trim(), city: shop.city.trim(), phone: shop.phone.trim(), address: shop.address.trim(), hours: shop.hours.trim(),
          lat: point?.lat ?? null, lng: point?.lng ?? null, listed: shop.listed,
        }).eq('id', store!.id),
        sb.from('store_settings').update({ p_full: num(pFull) / 100, ef_source: efSource }).eq('store_id', store!.id),
        ...CATEGORIES.filter((c) => drafts[c]).map((c) => {
          const d = drafts[c]; const p = paramsOf(d);
          return sb.from('category_settings').update({ t_days: p.t_days, d_max: p.d_max, k: p.k, delta: p.delta, ef_kgco2e_per_kg: d.ef.trim() === '' ? null : num(d.ef) }).eq('store_id', store!.id).eq('category', c);
        }),
      ]);
      const err = results.find((r) => r.error)?.error;
      if (err) setMsg({ text: friendlyError(err), ok: false });
      else { setMsg({ text: t('set.saved'), ok: true }); dirty.current = false; }
    } catch (e) { setMsg({ text: friendlyError(e), ok: false }); }
    setSaving(false);
    reload();
  }

  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const inviteText = (email: string) => t('set.inviteText', { shop: store?.name ?? '', url: `${origin}/stock` }).replace(/\\n/g, '\n') + email;

  async function copy(text: string, done: string) {
    try { await navigator.clipboard.writeText(text); setTeamMsg({ text: done, ok: true }); }
    catch { setTeamMsg({ text: t('set.copyFail'), ok: false }); }
    setTimeout(() => setTeamMsg(null), 4000);
  }

  async function invite() {
    const e = newEmail.trim().toLowerCase();
    if (!e) return;
    if (!/^\S+@\S+\.\S+$/.test(e)) { setTeamMsg({ text: t('set.badEmail'), ok: false }); return; }
    let { error } = await supabase().from('staff_invites').insert({ store_id: store!.id, email: e, role: newRole });
    if (error && /role/i.test(error.message)) ({ error } = await supabase().from('staff_invites').insert({ store_id: store!.id, email: e })); // database not updated yet
    if (error) setTeamMsg({ text: friendlyError(error), ok: false });
    else { setNewEmail(''); await loadTeam(); copy(inviteText(e), t('set.invCopied')); }
  }
  async function uninvite(e: string) {
    await supabase().from('staff_invites').delete().eq('email', e).eq('store_id', store!.id);
    setInvites((x) => x.filter((i) => i.email !== e));
  }
  async function changeRole(p: Person, role: 'owner' | 'staff') {
    const { error } = await supabase().rpc('set_member_role', { target: p.user_id, new_role: role });
    setTeamMsg(error ? { text: friendlyError(error), ok: false } : { text: t('set.roleChanged'), ok: true });
    await loadTeam();
  }
  async function removePerson(p: Person) {
    if (!window.confirm(t('set.confirmRemove', { email: p.email ?? '' }))) return;
    const { error } = await supabase().rpc('remove_member', { target: p.user_id });
    setTeamMsg(error ? { text: friendlyError(error), ok: false } : { text: t('set.roleChanged'), ok: true });
    await loadTeam();
  }

  if (loading) return <div className="grid place-items-center py-20 text-bark/70 text-sm">{t('set.loading')}</div>;

  const pendingInvites = invites.filter((i) => !team.some((m) => m.email?.toLowerCase() === i.email));
  const ownerCount = team.filter((m) => m.role === 'owner').length;
  const dl = (n: number) => (n === 1 ? t('set.exDays.one') : t('set.exDays.many', { n }));

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-6">
      <PageTitle title={t('set.title')} sub={owner ? t('set.subOwner') : t('set.subStaff')} />

      <section className="card space-y-3">
        <div><h2 className="text-lg">{t('set.shop')}</h2><p className="text-xs text-bark/70">{t('set.shopSub')}</p></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="label" htmlFor="sn">{t('set.shopName')}</label><input id="sn" className="input" disabled={!owner} value={shop.name} onChange={(e) => setShopField('name', e.target.value)} /></div>
          <div><label className="label" htmlFor="sc">{t('set.city')}</label><input id="sc" className="input" disabled={!owner} value={shop.city} onChange={(e) => setShopField('city', e.target.value)} placeholder={t('set.cityPh')} /></div>
          <div><label className="label" htmlFor="sp">{t('set.phone')}</label><input id="sp" className="input" inputMode="tel" disabled={!owner} value={shop.phone} onChange={(e) => setShopField('phone', e.target.value)} placeholder={t('set.phonePh')} /></div>
          <div><label className="label" htmlFor="sh">{t('set.hours')}</label><input id="sh" className="input" disabled={!owner} value={shop.hours} onChange={(e) => setShopField('hours', e.target.value)} placeholder={t('set.hoursPh')} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="sa">{t('set.address')}</label><input id="sa" className="input" disabled={!owner} value={shop.address} onChange={(e) => setShopField('address', e.target.value)} placeholder={t('set.addressPh')} /></div>
        </div>

        <div className="border-t border-sand pt-3 space-y-2">
          <div><h3 className="text-base">{t('set.map')}</h3><p className="text-xs text-bark/70">{t('set.mapSub')}</p></div>
          {point ? (
            <>
              <p className="text-sm">{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p>
              <iframe title={t('set.map')} src={osmEmbedUrl(point)} className="w-full h-40 rounded-2xl border border-sand" loading="lazy" referrerPolicy="no-referrer" />
            </>
          ) : <p className="text-sm text-bark/70">{t('set.locNone')}</p>}
          {owner && (
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={useHere} disabled={locBusy}>{locBusy ? t('set.finding') : t('set.useHere')}</button>
              <button className="btn-ghost" onClick={fromAddress} disabled={locBusy || !(shop.address || shop.city)}>{t('set.fromAddr')}</button>
              {point && <button className="btn-ghost" onClick={() => { touch(); setPoint(null); setLocMsg(null); }}>{t('set.locClear')}</button>}
            </div>
          )}
          {locMsg && <p role="status" className="text-xs text-bark/80">{locMsg}</p>}
        </div>

        <label className="flex items-start gap-3 border-t border-sand pt-3 cursor-pointer">
          <input type="checkbox" className="mt-1 w-5 h-5" disabled={!owner} checked={shop.listed} onChange={(e) => setShopField('listed', e.target.checked)} />
          <span><span className="font-medium text-sm">{t('set.listed')}</span><span className="block text-xs text-bark/70">{t('set.listedHelp')}</span></span>
        </label>
      </section>

      <section className="space-y-3">
        <div><h2 className="text-lg">{t('set.rules')}</h2><p className="text-sm text-bark/80">{t('set.rulesSub')}</p></div>

        {CATEGORIES.map((c) => {
          const d = drafts[c];
          if (!d) return null;
          const p = paramsOf(d);
          const examples = previewPrices(p);
          const customSpeed = !SPEEDS.includes(p.k) && d.k.trim() !== '';
          return (
            <div key={c} className="card space-y-3">
              <div className="flex items-center gap-2"><CategoryIcon category={c} className="w-8 h-8" /><h3 className="text-base">{t(`cat.${c}`)}</h3></div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor={`${c}-t`}>{t('set.start')}</label>
                  <div className="flex items-center gap-2"><input id={`${c}-t`} className="input w-24" inputMode="decimal" disabled={!owner} value={d.t_days} onChange={(e) => setField(c, 't_days', e.target.value)} /><span className="text-sm">{t('set.days')}</span></div>
                </div>
                <div>
                  <label className="label" htmlFor={`${c}-d`}>{t('set.maxOff')}</label>
                  <div className="flex items-center gap-2"><input id={`${c}-d`} className="input w-24" inputMode="decimal" disabled={!owner} value={d.d_pct} onChange={(e) => setField(c, 'd_pct', e.target.value)} /><span className="text-sm">{t('set.pctOff')}</span></div>
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor={`${c}-k`}>{t('set.how')}</label>
                  <select id={`${c}-k`} className="input" disabled={!owner} value={d.k} onChange={(e) => setField(c, 'k', e.target.value)}>
                    {customSpeed && <option value={d.k}>{t('set.custom', { k: d.k })}</option>}
                    {SPEEDS.map((k) => <option key={k} value={String(k)}>{t(`set.speed.${k}`)}</option>)}
                  </select>
                </div>
              </div>

              <div className="rounded-xl bg-cream px-3 py-2 text-sm">
                <div className="text-xs text-bark/70 mb-0.5">{t('set.exTitle')}</div>
                {examples.length ? (
                  <ul className="space-y-0.5">
                    {examples.map((e) => (
                      <li key={e.days}>{t('set.exLine', { d: dl(e.days), p: inr(e.price) })}{e.off > 0 ? <span className="text-clay"> {t('set.exOff', { p: pct(e.off) })}</span> : <span className="text-bark/70"> {t('set.exNone')}</span>}</li>
                    ))}
                  </ul>
                ) : <p className="text-bark/70">{t('set.exEmpty')}</p>}
                <div className="text-[11px] text-bark/60 mt-1">{t('set.exNote')}</div>
              </div>

              <details className="text-sm">
                <summary className="cursor-pointer text-bark underline">{t('set.more')}</summary>
                <div className="grid sm:grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="label" htmlFor={`${c}-l`}>{t('set.older')}</label>
                    <div className="flex items-center gap-2"><input id={`${c}-l`} className="input w-24" inputMode="decimal" disabled={!owner} value={d.delta_pct} onChange={(e) => setField(c, 'delta_pct', e.target.value)} /><span className="text-sm">%</span></div>
                    <p className="text-xs text-bark/70 mt-1">{t('set.olderHelp')}</p>
                  </div>
                  <div>
                    <label className="label" htmlFor={`${c}-e`}>{t('set.co2')}</label>
                    <input id={`${c}-e`} className="input w-32" inputMode="decimal" disabled={!owner} value={d.ef} placeholder={t('set.notSet')} onChange={(e) => setField(c, 'ef', e.target.value)} />
                    <p className="text-xs text-bark/70 mt-1">{t('set.co2Help')}</p>
                  </div>
                </div>
              </details>
            </div>
          );
        })}
      </section>

      <section className="card grid sm:grid-cols-3 gap-3" id="co2">
        <div className="sm:col-span-3"><h2 className="text-lg">{t('set.impact')}</h2></div>
        <div>
          <label className="label" htmlFor="pf">{t('set.anyway')}</label>
          <div className="flex items-center gap-2"><input id="pf" className="input w-24" inputMode="decimal" disabled={!owner} value={pFull} onChange={(e) => { touch(); setPFull(e.target.value); }} /><span className="text-sm">%</span></div>
          <p className="text-xs text-bark/70 mt-1">{t('set.anywayHelp')}</p>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="es">{t('set.source')}</label>
          <input id="es" className="input" disabled={!owner} value={efSource} onChange={(e) => { touch(); setEfSource(e.target.value); }} placeholder={t('set.sourcePh')} />
          <p className="text-xs text-bark/70 mt-1">{t('set.sourceHelp')}</p>
        </div>
      </section>

      {owner && (
        <div className="sticky bottom-20 md:bottom-4 z-10 card !p-3 flex items-center gap-3 flex-wrap">
          <button className="btn-primary" disabled={saving} onClick={save}>{saving ? t('common.saving') : t('set.saveBtn')}</button>
          {msg ? <span role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-olive' : 'text-rust'}`}>{msg.text}</span>
            : <span className="text-xs text-bark/70">{t('set.saveHint')}</span>}
        </div>
      )}

      <section className="card" id="team">
        <h2 className="text-lg mb-1">{t('set.team')}</h2>
        <p className="text-sm text-bark/80 mb-3">{t('set.teamSub2')}</p>

        <ul className="divide-y divide-sand text-sm mb-3">
          {team.map((p) => {
            const me = p.user_id === session.user.id;
            return (
              <li key={p.user_id} className="py-2 flex items-center gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{p.email ?? '—'}{me && <span className="chip bg-sage/30 text-olive ml-2">{t('set.you')}</span>}</div>
                  {p.created_at && <div className="text-xs text-bark/70">{t('set.joined', { date: fmtDate(p.created_at.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' }) })}</div>}
                </div>
                <span className={`chip ${p.role === 'owner' ? 'bg-mustard/30' : 'bg-sand'}`}>{t(`set.role.${p.role}`)}</span>
                {owner && !me && (
                  <span className="flex gap-3 text-xs">
                    {p.role === 'staff'
                      ? <button className="underline" onClick={() => changeRole(p, 'owner')}>{t('set.makeOwner')}</button>
                      : <button className="underline disabled:opacity-40" disabled={ownerCount < 2} onClick={() => changeRole(p, 'staff')}>{t('set.makeStaff')}</button>}
                    <button className="underline text-rust" onClick={() => removePerson(p)}>{t('common.remove')}</button>
                  </span>
                )}
              </li>
            );
          })}
          {pendingInvites.map((i) => (
            <li key={i.email} className="py-2 flex items-center gap-2 flex-wrap">
              <span className="flex-1 min-w-0 truncate text-bark/70">{t('set.waiting', { email: i.email })}</span>
              <span className="chip bg-sand">{t(`set.role.${i.role}`)}</span>
              {owner && (
                <span className="flex gap-3 text-xs">
                  <button className="underline" onClick={() => copy(inviteText(i.email), t('set.msgCopied'))}>{t('set.copyMsg')}</button>
                  <button className="underline" onClick={() => uninvite(i.email)}>{t('common.remove')}</button>
                </span>
              )}
            </li>
          ))}
        </ul>

        {owner && (
          <>
            <label className="label" htmlFor="inv">{t('set.inviteBy')}</label>
            <div className="flex gap-2 flex-wrap">
              <input id="inv" className="input flex-1 min-w-[12rem]" type="email" placeholder="name@email.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
              <select className="input !w-auto" aria-label={t('set.invRole')} value={newRole} onChange={(e) => setNewRole(e.target.value as 'staff' | 'owner')}>
                <option value="staff">{t('set.role.staff')}</option>
                <option value="owner">{t('set.role.owner')}</option>
              </select>
              <button className="btn-ghost shrink-0" onClick={invite}>{t('set.invite')}</button>
            </div>
            <p className="text-xs text-bark/70 mt-1">{newRole === 'owner' ? t('set.ownerNote') : t('set.staffNote')}</p>
            <div className="mt-2">
              <button className="text-sm underline" onClick={() => copy(t('set.linkText', { shop: store?.name ?? '', url: `${origin}/stock` }), t('set.linkCopied'))}>{t('set.copyLink')}</button>
            </div>
          </>
        )}
        {teamMsg && <p role={teamMsg.ok ? 'status' : 'alert'} className={`text-sm mt-2 ${teamMsg.ok ? 'text-olive' : 'text-rust'}`}>{teamMsg.text}</p>}
        <p className="text-xs text-bark/70 mt-2">{t('set.teamNote')}</p>
      </section>

      <div className="flex justify-between items-center text-sm text-bark/80">
        <span>{session.user.email}</span>
        <button className="btn-ghost" onClick={() => supabase().auth.signOut()}>{t('menu.signout')}</button>
      </div>
    </div>
  );
}
