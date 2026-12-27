import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const REAL_DB_FILE = path.resolve(ROOT, 'data', 'db.json');
const REAL_DB_TMP = path.resolve(ROOT, 'data', 'db.json.tmp');

function httpGet(port, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: urlPath,
      method: 'GET',
      headers
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = body ? JSON.parse(body) : null;
        } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, body, bytes: Buffer.byteLength(body), json });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function createFixtureDb(outPath) {
  const baseTime = Date.parse('2026-10-01T10:00:00.000Z');
  const now = Date.now();
  const users = [
    { id: 'u_admin', name: 'Atelier Admin', email: 'admin@test.local', phone: '01700000001', role: 'admin', addresses: {}, createdAt: new Date(baseTime).toISOString(), salt: 'a'.repeat(32), iterations: 1000, passwordHash: 'b'.repeat(64) },
    { id: 'u_worker', name: 'Atelier Worker', email: 'worker@test.local', phone: '01700000002', role: 'worker', addresses: {}, createdAt: new Date(baseTime).toISOString(), salt: 'a'.repeat(32), iterations: 1000, passwordHash: 'b'.repeat(64) },
    { id: 'u_c1', name: 'Amina Rahman', email: 'amina@test.local', phone: '01711111111', role: 'customer', addresses: { insideDhaka: { city: 'Dhaka' } }, createdAt: new Date(baseTime).toISOString(), salt: 'a'.repeat(32), iterations: 1000, passwordHash: 'b'.repeat(64) },
    { id: 'u_c2', name: 'Karim Ahmed', email: 'karim@test.local', phone: '01722222222', role: 'customer', addresses: { outsideDhaka: { city: 'Sylhet' } }, createdAt: new Date(baseTime).toISOString(), salt: 'a'.repeat(32), iterations: 1000, passwordHash: 'b'.repeat(64) },
    { id: 'u_c3', name: 'Nadia Islam', email: 'nadia@test.local', phone: '01733333333', role: 'customer', addresses: { insideDhaka: { city: 'Dhaka' } }, createdAt: new Date(baseTime).toISOString(), salt: 'a'.repeat(32), iterations: 1000, passwordHash: 'b'.repeat(64) }
  ];

  const orders = [];
  for (let i = 0; i < 6; i++) {
    const owner = i < 2 ? users[2] : (i < 4 ? users[3] : users[4]);
    orders.push({
      id: `ord_${i}`,
      orderId: `NF-TEST-${100 + i}`,
      userId: owner.id,
      customerName: owner.name,
      phone: owner.phone,
      address: `Road ${i + 1}`,
      city: i % 2 === 0 ? 'Dhaka' : 'Sylhet',
      zone: i % 2 === 0 ? 'inside_dhaka' : 'outside_dhaka',
      deliveryCost: 70,
      subtotal: 2500,
      discount: 0,
      finalTotal: 2570,
      paymentMethod: i % 2 === 0 ? 'cod' : 'bkash',
      items: [{ id: 'A1', name: 'Lotus Oud', qty: 1, price: 2500 }],
      status: i % 2 === 0 ? 'pending' : 'delivered',
      placedAt: new Date(baseTime + i * 60_000).toISOString()
    });
  }

  // 3 threads: u_c1 (20 msgs, newest t+20m), u_c2 (20 msgs, t+10m), u_c3 (20 msgs, t+5m)
  const chats = [];
  const threadConfigs = [
    { user: users[2], baseOffsetMin: 0 },   // latest = baseTime + 19 min
    { user: users[3], baseOffsetMin: 20 },  // latest = baseTime + 39 min
    { user: users[4], baseOffsetMin: 40 }   // latest = baseTime + 59 min
  ];
  for (const cfg of threadConfigs) {
    for (let m = 0; m < 20; m++) {
      const isCust = m >= 18 || m % 2 === 0; // last 2 msgs from customer => unreadCount = 2
      chats.push({
        id: `msg_${cfg.user.id}_${m}`,
        customerId: cfg.user.id,
        orderId: `NF-TEST-${cfg.user.id}`,
        userId: isCust ? cfg.user.id : 'u_admin',
        senderId: isCust ? cfg.user.id : 'u_admin',
        senderName: isCust ? cfg.user.name : 'Atelier Admin',
        senderRole: isCust ? 'customer' : 'admin',
        message: `Concierge message #${m} for ${cfg.user.name} `.repeat(3),
        timestamp: new Date(baseTime + (cfg.baseOffsetMin + m) * 60_000).toISOString()
      });
    }
  }

  const reviews = [];
  for (let i = 0; i < 8; i++) {
    reviews.push({
      id: `rev_${i}`,
      productId: `A${(i % 3) + 1}`,
      userId: users[2 + (i % 3)].id,
      authorName: i === 0 ? 'UniqueReviewerXYZ' : `Patron ${i}`,
      customerName: i === 0 ? 'UniqueReviewerXYZ' : `Patron ${i}`,
      city: 'Dhaka',
      format: '50ml',
      formatPurchased: '50ml',
      rating: 5,
      title: `Review ${i}`,
      comment: `Lovely fragrance note ${i}`,
      body: `Lovely fragrance note ${i}`,
      verifiedPurchase: true,
      createdAt: new Date(baseTime + i * 60_000).toISOString()
    });
  }

  const sessions = {
    tok_admin: { token: 'tok_admin', userId: 'u_admin', role: 'admin', name: 'Atelier Admin', email: 'admin@test.local', createdAt: now, expiresAt: now + 3600_000 },
    tok_worker: { token: 'tok_worker', userId: 'u_worker', role: 'worker', name: 'Atelier Worker', email: 'worker@test.local', createdAt: now, expiresAt: now + 3600_000 },
    tok_cust1: { token: 'tok_cust1', userId: 'u_c1', role: 'customer', name: 'Amina Rahman', email: 'amina@test.local', createdAt: now, expiresAt: now + 3600_000 }
  };

  fs.writeFileSync(outPath, JSON.stringify({
    users,
    sessions,
    orders,
    chats,
    reviews,
    products: [],
    stock: {},
    newsletter: [],
    customerMeta: {},
    coupons: {},
    settings: {}
  }), 'utf8');

  return {
    tAfterC1: new Date(baseTime + 19 * 60_000).toISOString(),
    tAfterC2: new Date(baseTime + 39 * 60_000).toISOString(),
    tAfterAll: new Date(baseTime + 59 * 60_000).toISOString()
  };
}

