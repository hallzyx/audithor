import { t } from './i18n';

export type VerdictCode = 'verified' | 'partial' | 'suspect' | 'none';

/** Icon and chip variant per verdict. */
export const VERDICT_META: Record<string, { icon: string; chip: string }> = {
  verified: { icon: 'sello', chip: 'verified' },
  partial: { icon: 'grieta', chip: 'partial' },
  suspect: { icon: 'rayo', chip: 'suspect' },
  none: { icon: 'piedra', chip: '' },
};
export const verdictLabel = (code: string): string => t(`verdict.${code}.label`);
