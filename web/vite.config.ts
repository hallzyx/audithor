import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API = 'http://localhost:3000';
// En desarrollo, Vite sirve la SPA y reenvía a Fastify solo la API, la marca, las insignias y MCP.
const proxied = ['/api', '/brand', '/badge', '/mcp'];

export default defineConfig({
  root: 'web',
  publicDir: 'public',
  plugins: [react()],
  // The wallet libs expect Node's Buffer and `global` in the browser.
  define: { global: 'globalThis' },
  resolve: { alias: { buffer: 'buffer/' } },
  build: { outDir: '../dist/web', emptyOutDir: true },
  server: {
    port: 5173,
    fs: { allow: ['..'] },
    proxy: Object.fromEntries(proxied.map((p) => [p, API])),
  },
});
