/**
 * Audithor · Escenas de dictamen (Grabado · Grieta · Bonk) + sonido sintético opcional.
 * ES module sin dependencias. Requiere bonk.css y tokens.css.
 *
 *   import { mountVerdictScene, playVerdict } from './bonk.js';
 *   const el = mountVerdictScene(document.querySelector('#scene'), 'suspect');
 *   button.onclick = () => playVerdict(el, 'suspect', { sound: true }); // sonido solo con opt-in
 *
 * Accesibilidad: la escena es decorativa (aria-hidden); el dictamen se anuncia en una
 * región aria-live con texto Skald. Con prefers-reduced-motion se muestra el estado final.
 */

export const VERDICTS = Object.freeze({
  verified: { scene: 'grabado', official: 'Verificado', label: 'Grabado', announce: 'Dictamen: Verificado. La runa queda grabada.' },
  partial:  { scene: 'grieta',  official: 'Parcial',    label: 'Grieta',  announce: 'Dictamen: Parcial. La piedra muestra una grieta.' },
  suspect:  { scene: 'bonk',    official: 'Sospechoso', label: 'Bonk',    announce: 'Dictamen: Sospechoso. Cae el martillo.' },
});
const ALIAS = { grabado: 'verified', grieta: 'partial', bonk: 'suspect' };
export function normalizeVerdict(v) {
  const k = ALIAS[v] || v;
  if (!VERDICTS[k]) throw new TypeError(`Dictamen desconocido: ${v}`);
  return k;
}

