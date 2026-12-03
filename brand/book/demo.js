/* Interacciones de demostración compartidas por index.html y components.html.
 * Usa los globales inyectados por el build: window.AudBindrune y window.AudBonk. */
(function () {
  const B = window.AudBindrune;

  // Bindrunes declarativos: <div data-bindrune="0.0.x" data-theme="light">
  function renderBindrunes(root) {
    root.querySelectorAll('[data-bindrune]').forEach((el) => {
      const theme = el.dataset.theme || (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
      el.innerHTML = B.bindrune(el.dataset.bindrune, { size: Number(el.dataset.size) || 88, theme, caption: el.dataset.caption === 'true' });
    });
  }
  renderBindrunes(document);
  document.addEventListener('aud:themechange', () => renderBindrunes(document));

  // Formulario de cuenta: validación en vivo
  document.querySelectorAll('[data-demo="audit-form"]').forEach((form) => {
    const input = form.querySelector('input');
    const err = form.querySelector('.aud-error');
    const btn = form.querySelector('button[type="submit"]');
    const validate = (strict) => {
      const v = input.value.trim();
      const ok = B.isValidHederaId(v);
      const show = strict ? !ok : v.length > 0 && !ok && /[^\d.]|\.\.|^\.|(\d+\.){3}/.test(v);
      input.setAttribute('aria-invalid', show ? 'true' : 'false');
      input.dataset.valid = ok ? 'true' : 'false';
      err.hidden = !show;
      return ok;
    };
    input.addEventListener('input', () => validate(false));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validate(true)) { input.focus(); return; }
      btn.setAttribute('aria-busy', 'true');
      btn.querySelector('span:last-child').textContent = 'Juzgando…';
      setTimeout(() => {
        btn.removeAttribute('aria-busy');
        btn.querySelector('span:last-child').textContent = 'Auditar';
        toast('success', 'Juicio del Thing iniciado', `Huginn y Muninn leen ${B.normalizeHederaId(input.value)}.`);
      }, 1200);
    });
  });

  // Copiar
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copiado'; }
    catch { b.textContent = 'Selecciona y copia'; }
    setTimeout(() => (b.textContent = 'Copiar'), 1600);
  });

  // Toasts
  let region = document.querySelector('.aud-toasts:not(.aud-toasts--inline)');
  function toast(kind, title, msg) {
    if (!region) { region = document.createElement('div'); region.className = 'aud-toasts'; document.body.appendChild(region); }
    const t = document.createElement('div');
    t.className = `aud-toast aud-toast--${kind}`;
    t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    const icon = { success: 'sello', warning: 'grieta', error: 'runa-isa', info: 'cuervo' }[kind];
    t.innerHTML = `<svg class="aud-icon" aria-hidden="true"><use href="#aud-i-${icon}"/></svg><div><p class="aud-toast__title"></p><p class="aud-toast__msg"></p></div><button class="aud-toast__close" type="button" aria-label="Cerrar">✕</button>`;
    t.querySelector('.aud-toast__title').textContent = title;
    t.querySelector('.aud-toast__msg').textContent = msg;
    region.appendChild(t);
    setTimeout(() => t.remove(), 5000);
  }
  window.audToast = toast;
  document.addEventListener('click', (e) => {
    if (e.target.closest('.aud-toast__close')) e.target.closest('.aud-toast').remove();
    if (e.target.closest('[data-demo="toast"]')) toast('info', '¿Wash trading? Bonk.', 'El martillo siempre vuelve. Tu dinero también.');
  });
})();
