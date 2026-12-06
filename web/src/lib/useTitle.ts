import { useEffect } from 'react';
import { t, useLang } from './i18n';

/** Localized document title: "<key> · Audithor". */
export function useTitle(key: string): void {
  const lang = useLang();
  useEffect(() => {
    document.title = `${t(key)} · Audithor`;
  }, [key, lang]);
}
