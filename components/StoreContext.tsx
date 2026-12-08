'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { priceInventory, type BatchRow, type PricedBatch, type ProductRow, type SettingRow } from '@/lib/pricing';
import { flushQueue, loadQueue, newId, pendingByBatch, saveQueue, type Adjustment, type Reason } from '@/lib/offline';
import { friendlyError, isNetworkError } from '@/lib/messages';
import { tr } from '@/lib/i18n';

export type Member = { user_id: string; store_id: string; role: 'owner' | 'staff'; email: string | null };
export type StoreSettings = { p_full: number; ef_source: string };
export type StoreInfo = { id: string; name: string; city: string | null; phone?: string | null; address?: string | null; hours?: string | null; lat?: number | null; lng?: number | null; listed?: boolean };

export type SaleInput = { batch_id: string; quantity: number; reason: Reason; unit_price: number | null; discount: number; label: string; recipient?: string | null };
export type Partner = { id: string; name: string; kind: string; phone: string | null; address: string | null; hours: string | null; notes: string | null; lat: number | null; lng: number | null };
/** queued = saved on this phone because the internet is down. id is what Undo needs (null = undo not available). */
export type SaleOutcome = { queued: boolean; id: string | null };

type Ctx = {
  session: Session;
  member: Member;
  store: StoreInfo | null;
  products: ProductRow[];
  batches: BatchRow[];
  settings: SettingRow[];
  storeSettings: StoreSettings;
  partners: Partner[];
  priced: PricedBatch[];
  loading: boolean;
  /** true while the realtime channel is connected */
  live: boolean;
  /** increments after every successful sync; use it to refetch your own page data */
  syncKey: number;
  lastSync: Date | null;
  error: string | null;
  notice: string | null;
  dismissNotice: () => void;
  reload: () => Promise<void>;
  /** false while the phone has no internet */
  online: boolean;
  /** sales saved on this phone, waiting to upload */
  pending: number;
  uploadNow: () => Promise<void>;
  /** the database still needs supabase/migration-friendly.sql */
  needsUpdate: boolean;
  /** Record a sale/donation/etc. Works offline. Throws a plain-language Error if it can't be recorded. */
  recordAdjustment: (a: SaleInput) => Promise<SaleOutcome>;
  /** Take back something recorded by mistake. Throws a plain-language Error if it can't. */
  undoAdjustment: (id: string) => Promise<void>;
};

const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside provider');
  return c;
};

// Tables whose changes should refresh the app on every open device.
const LIVE_TABLES = ['stores', 'products', 'batches', 'category_settings', 'store_settings', 'stock_adjustments', 'donation_partners', 'members', 'staff_invites'] as const;

