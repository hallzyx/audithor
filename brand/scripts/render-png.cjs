#!/usr/bin/env node
/**
 * Rasteriza los PNG de marca con Playwright (chromium):
 *   logo/og-image.png (1200x630) · logo/favicon-32.png · logo/apple-touch-icon.png (180) · logo/icon-512.png
 * Uso: node brand/scripts/render-png.cjs   (requiere `playwright` disponible en NODE_PATH)
 * El og-image se renderiza dentro de HTML para que carguen las fuentes web (Cinzel/JetBrains Mono).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const logo = (f) => path.join(ROOT, 'logo', f);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  // OG image: SVG inline (no <img>) para que @import de Google Fonts funcione.
  const og = fs.readFileSync(logo('og-image.svg'), 'utf8');
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;background:#1C2023}</style></head><body>${og}</body></html>`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: logo('og-image.png'), clip: { x: 0, y: 0, width: 1200, height: 630 } });

  // Iconos de app desde favicon.svg
  const fav = fs.readFileSync(logo('favicon.svg'), 'utf8');
  for (const [name, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180], ['icon-512.png', 512]]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${fav}</body></html>`);
    await page.screenshot({ path: logo(name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  await browser.close();
  console.log('PNG ✓ og-image.png, favicon-32.png, apple-touch-icon.png, icon-512.png');
})().catch((e) => { console.error(e); process.exit(1); });
