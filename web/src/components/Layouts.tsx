import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Icon, Sprite } from './Icon';
import { Toasts } from './Toasts';
import { setLang, t, useLang, type Lang } from '../lib/i18n';

const soundEnabled = () => localStorage.getItem('aud-sound') === 'on';

/** "Verdict sound" checkbox (preference kept in localStorage). */
function SoundToggle({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(soundEnabled);
  return (
    <label className="toggle-sound">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          localStorage.setItem('aud-sound', e.target.checked ? 'on' : 'off');
        }}
      />{' '}
      {children}
    </label>
  );
}

/** <body> classes and product.css sheet for the active layout. */
function useBodyMode(app: boolean, page: string) {
  useEffect(() => {
    document.body.className = app ? 'aud-body app' : 'aud-body';
    document.body.dataset.page = page;
    if (!app) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/css/product.css';
    document.head.append(link);
    return () => link.remove();
  }, [app, page]);
}

const NAV: Array<[string, string, string, string]> = [
  ['/', '/', 'nav.audit', 'Audit an agent'],
  ['/hall', '/salon', 'nav.hall', 'Hall of Stones'],
  ['/verify', '/verificar', 'nav.verify', 'Verify'],
  ['/methodology', '/metodologia', 'nav.method', 'Methodology'],
];
const PAGE_OF: Record<string, string> = { '/': '/', '/hall': '/salon', '/salon': '/salon', '/verify': '/verificar', '/verificar': '/verificar', '/methodology': '/metodologia', '/metodologia': '/metodologia' };

/** Product-screen layout: header with EN|ES and mobile menu, footer with sound toggle. */
export function AppLayout() {
  const lang = useLang();
  const { pathname } = useLocation();
  const page = PAGE_OF[pathname] ?? (/^\/(report|informe|piedra)\//.test(pathname) ? '/report' : '404');
  const [open, setOpen] = useState(false);
  useBodyMode(true, page);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onClick = (e: MouseEvent) => !(e.target as HTMLElement).closest('.app-head') && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [open]);

  return (
    <>
      <Sprite />
      <a className="skip" href="#main">{t('common.skip')}</a>
      <header className="app-head">
        <div className="app-head__in">
          <Link className="brand-link" to="/" aria-label={t('nav.homeLabel')}>
            <img src="/brand/logo/audithor-lockup-h-on-dark.svg" alt="Audithor" width={150} height={30} />
          </Link>
          <span className="aud-chip aud-chip--info app-head__net">testnet</span>
          <nav className={`app-nav${open ? ' is-open' : ''}`} id="app-nav" aria-label={t('nav.label')}>
            {NAV.map(([href, key, label, fallback]) => (
              <Link key={href} to={href} aria-current={key === page ? 'page' : undefined}>
                {t(label) || fallback}
              </Link>
            ))}
          </nav>
          <div className="lang" role="group" aria-label={t('nav.language')}>
            {(['en', 'es'] as Lang[]).map((l) => (
              <button key={l} type="button" aria-pressed={l === lang} onClick={() => setLang(l)}>
                <span aria-hidden="true">{l.toUpperCase()}</span>
                <span className="aud-visually-hidden">{l === 'en' ? 'English' : 'Español'}</span>
              </button>
            ))}
          </div>
          <button type="button" className="menu-btn" id="menu-btn" aria-expanded={open} aria-controls="app-nav" aria-label={t('nav.menu')} onClick={() => setOpen((o) => !o)}>
            <span aria-hidden="true" />
          </button>
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="app-foot">
        <div className="app-foot__in">
          <p>
            <span className="app-foot__motto">{t('footer.motto')}</span> <span className="aud-muted">{t('footer.note')}</span>
          </p>
          <SoundToggle>{t('footer.sound')}</SoundToggle>
        </div>
      </footer>
      <Toasts />
    </>
  );
}

/** Landing layout (original header and footer, in English). */
export function SiteLayout() {
  useBodyMode(false, '/');
  return (
    <>
      <Sprite />
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-head">
        <div className="wrap">
          <Link className="brand-link" to="/" aria-label="Audithor, home">
            <img src="/brand/logo/audithor-lockup-h-on-dark.svg" alt="Audithor" width={170} height={34} />
          </Link>
          <span className="aud-chip aud-chip--info net-chip" data-net>testnet</span>
          <nav className="site-nav" aria-label="Main">
            <Link to="/" aria-current="page">Audit</Link>
            <Link to="/hall">Hall of Stones</Link>
            <Link to="/verify">Verify</Link>
            <Link to="/methodology">Methodology</Link>
          </nav>
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="site-foot">
        <div className="wrap">
          <p>
            Audithor · Facts are carved in stone.
            <br />
            <span className="aud-muted">Hedera testnet · public Mirror Node data · open methodology.</span>
          </p>
          <SoundToggle>Verdict sound</SoundToggle>
        </div>
      </footer>
      <Toasts />
    </>
  );
}

// Re-export for pages that need the status icon.
export { Icon };
