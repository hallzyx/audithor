import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { t, useLang } from '../lib/i18n';
import { useTitle } from '../lib/useTitle';
import { mountVerdictScene } from '../../../brand/motion/bonk.js';

/** 404 page: cracked stone as a brand moment. */
export function NotFound() {
  useLang();
  useTitle('titles.notFound');
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (host.current && !host.current.firstChild) mountVerdictScene(host.current, 'partial').classList.add('is-static', 'is-played');
  }, []);
  useEffect(() => {
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex';
    document.head.append(m);
    return () => m.remove();
  }, []);
  return (
    <div className="page">
      <div className="nf">
        <div className="nf__art" ref={host} aria-hidden="true" />
        <p className="state__code" aria-hidden="true">404</p>
        <h1 className="state__title">{t('nf.title')}</h1>
        <p className="state__text">{t('nf.text')}</p>
        <div className="state__actions">
          <Link className="aud-btn aud-btn--primary" to="/">{t('nf.home')}</Link>
          <Link className="aud-btn aud-btn--ghost" to="/hall">{t('nav.hall')}</Link>
        </div>
      </div>
    </div>
  );
}
