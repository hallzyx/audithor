// Audithor MCP tools (Heimdall looks before the bridge opens). Skald voice.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { normalizeAccountId } from '../lib/ids.js';
import { ENGINE_VERSION } from '../config.js';

/**
 * @param {(account: string) => Promise<object>} shouldPayFn  implementation (local or over HTTP)
 */
export function createMcpServer(shouldPayFn) {
  const server = new McpServer({ name: 'audithor', version: ENGINE_VERSION });
  server.registerTool(
    'should_pay',
    {
      title: 'Audithor · is it safe to pay this account?',
      description:
        'Returns the Audithor verdict for a Hedera account before paying it: recommend (bool), score (0-100), verdict (verified/partial/suspect/none), third_party_pct, window_days, evidence_url, hcs_topic, hcs_sequence, hashscan_url. Open rules; may produce false positives.',
      inputSchema: { account: z.string().max(40).describe('Hedera account ID, format 0.0.12345') },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ account }) => {
      const id = normalizeAccountId(account);
      if (!id) return { isError: true, content: [{ type: 'text', text: 'That is not a Hedera account. Use the format 0.0.12345.' }] };
      try {
        const r = await shouldPayFn(id);
        const line = `${r.recommend ? 'Recommended to pay' : 'Not recommended'} · ${r.verdict_label || r.verdict} · score ${r.score ?? '—'} · third parties ${r.third_party_pct ?? '—'} % · evidence: ${r.evidence_url || '—'}`;
        return { content: [{ type: 'text', text: line }, { type: 'text', text: JSON.stringify(r) }], structuredContent: r };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: `Could not get the verdict: ${String((e as Error).message || e).slice(0, 200)}` }] };
      }
    },
  );
  return server;
}
