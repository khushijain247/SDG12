'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { priceInventory, type BatchRow, type PricedBatch, type ProductRow, type SettingRow } from '@/lib/pricing';

export type Member = { user_id: string; store_id: string; role: 'owner' | 'staff'; email: string | null };
export type StoreSettings = { p_full: number; ef_source: string };

type Ctx = {
  session: Session;
  member: Member;
  store: { id: string; name: string; city: string | null } | null;
  products: ProductRow[];
  batches: BatchRow[];
  settings: SettingRow[];
  storeSettings: StoreSettings;
  priced: PricedBatch[];
  loading: boolean;
  /** true while the realtime channel is connected */
  live: boolean;
  /** increments after every successful sync; use it to refetch your own page data */
  syncKey: number;
  lastSync: Date | null;
  error: string | null;
  reload: () => Promise<void>;
};

const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside provider');
  return c;
};

// Tables whose changes should refresh the app on every open device.
const LIVE_TABLES = ['stores', 'products', 'batches', 'category_settings', 'store_settings', 'stock_adjustments'] as const;

export function StoreProvider({ session, member, children }: { session: Session; member: Member; children: React.ReactNode }) {
  const [store, setStore] = useState<Ctx['store']>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [settings, setSettings] = useState<SettingRow[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({ p_full: 0.2, ef_source: '' });
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const [syncKey, setSyncKey] = useState(0);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reqId = useRef(0);

  const reload = useCallback(async () => {
    const id = ++reqId.current; // ignore out-of-order responses
    const sb = supabase();
    try {
      const results = await Promise.all([
        sb.from('stores').select('id,name,city').maybeSingle(),
        sb.from('products').select('*').order('name'),
        sb.from('batches').select('*').order('expiry_date'),
        sb.from('category_settings').select('*'),
        sb.from('store_settings').select('*').maybeSingle(),
      ]);
      if (id !== reqId.current) return;
      const [st, p, b, s, ss] = results;
      const failed = results.find((r) => r.error)?.error;
      if (failed) { setError(failed.message); return; }
      setStore(st.data);
      setProducts((p.data ?? []).map((x) => ({ ...x, mrp: Number(x.mrp), unit_weight_kg: Number(x.unit_weight_kg) })));
      setBatches((b.data ?? []).map((x) => ({ ...x, cost_price: Number(x.cost_price) })));
      setSettings((s.data ?? []).map((x) => ({ ...x, t_days: +x.t_days, d_max: +x.d_max, k: +x.k, delta: +x.delta })));
      if (ss.data) setStoreSettings({ p_full: Number(ss.data.p_full), ef_source: ss.data.ef_source });
      setError(null);
      setLastSync(new Date());
      setSyncKey((k) => k + 1);
    } catch (e: any) {
      if (id === reqId.current) setError(e?.message ?? 'Network error');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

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

  const priced = useMemo(() => priceInventory(products, batches, settings), [products, batches, settings, tick]);

  // ── Log a PriceEvent whenever a batch's price differs from its last logged price ──
  const sig = useMemo(
    () => priced.filter((b) => b.quantity > 0 && b.result.price != null).map((b) => `${b.id}:${b.result.price}:${b.result.source}`).join('|'),
    [priced],
  );
  const logging = useRef(false);
  useEffect(() => {
    if (loading || !sig || logging.current) return;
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
  }, [sig, loading]);

  return (
    <StoreCtx.Provider value={{ session, member, store, products, batches, settings, storeSettings, priced, loading, live, syncKey, lastSync, error, reload }}>
      {children}
    </StoreCtx.Provider>
  );
}
