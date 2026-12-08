'use client';
import { useEffect, useRef } from 'react';

/** Run `fn` now, then every `ms`, when the tab becomes visible again, and when the internet comes back. */
export function usePolling(fn: () => void | Promise<void>, ms: number, deps: unknown[] = []) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const run = () => { if (typeof document === 'undefined' || document.visibilityState === 'visible') ref.current(); };
    run();
    const i = setInterval(run, ms);
    document.addEventListener('visibilitychange', run);
    window.addEventListener('online', run);
    window.addEventListener('focus', run);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', run); window.removeEventListener('online', run); window.removeEventListener('focus', run); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps]);
}
