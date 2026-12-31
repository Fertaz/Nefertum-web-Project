import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogService = require(path.join(ROOT, 'src', 'catalogService.js'));

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function withIsolatedDb(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nefertum-idx-test-'));
  try {
    fs.copyFileSync(path.join(ROOT, 'db.js'), path.join(tmp, 'db.js'));
    copyDir(path.join(ROOT, 'src'), path.join(tmp, 'src'));
    copyDir(path.join(ROOT, 'data'), path.join(tmp, 'data'));
    fs.mkdirSync(path.join(tmp, 'assets'), { recursive: true });
    const pubCat = path.join(ROOT, 'assets', 'publicCatalog.json');
    if (fs.existsSync(pubCat)) fs.copyFileSync(pubCat, path.join(tmp, 'assets', 'publicCatalog.json'));
    const fragStats = path.join(ROOT, 'assets', 'fragranceStats.js');
    if (fs.existsSync(fragStats)) fs.copyFileSync(fragStats, path.join(tmp, 'assets', 'fragranceStats.js'));

    const isoDb = require(path.join(tmp, 'db.js'));
    const isoCat = require(path.join(tmp, 'src', 'catalogService.js'));
    return fn(isoDb, isoCat);
  } finally {
    for (const k of Object.keys(require.cache)) {
      if (k.startsWith(tmp)) delete require.cache[k];
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test('catalogService buildMergedCatalogItems caches hits and invalidates on overrides, mutations, and reload', () => {
  const sample = catalogService.queryCatalog({ limit: 2 }).items;
  assert.ok(sample.length >= 2);
  const first = sample[0];
  const second = sample[1];

  const overrides = [
    {
      id: first.id,
      sku: first.id,
      name: `${first.name} Cached`,
      range: first.range,
      brand: first.brand,
      status: 'active',
      sellPriceBdt: 9999,
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
  ];

  const m1 = catalogService.buildMergedCatalogItems(overrides, ['A1']);
  const m2 = catalogService.buildMergedCatalogItems(overrides, ['A1']);
  assert.equal(m1, m2, 'identical overrides must hit merged catalog cache');
  assert.equal(m1.find(i => i.id === first.id)?.sellPriceBdt, 9999);

  // Explicit invalidation forces rebuild
  catalogService.invalidateCatalogCache();
  const m3 = catalogService.buildMergedCatalogItems(overrides, ['A1']);
  assert.notEqual(m3, m2, 'invalidateCatalogCache must force rebuild');

  // Different excludeAdditionIds invalidates cache
  const m4 = catalogService.buildMergedCatalogItems(overrides, ['A2']);
  assert.notEqual(m4, m3, 'changed excludeAdditionIds must rebuild');

  // In-place scalar mutation invalidates cache
  overrides[0].sellPriceBdt = 8888;
  const m5 = catalogService.buildMergedCatalogItems(overrides, ['A2']);
  assert.notEqual(m5, m4, 'in-place sellPriceBdt mutation must invalidate cache');
  assert.equal(m5.find(i => i.id === first.id)?.sellPriceBdt, 8888);

  // In-place status archive invalidates cache and updates getCatalogMeta counts
  const metaBefore = catalogService.getCatalogMeta({ dbProducts: overrides, excludeAdditionIds: ['A2'] });
  overrides[0].status = 'archived';
  const metaAfter = catalogService.getCatalogMeta({ dbProducts: overrides, excludeAdditionIds: ['A2'] });
  assert.equal(metaAfter.counts.all, metaBefore.counts.all - 1);

  // Pushing a new override invalidates cache
  overrides[0].status = 'active';
  overrides.push({
    id: second.id,
    sku: second.id,
    name: `${second.name} Second`,
    status: 'active',
    sellPriceBdt: 7777,
    updatedAt: '2026-01-02T00:00:00.000Z'
  });
  const m6 = catalogService.buildMergedCatalogItems(overrides, ['A2']);
  assert.equal(m6.find(i => i.id === second.id)?.sellPriceBdt, 7777);

  // decantPrices object replacement invalidates cache
  overrides[0].decantPrices = { '5ml': 1234 };
  const m7 = catalogService.buildMergedCatalogItems(overrides, ['A2']);
  assert.equal(m7.find(i => i.id === first.id)?.decantPrices?.['5ml'], 1234);

  // loadCatalogs resets derived & merged caches cleanly
  catalogService.loadCatalogs();
  const m8 = catalogService.buildMergedCatalogItems(overrides, ['A2']);
  assert.notEqual(m8, m7, 'loadCatalogs must invalidate merged cache');
});

test('catalogService getCatalogMeta matches individual queryCatalog/brand/accord computations', () => {
  const baseMeta = catalogService.getCatalogMeta();
  const expectedCounts = {
    all: catalogService.queryCatalog({ limit: 1 }).total,
    expressions: catalogService.queryCatalog({ range: 'expressions', limit: 1 }).total,
    atelier: catalogService.queryCatalog({ range: 'atelier', limit: 1 }).total,
    curated: catalogService.queryCatalog({ range: 'curated', limit: 1 }).total,
    bdInspired: catalogService.queryCatalog({ inspiredType: 'bd_inspired', limit: 1 }).total,
    importedClone: catalogService.queryCatalog({ inspiredType: 'imported_clone', limit: 1 }).total,
    authenticOriginal: catalogService.queryCatalog({ inspiredType: 'none', limit: 1 }).total,
    inspiredAll: catalogService.queryCatalog({ inspired: 'yes', limit: 1 }).total
  };
  assert.deepEqual(baseMeta.counts, expectedCounts);
  assert.deepEqual(baseMeta.brands, catalogService.getAllBrands());
  assert.deepEqual(baseMeta.accords, catalogService.getAllAccords());
  assert.deepEqual(baseMeta.accordStats, catalogService.getDetailedAccords());
  assert.deepEqual(catalogService.getDetailedAccords(), catalogService.getAllAccords({ detailed: true }));

  // Verify returned copies do not mutate cache
  baseMeta.brands.push('MUTATED_BRAND');
  baseMeta.accordStats[0].count = -1;
  assert.ok(!catalogService.getAllBrands().includes('MUTATED_BRAND'));
  assert.notEqual(catalogService.getDetailedAccords()[0].count, -1);
});

test('db.js review alias cache invalidation, concierge threads ordering, customer parity, and session eviction', () => {
  withIsolatedDb((isoDb) => {
    const data = isoDb.loadDb();

    // 1. Review alias cache invalidation on direct db.products mutation
    data.products.push({ id: 'CUSTOM-CANON', sku: 'custom-alias-sku', status: 'active', name: 'Canon Test' });
    data.reviews.push({
      id: 'rev_alias_1',
      productId: 'CUSTOM-ALIAS-SKU',
      userId: 'guest',
      authorName: 'Alias Tester',
      rating: 5,
      title: 'Via alias',
      comment: 'Works via cached alias map',
      createdAt: '2026-03-01T10:00:00.000Z'
    });
    const r1 = isoDb.getProductReviews('CUSTOM-CANON');
    assert.equal(r1.totalReviews, 1);
    assert.equal(r1.reviews[0].id, 'rev_alias_1');

    // Mutate alias mapping in place (same array & length) and confirm invalidation
    data.products[data.products.length - 1] = { id: 'CUSTOM-CANON-2', sku: 'custom-alias-sku', status: 'active', name: 'Canon Test 2' };
    assert.equal(isoDb.getProductReviews('CUSTOM-CANON').totalReviews, 0);
    assert.equal(isoDb.getProductReviews('CUSTOM-CANON-2').totalReviews, 1);

    // 2. getConciergeThreads: order-linked lookup, out-of-order timestamps, unread counts, latest-first sort
    data.users.push(
      { id: 'u_t1', name: 'Thread One', email: 't1@example.com', role: 'customer', phone: '01700000001' },
      { id: 'u_t2', name: 'Thread Two', email: 't2@example.com', role: 'customer', phone: '01700000002' }
    );
    data.orders.push({ orderId: 'ORD-T1', id: 'ORD-T1', userId: 'u_t1', status: 'pending', finalTotal: 2000 });
    data.chats = [
      { id: 'm1', orderId: 'ORD-T1', senderRole: 'customer', message: 'later msg', timestamp: '2026-03-02T12:00:00.000Z' },
      { id: 'm2', orderId: 'ORD-T1', senderRole: 'admin', message: 'staff reply', timestamp: '2026-03-02T11:00:00.000Z' },
      { id: 'm3', orderId: 'ORD-T1', senderRole: 'customer', message: 'first msg', timestamp: '2026-03-02T10:00:00.000Z' },
      { id: 'm4', customerId: 'u_t2', senderRole: 'customer', message: 'newer thread', timestamp: '2026-03-03T10:00:00.000Z' }
    ];
    const threads = isoDb.getConciergeThreads('admin');
    assert.equal(threads.length, 2);
    assert.equal(threads[0].customerId, 'u_t2');
    assert.equal(threads[1].customerId, 'u_t1');
    assert.equal(threads[1].customerName, 'Thread One');
    assert.deepEqual(threads[1].messages.map(m => m.id), ['m3', 'm2', 'm1']);
    assert.equal(threads[1].latestMessage, 'later msg');
    assert.equal(threads[1].unreadCount, 1);

    // 3. createCustomer & updateCustomer exact parity with getCustomers (including field clear and phone merge)
    const c1 = isoDb.createCustomer('admin', {
      name: 'Parity One',
      email: 'p1@example.com',
      phone: '01711112222',
      city: 'Dhaka',
      notes: 'initial',
      tags: ['vip', 'vip', 'oud']
    });
    const c1Fresh = isoDb.getCustomers('admin').find(c => c.id === c1.id);
    assert.deepEqual(c1, c1Fresh);

    const c1Updated = isoDb.updateCustomer('admin', c1.id, { notes: 'updated', tags: ['extrait'] });
    const c1UpdatedFresh = isoDb.getCustomers('admin').find(c => c.id === c1.id);
    assert.deepEqual(c1Updated, c1UpdatedFresh);

    // Clear name on registered user-backed customer should preserve underlying user name
    const u1Cust = isoDb.updateCustomer('admin', 'u_t1', { name: '', notes: 'cleared name' });
    const u1CustFresh = isoDb.getCustomers('admin').find(c => c.id === 'u_t1');
    assert.deepEqual(u1Cust, u1CustFresh);
    assert.equal(u1Cust.name, 'Thread One');

    // Cross-record phone collision in createCustomer hits fallback and matches original behavior
    const cPhoneMerge = isoDb.createCustomer('admin', {
      name: 'Merged By Phone',
      email: 'newphone@example.com',
      phone: '01711112222',
      notes: 'phone merge'
    });
    const allAfterMerge = isoDb.getCustomers('admin');
    const cPhoneMergeFresh = allAfterMerge.find(c => c.id === cPhoneMerge.id);
    assert.equal(cPhoneMergeFresh, undefined, 'phone-colliding meta entry merges into existing customer id in getCustomers');
    assert.equal(allAfterMerge.find(c => c.id === c1.id)?.notes, 'phone merge');
    assert.equal(cPhoneMerge.notes, 'phone merge');

    // 4. Session eviction & active cap
    const expiredTs = Date.now() - 3600_000;
    for (let i = 0; i < 2000; i++) {
      data.sessions[`exp_${i}`] = {
        token: `exp_${i}`,
        userId: 'u_t1',
        email: 't1@example.com',
        role: 'customer',
        name: 'Thread One',
        createdAt: expiredTs - 1000,
        expiresAt: expiredTs
      };
    }
    const freshTok = isoDb.createSession({ id: 'u_t1', email: 't1@example.com', role: 'customer', name: 'Thread One' });
    assert.ok(isoDb.getSession(freshTok), 'newly created session must remain valid');
    assert.equal(Object.keys(data.sessions).length, 1, 'all 2,000 expired sessions must be evicted on createSession');

    // Cap active sessions at 1,000 (evict oldest first, keep newest)
    const futureTs = Date.now() + 3600_000;
    for (let i = 0; i < 1050; i++) {
      data.sessions[`act_${i}`] = {
        token: `act_${i}`,
        userId: 'u_t1',
        email: 't1@example.com',
        role: 'customer',
        name: 'Thread One',
        createdAt: Date.now() - 100_000 + i,
        expiresAt: futureTs
      };
    }
    const newestTok = isoDb.createSession({ id: 'u_t1', email: 't1@example.com', role: 'customer', name: 'Thread One' });
    assert.ok(Object.keys(data.sessions).length <= 1000, 'active sessions must be capped at 1000');
    assert.ok(isoDb.getSession(newestTok), 'newest session must never be evicted by cap');
    assert.equal(data.sessions['act_0'], undefined, 'oldest active session must be evicted first');
  });
});
