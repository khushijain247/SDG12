'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { computeImpact, periodStart, type AdjRow } from '@/lib/impact';
import { inr } from '@/lib/pricing';
import { toCSV, download } from '@/lib/csv';
import { CategoryIcon, Leaf, Carrot, Tomato, Bread } from '@/components/Art';
import { PageTitle } from '@/components/ui';
import { todayIST } from '@/lib/time';
import { fetchAll } from '@/lib/fetchAll';

type Period = 'today' | 'week' | 'month' | 'all';
const PERIODS: { p: Period; label: string }[] = [
  { p: 'today', label: 'Today' }, { p: 'week', label: 'This week' }, { p: 'month', label: 'This month' }, { p: 'all', label: 'All time' },
];
const kg = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })} kg`;
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });

export default function ReportPage() {
  const { settings, storeSettings, batches, store, syncKey } = useStore();
  const [adjs, setAdjs] = useState<AdjRow[]>([]);
  const [period, setPeriod] = useState<Period>('month');
  const [month, setMonth] = useState(todayIST().slice(0, 7));

  useEffect(() => {
    // PostgREST caps each request at 1000 rows, so page through everything
    fetchAll((a, b) => supabase().from('stock_adjustments')
      .select('id,at,quantity,reason,unit_price,discount,batches(products(category,unit_weight_kg))')
      .order('id', { ascending: false }).range(a, b))
      .then((data) => setAdjs((data ?? []).map((a: any) => ({
        at: a.at, quantity: a.quantity, reason: a.reason, unit_price: a.unit_price == null ? null : +a.unit_price,
        discount: a.discount == null ? 0 : +a.discount,
        category: a.batches?.products?.category ?? 'Other', unit_weight_kg: +(a.batches?.products?.unit_weight_kg ?? 0),
      }))))
      .catch(() => {});
  }, [syncKey]); // refetch whenever the store syncs (realtime or manual)

  const ef = useMemo(() => Object.fromEntries(settings.map((s) => [s.category, s.ef_kgco2e_per_kg == null ? null : +s.ef_kgco2e_per_kg])), [settings]);
  const pFull = storeSettings.p_full;

  const inRange = (from: Date | null, to?: Date) => (iso: string) => {
    const t = new Date(iso);
    return (!from || t >= from) && (!to || t < to);
  };

  const start = periodStart(period);
  const sel = adjs.filter((a) => inRange(start)(a.at));
  const imp = computeImpact(sel, pFull, ef);
  const received = batches.filter((b) => inRange(start)(b.created_at)).reduce((s, b) => s + b.received_qty, 0);
  const wastage = received ? imp.discarded / received : null;

  const cats = Object.entries(imp.byCategory).filter(([, c]) => c.rescuedKg + c.donatedKg + c.wastedKg > 0);
  const maxKg = Math.max(0.001, ...cats.map(([, c]) => Math.max(c.rescuedKg + c.donatedKg, c.wastedKg)));

  function exportMonth() {
    const [y, m] = month.split('-').map(Number);
    const from = new Date(y, m - 1, 1), to = new Date(y, m, 1);
    const rows = adjs.filter((a) => inRange(from, to)(a.at));
    const r = computeImpact(rows, pFull, ef);
    const rec = batches.filter((b) => inRange(from, to)(b.created_at)).reduce((s, b) => s + b.received_qty, 0);
    const csv = toCSV([
      [`SDG 12.3 impact report: ${store?.name ?? ''} ${store?.city ?? ''}`.trim()],
      ['Month', month],
      ['Share of discounted sales assumed to have sold at full price anyway (p_full)', pFull],
      ['Emission factor source', storeSettings.ef_source],
      ['Measurement reference', 'UNEP Food Waste Index Report 2024'],
      [],
      ['Metric', 'Value'],
      ['Units rescued (R)', r.R],
      ['Units rescued, adjusted (R_adj)', num(r.Radj)],
      ['Waste avoided W (kg)', num(r.W)],
      ['  of which donated D (kg)', num(r.donatedKg)],
      ['Money recovered M (INR)', num(r.M)],
      ['CO2e avoided E (kg)', num(r.E)],
      ['Units discarded', r.discarded],
      ['Units damaged', r.damaged],
      ['Units received', rec],
      ['Wastage rate', rec ? `${((r.discarded / rec) * 100).toFixed(1)}%` : 'n/a'],
      r.missingEF.length ? ['Categories missing an emission factor (excluded from E)', r.missingEF.join('; ')] : [],
      [],
      ['Category', 'Rescued kg (adj)', 'Donated kg', 'Wasted kg', 'EF kgCO2e/kg', 'CO2e kg'],
      ...Object.entries(r.byCategory).map(([c, v]) => [c, num(v.rescuedKg), num(v.donatedKg), num(v.wastedKg), ef[c] ?? 'not set', v.co2e == null ? 'n/a' : num(v.co2e)]),
    ]);
    download(`impact-${month}.csv`, csv);
  }

  const tiles = [
    { label: 'Units rescued', value: num(imp.R), sub: `${num(imp.Radj)} adjusted`, art: <Carrot className="w-10 h-10" /> },
    { label: 'Waste avoided', value: kg(imp.W), sub: `${kg(imp.donatedKg)} donated`, art: <Leaf className="w-10 h-10" /> },
    { label: 'Money recovered', value: inr(Math.round(imp.M)), sub: 'from markdown sales', art: <Bread className="w-10 h-10" /> },
    { label: 'CO₂e avoided', value: kg(imp.E), sub: imp.missingEF.length ? 'some factors not set' : 'from emission factors', art: <Tomato className="w-10 h-10" /> },
  ];

  return (
    <div>
      <PageTitle title="Impact report" sub="Staff view with the monthly CSV. Everyone can see the summary on the public impact page." right={<Link href="/impact" target="_blank" className="btn-ghost">Public impact page ↗</Link>} />

      <div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-4 px-4">
        {PERIODS.map(({ p, label }) => <button key={p} onClick={() => setPeriod(p)} className={`tab ${period === p ? 'tab-on' : ''}`}>{label}</button>)}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {tiles.map((t) => (
          <div key={t.label} className="card relative overflow-hidden">
            <div className="absolute -right-1 -bottom-1 opacity-25">{t.art}</div>
            <div className="text-xs uppercase tracking-wide text-bark/75">{t.label}</div>
            <div className="font-display text-2xl md:text-3xl mt-1">{t.value}</div>
            <div className="text-xs text-bark/70 mt-0.5">{t.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-3 gap-3 mb-4">
        <div className="card md:col-span-2">
          <h2 className="text-lg mb-3">Rescued vs wasted by category</h2>
          {!cats.length ? <p className="text-sm text-bark/70">Log sales, donations and discards on the Stock page to see this.</p> : (
            <ul className="space-y-3">
              {cats.map(([c, v]) => (
                <li key={c} className="flex items-center gap-3">
                  <CategoryIcon category={c} className="w-7 h-7 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm mb-1">{c}</div>
                    <div className="flex items-center gap-2 text-xs">
                      <div className="h-2.5 rounded-full bg-olive" style={{ width: `${((v.rescuedKg + v.donatedKg) / maxKg) * 70}%` }} />
                      <span>{kg(v.rescuedKg + v.donatedKg)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs mt-1">
                      <div className="h-2.5 rounded-full bg-clay/70" style={{ width: `${(v.wastedKg / maxKg) * 70}%` }} />
                      <span className="text-bark/75">{kg(v.wastedKg)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-4 text-xs mt-4 text-bark/80">
            <span className="flex items-center gap-1"><i className="w-3 h-3 rounded-full bg-olive inline-block" />Rescued + donated</span>
            <span className="flex items-center gap-1"><i className="w-3 h-3 rounded-full bg-clay/70 inline-block" />Discarded or damaged</span>
          </div>
        </div>

        <div className="card flex flex-col">
          <h2 className="text-lg mb-1">Wastage rate</h2>
          <div className="font-display text-4xl text-clay">{wastage == null ? '—' : `${(wastage * 100).toFixed(1)}%`}</div>
          <p className="text-xs text-bark/70 mt-1">Units discarded ÷ units received in this period. Compare it with your rate before using the app.</p>
          <div className="mt-auto pt-4 border-t border-sand">
            <h3 className="text-sm font-medium mb-2">Monthly report</h3>
            <div className="flex gap-2">
              <input type="month" className="input !py-2" value={month} onChange={(e) => setMonth(e.target.value)} />
              <button className="btn-primary shrink-0" onClick={exportMonth}>CSV</button>
            </div>
          </div>
        </div>
      </div>

      <p className="text-xs text-bark/70 leading-relaxed">
        How these numbers are worked out: we assume {Math.round(pFull * 100)}% of discounted sales would have happened at full price anyway, so they aren’t counted as “saved”. You can change this in Settings.
        Emission factors: {storeSettings.ef_source}. Donated items are counted once, in donated weight, and never as rescued sales.
        Method reference: UNEP Food Waste Index Report 2024. {imp.missingEF.length > 0 && <>Add CO₂ numbers for {imp.missingEF.join(', ')} in <Link className="underline" href="/settings">Settings</Link>.</>}
      </p>
    </div>
  );
}
