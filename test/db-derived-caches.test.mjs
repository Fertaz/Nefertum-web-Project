import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { formatBDT } from '../src/data/pricingConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

function createIsolatedDbContext() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-derived-cache-test-'));
  fs.copyFileSync(path.join(ROOT, 'db.js'), path.join(tmp, 'db.js'));
  copyDirRecursive(path.join(ROOT, 'src'), path.join(tmp, 'src'));
  fs.mkdirSync(path.join(tmp, 'assets'), { recursive: true });
  const pubCat = path.join(ROOT, 'assets', 'publicCatalog.json');
  if (fs.existsSync(pubCat)) {
    fs.copyFileSync(pubCat, path.join(tmp, 'assets', 'publicCatalog.json'));
  }
  fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'data', 'db.json'), path.join(tmp, 'data', 'db.json'));

  const require = createRequire(import.meta.url);
  const dbPath = path.join(tmp, 'db.js');
  const db = require(dbPath);
  return {
    tmp,
    db,
    cleanup() {
      try {
        delete require.cache[require.resolve(dbPath)];
      } catch (_) {}
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  };
}

test('formatBDT matches toLocaleString("en-IN") parity across normal and edge cases', () => {
  const samples = [
    0.4, 0.5, 1, 9, 42, 250, 999, 1000, 1234, 2450, 10000, 99999, 100000,
    123456, 1234567, 12345678, 98765432.6, '3450', '150000.2'
  ];
  for (const val of samples) {
    const expected = `৳${Math.round(Number(val)).toLocaleString('en-IN')}`;
    assert.strictEqual(formatBDT(val), expected, `Mismatch for value=${val}`);
  }

  assert.strictEqual(formatBDT(125.5, { perMl: true }), '৳125.50/ml');
  assert.strictEqual(formatBDT(null), 'Price TBA');
  assert.strictEqual(formatBDT(undefined), 'Price TBA');
  assert.strictEqual(formatBDT(''), 'Price TBA');
  assert.strictEqual(formatBDT(0), 'Price TBA');
  assert.strictEqual(formatBDT(-500), 'Price TBA');
  assert.strictEqual(formatBDT(NaN), 'Price TBA');
  assert.strictEqual(formatBDT(Infinity), 'Price TBA');
  assert.strictEqual(formatBDT(null, { fallback: 'N/A' }), 'N/A');
});

