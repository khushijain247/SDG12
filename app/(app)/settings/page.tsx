'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { CATEGORIES, inr, pct, type CategoryParams, type SettingRow } from '@/lib/pricing';
import { previewPrices } from '@/lib/explain';
import { friendlyError } from '@/lib/messages';
import { CategoryIcon } from '@/components/Art';
import { PageTitle } from '@/components/ui';
import { useLang } from '@/lib/i18n';
import { currentPosition, geocode, osmEmbed, validLatLng } from '@/lib/geo';
// What the owner types (all as text, so half-typed numbers are fine)
type Draft = { t_days: string; d_pct: string; k: string; delta_pct: string; ef: string };
// "How fast should the price fall?" in words instead of the letter k
const SPEEDS = [
{ k: 1, label: 'Steady: drops evenly every day' },
{ k: 1.5, label: 'Gradual: small drops at first, bigger near the date' },
{ k: 2, label: 'Late: stays high, then falls quickly near the date' },
{ k: 3, label: 'Very late: almost no discount until the last days' },
];
const toDraft = (r: SettingRow): Draft => ({
t_days: String(r.t_days), d_pct: String(Math.round(r.d_max * 1000) / 10), k: String(r.k),
delta_pct: String(Math.round(r.delta * 1000) / 10), ef: r.ef_kgco2e_per_kg == null ? '' : String(r.ef_kgco2e_per_kg),
});
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const paramsOf = (d: Draft): CategoryParams => ({ t_days: num(d.t_days), d_max: num(d.d_pct) / 100, k: num(d.k), delta: num(d.delta_pct) / 100 });
export default function SettingsPage() {
const { member, store, settings, storeSettings, reload, session, loading } = useStore();
const owner = member.role === 'owner';
const { t, tc } = useLang();
const [shop, setShop] = useState({ name: '', city: '', phone: '', address: '', hours: '', pincode: '', lat: '', lng: '' });
const [locMsg, setLocMsg] = useState<string | null>(null);
const [locBusy, setLocBusy] = useState(false);
const [drafts, setDrafts] = useState<Record<string, Draft>>({});
const [pFull, setPFull] = useState('');
const [efSource, setEfSource] = useState('');
const [invites, setInvites] = useState<string[]>([]);
type Mate = { user_id: string; email: string | null; role: 'owner' | 'staff'; full_name?: string | null };
const [team, setTeam] = useState<Mate[]>([]);
const [inviteRole, setInviteRole] = useState<'staff' | 'owner'>('staff');
const [inviteRoles, setInviteRoles] = useState<Record<string, string>>({});
const [newEmail, setNewEmail] = useState('');
const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
const [inviteMsg, setInviteMsg] = useState<string | null>(null);
const [saving, setSaving] = useState(false);
// Don't overwrite what the owner is typing when a live update arrives; sync only while the form is untouched.
const dirty = useRef(false);
const touch = () => { dirty.current = true; setMsg(null); };
useEffect(() => {
if (dirty.current) return;
setShop({ name: store?.name ?? '', city: store?.city ?? '', phone: store?.phone ?? '', address: store?.address
?? '', hours: store?.hours ?? '', pincode: store?.pincode ?? '', lat: store?.lat == null ? '' : String(store.lat),
lng: store?.lng == null ? '' : String(store.lng) });
setDrafts(Object.fromEntries(settings.map((r) => [r.category, toDraft(r)])));
setPFull(String(Math.round(storeSettings.p_full * 1000) / 10));
setEfSource(storeSettings.ef_source);
}, [store, settings, storeSettings]);
const loadTeam = async () => {
const sb = supabase();
let r: any = await sb.from('members').select('user_id,email,role,full_name').order('created_at');
if (r.error) r = await sb.from('members').select('user_id,email,role').order('created_at'); // before migration-v3.sql
setTeam((r.data ?? []) as Mate[]);
if (owner) {
let iv: any = await sb.from('staff_invites').select('email,role');
if (iv.error) iv = await sb.from('staff_invites').select('email');
setInvites((iv.data ?? []).map((d: any) => d.email));
setInviteRoles(Object.fromEntries((iv.data ?? []).map((d: any) => [d.email, d.role ?? 'staff'])));
}
};
useEffect(() => { loadTeam(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [owner]);
const setField = (cat: string, k: keyof Draft, v: string) => { touch(); setDrafts((d) => ({ ...d, [cat]: { ...d[cat], [k]: v } })); };
const setShopField = (k: keyof typeof shop, v: string) => { touch(); setShop((s) => ({ ...s, [k]: v })); };
function check(): string | null {
for (const c of CATEGORIES) {
const d = drafts[c]; if (!d) continue;
const p = paramsOf(d);
if (!(p.t_days > 0)) return `${c}: “Start discounting” must be 1 day or more.`;
if (!(p.d_max >= 0 && p.d_max <= 0.9)) return `${c}: “Biggest discount” must be between 0% and 90%.`;
if (!(p.k > 0)) return `${c}: pick how fast the price should fall.`;
if (!(p.delta > 0 && p.delta <= 1)) return `${c}: “Older stock price limit” must be between 1% and 100%.`;
if (d.ef.trim() !== '' && !(num(d.ef) >= 0)) return `${c}: the CO₂ number must be 0 or more (or leave it empt
y).`;
}
const pf = num(pFull);
if (!(pf >= 0 && pf <= 100)) return 'The “would have sold anyway” number must be between 0 and 100.';
if (!shop.name.trim()) return 'Please give your shop a name.';
if ((shop.lat.trim() !== '' || shop.lng.trim() !== '') && !validLatLng(Number(shop.lat), Number(shop.lng))) return 'The shop location must have a latitude between −90 and 90 and a longitude between −180 and 180, or leave bothempty.';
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
(async () => {
const base = { name: shop.name.trim(), city: shop.city.trim(), phone: shop.phone.trim(), address: shop.address.trim(), hours: shop.hours.trim() };
const lat = shop.lat.trim() === '' ? null : Number(shop.lat), lng = shop.lng.trim() === '' ? null : Number(shop.lng);
const r = await sb.from('stores').update({ ...base, pincode: shop.pincode.trim(), lat, lng }).eq('id', store!.id);
// database without migration-v3.sql: still save the basics
if (r.error && /lat|lng|pincode|column/i.test(r.error.message)) return sb.from('stores').update(base).eq
('id', store!.id);
return r;
})(),
sb.from('store_settings').update({ p_full: num(pFull) / 100, ef_source: efSource }).eq('store_id', store!.id),
...CATEGORIES.filter((c) => drafts[c]).map((c) => {
const d = drafts[c]; const p = paramsOf(d);
return sb.from('category_settings').update({ t_days: p.t_days, d_max: p.d_max, k: p.k, delta: p.delta, ef_kgco2e_per_kg: d.ef.trim() === '' ? null : num(d.ef) }).eq('store_id', store!.id).eq('category', c);
}),
]);
const err = results.find((r) => r.error)?.error;
if (err) setMsg({ text: friendlyError(err), ok: false });
else { setMsg({ text: 'Saved. Prices have been updated everywhere.', ok: true }); dirty.current = false; }
} catch (e) { setMsg({ text: friendlyError(e), ok: false }); }
setSaving(false);
reload();
}
const origin = typeof window === 'undefined' ? '' : window.location.origin;
const inviteText = (email: string) =>
`Hi! Please join ${store?.name ?? 'our shop'} on Save Food.\n1. Open ${origin}/stock\n2. Tap “New here? Create
an account”\n3. Use this email: ${email}\nChoose any password you like.`;
async function copy(text: string, done: string) {
try { await navigator.clipboard.writeText(text); setInviteMsg(done); }
catch { setInviteMsg('Couldn’t copy automatically. Select the text and copy it yourself.'); }
setTimeout(() => setInviteMsg(null), 3500);
}
async function invite() {
const e = newEmail.trim().toLowerCase();
if (!e) return;
if (!/^\S+@\S+\.\S+$/.test(e)) { setMsg({ text: 'That email address doesn’t look right.', ok: false }); return;
}
let { error } = await supabase().from('staff_invites').insert({ store_id: store!.id, email: e, role: inviteRole
});
if (error && /role|column/i.test(error.message)) {
if (inviteRole === 'owner') { setMsg({ text: 'Please run supabase/migration-v3.sql first, then you can inviteco-owners.', ok: false }); return; }
({ error } = await supabase().from('staff_invites').insert({ store_id: store!.id, email: e }));
}
if (error) setMsg({ text: friendlyError(error), ok: false });
else { setInvites([...invites, e]); setInviteRoles((r) => ({ ...r, [e]: inviteRole })); setNewEmail(''); copy(inviteText(e), 'Added. An invite message is copied. Paste it into WhatsApp or SMS.'); }
}
async function setRole(m: Mate, role: 'owner' | 'staff') {
const { error } = await supabase().from('members').update({ role }).eq('user_id', m.user_id);
if (error) setMsg({ text: friendlyError(error), ok: false }); else { setMsg({ text: `${m.email ?? 'This person'} is now ${role === 'owner' ? 'an owner' : 'staff'}.`, ok: true }); loadTeam(); reload(); }
}
async function removeMember(m: Mate) {
if (!window.confirm(`Remove ${m.email ?? 'this person'} from the shop? They will no longer be able to sign in t
o it.`)) return;
const { error } = await supabase().from('members').delete().eq('user_id', m.user_id);
if (error) setMsg({ text: friendlyError(error), ok: false }); else { loadTeam(); }
}
async function saveName(m: Mate, name: string) {
const { error } = await supabase().from('members').update({ full_name: name.trim() }).eq('user_id', m.user_id);
if (error && !/column/i.test(error.message)) setMsg({ text: friendlyError(error), ok: false });
}
async function useGps() {
setLocBusy(true); setLocMsg(null);
try { const p = await currentPosition(); touch(); setShop((s) => ({ ...s, lat: p.lat.toFixed(6), lng: p.lng.toFixed(6) })); setLocMsg('Location found. Press “Save settings” to keep it.'); }
catch (e: any) { setLocMsg(e.message); }
setLocBusy(false);
}
async function findAddress() {
setLocBusy(true); setLocMsg(null);
try {
const hit = await geocode([shop.address, shop.city, shop.pincode, 'India'].filter(Boolean).join(', '));
if (!hit) setLocMsg('We couldn’t find that address. Add the area, city and PIN code, or use your current location.');
else { touch(); setShop((s) => ({ ...s, lat: hit.lat.toFixed(6), lng: hit.lng.toFixed(6) })); setLocMsg(`Foun
d: ${hit.label}. Check the map, then press “Save settings”.`); }
} catch (e: any) { setLocMsg(e.message); }
setLocBusy(false);
}
async function uninvite(e: string) {
await supabase().from('staff_invites').delete().eq('email', e).eq('store_id', store!.id);
setInvites(invites.filter((x) => x !== e));
}
if (loading) return <div className="grid place-items-center py-20 text-bark/70 text-sm">Loading settings…</div>;
const pendingInvites = invites.filter((i) => !team.some((t) => t.email?.toLowerCase() === i));
return (
<div className="max-w-3xl mx-auto space-y-4 pb-6">
<PageTitle title="Settings" sub={owner ? 'Choose how your prices fall as expiry gets close' : 'View only. Askthe owner to change these.'} />
<section className="card space-y-3">
<div>
<h2 className="text-lg">Your shop</h2>
<p className="text-xs text-bark/70">Customers see these on the public deals page, so they know how to rea
ch you.</p>
</div>
<div className="grid sm:grid-cols-2 gap-3">
<div><label className="label" htmlFor="sn">Shop name</label><input id="sn" className="input" disabled={!owner} value={shop.name} onChange={(e) => setShopField('name', e.target.value)} /></div>
<div><label className="label" htmlFor="sc">Area or city</label><input id="sc" className="input" disabled=
{!owner} value={shop.city} onChange={(e) => setShopField('city', e.target.value)} placeholder="e.g. Indiranagar, Be
ngaluru" /></div>
<div><label className="label" htmlFor="sp">Phone / WhatsApp</label><input id="sp" className="input" inputMode="tel" disabled={!owner} value={shop.phone} onChange={(e) => setShopField('phone', e.target.value)} placeholder
="e.g. 98765 43210" /></div>
<div><label className="label" htmlFor="sh">Opening hours</label><input id="sh" className="input" disabled
={!owner} value={shop.hours} onChange={(e) => setShopField('hours', e.target.value)} placeholder="e.g. 8 am to 9 p
m, every day" /></div>
<div className="sm:col-span-2"><label className="label" htmlFor="sa">Shop address</label><input id="sa" className="input" disabled={!owner} value={shop.address} onChange={(e) => setShopField('address', e.target.value)} placeholder="Street, landmark" /></div>
</div>
</section>
<section className="card space-y-3" id="location">
<div>
<h2 className="text-lg">{t('set.shopLoc')}</h2>
<p className="text-xs text-bark/70">{t('set.shopLocSub')}</p>
</div>
<div className="grid sm:grid-cols-3 gap-3">
<div><label className="label" htmlFor="slat">{t('set.lat')}</label><input id="slat" className="input" inputMode="decimal" disabled={!owner} value={shop.lat} onChange={(e) => setShopField('lat', e.target.value)} placeholder="12.9716" /></div>
<div><label className="label" htmlFor="slng">{t('set.lng')}</label><input id="slng" className="input" inputMode="decimal" disabled={!owner} value={shop.lng} onChange={(e) => setShopField('lng', e.target.value)} placeholder="77.5946" /></div>
<div><label className="label" htmlFor="spin">{t('set.pincode')}</label><input id="spin" className="input"
inputMode="numeric" disabled={!owner} value={shop.pincode} onChange={(e) => setShopField('pincode', e.target.value)} placeholder="560001" /></div>
</div>
{owner && (
<div className="flex flex-wrap gap-2 items-center">
<button className="btn-ghost" disabled={locBusy} onClick={useGps}>{t('set.useGps')}</button>
<button className="btn-ghost" disabled={locBusy || !(shop.address || shop.city)} onClick={findAddress}>
{t('set.findAddr')}</button>
{locMsg && <span role="status" className="text-xs text-bark/80">{locMsg}</span>}
</div>
)}
{validLatLng(Number(shop.lat), Number(shop.lng)) && shop.lat !== '' && (
<iframe title="Shop on the map" src={osmEmbed({ lat: Number(shop.lat), lng: Number(shop.lng) })} loading
="lazy" className="w-full h-48 rounded-xl border border-sand" />
)}
</section>
<section className="card space-y-3" id="co2">
<div>
<h2 className="text-lg">{t('set.co2')}</h2>
<p className="text-sm text-bark/80">{t('set.co2Sub')}</p>
</div>
<div className="grid sm:grid-cols-2 gap-3">
{CATEGORIES.map((c) => drafts[c] && (
<div key={c}>
<label className="label flex items-center gap-1.5" htmlFor={`co2-${c}`}><CategoryIcon category={c} className="w-5 h-5" />{tc(c)} · {t('set.perKg')}</label>
<input id={`co2-${c}`} className="input" inputMode="decimal" disabled={!owner} value={drafts[c].ef} placeholder="not set" onChange={(e) => setField(c, 'ef', e.target.value)} />
</div>
))}
</div>
<div>
<label className="label" htmlFor="es2">{t('set.co2Src')}</label>
<input id="es2" className="input" disabled={!owner} value={efSource} onChange={(e) => { touch(); setEfSource(e.target.value); }} placeholder={t('set.co2Hint')} />
<p className="text-xs text-bark/70 mt-1">Printed on every impact report. Look up “greenhouse gas emission
s per kilogram of food” in the published table you choose and copy the number for each food type. Leave a type empt
y if you have no figure for it.</p>
</div>
</section>
<section className="space-y-3">
<div>
<h2 className="text-lg">When should prices drop?</h2>
<p className="text-sm text-bark/80">Each type of food has its own rules. Fresh things like milk and bread
need discounts sooner than packets and tins. Change a number and the example under it updates straight away.</p>
</div>
{CATEGORIES.map((c) => {
const d = drafts[c];
if (!d) return null;
const p = paramsOf(d);
const examples = previewPrices(p);
const customSpeed = !SPEEDS.some((s) => s.k === p.k) && d.k.trim() !== '';
return (
<div key={c} className="card space-y-3">
<div className="flex items-center gap-2"><CategoryIcon category={c} className="w-8 h-8" /><h3 className="text-base">{c}</h3></div>
<div className="grid sm:grid-cols-2 gap-3">
<div>
<label className="label" htmlFor={`${c}-t`}>Start discounting this many days before expiry</label
>
<div className="flex items-center gap-2"><input id={`${c}-t`} className="input w-24" inputMode="decimal" disabled={!owner} value={d.t_days} onChange={(e) => setField(c, 't_days', e.target.value)} /><span className="text-sm">days</span></div>
</div>
<div>
<label className="label" htmlFor={`${c}-d`}>Biggest discount allowed</label>
<div className="flex items-center gap-2"><input id={`${c}-d`} className="input w-24" inputMode="decimal" disabled={!owner} value={d.d_pct} onChange={(e) => setField(c, 'd_pct', e.target.value)} /><span className
="text-sm">% off</span></div>
</div>
<div className="sm:col-span-2">
<label className="label" htmlFor={`${c}-k`}>How should the price fall?</label>
<select id={`${c}-k`} className="input" disabled={!owner} value={d.k} onChange={(e) => setField
(c, 'k', e.target.value)}>
{customSpeed && <option value={d.k}>Custom ({d.k})</option>}
{SPEEDS.map((s) => <option key={s.k} value={String(s.k)}>{s.label}</option>)}
</select>
</div>
</div>
<div className="rounded-xl bg-cream px-3 py-2 text-sm">
<div className="text-xs text-bark/70 mb-0.5">Example: a ₹100 item</div>
{examples.length ? (
<ul className="space-y-0.5">
{examples.map((e) => (
<li key={e.days}>With <b>{e.days} day{e.days === 1 ? '' : 's'}</b> left it sells for <b>{inr
(e.price)}</b>{e.off > 0 ? <span className="text-clay"> ({pct(e.off)} off)</span> : <span className="text-bark/70">
(no discount yet)</span>}</li>
))}
</ul>
) : <p className="text-bark/70">Fill in the numbers above to see an example.</p>}
<div className="text-[11px] text-bark/60 mt-1">Prices never go below what the item cost you, and ne
ver above the printed price (MRP).</div>
</div>
<details className="text-sm">
<summary className="cursor-pointer text-bark underline">More options</summary>
<div className="grid sm:grid-cols-2 gap-3 mt-3">
<div>
<label className="label" htmlFor={`${c}-l`}>Older packs cost at most this much of the newer pac
k’s price</label>
<div className="flex items-center gap-2"><input id={`${c}-l`} className="input w-24" inputMode
="decimal" disabled={!owner} value={d.delta_pct} onChange={(e) => setField(c, 'delta_pct', e.target.value)} /><span
className="text-sm">%</span></div>
<p className="text-xs text-bark/70 mt-1">So customers pick the older pack first. 85% means the
older pack is at least 15% cheaper.</p>
</div>
</div>
</details>
</div>
);
})}
</section>
<section className="card grid sm:grid-cols-3 gap-3">
<div className="sm:col-span-3"><h2 className="text-lg">For your impact report</h2></div>
<div>
<label className="label" htmlFor="pf">Would have sold anyway</label>
<div className="flex items-center gap-2"><input id="pf" className="input w-24" inputMode="decimal" disabled={!owner} value={pFull} onChange={(e) => { touch(); setPFull(e.target.value); }} /><span className="text-sm">%</span></div>
<p className="text-xs text-bark/70 mt-1">Out of 100 discounted items you sold, how many would customers h
ave bought at full price anyway? This keeps the “food saved” numbers honest. If unsure, leave 20.</p>
</div>
</section>
{owner && (
<div className="sticky bottom-20 md:bottom-4 z-10 card !p-3 flex items-center gap-3 flex-wrap">
<button className="btn-primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save settings'}</
button>
{msg ? <span role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-olive' : 'text-rust'}`}>{msg.text}</span>: <span className="text-xs text-bark/70">Changes apply to all prices as soon as you save.</span>}
</div>
)}
<section className="card" id="team">
<h2 className="text-lg mb-1">{t('set.team')}</h2>
<p className="text-sm text-bark/80 mb-3">{t('set.teamSub')} Owners can change prices and settings and add o
ther owners. Staff can add stock, record sales and see prices.</p>
<div className="overflow-x-auto -mx-1">
<table className="w-full text-sm">
<thead className="text-left text-xs uppercase tracking-wide text-bark/80">
<tr><th className="p-2">{t('set.name')}</th><th className="p-2">{t('set.email')}</th><th className="p-2">{t('set.role')}</th>{owner && <th className="p-2 text-right"> </th>}</tr>
</thead>
<tbody>
{team.map((m) => {
const me = m.user_id === session.user.id;
return (
<tr key={m.user_id} className="border-t border-sand align-middle">
<td className="p-2">
{owner && m.full_name !== undefined
? <input className="input !py-1.5 !text-sm min-w-[8rem]" defaultValue={m.full_name ?? ''} placeholder={t('set.name')} aria-label={t('set.name')} onBlur={(e) => { if (e.target.value !== (m.full_name ?? ''))
saveName(m, e.target.value); }} />
: <span>{m.full_name || '—'}</span>}
</td>
<td className="p-2 break-all">{m.email ?? '—'}{me && <span className="text-xs text-bark/70">
({t('set.you')})</span>}</td>
<td className="p-2"><span className={`chip ${m.role === 'owner' ? 'bg-olive text-cream' : 'bg-sand'}`}>{m.role === 'owner' ? t('set.owner') : t('set.staff')}</span></td>
{owner && (
<td className="p-2 text-right whitespace-nowrap">
{m.role === 'staff'
? <button className="text-xs underline mr-3" onClick={() => setRole(m, 'owner')}>{t('set.makeOwner')}</button>
: <button className="text-xs underline mr-3" onClick={() => setRole(m, 'staff')}>{t('set.makeStaff')}</button>}
{!me && <button className="text-xs underline text-rust" onClick={() => removeMember(m)}>{t
('set.removeMember')}</button>}
</td>
)}
</tr>
);
})}
{pendingInvites.map((i) => (
<tr key={i} className="border-t border-sand">
<td className="p-2 text-bark/60">—</td>
<td className="p-2 break-all text-bark/80">{i}</td>
<td className="p-2"><span className="chip bg-mustard/25 text-[#6b4d0f]">{t('set.waiting')} · {inviteRoles[i] === 'owner' ? t('set.owner') : t('set.staff')}</span></td>
{owner && (
<td className="p-2 text-right whitespace-nowrap">
<button className="text-xs underline mr-3" onClick={() => copy(inviteText(i), 'Invite messagecopied. Paste it into WhatsApp or SMS.')}>Copy invite message</button>
<button className="text-xs underline" onClick={() => uninvite(i)}>{t('c.remove')}</button>
</td>
)}
</tr>
))}
</tbody>
</table>
</div>
{owner && (
<div className="mt-4">
<label className="label" htmlFor="inv">{t('set.inviteAs')}</label>
<div className="flex gap-2 flex-wrap">
<select className="input !w-auto" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as
any)} aria-label={t('set.inviteAs')}>
<option value="staff">{t('set.staff')}</option><option value="owner">{t('set.owner')}</option>
</select>
<input id="inv" className="input flex-1 min-w-[12rem]" type="email" placeholder="name@email.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
<button className="btn-ghost shrink-0" onClick={invite}>Invite</button>
</div>
<div className="mt-2 flex items-center gap-3 flex-wrap">
<button className="text-sm underline" onClick={() => copy(`Join ${store?.name ?? 'our shop'} on Save
Food: open ${origin}/stock and tap “New here? Create an account”. Use the email I invited.`, 'Invite link copied. Paste it into WhatsApp or SMS.')}>Copy invite link</button>
{inviteMsg && <span role="status" className="text-xs text-olive">{inviteMsg}</span>}
</div>
</div>
)}
<p className="text-xs text-bark/70 mt-2">People open the link, create an account with the same email you in
vited, and they’re in. A shop always keeps at least one owner.</p>
</section>
<div className="flex justify-between items-center text-sm text-bark/80">
<span>{session.user.email}</span>
<button className="btn-ghost" onClick={() => supabase().auth.signOut()}>Sign out</button>
</div>
</div>
);
}
