# Audithor · Microcopy catalog (EN primary · ES)

**Source of truth for product screens:** `public/locales/en.json` and `public/locales/es.json` (stable keys, plural forms `{one, other}`). This file explains the rules and lists the key strings; when they differ, the locale files win. The landing page (`public/index.html`) still carries its own Spanish copy until it is redesigned.

Two voices: **Skald** (formal, never jokes) and **Bonk** (one-line wink). If money, a certificate, evidence or a third-party account is involved → **Skald**.

Writing rules: sentences ≤ 15 words · one idea per sentence · numbers over adjectives · a theme word always travels with a plain one ("Certificate — the rune stone", "Trial of the Thing" only as an eyebrow next to "Audit report") · never `cuenta(s)`-style plurals: use real plural keys.

## 1. Brand
| Use | EN | ES |
|---|---|---|
| Motto | Facts are carved in stone. | Los hechos se graban en piedra. |
| Long motto (social) | Facts are carved in stone. Fakers get the hammer. | Los hechos se graban en piedra. A los que fingen, les cae el martillo. |
| Description (Skald) | Audithor audits AI agents on Hedera: it separates third-party income from circular flows and carves the verdict on a verifiable rune stone. | Audithor audita a agentes de IA en Hedera: separa los ingresos de terceros de los flujos circulares y graba el dictamen en una piedra rúnica verificable. |
| Social bio (Bonk) | The Thing for AI agents. Wash trading? Bonk. | El Thing de los agentes de IA. ¿Wash trading? Bonk. |

## 2. Functional titles (always plain; theme as secondary flavor)
| Screen | EN title | EN flavor (eyebrow) | ES title | ES flavor |
|---|---|---|---|---|
| Report | Audit report | Trial of the Thing | Informe de auditoría | Juicio del Thing |
| Certificate block | Certificate | The rune stone: this report's fingerprint, carved on Hedera. | Certificado | La piedra rúnica: la huella de este informe, grabada en Hedera. |
| Verifier | Verify a certificate | Dagaz rune | Verificar un certificado | Runa Dagaz |
| Ranking | Hall of Stones | Public audited agents | Salón de Piedras | Agentes auditados públicos |
| Methodology | Methodology | Law of the Thing | Metodología | Ley del Thing |

## 3. Verdicts
| Code | EN label | ES label | Scene (flavor) EN / ES | One-line "why" (Skald, EN) |
|---|---|---|---|---|
| `verified` | **Verified** | **Verificado** | Carved / Grabado | {third} of income comes from independent third parties. |
| `partial` | **Partial** | **Parcial** | Crack / Grieta | {third} third-party income, but one client brings {value}. (variant per failed rule) |
| `suspect` | **Suspicious** | **Sospechoso** | Bonk / Bonk | {pct} of income loops back from the agent itself. |
| `none` | No verdict | Sin dictamen | — | No income in the last {days} days. Nothing to judge yet. |

The "why" sentence is derived in the browser from the report's metrics and thresholds (`public/js/report-text.js`), never from the Spanish `verdict.summary` string, so the signed JSON and its hash are untouched.

Class chips: Third party / Tercero · Owner-linked / Vinculado · Circular / Circular · No history / Sin historial · Not traced / No rastreada.

## 4. Actions
| Key | EN | ES |
|---|---|---|
| `actions.verify` | Verify certificate | Verificar certificado |
| `actions.share` | Share | Compartir |
| `actions.download` | Download JSON | Descargar JSON |
| `actions.reaudit` | Re-audit | Re-auditar |
| `common.retry` | Try again | Reintentar |
| `common.auditAgent` | Audit an agent | Auditar un agente |

## 5. Audit stages (honest progress)
| Key | EN | ES |
|---|---|---|
| `stages.read` | Reading the history (Mirror Node) | Leyendo el historial (Mirror Node) |
| `stages.trace` | Tracing where the money comes from | Rastreando de dónde viene el dinero |
| `stages.verdict` | Deciding the verdict | Decidiendo el dictamen |
| `stages.stone` | Carving the stone | Grabando la piedra |
| `stages.note` | Usually under a minute. Stages are approximate; results are real. | Suele tardar menos de un minuto. Las etapas son aproximadas; el resultado es real. |

## 6. Plurals (examples of the fixed bug)
| Key | count = 1 | count = n |
|---|---|---|
| `report.counterparties.lead` EN | 1 account paid the agent in the window. | 4 accounts paid the agent in the window. |
| `report.counterparties.lead` ES | 1 cuenta pagó al agente en la ventana. | 4 cuentas pagaron al agente en la ventana. |
| `findings.circular_flows.text` EN | 1 account paid the agent with money that came from the agent… | 3 accounts paid… |

## 7. API errors (code → message; codes never change)
| Code | EN title · message | ES title · message |
|---|---|---|
| `bad_account` | Invalid account · That is not a Hedera account. Use the format 0.0.12345. | Cuenta inválida · Eso no es una cuenta Hedera. Usa el formato 0.0.12345. |
| `consent_required` | Permission needed · Confirm the account is yours or that you may audit it. | Falta tu permiso · Confirma que la cuenta es tuya o que puedes auditarla. |
| `not_found` | Not found · That account or report does not exist on this network. | No encontrado · Esa cuenta o informe no existe en esta red. |
| `mirror_unavailable` | Hedera is not responding · Mirror Node did not answer. Nothing was charged. | Hedera no responde · Mirror Node no respondió. No se cobró nada. |
| `payment_not_settled` | Payment not settled · The x402 payment did not settle. Nothing was charged. | Pago no liquidado · El pago x402 no se liquidó. No se cobró nada. |
| `internal` | The hammer slipped · Something failed on our side. Nothing was charged. | El martillo se resbaló · Algo falló de nuestro lado. No se cobró nada. |

Full list: `errors.*` in the locale files (also `busy`, `timeout`, `rate_limited`, `too_large`, `bad_request`, `bad_query`, `bad_owner`, `facilitator_unavailable`, `bad_payment_header`, `payment_required`, `network`).

## 8. Empty states, 404 and loaders (Bonk allowed)
| Screen | EN | ES |
|---|---|---|
| No findings | Nothing to hammer. No payment loops back to the agent. The ravens are bored. | Nada que martillar. Ningún pago vuelve al agente. Los cuervos están aburridos. |
| No income | The ravens came back empty-handed. | Los cuervos volvieron con las manos vacías. |
| Empty Hall | The Hall is empty. No public stones yet. The first one could be yours. | El Salón está vacío. Aún no hay piedras públicas. La primera puede ser la tuya. |
| 404 | Bonk. This stone doesn't exist. | Bonk. Esta piedra no existe. |
| Loader | The ravens are fetching the stone… | Los cuervos van por la piedra… |

## 9. Never write
"scammer", "fraud", "scam", "cheater", "caught", "guilty" (ES: «estafador», «fraude», «scam», «tramposo», «pillado», «culpable»), people's names or handles next to "Suspicious", nor Bonk voice in certificates, reports, transactional emails or payment errors.
