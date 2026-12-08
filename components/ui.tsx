'use client';
import type { Status } from '@/lib/pricing';
import { useT } from './LangProvider';

const STATUS_STYLE: Record<Status, string> = {
  Fresh: 'bg-sage/30 text-olive',
  Watch: 'bg-mustard/25 text-[#8a6417]',
  Markdown: 'bg-clay/15 text-clay',
  Critical: 'bg-rust text-cream',
  Expired: 'bg-bark/15 text-bark',
};
export function StatusChip({ s }: { s: Status }) {
  const t = useT();
  return <span className={`chip ${STATUS_STYLE[s]}`}>{t(`st.${s}`)}</span>;
}

type TFn = (key: string, vars?: Record<string, string | number>) => string;
/** "3 days left" in the chosen language. Pass t from useT(). */
export function daysLabel(h: number, t: TFn) {
  if (h <= 0) return t('days.expired');
  if (h < 24) return t('days.hours', { n: Math.max(1, Math.round(h)) });
  const d = Math.ceil(h / 24);
  return d === 1 ? t('days.one') : t('days.many', { n: d });
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-soil/40 no-print" onClick={onClose}>
      <div className="w-full md:max-w-lg max-h-[90dvh] overflow-y-auto bg-paper rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center mb-4">
          <h2 className="text-xl">{title}</h2>
          <button className="ml-auto text-2xl leading-none text-bark px-2" onClick={onClose} aria-label="×">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ art, title, children }: { art: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="card text-center py-10">
      <div className="w-20 h-20 mx-auto mb-3">{art}</div>
      <h3 className="text-lg mb-1">{title}</h3>
      <div className="text-sm text-bark/80">{children}</div>
    </div>
  );
}

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-end gap-3 mb-4">
      <div>
        <h1 className="text-2xl md:text-3xl">{title}</h1>
        {sub && <p className="text-sm text-bark/80">{sub}</p>}
      </div>
      <div className="ml-auto flex gap-2">{right}</div>
    </div>
  );
}
