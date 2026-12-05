# Audithor · UX review and redesign (product screens)

Scope: report, verifier, Hall of Stones, methodology, 404 and error/empty/loading states. The landing (`public/index.html`, `home.js`, `app.css`, `partials/header|footer|head`) is untouched and stays in Spanish; redesigned screens load `css/product.css` and the `app-header`/`app-footer` partials instead.

## 1. Heuristic evaluation (Nielsen) of the previous UI

Severity: 4 = blocks understanding · 3 = major · 2 = minor · 1 = cosmetic.

| # | Finding | Heuristic | Sev. | Change |
|---|---|---|---|---|
| 1 | Report answers late: verdict card, 9 metric tiles, 4 tables and the certificate compete above the fold; on mobile the certificate sits at the very bottom of a 5,700 px page. | 8 Aesthetic & minimalist | 4 | Answer first: verdict + one sentence + 4 KPIs. Everything else moved to linked views (Graph, Evidence, Method) and disclosures. |
| 2 | Long Skald paragraphs repeat the same numbers 3-4 times (verdict summary, metric tiles, stone text, split bar). | 8 | 3 | Each number appears once; text replaced by charts (split bar, score gauge, concentration meter, weekly income bars, rule checklist). |
| 3 | Theme words without plain meaning: "Thing", "piedra rúnica", "Grieta", "Volver al Thing". | 2 Match with the real world | 3 | Functional titles always plain (Audit report, Certificate, Verify a certificate, Hall of Stones); theme kept as secondary eyebrow/flavor. |
| 4 | Spanish only; plural bug "1 cuentas pagaron"; server sentences in Spanish inside the report. | 2 / 4 Consistency | 3 | i18n EN (default) + ES with plural rules; report text derived from structured data. |
| 5 | Evidence table forces horizontal scroll on mobile; signal column repeats "Pago x402 vía facilitador…" on every row. | 7 Flexibility / 8 | 3 | Tables become stacked cards ≤ 720 px; search, filters and sort; x402 shown as a tag. |
| 6 | "Why this verdict" shows only failed reasons as prose; users cannot see how close each rule is. | 1 Visibility of status / 6 Recognition | 3 | Rules shown as a pass/fail checklist with value, threshold and meter. |
| 7 | No way to see *where* the money comes from; circular flow only as a text path. | 6 Recognition over recall | 3 | Flow-of-funds graph (SVG) with highlighted loops, node drawer, text-equivalent list. |
| 8 | Certificate state unclear ("Pendiente de configurar", long explanation). | 1 / 2 | 2 | One human line: "Signed with SHA-256. Not recorded on Hedera yet: the server has no Hedera keys." |
| 9 | Error states: report errors other than 404 fall through to a 404; API messages are server Spanish strings. | 9 Help recover from errors | 2 | Error codes mapped client-side to localized title + recovery action (Try again); 404 kept as Bonk moment. |
| 10 | Mobile nav crams 4 links at 0.8 rem; no persistent actions. | 7 / 3 User control | 2 | Compact header with menu button and EN/ES switch; fixed bottom action bar on the report. |
| 11 | Hall cards: wrapping, no search/filter, no score. | 7 | 2 | Scannable rows (rank, rune, verdict, third-party bar, score, HCS status), verdict chips and search. |
| 12 | Methodology is one long table + prose. | 8 / 10 Help & docs | 2 | Question first, verdict "ladder" with live thresholds, signal cards, short limits, collapsible API sections, in-page chips. |
| 13 | Verdict colors used decoratively (tile borders, chips everywhere). | 4 / 8 | 1 | Verdict colors only on the verdict, class data (charts, chips, flags) and pass/fail. |

## 2. Information architecture

