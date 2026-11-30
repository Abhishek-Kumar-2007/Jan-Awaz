import React, { createContext, useContext, useState } from 'react';
import { LANGUAGES, TRANSLATIONS } from '../i18n/translations';
import { apiFetch, getStoredToken } from '../utils/api';

const LanguageContext = createContext(null);
const LANG_KEY = 'janawaz_lang';

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return TRANSLATIONS[saved] ? saved : 'en';
  });

  const setLanguage = (lang) => {
    if (!TRANSLATIONS[lang]) return;
    setLanguageState(lang);
    localStorage.setItem(LANG_KEY, lang);
    if (getStoredToken()) {
      apiFetch('/api/auth/language', {
        method: 'PATCH',
        body: JSON.stringify({ language: lang }),
      }).catch(() => {});
    }
  };

  const t = TRANSLATIONS[language] || TRANSLATIONS.en;
  const langMeta = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, langMeta, languages: LANGUAGES }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
