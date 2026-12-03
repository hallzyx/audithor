/* Lógica propia del brand book: tema, bindrune interactivo y escenas de dictamen. */
(function () {
  const B = window.AudBindrune;
  const K = window.AudBonk;
  const root = document.documentElement;

  // Tema
  const toggle = document.querySelector('[data-theme-toggle]');
  toggle.addEventListener('click', () => {
    const light = root.dataset.theme !== 'light';
    root.dataset.theme = light ? 'light' : 'dark';
    toggle.setAttribute('aria-pressed', String(light));
    document.querySelector('meta[name="theme-color"]').content = light ? '#F4EFE4' : '#1C2023';
    document.dispatchEvent(new CustomEvent('aud:themechange'));
  });

  // Bindrune interactivo
  const input = document.getElementById('br-input');
  const err = document.getElementById('br-err');
  const meta = document.getElementById('br-meta');
  const dl = document.getElementById('br-download');
  const out = { dark: document.getElementById('br-dark'), light: document.getElementById('br-light'), mono: document.getElementById('br-mono') };
  let lastUrl;
  function renderBR() {
    const v = input.value;
    const ok = B.isValidHederaId(v);
    input.setAttribute('aria-invalid', ok || !v ? 'false' : 'true');
    err.hidden = ok || !v;
    if (!ok) return;
    const id = B.normalizeHederaId(v);
    for (const theme of ['dark', 'light', 'mono']) {
      out[theme].innerHTML = B.bindrune(id, { size: 160, theme }) + `<figcaption>${theme === 'mono' ? 'mono' : theme === 'dark' ? 'granito' : 'pergamino'}</figcaption>`;
    }
    const spec = B.bindruneSpec(id);
    meta.innerHTML = spec.runes.map((r) => `<span class="aud-chip aud-chip--copper">${B.ALLOWED_RUNES[r].char} ${r[0].toUpperCase() + r.slice(1)} · ${r === 'isa' ? 'pentagrama base' : B.ALLOWED_RUNES[r].meaning.split(' (')[0]}</span>`).join('');
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(new Blob([B.bindrune(id, { size: 512 })], { type: 'image/svg+xml' }));
    dl.href = lastUrl;
    dl.download = `bindrune-${id}.svg`;
  }
  input.addEventListener('input', renderBR);
  document.getElementById('br-form').addEventListener('submit', (e) => e.preventDefault());
  document.getElementById('br-random').addEventListener('click', () => {
    input.value = `0.0.${Math.floor(Math.random() * 9000000) + 1000}`;
    renderBR();
  });
  renderBR();

  // Escenas
  const scenes = [...document.querySelectorAll('[data-scene]')].map((el) => K.mountVerdictScene(el, el.dataset.scene));
  const sound = document.getElementById('sound-toggle');
  // estado inicial: ya jugadas (muestran el estado final) sin anunciar
  scenes.forEach((el) => K.playVerdict(el, el.dataset.verdict, { announce: false }));
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-play]');
    if (b) {
      const el = scenes.find((s) => s.dataset.verdict === b.dataset.play);
      K.playVerdict(el, b.dataset.play, { sound: sound.checked });
    }
    if (e.target.closest('#play-all')) {
      for (const el of scenes) await K.playVerdict(el, el.dataset.verdict, { sound: sound.checked });
    }
  });
})();
