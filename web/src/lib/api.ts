import { has, t } from './i18n';

/** Normalized API response (never throws). */
export interface ApiResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  headers?: Headers;
  network?: boolean;
}

/** JSON fetch against the Audithor API. A network failure returns status 0. */
export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, { headers: { accept: 'application/json', ...(opts.body ? { 'content-type': 'application/json' } : {}) }, ...opts });
    let data: T | null = null;
    try {
      data = await res.json();
    } catch {
      /* noop */
    }
    return { ok: res.ok, status: res.status, data, headers: res.headers };
  } catch {
    return { ok: false, status: 0, data: null, network: true };
  }
}

/** Maps {error:{code}} (or an x402 402) to localized text; never changes the server codes. */
export function apiErrorText(res: ApiResult | null): { title: string; msg: string } {
  if (!res) return { title: t('errors.network.title'), msg: t('errors.network.msg') };
  if (res.status === 402) return { title: t('errors.payment_required.title'), msg: t('errors.payment_required.msg') };
  const code = (res.data as any)?.error?.code;
  if (code && has(`errors.${code}.title`)) return { title: t(`errors.${code}.title`), msg: t(`errors.${code}.msg`) };
  return { title: t('errors.internal.title'), msg: t('errors.internal.msg') };
}
