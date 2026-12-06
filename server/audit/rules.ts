// Verdict rules. Thresholds live in config/methodology.json (declared in every report).
export const VERDICT_LABEL = { verified: 'Verified', partial: 'Partial', suspect: 'Suspicious', none: 'No verdict' };
export const VERDICT_SCENE = { verified: 'Engraved', partial: 'Crack', suspect: 'Bonk', none: null };

/**
 * @returns {{code: 'verified'|'partial'|'suspect'|'none', label: string, scene: string|null, reasons: string[]}}
 */
export function decideVerdict(m, rules) {
  const v = rules.verdict;
  const reasons: string[] = [];
  const out = (code: 'verified' | 'partial' | 'suspect' | 'none') => ({ code, label: VERDICT_LABEL[code], scene: VERDICT_SCENE[code], reasons });
  if (!m.incomeTxCount) {
    reasons.push('No hay ingresos en la ventana analizada.');
    return out('none');
  }
  if (m.pct.linked >= v.suspectMinLinkedPct) reasons.push(`Linked or circular income: ${m.pct.linked} % (Suspicious threshold: ${v.suspectMinLinkedPct} %).`);
  if (m.pct.circular >= v.suspectMinCircularPct) reasons.push(`Circular income: ${m.pct.circular} % (Suspicious threshold: ${v.suspectMinCircularPct} %).`);
  if (reasons.length) return out('suspect');

  const checks: Array<[boolean, string]> = [
    [m.pct.third >= v.verifiedMinThirdPct, `Third-party income: ${m.pct.third} % (minimum for Verified: ${v.verifiedMinThirdPct} %).`],
    [m.thirdPartyClients >= v.verifiedMinThirdPartyClients, `Third-party clients: ${m.thirdPartyClients} (minimum for Verified: ${v.verifiedMinThirdPartyClients}).`],
    [!m.topClient || m.topClient.pct <= v.verifiedMaxTopClientPct, `Largest client: ${m.topClient?.pct ?? 0} % of income (maximum for Verified: ${v.verifiedMaxTopClientPct} %).`],
    [m.incomeTxCount >= v.minIncomeTx, `Income transactions: ${m.incomeTxCount} (minimum for Verified: ${v.minIncomeTx}).`],
  ];
  const failed = checks.filter(([ok]) => !ok).map(([, t]) => t);
  if (!failed.length) {
    reasons.push(...checks.map(([, t]) => t));
    return out('verified');
  }
  reasons.push(...failed);
  return out('partial');
}

/** Score 0-100 for agent queries (MCP): third-party % with a concentration penalty. */
export function computeScore(m, rules, code) {
  if (code === 'none') return null;
  const s = rules.score;
  let score = m.pct.third;
  const top = m.topClient?.pct ?? 0;
  if (top > s.concentrationPenaltyFrom) {
    score -= ((top - s.concentrationPenaltyFrom) / (100 - s.concentrationPenaltyFrom)) * s.concentrationPenaltyMax;
  }
  if (code === 'suspect') score = Math.min(score, 30);
  return Math.max(0, Math.min(100, Math.round(score)));
}
