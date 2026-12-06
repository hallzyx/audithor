// Pre-payment check (RF-14): is it worth paying this account?
// Reuses the latest stone if fresh; otherwise runs an audit (without engraving on HCS).
const FRESH_MS = 24 * 3600 * 1000;

export async function shouldPay(svc, account, { maxAgeMs = FRESH_MS, allowAudit = true } = {}) {
  const { store, cfg } = svc;
  let entry = store.entriesFor(account)[0];
  let report = entry ? await store.getReport(entry.hash) : null;
  let source = 'stored';
  if (!report || Date.now() - Date.parse(report.generatedAt) > maxAgeMs) {
    if (!allowAudit) return { account, recommend: false, score: null, verdict: 'none', reason: 'No recent audit for this account.' };
    report = await svc.audit(account);
    entry = await store.saveReport(report, { listed: false });
    source = 'fresh_audit';
  }
  const v = report.verdict;
  const recommend = v.code === 'verified' || (v.code === 'partial' && (v.score ?? 0) >= 60 && report.metrics.pct.linked < 20);
  const cert = entry?.cert || {};
  return {
    account,
    recommend,
    score: v.score,
    verdict: v.code,
    verdict_label: v.label,
    third_party_pct: report.metrics.pct.third,
    linked_pct: report.metrics.pct.linked,
    window_days: report.window.effectiveDays,
    summary: v.summary,
    evidence_url: `${cfg.publicUrl}/informe/${report.integrity.hash}`,
    report_url: svc.reportUrl(report.integrity.hash),
    report_hash: report.integrity.hash,
    hcs_topic: cert.status === 'published' ? cert.topicId : null,
    hcs_sequence: cert.status === 'published' ? cert.sequence : null,
    hashscan_url: `${cfg.hashscanBase}/account/${account}`,
    generated_at: report.generatedAt,
    source,
    method: 'Open rules (no ML); may produce false positives. Recommendation = Verified, or Partial with score ≥ 60 and linked < 20 %.',
  };
}
