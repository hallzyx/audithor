// Entry point: loads config, creates services and starts the API.
import { loadConfig } from './config.js';
import { createServices } from './services.js';
import { buildApp } from './app.js';

const cfg = loadConfig();
const svc = await createServices(cfg);
const app = await buildApp(svc);

app.log.info(
  {
    network: cfg.network,
    hcs: cfg.hedera.configured ? `configured (topic ${svc.topicId() || 'will be created on the first stone'})` : 'pending configuration (HEDERA_OPERATOR_ID/KEY missing)',
    x402: cfg.x402.enabled ? `active via ${cfg.x402.facilitatorUrl}` : 'disabled (X402_ENABLED=false)',
    ens: cfg.ens.enabled ? 'enabled' : 'disabled',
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
