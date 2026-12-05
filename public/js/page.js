// Página 404 (y páginas estáticas sencillas): shell + piedra agrietada como momento de marca.
import { initShell } from './ui.js';
import { mountVerdictScene } from '/brand/motion/bonk.js';

(async () => {
  await initShell();
  const host = document.getElementById('nf-scene');
  if (host) mountVerdictScene(host, 'partial').classList.add('is-static', 'is-played');
})();