async function withFixtureServer(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-optin-test-'));
  const dbPath = path.join(tmpDir, 'fixture-db.json');
  const dbTmpPath = dbPath + '.tmp';
  const meta = createFixtureDb(dbPath);

  const origExists = fs.existsSync.bind(fs);
  const origRead = fs.readFileSync.bind(fs);
  const origWrite = fs.writeFileSync.bind(fs);
  const origRename = fs.renameSync.bind(fs);

  const mapPath = p => {
    const resolved = path.resolve(String(p));
    if (resolved === REAL_DB_FILE) return dbPath;
    if (resolved === REAL_DB_TMP) return dbTmpPath;
    return p;
  };

  fs.existsSync = p => origExists(mapPath(p));
  fs.readFileSync = (p, opts) => origRead(mapPath(p), opts);
  fs.writeFileSync = (p, data, opts) => origWrite(mapPath(p), data, opts);
  fs.renameSync = (a, b) => origRename(mapPath(a), mapPath(b));

  const origDemoSeed = process.env.NEFERTUM_DEMO_SEED;
  process.env.NEFERTUM_DEMO_SEED = '0';

  const require = createRequire(import.meta.url);
  for (const k of Object.keys(require.cache)) {
    if (k.startsWith(ROOT)) delete require.cache[k];
  }
  const server = require(path.join(ROOT, 'server.js'));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    await fn({ port, meta });
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (origDemoSeed === undefined) delete process.env.NEFERTUM_DEMO_SEED;
    else process.env.NEFERTUM_DEMO_SEED = origDemoSeed;
    fs.existsSync = origExists;
    fs.readFileSync = origRead;
    fs.writeFileSync = origWrite;
    fs.renameSync = origRename;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const adminAuth = { Authorization: 'Bearer tok_admin' };
const workerAuth = { Authorization: 'Bearer tok_worker' };
const custAuth = { Authorization: 'Bearer tok_cust1' };

test('opt-in pagination preserves exact backward-compatible responses when params omitted', async () => {
  await withFixtureServer(async ({ port }) => {
    const orders = await httpGet(port, '/api/orders', adminAuth);
    assert.equal(orders.status, 200);
    assert.deepEqual(Object.keys(orders.json).sort(), ['ok', 'orders']);
    assert.equal(orders.json.orders.length, 6);

    const products = await httpGet(port, '/api/products', adminAuth);
    assert.equal(products.status, 200);
    assert.deepEqual(Object.keys(products.json).sort(), ['ok', 'products']);
    assert.ok(products.json.products.length > 500);

    const threads = await httpGet(port, '/api/chat/threads', adminAuth);
    assert.equal(threads.status, 200);
    assert.deepEqual(Object.keys(threads.json).sort(), ['ok', 'threads']);
    assert.equal(threads.json.threads.length, 3);
    assert.equal(threads.json.threads[0].messages.length, 20);

    const chats = await httpGet(port, '/api/admin/chats', adminAuth);
    assert.equal(chats.status, 200);
    assert.deepEqual(Object.keys(chats.json).sort(), ['chats']);
    assert.equal(chats.json.chats.length, 60);

    const reviews = await httpGet(port, '/api/admin/reviews', adminAuth);
    assert.equal(reviews.status, 200);
    assert.deepEqual(Object.keys(reviews.json).sort(), ['ok', 'reviews']);
    assert.equal(reviews.json.reviews.length, 8);

    const customers = await httpGet(port, '/api/customers', adminAuth);
    assert.equal(customers.status, 200);
    assert.deepEqual(Object.keys(customers.json).sort(), ['customers', 'ok']);
    assert.equal(customers.json.customers.length, 3);

    const users = await httpGet(port, '/api/admin/users', adminAuth);
    assert.equal(users.status, 200);
    assert.deepEqual(Object.keys(users.json).sort(), ['users']);
    assert.equal(users.json.users.length, 5);
  });
});

test('opt-in pagination slices results and clamps bounds safely on all 7 endpoints', async () => {
  await withFixtureServer(async ({ port }) => {
    const p1 = await httpGet(port, '/api/orders?limit=2&page=1', adminAuth);
    assert.equal(p1.status, 200);
    assert.equal(p1.json.orders.length, 2);
    assert.deepEqual(p1.json.pagination, { page: 1, limit: 2, total: 6, totalPages: 3, hasMore: true });

    const p3 = await httpGet(port, '/api/orders?limit=2&page=3', adminAuth);
    assert.equal(p3.json.orders.length, 2);
    assert.equal(p3.json.pagination.hasMore, false);

    const overPage = await httpGet(port, '/api/orders?limit=2&page=99', adminAuth);
    assert.equal(overPage.json.orders.length, 0);
    assert.equal(overPage.json.pagination.hasMore, false);

    const clampLow = await httpGet(port, '/api/orders?limit=0&page=0', adminAuth);
    assert.equal(clampLow.json.pagination.limit, 1);
    assert.equal(clampLow.json.pagination.page, 1);
    assert.equal(clampLow.json.orders.length, 1);

    const clampNeg = await httpGet(port, '/api/admin/reviews?limit=-5&page=-2', adminAuth);
    assert.equal(clampNeg.json.pagination.limit, 1);
    assert.equal(clampNeg.json.pagination.page, 1);
    assert.equal(clampNeg.json.reviews.length, 1);

    const clampHigh = await httpGet(port, '/api/products?limit=9999&page=1', adminAuth);
    assert.equal(clampHigh.json.pagination.limit, 500);
    assert.equal(clampHigh.json.products.length, 500);
    assert.equal(clampHigh.json.pagination.hasMore, true);

    const prodPage = await httpGet(port, '/api/products?limit=25&page=1', adminAuth);
    assert.equal(prodPage.json.products.length, 25);
    assert.ok(prodPage.bytes < 100_000, `Expected <100KB paginated products, got ${prodPage.bytes}`);

    const badNums = await httpGet(port, '/api/admin/users?limit=abc&page=xyz', adminAuth);
    assert.equal(badNums.json.pagination.limit, 50);
    assert.equal(badNums.json.pagination.page, 1);
    assert.equal(badNums.json.users.length, 5);

    const custPage = await httpGet(port, '/api/customers?limit=2&page=2', adminAuth);
    assert.equal(custPage.json.customers.length, 1);
    assert.deepEqual(custPage.json.pagination, { page: 2, limit: 2, total: 3, totalPages: 2, hasMore: false });

    const chatPage = await httpGet(port, '/api/admin/chats?limit=10&page=1', adminAuth);
    assert.equal(chatPage.json.chats.length, 10);
    assert.equal(chatPage.json.pagination.total, 60);
    assert.equal(chatPage.json.pagination.totalPages, 6);
  });
});

test('summary=1 reduces thread and admin chat payloads and omits full message arrays', async () => {
  await withFixtureServer(async ({ port }) => {
    const fullThreads = await httpGet(port, '/api/chat/threads', adminAuth);
    const sumThreads = await httpGet(port, '/api/chat/threads?summary=1', adminAuth);
    assert.equal(sumThreads.status, 200);
    assert.equal(sumThreads.json.threads.length, 3);
    assert.ok(sumThreads.headers.etag, 'Expected ETag on summary=1');
    for (const t of sumThreads.json.threads) {
      assert.equal(t.messageCount, 20);
      assert.equal(t.unreadCount, 2);
      assert.ok(t.lastMessage && typeof t.lastMessage.message === 'string');
      assert.equal(t.messages, undefined);
    }
    assert.ok(sumThreads.bytes < fullThreads.bytes / 5, `Expected >5x smaller summary (${sumThreads.bytes} vs ${fullThreads.bytes})`);

    const sumRes304 = await httpGet(port, '/api/chat/threads?summary=1', {
      ...adminAuth,
      'If-None-Match': sumThreads.headers.etag
    });
    assert.equal(sumRes304.status, 304);
    assert.equal(sumRes304.bytes, 0);
    assert.equal(sumRes304.headers['cache-control'], 'no-store');

    const sumChats = await httpGet(port, '/api/admin/chats?summary=1&limit=2&page=1', adminAuth);
    assert.equal(sumChats.status, 200);
    assert.equal(sumChats.json.summary, true);
    assert.equal(sumChats.json.chats.length, 2);
    assert.deepEqual(sumChats.json.pagination, { page: 1, limit: 2, total: 3, totalPages: 2, hasMore: true });
    assert.equal(sumChats.json.chats[0].messageCount, 20);
    assert.equal(sumChats.json.chats[0].unreadCount, 2);
    assert.ok(sumChats.json.chats[0].lastMessage);
    assert.equal(sumChats.json.chats[0].messages, undefined);
  });
});

test('since=<ISO> filters threads, returns tiny unchanged payload, rejects invalid dates, and supports 304', async () => {
  await withFixtureServer(async ({ port, meta }) => {
    const partial = await httpGet(port, `/api/chat/threads?since=${encodeURIComponent(meta.tAfterC2)}&summary=1`, adminAuth);
    assert.equal(partial.status, 200);
    assert.equal(partial.json.unchanged, false);
    assert.equal(partial.json.threads.length, 1);
    assert.equal(partial.json.threads[0].customerId, 'u_c3');

    const idle = await httpGet(port, `/api/chat/threads?since=${encodeURIComponent(meta.tAfterAll)}`, adminAuth);
    assert.equal(idle.status, 200);
    assert.equal(idle.json.unchanged, true);
    assert.deepEqual(idle.json.threads, []);
    assert.ok(idle.bytes < 120, `Expected tiny idle payload (<120B), got ${idle.bytes}: ${idle.body}`);
    assert.ok(idle.headers.etag, 'Expected ETag on since= response');

    const idle304 = await httpGet(port, `/api/chat/threads?since=${encodeURIComponent(meta.tAfterAll)}`, {
      ...adminAuth,
      'If-None-Match': idle.headers.etag
    });
    assert.equal(idle304.status, 304);
    assert.equal(idle304.bytes, 0);

    const invalid = await httpGet(port, '/api/chat/threads?since=not-a-timestamp', adminAuth);
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.ok, false);
  });
});

