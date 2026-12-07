'use client';
// Small dependency-free SVG charts for the impact pages.
// Colours: blue = rescued + donated, clay = discarded / damaged (checked for colour-blind separation).
// Every chart has a legend, hover/focus tooltips, and a table view for screen readers (see DataTable).
import { useState } from 'react';
export const GOOD = '#1F6FB2';
export const BAD = '#B85C38';
export type Point = { label: string; sub?: string; good: number; bad: number };
const nice = (max: number) => {
if (max <= 0) return 1;
const p = Math.pow(10, Math.floor(Math.log10(max)));
const n = max / p;
return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};
const fmt = (n: number, unit: string) => `${n.toLocaleString('en-IN', { maximumFractionDigits: n < 10 ? 1 : 0 })}
${unit ? ` ${unit}` : ''}`;
export function Legend({ good, bad }: { good: string; bad: string }) {
return (
<div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-bark/80 mt-3" aria-hidden="false">
<span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm inline-block" style={{ background: GOOD }} />{good}</span>
<span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm inline-block" style={{ background: BAD }} />{bad}</span>
</div>
);
}
/** Stacked columns over time (days or months). */
export function TrendChart({ data, unit, goodLabel, badLabel, title }: { data: Point[]; unit: string; goodLabel: string; badLabel: string; title: string }) {
const [hover, setHover] = useState<number | null>(null);
const W = 640, H = 220, L = 40, R = 8, T = 10, B = 28;
const iw = W - L - R, ih = H - T - B;
const top = nice(Math.max(...data.map((d) => d.good + d.bad), 0));
const bw = iw / Math.max(1, data.length);
const y = (v: number) => T + ih - (v / top) * ih;
const step = Math.ceil(data.length / 8);
const hv = hover == null ? null : data[hover];
return (
<figure>
<div className="relative">
<svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={title} onMouseLeave={() =>
setHover(null)}>
{[0, 0.25, 0.5, 0.75, 1].map((f) => (
<g key={f}>
<line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="#EADFCB" strokeWidth={1} />
<text x={L - 6} y={y(top * f) + 4} textAnchor="end" fontSize={11} fill="#6B4F3A">{fmt(top * f, '').replace(/\.0$/, '')}</text>
</g>
))}
{data.map((d, i) => {
const x = L + i * bw + Math.min(3, bw * 0.12);
const w = Math.max(2, bw - Math.min(6, bw * 0.24));
const hg = (d.good / top) * ih, hb = (d.bad / top) * ih;
const gap = hg > 0 && hb > 0 ? 2 : 0;
return (
<g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
tabIndex={0}
aria-label={`${d.label}: ${goodLabel} ${fmt(d.good, unit)}, ${badLabel} ${fmt(d.bad, unit)}`}>
<rect x={L + i * bw} y={T} width={bw} height={ih} fill={hover === i ? '#F6F0E4' : 'transparent'} />
{hg > 0 && <rect x={x} y={T + ih - hg} width={w} height={Math.max(1, hg)} fill={GOOD} rx={Math.min
(4, w / 2)} />}
{hb > 0 && <rect x={x} y={T + ih - hg - hb - gap} width={w} height={Math.max(1, hb)} fill={BAD} rx=
{Math.min(4, w / 2)} />}
{i % step === 0 && <text x={x + w / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="#6B4F3A">
{d.label}</text>}
</g>
);
})}
</svg>
{hv && (
<div className="pointer-events-none absolute top-1 right-1 rounded-xl bg-paper border border-sand shadow
px-3 py-2 text-xs">
<div className="font-medium">{hv.sub ?? hv.label}</div>
<div className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: GOOD }} />{goodLabel}: <b>{fmt(hv.good, unit)}</b></div>
<div className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: BAD }} />{badLabel}: <b>{fmt(hv.bad, unit)}</b></div>
</div>
)}
</div>
<Legend good={goodLabel} bad={badLabel} />
</figure>
);
}
export type CatRow = { key: string; label: string; good: number; bad: number; units: number; note?: string };
/** Horizontal paired bars, one row per category; shows every category given (even if small). */
export function CategoryBars({ rows, unit, goodLabel, badLabel }: { rows: CatRow[]; unit: string; goodLabel: string; badLabel: string }) {
const max = Math.max(0.001, ...rows.map((r) => Math.max(r.good, r.bad)));
return (
<div>
<ul className="space-y-3">
{rows.map((r) => (
<li key={r.key}>
<div className="flex items-baseline justify-between text-sm mb-1 gap-2">
<span className="font-medium">{r.label}</span>
{r.note && <span className="text-xs text-bark/70">{r.note}</span>}
</div>
{[{ v: r.good, c: GOOD, n: goodLabel }, { v: r.bad, c: BAD, n: badLabel }].map((b) => (
<div key={b.n} className="flex items-center gap-2 text-xs mb-1" title={`${r.label}: ${b.n} ${fmt(b.v,unit)}`}>
<div className="flex-1 h-3 rounded-full bg-cream overflow-hidden">
<div className="h-full rounded-full" style={{ width: `${b.v > 0 ? Math.max(2, (b.v / max) * 100)
: 0}%`, background: b.c }} />
</div>
<span className="w-16 text-right tabular-nums text-bark/90">{fmt(b.v, unit)}</span>
</div>
))}
</li>
))}
</ul>
<Legend good={goodLabel} bad={badLabel} />
</div>
);
}
/** Accessible table version of any chart. */
export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
return (
<div className="overflow-x-auto">
<table className="w-full text-sm">
<thead className="text-left text-xs uppercase tracking-wide text-bark/80"><tr>{head.map((h, i) => <th key={i} className={`p-2 ${i ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
<tbody>{rows.map((r, i) => <tr key={i} className="border-t border-sand">{r.map((c, j) => <td key={j} className={`p-2 ${j ? 'text-right tabular-nums' : ''}`}>{c}</td>)}</tr>)}</tbody>
</table>
</div>
);
}
