#!/usr/bin/env node
// MCP over stdio for local agents (Claude Desktop, etc.).
// With AUDITHOR_API=https://your-deployment it queries the remote API; otherwise it audits locally against Mirror Node.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMcpServer } from './tools.js';

let fn;
if (process.env.AUDITHOR_API) {
  const base = process.env.AUDITHOR_API.replace(/\/+$/, '');
  fn = async (account) => {
    const r = await fetch(`${base}/api/should-pay?account=${account}`, { signal: AbortSignal.timeout(60000) });
    const j: any = await r.json();
    if (!r.ok) throw new Error(j?.error?.message || `HTTP ${r.status}`);
    return j;
  };
} else {
  const { loadConfig } = await import('../config.js');
  const { createServices } = await import('../services.js');
  const { shouldPay } = await import('../should-pay.js');
  const svc = await createServices(loadConfig());
  fn = (account) => shouldPay(svc, account);
}
await createMcpServer(fn).connect(new StdioServerTransport());
