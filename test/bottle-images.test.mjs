import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('assets/bottle-images.json has valid schema, >=500 verified SKUs, and 0 Atelier SKUs', async () => {
  const mapPath = path.join(ROOT, 'assets', 'bottle-images.json');
  const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
  assert.equal(map.cdn, 'https://fimgs.net/mdimg/perfume/375x500.');
  assert.equal(map.ext, '.jpg');
  assert.equal(typeof map.ids, 'object');

  const entries = Object.entries(map.ids);
  assert.ok(entries.length >= 500, `Expected >= 500 mapped SKUs, got ${entries.length}`);

  for (const [sku, id] of entries) {
    assert.ok(!sku.startsWith('NAT-'), `Atelier SKU ${sku} must not map to an external bottle image`);
    assert.ok(Number.isInteger(id) && id > 0, `Invalid bottle ID for ${sku}: ${id}`);
  }

  const { hydrateCatalogData } = await import('../assets/fragranceStats.js');
  const rawCat = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'publicCatalog.json'), 'utf8'));
  const cat = hydrateCatalogData(rawCat);
  const atelierIds = new Set(cat.atelier.map(p => p.id));
  for (const sku of Object.keys(map.ids)) {
    assert.ok(!atelierIds.has(sku), `Atelier product ${sku} must keep Nefertum studio photography`);
  }
});

test('resolveBottleImageUrl, isExternalBottleUrl, and server CSP img-src are properly configured', async () => {
  const { isExternalBottleUrl, resolveBottleImageUrl } = await import('../assets/editorial-logic.js');
  const map = { cdn: 'https://fimgs.net/mdimg/perfume/375x500.', ext: '.jpg', ids: { 'NCU-0001': 99238, 'NEX-004': 56252 } };

  assert.equal(isExternalBottleUrl('https://fimgs.net/mdimg/perfume/375x500.99238.jpg'), true);
  assert.equal(isExternalBottleUrl('/src/assets/images/nefertum_flacon_niche_1795070135845.jpg'), false);

  assert.equal(
    resolveBottleImageUrl({ id: 'NCU-0001', range: 'curated' }, map),
    'https://fimgs.net/mdimg/perfume/375x500.99238.jpg'
  );
  assert.equal(
    resolveBottleImageUrl({ id: 'NEX-004', range: 'expressions' }, map),
    'https://fimgs.net/mdimg/perfume/375x500.56252.jpg'
  );
  assert.equal(
    resolveBottleImageUrl({ id: 'NAT-234', range: 'atelier' }, map),
    '/src/assets/images/nefertum_flacon_oud_1795070134997.jpg'
  );
  assert.equal(
    resolveBottleImageUrl({ id: 'NCU-0001', range: 'curated', imageUrl: 'https://example.com/custom.jpg' }, map),
    'https://example.com/custom.jpg'
  );

  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(serverSrc, /img-src[^"]*https:\/\/fimgs\.net/);
  assert.match(serverSrc, /\/assets\/bottle-images\.json/);
});