let uid = 0;
/** Devuelve el SVG de la escena (string). Cada llamada usa IDs únicos. */
export function verdictSceneSVG() {
  const n = ++uid;
  const stone = 'M58 200L50 88Q120 -2 190 88L182 200Z';
  const split = '120,43 113,80 127,112 115,145 125,175 118,200 118,215';
  const rune = 'M106 170V90V105L140 130L106 155';
  const half = (side) =>
    `<g class="sc-half sc-half--${side}" clip-path="url(#sc-clip-${side}-${n})">` +
    `<path class="sc-stone-shape" d="${stone}"/><path class="sc-rune" d="${rune}"/></g>`;
  return (
    `<svg viewBox="0 -30 240 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">` +
    `<defs>` +
    `<clipPath id="sc-clip-l-${n}"><polygon points="-20,-40 120,-40 ${split} -20,215"/></clipPath>` +
    `<clipPath id="sc-clip-r-${n}"><polygon points="260,-40 120,-40 ${split} 260,215"/></clipPath>` +
    `<clipPath id="sc-clip-s-${n}"><path d="${stone}"/></clipPath>` +
    `<linearGradient id="sc-glint-grad" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#E4ECEE" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `</defs>` +
    `<g class="sc-world">` +
    `<ellipse class="sc-shadow" cx="120" cy="204" rx="78" ry="7"/>` +
    half('l') + half('r') +
    `<path class="sc-crack" d="M${split.split(' ').slice(0, 6).join(' L')}"/>` +
    `<g clip-path="url(#sc-clip-s-${n})"><rect class="sc-glint" x="40" y="-10" width="70" height="230" transform="skewX(-18)"/></g>` +
    `<g transform="translate(160 100)"><path class="sc-spark" d="M0 -9L2 -2L9 0L2 2L0 9L-2 2L-9 0L-2 -2Z"/></g>` +
    `<g transform="translate(78 132)"><path class="sc-spark sc-spark--2" d="M0 -7L1.6 -1.6L7 0L1.6 1.6L0 7L-1.6 1.6L-7 0L-1.6 -1.6Z"/></g>` +
    `<g transform="translate(166 165)"><path class="sc-spark sc-spark--3" d="M0 -6L1.4 -1.4L6 0L1.4 1.4L0 6L-1.4 1.4L-6 0L-1.4 -1.4Z"/></g>` +
    `<rect class="sc-chip" x="114" y="52" width="7" height="5" style="--cx:-34px;--cy:-26px"/>` +
    `<rect class="sc-chip" x="124" y="70" width="6" height="6" style="--cx:38px;--cy:-30px"/>` +
    `<rect class="sc-chip" x="110" y="96" width="5" height="4" style="--cx:-42px;--cy:-6px"/>` +
    `<rect class="sc-chip" x="128" y="118" width="6" height="4" style="--cx:40px;--cy:-4px"/>` +
    `<path class="sc-bolt" d="M170 -30L140 8L154 8L124 46L176 -4L159 -4L184 -30Z"/>` +
    `<g class="sc-hammer">` +
    `<rect class="sc-hammer-handle" x="113" y="-150" width="14" height="162"/>` +
    `<path class="sc-hammer-head" d="M93 11H147L154 18V36L147 43H93L86 36V18Z"/>` +
    `<path d="M114 17V37M114 20L126 27L114 34" fill="none" stroke="var(--aud-surface-3)" stroke-width="3" stroke-linecap="square"/>` +
    `</g>` +
    `</g>` +
    `<rect class="sc-flash" x="-10" y="-40" width="260" height="260"/>` +
    `</svg>`
  );
}

/** Monta la escena dentro de `host` (lo convierte en .aud-scene). Devuelve el host. */
export function mountVerdictScene(host, verdict = 'verified') {
  const v = normalizeVerdict(verdict);
  host.classList.add('aud-scene');
  host.dataset.verdict = v;
  host.innerHTML = verdictSceneSVG() + `<p class="aud-visually-hidden" role="status" aria-live="polite"></p>`;
  return host;
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Reproduce el dictamen. Resuelve cuando termina (~1 s; inmediato con movimiento reducido).
 * @param {HTMLElement} host  elemento .aud-scene (de mountVerdictScene)
 * @param {'verified'|'partial'|'suspect'|'grabado'|'grieta'|'bonk'} verdict
 * @param {{sound?: boolean, announce?: boolean}} [opts] sound=false por defecto (opt-in explícito)
 */
export function playVerdict(host, verdict, opts = {}) {
  const v = normalizeVerdict(verdict);
  host.dataset.verdict = v;
  host.classList.remove('is-played');
  void host.offsetWidth; // reinicia las animaciones CSS
  host.classList.add('is-played');
  if (opts.announce !== false) {
    const live = host.querySelector('[role="status"]');
    if (live) live.textContent = VERDICTS[v].announce;
  }
  if (opts.sound) playVerdictSound(v);
  const ms = prefersReducedMotion() ? 0 : 1000;
  return new Promise((r) => setTimeout(r, ms));
}

/* ------------------------------------------------------------------ audio
 * Sonido 100 % sintético (WebAudio): sin muestras ni copyright.
 *  Grabado: golpe suave de cincel + campanilla de escarcha.
 *  Grieta:  golpe seco corto + crujido filtrado.
 *  Bonk:    thud grave (60→35 Hz) + trueno (ruido marrón con filtro que se cierra, ~1.6 s).
 * Llamar solo tras un gesto del usuario y con su opt-in (p. ej. toggle "Sonido de dictamen").
 */
let ctx;
function audio() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  ctx = ctx || new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function noiseBuffer(ac, seconds, brown = false) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}
function thud(ac, t, { from = 70, to = 38, dur = 0.35, gain = 0.5 } = {}) {
  const o = ac.createOscillator(); const g = ac.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + dur + 0.05);
  // ataque: clic de impacto
  const n = ac.createBufferSource(); n.buffer = noiseBuffer(ac, 0.06);
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
  const ng = ac.createGain(); ng.gain.setValueAtTime(gain * 0.5, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  n.connect(f).connect(ng).connect(ac.destination); n.start(t);
}
function thunder(ac, t, dur = 1.6) {
  const n = ac.createBufferSource(); n.buffer = noiseBuffer(ac, dur, true);
  const f = ac.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(120, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
  g.gain.setValueAtTime(0.5, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(ac.destination); n.start(t);
}
function chime(ac, t) {
  [1568, 2349].forEach((hz, i) => {
    const o = ac.createOscillator(); const g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t + i * 0.06);
    g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.06 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 0.7);
    o.connect(g).connect(ac.destination); o.start(t + i * 0.06); o.stop(t + 0.9);
  });
}
export function playVerdictSound(verdict) {
  const v = normalizeVerdict(verdict);
  const ac = audio();
  if (!ac) return false;
  const t = ac.currentTime + 0.02;
  if (v === 'verified') { thud(ac, t + 0.42, { from: 180, to: 90, dur: 0.18, gain: 0.35 }); chime(ac, t + 0.6); }
  if (v === 'partial') {
    thud(ac, t + 0.45, { from: 140, to: 80, dur: 0.12, gain: 0.3 });
    const n = ac.createBufferSource(); n.buffer = noiseBuffer(ac, 0.3);
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 4;
    const g = ac.createGain(); g.gain.setValueAtTime(0.25, t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    n.connect(f).connect(g).connect(ac.destination); n.start(t + 0.55);
  }
  if (v === 'suspect') { thud(ac, t + 0.3); thunder(ac, t + 0.34); }
  return true;
}
