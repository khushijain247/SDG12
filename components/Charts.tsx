'use client';
// Small dependency-free SVG charts. They scale to the width of their container.
import { fmtDate } from '@/lib/time';
import type { DayPoint } from '@/lib/impact';

export const COLORS = { saved: '#5F6F3A', donated: '#D9A441', wasted: '#B85C38', grid: '#E5DCC9', text: '#5a4a3a' };
const nice = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: n < 10 ? 1 : 0 });

export type Metric = 'units' | 'kg';
/** Pick the numbers for one day for the chosen metric. Donations always count as saved. */
export function dayValues(d: DayPoint, metric: Metric) {
  return metric === 'units'
    ? { saved: d.units, donated: d.donatedUnits, wasted: d.wastedUnits }
    : { saved: Math.max(0, d.saved), donated: 0, wasted: d.wasted };
}

type TrendProps = { data: DayPoint[]; metric: Metric; labels: { saved: string; donated: string; wasted: string; empty: string; chart: string } };

/** Stacked bars per day: saved (sold at a discount) + donated, next to wasted. */
export function TrendChart({ data, metric, labels }: TrendProps) {
  const W = 640, H = 230, L = 36, B = 28, T = 10, R = 8;
  const vals = data.map((d) => dayValues(d, metric));
  const max = Math.max(1, ...vals.map((v) => Math.max(v.saved + v.donated, v.wasted)));
  const top = Math.ceil(max / (max < 5 ? 1 : max < 20 ? 5 : 10)) * (max < 5 ? 1 : max < 20 ? 5 : 10) || 1;
  const innerW = W - L - R, innerH = H - T - B;
  const slot = innerW / Math.max(1, data.length);
  const bw = Math.max(2, Math.min(18, slot * 0.38));
  const y = (v: number) => T + innerH - (v / top) * innerH;
  const any = vals.some((v) => v.saved + v.donated + v.wasted > 0);
  const step = data.length > 20 ? 5 : data.length > 10 ? 2 : 1;
  const total = vals.reduce((s, v) => s + v.saved + v.donated, 0);
  const totalW = vals.reduce((s, v) => s + v.wasted, 0);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${labels.chart}: ${nice(total)} / ${nice(totalW)}`} className="w-full h-auto">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke={COLORS.grid} />
            <text x={L - 6} y={y(top * f) + 4} textAnchor="end" fontSize="11" fill={COLORS.text}>{nice(top * f)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const v = vals[i];
          const cx = L + slot * i + slot / 2;
          const hSaved = innerH * (v.saved / top), hDon = innerH * (v.donated / top), hWaste = innerH * (v.wasted / top);
          return (
            <g key={d.date}>
              <title>{`${fmtDate(d.date)}: ${labels.saved} ${nice(v.saved)}, ${labels.donated} ${nice(v.donated)}, ${labels.wasted} ${nice(v.wasted)}`}</title>
              <rect x={cx - bw - 1} width={bw} y={T + innerH - hSaved - hDon} height={hSaved} fill={COLORS.saved} rx="2" />
              <rect x={cx - bw - 1} width={bw} y={T + innerH - hDon} height={hDon} fill={COLORS.donated} rx="2" />
              <rect x={cx + 1} width={bw} y={T + innerH - hWaste} height={hWaste} fill={COLORS.wasted} rx="2" />
              {i % step === 0 && <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill={COLORS.text}>{fmtDate(d.date, { day: 'numeric', month: 'short' })}</text>}
            </g>
          );
        })}
        {!any && <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="13" fill={COLORS.text}>{labels.empty}</text>}
      </svg>
      <Legend items={[[COLORS.saved, labels.saved], [COLORS.donated, labels.donated], [COLORS.wasted, labels.wasted]]} />
    </div>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mt-2 text-bark/80">
      {items.map(([c, l]) => <span key={l} className="flex items-center gap-1"><i className="w-3 h-3 rounded-full inline-block" style={{ background: c }} />{l}</span>)}
    </div>
  );
}

/** Share of what happened to items (saved by sale, donated, wasted). */
export function Donut({ parts, centre, caption }: { parts: { label: string; value: number; color: string }[]; centre: string; caption: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = 52, C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex items-center gap-4 flex-wrap">
      <svg viewBox="0 0 140 140" className="w-36 h-36 shrink-0" role="img" aria-label={`${caption}: ${parts.map((p) => `${p.label} ${nice(p.value)}`).join(', ')}`}>
        <circle cx="70" cy="70" r={r} fill="none" stroke={COLORS.grid} strokeWidth="18" />
        {total > 0 && parts.filter((p) => p.value > 0).map((p) => {
          const len = (p.value / total) * C;
          const el = <circle key={p.label} cx="70" cy="70" r={r} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)" />;
          acc += len;
          return el;
        })}
        <text x="70" y="68" textAnchor="middle" fontSize="22" fontWeight="600" fill={COLORS.text}>{centre}</text>
        <text x="70" y="86" textAnchor="middle" fontSize="10" fill={COLORS.text}>{caption}</text>
      </svg>
      <ul className="text-sm space-y-1">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2"><i className="w-3 h-3 rounded-full inline-block" style={{ background: p.color }} />{p.label}: <b>{nice(p.value)}</b>{total > 0 && <span className="text-bark/70"> ({Math.round((p.value / total) * 100)}%)</span>}</li>
        ))}
      </ul>
    </div>
  );
}
