import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { messages, type MessageKey } from './i18n/messages';

type Language = 'gu' | 'en';
type Theme = 'light' | 'dark';

type I18nValue = {
  language: Language;
  theme: Theme;
  setLanguage: (language: Language) => void;
  setTheme: (theme: Theme) => void;
  t: (key: MessageKey) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

function stored<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  const value = localStorage.getItem(key);
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => stored('mesigo.language', 'gu', ['gu', 'en'] as const));
  const [theme, setThemeState] = useState<Theme>(() => stored('mesigo.theme', 'light', ['light', 'dark'] as const));

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('mesigo.language', language);
    localStorage.setItem('mesigo.theme', theme);
  }, [language, theme]);

  const value = useMemo<I18nValue>(
    () => ({
      language,
      theme,
      setLanguage: setLanguageState,
      setTheme: setThemeState,
      t: (key) => messages[language][key],
    }),
    [language, theme],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('i18n missing');
  return value;
}
