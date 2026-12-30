import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DB_FILE = path.join(ROOT, 'data', 'db.json');

const require = createRequire(import.meta.url);

let dbBackup = null;
let server = null;
let db = null;
let baseUrl = '';
let port = 0;

let adminToken = '';
let workerToken = '';
let customerToken = '';
let customer2Token = '';
let adminUser = null;
let workerUser = null;
let customerUser = null;
let customer2User = null;

function rawRequest(reqPath, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: {
          Host: `127.0.0.1:${port}`,
          ...headers
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const wireBuf = Buffer.concat(chunks);
          const enc = String(res.headers['content-encoding'] || '').toLowerCase();
          let decodedBuf = wireBuf;
          if (enc === 'br') {
            decodedBuf = zlib.brotliDecompressSync(wireBuf);
          } else if (enc === 'gzip') {
            decodedBuf = zlib.gunzipSync(wireBuf);
          }
          const text = decodedBuf.toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch (_) {}
          resolve({
            status: res.statusCode,
            headers: res.headers,
            wireBuf,
            decodedBuf,
            text,
            json
          });
        });
      }
    );
    req.on('error', reject);
    if (body !== null) {
      const payload = typeof body === 'string' ? body : JSON.stringify(body);
      req.setHeader('Content-Type', 'application/json');
      req.setHeader('Content-Length', Buffer.byteLength(payload));
      req.write(payload);
    }
    req.end();
  });
}

function authHeader(token) {
  return { Authorization: `Bearer ${token}` };
}

