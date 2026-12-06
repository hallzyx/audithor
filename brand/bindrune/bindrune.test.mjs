// Bindrune tests. Run: node --test brand/bindrune/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bindrune, bindruneSpec, bindruneDataUri, normalizeHederaId, isValidHederaId,
  ALLOWED_RUNES, FORBIDDEN_RUNES, GEOMETRY,
} from './bindrune.js';

const sampleIds = (n) => Array.from({ length: n }, (_, i) => `0.0.${1000 + i * 7919}`);

test('normaliza y valida IDs Hedera', () => {
  assert.equal(normalizeHederaId('0.0.12345'), '0.0.12345');
  assert.equal(normalizeHederaId('  0.0.0012345 '), '0.0.12345');
  assert.equal(normalizeHederaId('0.0.12345-vfmkw'), '0.0.12345');
  for (const bad of ['', '0.0', '0x123', '0.0.abc', '0.0.1<script>', null, 42, '0.0.1.2']) {
    assert.equal(isValidHederaId(bad), false, `should reject ${bad}`);
  }
  assert.throws(() => bindrune('hola'), TypeError);
});

test('determinismo: mismo ID → mismo SVG', () => {
  for (const id of sampleIds(50)) {
    assert.equal(bindrune(id), bindrune(id));
    assert.deepEqual(bindruneSpec(id), bindruneSpec(id));
  }
  // equivalent formats produce the same result
  assert.equal(bindrune('0.0.00777'), bindrune('0.0.777'));
});

test('IDs distintos → SVG distintos y firmas visuales casi siempre distintas', () => {
  const ids = sampleIds(5000).concat(Array.from({ length: 999 }, (_, i) => `0.0.${i + 1}`));
  const svgs = new Set(ids.map((id) => bindrune(id)));
  assert.equal(svgs.size, ids.length, 'cada ID debe producir un SVG distinto');
  // visual signature without the ID text: rune geometry + notches
  const sig = (id) => { const s = bindruneSpec(id); return JSON.stringify([s.segments, s.notches]); };
  const sigs = new Set(ids.map(sig));
  const collisionRate = 1 - sigs.size / ids.length;
  assert.ok(collisionRate < 0.005, `colisiones visuales demasiado altas: ${(collisionRate * 100).toFixed(2)} %`);
  // IDs consecutivos nunca comparten firma
  for (let i = 1; i < 1000; i++) assert.notEqual(sig(`0.0.${i}`), sig(`0.0.${i + 1}`));
});

test('nunca emite runas prohibidas', () => {
  const forbiddenChars = Object.values(FORBIDDEN_RUNES).map((r) => r.char).filter(Boolean);
  const forbiddenNames = Object.keys(FORBIDDEN_RUNES).map((k) => k.toLowerCase());
  for (const id of sampleIds(3000)) {
    const spec = bindruneSpec(id);
    for (const r of spec.runes) {
      assert.ok(r in ALLOWED_RUNES, `runa no permitida: ${r}`);
      assert.ok(!forbiddenNames.includes(r.toLowerCase()));
    }
    const svg = bindrune(id);
    for (const ch of forbiddenChars) assert.ok(!svg.includes(ch), `contiene ${ch}`);
    assert.ok(!/othala|tiwaz|sowilo|algiz|valknut/i.test(svg));
  }
});

test('safe geometry: no mirror pairs that form Tiwaz/Algiz', () => {
  const { SX } = GEOMETRY;
  for (const id of sampleIds(3000)) {
    const { segments } = bindruneSpec(id);
    // branches anchored to the pentagram (excludes the pentagram itself)
    const branches = segments
      .filter(([x1, , x2]) => x1 === SX && x2 !== SX)
      .map(([, y1, x2, y2]) => ({ side: x2 > SX ? 'R' : 'L', dir: y2 < y1 ? 'up' : 'down', y: y1 }));
    for (const a of branches) {
      for (const b of branches) {
        if (a.side === 'L' && b.side === 'R' && a.dir === b.dir) {
          assert.ok(Math.abs(a.y - b.y) >= 8, `mirror pair ${a.dir} at y=${a.y}/${b.y} for ${id}`);
        }
      }
    }
    // the same rune does not appear twice (avoids full symmetries)
    const s = bindruneSpec(id);
    const names = s.parts.map((p) => p.rune);
    assert.equal(new Set(names).size, names.length);
  }
});

test('SVG seguro y bien formado', () => {
  const svg = bindrune('0.0.4519027', { title: '<b>"x"</b>' });
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
  assert.ok(!svg.includes('<b>'), 'the title must be escaped');
  assert.match(svg, /data-hedera-id="0\.0\.4519027"/);
  assert.match(bindrune('0.0.1', { theme: 'light', size: 48 }), /width="48" height="60"/);
  assert.ok(bindruneDataUri('0.0.1').startsWith('data:image/svg+xml'));
});

test('no brand kit or docs file contains forbidden glyphs', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const forbidden = new RegExp('[' + [0x16df, 0x16cf, 0x16cb, 0x16ca, 0x16c9, 0x16e6].map((c) => String.fromCharCode(c)).join('') + ']');
  const walk = (d) => readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    if (['node_modules', '.qa', '.git'].includes(f)) return [];
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
  for (const f of [...walk(join(root, 'brand')), ...walk(join(root, 'docs'))].filter((f) => /\.(js|mjs|cjs|css|html|svg|md|json)$/.test(f))) {
    assert.ok(!forbidden.test(readFileSync(f, 'utf8')), `forbidden glyph in ${f}`);
  }
});
