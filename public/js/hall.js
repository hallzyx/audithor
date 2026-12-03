import { $, el, api, boot } from './common.js';
import { hallCard, emptyHall } from './hall-card.js';

(async () => {
  await boot();
  const box = $('#hall');
  const { ok, data } = await api('/api/hall');
  if (!ok || !data.stones.length) return box.append(emptyHall());
  box.append(el('ol', { class: 'hall' }, data.stones.map((s, i) => hallCard(s, i + 1))));
})();
