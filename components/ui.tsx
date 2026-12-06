'use client';
import type { Status } from '@/lib/pricing';

const STATUS_STYLE: Record<Status, string> = {
  Fresh: 'bg-sage/30 text-olive',
  Watch: 'bg-mustard/25 text-[#8a6417]',
  Markdown: 'bg-clay/15 text-clay',
  Critical: 'bg-rust text-cream',
  Expired: 'bg-bark/15 text-bark',
};
export const STATUS_LABEL: Record<Status, string> = {
  Fresh: 'Fresh', Watch: 'Expiring soon', Markdown: 'Discounted', Critical: 'Last day', Expired: 'Expired',
};
export const StatusChip = ({ s }: { s: Status }) => <span className={`chip ${STATUS_STYLE[s]}`}>{STATUS_LABEL[s]}</span>;

export function daysLabel(h: number) {
  if (h <= 0) return 'Expired';
  if (h < 24) return `${Math.max(1, Math.round(h))} h left`;
  const d = Math.ceil(h / 24);
  return `${d} day${d === 1 ? '' : 's'} left`;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-soil/40 no-print" onClick={onClose}>
      <div className="w-full md:max-w-lg max-h-[90dvh] overflow-y-auto bg-paper rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center mb-4">
          <h2 className="text-xl">{title}</h2>
          <button className="ml-auto text-2xl leading-none text-bark px-2" onClick={onClose} aria-label="Close">×</button>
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
