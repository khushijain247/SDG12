'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LANGS, STORAGE_KEY, detectLang, setCurrentLang, translate, type Lang } from '@/lib/i18n';

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string, vars?: Record<string, string | number>) => string };
const LangCtx = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: (k, v) => translate(k, v, 'en') });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  useEffect(() => {
    const l = detectLang();
    setCurrentLang(l); setLangState(l);
    document.documentElement.lang = l;
  }, []);

  const setLang = useCallback((l: Lang) => {
    setCurrentLang(l); setLangState(l);
    document.documentElement.lang = l;
    try { localStorage.setItem(STORAGE_KEY, l); } catch { /* ignore */ }
  }, []);

  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (key, vars) => translate(key, vars, lang) }), [lang, setLang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);
export const useT = () => useContext(LangCtx).t;

/** Small language picker. Choice is remembered on this phone. */
export function LangSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useLang();
  return (
    <select aria-label={t('lang.label')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}
      className={`rounded-full border border-sand bg-cream text-bark text-sm px-2.5 py-1.5 ${className}`}>
      {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
    </select>
  );
}