export function StoreProvider({ session, member, children }: { session: Session; member: Member; children: React.ReactNode }) {
  const [store, setStore] = useState<Ctx['store']>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [settings, setSettings] = useState<SettingRow[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({ p_full: 0.2, ef_source: '' });
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const [syncKey, setSyncKey] = useState(0);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [online, setOnline] = useState(true);
  const [queue, setQueue] = useState<Adjustment[]>([]);
  const [needsUpdate, setNeedsUpdate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const reqId = useRef(0);
  const flushing = useRef(false);

  const reload = useCallback(async () => {
    const id = ++reqId.current; // ignore out-of-order responses
    const sb = supabase();
    try {
      let stRes = await sb.from('stores').select('id,name,city,phone,address,hours,lat,lng,listed').maybeSingle();
      if (stRes.error && /phone|address|hours|column/i.test(stRes.error.message)) {
        // older database without the contact columns: still work, and tell the owner an update is needed
        setNeedsUpdate(true);
        stRes = await sb.from('stores').select('id,name,city').maybeSingle() as typeof stRes;
      } else if (!stRes.error) setNeedsUpdate(false);
      const results = await Promise.all([
        Promise.resolve(stRes),
        sb.from('products').select('*').order('name'),
        sb.from('batches').select('*').order('expiry_date'),
        sb.from('category_settings').select('*'),
        sb.from('store_settings').select('*').maybeSingle(),
      ]);
      if (id !== reqId.current) return;
      // the donation list is optional: older databases don't have the table yet
      const pr = await sb.from('donation_partners').select('*').order('name');
      if (!pr.error) setPartners((pr.data ?? []).map((x: any) => ({ ...x, lat: x.lat == null ? null : Number(x.lat), lng: x.lng == null ? null : Number(x.lng) })));
      const [st, p, b, s, ss] = results;
      const failed = results.find((r) => r.error)?.error;
      if (failed) { setError(friendlyError(failed)); return; }
      setStore(st.data);
      setProducts((p.data ?? []).map((x) => ({ ...x, mrp: Number(x.mrp), unit_weight_kg: Number(x.unit_weight_kg) })));
      setBatches((b.data ?? []).map((x) => ({ ...x, cost_price: Number(x.cost_price) })));
      setSettings((s.data ?? []).map((x) => ({ ...x, t_days: +x.t_days, d_max: +x.d_max, k: +x.k, delta: +x.delta })));
      if (ss.data) setStoreSettings({ p_full: Number(ss.data.p_full), ef_source: ss.data.ef_source });
      setError(null);
      setLastSync(new Date());
      setSyncKey((k) => k + 1);
    } catch (e: any) {
      if (id === reqId.current) setError(friendlyError(e));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // ── Offline: sales saved on this phone are uploaded automatically when the internet is back ──
  const uploadNow = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      if (!loadQueue().length) { setQueue([]); return; }
      const res = await flushQueue(supabase());
      setQueue(loadQueue());
      if (res.rejected.length) {
        setNotice(tr('notice.rejected', { n: res.rejected.length, items: res.rejected.map((r) => r.label).join(', ') }));
      }
      if (res.sent || res.rejected.length) await reload();
    } finally { flushing.current = false; }
  }, [reload]);

  useEffect(() => {
    setQueue(loadQueue());
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
    const up = () => { setOnline(true); uploadNow(); };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    const i = setInterval(() => { if (loadQueue().length) uploadNow(); }, 20_000);
    uploadNow();
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); clearInterval(i); };
  }, [uploadNow]);

  const recordAdjustment = useCallback(async (a: SaleInput): Promise<SaleOutcome> => {
    const client_id = newId();
    const row = { batch_id: a.batch_id, quantity: a.quantity, reason: a.reason, unit_price: a.unit_price, discount: a.discount, ...(a.recipient ? { recipient: a.recipient } : {}) };
    const queueIt = () => {
      const next = [...loadQueue(), { ...a, client_id, at: new Date().toISOString() }];
      saveQueue(next); setQueue(next);
      return { queued: true, id: client_id };
    };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return queueIt();
    let { error } = await supabase().from('stock_adjustments').insert({ ...row, client_id });
    let undoable = true;
    if (error && /client_id/i.test(error.message)) { // database not updated yet: save without undo support
      setNeedsUpdate(true);
      ({ error } = await supabase().from('stock_adjustments').insert(row));
      undoable = false;
    }
    if (error) {
      if (isNetworkError(error)) return queueIt();
      throw new Error(friendlyError(error));
    }
    return { queued: false, id: undoable ? client_id : null };
  }, []);

  const undoAdjustment = useCallback(async (id: string) => {
    const waiting = loadQueue();
    if (waiting.some((x) => x.client_id === id)) { // never uploaded: just forget it
      const next = waiting.filter((x) => x.client_id !== id);
      saveQueue(next); setQueue(next);
      return;
    }
    const { data, error } = await supabase().from('stock_adjustments').delete().eq('client_id', id).select('id');
    if (error) throw new Error(friendlyError(error));
    if (!data?.length) throw new Error(tr('undo.already'));
    await reload();
  }, [reload]);

  // ── Realtime: any change by any staff device refreshes this one ──
  useEffect(() => {
    const sb = supabase();
    let t: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(t); t = setTimeout(reload, 400); }; // batch bursts of changes
    let ch = sb.channel(`store-${member.store_id}`);
    for (const table of LIVE_TABLES) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, soon);
    ch.subscribe((status) => {
      const ok = status === 'SUBSCRIBED';
      setLive(ok);
      if (ok) reload(); // catch anything missed while connecting
    });
    const refresh = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
      sb.removeChannel(ch);
    };
  }, [reload, member.store_id]);

  // Fallback: if the realtime channel is down, poll every 30 s
  useEffect(() => {
    if (live) return;
    const i = setInterval(reload, 30_000);
    return () => clearInterval(i);
  }, [live, reload]);

  // Re-price every minute so status and prices step down as dates get close
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 60_000); return () => clearInterval(t); }, []);

  // Sales waiting to upload are already taken off the shelf here, so counts stay right while offline.
  const shownBatches = useMemo(() => {
    if (!queue.length) return batches;
    const gone = pendingByBatch(queue);
    return batches.map((b) => (gone.has(b.id) ? { ...b, quantity: Math.max(0, b.quantity - gone.get(b.id)!) } : b));
  }, [batches, queue]);
  const priced = useMemo(() => priceInventory(products, shownBatches, settings), [products, shownBatches, settings, tick]);

  // ── Log a PriceEvent whenever a batch's price differs from its last logged price ──
  const sig = useMemo(
    () => priced.filter((b) => b.quantity > 0 && b.result.price != null).map((b) => `${b.id}:${b.result.price}:${b.result.source}`).join('|'),
    [priced],
  );
  const logging = useRef(false);
  useEffect(() => {
    if (loading || !sig || logging.current || !online) return;
    logging.current = true;
    (async () => {
      try {
        const sb = supabase();
        const liveBatches = priced.filter((b) => b.quantity > 0 && b.result.price != null);
        const last = new Map<string, number>();
        // chunked: a long .in() list would overflow the URL length limit
        for (let i = 0; i < liveBatches.length; i += 50) {
          const ids = liveBatches.slice(i, i + 50).map((b) => b.id);
          const { data } = await sb.from('price_events').select('batch_id,price,at').in('batch_id', ids).order('at', { ascending: false }).limit(1000);
          for (const e of data ?? []) if (!last.has(e.batch_id)) last.set(e.batch_id, Number(e.price));
        }
        const rows = liveBatches
          .filter((b) => last.get(b.id) !== b.result.price)
          .map((b) => ({
            batch_id: b.id, price: b.result.price, discount: Number(b.result.discount.toFixed(4)),
            source: b.result.source, reason: b.result.source === 'override' ? b.override_reason : null,
          }));
        if (rows.length) await sb.from('price_events').insert(rows);
      } finally {
        logging.current = false;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, loading, online]);

  return (
    <StoreCtx.Provider value={{ session, member, store, products, batches: shownBatches, settings, storeSettings, partners, priced, loading, live, syncKey, lastSync, error, notice, dismissNotice: () => setNotice(null), reload, online, pending: queue.length, uploadNow, needsUpdate, recordAdjustment, undoAdjustment }}>
      {children}
    </StoreCtx.Provider>
  );
}
