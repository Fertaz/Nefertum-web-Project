import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  dbGuard,
  startServer
} from './_harness.mjs';
import {
  INVALID_BD_PHONES,
  PAYMENT_FIXTURES,
  XSS_VECTORS,
  CSRF_VECTORS,
  PATH_TRAVERSAL_VECTORS,
  EXPECTED_STATIC_BLOCKED,
  DEMO_ACCOUNTS
} from './_fixtures.mjs';

function ensureSnapshot() {
  if (!dbGuard.snapshotted) {
    dbGuard.snapshot();
  }
}

async function registerCustomer(server, { name, email, phone = '01711223344', password = 'Password@2026' }) {
  const ip = server.nextIp('t2-reg');
  const res = await server.request('POST', '/api/auth/register', {
    ip,
    headers: { Origin: server.baseUrl },
    body: { name, email, phone, password }
  });
  assert.equal(res.status, 201, `Expected 201 registering ${email}, got ${res.status}: ${res.rawText}`);
  const token = res.cookies.nefertum_session;
  const cookie = `nefertum_session=${token}`;
  return {
    ip,
    token,
    cookie,
    user: res.json.user,
    request(method, reqPath, opts = {}) {
      const m = String(method || 'GET').toUpperCase();
      const headers = { ...(opts.headers || {}) };
      if (!headers.Origin && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) {
        headers.Origin = server.baseUrl;
      }
      return server.request(m, reqPath, { ...opts, headers, ip: opts.ip ?? ip, cookie });
    },
    get(p, o) { return this.request('GET', p, o); },
    post(p, body, o) { return this.request('POST', p, { ...o, body }); },
    put(p, body, o) { return this.request('PUT', p, { ...o, body }); },
    del(p, o) { return this.request('DELETE', p, o); }
  };
}

function buildGuestOrderPayload(overrides = {}) {
  return {
    customerName: 'Adversarial Patron',
    phone: '01712345678',
    address: 'House 14, Road 45, Gulshan 2',
    city: 'Gulshan, Dhaka',
    zone: 'inside_dhaka',
    paymentMethod: 'cod',
    items: [{ id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', qty: 1 }],
    ...overrides
  };
}

// ============================================================================
// F5 — Newsletter Subscription (Negative & Boundary)
// ============================================================================
describe('F5 — Newsletter Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F5-T2-01] Invalid emails are rejected with 400 without writing to db.newsletter', async () => {
    const admin = await server.createSessionClient('admin');
    const beforeCount = (await admin.get('/api/admin/newsletter')).json?.subscribers?.length || 0;

    for (const badEmail of ['', 'not-an-email', 'a@b', 'user@', '@domain.com', '   ']) {
      const res = await server.request('POST', '/api/newsletter', {
        ip: server.nextIp('t2-f5'),
        headers: { Origin: server.baseUrl },
        body: { email: badEmail, source: 'footer', consent: true }
      });
      assert.equal(res.status, 400, `Expected 400 for invalid email "${badEmail}", got ${res.status}`);
    }

    const afterCount = (await admin.get('/api/admin/newsletter')).json?.subscribers?.length || 0;
    assert.equal(afterCount, beforeCount);
  });

  it('[F5-T2-02] Oversized email (>254 chars) rejected 400 and XSS source vector is rejected or sanitized', async () => {
    const longEmail = `${'a'.repeat(250)}@example.com`;
    const longRes = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t2-f5'),
      headers: { Origin: server.baseUrl },
      body: { email: longEmail, source: 'footer', consent: true }
    });
    assert.equal(longRes.status, 400);

    const xssRes = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t2-f5'),
      headers: { Origin: server.baseUrl },
      body: { email: 'xss.source@example.com', source: '<script>alert(1)</script>', consent: true }
    });
    if (xssRes.status !== 400) {
      assert.ok(xssRes.status === 200 || xssRes.status === 201);
      const admin = await server.createSessionClient('admin');
      const found = (await admin.get('/api/admin/newsletter')).json.subscribers.find(
        s => s.email === 'xss.source@example.com'
      );
      assert.ok(found);
      assert.equal(String(found.source || '').includes('<script>'), false, 'Raw <script> must not persist in source');
    }
  });

  it('[F5-T2-03] Guest, customer, and worker are denied on GET /api/admin/newsletter', async () => {
    const guestRes = await server.request('GET', '/api/admin/newsletter', { ip: server.nextIp('t2-f5') });
    assert.equal(guestRes.status, 401);

    const cust = await server.createSessionClient('customer');
    assert.equal((await cust.get('/api/admin/newsletter')).status, 403);

    const worker = await server.createSessionClient('worker');
    assert.equal((await worker.get('/api/admin/newsletter')).status, 403);
  });

  it('[F5-T2-04] Cross-origin CSRF POST /api/newsletter is rejected with 403', async () => {
    for (const vec of CSRF_VECTORS) {
      const res = await server.request('POST', '/api/newsletter', {
        ip: server.nextIp('t2-f5'),
        headers: { ...vec.headers },
        body: { email: 'csrf.news@example.com', consent: true }
      });
      assert.equal(res.status, 403, `Expected 403 for ${vec.name}, got ${res.status}`);
    }
  });

  it('[F5-T2-05] POST /api/newsletter rate limit enforces 15/15m and returns 429 with Retry-After on 16th', async () => {
    const rlIp = '10.250.5.1';
    for (let i = 1; i <= 15; i++) {
      const res = await server.request('POST', '/api/newsletter', {
        ip: rlIp,
        headers: { Origin: server.baseUrl },
        body: { email: `rl.news.${i}@example.com`, consent: true }
      });
      assert.ok(res.status === 200 || res.status === 201, `Request ${i} failed unexpectedly: ${res.status}`);
    }

    const blocked = await server.request('POST', '/api/newsletter', {
      ip: rlIp,
      headers: { Origin: server.baseUrl },
      body: { email: 'rl.news.16@example.com', consent: true }
    });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1, 'Expected Retry-After header on 429');

    const otherIp = await server.request('POST', '/api/newsletter', {
      ip: '10.250.5.2',
      headers: { Origin: server.baseUrl },
      body: { email: 'rl.news.other@example.com', consent: true }
    });
    assert.equal(otherIp.status, 201, 'Separate IP must not be affected by exhausted IP bucket');
  });
});

