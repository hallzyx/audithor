#!/usr/bin/env node
/**
 * QA del brand book con Playwright: abre brand/index.html (file://) en escritorio y móvil,
 * guarda capturas, informa errores de consola, desbordes horizontales y botones sin nombre accesible.
 * Uso: node brand/scripts/check-book.cjs [carpeta-capturas]
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, '.qa');
fs.mkdirSync(OUT, { recursive: true });

const targets = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];
const pages = ['index.html', 'components/components.html'];

(async () => {
  const browser = await chromium.launch();
  let problems = 0;
  for (const file of pages) {
    for (const t of targets) {
      for (const theme of ['dark', 'light']) {
        if (theme === 'light' && file !== 'index.html') continue;
        const ctx = await browser.newContext({ viewport: t.viewport, deviceScaleFactor: 1, isMobile: !!t.isMobile, hasTouch: !!t.hasTouch });
        const page = await ctx.newPage();
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
        page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
        await page.goto('file://' + path.join(ROOT, file), { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        if (theme === 'light') await page.click('[data-theme-toggle]');
        await page.waitForTimeout(1300); // deja terminar las escenas
        const report = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const overflow = [];
          document.querySelectorAll('body *').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width && r.right > vw + 1 && !el.closest('.aud-table-wrap, .bb-nav, .demo-code, .aud-scene')) {
              overflow.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} right=${Math.round(r.right)}`);
            }
          });
          const unnamed = [...document.querySelectorAll('button, a[href], input')].filter((el) => {
            const name = (el.getAttribute('aria-label') || el.textContent || el.value || el.title || '').trim() || (el.labels && el.labels.length);
            return !name && el.getAttribute('aria-hidden') !== 'true';
          }).map((el) => el.outerHTML.slice(0, 80));
          const fonts = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
          return { scrollW: document.documentElement.scrollWidth, vw, overflow: overflow.slice(0, 15), unnamed, fonts: [...new Set(fonts)] };
        });
        const shot = path.join(OUT, `${path.basename(file, '.html')}-${t.name}-${theme}.png`);
        await page.screenshot({ path: shot, fullPage: true });
        const bad = errors.length + report.overflow.length + report.unnamed.length + (report.scrollW > report.vw ? 1 : 0);
        problems += bad;
        console.log(`${bad ? '✗' : '✓'} ${file} · ${t.name} · ${theme} — scrollWidth ${report.scrollW}/${report.vw} · fuentes: ${report.fonts.join(', ') || 'fallback'}`);
        errors.forEach((e) => console.log('   consola', e));
        report.overflow.forEach((o) => console.log('   desborde', o));
        report.unnamed.forEach((o) => console.log('   sin nombre', o));
        await ctx.close();
      }
    }
  }
  // Movimiento reducido: las escenas deben mostrar el estado final sin animación
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  const rm = await page.evaluate(() => [...document.querySelectorAll('.aud-scene .sc-hammer')].map((h) => getComputedStyle(h).animationName));
  const ok = rm.every((n) => n === 'none');
  if (!ok) problems++;
  console.log(`${ok ? '✓' : '✗'} prefers-reduced-motion: animaciones de escena = ${JSON.stringify(rm)}`);
  await page.locator('#dictamenes').screenshot({ path: path.join(OUT, 'dictamenes-reduced-motion.png') });
  await ctx.close();
  await browser.close();
  console.log(problems ? `\n${problems} problema(s)` : '\nSin problemas');
  process.exitCode = problems ? 1 : 0;
})();