test('q= filters cleanly across all 7 endpoints', async () => {
  await withFixtureServer(async ({ port }) => {
    const orders = await httpGet(port, '/api/orders?q=karim&limit=10&page=1', adminAuth);
    assert.equal(orders.json.orders.length, 2);
    assert.equal(orders.json.pagination.total, 2);

    const products = await httpGet(port, '/api/products?q=oud&limit=10&page=1', adminAuth);
    assert.ok(products.json.products.length > 0 && products.json.products.length <= 10);

    const threads = await httpGet(port, '/api/chat/threads?q=nadia&summary=1', adminAuth);
    assert.equal(threads.json.threads.length, 1);
    assert.equal(threads.json.threads[0].customerId, 'u_c3');

    const chats = await httpGet(port, '/api/admin/chats?q=nadia&summary=1', adminAuth);
    assert.equal(chats.json.chats.length, 1);
    assert.equal(chats.json.chats[0].customerId, 'u_c3');

    const reviews = await httpGet(port, '/api/admin/reviews?q=uniquereviewerxyz', adminAuth);
    assert.equal(reviews.json.reviews.length, 1);

    const customers = await httpGet(port, '/api/customers?q=sylhet', adminAuth);
    assert.equal(customers.json.customers.length, 1);
    assert.equal(customers.json.customers[0].id, 'u_c2');

    const users = await httpGet(port, '/api/admin/users?q=amina', adminAuth);
    assert.equal(users.json.users.length, 1);
    assert.equal(users.json.users[0].id, 'u_c1');
  });
});

