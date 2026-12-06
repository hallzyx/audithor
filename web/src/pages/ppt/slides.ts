/**
 * Pitch deck copy (route `/ppt`). Everything the slides and the speaker notes say lives here,
 * in English, so it can be edited without touching the components. Not part of the i18n files.
 *
 * Brand rules (docs/BRAND.md): describe flows, never intentions; no accusation words;
 * only the allowed runes (Fehu, Thurisaz, Ansuz, Dagaz, Isa) through the brand sprite.
 */

export type Visual = 'hook' | 'flows' | 'pipeline' | 'results' | 'stack' | 'close';

export interface SpeakerNotes {
  /** Approximate speaking time for this slide, in seconds. */
  seconds: number;
  /** Exact words to say, first person, natural spoken English. */
  script: string;
}

export interface Slide {
  id: string;
  eyebrow: string;
  title: string;
  lead?: string;
  visual: Visual;
  notes: SpeakerNotes;
}

export const DECK_TITLE = 'Audithor · Pitch';

export const SLIDES: Slide[] = [
  {
    id: 'question',
    eyebrow: 'Agents pay agents',
    title: 'Should I pay this agent?',
    lead: 'Audithor · Trial of the Thing for AI agents on Hedera',
    visual: 'hook',
    notes: {
      seconds: 8,
      script: 'AI agents are starting to pay other agents. So every agent faces one question: should I pay this one?',
    },
  },
  {
    id: 'problem',
    eyebrow: 'The problem',
    title: 'Income can be faked.',
    lead: 'Money that returns home looks like business.',
    visual: 'flows',
    notes: {
      seconds: 10,
      script: "Today there is no trustworthy answer. Income is easy to fake. An agent's owner can pay it in a loop, and it looks busy and popular.",
    },
  },
  {
    id: 'solution',
    eyebrow: 'The solution',
    title: 'Audithor audits the income.',
    lead: 'Public evidence in. Verdict out.',
    visual: 'pipeline',
    notes: {
      seconds: 11,
      script: "Audithor reads the agent's public history on Hedera. It measures one thing: how much income comes from clients independent of the owner. Then it gives a verdict.",
    },
  },
  {
    id: 'results',
    eyebrow: 'Real testnet results',
    title: 'Two agents. Two verdicts.',
    visual: 'results',
    notes: {
      seconds: 11,
      script: 'In our tests, an agent paid through circular flows scored Suspicious, twenty-seven out of a hundred. An agent paid by five independent clients scored Verified, one hundred.',
    },
  },
  {
    id: 'stack',
    eyebrow: 'Carved in stone',
    title: 'Verifiable. Payable. Callable.',
    visual: 'stack',
    notes: {
      seconds: 15,
      script: 'Every verdict is carved on Hedera Consensus Service and mirrored to an ENS name. Anyone can verify it without trusting us. Audits are paid with x402 in HBAR. And any agent can call should_pay over MCP before it pays.',
    },
  },
  {
    id: 'close',
    eyebrow: 'Facts are carved in stone',
    title: 'Check before you pay.',
    lead: 'Live on Hedera testnet',
    visual: 'close',
    notes: {
      seconds: 5,
      script: "That's Audithor. Check before you pay. Let me show you.",
    },
  },
];

/** Slide 2: circular flow vs third-party income. */
export const FLOWS = {
  circular: { label: 'Circular flow', caption: 'The money returns to its owner', owner: 'Owner', agent: 'Agent', wallet: 'Owner-funded wallet' },
  third: { label: 'Third-party income', caption: 'Independent clients pay the agent', agent: 'Agent', clients: ['Client A', 'Client B', 'Client C'] },
};

/** Slide 3: the audit pipeline. `icon` is a brand sprite id (`#aud-i-<icon>`). */
export const PIPELINE: Array<{ icon: string; title: string; detail: string }> = [
  { icon: 'runa-fehu', title: 'Read', detail: 'Public Mirror Node history' },
  { icon: 'balanza', title: 'Measure', detail: 'Share of independent income' },
  { icon: 'runa-thurisaz', title: 'Judge', detail: 'Rule-based verdict' },
];
export const VERDICTS: Array<{ tone: 'verified' | 'partial' | 'suspect' | 'none'; label: string }> = [
  { tone: 'verified', label: 'Verified' },
  { tone: 'partial', label: 'Partial' },
  { tone: 'suspect', label: 'Suspicious' },
  { tone: 'none', label: 'No verdict' },
];

/** Slide 4: real demo results (Hedera testnet, control accounts). */
export const RESULTS: Array<{ verdict: 'verified' | 'suspect'; label: string; score: number; fact: string; who: string; thirdPct?: number; circularPct?: number }> = [
  { verdict: 'suspect', label: 'Suspicious', score: 27, fact: '32.4 % circular flow', who: 'Agent paid in a loop', circularPct: 32.4 },
  { verdict: 'verified', label: 'Verified', score: 100, fact: '5 third-party clients', who: 'Agent paid by independent clients', thirdPct: 100 },
];

/** Slide 5: why Hedera, ENS, x402 and MCP. */
export const STACK: Array<{ icon: string; name: string; what: string; mono: string }> = [
  { icon: 'runa-ansuz', name: 'Hedera HCS', what: 'Rune stone certificate. Anyone recomputes the SHA-256.', mono: 'audithor.cert/v1' },
  { icon: 'runa-dagaz', name: 'ENS', what: 'Verdict mirrored as text records.', mono: '0-0-<account>.customer.eth' },
  { icon: 'runa-fehu', name: 'x402', what: 'Pay per audit in HBAR. First audit free.', mono: '402 → pay → report' },
  { icon: 'sello', name: 'MCP', what: 'Agents ask before they pay.', mono: 'should_pay({ account })' },
];

/** Caption under the sample bindrune (deterministic avatar used for the ENS name). */
export const STACK_RUNE_CAPTION = 'Bindrune avatar';

export const CLOSE ={ cta: 'Demo', motto: 'Facts are carved in stone.' };
