import { useSyncExternalStore } from 'react';
import { Icon } from './Icon';
import { t } from '../lib/i18n';

type Kind = 'success' | 'warning' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: Kind;
  title: string;
  msg: string;
}

let items: ToastItem[] = [];
let seq = 0;
const subs = new Set<() => void>();
const set = (next: ToastItem[]) => {
  items = next;
  subs.forEach((s) => s());
};

/** Shows a temporary notice (5 s; errors 9 s). */
export function toast(kind: Kind, title: string, msg = ''): void {
  const id = ++seq;
  set([...items, { id, kind, title, msg }]);
  setTimeout(() => dismiss(id), kind === 'error' ? 9000 : 5000);
}
const dismiss = (id: number) => set(items.filter((i) => i.id !== id));

const ICON: Record<Kind, string> = { success: 'sello', warning: 'grieta', error: 'runa-isa', info: 'cuervo' };

/** Notice region; mounted once in the layout. */
export function Toasts() {
  const list = useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => items);
  if (!list.length) return null;
  return (
    <div className="aud-toasts app-toasts">
      {list.map((n) => (
        <div key={n.id} className={`aud-toast aud-toast--${n.kind}`} role={n.kind === 'error' ? 'alert' : 'status'}>
          <Icon name={ICON[n.kind]} />
          <div>
            <p className="aud-toast__title">{n.title}</p>
            {n.msg ? <p className="aud-toast__msg">{n.msg}</p> : null}
          </div>
          <button className="aud-toast__close" type="button" aria-label={t('common.close')} onClick={() => dismiss(n.id)}>
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
