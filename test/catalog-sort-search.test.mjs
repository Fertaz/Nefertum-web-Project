import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { normalizeLiveCatalogItem, searchLiveCatalog } from '../assets/editorial-logic.js';
import { hydrateCatalogData } from '../assets/fragranceStats.js';

const require = createRequire(import.meta.url);
const catalogService = require('../src/catalogService.js');

const publicCatalog = hydrateCatalogData(JSON.parse(
  fs.readFileSync(new URL('../assets/publicCatalog.json', import.meta.url), 'utf8')
));
const allRaw = [
  ...(publicCatalog.atelier || []),
  ...(publicCatalog.expressions || []),
  ...(publicCatalog.curated || [])
];
const normalizedAll = allRaw.map(normalizeLiveCatalogItem).filter(Boolean);

function referenceSearchLiveCatalog(normalizedItems, query, limit = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(normalizedItems)) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const item of normalizedItems) {
    if (!item || typeof item !== 'object') continue;
    const name = (item.name || '').toLowerCase();
    const brand = (item.brand || '').toLowerCase();
    const inspired = (item.inspiredBy || '').toLowerCase();
    const accord = (item.accord || '').toLowerCase();
    const notes = `${item.top || ''} ${item.heart || ''} ${item.base || ''} ${(item.accords || []).join(' ')} ${item.family || ''}`.toLowerCase();
    const haystack = `${name} ${brand} ${inspired} ${accord} ${notes}`;

    if (!tokens.every(tok => haystack.includes(tok))) continue;

    let score = 0;
    if (name === q) score += 200;
    else if (name.startsWith(q)) score += 120;
    else if (name.includes(q)) score += 80;

    if (brand.startsWith(q) || inspired.startsWith(q)) score += 50;
    else if (brand.includes(q) || inspired.includes(q)) score += 30;

    if (accord.includes(q)) score += 20;
    if (notes.includes(q)) score += 10;
    score += Math.min(10, (item.rating || 4) * 1.5);

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || (b.item.reviewsCount || 0) - (a.item.reviewsCount || 0));
  return scored.slice(0, limit).map(entry => entry.item);
}

test('queryCatalog sort=alpha and sort=a-z sort case-insensitively with diacritic/apostrophe parity', () => {
  const dbProducts = [
    { id: 'TEST-ALPHA-1', name: 'zebra mist', status: 'active', range: 'curated' },
    { id: 'TEST-ALPHA-2', name: 'Alpha Oud', status: 'active', range: 'curated' },
    { id: 'TEST-ALPHA-3', name: 'Détour Noir Test', status: 'active', range: 'curated' },
    { id: 'TEST-ALPHA-4', name: 'Detour Noir Intense Test', status: 'active', range: 'curated' },
    { id: 'TEST-ALPHA-5', name: "Collector's A Test", status: 'active', range: 'curated' },
    { id: 'TEST-ALPHA-6', name: 'Collector\u2019s B Test', status: 'active', range: 'curated' }
  ];

  for (const sort of ['alpha', 'a-z']) {
    const res = catalogService.queryCatalog({ search: 'test', sort, limit: 100 }, { dbProducts });
    const testIds = res.items.filter(it => it.id.startsWith('TEST-ALPHA-')).map(it => it.id);
    assert.equal(testIds.indexOf('TEST-ALPHA-2'), 0, `Alpha Oud should come before other TEST-ALPHA items (${sort})`);
    assert.ok(testIds.indexOf('TEST-ALPHA-5') < testIds.indexOf('TEST-ALPHA-6'), `Curly apostrophe should sort with ASCII apostrophe (${sort})`);
    assert.ok(testIds.indexOf('TEST-ALPHA-4') < testIds.indexOf('TEST-ALPHA-3'), `Detour Noir Intense Test ('i') should sort right before Détour Noir Test ('t') (${sort})`);
    assert.ok(testIds.indexOf('TEST-ALPHA-3') < testIds.indexOf('TEST-ALPHA-1'), `Détour Noir Test must sort before zebra mist, not after Z (${sort})`);
  }

  const all = catalogService.queryCatalog({ limit: 3000 }).items;
  const lcIds = [...all]
    .sort((a, b) => (a.name || a.id || '').localeCompare(b.name || b.id || ''))
    .map(it => it.id);
  const alphaRes = catalogService.queryCatalog({ sort: 'alpha', limit: 3000 });
  const alphaIds = alphaRes.items.map(it => it.id);

  assert.equal(alphaIds.length, lcIds.length);
  let diffs = 0;
  for (let i = 0; i < lcIds.length; i++) {
    if (alphaIds[i] !== lcIds[i]) diffs++;
  }
  // Only punctuation tie "Eden Juicy Apple | 01" vs "Eden Juicy Apple 01" differs from localeCompare
  assert.ok(diffs <= 2, `Expected <=2 position diffs vs localeCompare across ${lcIds.length} SKUs, got ${diffs}`);

  // Specifically verify accented perfume names stay grouped alphabetically (not pushed after Z)
  const detourIdx = alphaIds.indexOf('NCU-0118');
  const detourIntenseIdx = alphaIds.indexOf('NCU-0122');
  assert.ok(detourIdx >= 0 && detourIntenseIdx >= 0);
  assert.ok(detourIntenseIdx - detourIdx <= 3, 'Détour Noir must sort right beside Detour Noir Intense');
});

