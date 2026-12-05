'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  reload: () => Promise<void>;
};

const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside provider');
  return c;
};

export function StoreProvider({ session, member, children }: { session: Session; member: Member; children: React.ReactNode }) {
  const [store, setStore] = useState<Ctx['store']>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [settings, setSettings] = useState<SettingRow[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({ p_full: 0.2, ef_source: '' });
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const reload = useCallback(async () => {
    const sb = supabase();
    const [st, p, b, s, ss] = await Promise.all([
      sb.from('stores').select('id,name,city').maybeSingle(),
      sb.from('products').select('*').order('name'),
      sb.from('batches').select('*').order('expiry_date'),
      sb.from('category_settings').select('*'),
      sb.from('store_settings').select('*').maybeSingle(),
    ]);
    setStore(st.data);
    setProducts((p.data ?? []).map((x) => ({ ...x, mrp: Number(x.mrp), unit_weight_kg: Number(x.unit_weight_kg) })));
    setBatches((b.data ?? []).map((x) => ({ ...x, cost_price: Number(x.cost_price) })));
    setSettings((s.data ?? []).map((x) => ({ ...x, t_days: +x.t_days, d_max: +x.d_max, k: +x.k, delta: +x.delta })));
    if (ss.data) setStoreSettings({ p_full: Number(ss.data.p_full), ef_source: ss.data.ef_source });
    setLoading(false);
  }, []);

  useEffect(() => { reload(); }, [reload]);
  // Re-price every 10 minutes while the app is open (prices are live from the formula)
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 600_000); return () => clearInterval(t); }, []);

  const priced = useMemo(() => priceInventory(products, batches, settings), [products, batches, settings, tick]);

  // Log a PriceEvent whenever a batch's price differs from its last logged price
  useEffect(() => {
    if (loading || !priced.length) return;
    (async () => {
      const sb = supabase();
      const live = priced.filter((b) => b.quantity > 0 && b.result.price != null);
      if (!live.length) return;
      const { data } = await sb.from('price_events').select('batch_id,price,at')
        .in('batch_id', live.map((b) => b.id)).order('at', { ascending: false }).limit(2000);
      const last = new Map<string, number>();
      for (const e of data ?? []) if (!last.has(e.batch_id)) last.set(e.batch_id, Number(e.price));
      const rows = live
        .filter((b) => last.get(b.id) !== b.result.price)
        .map((b) => ({
          batch_id: b.id, price: b.result.price, discount: Number(b.result.discount.toFixed(4)),
          source: b.result.source, reason: b.result.source === 'override' ? b.override_reason : null,
        }));
      if (rows.length) await sb.from('price_events').insert(rows);
    })();
  }, [priced, loading]);

  return (
    <StoreCtx.Provider value={{ session, member, store, products, batches, settings, storeSettings, priced, loading, reload }}>
      {children}
    </StoreCtx.Provider>
  );
}
