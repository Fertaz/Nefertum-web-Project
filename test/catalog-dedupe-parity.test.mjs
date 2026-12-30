import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ACCORD_PALETTE,
  hydrateCatalogItem,
  hydrateCatalogData,
  dehydrateCatalogItem,
  dehydrateCatalogData
} from '../assets/fragranceStats.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_PATH = path.join(ROOT, 'assets', 'publicCatalog.json');
const rawBytes = fs.readFileSync(CATALOG_PATH);
const compactCatalog = JSON.parse(rawBytes.toString('utf8'));
const hydratedCatalog = hydrateCatalogData(compactCatalog);

function loadBaselineCatalog() {
  try {
    const out = execFileSync('git', ['show', 'bbab184:assets/publicCatalog.json'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024
    });
    return JSON.parse(out);
  } catch (_) {
    return null;
  }
}

function canonicalizeBaselineItem(item) {
  const out = structuredClone(item);
  if (out.stats && Array.isArray(out.stats.accords)) {
    out.stats.accords = out.stats.accords.map((a) => {
      const pal = ACCORD_PALETTE[a.name];
      assert.ok(pal, `Baseline accord "${a.name}" missing from ACCORD_PALETTE`);
      return { ...a, color: pal.bg, textColor: pal.text };
    });
  }
  return out;
}

test('publicCatalog.json is compact and keeps all 2,078 SKUs', () => {
  assert.equal(compactCatalog.atelier.length, 75);
  assert.equal(compactCatalog.expressions.length, 564);
  assert.equal(compactCatalog.curated.length, 1439);
  assert.ok(rawBytes.length < 1_050_000, `Expected compact publicCatalog.json < 1.05 MB, got ${rawBytes.length} bytes`);
});

test('all compact accord names exist in ACCORD_PALETTE and hydrate to WCAG objects', () => {
  for (const range of ['atelier', 'expressions', 'curated']) {
    for (const item of compactCatalog[range]) {
      assert.ok(Array.isArray(item.stats?.accords), `${item.id} missing stats.accords`);
      for (const acc of item.stats.accords) {
        const name = typeof acc === 'string' ? acc : acc.name;
        assert.ok(ACCORD_PALETTE[name], `${item.id} references unknown accord "${name}"`);
      }
    }
    for (const item of hydratedCatalog[range]) {
      for (const acc of item.stats.accords) {
        assert.equal(typeof acc.name, 'string');
        assert.equal(typeof acc.weight, 'number');
        assert.equal(acc.color, ACCORD_PALETTE[acc.name].bg);
        assert.equal(acc.textColor, ACCORD_PALETTE[acc.name].text);
      }
    }
  }
});

test('100% lossless deep-equal parity between hydrated catalog and baseline bbab184:assets/publicCatalog.json', (t) => {
  const baseline = loadBaselineCatalog();
  if (!baseline) {
    t.skip('Baseline commit bbab184 unavailable in this clone');
    return;
  }
  for (const range of ['atelier', 'expressions', 'curated']) {
    assert.equal(hydratedCatalog[range].length, baseline[range].length, `${range} length mismatch`);
    for (let i = 0; i < baseline[range].length; i++) {
      const expected = canonicalizeBaselineItem(baseline[range][i]);
      const actual = hydratedCatalog[range][i];
      assert.deepStrictEqual(actual, expected, `Parity mismatch at ${range}[${i}] (${expected.id})`);
    }
  }
});

test('hydrateCatalogItem and dehydrateCatalogItem are idempotent and non-mutating', () => {
  const samples = [
    compactCatalog.atelier[0],
    compactCatalog.expressions[0],
    compactCatalog.curated[0],
    compactCatalog.curated.find((x) => Array.isArray(x.variants) && x.variants.length > 1),
    compactCatalog.curated.find((x) => x.priceOnRequest === true)
  ].filter(Boolean);

  for (const raw of samples) {
    const rawSnapshot = structuredClone(raw);
    const once = hydrateCatalogItem(raw);
    const twice = hydrateCatalogItem(once);
    assert.deepStrictEqual(raw, rawSnapshot, `${raw.id} input must not be mutated`);
    assert.deepStrictEqual(twice, once, `${raw.id} hydrateCatalogItem must be idempotent`);
    assert.deepStrictEqual(dehydrateCatalogItem(once), raw, `${raw.id} dehydrate(hydrate(x)) must round-trip`);
  }

  const reDehydrated = dehydrateCatalogData(hydratedCatalog);
  assert.deepStrictEqual(reDehydrated, compactCatalog);
});

test('dehydrateCatalogItem preserves custom non-template fields verbatim', () => {
  const custom = {
    id: 'NCU-CUSTOM',
    rawName: 'Custom Scent',
    name: 'Custom Scent',
    brand: 'House',
    inspiredBy: '',
    isInspired: false,
    range: 'curated',
    rangeLabel: 'Private Vault',
    originRegion: 'France',
    inspiredType: 'none',
    concentration: 'Extrait',
    bottleSizeMl: 100,
    size: '100ML',
    edition: 'Numbered Edition',
    hasTester: false,
    hasTesterAvailable: false,
    priceOnRequest: false,
    sellPriceBdt: 12000,
    regularPriceBdt: null,
    decantPrices: null,
    description: 'Hand-numbered collector bottle with bespoke narration.',
    stats: {
      brand: 'Different Display Brand',
      perfumeName: 'Custom Display Name',
      accords: [
        { name: 'oud', weight: 97, color: '#3d2314', textColor: '#ffffff' },
        { name: 'rose', weight: 42, color: '#b93254', textColor: '#ffffff' }
      ],
      pyramid: { top: 'Saffron', heart: 'Damask Rose', base: 'Assam Oud' },
      metrics: {
        longevity: { rating: 'Eternal', score: 99 },
        sillage: { rating: 'Beast', score: 95 },
        season: 'Winter',
        dayNight: 'Night',
        rating: 4.9,
        reviewsCount: 12
      }
    },
    variants: [
      { id: 'NCU-CUSTOM', edition: 'Numbered Edition', size: '100ML', bottleSizeMl: 100, concentration: 'Extrait', price: 12000, regularPrice: null, hasDecants: false }
    ]
  };

  const compact = dehydrateCatalogItem(custom);
  assert.equal(compact.rangeLabel, 'Private Vault');
  assert.equal(compact.originRegion, 'France');
  assert.equal(compact.edition, 'Numbered Edition');
  assert.equal(compact.description, custom.description);
  assert.equal(compact.stats.brand, 'Different Display Brand');
  assert.equal(compact.stats.perfumeName, 'Custom Display Name');
  assert.deepStrictEqual(compact.stats.pyramid, custom.stats.pyramid);
  assert.deepStrictEqual(compact.stats.metrics, custom.stats.metrics);
  assert.deepStrictEqual(compact.stats.accords, [
    { name: 'oud', weight: 97 },
    { name: 'rose', weight: 42 }
  ]);
  assert.deepStrictEqual(hydrateCatalogItem(compact), custom);
});
