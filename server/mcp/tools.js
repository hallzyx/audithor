// Herramientas MCP de Audithor (Heimdall mira antes de abrir el puente). Voz Skald.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { normalizeAccountId } from '../lib/ids.js';
import { ENGINE_VERSION } from '../config.js';

/**
 * @param {(account: string) => Promise<object>} shouldPayFn  implementación (local o vía HTTP)
 */
export function createMcpServer(shouldPayFn) {
  const server = new McpServer({ name: 'audithor', version: ENGINE_VERSION });
  server.registerTool(
    'should_pay',
    {
      title: 'Audithor · ¿conviene pagarle a esta cuenta?',
      description:
        'Devuelve el dictamen de Audithor para una cuenta Hedera antes de pagarle: recommend (bool), score (0-100), verdict (verified/partial/suspect/none), third_party_pct, window_days, evidence_url, hcs_topic, hcs_sequence, hashscan_url. Reglas abiertas; puede producir falsos positivos.',
      inputSchema: { account: z.string().max(40).describe('ID de cuenta Hedera, formato 0.0.12345') },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ account }) => {
      const id = normalizeAccountId(account);
      if (!id) return { isError: true, content: [{ type: 'text', text: 'Eso no es una cuenta Hedera. Usa el formato 0.0.12345.' }] };
      try {
        const r = await shouldPayFn(id);
        const line = `${r.recommend ? 'Recomendado pagar' : 'No recomendado'} · ${r.verdict_label || r.verdict} · puntaje ${r.score ?? '—'} · terceros ${r.third_party_pct ?? '—'} % · evidencia: ${r.evidence_url || '—'}`;
        return { content: [{ type: 'text', text: line }, { type: 'text', text: JSON.stringify(r) }], structuredContent: r };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: `No se pudo obtener el dictamen: ${String(e.message || e).slice(0, 200)}` }] };
      }
    },
  );
  return server;
}
