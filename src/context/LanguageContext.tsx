import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  type LanguageCode,
  type LanguageMeta,
  LANGUAGE_STORAGE_KEY,
  getLanguageMeta,
  isValidLanguageCode,
} from '../i18n/languages';
import { TRANSLATIONS } from '../i18n/translations';

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  langMeta: LanguageMeta;
  dateLocale: string;
  ttsLocale: string;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isValidLanguageCode(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'vi';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>(readInitialLanguage);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, []);

  const langMeta = useMemo(() => getLanguageMeta(language), [language]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.setAttribute('data-lang', language);
  }, [language]);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.vi;
      let raw = dict[key] ?? TRANSLATIONS.vi[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          raw = raw.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
        }
      }
      return raw;
    },
    [language]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      langMeta,
      dateLocale: langMeta.dateLocale,
      ttsLocale: langMeta.ttsLocale,
      t,
    }),
    [language, setLanguage, langMeta, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
