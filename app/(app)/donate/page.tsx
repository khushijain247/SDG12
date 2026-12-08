'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore, type Partner } from '@/components/StoreContext';
import { useT } from '@/components/LangProvider';
import { PageTitle } from '@/components/ui';
import { friendlyError } from '@/lib/messages';
import { directionsUrl, distanceKm, findNearby, formatKm, getPosition, geocode, hasPoint, mapSearchUrl, telHref, whatsappUrl, type LatLng, type NearbyPlace } from '@/lib/geo';
import { NATIONAL_ORGS } from '@/lib/directory';
import { fmtDate, dayIST } from '@/lib/time';

const KINDS: [string, string][] = [
  ['NGO', 'ngo'], ['Food bank', 'foodbank'], ['Community kitchen', 'kitchen'], ['Shelter', 'shelter'],
  ['Children’s home', 'children'], ['Old-age home', 'oldage'], ['Other', 'other'],
];
const MAP_QUERIES: [string, string][] = [
  ['food bank', 'foodbank'], ['NGO that collects surplus food', 'ngo'], ['community kitchen', 'kitchen'],
  ['old age home', 'oldage'], ['children home orphanage', 'children'], ['night shelter', 'shelter'],
];
type Draft = { id?: string; name: string; kind: string; phone: string; address: string; hours: string; notes: string; lat: number | null; lng: number | null };
const EMPTY: Draft = { name: '', kind: 'NGO', phone: '', address: '', hours: '', notes: '', lat: null, lng: null };
type Log = { at: string; quantity: number; recipient: string | null; item: string };

