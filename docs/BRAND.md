# Audithor · Brand guide for devs

Direction: **Runic Saga + Bonk**. Audithor is the *Thing* (the Norse assembly that spoke the law): it reads the history, delivers a verdict and engraves it on a **rune stone** (HCS + ENS). Full brand book: open `brand/index.html`.

## 1. Install in 2 minutes

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap">
<link rel="stylesheet" href="/brand/tokens/tokens.css">
<link rel="stylesheet" href="/brand/components/components.css">
<link rel="stylesheet" href="/brand/motion/bonk.css"> <!-- only if you show the verdict scene -->
<link rel="icon" href="/brand/logo/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/brand/logo/apple-touch-icon.png">
<meta property="og:image" content="https://<domain>/brand/logo/og-image.png">
```

- `<html lang="en" data-theme="dark">` (default). Optional light "parchment" mode: `data-theme="light"`.
- `<body class="aud-body">` applies the base background, color and typography.
- Icons: paste the contents of `brand/runes/sprite.svg` at the start of `<body>` (or serve the sprite and use `href="/brand/runes/sprite.svg#aud-i-martillo"` from the same origin) and use `<svg class="aud-icon" aria-hidden="true"><use href="#aud-i-martillo"/></svg>`.
- JS (ES modules, no dependencies): `brand/bindrune/bindrune.js`, `brand/components/badge.js`, `brand/motion/bonk.js`. In Node/API: `import { bindrune } from '@audithor/brand/bindrune'` (or a relative path).
- **Tailwind** (optional): `presets: [require('./brand/tokens/tailwind.preset.cjs')]` → `bg-aud-bg text-aud-text bg-aud-accent text-aud-verified font-display font-mono shadow-aud-2`. Still import `tokens.css`: semantic colors are `var(--aud-*)`.
- Tokens in JS (React Native, emails, certificate PDF): read `brand/tokens/tokens.json`.

## 2. Key tokens

| Role | Variable | Dark | Light |
|---|---|---|---|
| Background | `--aud-bg` | #1C2023 granite | #F4EFE4 parchment |
| Surface | `--aud-surface-1/2/3` | #22272B / #262B2F / #2E3439 | #FBF8F1 / #FFF / #ECE5D6 |
| Text | `--aud-text` / `-2` / `-muted` | #E4ECEE / #B3BDC1 / #8E999F | #1C2023 / #3A4247 / #525B60 |
| Accent (CTA) | `--aud-accent` + `--aud-on-accent` | #D0743C + #1C2023 | #A4501F + #FBF8F1 |
| Accent text | `--aud-accent-text` | #E08A55 | #94471B |
| Verdict (text) | `--aud-verified/partial/suspect` | #88B484 / #D9A441 / #E3806F | #3F6B3C / #7A5610 / #9C352B |
| Verdict (fill) | `--aud-verified-base` … | #6E9E6A / #D9A441 / #B5453A | same |
| Focus / link | `--aud-focus`, `--aud-link` | #7CC6DE | #2A6C83 |

All text/background pairs pass **WCAG AA** (see `brand/tokens/contrast.json`; the build fails if any drops below 4.5:1, or 3:1 for non-text elements). Rule: the base verdict tones (#6E9E6A, #D9A441, #B5453A) are for **fills and graphics**. For text use the semantic variables.

Typography: `--aud-font-display` **Cinzel** (headlines, verdicts, CTAs, runic name; never paragraphs) · `--aud-font-text` **Inter** (everything else) · `--aud-font-mono` **JetBrains Mono** (hashes, 0.0.x IDs, timestamps, topics, amounts).

## 3. Components (`.aud-*` classes)

| I need… | Use | Notes |
|---|---|---|
| "Audit" CTA | `button.aud-btn.aud-btn--primary` | States: `:hover`, `:active`, `:focus-visible`, `disabled`, `aria-busy="true"` + `span.aud-btn__spinner`. Secondary: `.aud-btn`; tertiary: `.aud-btn--ghost`; sizes `--sm/--lg/--icon`. |
| Paste an account | `.aud-field` › `.aud-input-wrap` › `input.aud-input` | `inputmode="decimal"`, `aria-describedby` → hint + error; error with `aria-invalid="true"` and `.aud-error` (uses `hidden`). Validate with `isValidHederaId()` / `normalizeHederaId()` from `bindrune.js`. |
| Result | `article.aud-verdict[data-verdict=verified|partial|suspect]` | Title = official PRD text; `.aud-verdict__scene` = Engraved/Crack/Bonk. |
| Certificate | `article.aud-stone[data-verdict]` | Bindrune, ENS name, `.aud-split` (third parties vs linked, with `role="img"` + `aria-label`), `dl.aud-stone__facts` with HashScan links, hash with `.aud-copy`. |
| Evidence | `.aud-table-wrap[tabindex=0][role=region]` › `table.aud-table` | `tr[data-flag=circular|linked]`; `.tx` and `.num` columns in mono; class chips. |
| Labels | `.aud-chip--verified|partial|suspect|copper|info` (+`--dot`) | Never color alone: always text. |
| Notices | `.aud-toasts` › `.aud-toast--success|warning|error` | `role="status"`; errors `role="alert"`. |
| Empty / 404 | `.aud-empty`, `.aud-404` | Bonk voice allowed. |
| Loading | `.aud-ravens[role=status]` | "Huginn and Muninn are reading the history…" |
| README/ENS badge | `verdictBadge({verdict, pct, name})`, `mcpBadge()` from `badge.js` | Return an SVG string; examples in `components/badges/`. |
| Agent avatar | `bindrune('0.0.12345', {size, theme:'dark'|'light'|'mono', caption})` | Deterministic. `bindruneDataUri()` for `<img>` / ENS avatar. |
| Verdict animation | `mountVerdictScene(el, v)` + `playVerdict(el, v, {sound})` from `bonk.js` | ~1 s; with `prefers-reduced-motion` shows the final state. Sound **only** with user opt-in. |

Copyable reference markup: `brand/components/components.html` (or the fragment `brand/book/fragments/components-demo.html`).

HashScan URLs: `https://hashscan.io/{testnet|mainnet}/account/0.0.x`, `/transaction/{consensusTimestamp}`, `/topic/0.0.x`.

