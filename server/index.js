// Punto de entrada: carga config, crea servicios y arranca la API.
import { loadConfig } from './config.js';
import { createServices } from './services.js';
import { buildApp } from './app.js';

const cfg = loadConfig();
const svc = await createServices(cfg);
const app = await buildApp(svc);

app.log.info(
  {
    network: cfg.network,
    hcs: cfg.hedera.configured ? `configurado (tema ${svc.topicId() || 'se creará en la primera piedra'})` : 'pendiente de configurar (faltan HEDERA_OPERATOR_ID/KEY)',
    x402: cfg.x402.enabled ? `activo vía ${cfg.x402.facilitatorUrl}` : 'desactivado (X402_ENABLED=false)',
    ens: cfg.ens.enabled ? 'activo' : 'desactivado',
  },
  'Audithor listo',
);
await app.listen({ port: cfg.port, host: cfg.host });

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    await app.close();
    await svc.publisher.close();
    process.exit(0);
  });
}
