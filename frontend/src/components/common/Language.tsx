'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { languageCookie, locales, translate, type Language, type Translate } from '@/lib/i18n';

interface LanguageContextValue {
  language: Language;
  locale: string;
  setLanguage: (language: Language) => void;
  t: Translate;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ initialLanguage, children }: { initialLanguage: Language; children: ReactNode }) {
  const [language, updateLanguage] = useState(initialLanguage);
  const value = useMemo<LanguageContextValue>(() => ({
    language,
    locale: locales[language],
    setLanguage: (next) => {
      document.cookie = `${languageCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
      document.documentElement.lang = next;
      updateLanguage(next);
    },
    t: (message, values) => translate(language, message, values),
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('LanguageProvider is missing');
  return context;
}

export function LanguageSwitch() {
  const { language, setLanguage, t } = useLanguage();
  return (
    <div role="group" aria-label={t('Ngôn ngữ')} className="flex h-9 shrink-0 items-center rounded-lg border border-outline bg-surface-highest/70 p-0.5">
      {(['vi', 'en'] as const).map(option => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-label={option === 'vi' ? 'Tiếng Việt' : 'English'}
          title={option === 'vi' ? 'Tiếng Việt' : 'English'}
          aria-pressed={language === option}
          onClick={() => setLanguage(option)}
          className={`h-full min-w-8 rounded-md px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${language === option ? 'bg-surface text-on-surface shadow-[0_1px_2px_rgba(16,24,20,0.08)]' : 'text-subtle hover:text-on-surface'}`}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
