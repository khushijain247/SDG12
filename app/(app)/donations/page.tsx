'use client';
// Donations: NGO / food-bank contact list, nearby centres from OpenStreetMap, and a log of what was donated and towhom.
// Put this file at: app/(app)/donations/page.tsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { useLang } from '@/lib/i18n';
import { friendlyError } from '@/lib/messages';
import { Empty, PageTitle, Sheet } from '@/components/ui';
import { Leaf } from '@/components/Art';
import {
KIND_LABEL, currentPosition, directionsLink, findNearby, fmtKm, osmEmbed, sortByDistance, telLink, validLatLng, whatsappLink,
type LatLng, type NearbyPlace,
} from '@/lib/geo';
import { fmtDate } from '@/lib/time';
type Partner = {
id: string; name: string; kind: string; contact_person: string | null; phone: string | null; whatsapp: string | null; email: string | null;
address: string | null; city: string | null; lat: number | null; lng: number | null; hours: string | null; accepts: string | null; notes: string | null;
source: string; osm_id: string | null; active: boolean;
};
type LogRow = { id: number; at: string; quantity: number; recipient_name: string | null; recipient_note: string | null; donation_partner_id: string | null;
batches: { products: { name: string; unit_weight_kg: number } | null } | null; donation_partners: { name: string
} | null };
const EMPTY = { name: '', kind: 'ngo', contact_person: '', phone: '', whatsapp: '', email: '', address: '', city:
'', hours: '', accepts: '', notes: '' };
type Tab = 'partners' | 'nearby' | 'log';
export default function DonationsPage() {
const { t } = useLang();
const { store, member } = useStore();
const [tab, setTab] = useState<Tab>('partners');
const [partners, setPartners] = useState<Partner[] | null>(null);
const [needsMigration, setNeedsMigration] = useState(false);
const [log, setLog] = useState<LogRow[] | null>(null);
const [form, setForm] = useState<(typeof EMPTY & { id?: string; lat?: number | null; lng?: number | null; osm_id?: string | null; source?: string }) | null>(null);
const [msg, setMsg] = useState<string | null>(null);
const [busy, setBusy] = useState(false);
const shopPos: LatLng | null = validLatLng(store?.lat, store?.lng) ? { lat: store!.lat!, lng: store!.lng! } : null;
const loadPartners = useCallback(async () => {
const { data, error } = await supabase().from('donation_partners').select('*').eq('active', true).order('name');
if (error) { if (/donation_partners|relation|schema cache/i.test(error.message)) setNeedsMigration(true); else
setMsg(friendlyError(error)); setPartners([]); return; }
setPartners((data ?? []) as Partner[]);
}, []);
const loadLog = useCallback(async () => {
let r: any = await supabase().from('stock_adjustments')
.select('id,at,quantity,recipient_name,recipient_note,donation_partner_id,batches(products(name,unit_weight_kg)),donation_partners(name)')
.eq('reason', 'donated').order('at', { ascending: false }).limit(300);
if (r.error) r = await supabase().from('stock_adjustments').select('id,at,quantity,batches(products(name,unit_weight_kg))').eq('reason', 'donated').order('at', { ascending: false }).limit(300);
setLog((r.data ?? []) as LogRow[]);
}, []);
useEffect(() => { loadPartners(); loadLog(); }, [loadPartners, loadLog]);
const sorted = useMemo(() => sortByDistance(partners ?? [], shopPos), [partners, shopPos]);
const set = (k: string, v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));
async function savePartner() {
if (!form) return;
if (!form.name.trim()) { setMsg(t('don.name') + '?'); return; }
setBusy(true); setMsg(null);
const row: any = {
name: form.name.trim(), kind: form.kind, contact_person: form.contact_person.trim(), phone: form.phone.trim
(), whatsapp: form.whatsapp.trim(), email: form.email.trim(),
address: form.address.trim(), city: form.city.trim(), hours: form.hours.trim(), accepts: form.accepts.trim(),
notes: form.notes.trim(),
};
const q = form.id ? supabase().from('donation_partners').update(row).eq('id', form.id) : supabase().from('donation_partners').insert(row);
const { error } = await q;
setBusy(false);
if (error) { setMsg(friendlyError(error)); return; }
setForm(null); loadPartners();
}
async function removePartner(p: Partner) {
if (!window.confirm(t('don.confirmDelete'))) return;
const { error } = await supabase().from('donation_partners').update({ active: false }).eq('id', p.id); // hidden, past donations keep the name
if (error) setMsg(friendlyError(error)); else loadPartners();
}
if (needsMigration) {
return (
<div className="max-w-xl mx-auto">
<PageTitle title={t('don.title')} />
<div className="card space-y-2">
<p>One-time database update needed.</p>
<p className="text-sm text-bark/80">Open Supabase → SQL Editor and run <code>supabase/migration-v3.sql</code>, then reload this page.</p>
</div>
</div>
);
}
return (
<div className="max-w-3xl mx-auto pb-6">
<PageTitle title={t('don.title')} sub={t('don.sub')} right={<button className="btn-primary" onClick={() => {
setMsg(null); setForm({ ...EMPTY }); }}>{t('don.add')}</button>} />
<div className="flex gap-2 mb-4 overflow-x-auto">
{([['partners', 'don.tabPartners'], ['nearby', 'don.tabNearby'], ['log', 'don.tabLog']] as const).map(([k,key]) => (
<button key={k} className={`tab ${tab === k ? 'tab-on' : ''}`} onClick={() => setTab(k)}>{t(key)}</button>
))}
</div>
{msg && <p role="alert" className="text-sm text-rust mb-3">{msg}</p>}
{tab === 'partners' && (
partners == null ? <p className="text-sm text-bark/70">{t('c.loading')}</p> :
!sorted.length ? <Empty art={<Leaf />} title={t('don.none')}>{t('don.noneSub')}</Empty> : (
<ul className="space-y-3">
{sorted.map((p) => <PartnerCard key={p.id} p={p} km={p.km} onEdit={() => setForm({ ...EMPTY, ...p, contact_person: p.contact_person ?? '', phone: p.phone ?? '', whatsapp: p.whatsapp ?? '', email: p.email ?? '', address: p.address ?? '', city: p.city ?? '', hours: p.hours ?? '', accepts: p.accepts ?? '', notes: p.notes ?? '' })} onRemove={() => removePartner(p)} />)}
</ul>
)
)}
{tab === 'nearby' && <Nearby shopPos={shopPos} saved={new Set((partners ?? []).map((p) => p.osm_id).filter(Boolean) as string[])} onSaved={loadPartners} />}
{tab === 'log' && <Log rows={log} />}
<Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? t('c.edit') : t('don.add')}>
{form && (
<div className="space-y-3">
<div><label className="label" htmlFor="pn">{t('don.name')} *</label><input id="pn" className="input" value={form.name} onChange={(e) => set('name', e.target.value)} /></div>
<div className="grid grid-cols-2 gap-3">
<div><label className="label" htmlFor="pk">{t('don.kind')}</label>
<select id="pk" className="input" value={form.kind} onChange={(e) => set('kind', e.target.value)}>
{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
<div><label className="label" htmlFor="pc">{t('don.person')}</label><input id="pc" className="input"
value={form.contact_person} onChange={(e) => set('contact_person', e.target.value)} /></div>
<div><label className="label" htmlFor="pp">{t('don.phone')}</label><input id="pp" className="input" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} /></div>
<div><label className="label" htmlFor="pw">{t('don.wa')}</label><input id="pw" className="input" inputMode="tel" value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} placeholder={form.phone} /></div>
</div>
<div><label className="label" htmlFor="pe">{t('c.email')}</label><input id="pe" className="input" type
="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></div>
<div><label className="label" htmlFor="pa">{t('don.address')}</label><input id="pa" className="input" value={form.address} onChange={(e) => set('address', e.target.value)} /></div>
<div className="grid grid-cols-2 gap-3">
<div><label className="label" htmlFor="pcity">City</label><input id="pcity" className="input" value=
{form.city} onChange={(e) => set('city', e.target.value)} /></div>
<div><label className="label" htmlFor="ph">{t('don.hours')}</label><input id="ph" className="input" value={form.hours} onChange={(e) => set('hours', e.target.value)} placeholder="e.g. 10 am to 6 pm" /></div>
</div>
<div><label className="label" htmlFor="pacc">{t('don.accepts')}</label><input id="pacc" className="inpu
t" value={form.accepts} onChange={(e) => set('accepts', e.target.value)} placeholder="e.g. packaged food, dry stapl
es. No cooked food" /></div>
<div><label className="label" htmlFor="pnote">{t('don.notes')}</label><input id="pnote" className="inpu
t" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></div>
{msg && <p role="alert" className="text-sm text-rust">{msg}</p>}
<div className="flex gap-2"><button className="btn-ghost" onClick={() => setForm(null)}>{t('c.cancel')}
</button><button className="btn-primary flex-1" disabled={busy} onClick={savePartner}>{busy ? '…' : t('c.save')}</button></div>
</div>
)}
</Sheet>
</div>
);
}
function PartnerCard({ p, km, onEdit, onRemove }: { p: Partner; km: number | null; onEdit: () => void; onRemove: ()=> void }) {
const { t } = useLang();
const [map, setMap] = useState(false);
const where = [p.address, p.city].filter(Boolean).join(', ');
const call = telLink(p.phone), wa = whatsappLink(p.whatsapp || p.phone, 'Hello, we have some surplus food we would like to donate. Can you accept it today?');
const dir = validLatLng(p.lat, p.lng) || where ? directionsLink({ lat: p.lat, lng: p.lng, text: `${p.name} ${where}` }) : '';
return (
<li className="card space-y-2">
<div className="flex items-start gap-2">
<div className="min-w-0">
<h3 className="text-base leading-tight">{p.name}</h3>
<div className="text-xs text-bark/70">{KIND_LABEL[p.kind] ?? p.kind}{km != null ? ` · ${fmtKm(km)} ${t
('c.kmAway')}` : ''}{p.contact_person ? ` · ${p.contact_person}` : ''}</div>
</div>
<div className="ml-auto flex gap-3 text-xs shrink-0"><button className="underline" onClick={onEdit}>{t('c.edit')}</button><button className="underline text-rust" onClick={onRemove}>{t('c.remove')}</button></div>
</div>
{where && <p className="text-sm">{where}</p>}
{(p.hours || p.accepts) && <p className="text-xs text-bark/80">{[p.hours && `${t('don.hours')}: ${p.hours}`,p.accepts && `${t('don.accepts')}: ${p.accepts}`].filter(Boolean).join(' · ')}</p>}
{p.notes && <p className="text-xs text-bark/70">{p.notes}</p>}
<div className="flex flex-wrap gap-2">
{call && <a className="btn-primary !py-1.5" href={call}>{t('c.call')}{p.phone ? ` · ${p.phone}` : ''}</a>}
{wa && <a className="btn-ghost !py-1.5" href={wa} target="_blank" rel="noreferrer">{t('c.whatsapp')}</a>}
{p.email && <a className="btn-ghost !py-1.5" href={`mailto:${p.email}`}>{t('c.email')}</a>}
{dir && <a className="btn-ghost !py-1.5" href={dir} target="_blank" rel="noreferrer">{t('c.directions')}</a
>}
{validLatLng(p.lat, p.lng) && <button className="btn-ghost !py-1.5" onClick={() => setMap((m) => !m)}>{t('deals.map')}</button>}
</div>
{map && validLatLng(p.lat, p.lng) && <iframe title={p.name} loading="lazy" src={osmEmbed({ lat: p.lat!, lng:
p.lng! })} className="w-full h-44 rounded-xl border border-sand" />}
</li>
);
}
function Nearby({ shopPos, saved, onSaved }: { shopPos: LatLng | null; saved: Set<string>; onSaved: () => void }) {
const { t } = useLang();
const [origin, setOrigin] = useState<LatLng | null>(shopPos);
const [radius, setRadius] = useState(5);
const [rows, setRows] = useState<NearbyPlace[] | null>(null);
const [busy, setBusy] = useState(false);
const [err, setErr] = useState<string | null>(null);
const [done, setDone] = useState<Set<string>>(new Set());
useEffect(() => { if (shopPos && !origin) setOrigin(shopPos); }, [shopPos, origin]);
async function search(from: LatLng | null = origin) {
if (!from) { setErr(t('don.needLoc')); return; }
setBusy(true); setErr(null);
try { setRows(await findNearby(from, radius)); } catch (e: any) { setErr(e.message); }
setBusy(false);
}
async function useMe() {
try { const p = await currentPosition(); setOrigin(p); await search(p); } catch (e: any) { setErr(e.message); }
}
async function save(p: NearbyPlace) {
const { error } = await supabase().from('donation_partners').insert({
name: p.name, kind: p.kind, phone: p.phone, email: p.email, address: p.address, hours: p.hours, notes: p.website, lat: p.lat, lng: p.lng, source: 'osm', osm_id: p.osmId,
});
if (error && (error as any).code !== '23505') setErr(friendlyError(error)); else { setDone((d) => new Set(d).add(p.osmId)); onSaved(); }
}
return (
<div className="space-y-3">
<div className="card flex flex-wrap gap-2 items-end">
<div><label className="label" htmlFor="rad">{t('don.radius')}</label>
<select id="rad" className="input !w-auto" value={radius} onChange={(e) => setRadius(+e.target.value)}>
{[2, 5, 10, 20].map((n) => <option key={n} value={n}>{n} km</option>)}</select></div>
<button className="btn-primary" disabled={busy} onClick={() => search()}>{busy ? '…' : t('don.findBtn')}</button>
<button className="btn-ghost" disabled={busy} onClick={useMe}>{t('don.useMe')}</button>
</div>
<p className="text-xs text-bark/70">{t('don.osmNote')}</p>
{err && <p role="alert" className="text-sm text-rust">{err}</p>}
{rows && !rows.length && <p className="card text-sm text-center">Nothing listed within {radius} km on the ma
p. Try a bigger distance, or add your own contacts.</p>}
{rows && rows.length > 0 && (
<ul className="space-y-2">
{rows.map((p) => {
const isSaved = saved.has(p.osmId) || done.has(p.osmId);
const call = telLink(p.phone);
return (
<li key={p.osmId} className="card space-y-1.5">
<div className="flex gap-2 items-start">
<div className="min-w-0"><div className="font-medium leading-tight">{p.name}</div>
<div className="text-xs text-bark/70">{KIND_LABEL[p.kind] ?? p.kind} · {fmtKm(p.km)} {t('c.kmAway')}</div></div>
<button className="btn-ghost !py-1 ml-auto shrink-0" disabled={isSaved} onClick={() => save(p)}>
{isSaved ? t('don.saved') : t('don.saveAs')}</button>
</div>
{p.address && <p className="text-sm">{p.address}</p>}
{p.hours && <p className="text-xs text-bark/75">{t('don.hours')}: {p.hours}</p>}
<div className="flex flex-wrap gap-2">
{call && <a className="btn-primary !py-1.5" href={call}>{t('c.call')} · {p.phone}</a>}
<a className="btn-ghost !py-1.5" href={directionsLink({ lat: p.lat, lng: p.lng })} target="_blan
k" rel="noreferrer">{t('c.directions')}</a>
{p.website && /^https?:\/\//.test(p.website) && <a className="btn-ghost !py-1.5" href={p.website}
target="_blank" rel="noreferrer">Website</a>}
</div>
</li>
);
})}
</ul>
)}
</div>
);
}
function Log({ rows }: { rows: LogRow[] | null }) {
const { t } = useLang();
if (rows == null) return <p className="text-sm text-bark/70">{t('c.loading')}</p>;
if (!rows.length) return <Empty art={<Leaf />} title={t('don.logEmpty')} />;
const kg = rows.reduce((s, r) => s + r.quantity * Number(r.batches?.products?.unit_weight_kg ?? 0), 0);
const units = rows.reduce((s, r) => s + r.quantity, 0);
return (
<div className="space-y-3">
<div className="card flex gap-6"><div><div className="text-xs uppercase text-bark/75">{t('don.total')}</div><
div className="font-display text-2xl">{units} {t('impact.units')}{kg > 0 ? ` · ${kg.toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg` : ''}</div></div></div>
<div className="card !p-0 overflow-hidden">
<table className="w-full text-sm">
<thead className="bg-cream text-left text-xs uppercase tracking-wide text-bark/80"><tr><th className="p3">Date</th><th className="p-3">Item</th><th className="p-3 text-right">Qty</th><th className="p-3">{t('impact.donatedTo')}</th></tr></thead>
<tbody>{rows.map((r) => (
<tr key={r.id} className="border-t border-sand">
<td className="p-3 whitespace-nowrap">{fmtDate(r.at.slice(0, 10), { day: 'numeric', month: 'short'
})}</td>
<td className="p-3">{r.batches?.products?.name ?? '—'}</td>
<td className="p-3 text-right tabular-nums">{r.quantity}</td>
<td className="p-3">{r.donation_partners?.name || r.recipient_name || <span className="text-bark/60">
—</span>}</td>
</tr>))}</tbody>
</table>
</div>
</div>
);
}