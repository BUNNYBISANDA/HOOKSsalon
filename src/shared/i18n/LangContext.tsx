import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Barber, Lang, Service } from '@/shared/types';
import { translate } from './strings';
import type { StringKey } from './strings';

type TFn = (key: StringKey, vars?: Record<string, string | number>) => string;

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TFn;
  serviceName: (s: Service) => string;
  serviceNote: (s: Service) => string | undefined;
  barberName: (b: Barber) => string;
}

const LangCtx = createContext<Ctx | null>(null);
const KEY = 'hook.v1.lang';

/** A saved choice wins; a first visit follows the browser's main language. */
function initialLang(): Lang {
  const saved = localStorage.getItem(KEY);
  if (saved === 'th' || saved === 'en') return saved;
  const preferred = navigator.languages?.[0] ?? navigator.language ?? 'th';
  return preferred.toLowerCase().startsWith('th') ? 'th' : 'en';
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<Ctx>(() => {
    const t: TFn = (key, vars) => translate(lang, key, vars);
    return {
      lang,
      setLang,
      t,
      serviceName: (s) => (lang === 'th' ? s.nameTh : s.nameEn),
      serviceNote: (s) => (lang === 'th' ? s.noteTh : s.noteEn),
      barberName: (b) => b.name.trim() || translate(lang, 'barber', { n: b.id }),
    };
  }, [lang, setLang]);

  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export function useLang(): Ctx {
  const c = useContext(LangCtx);
  if (!c) throw new Error('useLang outside LangProvider');
  return c;
}
