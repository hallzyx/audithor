// Texto localizado del informe derivado en el cliente a partir de datos estructurados ya presentes en el
// informe (códigos, métricas, umbrales). El JSON firmado no cambia: su hash canónico sigue intacto.
// Las señales del motor llegan como frases en español: se reconocen por patrón y se re-expresan con claves
// estables; si una frase no se reconoce, se muestra tal cual (degradación segura).
import { t, fmtPct, fmtNum, fmtDate, fmtDuration } from './i18n.js';

export const VERDICT_META = {
  verified: { icon: 'sello', chip: 'verified' },
  partial: { icon: 'grieta', chip: 'partial' },
  suspect: { icon: 'rayo', chip: 'suspect' },
  none: { icon: 'piedra', chip: '' },
};
export const CLASS_TONE = { third: 'verified', linked: 'partial', circular: 'suspect', unverified: '', unanalyzed: '' };
export const verdictLabel = (code) => t(`verdict.${code}.label`);
export const classLabel = (cls) => t(`class.${cls}`);

/** Reglas del dictamen re-evaluadas con las cifras y umbrales del propio informe (misma lógica que server/audit/rules.js). */
export function ruleChecks(r) {
  const m = r.metrics;
  const v = r.thresholds.verdict;
  const top = m.topClient?.pct ?? 0;
  const suspect = [
    { id: 'linked', ok: m.pct.linked < v.suspectMinLinkedPct, value: fmtPct(m.pct.linked), limit: fmtPct(v.suspectMinLinkedPct), op: '<', pct: m.pct.linked, max: v.suspectMinLinkedPct },
    { id: 'circular', ok: m.pct.circular < v.suspectMinCircularPct, value: fmtPct(m.pct.circular), limit: fmtPct(v.suspectMinCircularPct), op: '<', pct: m.pct.circular, max: v.suspectMinCircularPct },
  ];
  const verified = [
    { id: 'third', ok: m.pct.third >= v.verifiedMinThirdPct, value: fmtPct(m.pct.third), limit: fmtPct(v.verifiedMinThirdPct), op: '≥', pct: m.pct.third, min: v.verifiedMinThirdPct },
    { id: 'clients', ok: m.thirdPartyClients >= v.verifiedMinThirdPartyClients, value: fmtNum(m.thirdPartyClients, 0), limit: fmtNum(v.verifiedMinThirdPartyClients, 0), op: '≥' },
    { id: 'top', ok: !m.topClient || top <= v.verifiedMaxTopClientPct, value: fmtPct(top), limit: fmtPct(v.verifiedMaxTopClientPct), op: '≤', pct: top, max: v.verifiedMaxTopClientPct },
    { id: 'tx', ok: m.incomeTxCount >= v.minIncomeTx, value: fmtNum(m.incomeTxCount, 0), limit: fmtNum(v.minIncomeTx, 0), op: '≥' },
  ];
  return { suspect, verified };
}

/** Una sola frase (≤ 15 palabras) que explica el dictamen. */
export function verdictSentence(r) {
  const m = r.metrics;
  const code = r.verdict.code;
  if (code === 'none') return t('why.none', { days: r.window.days });
  if (code === 'verified') return t('why.verified', { third: fmtPct(m.pct.third) });
  if (code === 'suspect') {
    if (m.pct.circular >= r.thresholds.verdict.suspectMinCircularPct) return t('why.suspectCircular', { pct: fmtPct(m.pct.circular) });
    return t('why.suspectLinked', { pct: fmtPct(m.pct.linked) });
  }
  const failed = ruleChecks(r).verified.find((c) => !c.ok);
  return t(`why.partial.${failed?.id || 'third'}`, { third: fmtPct(m.pct.third), value: failed?.value, limit: failed?.limit });
}

export function checkText(c) {
  return { label: t(`rules.${c.id}.label`), detail: t(`rules.${c.id}.detail`, { value: c.value, limit: c.limit }) };
}

// ---------------------------------------------------------------- hallazgos
export function findingText(f, r) {
  const m = r.metrics;
  const n = f.accounts.length;
  const sym = m.primaryAsset.symbol;
  const p = {
    circular_flows: { count: n, pct: fmtPct(m.pct.circular) },
    owner_linked: { count: n, pct: fmtPct(m.pct.linkedOnly) },
    no_history: { count: n },
    concentration: { pct: fmtPct(m.topClient?.pct), limit: fmtPct(r.thresholds.verdict.verifiedMaxTopClientPct) },
    negative_margin: { amount: `${fmtNum(m.margin, 4)} ${sym}` },
    owner_capital: { count: m.ownerContributionsTxCount, amount: `${fmtNum(m.ownerContributions, 4)} ${sym}` },
  }[f.id];
  if (!p) return { title: f.title, text: f.text };
  return { title: t(`findings.${f.id}.title`), text: t(`findings.${f.id}.text`, p) };
}
export const SEVERITY_ORDER = { high: 0, medium: 1, low: 2, info: 3 };

