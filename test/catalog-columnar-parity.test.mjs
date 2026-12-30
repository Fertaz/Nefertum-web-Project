import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  ACCORD_PALETTE,
  CATALOG_COLUMNAR_FORMAT,
  isColumnarCatalog,
  encodeCatalogColumnar,
  hydrateCatalogData
} from '../assets/fragranceStats.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'assets', 'publicCatalog.json');

const rawBytes = fs.readFileSync(CATALOG_PATH);
const rawText = rawBytes.toString('utf8');
const compactCatalog = JSON.parse(rawText);
const hydratedCatalog = hydrateCatalogData(compactCatalog);

function loadBaselineCatalog() {
  try {
    const stdout = execFileSync('git', ['show', '28fa9a2:assets/publicCatalog.json'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024
    });
    return JSON.parse(stdout);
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

test('columnar publicCatalog.json envelope, hygiene, and size budget', () => {
  assert.equal(isColumnarCatalog(compactCatalog), true);
  assert.equal(compactCatalog.format, CATALOG_COLUMNAR_FORMAT);
  assert.equal(compactCatalog.overrides, undefined, 'Real 2,078-SKU catalog should require zero overrides');
  assert.ok(rawBytes.length < 260_000, `Expected columnar publicCatalog.json < 260 KB, got ${rawBytes.length} bytes`);
  assert.equal(hydratedCatalog.atelier.length, 75);
  assert.equal(hydratedCatalog.expressions.length, 564);
  assert.equal(hydratedCatalog.curated.length, 1439);
  assert.equal(/nerfertum/i.test(rawText), false, 'publicCatalog.json must not contain Nerfertum typos');
  assert.equal(/costPriceBdt/i.test(rawText), false, 'publicCatalog.json must not leak costPriceBdt');
  assert.equal(/regularCostBdt/i.test(rawText), false, 'publicCatalog.json must not leak regularCostBdt');
  assert.equal(/farhan perfumes/i.test(rawText), false, 'publicCatalog.json must not leak supplier names');
  assert.equal(/fragrantica bangladesh/i.test(rawText), false, 'publicCatalog.json must not leak supplier names');
});

test('100% lossless 2,078/2,078 deep-equal parity against baseline 28fa9a2:assets/publicCatalog.json', (t) => {
  const baseline = loadBaselineCatalog();
  if (!baseline) {
    t.skip('Baseline commit 28fa9a2 unavailable in this clone');
    return;
  }
  for (const range of ['atelier', 'expressions', 'curated']) {
    assert.equal(hydratedCatalog[range].length, baseline[range].length, `${range} length mismatch`);
    for (let i = 0; i < baseline[range].length; i++) {
      const expected = canonicalizeBaselineItem(baseline[range][i]);
      const actual = hydratedCatalog[range][i];
      assert.deepStrictEqual(actual, expected, `Deep parity mismatch at ${range}[${i}] (${expected.id})`);
      assert.deepStrictEqual(
        Object.keys(actual).sort(),
        Object.keys(expected).sort(),
        `Key-set mismatch at ${range}[${i}] (${expected.id})`
      );
    }
  }
});

test('encoder and decoder are idempotent, deterministic, non-mutating, and backward compatible', () => {
  const compactSnapshot = structuredClone(compactCatalog);
  const hydratedOnce = hydrateCatalogData(compactCatalog);
  const hydratedTwice = hydrateCatalogData(hydratedOnce);
  assert.deepStrictEqual(compactCatalog, compactSnapshot, 'hydrateCatalogData must not mutate columnar input');
  assert.deepStrictEqual(hydratedTwice, hydratedOnce, 'hydrateCatalogData must be idempotent on hydrated objects');
  assert.equal(isColumnarCatalog(hydratedOnce), false);

  const reEncoded = encodeCatalogColumnar(hydratedOnce);
  assert.equal(JSON.stringify(reEncoded), JSON.stringify(compactCatalog), 'encode(hydrate(x)) must be byte-deterministic');
  assert.deepStrictEqual(encodeCatalogColumnar(compactCatalog), compactCatalog, 'encodeCatalogColumnar must be idempotent');

  // Legacy non-columnar PR #27 compact object hydrates via hydrateCatalogItem
  const legacy = { atelier: [{ id: 'NAT-1', name: 'Sample', brand: 'Nefertum Atelier', range: 'atelier' }], expressions: [], curated: [] };
  const legacyHydrated = hydrateCatalogData(legacy);
  assert.equal(isColumnarCatalog(legacyHydrated), false);
  assert.equal(legacyHydrated.atelier[0].id, 'NAT-1');
  assert.equal(legacyHydrated.atelier[0].rangeLabel, 'Atelier (Custom)');
  assert.deepStrictEqual(hydrateCatalogData(legacyHydrated), legacyHydrated);
});

test('edge cases round-trip losslessly (missing optional fields, custom accords, non-tenth ratings, empty arrays, Unicode ৳)', () => {
  const edgeCatalog = {
    atelier: [
      {
        id: 'NAT-EDGE-1',
        name: 'Dhaka Rain ৳500 Special',
        brand: 'Nefertum Atelier',
        range: 'atelier',
        rangeLabel: 'Private Reserve',
        isInspired: false,
        inspiredType: 'none',
        originRegion: 'Bangladesh',
        gender: 'Unisex',
        concentration: 'Pure Oil',
        originTier: 'Nefertum Atelier',
        sellPrices: { '6ml': 500, '30ml': 1800, '50ml': 2800, '100ml': 5200 },
        startingPrice: 500,
        stats: {
          brand: 'House Override',
          perfumeName: 'Rain Override',
          accords: [],
          pyramid: { top: 'Petrichor', heart: 'Vetiver', base: 'Musk' },
          metrics: {
            longevity: { rating: 'Eternal', score: 97 },
            sillage: { rating: 'Beast', score: 91 },
            season: 'Monsoon',
            dayNight: 'Anytime',
            rating: 4.55,
            reviewsCount: 19
          }
        },
        description: 'Limited Monsoon batch — priced at ৳500 per 6ml.',
        extraFlag: true
      }
    ],
    expressions: [
      {
        id: 'NEX-EDGE-1',
        name: 'Amber Note',
        brand: 'Maison X',
        inspiredBy: 'Amber Note Original',
        range: 'expressions',
        rangeLabel: 'Expressions (Inspired)',
        isInspired: true,
        inspiredType: 'bd_inspired',
        originRegion: 'Bangladesh',
        gender: 'Unisex',
        concentration: 'Extrait',
        originTier: 'Inspired Expression',
        sellPrices: { '6ml': 300, '50ml': 950 },
        wholesalePriceBdt: null,
        startingPrice: 300,
        stats: {
          brand: 'Maison X',
          perfumeName: 'Amber Note',
          accords: [
            { name: 'amber', weight: 93, color: '#112233', textColor: '#ffffff' },
            { name: 'oud', weight: 41, color: '#445566', textColor: '#f0f0f0' }
          ],
          pyramid: null,
          metrics: null
        },
        description: 'Custom amber note.'
      }
    ],
    curated: [
      {
        id: 'NCU-EDGE-1',
        familyKey: 'customfam1',
        rawName: 'Legacy Raw Name',
        name: 'Edge Bottle 100ML',
        brand: 'Brand Z',
        inspiredBy: '',
        isInspired: false,
        inspiredType: 'none',
        originRegion: 'Imported',
        categoryOrigin: 'Original Niche',
        originTier: 'Original Niche & Luxury',
        size: '100ML (Tester)',
        bottleSizeMl: 100,
        concentration: 'EDP',
        edition: 'Full Presentation',
        hasTester: true,
        gender: 'Women',
        range: 'curated',
        rangeLabel: 'Curated (Authentic)',
        sellPriceBdt: null,
        regularPriceBdt: null,
        priceOnRequest: true,
        decantPrices: { '2ml': 350, '5ml': 800, '10ml': 1500 },
        startingPrice: 800,
        stats: {
          brand: 'Brand Z',
          perfumeName: 'Edge Bottle 100ML',
          accords: [{ name: 'rose', weight: 100, color: '#b93254', textColor: '#ffffff' }],
          pyramid: { top: 'Rose', heart: 'Iris', base: 'Amber' },
          metrics: {
            longevity: { rating: 'Long', score: 85 },
            sillage: { rating: 'Strong', score: 80 },
            season: 'Winter',
            dayNight: 'Night',
            rating: 4.9,
            reviewsCount: 7
          }
        },
        description: 'Hand-labeled ৳12,000 archive bottle.',
        variants: [
          { id: 'NCU-EDGE-1', edition: 'Full Presentation', size: '100ML (Tester)', bottleSizeMl: 100, concentration: 'EDP', price: null, regularPrice: null, hasDecants: true }
        ],
        hasTesterAvailable: true
      }
    ]
  };

  const encoded = encodeCatalogColumnar(edgeCatalog);
  const roundTripped = hydrateCatalogData(JSON.parse(JSON.stringify(encoded)));
  assert.deepStrictEqual(roundTripped, edgeCatalog);
});

test('/api/catalog HTTP response serves fully hydrated items matching baseline schema', async (t) => {
  const baseline = loadBaselineCatalog();
  const server = require('../server.js');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const body = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/api/catalog?limit=3000`, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`Unexpected HTTP status ${res.statusCode}`));
          return;
        }
        let chunks = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { chunks += c; });
        res.on('end', () => resolve(chunks));
      }).on('error', reject);
    });
    const payload = JSON.parse(body);
    assert.equal(payload.ok, true);
    assert.equal(payload.total, 2078);
    assert.equal(Array.isArray(payload.items), true);
    assert.equal(payload.items.length, 2078);
    assert.equal(isColumnarCatalog(payload), false);

    // Every served item must be a hydrated object with stats/accords/name/brand
    const sample = payload.items.find((x) => x.id === 'NCU-0001');
    assert.ok(sample, 'NCU-0001 must be present in /api/catalog');
    assert.equal(typeof sample.name, 'string');
    assert.equal(typeof sample.brand, 'string');
    assert.equal(Array.isArray(sample.stats?.accords), true);
    assert.equal(typeof sample.stats.accords[0].color, 'string');
    assert.equal(Array.isArray(sample.variants), true);
    assert.equal(sample.decantPrices?.['5ml'], 400);
    assert.equal(sample.sellPriceBdt, 5100);

    if (baseline) {
      const baseSample = canonicalizeBaselineItem(baseline.curated.find((x) => x.id === 'NCU-0001'));
      assert.deepStrictEqual(sample.stats, baseSample.stats);
      assert.deepStrictEqual(sample.variants, baseSample.variants);
      assert.equal(sample.description, baseSample.description);
    } else {
      t.skip('Baseline commit 28fa9a2 unavailable for strict /api/catalog field compare');
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