test('queryCatalog sort=alpha does not leak _sortName and handles updates and frozen items', () => {
  const res = catalogService.queryCatalog({ sort: 'alpha', limit: 3000 });
  assert.ok(res.items.length > 0);
  assert.equal(JSON.stringify(res).includes('"_sortName"'), false);
  for (const item of res.items) {
    assert.equal(Object.getOwnPropertyNames(item).includes('_sortName'), false);
  }

  // Mutation safety: updating name on a reused object must invalidate WeakMap cache entry
  const mutable = { id: 'MUT-1', name: 'Zulu', status: 'active', range: 'curated' };
  const other = Object.freeze({ id: 'MUT-2', name: 'Bravo', status: 'active', range: 'curated' });
  const first = catalogService.queryCatalog({ search: 'mut', sort: 'alpha', limit: 10 }, { dbProducts: [mutable, other] });
  assert.equal(first.items[0].id, 'MUT-2');
  mutable.name = 'Alpha';
  const second = catalogService.queryCatalog({ search: 'mut', sort: 'alpha', limit: 10 }, { dbProducts: [mutable, other] });
  assert.equal(second.items[0].id, 'MUT-1');
  assert.equal(Object.getOwnPropertyNames(mutable).includes('_sortName'), false);
  assert.equal(Object.getOwnPropertyNames(other).includes('_sortName'), false);
});

test('searchLiveCatalog maintains exact match/score parity vs reference implementation', () => {
  const queries = [
    '',
    '   ',
    'oud',
    'OUD',
    '  baccarat  ',
    'dior',
    'rose',
    'vanilla',
    'apple musk',
    '9 pm rebel',
    'attar al kaba',
    'bergamot vanilla',
    'woody amber oud',
    'zzz_no_such_fragrance_xyz'
  ];

  for (const query of queries) {
    const actual = searchLiveCatalog(normalizedAll, query, 8).map(it => it.id);
    const expected = referenceSearchLiveCatalog(normalizedAll, query, 8).map(it => it.id);
    assert.deepEqual(actual, expected, `Parity mismatch for query ${JSON.stringify(query)}`);
  }

  // Also test larger limit and multi-token reordering
  assert.deepEqual(
    searchLiveCatalog(normalizedAll, 'musk apple', 12).map(it => it.id),
    referenceSearchLiveCatalog(normalizedAll, 'musk apple', 12).map(it => it.id)
  );
  assert.deepEqual(
    searchLiveCatalog(normalizedAll, 'oud', 25).map(it => it.id),
    referenceSearchLiveCatalog(normalizedAll, 'oud', 25).map(it => it.id)
  );
});

test('searchLiveCatalog does not leak _search properties and handles frozen/invalid entries', () => {
  const frozenSample = normalizedAll.slice(0, 50).map(it => Object.freeze({ ...it }));
  const mixed = [null, undefined, ...frozenSample];
  const res = searchLiveCatalog(mixed, 'oud', 8);
  assert.ok(Array.isArray(res));
  for (const it of frozenSample) {
    assert.equal(Object.getOwnPropertyNames(it).some(k => k.startsWith('_search')), false);
  }
  assert.deepEqual(searchLiveCatalog(null, 'oud', 8), []);
});
