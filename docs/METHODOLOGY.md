# Audithor methodology

Central question: **what percentage of an agent's income comes from counterparties independent of its owner?** Only public Hedera data (Mirror Node). Scoring is **rule-based** (no machine learning); it can produce false positives and false negatives. Every report declares the thresholds used (`thresholds`) and its limits (`limits.notes`).

## Definitions

- **Income**: net credit to the audited account in a successful transaction, net of network fees and excluding system accounts (≤ 0.0.1000) and staking rewards. It is split pro rata among the accounts that sent value. An x402 payment (tx paid by the facilitator) is attributed to the client that transferred, not to the facilitator.
- **Cost**: net debit toward **unlinked** accounts, plus the network fees the account pays. Transfers to linked or circular accounts are reported as internal movements.
- **Owner contributions**: direct transfers from the creator or from declared owner accounts. They do not count as income.
- **Primary asset**: the asset (HBAR or HTS token) with the most income transactions. Percentages are computed over it.
- **Hub account**: funds ≥ `signals.hubMinDistinctRecipients` distinct accounts in its last 100 transactions, or is in `knownHubs` (testnet x402 facilitators). It creates no links (otherwise every user of a faucet would look like the same owner).

## Owner

1. The account that created/funded the agent (first credit), if it is not a hub.
2. Accounts with the same public key as the agent (`/accounts?account.publickey=`).
3. Accounts declared by the requester.

## Classification of each counterparty (in this order)

| Class | Rule | Evidence |
|---|---|---|
| Linked | It is an owner account, or shares a key with the agent/owner | Creation tx, account |
| Circular | The agent paid it before it paid the agent (2 hops), or the agent appears in its funding chain (up to `maxHops` levels; e.g. agent → M → client → agent = 3 hops) | Cycle tx |
| Linked | An owner account appears in its funding chain (up to `maxHops`) | Funding tx |
| No history (insufficient evidence) | Created ≤ `noHistoryMaxAgeDaysBeforeFirstPayment` days before its first payment and with ≤ `noHistoryMaxCounterparties` counterparties of its own | Payments |
| Not analyzed | Tracing limit reached (`maxClientsTraced` or budget) | — |
| Third party | None of the above | Signals: "No common funding", "Counterparty with its own history" |

## Verdict (defaults from `config/methodology.json`)

| Verdict | Rule |
|---|---|
| No verdict | 0 income in the window (90 days) |
| Suspect | linked + circular ≥ 50 %, or circular ≥ 30 % |
| Verified | third parties ≥ 80 %, ≥ 3 third-party clients, largest client ≤ 60 %, ≥ 3 income transactions |
| Partial | everything else |

**Score** (0-100): third-party % − up to 20 points if the largest client exceeds 50 % (linear up to 100 %). Suspect ≤ 30.

**MCP recommendation** (`should_pay`): Verified, or Partial with score ≥ 60 and linked < 20 %.

## Operational limits

- ≤ 20 pages of 100 agent transactions (if there are more, the effective window is shortened and declared).
- ≤ 40 traced clients (by income), ≤ 450 Mirror Node requests, ≤ 45 s per audit.
- Funding origin: first 25 credits of each account, up to 4 funders per level and 6 nodes per level.

## Method limits

- An owner who uses accounts with no visible on-chain relationship (another key, an exchange, another faucet) is not detected.
- Links deeper than `maxHops`, or after the first credits, are not detected.
- A real client that creates an account just to pay shows up as "no history" (insufficient evidence), not as linked.
- Hub accounts are excluded from the graph; an owner who runs their own busy faucet would slip through.

## Calibration

Thresholds are initial. Testnet observation (2026-12-03): most accounts receiving x402 payments via Blocky402 are development tests where the agent itself funds the buyer (2-hop circular flow), which the method flags as Suspect with linked evidence. Tune `config/methodology.json` with real and control accounts; each report records the values used.