// ---------------------------------------------------------------- señales del motor (ES → clave)
const toMin = (n, u) => Number(n) * (u === 'h' ? 60 : u === 'min' ? 1 : 1440);
const SIGNALS = [
  [/^No analizada: se alcanzó el límite de rastreo por auditoría$/, () => t('signals.notAnalyzed')],
  [/^Misma llave pública que el agente o el dueño$/, () => t('signals.sameKeyAny')],
  [/^Misma llave pública que el agente$/, () => t('signals.sameKey')],
  [/^Retorna al origen en (\d+) saltos \((\d+) (min|h|días)\)$/, (h, n, u) => t('signals.circular', { hops: h, time: fmtDuration(toMin(n, u)) })],
  [/^Fondeada por el dueño el (\d{4}-\d{2}-\d{2})$/, (d) => t('signals.ownerFunded', { date: fmtDate(d) })],
  [/^Fondeada desde una cuenta del dueño a (\d+) saltos \((\d{4}-\d{2}-\d{2})\)$/, (h, d) => t('signals.ownerFundedHops', { hops: h, date: fmtDate(d) })],
  [/^Cuenta creada (\d+) (min|h|días) antes de pagar, sin historial propio \((\d+) contraparte\(s\) aparte del agente\)$/, (n, u, c) => t('signals.noHistory', { time: fmtDuration(toMin(n, u)), count: Number(c) })],
  [/^Cuenta antigua con pocas contrapartes propias en la muestra \((\d+)\)$/, (c) => t('signals.fewCounterparties', { count: Number(c) })],
  [/^Contraparte con historial propio \((\d+)(\+?) contrapartes\)$/, (c, plus) => t('signals.ownHistory', { count: Number(c), n: `${c}${plus}` })],
  [/^Sin fondeo común \(solo cuentas concentradoras\)$/, () => t('signals.noCommonFundingHub')],
  [/^Sin fondeo común$/, () => t('signals.noCommonFunding')],
  [/^Pago x402 vía facilitador (0\.0\.\d+)$/, (a) => t('signals.x402', { account: a })],
  [/^Cuenta declarada como del dueño por el solicitante$/, () => t('signals.declaredOwner')],
  [/^Creó o fondeó la cuenta del agente \((\d{4}-\d{2}-\d{2})\)$/, (d) => t('signals.creator', { date: fmtDate(d) })],
];
const CLASS_ES = { Tercero: 'third', Vinculado: 'linked', Circular: 'circular', 'Sin historial': 'unverified', 'No analizada': 'unanalyzed' };
export function signalText(s) {
  if (!s) return '';
  return String(s)
    .split(' · ')
    .map((part) => {
      if (CLASS_ES[part]) return classLabel(CLASS_ES[part]);
      for (const [re, fn] of SIGNALS) {
        const m = re.exec(part);
        if (m) return fn(...m.slice(1));
      }
      return part;
    })
    .join(' · ');
}

export function ownerText(o) {
  return t(`owners.${o.reason}`) || o.text;
}

/** Límites declarados: los fijos se re-expresan con los umbrales; las notas de truncado se reconocen por patrón. */
export function limitNotes(r) {
  const th = r.thresholds;
  const fixed = [t('limits.rules'), t('limits.hops', { hops: th.maxHops, credits: th.signals.funderSampleCredits }), t('limits.owner'), t('limits.hubs', { n: th.signals.hubMinDistinctRecipients }), t('limits.asset'), t('limits.public')];
  const extra = r.limits.notes.slice(6).map((n) => {
    let m = /^La cuenta tiene más transacciones de las que se leen por auditoría \((\d+)\); la ventana efectiva empieza el (\d{4}-\d{2}-\d{2})\.$/.exec(n);
    if (m) return t('limits.truncated', { n: fmtNum(Number(m[1]), 0), date: fmtDate(m[2]) });
    m = /^(\d+) contraparte\(s\) no se rastrearon/.exec(n);
    if (m) return t('limits.untraced', { count: Number(m[1]) });
    return n;
  });
  return [...fixed, ...extra];
}