test('auth and role guards are strictly enforced with opt-in query params', async () => {
  await withFixtureServer(async ({ port }) => {
    const staffOnly = [
      '/api/chat/threads?summary=1&limit=5',
      '/api/admin/chats?summary=1&limit=5',
      '/api/products?limit=5&page=1',
      '/api/admin/reviews?limit=5&page=1'
    ];
    for (const url of staffOnly) {
      assert.equal((await httpGet(port, url)).status, 401, `Unauth 401 expected for ${url}`);
      assert.equal((await httpGet(port, url, custAuth)).status, 403, `Customer 403 expected for ${url}`);
    }

    const adminOnly = [
      '/api/admin/users?limit=5&page=1',
      '/api/customers?limit=5&page=1'
    ];
    for (const url of adminOnly) {
      assert.equal((await httpGet(port, url)).status, 401, `Unauth 401 expected for ${url}`);
      assert.equal((await httpGet(port, url, custAuth)).status, 403, `Customer 403 expected for ${url}`);
      assert.equal((await httpGet(port, url, workerAuth)).status, 403, `Worker 403 expected for ${url}`);
    }

    // Customer /api/orders?q=karim MUST NOT leak Karim's orders
    const custLeak = await httpGet(port, '/api/orders?q=karim&limit=500&page=1', custAuth);
    assert.equal(custLeak.status, 200);
    assert.equal(custLeak.json.orders.length, 0);

    const custOwn = await httpGet(port, '/api/orders?limit=1&page=1', custAuth);
    assert.equal(custOwn.status, 200);
    assert.equal(custOwn.json.orders.length, 1);
    assert.equal(custOwn.json.pagination.total, 2);
    assert.equal(custOwn.json.orders[0].userId, 'u_c1');
  });
});