export default function DonatePage() {
  const t = useT();
  const { partners, store, reload, syncKey } = useStore();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [radius, setRadius] = useState(5);
  const [nearby, setNearby] = useState<NearbyPlace[] | null>(null);
  const [nearMsg, setNearMsg] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [log, setLog] = useState<Log[]>([]);

  const shopPoint: LatLng | null = hasPoint(store) ? { lat: store.lat as number, lng: store.lng as number } : null;
  const where = shopPoint ? `${shopPoint.lat},${shopPoint.lng}` : [store?.address, store?.city].filter(Boolean).join(', ') || 'me';
  const kindLabel = (k: string) => { const hit = KINDS.find(([v]) => v === k); return hit ? t(`dn.kind.${hit[1]}`) : k; };

  // donation log: refreshes whenever anything changes on any device
  useEffect(() => {
    let alive = true;
    supabase().from('stock_adjustments').select('at,quantity,recipient,batches(products(name))').eq('reason', 'donated').order('at', { ascending: false }).limit(15)
      .then(({ data, error }) => {
        if (!alive || error) return;
        setLog((data ?? []).map((r: any) => ({ at: r.at, quantity: r.quantity, recipient: r.recipient ?? null, item: r.batches?.products?.name ?? '—' })));
      });
    return () => { alive = false; };
  }, [syncKey]);

  async function savePartner() {
    if (!draft) return;
    if (!draft.name.trim()) { setErr(t('dn.v.name')); return; }
    setBusy(true); setErr(null);
    try {
      let { lat, lng } = draft;
      if ((lat == null || lng == null) && draft.address.trim()) {
        try { const p = await geocode(`${draft.address}, ${store?.city ?? ''}`); if (p) { lat = p.lat; lng = p.lng; } } catch { /* the address is still saved */ }
      }
      const row = { name: draft.name.trim(), kind: draft.kind, phone: draft.phone.trim(), address: draft.address.trim(), hours: draft.hours.trim(), notes: draft.notes.trim(), lat, lng };
      const sb = supabase();
      const { error } = draft.id ? await sb.from('donation_partners').update(row).eq('id', draft.id) : await sb.from('donation_partners').insert(row);
      if (error) setErr(friendlyError(error)); else { setDraft(null); await reload(); }
    } catch (e) { setErr(friendlyError(e)); }
    setBusy(false);
  }
  async function removePartner(p: Partner) {
    if (!window.confirm(t('dn.confirmDelete', { name: p.name }))) return;
    const { error } = await supabase().from('donation_partners').delete().eq('id', p.id);
    if (error) setErr(friendlyError(error)); else reload();
  }

  async function search() {
    setSearching(true); setNearMsg(null); setNearby(null);
    try {
      let origin = shopPoint;
      if (!origin) { try { origin = await getPosition(); } catch { setNearMsg(t('dn.needLoc')); setSearching(false); return; } }
      const res = await findNearby(origin, radius);
      setNearby(res);
      if (!res.length) setNearMsg(t('dn.nearby.none', { n: radius }));
    } catch { setNearMsg(t('dn.nearby.fail')); }
    setSearching(false);
  }
  async function addPlace(p: NearbyPlace) {
    const kind = KINDS.some(([v]) => v === p.kind) ? p.kind : 'Other';
    const { error } = await supabase().from('donation_partners').insert({ name: p.name, kind, phone: p.phone, address: p.address, hours: p.hours, notes: p.website, lat: p.lat, lng: p.lng });
    if (error) setErr(friendlyError(error)); else reload();
  }

  const inList = (name: string) => partners.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase());
  const field = (k: keyof Draft, v: string) => setDraft((d) => d && { ...d, [k]: v });

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-6">
      <PageTitle title={t('dn.title')} sub={t('dn.sub')} />
      <p className="text-xs bg-sage/20 text-olive rounded-xl px-3 py-2">{t('dn.safety')}</p>
      {err && <p role="alert" className="text-sm text-rust bg-rust/10 rounded-xl px-3 py-2">{err} <button className="underline ml-1" onClick={() => setErr(null)}>{t('common.ok')}</button></p>}

      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg">{t('dn.partners')}</h2>
          {!draft && <button className="btn-primary" onClick={() => setDraft({ ...EMPTY })}>{t('dn.add')}</button>}
        </div>

        {draft && (
          <div className="rounded-2xl bg-cream p-3 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className="label" htmlFor="pn">{t('dn.name')} *</label><input id="pn" className="input" value={draft.name} onChange={(e) => field('name', e.target.value)} /></div>
              <div><label className="label" htmlFor="pk">{t('dn.kind')}</label>
                <select id="pk" className="input" value={draft.kind} onChange={(e) => field('kind', e.target.value)}>{KINDS.map(([v, id]) => <option key={v} value={v}>{t(`dn.kind.${id}`)}</option>)}</select></div>
              <div><label className="label" htmlFor="pp">{t('dn.phone')}</label><input id="pp" className="input" inputMode="tel" value={draft.phone} onChange={(e) => field('phone', e.target.value)} /></div>
              <div><label className="label" htmlFor="ph">{t('dn.hours')}</label><input id="ph" className="input" value={draft.hours} onChange={(e) => field('hours', e.target.value)} /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="pa">{t('dn.address')}</label><input id="pa" className="input" value={draft.address} onChange={(e) => { field('address', e.target.value); setDraft((d) => d && { ...d, lat: null, lng: null }); }} /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="pt">{t('dn.notes')}</label><input id="pt" className="input" value={draft.notes} onChange={(e) => field('notes', e.target.value)} /></div>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" disabled={busy} onClick={savePartner}>{busy ? t('common.saving') : t('dn.save')}</button>
              <button className="btn-ghost" onClick={() => { setDraft(null); setErr(null); }}>{t('common.cancel')}</button>
            </div>
          </div>
        )}

        {!partners.length && !draft ? <p className="text-sm text-bark/70">{t('dn.partners.empty')}</p> : (
          <ul className="divide-y divide-sand">
            {partners.map((p) => {
              const km = shopPoint && hasPoint(p) ? formatKm(distanceKm(shopPoint, p)) : null;
              const tel = telHref(p.phone), wa = whatsappUrl(p.phone);
              return (
                <li key={p.id} className="py-3 space-y-1">
                  <div className="flex items-start gap-2 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium">{p.name} <span className="chip bg-sand ml-1">{kindLabel(p.kind)}</span></div>
                      <div className="text-xs text-bark/75">{[p.address, km && t('dn.distance', { d: km }), p.hours].filter(Boolean).join(' · ')}</div>
                      {p.notes && <div className="text-xs text-bark/75 break-words">{p.notes}</div>}
                    </div>
                    <span className="flex gap-3 text-xs">
                      <button className="underline" onClick={() => setDraft({ id: p.id, name: p.name, kind: p.kind, phone: p.phone ?? '', address: p.address ?? '', hours: p.hours ?? '', notes: p.notes ?? '', lat: p.lat, lng: p.lng })}>{t('dn.edit')}</button>
                      <button className="underline text-rust" onClick={() => removePartner(p)}>{t('common.remove')}</button>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {tel && <a className="btn-ghost !py-1.5 !px-3 text-sm" href={tel}>{t('common.call')}</a>}
                    {wa && <a className="btn-ghost !py-1.5 !px-3 text-sm" href={wa} target="_blank" rel="noreferrer">{t('common.whatsapp')}</a>}
                    {(hasPoint(p) || p.address) && <a className="btn-ghost !py-1.5 !px-3 text-sm" href={directionsUrl({ lat: p.lat, lng: p.lng, label: `${p.name} ${p.address ?? ''}` })} target="_blank" rel="noreferrer">{t('common.directions')}</a>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card space-y-3">
        <div><h2 className="text-lg">{t('dn.nearby')}</h2><p className="text-xs text-bark/70">{t('dn.nearby.sub')}</p></div>
        <div className="flex flex-wrap items-end gap-2">
          <div><label className="label" htmlFor="rad">{t('dn.radius')}</label>
            <select id="rad" className="input !w-auto" value={radius} onChange={(e) => setRadius(+e.target.value)}>{[2, 5, 10, 20].map((n) => <option key={n} value={n}>{t('dn.km', { n })}</option>)}</select></div>
          <button className="btn-primary" onClick={search} disabled={searching}>{searching ? t('dn.finding') : t('dn.find')}</button>
        </div>
        {nearMsg && <p role="status" className="text-sm text-bark/80">{nearMsg}</p>}
        {nearby && nearby.length > 0 && (
          <ul className="divide-y divide-sand">
            {nearby.slice(0, 25).map((p) => (
              <li key={p.id} className="py-2 flex items-start gap-2 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm">{p.name} <span className="chip bg-sand ml-1">{p.kind}</span> <span className="text-xs text-bark/70">{formatKm(p.km)}</span></div>
                  <div className="text-xs text-bark/75">{[p.address, p.phone, p.hours].filter(Boolean).join(' · ')}</div>
                </div>
                <span className="flex gap-2 text-xs items-center">
                  {telHref(p.phone) && <a className="underline" href={telHref(p.phone)}>{t('common.call')}</a>}
                  <a className="underline" href={directionsUrl({ lat: p.lat, lng: p.lng, label: p.name })} target="_blank" rel="noreferrer">{t('common.directions')}</a>
                  {p.website && <a className="underline" href={p.website} target="_blank" rel="noreferrer">{t('dn.web')}</a>}
                  {inList(p.name) ? <span className="text-olive">{t('dn.added')}</span> : <button className="btn-ghost !py-1 !px-2.5 text-xs" onClick={() => addPlace(p)}>{t('dn.addToList')}</button>}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-sand pt-3">
          <h3 className="text-base">{t('dn.maps')}</h3>
          <p className="text-xs text-bark/70 mb-2">{t('dn.maps.sub')}</p>
          <div className="flex flex-wrap gap-2">
            {MAP_QUERIES.map(([q, id]) => <a key={id} className="btn-ghost !py-1.5 !px-3 text-sm" href={mapSearchUrl(`${q} near ${where}`)} target="_blank" rel="noreferrer">{t(`dn.q.${id}`)}</a>)}
          </div>
        </div>
      </section>

      <section className="card space-y-2">
        <div><h2 className="text-lg">{t('dn.orgs')}</h2><p className="text-xs text-bark/70">{t('dn.orgs.sub')}</p></div>
        <ul className="divide-y divide-sand">
          {NATIONAL_ORGS.map((o) => (
            <li key={o.id} className="py-2 flex items-start gap-2 flex-wrap">
              <div className="flex-1 min-w-0"><div className="font-medium text-sm">{o.name}</div><div className="text-xs text-bark/75">{t(`dn.org.${o.about}`)}</div></div>
              <span className="flex gap-3 text-xs">
                <a className="underline" href={o.site} target="_blank" rel="noreferrer">{t('dn.visit')}</a>
                {o.about !== 'fssai' && <a className="underline" href={mapSearchUrl(`${o.name} near ${where}`)} target="_blank" rel="noreferrer">{t('dn.findNear')}</a>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-2">
        <h2 className="text-lg">{t('dn.log')}</h2>
        {!log.length ? <p className="text-sm text-bark/70">{t('dn.log.empty')}</p> : (
          <ul className="divide-y divide-sand text-sm">
            {log.map((l, i) => (
              <li key={i} className="py-2 flex justify-between gap-3">
                <span>{t('dn.log.line', { qty: l.quantity, item: l.item, who: l.recipient || t('dn.log.unknown') })}</span>
                <span className="text-xs text-bark/70 shrink-0">{fmtDate(dayIST(l.at))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