test('getProductReviews cache hits, mutation safety, invalidation, and proto-key safety', () => {
  const ctx = createIsolatedDbContext();
  try {
    const { db } = ctx;
    const loaded = db.loadDb();
    const admin = loaded.users.find(u => u.role === 'admin');
    assert.ok(admin, 'Expected bootstrap admin user');

    const first = db.getProductReviews('A1');
    const second = db.getProductReviews('a1');
    assert.strictEqual(first.productId, 'A1');
    assert.strictEqual(second.productId, 'A1');
    assert.strictEqual(first.totalReviews, second.totalReviews);
    assert.strictEqual(first.averageRating, second.averageRating);
    assert.deepStrictEqual(first.reviews, second.reviews);
    for (const r of first.reviews) {
      assert.strictEqual('userId' in r, false, 'Public review must strip userId');
    }

    // Mutation safety: mutating returned summary/breakdown/reviews must not corrupt cache
    const origCount = first.totalReviews;
    const origFive = first.ratingBreakdown['5'];
    const origFirstTitle = first.reviews[0].title;
    first.ratingBreakdown['5'] = 9999;
    first.distribution['5'] = 8888;
    first.reviews[0].title = 'CORRUPTED';
    first.reviews.push({ id: 'fake' });

    const afterMutate = db.getProductReviews('A1');
    assert.strictEqual(afterMutate.totalReviews, origCount);
    assert.strictEqual(afterMutate.reviews.length, origCount);
    assert.strictEqual(afterMutate.ratingBreakdown['5'], origFive);
    assert.strictEqual(afterMutate.distribution['5'], origFive);
    assert.strictEqual(afterMutate.reviews[0].title, origFirstTitle);

    // Invalidates on addProductReview
    const added = db.addProductReview({
      productId: 'A1',
      userId: 'guest',
      authorName: 'Cache Test Patron',
      rating: 4,
      title: 'Fresh review',
      comment: 'Verifying review index cache invalidation works immediately.'
    });
    const afterAdd = db.getProductReviews('A1');
    assert.strictEqual(afterAdd.totalReviews, origCount + 1);
    assert.ok(afterAdd.reviews.some(r => r.id === added.review.id));

    // Invalidates on deleteReview
    db.deleteReview(admin.id, added.review.id);
    const afterDelete = db.getProductReviews('A1');
    assert.strictEqual(afterDelete.totalReviews, origCount);
    assert.ok(!afterDelete.reviews.some(r => r.id === added.review.id));

    // Invalidates on direct array mutation bypassing helper
    loaded.reviews.push({
      id: 'rev_direct_bypass',
      productId: 'A1',
      userId: 'guest',
      authorName: 'Direct Bypass',
      rating: 2,
      title: 'Direct push',
      comment: 'Pushed directly to loaded.reviews',
      createdAt: new Date().toISOString()
    });
    const afterDirect = db.getProductReviews('A1');
    assert.strictEqual(afterDirect.totalReviews, origCount + 1);
    assert.ok(afterDirect.reviews.some(r => r.id === 'rev_direct_bypass'));

    // Invalidates on product override mutation
    const customSku = 'ZZCACHE1';
    db.createAdminProduct('admin', {
      id: customSku,
      name: 'Cache Override Scent',
      range: 'atelier',
      price: 2500,
      stock: 10
    });
    loaded.reviews.push({
      id: 'rev_override_sku',
      productId: customSku.toLowerCase(),
      userId: 'guest',
      authorName: 'Override Tester',
      rating: 5,
      title: 'Override',
      comment: 'Checks product override cache invalidation',
      createdAt: new Date().toISOString()
    });
    const overrideRes = db.getProductReviews(customSku);
    assert.strictEqual(overrideRes.totalReviews, 1);

    // Unknown SKU and reserved keys
    const miss = db.getProductReviews('NON_EXISTENT_CACHE_SKU');
    assert.strictEqual(miss.totalReviews, 0);
    assert.deepStrictEqual(miss.reviews, []);
    for (const bad of ['__proto__', 'constructor', 'prototype']) {
      const res = db.getProductReviews(bad);
      assert.strictEqual(res.totalReviews, 0);
    }
    assert.strictEqual(({}).polluted, undefined);
  } finally {
    ctx.cleanup();
  }
});

