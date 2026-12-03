// Reglas del dictamen. Umbrales en config/methodology.json (se declaran en cada informe).
export const VERDICT_LABEL = { verified: 'Verificado', partial: 'Parcial', suspect: 'Sospechoso', none: 'Sin dictamen' };
export const VERDICT_SCENE = { verified: 'Grabado', partial: 'Grieta', suspect: 'Bonk', none: null };

/**
 * @returns {{code: 'verified'|'partial'|'suspect'|'none', label: string, scene: string|null, reasons: string[]}}
 */
export function decideVerdict(m, rules) {
  const v = rules.verdict;
  const reasons = [];
  const out = (code) => ({ code, label: VERDICT_LABEL[code], scene: VERDICT_SCENE[code], reasons });
  if (!m.incomeTxCount) {
    reasons.push('No hay ingresos en la ventana analizada.');
    return out('none');
  }
  if (m.pct.linked >= v.suspectMinLinkedPct) reasons.push(`Ingresos vinculados o circulares: ${m.pct.linked} % (umbral Sospechoso: ${v.suspectMinLinkedPct} %).`);
  if (m.pct.circular >= v.suspectMinCircularPct) reasons.push(`Ingresos circulares: ${m.pct.circular} % (umbral Sospechoso: ${v.suspectMinCircularPct} %).`);
  if (reasons.length) return out('suspect');

  const checks = [
    [m.pct.third >= v.verifiedMinThirdPct, `Ingresos de terceros: ${m.pct.third} % (mínimo para Verificado: ${v.verifiedMinThirdPct} %).`],
    [m.thirdPartyClients >= v.verifiedMinThirdPartyClients, `Clientes terceros: ${m.thirdPartyClients} (mínimo para Verificado: ${v.verifiedMinThirdPartyClients}).`],
    [!m.topClient || m.topClient.pct <= v.verifiedMaxTopClientPct, `Mayor cliente: ${m.topClient?.pct ?? 0} % de los ingresos (máximo para Verificado: ${v.verifiedMaxTopClientPct} %).`],
    [m.incomeTxCount >= v.minIncomeTx, `Transacciones de ingreso: ${m.incomeTxCount} (mínimo para Verificado: ${v.minIncomeTx}).`],
  ];
  const failed = checks.filter(([ok]) => !ok).map(([, t]) => t);
  if (!failed.length) {
    reasons.push(...checks.map(([, t]) => t));
    return out('verified');
  }
  reasons.push(...failed);
  return out('partial');
}

/** Puntaje 0-100 para consultas de agentes (MCP): % de terceros con penalización por concentración. */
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
