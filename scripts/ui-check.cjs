// QA visual con Playwright: capturas escritorio/móvil, errores de consola y desbordes horizontales.
// Uso: BASE=http://localhost:3000 OUT=./.qa node scripts/ui-check.cjs /ruta1 /ruta2 ...
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = path.resolve(process.env.OUT || '.qa');
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/', '/salon', '/verificar', '/metodologia', '/no-existe'];
const VIEWPORTS = [
  { name: 'desktop', width: 1366, height: 900 },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  let problems = 0;
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.isMobile, hasTouch: vp.hasTouch, reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference' });
    for (const r of routes) {
      const page = await ctx.newPage();
      const logs = [];
      page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`${m.type()}: ${m.text()}`));
      page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
      page.on('requestfailed', (q) => !/fonts\.(googleapis|gstatic)/.test(q.url()) && logs.push(`requestfailed: ${q.url()} ${q.failure()?.errorText}`));
      await page.goto(BASE + r, { waitUntil: 'networkidle' }).catch((e) => logs.push('goto: ' + e.message));
      await page.waitForTimeout(Number(process.env.WAIT || 1500));
      const overflow = await page.evaluate((w) => document.documentElement.scrollWidth - w, vp.width);
      const name = `${vp.name}${r.replace(/[^a-z0-9]+/gi, '_').slice(0, 60) || '_home'}.png`;
      await page.screenshot({ path: path.join(OUT, name), fullPage: true });
      const bad = logs.filter((l) => !/fonts\.(googleapis|gstatic)/.test(l) && !(r === '/no-existe' && /status of 404/.test(l)));
      if (bad.length || overflow > 1) problems++;
      console.log(`${vp.name} ${r} -> ${name}${overflow > 1 ? ` OVERFLOW ${overflow}px` : ''}${bad.length ? '\n  ' + bad.join('\n  ') : ''}`);
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  process.exit(problems ? 1 : 0);
})();
