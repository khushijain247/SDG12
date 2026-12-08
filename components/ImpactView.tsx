'use client';
// THE impact screen. The public /impact page and the owner's /report page both render this exact
// component from the same data (lib/impactData.ts), so what a visitor sees is what the owner sees.
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Carrot, CategoryIcon, Bread, Leaf, Tomato } from './Art';
import { COLORS, Donut, Legend, TrendChart, type Metric } from './Charts';
import { useT } from './LangProvider';
import { CATEGORIES, inr } from '@/lib/pricing';
import type { ImpactPayload, Period } from '@/lib/impactData';

const PERIODS: Period[] = ['today', 'week', 'month', 'all'];
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });
const kg = (n: number) => `${num(n)} kg`;

export type ImpactViewProps = {
  data: ImpactPayload | null;
  mode: 'public' | 'owner';
  /** true while the last refresh failed (we keep showing the last good numbers) */
  failed?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** shop selector etc. shown above the numbers */
  toolbar?: ReactNode;
  /** owner-only buttons (download, print) */
  actions?: (period: Period) => ReactNode;
};

export default function ImpactView({ data, mode, failed, error, onRetry, toolbar, actions }: ImpactViewProps) {
  const t = useT();
  const [period, setPeriod] = useState<Period>('month');
  const [metric, setMetric] = useState<Metric>('units');
  const [range, setRange] = useState<7 | 30>(30);

  if (!data) {
    return error
      ? <div className="card text-center py-10"><p className="mb-3">{error}</p>{onRetry && <button className="btn-ghost" onClick={onRetry}>{t('im.retry')}</button>}</div>
      : <div className="grid place-items-center py-16"><Leaf className="w-10 h-10 animate-pulse" /></div>;
  }
  const imp = data.periods[period];
  const everything = data.periods.all;
  if (!data.shops.length || (everything.R + everything.donatedKg + everything.discarded + everything.damaged === 0 && everything.byCategory && Object.keys(everything.byCategory).length === 0)) {
    return (
      <>
        {toolbar}
        <div className="card text-center py-12"><Leaf className="w-16 h-16 mx-auto mb-3" /><h2 className="text-xl">{t('im.empty.title')}</h2><p className="text-sm text-bark/80">{t('im.empty.body')}</p></div>
      </>
    );
  }

  const cats = Object.entries(imp.byCategory);
  const extra = cats.map(([c]) => c).filter((c) => !(CATEGORIES as readonly string[]).includes(c));
  const rows = [...CATEGORIES, ...extra].map((c) => {
    const v = imp.byCategory[c];
    const saved = v ? (metric === 'units' ? v.rescuedUnits + v.donatedUnits : v.rescuedKg + v.donatedKg) : 0;
    const wasted = v ? (metric === 'units' ? v.wastedUnits : v.wastedKg) : 0;
    return { c, saved, wasted };
  });
  const maxRow = Math.max(0.001, ...rows.map((r) => Math.max(r.saved, r.wasted)));
  const unit = metric === 'units' ? '' : ' kg';

  const donatedUnits = Object.values(imp.byCategory).reduce((s, c) => s + c.donatedUnits, 0);
  const wastedUnits = imp.discarded + imp.damaged;
  const savedItems = imp.R + donatedUnits;
  const series = data.daily.slice(-range);

  const tiles = [
    { label: t('im.tile.saved'), value: num(savedItems), sub: t('im.tile.saved.sub', { sold: num(imp.R), donated: num(donatedUnits) }), art: <Carrot className="w-10 h-10" /> },
    { label: t('im.tile.waste'), value: kg(imp.W), sub: t('im.tile.waste.sub', { kg: kg(imp.donatedKg) }), art: <Leaf className="w-10 h-10" /> },
    { label: t('im.tile.money'), value: inr(Math.round(imp.M)), sub: t('im.tile.money.sub'), art: <Bread className="w-10 h-10" /> },
    { label: t('im.tile.co2'), value: kg(imp.E), sub: imp.missingEF.length ? t('im.tile.co2.sub.missing') : t('im.tile.co2.sub.set'), art: <Tomato className="w-10 h-10" /> },
  ];

  const toggle = (on: boolean) => `tab ${on ? 'tab-on' : ''}`;
  const list = imp.missingEF.map((c) => t(`cat.${c}`)).join(', ');

  return (
    <div>
      {toolbar}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-4 px-4">
        {PERIODS.map((p) => <button key={p} onClick={() => setPeriod(p)} className={toggle(period === p)}>{t(`im.period.${p}`)}</button>)}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {tiles.map((x) => (
          <div key={x.label} className="card relative overflow-hidden">
            <div className="absolute -right-1 -bottom-1 opacity-25">{x.art}</div>
            <div className="text-xs uppercase tracking-wide text-bark/75">{x.label}</div>
            <div className="font-display text-2xl md:text-3xl mt-1">{x.value}</div>
            <div className="text-xs text-bark/70 mt-0.5">{x.sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-sm text-bark/80">{t('im.show')}</span>
        <button className={toggle(metric === 'units')} onClick={() => setMetric('units')}>{t('im.metric.units')}</button>
        <button className={toggle(metric === 'kg')} onClick={() => setMetric('kg')}>{t('im.metric.kg')}</button>
      </div>
      {metric === 'kg' && imp.noWeightUnits > 0 && <p className="text-xs bg-mustard/20 text-[#6b4d0f] rounded-xl px-3 py-2 mb-3">{t('im.note.noWeight', { n: num(imp.noWeightUnits) })}</p>}

      <div className="grid md:grid-cols-3 gap-3 mb-3">
        <div className="card md:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <h2 className="text-lg">{t('im.trend')}</h2>
            <div className="flex gap-2">
              <button className={toggle(range === 7)} onClick={() => setRange(7)}>{t('im.range7')}</button>
              <button className={toggle(range === 30)} onClick={() => setRange(30)}>{t('im.range30')}</button>
            </div>
          </div>
          <TrendChart data={series} metric={metric} labels={{ saved: t('im.legend.saved'), donated: t('im.legend.donated'), wasted: t('im.legend.wasted'), empty: t('im.trend.empty'), chart: t('im.trend.chart') }} />
        </div>
        <div className="card">
          <h2 className="text-lg mb-3">{t('im.outcomes')}</h2>
          <Donut
            caption={t('im.outcomes.caption')}
            centre={num(imp.R + donatedUnits + wastedUnits)}
            parts={[
              { label: t('im.legend.saved'), value: imp.R, color: COLORS.saved },
              { label: t('im.legend.donated'), value: donatedUnits, color: COLORS.donated },
              { label: t('im.legend.wasted'), value: wastedUnits, color: COLORS.wasted },
            ]}
          />
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-3 mb-4">
        <div className="card md:col-span-2">
          <h2 className="text-lg mb-3">{t('im.cat')}</h2>
          <ul className="space-y-3">
            {rows.map(({ c, saved, wasted }) => (
              <li key={c} className={`flex items-center gap-3 ${saved + wasted === 0 ? 'opacity-60' : ''}`}>
                <CategoryIcon category={c} className="w-7 h-7 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm mb-1 flex justify-between gap-2"><span>{t(`cat.${c}`)}</span>{saved + wasted === 0 && <span className="text-xs text-bark/70">{t('im.cat.none')}</span>}</div>
                  {saved + wasted > 0 && (
                    <>
                      <div className="flex items-center gap-2 text-xs"><div className="h-2.5 rounded-full" style={{ background: COLORS.saved, width: `${Math.max(2, (saved / maxRow) * 70)}%`, opacity: saved ? 1 : 0.15 }} /><span>{num(saved)}{unit}</span></div>
                      <div className="flex items-center gap-2 text-xs mt-1"><div className="h-2.5 rounded-full" style={{ background: COLORS.wasted, width: `${Math.max(2, (wasted / maxRow) * 70)}%`, opacity: wasted ? 0.8 : 0.15 }} /><span className="text-bark/75">{num(wasted)}{unit}</span></div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Legend items={[[COLORS.saved, t('im.cat.saved')], [COLORS.wasted, t('im.legend.wasted')]]} />
        </div>
        <div className="card">
          <h2 className="text-lg mb-1">{t('im.wastage')}</h2>
          <div className="font-display text-4xl text-clay">{imp.wastage == null ? '—' : `${(imp.wastage * 100).toFixed(1)}%`}</div>
          <p className="text-xs text-bark/70 mt-1">{t('im.wastage.sub')}</p>
        </div>
      </div>

      {imp.missingEF.length > 0 && (
        <p className="text-xs bg-mustard/20 text-[#6b4d0f] rounded-xl px-3 py-2 mb-3">
          {mode === 'owner'
            ? <>{t('im.note.missingEF.owner', { list })} <Link href="/settings#co2" className="underline">{t('im.note.openSettings')}</Link></>
            : t('im.note.missingEF.public', { list })}
        </p>
      )}
      <p className="text-xs text-bark/70 leading-relaxed">
        {t('im.assume', { p: data.pFull != null ? String(Math.round(data.pFull * 100)) : '…', src: data.efSource || t('im.efNotSet') })}
      </p>

      {actions && <div className="flex flex-wrap gap-2 mt-4 no-print">{actions(period)}</div>}

      <p className="text-xs text-bark/70 text-center mt-5 flex items-center justify-center gap-1.5">
        <i className={`w-2 h-2 rounded-full inline-block ${failed ? 'bg-mustard' : 'bg-moss animate-pulse'}`} />
        {failed ? t('im.stale') : t('im.live')} · {new Date(data.updated).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
      </p>
    </div>
  );
}