test('getAnalytics cache hits, key separation, mutation safety, order invalidation, and day rollover', () => {
  const ctx = createIsolatedDbContext();
  const realDateNow = Date.now;
  try {
    const { db } = ctx;
    const loaded = db.loadDb();

    assert.throws(() => db.getAnalytics('customer'), /Unauthorized/);

    const a12First = db.getAnalytics('admin', { range: '12M', channel: 'all' });
    const a12Second = db.getAnalytics('admin', { range: '12M', channel: 'all' });
    assert.deepStrictEqual(a12First, a12Second);

    const a7 = db.getAnalytics('admin', { range: '7D', channel: 'all' });
    assert.strictEqual(a7.range, '7D');
    assert.strictEqual(a12First.range, '12M');

    // Mutation safety
    const origRevenue = a12First.totalRevenue;
    const origOrders = a12First.totalOrders;
    const origW0 = a12First.weekdayHistogram[0];
    const origH0 = a12First.hourHistogram[0];
    a12First.kpis.revenue = -1;
    if (a12First.series[0]) a12First.series[0].revenue = -1;
    if (a12First.channels[0]) a12First.channels[0].revenue = -1;
    if (a12First.topProducts[0]) a12First.topProducts[0].revenue = -1;
    a12First.weekdayHistogram[0] = 9999;
    a12First.hourHistogram[0] = 9999;

    const a12AfterMutate = db.getAnalytics('admin', { range: '12M', channel: 'all' });
    assert.strictEqual(a12AfterMutate.totalRevenue, origRevenue);
    assert.strictEqual(a12AfterMutate.totalOrders, origOrders);
    assert.strictEqual(a12AfterMutate.weekdayHistogram[0], origW0);
    assert.strictEqual(a12AfterMutate.hourHistogram[0], origH0);

    // Invalidates on createOrder
    const newOrder = db.createOrder('guest', {
      customerName: 'Analytics Patron',
      email: 'analytics-cache@example.com',
      phone: '01712345679',
      city: 'Dhaka',
      address: 'House 10, Gulshan 2',
      paymentMethod: 'cod',
      items: [{ id: 'A1', name: 'Lotus Sacré', qty: 1, format: 'flacon50' }]
    });
    const afterOrder = db.getAnalytics('admin', { range: '12M', channel: 'all' });
    assert.strictEqual(afterOrder.totalOrders, origOrders + 1);
    assert.ok(afterOrder.totalRevenue > origRevenue);

    // Invalidates on updateOrderStatus (cancelled)
    const cancelledBefore = afterOrder.cancelledOrders;
    db.updateOrderStatus(newOrder.orderId, 'cancelled', 'admin');
    const afterCancel = db.getAnalytics('admin', { range: '12M', channel: 'all' });
    assert.strictEqual(afterCancel.totalOrders, origOrders);
    assert.strictEqual(afterCancel.cancelledOrders, cancelledBefore + 1);

    // Invalidates on direct array push
    loaded.orders.push({
      orderId: 'NF-DIRECT-CACHE',
      userId: 'guest',
      customerName: 'Direct Order',
      email: 'direct@example.com',
      phone: '01712000099',
      channel: 'store',
      paymentMethod: 'cod',
      status: 'delivered',
      items: [{ id: 'A1', qty: 1, price: 2000 }],
      finalTotal: 2000,
      placedAt: new Date(realDateNow()).toISOString()
    });
    const afterDirect = db.getAnalytics('admin', { range: '12M', channel: 'all' });
    assert.strictEqual(afterDirect.totalOrders, origOrders + 1);
    assert.strictEqual(afterDirect.totalRevenue, origRevenue + 2000);

    // Day-rollover invalidation: advancing Date.now() by 400 days drops old orders from 12M window
    const futureMs = realDateNow() + 400 * 24 * 60 * 60 * 1000;
    Date.now = () => futureMs;
    const afterRollover = db.getAnalytics('admin', { range: '12M', channel: 'all' });
    assert.strictEqual(afterRollover.totalOrders, 0);
    assert.strictEqual(afterRollover.totalRevenue, 0);
  } finally {
    Date.now = realDateNow;
    ctx.cleanup();
  }
});

