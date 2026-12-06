import { useEffect, useRef, type ReactNode } from 'react';
import { t } from '../lib/i18n';

/** Specification of a modal (decision) or drawer (inspectable detail). On mobile both are bottom sheets. */
export interface SheetSpec {
  kind: 'modal' | 'drawer';
  title: string;
  subtitle?: string;
  label?: string;
  body: ReactNode;
  actions?: ReactNode;
}

/** Native <dialog> with header, body and footer; closes with ✕, Escape or a backdrop click. */
export function Sheet({ spec, onClose }: { spec: SheetSpec; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={`sheet sheet--${spec.kind}`} aria-labelledby="sheet-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="sheet__grip" aria-hidden="true" />
      <header className="sheet__head">
        <div>
          {spec.label ? <p className="sheet__label">{spec.label}</p> : null}
          <h2 className="sheet__title" id="sheet-title">{spec.title}</h2>
          {spec.subtitle ? <p className="sheet__sub">{spec.subtitle}</p> : null}
        </div>
        <button type="button" className="sheet__close" aria-label={t('common.close')} onClick={() => ref.current?.close()}>✕</button>
      </header>
      <div className="sheet__body">{spec.body}</div>
      {spec.actions ? <footer className="sheet__foot">{spec.actions}</footer> : null}
    </dialog>
  );
}