## 4. Voice

| Voice | Where | Rules |
|---|---|---|
| **Skald** (formal) | Reports, certificate stone, docs, API/MCP, money-related errors (x402), emails | Never jokes. Facts, figures, time window and a link to the evidence. Active voice, short sentences. |
| **Bonk** (wink) | Microcopy, empty states, 404, loaders, social, verdict animation | One line. Mythology + dry humor. Celebrates the method, never laughs at anyone. |

Official verdict text = PRD: **Verified / Partial / Suspicious**. Engraved / Crack / Bonk are scene names (subtitle, animation, social). Paste-ready catalog: [`COPY.md`](COPY.md).

## 5. Hammer ethics (mandatory)
1. The bonk is a **visual ceremony over evidence**, never mockery or accusation. We describe flows ("circular flow", "linked income"), not intentions.
2. "Scammer", "fraud", "scam", "cheater" are banned in UI, certificates and social.
3. Real third-party accounts in marketing, social, public rankings or demos: **opt-in only** from the owner. In demos use your own or testnet accounts.
4. Without linked evidence (HashScan + HCS) neither the Bonk scene nor the Suspicious badge is shown.
5. Sound is off by default; never autoplay.
6. Only general Norse mythology and legal symbolism. No Marvel IP (their Thor, their hammer, their logo or typography).

## 6. Rune and symbol checklist (before every PR with assets)
- [ ] Only allowed runes: ᚠ Fehu (income), ᚦ Thurisaz (verdict/Thor), ᚨ Ansuz (certificate), ᛞ Dagaz (verification), ᛁ Isa (flagged account). In the bindrune also ᚱ Raido, ᛚ Laguz, ᛇ Eihwaz.
- [ ] **Never**: Othala (U+16DF), Tiwaz (U+16CF), Valknut. **Avoid**: Sowilo (U+16CB/U+16CA), Algiz (U+16C9) and its inverse (U+16E6).
- [ ] Never two lightning bolts together or double zigzag bolts. A single, filled, asymmetric bolt.
- [ ] No swastikas, "black sun", circled Celtic crosses, SS-style skulls, fraktur/blackletter.
- [ ] No rune as meaningless decoration.
- [ ] `LC_ALL=C.UTF-8 grep -rnP '[\x{16DF}\x{16CF}\x{16CB}\x{16CA}\x{16C9}\x{16E6}]' src/ brand/ docs/` returns nothing.
- [ ] `npm --prefix brand test` is green (the bindrune never emits forbidden runes or mirror pairs like Tiwaz/Algiz).

## 7. Accessibility (minimums)
- Visible focus always (`:focus-visible` with the `--aud-focus` ring); touch targets ≥ 44 px.
- The verdict is never conveyed by color alone: text title + icon + chip.
- Animated scenes are `aria-hidden`; the verdict is announced with `role="status"` (done by `playVerdict`).
- `prefers-reduced-motion` respected in tokens, components and scenes.
- IDs and hashes in mono, with a "Copy" button and a `title` holding the full value.

## 8. Product screens (UX redesign, see `docs/UX-REVIEW.md`)
- **Language:** English by default, Spanish as an alternative (EN | ES switch). Strings live in `web/public/locales/{en,es}.json`; bilingual catalog in [`COPY.md`](COPY.md). Verdicts in English: **Verified / Partial / Suspicious**.
- **Functional titles first:** "Audit report", "Certificate", "Verify a certificate", "Hall of Stones" (+ "Public audited agents"), "Methodology". Thematic wording ("Trial of the Thing", "rune stone", Engraved/Crack/Bonk) goes as eyebrow or subtitle, never alone.
- **Answer first:** verdict + one sentence (≤ 15 words) + at most 4 figures. The rest goes in linkable views, drawers, modals and `<details>`.
- **Verdict color only with meaning:** the verdict, each flow's class (third party/linked/circular) and rule pass/fail. Chart fills with contrast ≥ 3:1 (circular uses `--aud-suspect`, "no history" uses `--aud-granite-400`).
- **Brand moments:** verdict scene (only on a fresh audit or with "Replay"), dashed animated return circuit on the graph ("the hammer always returns"), ravens on loading, cracked stone on 404. Everything else, sober.
- **Product components** (`web/public/css/product.css`, `web/src/components/`): header with mobile menu, route tabs, KPI, rule checklist, stacked bar, meter, gauge, table→cards, filter chips, drawer/modal over `<dialog>` (bottom sheet on mobile), sticky action bar, empty/error/skeleton states.
