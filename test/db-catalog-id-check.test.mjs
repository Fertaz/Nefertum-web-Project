import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadIsolatedDb({ disableCatalogService = false } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nef-id-check-'));
  const tmpData = path.join(tmpDir, 'data');
  fs.mkdirSync(tmpData, { recursive: true });
  const realDbPath = path.join(ROOT, 'data', 'db.json');
  const tmpDbPath = path.join(tmpData, 'db.json');
  const realTmpPath = path.join(ROOT, 'data', 'db.json.tmp');
  const tmpTmpPath = path.join(tmpData, 'db.json.tmp');
  fs.copyFileSync(realDbPath, tmpDbPath);

  const script = `
    const fs = require('fs');
    const path = require('path');
    const Module = require('module');
    const root = ${JSON.stringify(ROOT)};
    const realDb = ${JSON.stringify(realDbPath)};
    const tmpDb = ${JSON.stringify(tmpDbPath)};
    const realTmp = ${JSON.stringify(realTmpPath)};
    const tmpTmp = ${JSON.stringify(tmpTmpPath)};
    const mapPath = p => (p === realDb ? tmpDb : (p === realTmp ? tmpTmp : p));

    let pubReads = 0;
    let trackPubReads = false;
    const origRead = fs.readFileSync;
    const origWrite = fs.writeFileSync;
    const origRename = fs.renameSync;
    const origExists = fs.existsSync;
    const origUnlink = fs.unlinkSync;
    const origStat = fs.statSync;
    fs.readFileSync = function(p, ...args) {
      if (trackPubReads && typeof p === 'string' && p.includes('publicCatalog.json')) pubReads++;
      return origRead.call(this, mapPath(p), ...args);
    };
    fs.writeFileSync = function(p, ...args) { return origWrite.call(this, mapPath(p), ...args); };
    fs.renameSync = function(a, b) { return origRename.call(this, mapPath(a), mapPath(b)); };
    fs.existsSync = function(p) { return origExists.call(this, mapPath(p)); };
    fs.unlinkSync = function(p) { return origUnlink.call(this, mapPath(p)); };
    fs.statSync = function(p, ...args) { return origStat.call(this, mapPath(p), ...args); };

    if (${JSON.stringify(disableCatalogService)}) {
      const origLoad = Module._load;
      Module._load = function(request, parent, isMain) {
        if (request === './src/catalogService.js') {
          throw new Error('simulated missing catalogService');
        }
        return origLoad.call(this, request, parent, isMain);
      };
    }

    const assert = require('assert');
    const db = require(path.join(root, 'db.js'));
    const { hydrateCatalogData } = require(path.join(root, 'assets', 'fragranceStats.js'));
    const pub = hydrateCatalogData(JSON.parse(origRead.call(fs, path.join(root, 'assets', 'publicCatalog.json'), 'utf8')));
    const d = db.loadDb();

    function tryReview(productId) {
      try {
        db.addProductReview({ productId, userId: 'guest', authorName: 'Test', rating: 5, title: 'Test', comment: 'Valid comment body.' });
        return { ok: true };
      } catch (e) {
        return { ok: false, statusCode: e.statusCode, message: e.message };
      }
    }

    function tryStock(skuId) {
      try {
        db.updateProductStock('admin', skuId, { stock: 25 });
        return { ok: true };
      } catch (e) {
        return { ok: false, statusCode: e.statusCode, message: e.message };
      }
    }

    // Start tracking publicCatalog.json reads AFTER db.js & catalogService boot
    pubReads = 0;
    trackPubReads = true;

    // 1. Cold invalid IDs & reserved prototype keys (must never read publicCatalog.json when catalogService is active)
    const invalidIds = [
      'NONEXISTENT-COLD-1',
      'DOES-NOT-EXIST-9999',
      '',
      '   ',
      '-blend',
      '__proto__',
      'constructor',
      'prototype',
      'toString',
      'valueOf',
      'hasOwnProperty'
    ];
    for (const id of invalidIds) {
      const r = tryReview(id);
      assert.strictEqual(r.ok, false, 'Expected invalid review ID to fail: ' + JSON.stringify(id));
      assert.strictEqual(r.statusCode, 400, 'Expected 400 for invalid review ID: ' + JSON.stringify(id));
    }
    const stockMiss = tryStock('NONEXISTENT-STOCK-9999');
    assert.strictEqual(stockMiss.ok, false);
    assert.strictEqual(stockMiss.statusCode, 404);
    const readsAfterInvalid = pubReads;

    // 2. Valid IDs across atelier, expressions, curated, CATALOG_PRICES, casing, whitespace, -blend, zero-padded
    const atelierId = pub.atelier[0].id;
    const exprId = pub.expressions[0].id;
    const curatedId = pub.curated[0].id;
    const validIds = [atelierId, exprId, curatedId, curatedId.toLowerCase(), '  ' + curatedId + '-blend  ', 'A1', 'a1'];
    if (!${JSON.stringify(disableCatalogService)}) validIds.push('NCU-1');
    for (const validId of validIds) {
      const r = tryReview(validId);
      assert.strictEqual(r.ok, true, 'Expected valid review ID to succeed: ' + validId + ' (' + r.message + ')');
    }

    // 3. Dynamic live mutations on db.products (no stale cache!)
    const liveId = 'CUSTOM-LIVE-TEST-99';
    const liveSku = 'LIVE-SKU-99';
    assert.strictEqual(tryReview(liveId).ok, false);
    assert.strictEqual(tryReview(liveSku).ok, false);

    d.products.push({ id: liveId, sku: liveSku, name: 'Live Custom', status: 'active', sellPriceBdt: 1500 });
    assert.strictEqual(tryReview(liveId).ok, true, 'Live added active ID must immediately validate');
    assert.strictEqual(tryReview(liveId.toLowerCase()).ok, true, 'Live added lowercase ID must immediately validate');
    assert.strictEqual(tryReview(liveSku).ok, true, 'Live added SKU must immediately validate');
    assert.strictEqual(tryReview(liveSku.toLowerCase()).ok, true, 'Live added lowercase SKU must immediately validate');

    const addedIdx = d.products.findIndex(p => p && p.id === liveId);
    d.products[addedIdx].status = 'archived';
    assert.strictEqual(tryReview(liveId).ok, false, 'Archived custom ID must immediately fail');
    assert.strictEqual(tryReview(liveSku).ok, false, 'Archived custom SKU must immediately fail');

    d.products[addedIdx].status = 'draft';
    assert.strictEqual(tryReview(liveId).ok, false, 'Draft custom ID must immediately fail');

    d.products.splice(addedIdx, 1);
    assert.strictEqual(tryReview(liveId).ok, false, 'Removed custom ID must immediately fail');

    // 4. Archived override for catalog SKU (including zero-padded alias) & CATALOG_PRICES SKU
    d.products.push({ id: 'NCU-0001', status: 'archived' });
    assert.strictEqual(tryReview('NCU-0001').ok, false, 'Archived NCU-0001 must fail');
    assert.strictEqual(tryReview('ncu-0001').ok, false, 'Archived ncu-0001 must fail');
    assert.strictEqual(tryReview('NCU-0001-blend').ok, false, 'Archived NCU-0001-blend must fail');
    if (!${JSON.stringify(disableCatalogService)}) {
      assert.strictEqual(tryReview('NCU-1').ok, false, 'Archived zero-padded alias NCU-1 must fail');
    }
    d.products.pop();
    assert.strictEqual(tryReview('NCU-0001').ok, true, 'Unarchived NCU-0001 must succeed');
    if (!${JSON.stringify(disableCatalogService)}) {
      assert.strictEqual(tryReview('NCU-1').ok, true, 'Unarchived NCU-1 must succeed');
    }

    d.products.push({ id: 'A1', status: 'archived' });
    assert.strictEqual(tryReview('A1').ok, false, 'Archived CATALOG_PRICES SKU A1 must fail');
    assert.strictEqual(tryReview('a1').ok, false, 'Archived CATALOG_PRICES SKU a1 must fail');
    d.products.pop();
    assert.strictEqual(tryReview('A1').ok, true, 'Unarchived A1 must succeed');

    const totalReads = pubReads;
    console.log(JSON.stringify({ readsAfterInvalid, totalReads }));
  `;

  try {
    const out = execFileSync(process.execPath, ['-e', script], {
      cwd: ROOT,
      encoding: 'utf8'
    });
    const lines = out.trim().split(/\r?\n/);
    return JSON.parse(lines[lines.length - 1]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('isValidCatalogProductId reuses catalogService with zero publicCatalog.json re-reads and full parity', () => {
  const res = loadIsolatedDb({ disableCatalogService: false });
  assert.equal(res.readsAfterInvalid, 0, 'Cold invalid IDs must trigger 0 publicCatalog.json reads');
  assert.equal(res.totalReads, 0, 'All catalog/override/invalid checks must trigger 0 publicCatalog.json reads');
});

test('catalogService.getProductById covers 100% of publicCatalog.json IDs with zero circular require', () => {
  const cs = require(path.join(ROOT, 'src', 'catalogService.js'));
  const { hydrateCatalogData } = require(path.join(ROOT, 'assets', 'fragranceStats.js'));
  const pub = hydrateCatalogData(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'publicCatalog.json'), 'utf8')));
  const allItems = [...(pub.atelier || []), ...(pub.expressions || []), ...(pub.curated || [])];
  assert.ok(allItems.length > 0, 'publicCatalog.json must contain SKUs');
  const missing = [];
  for (const item of allItems) {
    if (!cs.getProductById(item.id)) missing.push(item.id);
  }
  assert.deepEqual(missing, [], 'Every publicCatalog.json ID must resolve through catalogService.getProductById');

  // Verify reverse require order (db.js already required catalogService.js cleanly)
  const dbExports = require(path.join(ROOT, 'db.js'));
  assert.equal(typeof dbExports.addProductReview, 'function');
  assert.equal(typeof dbExports.updateProductStock, 'function');
});

test('isValidCatalogProductId falls back gracefully to lazy publicCatalog.json read when catalogService is unavailable', () => {
  const res = loadIsolatedDb({ disableCatalogService: true });
  assert.equal(res.readsAfterInvalid, 1, 'Fallback should lazily read publicCatalog.json once when catalogService is absent');
  assert.equal(res.totalReads, 1, 'Fallback should cache publicCatalog.json IDs across subsequent calls');
});