// ============================================================================
// F7 — Atelier Commissions (Negative & Boundary)
// ============================================================================
describe('F7 — Atelier Commissions Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F7-T2-01] Invalid BD phone or missing patronName returns 400', async () => {
    const missingName = await server.request('POST', '/api/commissions', {
      ip: server.nextIp('t2-f7'),
      headers: { Origin: server.baseUrl },
      body: { phone: '01712345678', accordFamily: 'Woody', occasion: 'Wedding' }
    });
    assert.equal(missingName.status, 400);

    for (const badPhone of INVALID_BD_PHONES) {
      const res = await server.request('POST', '/api/commissions', {
        ip: server.nextIp('t2-f7'),
        headers: { Origin: server.baseUrl },
        body: { patronName: 'Bad Phone Patron', phone: badPhone, accordFamily: 'Woody', occasion: 'Gift' }
      });
      assert.equal(res.status, 400, `Expected 400 for phone "${badPhone}", got ${res.status}`);
    }
  });

  it('[F7-T2-02] Inscription exceeding 18 characters is rejected with 400', async () => {
    const res = await server.request('POST', '/api/commissions', {
      ip: server.nextIp('t2-f7'),
      headers: { Origin: server.baseUrl },
      body: {
        patronName: 'Long Inscription Patron',
        phone: '01712345678',
        accordFamily: 'Amber',
        occasion: 'Anniversary',
        inscription: 'A'.repeat(19)
      }
    });
    assert.equal(res.status, 400);
  });

  it('[F7-T2-03] Unauthenticated GET /api/commissions returns 401 and customer PUT /api/admin/commissions/:id returns 403', async () => {
    const unauthGet = await server.request('GET', '/api/commissions', { ip: server.nextIp('t2-f7') });
    assert.equal(unauthGet.status, 401);

    const cust = await server.createSessionClient('customer');
    const created = await cust.post('/api/commissions', {
      patronName: 'Auth Check Patron',
      phone: '01712345678',
      accordFamily: 'Floral',
      occasion: 'Daily'
    });
    assert.equal(created.status, 201);
    const commId = created.json.commission.id;

    const custPut = await cust.put(`/api/admin/commissions/${encodeURIComponent(commId)}`, { status: 'completed' });
    assert.equal(custPut.status, 403);

    const guestPut = await server.request('PUT', `/api/admin/commissions/${encodeURIComponent(commId)}`, {
      ip: server.nextIp('t2-f7'),
      headers: { Origin: server.baseUrl },
      body: { status: 'completed' }
    });
    assert.equal(guestPut.status, 401);
  });

  it('[F7-T2-04] PUT /api/admin/commissions/:id rejects invalid status and unknown commission ID', async () => {
    const admin = await server.createSessionClient('admin');
    const created = await server.request('POST', '/api/commissions', {
      ip: server.nextIp('t2-f7'),
      headers: { Origin: server.baseUrl },
      body: { patronName: 'Status Guard Patron', phone: '01712345678', accordFamily: 'Woody', occasion: 'Gift' }
    });
    const commId = created.json.commission.id;

    for (const badStatus of ['hacked', 'shipped', '', 'pending']) {
      const r = await admin.put(`/api/admin/commissions/${encodeURIComponent(commId)}`, { status: badStatus });
      assert.equal(r.status, 400, `Expected 400 for invalid commission status "${badStatus}", got ${r.status}`);
    }

    const missing = await admin.put('/api/admin/commissions/comm_nonexistent_999', { status: 'consulting' });
    assert.ok(missing.status === 400 || missing.status === 404);
  });

  it('[F7-T2-05] POST /api/commissions rate limit enforces 15/15m and returns 429 with Retry-After on 16th', async () => {
    const rlIp = '10.250.7.1';
    for (let i = 1; i <= 15; i++) {
      const res = await server.request('POST', '/api/commissions', {
        ip: rlIp,
        headers: { Origin: server.baseUrl },
        body: { patronName: `RL Commission ${i}`, phone: '01712345678', accordFamily: 'Woody', occasion: 'Gift' }
      });
      assert.equal(res.status, 201, `Commission ${i} failed unexpectedly: ${res.status}`);
    }

    const blocked = await server.request('POST', '/api/commissions', {
      ip: rlIp,
      headers: { Origin: server.baseUrl },
      body: { patronName: 'RL Commission 16', phone: '01712345678', accordFamily: 'Woody', occasion: 'Gift' }
    });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });
});

