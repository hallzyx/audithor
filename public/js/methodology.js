import { boot } from './common.js';
(async () => {
  await boot();
  try {
    const { thresholds } = await (await fetch('/api/methodology')).json();
    for (const n of document.querySelectorAll('[data-t]')) {
      const v = n.dataset.t.split('.').reduce((o, k) => (o == null ? o : o[k]), thresholds);
      if (v !== undefined) n.textContent = String(v);
    }
  } catch {
    /* sin umbrales en vivo */
  }
})();
