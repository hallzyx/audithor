import { useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { t } from '../lib/i18n';

/** Reusable error / empty state (Bonk voice in the headline, Skald in the explanation). */
export function StateBlock({ art = 'piedra', title, text, actions, code, level = 'h1' }: { art?: string; title: string; text?: string; actions?: ReactNode; code?: string; level?: 'h1' | 'h2' }) {
  const H = level;
  return (
    <div className="state">
      {code ? (
        <p className="state__code" aria-hidden="true">{code}</p>
      ) : (
        <div className="state__art" aria-hidden="true">
          <Icon name={art} />
        </div>
      )}
      <H className="state__title">{title}</H>
      {text ? <p className="state__text">{text}</p> : null}
      {actions ? <div className="state__actions">{actions}</div> : null}
    </div>
  );
}

/** "Copy" hook with temporary feedback. */
function useCopy(value: string) {
  const [label, setLabel] = useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setLabel(t('common.copied'));
    } catch {
      setLabel(t('common.copyFailed'));
    }
    setTimeout(() => setLabel(null), 1600);
  };
  return { text: label ?? t('common.copy'), label, copy };
}

/** "Copy" button with icon and temporary feedback. */
export function CopyButton({ value, text, className = 'aud-btn aud-btn--sm' }: { value: string; text?: string; className?: string }) {
  const c = useCopy(value);
  return (
    <button type="button" className={className} onClick={c.copy}>
      <Icon name="runa-ansuz" />
      <span>{c.label ?? text ?? t('common.copy')}</span>
    </button>
  );
}

/** Long value (hash, id) truncated + copy button. */
export function Copyable({ value, shown = value }: { value: string; shown?: string }) {
  const { text, copy } = useCopy(value);
  return (
    <span className="copyable">
      <span className="aud-mono" title={value}>{shown}</span>
      <button type="button" className="copyable__btn" aria-label={t('common.copyFull')} onClick={copy}>
        <span>{text}</span>
      </button>
    </span>
  );
}

/** Enlace externo seguro. */
export function ExtLink({ href, className = 'aud-link', children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** Skeleton loading frame. */
export function Skeleton({ children }: { children: ReactNode }) {
  return (
    <div className="skel" aria-hidden="true">
      {children}
    </div>
  );
}