// ============================================================================
// F8 — Public Order Tracker & Invoice (Negative & Boundary)
// ============================================================================
describe('F8 — Public Order Tracker & Invoice Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F8-T2-01] Missing orderId or phone query param on GET /api/orders/track returns 400', async () => {
    assert.equal((await server.request('GET', '/api/orders/track', { ip: server.nextIp('t2-f8') })).status, 400);
    assert.equal((await server.request('GET', '/api/orders/track?orderId=NF-DHAKA-123456', { ip: server.nextIp('t2-f8') })).status, 400);
    assert.equal((await server.request('GET', '/api/orders/track?phone=01712345678', { ip: server.nextIp('t2-f8') })).status, 400);
  });

  it('[F8-T2-02] Valid orderId with wrong phone returns 404 identical to nonexistent orderId', async () => {
    const ord = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f8'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ phone: '01712345678' })
    })).json.order;

    const wrongPhone = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(ord.orderId)}&phone=01999999999`,
      { ip: server.nextIp('t2-f8') }
    );
    const missingOrder = await server.request(
      'GET',
      '/api/orders/track?orderId=NF-DHAKA-000000&phone=01999999999',
      { ip: server.nextIp('t2-f8') }
    );
    assert.equal(wrongPhone.status, 404);
    assert.equal(missingOrder.status, 404);
  });

  it('[F8-T2-03] Invoice access without auth/phone returns 401; wrong phone or foreign customer returns 403', async () => {
    const custA = await registerCustomer(server, { name: 'Inv Owner A', email: 'inv.a@example.com', phone: '01711111111' });
    const custB = await registerCustomer(server, { name: 'Inv Foreign B', email: 'inv.b@example.com', phone: '01722222222' });

    const ordA = (await custA.post('/api/orders', buildGuestOrderPayload({ phone: '01711111111' }))).json.order;

    const noAuth = await server.request('GET', `/api/orders/${encodeURIComponent(ordA.orderId)}/invoice`, {
      ip: server.nextIp('t2-f8')
    });
    assert.equal(noAuth.status, 401);

    const wrongPhone = await server.request(
      'GET',
      `/api/orders/${encodeURIComponent(ordA.orderId)}/invoice?phone=01999999999`,
      { ip: server.nextIp('t2-f8') }
    );
    assert.equal(wrongPhone.status, 403);

    const foreign = await custB.get(`/api/orders/${encodeURIComponent(ordA.orderId)}/invoice`);
    assert.equal(foreign.status, 403);
  });

  it('[F8-T2-04] XSS payloads in giftNote render HTML-escaped in invoice with zero raw tag injection', async () => {
    for (const vec of XSS_VECTORS.slice(0, 3)) {
      const ord = (await server.request('POST', '/api/orders', {
        ip: server.nextIp('t2-f8'),
        headers: { Origin: server.baseUrl },
        body: buildGuestOrderPayload({ phone: '01733334444', giftWrap: true, giftNote: vec })
      })).json.order;

      const inv = await server.request(
        'GET',
        `/api/orders/${encodeURIComponent(ord.orderId)}/invoice?phone=01733334444`,
        { ip: server.nextIp('t2-f8') }
      );
      assert.equal(inv.status, 200);
      assert.equal(inv.rawText.includes(vec), false, `Raw XSS vector "${vec}" must not appear in invoice HTML`);
      assert.ok(inv.rawText.includes('&lt;'), 'HTML angle brackets must be escaped');
    }
  });

  it('[F8-T2-05] GET /api/orders/track rate limit enforces 30/15m and returns 429 with Retry-After on 31st', async () => {
    const rlIp = '10.250.8.1';
    for (let i = 1; i <= 30; i++) {
      const res = await server.request(
        'GET',
        '/api/orders/track?orderId=NF-DHAKA-000000&phone=01712345678',
        { ip: rlIp }
      );
      assert.equal(res.status, 404, `Request ${i} should reach lookup (404), got ${res.status}`);
    }

    const blocked = await server.request(
      'GET',
      '/api/orders/track?orderId=NF-DHAKA-000000&phone=01712345678',
      { ip: rlIp }
    );
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });
});

// ============================================================================
// F9 — Checkout, Blends, Combos & Payments (Negative & Boundary)
// ============================================================================
describe('F9 — Checkout, Blends, Combos & Payments Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F9-T2-01] Unknown SKU is rejected with 400 (zero client item.price fallback)', async () => {
    const res = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{ id: 'FAKE-999', name: 'Fake Fragrance', format: '50ml Flacon', price: 10, qty: 1 }]
      })
    });
    assert.equal(res.status, 400);
  });

  it('[F9-T2-02] Multi-oil blend with >3 oils or unknown oil ID returns 400 with zero stock deduction', async () => {
    const worker = await server.createSessionClient('worker');
    const b234 = (await worker.get('/api/products/stock')).json.stock['NAT-234'] ?? 20;

    const fourOils = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{
          id: 'NAT-234-blend',
          blendOilIds: ['NAT-234', 'NAT-235', 'NAT-236', 'NEX-001'],
          format: 'Flacon (50ml)',
          qty: 1
        }]
      })
    });
    assert.equal(fourOils.status, 400);

    const unknownOil = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{
          id: 'NAT-234-blend',
          blendOilIds: ['NAT-234', 'UNKNOWN-OIL-999'],
          format: 'Flacon (50ml)',
          qty: 1
        }]
      })
    });
    assert.equal(unknownOil.status, 400);

    const after234 = (await worker.get('/api/products/stock')).json.stock['NAT-234'] ?? 20;
    assert.equal(after234, b234, 'Rejected blend must not deduct NAT-234 stock');
  });

  it('[F9-T2-03] Invalid or tampered COMBO-DUO and COMBO-TRIO payloads return 400 (no fallback price)', async () => {
    const invalidCombos = [
      { id: 'COMBO-DUO-1', comboType: 'duo', comboIds: ['A1'], isCombo: true, price: 100, qty: 1 },
      { id: 'COMBO-DUO-2', comboType: 'duo', comboIds: ['A1', 'FAKE-999'], isCombo: true, price: 100, qty: 1 },
      { id: 'COMBO-TRIO-1', comboType: 'trio', comboIds: ['A1', 'A2'], isCombo: true, price: 100, qty: 1 },
      { id: 'COMBO-TRIO-2', comboType: 'trio', comboIds: ['A1', 'A2', 'FAKE-999'], isCombo: true, price: 100, qty: 1 }
    ];

    for (const item of invalidCombos) {
      const res = await server.request('POST', '/api/orders', {
        ip: server.nextIp('t2-f9'),
        headers: { Origin: server.baseUrl },
        body: buildGuestOrderPayload({ items: [item] })
      });
      assert.equal(res.status, 400, `Expected 400 for invalid combo ${item.id}: ${res.rawText}`);
    }
  });

  it('[F9-T2-04] bKash and Nagad missing/malformed trxId or senderPhone return 400 and deduct zero stock', async () => {
    const worker = await server.createSessionClient('worker');
    const a1Before = (await worker.get('/api/products/stock')).json.stock.A1;

    for (const [key, payPayload] of Object.entries(PAYMENT_FIXTURES.invalid)) {
      const res = await server.request('POST', '/api/orders', {
        ip: server.nextIp('t2-f9'),
        headers: { Origin: server.baseUrl },
        body: buildGuestOrderPayload({ ...payPayload })
      });
      assert.equal(res.status, 400, `Expected 400 for invalid payment fixture ${key}, got ${res.status}`);
    }

    const a1After = (await worker.get('/api/products/stock')).json.stock.A1;
    assert.equal(a1After, a1Before, 'Rejected wallet orders must deduct zero stock');
  });

  it('[F9-T2-05] Insufficient stock on 2nd oil in blendOilIds returns 400 and leaves 1st oil stock untouched', async () => {
    const worker = await server.createSessionClient('worker');
    const setRes = await worker.put('/api/products/NAT-235/stock', { stock: 1 });
    assert.equal(setRes.status, 200);

    const b234 = (await worker.get('/api/products/stock')).json.stock['NAT-234'] ?? 20;

    const res = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{
          id: 'NAT-234-blend',
          blendOilIds: ['NAT-234', 'NAT-235'],
          format: 'Flacon (50ml)',
          qty: 2
        }]
      })
    });
    assert.equal(res.status, 400);

    const after234 = (await worker.get('/api/products/stock')).json.stock['NAT-234'] ?? 20;
    const after235 = (await worker.get('/api/products/stock')).json.stock['NAT-235'];
    assert.equal(after234, b234, 'First oil stock must remain unchanged on atomic pre-commit failure');
    assert.equal(after235, 1);
  });

  it('[F9-T2-06] POST /api/orders rate limit enforces 20/15m and returns 429 with Retry-After on 21st', async () => {
    const rlIp = '10.250.9.1';
    for (let i = 1; i <= 20; i++) {
      const res = await server.request('POST', '/api/orders', {
        ip: rlIp,
        headers: { Origin: server.baseUrl },
        body: buildGuestOrderPayload({ items: [{ id: 'A4', format: '2ml Discovery Sample', qty: 1 }] })
      });
      assert.equal(res.status, 201, `Order ${i} failed unexpectedly: ${res.status} ${res.rawText}`);
    }

    const blocked = await server.request('POST', '/api/orders', {
      ip: rlIp,
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ items: [{ id: 'A4', format: '2ml Discovery Sample', qty: 1 }] })
    });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });
});

// ============================================================================
// F10 — Patron Auth & Concierge Chat (Negative & Boundary)
// ============================================================================
describe('F10 — Patron Auth & Concierge Chat Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F10-T2-01] Register ignores spoofed role admin and rejects duplicate email or missing fields with 400', async () => {
    const reg = await server.request('POST', '/api/auth/register', {
      ip: server.nextIp('t2-f10'),
      headers: { Origin: server.baseUrl },
      body: {
        name: 'Role Escalation Attempt',
        email: 'escalate@example.com',
        password: 'Password@2026',
        role: 'admin'
      }
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.user.role, 'customer');

    const dup = await server.request('POST', '/api/auth/register', {
      ip: server.nextIp('t2-f10'),
      headers: { Origin: server.baseUrl },
      body: { name: 'Dup', email: 'ESCALATE@example.com', password: 'Password@2026' }
    });
    assert.equal(dup.status, 400);

    const missing = await server.request('POST', '/api/auth/register', {
      ip: server.nextIp('t2-f10'),
      headers: { Origin: server.baseUrl },
      body: { email: 'nopass@example.com' }
    });
    assert.equal(missing.status, 400);
  });

  it('[F10-T2-02] POST /api/auth/login rate limit locks out 6th attempt with 429 + Retry-After per IP', async () => {
    const rlIp = '10.250.10.2';
    for (let i = 1; i <= 5; i++) {
      const res = await server.request('POST', '/api/auth/login', {
        ip: rlIp,
        headers: { Origin: server.baseUrl },
        body: { email: 'customer@nefertum.com.bd', password: 'WrongPassword!' }
      });
      assert.equal(res.status, 401, `Attempt ${i} should return 401`);
    }

    const lockedOut = await server.request('POST', '/api/auth/login', {
      ip: rlIp,
      headers: { Origin: server.baseUrl },
      body: { email: 'customer@nefertum.com.bd', password: 'Customer@2026' }
    });
    assert.equal(lockedOut.status, 429, '6th attempt must be blocked 429 even with valid password');
    assert.ok(Number(lockedOut.headers['retry-after']) >= 1);

    const otherIp = await server.request('POST', '/api/auth/login', {
      ip: '10.250.10.3',
      headers: { Origin: server.baseUrl },
      body: { email: 'customer@nefertum.com.bd', password: 'Customer@2026' }
    });
    assert.equal(otherIp.status, 200, 'Different IP must remain unaffected');
  });

  it('[F10-T2-03] POST /api/auth/register rate limit enforces 10/15m and returns 429 on 11th', async () => {
    const rlIp = '10.250.10.4';
    for (let i = 1; i <= 10; i++) {
      const res = await server.request('POST', '/api/auth/register', {
        ip: rlIp,
        headers: { Origin: server.baseUrl },
        body: {
          name: `RL Reg ${i}`,
          email: `rl.reg.${i}@example.com`,
          password: 'Password@2026'
        }
      });
      assert.equal(res.status, 201, `Registration ${i} failed unexpectedly: ${res.status}`);
    }

    const blocked = await server.request('POST', '/api/auth/register', {
      ip: rlIp,
      headers: { Origin: server.baseUrl },
      body: { name: 'RL Reg 11', email: 'rl.reg.11@example.com', password: 'Password@2026' }
    });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });

  it('[F10-T2-04] Cross-tenant isolation blocks Customer B from Customer A orders and chat threads', async () => {
    const custA = await registerCustomer(server, { name: 'Tenant A', email: 'tenant.a@example.com' });
    const custB = await registerCustomer(server, { name: 'Tenant B', email: 'tenant.b@example.com' });

    const ordA = (await custA.post('/api/orders', buildGuestOrderPayload({ customerName: 'Tenant A' }))).json.order;
    await custA.post('/api/chat', { message: 'Private message from Tenant A' });

    const getOrderB = await custB.get(`/api/orders/${encodeURIComponent(ordA.orderId)}`);
    assert.ok(getOrderB.status === 403 || getOrderB.status === 404);

    const getOrderChatB = await custB.get(`/api/chat/${encodeURIComponent(ordA.orderId)}`);
    assert.ok(getOrderChatB.status === 403 || getOrderChatB.status === 404);

    const postOrderChatB = await custB.post(`/api/chat/${encodeURIComponent(ordA.orderId)}`, {
      message: 'Intrusion message'
    });
    assert.ok(postOrderChatB.status === 403 || postOrderChatB.status === 404);

    const spoofQuery = await custB.get(`/api/chat?customerId=${encodeURIComponent(custA.user.id)}`);
    assert.equal(spoofQuery.status, 200);
    assert.equal(
      (spoofQuery.json.messages || []).some(m => m.message.includes('Private message from Tenant A')),
      false,
      'Customer B must never see Customer A concierge messages'
    );
  });

  it('[F10-T2-05] Concierge chat blocks unauthenticated 401, empty whitespace 400, and 61st message 429', async () => {
    const unauth = await server.request('POST', '/api/chat', {
      ip: server.nextIp('t2-f10'),
      headers: { Origin: server.baseUrl },
      body: { message: 'Hello' }
    });
    assert.equal(unauth.status, 401);

    const cust = await registerCustomer(server, { name: 'Chat RL Patron', email: 'chat.rl@example.com' });
    const emptyMsg = await cust.post('/api/chat', { message: '   \t\n  ' });
    assert.equal(emptyMsg.status, 400);

    const rlIp = '10.250.10.5';
    for (let i = 1; i <= 60; i++) {
      const res = await cust.post('/api/chat', { message: `Concierge ping ${i}` }, { ip: rlIp });
      assert.equal(res.status, 201, `Chat message ${i} failed unexpectedly: ${res.status}`);
    }

    const blocked = await cust.post('/api/chat', { message: 'Concierge ping 61' }, { ip: rlIp });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });
});

// ============================================================================
// F13 — Reviews API (Negative & Boundary)
// ============================================================================
describe('F13 — Reviews API Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F13-T2-01] Unknown productId and fake -blend SKU return 400', async () => {
    for (const badPid of ['NONEXISTENT-999', 'NONEXISTENT-blend', '', '   ']) {
      const res = await server.request('POST', '/api/reviews', {
        ip: server.nextIp('t2-f13'),
        headers: { Origin: server.baseUrl },
        body: { productId: badPid, authorName: 'Test', rating: 5, comment: 'Attempt on unknown SKU.' }
      });
      assert.equal(res.status, 400, `Expected 400 for productId "${badPid}", got ${res.status}`);
    }
  });

  it('[F13-T2-02] Out-of-range/non-integer rating or too-short comment returns 400', async () => {
    for (const badRating of [0, 6, -1, 4.5, 'five', null]) {
      const res = await server.request('POST', '/api/reviews', {
        ip: server.nextIp('t2-f13'),
        headers: { Origin: server.baseUrl },
        body: { productId: 'A1', authorName: 'Rating Tester', rating: badRating, comment: 'Valid length comment.' }
      });
      assert.equal(res.status, 400, `Expected 400 for rating ${String(badRating)}, got ${res.status}`);
    }

    for (const badComment of ['', 'ok', '  ']) {
      const res = await server.request('POST', '/api/reviews', {
        ip: server.nextIp('t2-f13'),
        headers: { Origin: server.baseUrl },
        body: { productId: 'A1', authorName: 'Short Comment', rating: 5, comment: badComment }
      });
      assert.equal(res.status, 400);
    }
  });

  it('[F13-T2-03] Public GET /api/reviews never leaks userId, phone, or email on seeded or new reviews', async () => {
    const cust = await registerCustomer(server, {
      name: 'Privacy Review Patron',
      email: 'priv.rev@example.com',
      phone: '01788990011'
    });
    const post = await cust.post('/api/reviews', {
      productId: 'NCU-0001',
      phone: '01788990011',
      email: 'priv.rev@example.com',
      rating: 5,
      comment: 'Checking PII stripping in public reviews feed.'
    });
    assert.equal(post.status, 201);

    for (const pid of ['A1', 'NCU-0001']) {
      const feed = await server.request('GET', `/api/reviews/${pid}`, { ip: server.nextIp('t2-f13') });
      assert.equal(feed.status, 200);
      for (const rev of feed.json.reviews) {
        assert.equal('userId' in rev, false, `Review ${rev.id} must not expose userId`);
        assert.equal('phone' in rev, false, `Review ${rev.id} must not expose phone`);
        assert.equal('email' in rev, false, `Review ${rev.id} must not expose email`);
      }
    }
  });

  it('[F13-T2-04] RBAC blocks guest/customer/worker from unauthorized review moderation routes', async () => {
    const created = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t2-f13'),
      headers: { Origin: server.baseUrl },
      body: { productId: 'A1', authorName: 'Mod Check', rating: 4, comment: 'Moderation RBAC check.' }
    });
    const revId = created.json.review.id;

    const guestGet = await server.request('GET', '/api/admin/reviews', { ip: server.nextIp('t2-f13') });
    assert.equal(guestGet.status, 401);

    const guestDel = await server.request('DELETE', `/api/admin/reviews/${encodeURIComponent(revId)}`, {
      ip: server.nextIp('t2-f13'),
      headers: { Origin: server.baseUrl }
    });
    assert.equal(guestDel.status, 401);

    const cust = await server.createSessionClient('customer');
    assert.equal((await cust.get('/api/admin/reviews')).status, 403);
    assert.equal((await cust.del(`/api/admin/reviews/${encodeURIComponent(revId)}`)).status, 403);

    const worker = await server.createSessionClient('worker');
    assert.equal((await worker.del(`/api/admin/reviews/${encodeURIComponent(revId)}`)).status, 403);
  });

  it('[F13-T2-05] POST /api/reviews rate limit enforces 25/15m and returns 429 with Retry-After on 26th', async () => {
    const rlIp = '10.250.13.1';
    for (let i = 1; i <= 25; i++) {
      const res = await server.request('POST', '/api/reviews', {
        ip: rlIp,
        headers: { Origin: server.baseUrl },
        body: {
          productId: 'A1',
          authorName: `RL Reviewer ${i}`,
          rating: 5,
          comment: `Rate limit review check number ${i}.`
        }
      });
      assert.equal(res.status, 201, `Review ${i} failed unexpectedly: ${res.status}`);
    }

    const blocked = await server.request('POST', '/api/reviews', {
      ip: rlIp,
      headers: { Origin: server.baseUrl },
      body: { productId: 'A1', authorName: 'RL Reviewer 26', rating: 5, comment: '26th review should 429.' }
    });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });
});

// ============================================================================
// F14 — Admin Portal APIs (Negative & Boundary)
// ============================================================================
describe('F14 — Admin Portal APIs Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F14-T2-01] Customer (403) and guest (401) are denied on all Admin Portal APIs', async () => {
    const cust = await server.createSessionClient('customer');
    const getEndpoints = [
      '/api/products',
      '/api/products/stock',
      '/api/customers',
      '/api/analytics',
      '/api/admin/settings',
      '/api/admin/staff',
      '/api/admin/users'
    ];

    for (const ep of getEndpoints) {
      const g = await server.request('GET', ep, { ip: server.nextIp('t2-f14') });
      assert.equal(g.status, 401, `Expected 401 for guest GET ${ep}, got ${g.status}`);

      const c = await cust.get(ep);
      assert.equal(c.status, 403, `Expected 403 for customer GET ${ep}, got ${c.status}`);
    }

    assert.equal((await cust.put('/api/admin/settings', { storeName: 'Hacked' })).status, 403);
    assert.equal((await cust.put('/api/products/A1/stock', { stock: 999 })).status, 403);
  });

  it('[F14-T2-02] Worker can read products and update stock but is 403 on admin-only catalog/customer/analytics/settings/users', async () => {
    const worker = await server.createSessionClient('worker');

    assert.equal((await worker.get('/api/products')).status, 200);
    assert.equal((await worker.put('/api/products/A1/stock', { stock: 26 })).status, 200);

    assert.equal((await worker.post('/api/products', { id: 'W-FAIL', name: 'Nope', sellPriceBdt: 1000 })).status, 403);
    assert.equal((await worker.del('/api/products/A1')).status, 403);
    assert.equal((await worker.get('/api/customers')).status, 403);
    assert.equal((await worker.get('/api/analytics')).status, 403);
    assert.equal((await worker.get('/api/admin/settings')).status, 403);
    assert.equal((await worker.put('/api/admin/settings', { storeName: 'Nope' })).status, 403);
    assert.equal((await worker.get('/api/admin/users')).status, 403);
  });

  it('[F14-T2-03] PUT /api/products/:id/stock rejects negative resulting stock or non-numeric values with 400', async () => {
    const worker = await server.createSessionClient('worker');

    assert.equal((await worker.put('/api/products/A1/stock', { stock: -1 })).status, 400);
    assert.equal((await worker.put('/api/products/A1/stock', { delta: -999 })).status, 400);
    assert.equal((await worker.put('/api/products/A1/stock', { stock: 'abc' })).status, 400);
    assert.equal((await worker.put('/api/products/A1/stock', {})).status, 400);
  });

  it('[F14-T2-04] POST /api/products validates name/price/duplicate ID and DELETE archives SKU from checkout', async () => {
    const admin = await server.createSessionClient('admin');

    assert.equal((await admin.post('/api/products', { id: 'BAD-1', sellPriceBdt: 1000 })).status, 400);
    assert.equal((await admin.post('/api/products', { id: 'BAD-2', name: 'Zero Price', sellPriceBdt: 0 })).status, 400);
    assert.equal((await admin.post('/api/products', { id: 'BAD-3', name: 'Neg Price', sellPriceBdt: -50 })).status, 400);
    assert.equal((await admin.post('/api/products', { id: 'A1', name: 'Duplicate A1', sellPriceBdt: 2000 })).status, 400);

    const created = await admin.post('/api/products', {
      id: 'NCU-TEMP-DEL',
      name: 'Temporary Archive SKU',
      range: 'curated',
      sellPriceBdt: 3100,
      stock: 5
    });
    assert.ok(created.status === 200 || created.status === 201);

    const delRes = await admin.del('/api/products/NCU-TEMP-DEL');
    assert.equal(delRes.status, 200);

    const orderArchived = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f14'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ items: [{ id: 'NCU-TEMP-DEL', format: '50ml Flacon', price: 3100, qty: 1 }] })
    });
    assert.equal(orderArchived.status, 400, 'Archived custom product must be rejected at checkout');
  });

  it('[F14-T2-05] Cannot demote last remaining admin and GET /api/analytics handles unknown range/channel without 500', async () => {
    const admin = await server.createSessionClient('admin');
    const usersRes = await admin.get('/api/admin/users');
    assert.equal(usersRes.status, 200);
    const adminUser = usersRes.json.users.find(u => u.role === 'admin');
    assert.ok(adminUser);

    const demoteRes = await admin.put(`/api/admin/users/${encodeURIComponent(adminUser.id)}/role`, {
      role: 'worker'
    });
    assert.ok(demoteRes.status === 400 || demoteRes.status === 403);

    const weirdAnalytics = await admin.get('/api/analytics?range=BOGUS&channel=unknown');
    assert.ok(weirdAnalytics.status < 500, `Unexpected 5xx on unknown analytics params: ${weirdAnalytics.status}`);
  });
});

// ============================================================================
// F15 — Admin Ops & Order Status Unification (Negative & Boundary)
// ============================================================================
describe('F15 — Admin Ops & Order Status Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F15-T2-01] Unauthenticated caller (401) and customer (403) are denied on PUT /api/orders/:id/status', async () => {
    const ord = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload()
    })).json.order;

    const unauth = await server.request('PUT', `/api/orders/${encodeURIComponent(ord.orderId)}/status`, {
      ip: server.nextIp('t2-f15'),
      headers: { Origin: server.baseUrl },
      body: { status: 'paid' }
    });
    assert.equal(unauth.status, 401);

    const cust = await server.createSessionClient('customer');
    const custRes = await cust.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: 'paid' });
    assert.equal(custRes.status, 403);
  });

  it('[F15-T2-02] Invalid status strings return 400', async () => {
    const worker = await server.createSessionClient('worker');
    const ord = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload()
    })).json.order;

    for (const badStatus of ['unknown_stage', '', '   ', null]) {
      const res = await worker.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: badStatus });
      assert.equal(res.status, 400, `Expected 400 for status "${String(badStatus)}", got ${res.status}`);
    }
  });

  it('[F15-T2-03] Terminal lock prevents worker from mutating delivered or cancelled orders', async () => {
    const worker = await server.createSessionClient('worker');

    const deliveredOrd = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload()
    })).json.order;
    await worker.put(`/api/orders/${encodeURIComponent(deliveredOrd.orderId)}/status`, { status: 'delivered' });

    const mutateDelivered = await worker.put(`/api/orders/${encodeURIComponent(deliveredOrd.orderId)}/status`, {
      status: 'packed'
    });
    assert.ok(mutateDelivered.status === 400 || mutateDelivered.status === 403);

    const cancelledOrd = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload()
    })).json.order;
    await worker.put(`/api/orders/${encodeURIComponent(cancelledOrd.orderId)}/status`, { status: 'cancelled' });

    const mutateCancelled = await worker.put(`/api/orders/${encodeURIComponent(cancelledOrd.orderId)}/status`, {
      status: 'paid'
    });
    assert.ok(mutateCancelled.status === 400 || mutateCancelled.status === 403);
  });

  it('[F15-T2-04] Idempotent stock restore on cancellation never double-restores stock', async () => {
    const worker = await server.createSessionClient('worker');
    const admin = await server.createSessionClient('admin');

    const stockBefore = (await worker.get('/api/products/stock')).json.stock.A3;
    const ord = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t2-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ items: [{ id: 'A3', format: '50ml Flacon', qty: 3 }] })
    })).json.order;

    assert.equal((await worker.get('/api/products/stock')).json.stock.A3, stockBefore - 3);

    const c1 = await worker.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: 'cancelled' });
    assert.equal(c1.status, 200);
    assert.equal(c1.json.order.stockRestored, true);
    assert.equal((await worker.get('/api/products/stock')).json.stock.A3, stockBefore);

    // Repeat cancellation or admin override must never double-restore stock
    await admin.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: 'cancelled' });
    await admin.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: 'refunded' });
    assert.equal((await worker.get('/api/products/stock')).json.stock.A3, stockBefore);
  });

  it('[F15-T2-05] PUT /api/orders/:id/status on nonexistent orderId returns 404 or 400 cleanly', async () => {
    const worker = await server.createSessionClient('worker');
    const res = await worker.put('/api/orders/NF-DHAKA-000000/status', { status: 'paid' });
    assert.ok(res.status === 404 || res.status === 400);
  });
});

// ============================================================================
// F16 — Security Lockdown (Negative & Boundary)
// ============================================================================
describe('F16 — Security Lockdown Negative & Boundary (Tier 2)', () => {
  let server = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
  });

  after(async () => {
    await server?.stop();
    server = null;
    await dbGuard.restore();
  });

  it('[F16-T2-01] Static allowlist default-denies all non-allowlisted source, config, data, and map paths with 404', async () => {
    for (const p of EXPECTED_STATIC_BLOCKED) {
      const res = await server.request('GET', p);
      assert.equal(res.status, 404, `Expected 404 for blocked path ${p}, got ${res.status}`);
      assert.equal(res.rawText.includes('<!doctype html>'), false, `Blocked path ${p} must not fall back to index.html`);
    }
  });

  it('[F16-T2-02] Path traversal and malformed URI requests return 400/403/404 and keep server healthy', async () => {
    for (const vec of PATH_TRAVERSAL_VECTORS) {
      const res = await server.request('GET', vec);
      assert.ok([400, 403, 404].includes(res.status), `Expected 400/403/404 for ${vec}, got ${res.status}`);
    }
    const health = await server.request('GET', '/api/catalog?limit=1');
    assert.equal(health.status, 200);
  });

  it('[F16-T2-03] Cross-origin CSRF vectors are blocked with 403 on all mutating API endpoints', async () => {
    const cust = await server.createSessionClient('customer');
    const admin = await server.createSessionClient('admin');

    for (const vec of CSRF_VECTORS) {
      const rOrder = await server.request('POST', '/api/orders', {
        ip: server.nextIp('t2-f16'),
        headers: { ...vec.headers },
        body: buildGuestOrderPayload()
      });
      assert.equal(rOrder.status, 403, `POST /api/orders with ${vec.name} must 403`);

      const rLogin = await server.request('POST', '/api/auth/login', {
        ip: server.nextIp('t2-f16'),
        headers: { ...vec.headers },
        body: { email: DEMO_ACCOUNTS.customer.email, password: DEMO_ACCOUNTS.customer.password }
      });
      assert.equal(rLogin.status, 403, `POST /api/auth/login with ${vec.name} must 403`);

      const rProfile = await server.request('PUT', '/api/customer/profile', {
        ip: server.nextIp('t2-f16'),
        headers: { ...vec.headers },
        cookie: cust.cookie,
        body: { name: 'CSRF Spoof' }
      });
      assert.equal(rProfile.status, 403, `PUT /api/customer/profile with ${vec.name} must 403`);

      const rCoupon = await server.request('DELETE', '/api/admin/coupons/DECANT8', {
        ip: server.nextIp('t2-f16'),
        headers: { ...vec.headers },
        cookie: admin.cookie
      });
      assert.equal(rCoupon.status, 403, `DELETE /api/admin/coupons/DECANT8 with ${vec.name} must 403`);
    }
  });

  it('[F16-T2-05] Public catalog endpoints strip costs, costStorePriceBdt, costRegularPriceBdt, and supplier strings', async () => {
    const cust = await server.createSessionClient('customer');

    const listRes = await server.request('GET', '/api/catalog?limit=100');
    assert.equal(listRes.status, 200);
    const listStr = JSON.stringify(listRes.json);
    assert.equal(listStr.includes('costStorePriceBdt'), false);
    assert.equal(listStr.includes('costRegularPriceBdt'), false);
    assert.equal(listStr.includes('"costs"'), false);
    assert.equal(listStr.includes('Farhan'), false);

    const guestSingle = await server.request('GET', '/api/catalog/NCU-0001?internal=true');
    assert.equal(guestSingle.status, 200);
    const gStr = JSON.stringify(guestSingle.json);
    assert.equal(gStr.includes('costStorePriceBdt'), false);
    assert.equal(gStr.includes('costRegularPriceBdt'), false);
    assert.equal(gStr.includes('"costs"'), false);

    const custSingle = await cust.get('/api/catalog/NCU-0001?internal=true');
    assert.equal(custSingle.status, 200);
    const cStr = JSON.stringify(custSingle.json);
    assert.equal(cStr.includes('costStorePriceBdt'), false);
    assert.equal(cStr.includes('costRegularPriceBdt'), false);
    assert.equal(cStr.includes('"costs"'), false);
  });
});

describe('F16 — Production Mode Seed Suppression (Tier 2)', () => {
  let prodServer = null;

  before(async () => {
    ensureSnapshot();
    dbGuard.resetCleanSeed();
    prodServer = await startServer({ nodeEnv: 'production', demoSeed: '0' });
  });

  after(async () => {
    await prodServer?.stop();
    prodServer = null;
    await dbGuard.restore();
  });

  it('[F16-T2-04] Production boot with NEFERTUM_DEMO_SEED=0 rejects all hardcoded demo credentials with 401', async () => {
    for (const [role, creds] of Object.entries(DEMO_ACCOUNTS)) {
      const res = await prodServer.request('POST', '/api/auth/login', {
        ip: prodServer.nextIp('t2-f16'),
        headers: { Origin: prodServer.baseUrl },
        body: { email: creds.email, password: creds.password }
      });
      assert.equal(res.status, 401, `Demo ${role} account must NOT exist in production boot`);
    }
  });
});