```
/report/:hash            Overview   verdict · why · KPIs · actions │ rules · income split + weekly · findings · flow preview · certificate · all figures (collapsed)
/report/:hash/graph      Flow graph full graph (pan/zoom) + counterparties list (text equivalent)
/report/:hash/evidence   Evidence   all income rows · search · class filter · sort · show more
/report/:hash/method     Method     rule checklist · owner accounts · thresholds · limits · technical details
/verify                  Verify a certificate   form → result banner + checklist → how it works
/hall                    Hall of Stones          filter + search → ranked rows → report
/methodology             Methodology             question → verdicts → signals → limits → certificate → for agents
404                      Bonk moment + two exits
```
Legacy routes keep working: `/informe/:hash` and `/piedra/:hash` (normalized to `/report/:hash`), `/verificar`, `/salon`, `/metodologia`. Report sub-views use `history.pushState`: deep-links and the back button work; a compact verdict header stays visible on sub-views; breadcrumbs: Hall of Stones / account / view.

## 3. Patterns (when to use what)

| Pattern | Use | Examples |
|---|---|---|
| Screen / route | Content worth linking or long enough to need its own scroll | Graph, Evidence, Method |
| Tabs (links with `aria-current`) | Switching between sibling views of one report | Report sub-navigation |
| Drawer (right side; bottom sheet ≤ 720 px) | Inspect a detail without losing context; read-only | Counterparty, graph node, finding |
| Modal (centered; bottom sheet ≤ 720 px) | An action with a decision or a copy step | Verify certificate, Share/badge, Download JSON, Re-audit (with consent), mobile "More" |
| Disclosure (`<details>`) | Secondary detail inside a page | All figures, CLI command, MCP/x402 |
| Toast | Confirmation of an async action | Stone recorded, file loaded |
| Inline state | Empty / no results within a section | No findings, no matches |
| Full state | Page-level failure or emptiness | Report not found, Mirror Node down, empty Hall |
| Skeleton + ravens | Loading | Report, Hall, Methodology |

Dialogs use native `<dialog>` (focus trap, Esc, backdrop click, focus returns to the trigger). Progress for re-audit shows stages honestly: they advance on a timer but the last one only completes when the real response arrives ("Stages are approximate; results are real").

## 4. Visual system
- Tokens `--aud-*` only; spacing scale 4/8/12/16/24/32/48/64; reading width ≤ 65ch; page width 960 px (report), 760 px (verify), 880 px (methodology).
- Type: display (Cinzel: verdict, page titles) · H2 panel (Inter 22 px) · body · meta/labels (mono caps). Four levels max.
- Charts: own SVG, no libraries. Class colors: third = verified green, owner-linked = partial amber, circular = suspect red (striped in bars, dashed animated loop in the graph), no history = granite. Every chart has `role="img"` + an `aria-label` with the same data.
- Motion: verdict scene only on a fresh audit or on "Replay"; loop dashes and skeletons stop with `prefers-reduced-motion`.
- Mobile first, tested at 360 / 390 px: one column, tap targets ≥ 44 px, verdict above the fold, tables → cards, fixed action bar.

## 5. i18n
`public/js/i18n.js` (no dependencies) + `public/locales/{en,es}.json`. Order: `?lang=` → `localStorage['aud-lang']` → `navigator.language` (es* → ES) → EN. Updates `<html lang>`, formats numbers/dates with `Intl` per locale, plural keys `{one, other}` via `Intl.PluralRules`. Report prose is derived in `public/js/report-text.js` from codes, metrics and thresholds; engine signals (Spanish strings) are recognized by pattern and re-expressed, falling back to the original text. The signed report JSON is unchanged, so hashes and verification are unaffected.

## 6. Open decisions for the owner
- Verified state could not be shown with real testnet data (no Verified account found); it uses the same components as Partial.
- The landing still links to Spanish routes and has no EN/ES switch; when it is redesigned, include `app-header` to share the switch.
- Server-side Spanish strings (`verdict.summary`, `signals`) remain in the JSON for compatibility; adding stable codes server-side would change future report hashes (not existing ones) and was avoided.
