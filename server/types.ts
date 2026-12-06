// Domain types shared by the engine, the API and the clients (Mirror Node, HCS, x402).

/** Verdict code. */
export type VerdictCode = 'verified' | 'partial' | 'suspect' | 'none';

/** Request budget against Mirror Node for one audit. */
export interface Budget {
  used: number;
  max: number;
}

/** Mirror Node request options. */
export interface RequestOpts {
  budget?: Budget;
  signal?: AbortSignal;
}

/** Certification (HCS) state stored in the index. */
export interface CertState {
  status: 'pending_config' | 'published' | 'failed' | 'not_requested';
  topicId?: string;
  sequence?: number;
  transactionId?: string;
  error?: string;
}

/** Report index entry. */
export interface IndexEntry {
  hash: string;
  account: string;
  verdict: VerdictCode;
  score: number | null;
  thirdPct: number;
  linkedPct: number;
  income: number;
  asset: string;
  generatedAt: string;
  windowFrom: string;
  windowTo: string;
  listed: boolean;
  payment: Record<string, unknown> | null;
  cert: CertState;
  ens?: { name?: string; txs?: unknown; error?: string };
}

/** Audit report (full shape in audit/report.ts; here only what the service layer uses). */
export interface Report {
  integrity: { hash: string; [k: string]: unknown };
  subject: { account: string; [k: string]: unknown };
  network: string;
  engineVersion: string;
  generatedAt: string;
  window: { from: string; to: string; effectiveDays: number; [k: string]: unknown };
  verdict: { code: VerdictCode; label: string; score: number | null; summary?: string; [k: string]: unknown };
  metrics: {
    income: number;
    primaryAsset: { symbol: string; [k: string]: unknown };
    pct: { third: number; linked: number; circular: number; [k: string]: number };
    [k: string]: any;
  };
  [k: string]: any;
}

/** Rune-stone message engraved on HCS (audithor.cert/v1). */
export interface CertMessage {
  schema: string;
  app: string;
  account: string;
  network: string;
  verdict: VerdictCode;
  thirdPct: number;
  linkedPct: number;
  score: number | null;
  window: { from: string; to: string };
  reportHash: string;
  reportUrl: string;
  engine: string;
  issuedAt: string;
}
