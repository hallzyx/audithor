/**
 * Audithor · preset de Tailwind (v3 y v4 con @config). Consume tokens.json.
 * Los colores semánticos apuntan a variables CSS → importa también tokens.css
 * para que el tema claro ([data-theme="light"]) funcione sin recompilar.
 *
 *   // tailwind.config.cjs
 *   module.exports = { presets: [require('./brand/tokens/tailwind.preset.cjs')], content: ['./src/**\/*.{html,js,ts,tsx}'] };
 *   // clases: bg-aud-bg text-aud-text bg-aud-accent text-aud-verified font-display font-mono rounded-chamfer shadow-aud-2 ...
 */
const t = require('./tokens.json');

const semantic = Object.fromEntries(Object.keys(t.theme.dark).map((k) => [k, `var(--aud-${k})`]));
const scale = (obj) => Object.fromEntries(Object.entries(obj));
const prefixed = (obj, p) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [`${p}${k}`, v]));
const verdicts = Object.fromEntries(
  Object.entries(t.color.verdict).map(([k, v]) => [k, { DEFAULT: v.base, 'on-dark': v.onDark, 'on-light': v.onLight, ink: v.ink }])
);

module.exports = {
  theme: {
    extend: {
      colors: {
        aud: semantic,
        granite: scale(t.color.granite),
        frost: scale(t.color.frost),
        copper: scale(t.color.copper),
        parchment: scale(t.color.parchment),
        ice: scale(t.color.ice),
        verdict: verdicts,
      },
      fontFamily: {
        display: t.font.family.display.split(',').map((s) => s.trim().replace(/'/g, '')),
        text: t.font.family.text.split(',').map((s) => s.trim().replace(/'/g, '')),
        sans: t.font.family.text.split(',').map((s) => s.trim().replace(/'/g, '')),
        mono: t.font.family.mono.split(',').map((s) => s.trim().replace(/'/g, '')),
      },
      fontSize: t.font.size,
      lineHeight: t.font.lineHeight,
      letterSpacing: t.font.letterSpacing,
      spacing: prefixed(t.space, 'aud-'),
      borderRadius: { ...t.radius, chamfer: t.radius.chamfer },
      boxShadow: prefixed(t.shadow, 'aud-'),
      transitionDuration: t.motion.duration,
      transitionTimingFunction: t.motion.easing,
      zIndex: Object.fromEntries(Object.entries(t.z).map(([k, v]) => [k, String(v)])),
      maxWidth: { aud: t.layout.maxWidth, prose: t.layout.maxWidthProse },
    },
  },
};
