'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/components/StoreContext';
import { useT } from '@/components/LangProvider';
import { PageTitle } from '@/components/ui';
import ImpactView from '@/components/ImpactView';
import { buildImpact, type ImpactPayload } from '@/lib/impactData';
import { impactCsv } from '@/lib/impactCsv';
import { friendlyError } from '@/lib/messages';

// The owner's Report is the SAME screen as the public Impact page (components/ImpactView.tsx),
// fed by the same builder, but for this shop only and straight from the signed-in session.
export default function ReportPage() {
  const t = useT();
  const { store, syncKey, online } = useStore();
  const [data, setData] = useState<ImpactPayload | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (!store || busy.current) return;
    busy.current = true;
    try {
      setData(await buildImpact(supabase(), [{ id: store.id, name: store.name, city: store.city }]));
      setErr(null); setFailed(false);
    } catch (e) { setErr(friendlyError(e)); setFailed(true); }
    busy.current = false;
  }, [store]);

  // reload whenever anything changes anywhere (realtime), and when the internet returns
  useEffect(() => { load(); }, [load, syncKey, online]);

  const download = (period: Parameters<typeof impactCsv>[1]) => {
    if (!data) return;
    const blob = new Blob(['\ufeff' + impactCsv(data, period, store?.name ?? '')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `save-food-impact-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };

  return (
    <div className="max-w-5xl mx-auto">
      <PageTitle title={t('nav.report')} sub={t('im.owner.sub')} />
      <ImpactView
        mode="owner" data={data} failed={failed} error={err} onRetry={load}
        actions={(period) => (
          <>
            <button className="btn-primary" onClick={() => download(period)}>{t('im.export')}</button>
            <button className="btn-ghost" onClick={() => window.print()}>{t('im.print')}</button>
          </>
        )}
      />
    </div>
  );
}