test('getCustomers cache hits, mutation safety, and invalidation across all contributing mutations', () => {
  const ctx = createIsolatedDbContext();
  try {
    const { db } = ctx;
    const loaded = db.loadDb();
    assert.throws(() => db.getCustomers('customer'), /Unauthorized/);

    const initial = db.getCustomers('admin');
    assert.ok(initial.length >= 1);

    // Mutation safety
    const origLen = initial.length;
    const origName = initial[0].name;
    const origTags = initial[0].tags.slice();
    initial[0].name = 'CORRUPTED NAME';
    initial[0].tags.push('CORRUPTED_TAG');
    initial.push({ id: 'fake_cust' });

    const afterMutate = db.getCustomers('admin');
    assert.strictEqual(afterMutate.length, origLen);
    assert.strictEqual(afterMutate[0].name, origName);
    assert.deepStrictEqual(afterMutate[0].tags, origTags);

    // registerUser invalidation
    const newUser = db.registerUser({
      name: 'Cache New Patron',
      email: 'cache-new@example.com',
      phone: '01711112222',
      password: 'StrongPass#2026'
    });
    let list = db.getCustomers('admin');
    assert.ok(list.some(c => c.email === 'cache-new@example.com'));

    // updateUserProfile invalidation
    db.updateUserProfile(newUser.id, { name: 'Cache Renamed Patron' });
    list = db.getCustomers('admin');
    assert.strictEqual(list.find(c => c.id === newUser.id).name, 'Cache Renamed Patron');

    // subscribeNewsletter invalidation
    db.subscribeNewsletter('news-cache@example.com');
    list = db.getCustomers('admin');
    const nl = list.find(c => c.email === 'news-cache@example.com');
    assert.ok(nl && nl.subscribed === true);

    // createCustomer / updateCustomer (customerMeta) invalidation
    const createdCust = db.createCustomer('admin', {
      name: 'Meta Patron',
      email: 'meta-cache@example.com',
      phone: '01733334444',
      notes: 'Initial note',
      tags: ['vip']
    });
    list = db.getCustomers('admin');
    assert.strictEqual(list.find(c => c.id === createdCust.id).notes, 'Initial note');

    db.updateCustomer('admin', createdCust.id, { notes: 'Updated note', tags: ['vip', 'gold'] });
    list = db.getCustomers('admin');
    const updatedCust = list.find(c => c.id === createdCust.id);
    assert.strictEqual(updatedCust.notes, 'Updated note');
    assert.deepStrictEqual(updatedCust.tags, ['vip', 'gold']);

    // Direct customerMeta mutation bypassing helper (key count guard)
    loaded.customerMeta.direct_meta_cust = {
      id: 'direct_meta_cust',
      name: 'Direct Meta',
      email: 'direct-meta@example.com',
      notes: 'bypass',
      tags: []
    };
    list = db.getCustomers('admin');
    assert.ok(list.some(c => c.email === 'direct-meta@example.com'));

    // createOrder + updateOrderStatus invalidation for customer spend/count
    const ord = db.createOrder(newUser.id, {
      customerName: 'Cache Renamed Patron',
      email: 'cache-new@example.com',
      phone: '01711112222',
      city: 'Dhaka',
      address: 'Road 1, Banani',
      paymentMethod: 'cod',
      items: [{ id: 'A1', name: 'Lotus Sacré', qty: 1, format: 'flacon50' }]
    });
    list = db.getCustomers('admin');
    const patronAfterOrd = list.find(c => c.id === newUser.id);
    assert.strictEqual(patronAfterOrd.ordersCount, 1);
    assert.ok(patronAfterOrd.totalSpent > 0);

    db.updateOrderStatus(ord.orderId, 'cancelled', 'admin');
    list = db.getCustomers('admin');
    const patronAfterCancel = list.find(c => c.id === newUser.id);
    assert.strictEqual(patronAfterCancel.ordersCount, 1);
    assert.strictEqual(patronAfterCancel.totalSpent, 0);

    // updateUserRole invalidation (demote customer to worker removes from customer list)
    const admin = loaded.users.find(u => u.role === 'admin');
    db.updateUserRole(admin.id, newUser.id, 'worker');
    list = db.getCustomers('admin');
    assert.ok(!list.some(c => c.id === newUser.id && c.source === 'registered'));
  } finally {
    ctx.cleanup();
  }
});

test('external data/db.json modification is observed cleanly on reload', () => {
  const ctx = createIsolatedDbContext();
  try {
    const dbFile = path.join(ctx.tmp, 'data', 'db.json');
    const data = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
    data.reviews.push({
      id: 'rev_external_disk',
      productId: 'A2',
      userId: 'guest',
      authorName: 'External Reload',
      rating: 5,
      title: 'From Disk',
      comment: 'Written directly to db.json',
      createdAt: new Date().toISOString()
    });
    data.orders.push({
      orderId: 'NF-EXTERNAL-DISK',
      userId: 'guest',
      customerName: 'External Buyer',
      email: 'external-buyer@example.com',
      phone: '01755556666',
      channel: 'online',
      paymentMethod: 'cod',
      status: 'delivered',
      items: [{ id: 'A2', qty: 1, price: 3000 }],
      finalTotal: 3000,
      placedAt: new Date().toISOString()
    });
    fs.writeFileSync(dbFile, JSON.stringify(data));

    const script = `
      const db = require(${JSON.stringify(path.join(ctx.tmp, 'db.js'))});
      const r = db.getProductReviews('A2');
      const a = db.getAnalytics('admin', { range: '12M', channel: 'all' });
      const c = db.getCustomers('admin');
      console.log(JSON.stringify({
        hasExtReview: r.reviews.some(x => x.id === 'rev_external_disk'),
        hasExtOrder: a.topProducts.some(p => p.id === 'A2'),
        hasExtCustomer: c.some(x => x.email === 'external-buyer@example.com')
      }));
    `;
    const out = execFileSync(process.execPath, ['-e', script], { encoding: 'utf8' });
    const lines = out.trim().split(/\r?\n/);
    const parsed = JSON.parse(lines[lines.length - 1]);
    assert.strictEqual(parsed.hasExtReview, true);
    assert.strictEqual(parsed.hasExtOrder, true);
    assert.strictEqual(parsed.hasExtCustomer, true);
  } finally {
    ctx.cleanup();
  }
});