before(async () => {
  if (fs.existsSync(DB_FILE)) {
    dbBackup = fs.readFileSync(DB_FILE);
  }
  db = require(path.join(ROOT, 'db.js'));
  server = require(path.join(ROOT, 'server.js'));

  const currentDb = db.loadDb();
  adminUser = currentDb.users.find((u) => u.role === 'admin');
  workerUser = currentDb.users.find((u) => u.role === 'worker');
  customerUser = currentDb.users.find((u) => u.role === 'customer');
  assert.ok(adminUser && workerUser && customerUser, 'Bootstrap users must exist');

  adminToken = db.createSession(adminUser);
  workerToken = db.createSession(workerUser);
  customerToken = db.createSession(customerUser);

  // Register a second distinct customer to verify customer-to-customer isolation
  customer2User = db.registerUser({
    name: 'Second Cache Test Patron',
    email: `cache-cust2-${Date.now()}@example.com`,
    phone: '01799001122',
    password: 'StrongPassword!123'
  });
  customer2Token = db.createSession(customer2User);

  // Seed enough commissions so pagination and compression (>1KB) are exercised thoroughly
  for (let i = 0; i < 32; i++) {
    db.createCommission(i % 2 === 0 ? customerUser.id : customer2User.id, {
      patronName: `Patron Commission ${i}`,
      email: `comm${i}@example.com`,
      phone: `0171200${String(i).padStart(4, '0')}`,
      accordFamily: 'Oud & Ambergris',
      occasion: `Atelier Bespoke Study ${i}`,
      inscription: `NEF-${String(i).padStart(3, '0')}`,
      notes: `Custom accord brief #${i}: aged blue lotus, smoked frankincense, Mysore sandalwood and ambergris resin.`
    });
  }

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (server && server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (dbBackup !== null) {
    fs.writeFileSync(DB_FILE, dbBackup);
  }
});

test('negotiateDynamicCacheEncoding honors br, gzip, identity, q-values, and tie-breaks', () => {
  const neg = server.negotiateDynamicCacheEncoding;
  assert.equal(typeof neg, 'function');
  assert.equal(neg(undefined), 'identity');
  assert.equal(neg(''), 'identity');
  assert.equal(neg('identity'), 'identity');
  assert.equal(neg('deflate'), 'identity');
  assert.equal(neg('gzip'), 'gzip');
  assert.equal(neg('br'), 'br');
  assert.equal(neg('gzip, deflate, br'), 'br');
  assert.equal(neg('gzip;q=1.0, br;q=0.5'), 'gzip');
  assert.equal(neg('gzip;q=0.8, br;q=0.8'), 'br');
  assert.equal(neg('br;q=0, gzip;q=0.9'), 'gzip');
  assert.equal(neg('br;q=0, gzip;q=0'), 'identity');
  assert.equal(neg('br;q=invalid, gzip;q=0.4'), 'gzip');
  assert.equal(neg('*'), 'identity');
});

test('Auth runs strictly BEFORE cache (401/403 never served from warm cache)', async () => {
  // Warm all 4 authenticated dynamic routes as admin
  for (const route of ['/api/orders', '/api/customers', '/api/chat/threads', '/api/commissions']) {
    const warm = await rawRequest(route, { headers: authHeader(adminToken) });
    assert.equal(warm.status, 200, `${route} warm should be 200`);
    assert.equal(warm.headers['vary'], 'Accept-Encoding');
    assert.equal(warm.headers['cache-control'], 'no-store');
  }

  // Unauthenticated requests MUST get 401
  for (const route of ['/api/orders', '/api/customers', '/api/chat/threads', '/api/commissions']) {
    const res = await rawRequest(route);
    assert.equal(res.status, 401, `${route} without auth must return 401`);
    assert.equal(res.headers['content-encoding'], undefined);
  }

  // Customer MUST get 403 on admin/staff-only routes
  const custCustomers = await rawRequest('/api/customers', { headers: authHeader(customerToken) });
  assert.equal(custCustomers.status, 403);
  const custThreads = await rawRequest('/api/chat/threads', { headers: authHeader(customerToken) });
  assert.equal(custThreads.status, 403);

  // Worker MUST get 403 on admin-only /api/customers even when cache is warm
  const workerCustomers = await rawRequest('/api/customers', { headers: authHeader(workerToken) });
  assert.equal(workerCustomers.status, 403);
});

test('Role isolation: customer never receives cached staff/admin payloads', async () => {
  // Ensure staff cache is warm with data belonging to customer2
  const cust2Order = db.createOrder(customer2User.id, {
    customerName: 'Secret Patron Order',
    phone: '01799001122',
    address: 'Road 12, Banani',
    city: 'Banani, Dhaka',
    zone: 'inside_dhaka',
    paymentMethod: 'cod',
    items: [{ id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', qty: 1, price: 2450 }]
  });

  const adminOrders = await rawRequest('/api/orders', { headers: authHeader(adminToken) });
  assert.equal(adminOrders.status, 200);
  assert.ok(adminOrders.json.orders.some((o) => o.orderId === cust2Order.orderId));

  // Customer 1 must NOT receive customer 2's order even though staff cache is warm
  const beforeBypass = server.getDynamicCacheStats().bypasses;
  const cust1Orders = await rawRequest('/api/orders', { headers: authHeader(customerToken) });
  assert.equal(cust1Orders.status, 200);
  assert.ok(cust1Orders.json.orders.every((o) => o.userId === customerUser.id));
  assert.ok(!cust1Orders.json.orders.some((o) => o.orderId === cust2Order.orderId));
  assert.equal(server.getDynamicCacheStats().bypasses, beforeBypass + 1);

  // Same for /api/commissions
  const adminComms = await rawRequest('/api/commissions', { headers: authHeader(adminToken) });
  assert.equal(adminComms.status, 200);
  assert.ok(adminComms.json.commissions.some((c) => c.userId === customer2User.id));

  const cust1Comms = await rawRequest('/api/commissions', { headers: authHeader(customerToken) });
  assert.equal(cust1Comms.status, 200);
  assert.ok(cust1Comms.json.commissions.length > 0);
  assert.ok(cust1Comms.json.commissions.every((c) => c.userId === customerUser.id));

  // Worker can read warm staff cache safely on /api/orders, /api/chat/threads, /api/commissions
  const hitsBefore = server.getDynamicCacheStats().hits;
  const workerOrders = await rawRequest('/api/orders', { headers: authHeader(workerToken) });
  assert.equal(workerOrders.status, 200);
  assert.equal(workerOrders.text, adminOrders.text);
  const workerComms = await rawRequest('/api/commissions', { headers: authHeader(workerToken) });
  assert.equal(workerComms.status, 200);
  assert.equal(workerComms.text, adminComms.text);
  assert.ok(server.getDynamicCacheStats().hits >= hitsBefore + 2);
});

test('Compression buffers (br, gzip, identity) return exact Content-Length and valid payloads', async () => {
  const idRes = await rawRequest('/api/commissions', {
    headers: { ...authHeader(adminToken), 'Accept-Encoding': 'identity' }
  });
  const gzRes = await rawRequest('/api/commissions', {
    headers: { ...authHeader(adminToken), 'Accept-Encoding': 'gzip' }
  });
  const brRes = await rawRequest('/api/commissions', {
    headers: { ...authHeader(adminToken), 'Accept-Encoding': 'br' }
  });

  assert.equal(idRes.status, 200);
  assert.equal(gzRes.status, 200);
  assert.equal(brRes.status, 200);

  assert.equal(idRes.headers['content-encoding'], undefined);
  assert.equal(gzRes.headers['content-encoding'], 'gzip');
  assert.equal(brRes.headers['content-encoding'], 'br');

  assert.equal(Number(idRes.headers['content-length']), idRes.wireBuf.length);
  assert.equal(Number(gzRes.headers['content-length']), gzRes.wireBuf.length);
  assert.equal(Number(brRes.headers['content-length']), brRes.wireBuf.length);

  assert.equal(idRes.headers['vary'], 'Accept-Encoding');
  assert.equal(gzRes.headers['vary'], 'Accept-Encoding');
  assert.equal(brRes.headers['vary'], 'Accept-Encoding');
  assert.equal(idRes.headers['cache-control'], 'no-store');
  assert.equal(gzRes.headers['cache-control'], 'no-store');
  assert.equal(brRes.headers['cache-control'], 'no-store');

  assert.ok(brRes.wireBuf.length < idRes.wireBuf.length, 'brotli should shrink >1KB JSON');
  assert.ok(gzRes.wireBuf.length < idRes.wireBuf.length, 'gzip should shrink >1KB JSON');
  assert.equal(gzRes.text, idRes.text);
  assert.equal(brRes.text, idRes.text);
});

test('Live DB mutations immediately invalidate all 5 cached routes', async () => {
  // 1. Orders
  const ordersWarm = await rawRequest('/api/orders', { headers: authHeader(adminToken) });
  assert.equal(ordersWarm.status, 200);
  const newOrder = db.createOrder(customerUser.id, {
    customerName: 'Invalidation Check Patron',
    phone: '01712345678',
    address: 'House 1, Road 2',
    city: 'Gulshan 2, Dhaka',
    zone: 'inside_dhaka',
    paymentMethod: 'cod',
    items: [{ id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', qty: 1, price: 2450 }]
  });
  const ordersAfter = await rawRequest('/api/orders', { headers: authHeader(adminToken) });
  assert.ok(ordersAfter.json.orders.some((o) => o.orderId === newOrder.orderId));

  // Status update also invalidates immediately
  db.updateOrderStatus(newOrder.orderId, 'paid', 'admin');
  const ordersAfterStatus = await rawRequest('/api/orders', { headers: authHeader(adminToken) });
  const matchedOrder = ordersAfterStatus.json.orders.find((o) => o.orderId === newOrder.orderId);
  assert.equal(matchedOrder.status, 'paid');

  // 2. Customers
  const custWarm = await rawRequest('/api/customers', { headers: authHeader(adminToken) });
  assert.equal(custWarm.status, 200);
  const uniqueEmail = `cust-inval-${Date.now()}@example.com`;
  const createdCust = db.createCustomer('admin', {
    name: 'Invalidation Customer',
    email: uniqueEmail,
    phone: '01755667788',
    city: 'Dhaka'
  });
  const custAfter = await rawRequest('/api/customers', { headers: authHeader(adminToken) });
  assert.ok(custAfter.json.customers.some((c) => c.email === uniqueEmail));
  db.updateCustomer('admin', createdCust.id, { notes: 'Updated VIP Note' });
  const custAfterUpd = await rawRequest('/api/customers', { headers: authHeader(adminToken) });
  assert.equal(custAfterUpd.json.customers.find((c) => c.email === uniqueEmail).notes, 'Updated VIP Note');

  // 3. Chat threads
  const threadsWarm = await rawRequest('/api/chat/threads', { headers: authHeader(adminToken) });
  assert.equal(threadsWarm.status, 200);
  const chatMarker = `MSG_INVALIDATION_${Date.now()}`;
  db.addChatMessage({
    customerId: customerUser.id,
    senderId: customerUser.id,
    senderName: customerUser.name,
    senderRole: 'customer',
    message: chatMarker
  });
  const threadsAfter = await rawRequest('/api/chat/threads', { headers: authHeader(adminToken) });
  assert.ok(threadsAfter.text.includes(chatMarker));

  // 4. Reviews
  const revWarm = await rawRequest('/api/reviews/A1');
  assert.equal(revWarm.status, 200);
  const revTitle = `RevInval_${Date.now()}`;
  const addedRev = db.addProductReview({
    productId: 'A1',
    userId: customerUser.id,
    authorName: customerUser.name,
    rating: 5,
    title: revTitle,
    comment: 'Testing instant epoch invalidation for cached product reviews.'
  });
  const revAfterAdd = await rawRequest('/api/reviews/A1');
  assert.ok(revAfterAdd.json.reviews.some((r) => r.title === revTitle));
  db.deleteReview(adminUser.id, addedRev.review.id);
  const revAfterDel = await rawRequest('/api/reviews/A1');
  assert.ok(!revAfterDel.json.reviews.some((r) => r.title === revTitle));

  // 5. Commissions (both default and paginated cache)
  const commWarm = await rawRequest('/api/commissions', { headers: authHeader(adminToken) });
  const commPagedWarm = await rawRequest('/api/commissions?limit=5', { headers: authHeader(adminToken) });
  assert.equal(commWarm.status, 200);
  assert.equal(commPagedWarm.status, 200);
  const commOccasion = `BespokeInval_${Date.now()}`;
  const newComm = db.createCommission(customerUser.id, {
    patronName: 'Epoch Test',
    email: 'epoch@example.com',
    phone: '01788990011',
    accordFamily: 'Blue Lotus Extrait',
    occasion: commOccasion,
    notes: 'Testing cache invalidation on createCommission.'
  });
  const commAfter = await rawRequest('/api/commissions', { headers: authHeader(adminToken) });
  const commPagedAfter = await rawRequest('/api/commissions?limit=5', { headers: authHeader(adminToken) });
  assert.ok(commAfter.json.commissions.some((c) => c.occasion === commOccasion));
  assert.ok(commPagedAfter.json.commissions.some((c) => c.occasion === commOccasion));

  db.updateCommissionStatus(newComm.id, 'consulting', 'admin');
  const commAfterStatus = await rawRequest('/api/commissions?limit=5', { headers: authHeader(adminToken) });
  assert.equal(commAfterStatus.json.commissions.find((c) => c.id === newComm.id).status, 'consulting');
});

test('Unrecognized query params bypass cache cleanly (safe composition with PR #11/#42)', async () => {
  // Warm base entries
  await rawRequest('/api/orders', { headers: authHeader(adminToken) });
  await rawRequest('/api/customers', { headers: authHeader(adminToken) });
  await rawRequest('/api/chat/threads', { headers: authHeader(adminToken) });
  await rawRequest('/api/reviews/A1');
  await rawRequest('/api/commissions', { headers: authHeader(adminToken) });

  const queries = [
    ['/api/orders?foo=bar', authHeader(adminToken)],
    ['/api/orders?since=2026-01-01T00:00:00Z', authHeader(adminToken)],
    ['/api/customers?summary=1', authHeader(adminToken)],
    ['/api/chat/threads?metaOnly=1', authHeader(adminToken)],
    ['/api/reviews/A1?limit=2', {}],
    ['/api/commissions?foo=bar', authHeader(adminToken)],
    ['/api/commissions?limit=5&metaOnly=1', authHeader(adminToken)],
    ['/api/commissions?limit=5&limit=10', authHeader(adminToken)]
  ];

  const beforeStats = server.getDynamicCacheStats();
  for (const [reqPath, hdrs] of queries) {
    const res = await rawRequest(reqPath, { headers: hdrs });
    assert.equal(res.status, 200, `${reqPath} should return 200`);
  }
  const afterStats = server.getDynamicCacheStats();
  assert.equal(afterStats.bypasses, beforeStats.bypasses + queries.length);
  assert.equal(afterStats.hits, beforeStats.hits, 'Unrecognized query params must never produce cache hits');
});

test('Bounded LRU caps: 500 nonexistent reviews <= 128 without evicting core routes; paged commissions <= 64', async () => {
  // Warm core routes first
  await rawRequest('/api/orders', { headers: authHeader(adminToken) });
  await rawRequest('/api/customers', { headers: authHeader(adminToken) });
  await rawRequest('/api/chat/threads', { headers: authHeader(adminToken) });
  await rawRequest('/api/commissions', { headers: authHeader(adminToken) });

  const coreBefore = server.getDynamicCacheStats().coreSize;
  assert.equal(coreBefore, 4);

  // Hit 500 nonexistent review IDs
  for (let i = 0; i < 500; i++) {
    const res = await rawRequest(`/api/reviews/nonexistent-${i}`);
    assert.equal(res.status, 200);
    assert.equal(res.json.totalReviews, 0);
  }
  const afterReviews = server.getDynamicCacheStats();
  assert.ok(afterReviews.reviewsSize <= 128, `reviewsSize ${afterReviews.reviewsSize} exceeded 128`);
  assert.equal(afterReviews.reviewsSize, 128);
  assert.equal(afterReviews.coreSize, 4, 'Review flood must never evict core staff caches');
  assert.ok(afterReviews.evictions >= 372);

  // Hit 100 distinct parameterized /api/commissions queries
  for (let i = 0; i < 100; i++) {
    const res = await rawRequest(`/api/commissions?limit=${(i % 20) + 1}&offset=${i}`, {
      headers: authHeader(adminToken)
    });
    assert.equal(res.status, 200);
  }
  const afterComms = server.getDynamicCacheStats();
  assert.ok(
    afterComms.commissionsPagedSize <= 64,
    `commissionsPagedSize ${afterComms.commissionsPagedSize} exceeded 64`
  );
  assert.equal(afterComms.commissionsPagedSize, 64);
  assert.equal(afterComms.coreSize, 4);
});

test('GET /api/commissions default parity vs opt-in ?limit= & ?offset= and invalid params', async () => {
  const fullRes = await rawRequest('/api/commissions', { headers: authHeader(adminToken) });
  assert.equal(fullRes.status, 200);
  assert.deepEqual(Object.keys(fullRes.json).sort(), ['commissions', 'ok']);
  const allComms = fullRes.json.commissions;
  assert.ok(allComms.length >= 30);

  // Default response stays identical to DB order & shape
  const dbComms = db.getCommissions(adminUser.id, 'admin');
  assert.equal(fullRes.text, JSON.stringify({ ok: true, commissions: dbComms }));

  // ?limit=10
  const l10 = await rawRequest('/api/commissions?limit=10', { headers: authHeader(adminToken) });
  assert.equal(l10.status, 200);
  assert.equal(l10.json.commissions.length, 10);
  assert.deepEqual(l10.json.commissions, allComms.slice(0, 10));
  assert.deepEqual(l10.json.pagination, {
    page: 1,
    limit: 10,
    offset: 0,
    total: allComms.length,
    totalPages: Math.ceil(allComms.length / 10),
    hasMore: allComms.length > 10
  });

  // ?limit=10&offset=10
  const l10o10 = await rawRequest('/api/commissions?limit=10&offset=10', { headers: authHeader(adminToken) });
  assert.equal(l10o10.status, 200);
  assert.deepEqual(l10o10.json.commissions, allComms.slice(10, 20));
  assert.equal(l10o10.json.pagination.page, 2);
  assert.equal(l10o10.json.pagination.offset, 10);

  // ?offset=5 (default limit 50)
  const o5 = await rawRequest('/api/commissions?offset=5', { headers: authHeader(adminToken) });
  assert.equal(o5.status, 200);
  assert.equal(o5.json.pagination.limit, 50);
  assert.equal(o5.json.pagination.offset, 5);
  assert.deepEqual(o5.json.commissions, allComms.slice(5, 55));

  // Clamping: limit=0 -> 1, limit=99999 -> 500
  const l0 = await rawRequest('/api/commissions?limit=0', { headers: authHeader(adminToken) });
  assert.equal(l0.status, 200);
  assert.equal(l0.json.pagination.limit, 1);
  assert.equal(l0.json.commissions.length, 1);

  const lMax = await rawRequest('/api/commissions?limit=99999', { headers: authHeader(adminToken) });
  assert.equal(lMax.status, 200);
  assert.equal(lMax.json.pagination.limit, 500);

  // Invalid params fall back safely without polluting paged cache
  const statsBeforeInvalid = server.getDynamicCacheStats();
  const lNeg = await rawRequest('/api/commissions?limit=-5&offset=-10', { headers: authHeader(adminToken) });
  assert.equal(lNeg.status, 200);
  assert.equal(lNeg.json.pagination.limit, 1);
  assert.equal(lNeg.json.pagination.offset, 0);

  const lNaN = await rawRequest('/api/commissions?limit=abc&offset=xyz', { headers: authHeader(adminToken) });
  assert.equal(lNaN.status, 200);
  assert.equal(lNaN.json.pagination.limit, 50);
  assert.equal(lNaN.json.pagination.offset, 0);
  assert.equal(lNaN.json.commissions.length, Math.min(50, allComms.length));

  const statsAfterInvalid = server.getDynamicCacheStats();
  assert.equal(statsAfterInvalid.bypasses, statsBeforeInvalid.bypasses + 2);

  // Customer pagination also works without touching shared staff cache
  const custPaged = await rawRequest('/api/commissions?limit=3&offset=2', { headers: authHeader(customerToken) });
  assert.equal(custPaged.status, 200);
  assert.ok(custPaged.json.commissions.every((c) => c.userId === customerUser.id));
  assert.equal(custPaged.json.pagination.limit, 3);
  assert.equal(custPaged.json.pagination.offset, 2);
});
