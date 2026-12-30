import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  inferOlfactoryFamily,
  normalizeLiveCatalogItem,
  selectHomepageShowcase,
  searchLiveCatalog
} from '../assets/editorial-logic.js';
import { hydrateCatalogData } from '../assets/fragranceStats.js';

const publicCatalog = hydrateCatalogData(JSON.parse(fs.readFileSync(new URL('../assets/publicCatalog.json', import.meta.url), 'utf8')));
const allRaw = [
  ...(publicCatalog.atelier || []),
  ...(publicCatalog.expressions || []),
  ...(publicCatalog.curated || [])
];
const normalizedAll = allRaw.map(normalizeLiveCatalogItem).filter(Boolean);

test('normalizeLiveCatalogItem maps atelier, expressions, and curated live SKUs with real prices and swatches', () => {
  const atelier = normalizeLiveCatalogItem(publicCatalog.atelier[0]);
  assert.equal(atelier.id, publicCatalog.atelier[0].id);
  assert.equal(atelier.range, 'atelier');
  assert.ok(atelier.swatches.length >= 2, 'atelier SKU exposes purchasable vessel swatches');
  assert.equal(atelier.prices.bottle, publicCatalog.atelier[0].sellPrices['50ml']);

  const expr = normalizeLiveCatalogItem(publicCatalog.expressions[0]);
  assert.equal(expr.range, 'expressions');
  assert.equal(expr.badge, 'Expressions · 30%');
  assert.equal(expr.prices.bottle, publicCatalog.expressions[0].sellPrices['50ml']);

  const curated = normalizeLiveCatalogItem(publicCatalog.curated[0]);
  assert.equal(curated.range, 'curated');
  assert.equal(curated.prices.bottle, publicCatalog.curated[0].sellPriceBdt);
  assert.equal(curated.prices.decant5, publicCatalog.curated[0].decantPrices['5ml']);

  // Decant-only POR curated SKU must NOT fabricate a bottle swatch and must emit 2ml/5ml/8ml/10ml decants
  const porDecant5 = normalizeLiveCatalogItem({
    id: 'NCU-0829',
    name: 'Bayaan For Women',
    range: 'curated',
    size: '100ML',
    bottleSizeMl: 100,
    sellPriceBdt: null,
    priceOnRequest: true,
    startingPrice: 900,
    decantPrices: { '5ml': 900 }
  });
  assert.equal(porDecant5.swatches.some(s => s.key === 'bottle'), false);
  assert.equal(porDecant5.prices.bottle, undefined);
  assert.deepEqual(porDecant5.swatches.map(s => [s.key, s.price, s.sizeMl]), [['decant5', 900, 5]]);

  const porMultiDecant = normalizeLiveCatalogItem({
    id: 'NCU-0829',
    name: 'Bayaan For Women',
    range: 'curated',
    size: '100ML',
    bottleSizeMl: 100,
    sellPriceBdt: null,
    priceOnRequest: true,
    startingPrice: 400,
    decantPrices: { '8ml': 1200, '2ml': 400, '5ml': 900, decant5: 850, decant10: 1500, '10ml': 1600 }
  });
  assert.equal(porMultiDecant.swatches.some(s => s.key === 'bottle'), false);
  assert.equal(porMultiDecant.prices.bottle, undefined);
  assert.deepEqual(
    porMultiDecant.swatches.map(s => [s.key, s.price, s.sizeMl]),
    [
      ['decant', 1600, 10],
      ['decant8', 1200, 8],
      ['decant5', 900, 5],
      ['decant2', 400, 2]
    ]
  );
});

test('selectHomepageShowcase pulls live catalog items across all 3 ranges and excludes dummy fixture IDs', () => {
  const showcase = selectHomepageShowcase(normalizedAll, { range: 'all', family: 'all', limit: 24 });
  assert.equal(showcase.length, 24);
  const ranges = new Set(showcase.map(i => i.range));
  assert.ok(ranges.has('expressions'));
  assert.ok(ranges.has('atelier'));
  assert.ok(ranges.has('curated'));

  const dummyIds = new Set(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'F1', 'F2', 'F3']);
  for (const item of showcase) {
    assert.ok(!dummyIds.has(item.id), `Homepage showcase must not contain dummy fixture id ${item.id}`);
    assert.ok(item.startingPrice > 0, `Homepage showcase item ${item.id} must have a valid BDT price`);
  }
});

test('searchLiveCatalog ranks exact/prefix product names and inspired houses across all 2,000+ SKUs', () => {
  const attarMatches = searchLiveCatalog(normalizedAll, 'Attar Al Kaba', 8);
  assert.ok(attarMatches.length > 0);
  assert.equal(attarMatches[0].id, 'NEX-001');

  const rebelMatches = searchLiveCatalog(normalizedAll, '9 Pm Rebel', 8);
  assert.ok(rebelMatches.some(m => m.id === 'NCU-0001'));

  const appleMatches = searchLiveCatalog(normalizedAll, 'Apple Musk', 8);
  assert.ok(appleMatches.some(m => m.id === 'NAT-234'));

  assert.deepEqual(searchLiveCatalog(normalizedAll, '   ', 8), []);
});

test('inferOlfactoryFamily maps accords cleanly to supported homepage filter families', () => {
  const allowed = new Set(['Floral', 'Woody', 'Oriental', 'Fresh', 'Amber', 'Gourmand']);
  for (const sample of allRaw.slice(0, 100)) {
    assert.ok(allowed.has(inferOlfactoryFamily(sample)));
  }
});

test('cross-browser module bootstrap and dark-mode CSS token invariants hold', () => {
  const editorialJs = fs.readFileSync(new URL('../assets/editorial.js', import.meta.url), 'utf8');
  const exploreJs = fs.readFileSync(new URL('../assets/explore.js', import.meta.url), 'utf8');
  const exploreCss = fs.readFileSync(new URL('../assets/explore.css', import.meta.url), 'utf8');

  assert.ok(editorialJs.includes("document.readyState === 'loading'"), 'editorial.js must guard DOMContentLoaded for ES modules');
  assert.ok(exploreJs.includes("document.readyState === 'loading'"), 'explore.js must guard DOMContentLoaded for ES modules');
  assert.ok(!editorialJs.includes("from './art.js'"), 'editorial.js must not import dummy FRAGRANCES from art.js');
  assert.ok(!/filter\s*:\s*invert\(/i.test(exploreCss), 'explore.css must not use filter: invert() for dark mode');
  assert.ok(exploreCss.includes('[data-theme="dark"] .nf-explore-overlay') && exploreCss.includes('--ink: #f5f2eb;'), 'explore.css must define scoped dark theme custom properties');
});
