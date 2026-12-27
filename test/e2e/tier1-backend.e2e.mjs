import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ROOT,
  DB_FILE,
  dbGuard,
  startServer
} from './_harness.mjs';
import {
  PAYMENT_FIXTURES,
  CANONICAL_ORDER_STATUSES,
  LEGACY_STATUS_ALIASES,
  EXPECTED_STATIC_ALLOWED
} from './_fixtures.mjs';

function ensureSnapshot() {
  if (!dbGuard.snapshotted) {
    dbGuard.snapshot();
  }
}

async function registerCustomer(server, { name, email, phone = '01711223344', password = 'Password@2026' }) {
  const ip = server.nextIp('t1-reg');
  const res = await server.request('POST', '/api/auth/register', {
    ip,
    headers: { Origin: server.baseUrl },
    body: { name, email, phone, password }
  });
  assert.equal(res.status, 201, `Expected 201 registering ${email}, got ${res.status}: ${res.rawText}`);
  const token = res.cookies.nefertum_session;
  assert.ok(token, 'Expected nefertum_session cookie on register');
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
    put(p, body, o) { return this.request('PUT', p, { ...o, body }); }
  };
}

function buildGuestOrderPayload(overrides = {}) {
  return {
    customerName: 'Samira Rahman',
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
// F5 — Newsletter Subscription Persistence
// ============================================================================
describe('F5 — Newsletter Subscription Persistence (Tier 1)', () => {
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

  it('[F5-T1-01] POST /api/newsletter subscribes valid email with consent timestamp and persists', async () => {
    const res = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t1-f5'),
      headers: { Origin: server.baseUrl },
      body: { email: 'patron.one@example.com', source: 'footer', consent: true }
    });
    assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
    assert.equal(res.json?.ok, true);

    const admin = await server.createSessionClient('admin');
    const listRes = await admin.get('/api/admin/newsletter');
    assert.equal(listRes.status, 200);
    const sub = (listRes.json?.subscribers || []).find(s => s.email === 'patron.one@example.com');
    assert.ok(sub, 'Subscribed email must appear in GET /api/admin/newsletter');
    assert.equal(sub.source, 'footer');
    assert.ok(sub.consentedAt && !Number.isNaN(Date.parse(sub.consentedAt)), 'consentedAt must be valid ISO date');
    assert.ok(sub.createdAt && !Number.isNaN(Date.parse(sub.createdAt)), 'createdAt must be valid ISO date');
  });

  it('[F5-T1-02] POST /api/newsletter normalizes whitespace and casing of email', async () => {
    const res = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t1-f5'),
      headers: { Origin: server.baseUrl },
      body: { email: '  PATRON.Case@Example.COM  ', source: 'editorial', consent: true }
    });
    assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
    assert.equal(res.json?.ok, true);

    const admin = await server.createSessionClient('admin');
    const listRes = await admin.get('/api/admin/newsletter');
    assert.equal(listRes.status, 200);
    const matches = (listRes.json?.subscribers || []).filter(s => s.email === 'patron.case@example.com');
    assert.equal(matches.length, 1, 'Normalized lowercase trimmed email must be stored');
  });

  it('[F5-T1-03] Re-submitting an existing normalized email returns 200 alreadySubscribed without duplicate', async () => {
    const first = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t1-f5'),
      headers: { Origin: server.baseUrl },
      body: { email: 'patron.dup@example.com', source: 'footer', consent: true }
    });
    assert.equal(first.status, 201);

    const second = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t1-f5'),
      headers: { Origin: server.baseUrl },
      body: { email: '  PATRON.Dup@Example.COM ', source: 'footer', consent: true }
    });
    assert.equal(second.status, 200, `Expected 200 on duplicate email, got ${second.status}: ${second.rawText}`);
    assert.equal(second.json?.ok, true);
    assert.equal(second.json?.alreadySubscribed, true);

    const admin = await server.createSessionClient('admin');
    const listRes = await admin.get('/api/admin/newsletter');
    const count = (listRes.json?.subscribers || []).filter(s => s.email === 'patron.dup@example.com').length;
    assert.equal(count, 1, 'Duplicate submission must not create a second subscriber record');
  });

  it('[F5-T1-04] GET /api/admin/newsletter returns persisted subscribers for admin', async () => {
    const admin = await server.createSessionClient('admin');
    const res = await admin.get('/api/admin/newsletter');
    assert.equal(res.status, 200);
    assert.equal(res.json?.ok, true);
    assert.ok(Array.isArray(res.json?.subscribers), 'subscribers must be an array');
    assert.ok(res.json.subscribers.length >= 3, 'Expected all prior newsletter subscribers');
    for (const sub of res.json.subscribers) {
      assert.ok(sub.email, 'Each subscriber must have email');
      assert.ok(sub.consentedAt, 'Each subscriber must have consentedAt');
    }
  });

  it('[F5-T1-05] Subscribed email persists across cold server restart in data/db.json', async () => {
    const subRes = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t1-f5'),
      headers: { Origin: server.baseUrl },
      body: { email: 'cold.restart@example.com', source: 'footer', consent: true }
    });
    assert.equal(subRes.status, 201);

    await server.stop();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });

    const admin = await server.createSessionClient('admin');
    const listRes = await admin.get('/api/admin/newsletter');
    assert.equal(listRes.status, 200);
    const found = (listRes.json?.subscribers || []).find(s => s.email === 'cold.restart@example.com');
    assert.ok(found, 'Newsletter subscriber must survive server restart via data/db.json');
  });
});

// ============================================================================
// F7 — Atelier Custom Series Commissions
// ============================================================================
describe('F7 — Atelier Custom Series Commissions (Tier 1)', () => {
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

  it('[F7-T1-01] Guest POST /api/commissions creates commission with status submitted and userId guest', async () => {
    const res = await server.request('POST', '/api/commissions', {
      ip: server.nextIp('t1-f7'),
      headers: { Origin: server.baseUrl },
      body: {
        patronName: 'Ayesha Rahman',
        phone: '01712345678',
        email: 'ayesha@example.com',
        accordFamily: 'Woody',
        occasion: 'Wedding',
        inscription: 'DHAKA 2026',
        notes: 'Sylhet oud & Taif rose'
      }
    });
    assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
    assert.equal(res.json?.ok, true);
    assert.ok(res.json?.commission?.id, 'Expected commission id');
    assert.equal(res.json.commission.status, 'submitted');
    assert.equal(res.json.commission.userId, 'guest');
    assert.equal(res.json.commission.inscription, 'DHAKA 2026');
  });

  it('[F7-T1-02] Authenticated customer POST /api/commissions binds userId to session and ignores spoofed userId', async () => {
    const cust = await registerCustomer(server, {
      name: 'Customer Commission A',
      email: 'comm.a@example.com'
    });
    const res = await cust.post('/api/commissions', {
      userId: 'usr_admin_1',
      patronName: 'Customer Commission A',
      phone: '01812345678',
      accordFamily: 'Floral',
      occasion: 'Signature',
      inscription: 'LOTUS A',
      notes: 'Blue lotus & iris'
    });
    assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
    assert.equal(res.json?.ok, true);
    assert.equal(res.json.commission.userId, cust.user.id);
    assert.notEqual(res.json.commission.userId, 'usr_admin_1');
  });

  it('[F7-T1-03] Authenticated customer GET /api/commissions returns strictly own commissions', async () => {
    const custA = await registerCustomer(server, {
      name: 'Scoped Patron A',
      email: 'scoped.a@example.com'
    });
    const custB = await registerCustomer(server, {
      name: 'Scoped Patron B',
      email: 'scoped.b@example.com'
    });

    await custA.post('/api/commissions', {
      patronName: 'Scoped Patron A',
      phone: '01711112222',
      accordFamily: 'Amber',
      occasion: 'Evening',
      inscription: 'ONLY A'
    });
    await custB.post('/api/commissions', {
      patronName: 'Scoped Patron B',
      phone: '01733334444',
      accordFamily: 'Oriental',
      occasion: 'Evening',
      inscription: 'ONLY B'
    });

    const listA = await custA.get('/api/commissions');
    assert.equal(listA.status, 200);
    assert.equal(listA.json?.ok, true);
    assert.ok(Array.isArray(listA.json?.commissions));
    assert.equal(listA.json.commissions.length, 1);
    assert.equal(listA.json.commissions[0].userId, custA.user.id);
    assert.equal(listA.json.commissions[0].inscription, 'ONLY A');
  });

  it('[F7-T1-04] Staff (worker and admin) GET /api/commissions returns all guest and customer commissions', async () => {
    const worker = await server.createSessionClient('worker');
    const admin = await server.createSessionClient('admin');

    const wRes = await worker.get('/api/commissions');
    assert.equal(wRes.status, 200);
    assert.equal(wRes.json?.ok, true);
    const wList = wRes.json?.commissions || [];
    assert.ok(wList.some(c => c.userId === 'guest'), 'Worker view must include guest commissions');
    assert.ok(wList.some(c => c.inscription === 'ONLY A'), 'Worker view must include customer A commission');
    assert.ok(wList.some(c => c.inscription === 'ONLY B'), 'Worker view must include customer B commission');

    const aRes = await admin.get('/api/commissions');
    assert.equal(aRes.status, 200);
    assert.equal((aRes.json?.commissions || []).length, wList.length);
  });

  it('[F7-T1-05] Staff transitions commission through submitted -> consulting -> compounding -> completed and persists across restart', async () => {
    const cust = await registerCustomer(server, {
      name: 'Lifecycle Patron',
      email: 'lifecycle.comm@example.com'
    });
    const created = await cust.post('/api/commissions', {
      patronName: 'Lifecycle Patron',
      phone: '01755556666',
      accordFamily: 'Woody',
      occasion: 'Gift',
      inscription: 'LIFE 2026'
    });
    assert.equal(created.status, 201);
    const commId = created.json.commission.id;

    const worker = await server.createSessionClient('worker');
    const admin = await server.createSessionClient('admin');

    const s1 = await worker.put(`/api/admin/commissions/${encodeURIComponent(commId)}`, { status: 'consulting' });
    assert.equal(s1.status, 200);
    assert.equal(s1.json?.commission?.status, 'consulting');

    const s2 = await worker.put(`/api/admin/commissions/${encodeURIComponent(commId)}`, { status: 'compounding' });
    assert.equal(s2.status, 200);
    assert.equal(s2.json?.commission?.status, 'compounding');

    const s3 = await admin.put(`/api/admin/commissions/${encodeURIComponent(commId)}`, { status: 'completed' });
    assert.equal(s3.status, 200);
    assert.equal(s3.json?.commission?.status, 'completed');

    await server.stop();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });

    const workerAfter = await server.createSessionClient('worker');
    const afterRes = await workerAfter.get('/api/commissions');
    assert.equal(afterRes.status, 200);
    const persisted = (afterRes.json?.commissions || []).find(c => c.id === commId);
    assert.ok(persisted, 'Commission must survive server restart');
    assert.equal(persisted.status, 'completed');
  });
});

// ============================================================================
// F8 — Public Order Tracker & Printable Invoice
// ============================================================================
describe('F8 — Public Order Tracker & Invoice (Tier 1)', () => {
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

  it('[F8-T1-01] GET /api/orders/track normalizes +880 vs 01X BD phone and returns tracking + order alias', async () => {
    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f8'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ phone: '+880 1712-345678' })
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.json.order.orderId;

    const trackRes = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(orderId)}&phone=01712345678`,
      { ip: server.nextIp('t1-f8') }
    );
    assert.equal(trackRes.status, 200, `Expected 200, got ${trackRes.status}: ${trackRes.rawText}`);
    assert.equal(trackRes.json?.ok, true);
    assert.equal(trackRes.json?.tracking?.orderId, orderId);
    assert.equal(trackRes.json?.order?.id, orderId);
  });

  it('[F8-T1-02] Tracker exposes 5 canonical stages and updates stageIndex + done flags across lifecycle', async () => {
    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f8'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ phone: '01812345678' })
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.json.order.orderId;
    const worker = await server.createSessionClient('worker');

    const activeStages = ['pending', 'paid', 'packed', 'shipped', 'delivered'];
    for (let idx = 0; idx < activeStages.length; idx++) {
      const stage = activeStages[idx];
      if (idx > 0) {
        const up = await worker.put(`/api/orders/${encodeURIComponent(orderId)}/status`, { status: stage });
        assert.equal(up.status, 200, `Failed advancing to ${stage}: ${up.rawText}`);
      }
      const tr = await server.request(
        'GET',
        `/api/orders/track?orderId=${encodeURIComponent(orderId)}&phone=01812345678`,
        { ip: server.nextIp('t1-f8') }
      );
      assert.equal(tr.status, 200);
      const t = tr.json.tracking;
      assert.equal(t.status, stage);
      assert.equal(t.stageIndex, idx, `stageIndex mismatch at ${stage}`);
      assert.equal(t.stages.length, 5, 'Tracker must expose 5 canonical active stages');
      assert.deepEqual(t.stages.map(s => s.key), activeStages);
      for (let k = 0; k < activeStages.length; k++) {
        assert.equal(t.stages[k].done, k <= idx, `Stage ${activeStages[k]} done mismatch at ${stage}`);
      }
    }
  });

  it('[F8-T1-03] Tracker strips street address and phone PII while preserving order summary fields', async () => {
    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f8'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        customerName: 'PII Test Patron',
        phone: '01798765432',
        address: 'Secret Apartment 99Z, Road 77, Gulshan 2',
        city: 'Gulshan, Dhaka',
        couponCode: 'DECANT8',
        giftWrap: true,
        paymentMethod: 'bkash',
        paymentDetails: { trxId: 'BK776655', senderPhone: '01811223344' },
        items: [{ id: 'A1', format: '50ml Flacon', qty: 2 }]
      })
    });
    assert.equal(orderRes.status, 201);
    const ord = orderRes.json.order;

    const tr = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(ord.orderId)}&phone=01798765432`,
      { ip: server.nextIp('t1-f8') }
    );
    assert.equal(tr.status, 200);
    const tracking = tr.json.tracking;
    assert.equal('address' in tracking, false, 'Public tracker must omit address property');
    assert.equal('phone' in tracking, false, 'Public tracker must omit phone property');
    const serialized = JSON.stringify(tracking);
    assert.equal(serialized.includes('Secret Apartment 99Z'), false, 'Street address must not appear in response');
    assert.equal(serialized.includes('01798765432'), false, 'Recipient phone must not appear in response');

    assert.equal(tracking.orderId, ord.orderId);
    assert.equal(tracking.customerName, 'PII Test Patron');
    assert.equal(tracking.city, 'Gulshan, Dhaka');
    assert.equal(tracking.zone, 'inside_dhaka');
    assert.equal(tracking.couponCode, 'DECANT8');
    assert.equal(tracking.giftWrap, true);
    assert.equal(tracking.trxId, 'BK776655');
    assert.equal(tracking.finalTotal, ord.finalTotal);
  });

  it('[F8-T1-04] Cancelled order exposes cancelled status metadata in public tracker', async () => {
    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f8'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ phone: '01722334455' })
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.json.order.orderId;

    const worker = await server.createSessionClient('worker');
    const cancelRes = await worker.put(`/api/orders/${encodeURIComponent(orderId)}/status`, { status: 'cancelled' });
    assert.equal(cancelRes.status, 200);

    const tr = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(orderId)}&phone=01722334455`,
      { ip: server.nextIp('t1-f8') }
    );
    assert.equal(tr.status, 200);
    assert.equal(tr.json.tracking.status, 'cancelled');
    assert.match(String(tr.json.tracking.statusLabel || ''), /cancel/i);
  });

  it('[F8-T1-05] Printable HTML invoice succeeds for phone, owning customer, and staff with no-store and @media print', async () => {
    const cust = await registerCustomer(server, {
      name: 'Invoice Patron',
      email: 'invoice.patron@example.com',
      phone: '01744556677'
    });
    const orderRes = await cust.post('/api/orders', buildGuestOrderPayload({
      customerName: 'Invoice Patron',
      phone: '01744556677',
      giftWrap: true,
      giftNote: 'Happy Eid <Blessings> & Joy'
    }));
    assert.equal(orderRes.status, 201);
    const ord = orderRes.json.order;

    const guestInv = await server.request(
      'GET',
      `/api/orders/${encodeURIComponent(ord.orderId)}/invoice?phone=01744556677`,
      { ip: server.nextIp('t1-f8') }
    );
    assert.equal(guestInv.status, 200);
    assert.match(guestInv.headers['content-type'] || '', /text\/html/i);
    assert.match(guestInv.headers['cache-control'] || '', /no-store/i);
    assert.ok(guestInv.rawText.includes('@media print'));
    assert.ok(guestInv.rawText.includes(ord.orderId));
    assert.ok(guestInv.rawText.includes('Lotus Sacr'));
    assert.ok(guestInv.rawText.includes('&lt;Blessings&gt; &amp; Joy'));

    const ownerInv = await cust.get(`/api/orders/${encodeURIComponent(ord.orderId)}/invoice`);
    assert.equal(ownerInv.status, 200);

    const worker = await server.createSessionClient('worker');
    const staffInv = await worker.get(`/api/orders/${encodeURIComponent(ord.orderId)}/invoice`);
    assert.equal(staffInv.status, 200);
  });
});

// ============================================================================
// F9 — Checkout, Pricing Integrity & Payment Validation
// ============================================================================
describe('F9 — Checkout, Blend Pricing, Combos & Payment Validation (Tier 1)', () => {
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

  it('[F9-T1-01] Multi-oil custom blend calculates round50(avgSell + 250) and deducts stock from all 3 oils', async () => {
    const worker = await server.createSessionClient('worker');
    const stockBeforeRes = await worker.get('/api/products/stock');
    assert.equal(stockBeforeRes.status, 200);
    const sb = stockBeforeRes.json.stock;
    const b234 = sb['NAT-234'] ?? 20;
    const b235 = sb['NAT-235'] ?? 20;
    const b236 = sb['NAT-236'] ?? 20;

    // 50ml prices: NAT-234=750, NAT-235=750, NAT-236=2400 -> avg=1300 -> round50(1300+250)=1550
    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{
          id: 'NAT-234-blend',
          name: 'Custom Tri-Oil Blend',
          blendOilIds: ['NAT-234', 'NAT-235', 'NAT-236'],
          format: 'Flacon (50ml)',
          sizeMl: 50,
          price: 10,
          qty: 2
        }]
      })
    });
    assert.equal(orderRes.status, 201, `Expected 201, got ${orderRes.status}: ${orderRes.rawText}`);
    const ord = orderRes.json.order;
    assert.equal(ord.items[0].price, 1550);
    assert.equal(ord.rawSubtotal, 3100);
    assert.equal(ord.deliveryCost, 80);
    assert.equal(ord.finalTotal, 3180);

    const stockAfterRes = await worker.get('/api/products/stock');
    const sa = stockAfterRes.json.stock;
    assert.equal(sa['NAT-234'], b234 - 2, 'NAT-234 stock must deduct qty 2');
    assert.equal(sa['NAT-235'], b235 - 2, 'NAT-235 stock must deduct qty 2');
    assert.equal(sa['NAT-236'], b236 - 2, 'NAT-236 stock must deduct qty 2');
  });

  it('[F9-T1-02] Single-oil custom blend calculates round50(sell + 250) with omitted or 1-element blendOilIds', async () => {
    const worker = await server.createSessionClient('worker');
    const b1 = (await worker.get('/api/products/stock')).json.stock['NAT-234'] ?? 20;

    // NAT-234 50ml = 750 -> round50(750 + 250) = 1000
    const res1 = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{ id: 'NAT-234-blend', format: 'Flacon (50ml)', sizeMl: 50, price: 50, qty: 1 }]
      })
    });
    assert.equal(res1.status, 201, `Omitted blendOilIds failed: ${res1.rawText}`);
    assert.equal(res1.json.order.items[0].price, 1000);

    const res2 = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{ id: 'NAT-234-blend', blendOilIds: ['NAT-234'], format: 'Flacon (50ml)', sizeMl: 50, price: 50, qty: 1 }]
      })
    });
    assert.equal(res2.status, 201);
    assert.equal(res2.json.order.items[0].price, 1000);

    const afterStock = (await worker.get('/api/products/stock')).json.stock['NAT-234'];
    assert.equal(afterStock, b1 - 2);
  });

  it('[F9-T1-03] COMBO-DUO and COMBO-TRIO apply authoritative bundle math and deduct all constituent SKUs', async () => {
    const worker = await server.createSessionClient('worker');
    const sb = (await worker.get('/api/products/stock')).json.stock;
    const a1Before = sb.A1;
    const a2Before = sb.A2;
    const a3Before = sb.A3;

    const duoRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{
          id: 'COMBO-DUO-1',
          format: '2x 50ml Flacons',
          comboType: 'duo',
          comboIds: ['A1', 'A2'],
          isCombo: true,
          price: 100,
          qty: 1
        }]
      })
    });
    assert.equal(duoRes.status, 201);
    assert.equal(duoRes.json.order.rawSubtotal, 5300);
    assert.equal(duoRes.json.order.comboDiscount, 400);
    assert.equal(duoRes.json.order.subtotal, 4900);
    assert.equal(duoRes.json.order.deliveryCost, 80);
    assert.equal(duoRes.json.order.finalTotal, 4980);

    const trioRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{
          id: 'COMBO-TRIO-1',
          format: '3x 10ml Travel Decants',
          comboType: 'trio',
          comboIds: ['A1', 'A2', 'A3'],
          isCombo: true,
          price: 100,
          qty: 1
        }]
      })
    });
    assert.equal(trioRes.status, 201);
    assert.equal(trioRes.json.order.rawSubtotal, 1470);
    assert.equal(trioRes.json.order.comboDiscount, 220);
    assert.equal(trioRes.json.order.subtotal, 1250);
    assert.equal(trioRes.json.order.deliveryCost, 80);
    assert.equal(trioRes.json.order.finalTotal, 1330);

    const sa = (await worker.get('/api/products/stock')).json.stock;
    assert.equal(sa.A1, a1Before - 2);
    assert.equal(sa.A2, a2Before - 2);
    assert.equal(sa.A3, a3Before - 1);
  });

  it('[F9-T1-04] Client calculateBagTotals in editorial-logic.js matches server db.js combo, coupon, and shipping totals', async () => {
    const logicMod = await import('../../assets/editorial-logic.js');
    const { calculateBagTotals } = logicMod;

    // 1. COMBO-DUO + DECANT8 coupon
    const duoCart = [{
      id: 'COMBO-DUO-1',
      format: '2x 50ml Flacons',
      comboType: 'duo',
      comboIds: ['A1', 'A2'],
      isCombo: true,
      price: 5300,
      qty: 1
    }];
    const decant8 = { code: 'DECANT8', type: 'percent', value: 8, minOrder: 3499, maxDiscount: 5000 };
    const clientDuo = calculateBagTotals(duoCart, { zone: 'inside_dhaka', appliedCoupon: decant8 });
    const serverDuoRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ couponCode: 'DECANT8', items: duoCart })
    });
    assert.equal(serverDuoRes.status, 201);
    const srvDuo = serverDuoRes.json.order;
    assert.equal(clientDuo.comboDiscount, srvDuo.comboDiscount);
    assert.equal(clientDuo.couponDiscount, srvDuo.couponDiscount);
    assert.equal(clientDuo.subtotal, srvDuo.subtotal);
    assert.equal(clientDuo.deliveryCost, srvDuo.deliveryCost);
    assert.equal(clientDuo.finalTotal, srvDuo.finalTotal);

    // 2. COMBO-TRIO
    const trioCart = [{
      id: 'COMBO-TRIO-1',
      format: '3x 10ml Travel Decants',
      comboType: 'trio',
      comboIds: ['A1', 'A2', 'A3'],
      isCombo: true,
      price: 1470,
      qty: 1
    }];
    const clientTrio = calculateBagTotals(trioCart, { zone: 'inside_dhaka' });
    const serverTrioRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ items: trioCart })
    });
    assert.equal(serverTrioRes.status, 201);
    const srvTrio = serverTrioRes.json.order;
    assert.equal(clientTrio.comboDiscount, srvTrio.comboDiscount);
    assert.equal(clientTrio.subtotal, srvTrio.subtotal);
    assert.equal(clientTrio.deliveryCost, srvTrio.deliveryCost);
    assert.equal(clientTrio.finalTotal, srvTrio.finalTotal);

    // 3. Post-coupon free shipping threshold boundary (raw 5080 -> NEFERTUM10 -508 -> 4572 < 5000 -> +80 delivery)
    const boundaryCart = [
      { id: 'A1', format: '50ml Flacon', price: 2450, qty: 2 },
      { id: 'A1', format: '2ml Discovery Sample', price: 180, qty: 1 }
    ];
    const nefertum10 = { code: 'NEFERTUM10', type: 'percent', value: 10, minOrder: 5000, maxDiscount: 7500 };
    const clientBound = calculateBagTotals(boundaryCart, { zone: 'inside_dhaka', appliedCoupon: nefertum10 });
    const srvBoundRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ couponCode: 'NEFERTUM10', items: boundaryCart })
    });
    assert.equal(srvBoundRes.status, 201);
    const srvBound = srvBoundRes.json.order;
    assert.equal(clientBound.subtotal, srvBound.subtotal);
    assert.equal(clientBound.deliveryCost, srvBound.deliveryCost);
    assert.equal(clientBound.finalTotal, srvBound.finalTotal);
  });

  it('[F9-T1-05] Valid bKash and Nagad checkouts normalize trxId uppercase and set verificationStatus submitted', async () => {
    const bkashRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ ...PAYMENT_FIXTURES.valid.bkash })
    });
    assert.equal(bkashRes.status, 201, `bKash failed: ${bkashRes.rawText}`);
    assert.equal(bkashRes.json.order.paymentMethod, 'bkash');
    assert.equal(bkashRes.json.order.paymentDetails?.trxId, PAYMENT_FIXTURES.valid.bkash.expectedNormalizedTrxId);
    assert.equal(bkashRes.json.order.paymentDetails?.verificationStatus, 'submitted');

    const nagadRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ ...PAYMENT_FIXTURES.valid.nagad })
    });
    assert.equal(nagadRes.status, 201, `Nagad failed: ${nagadRes.rawText}`);
    assert.equal(nagadRes.json.order.paymentMethod, 'nagad');
    assert.equal(nagadRes.json.order.paymentDetails?.trxId, PAYMENT_FIXTURES.valid.nagad.expectedNormalizedTrxId);
    assert.equal(nagadRes.json.order.paymentDetails?.verificationStatus, 'submitted');
  });

  it('[F9-T1-06] Server overrides spoofed zone for Chittagong and metadata.json removes unused Gemini capability', async () => {
    const under5k = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        city: 'Chittagong',
        zone: 'inside_dhaka',
        items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }]
      })
    });
    assert.equal(under5k.status, 201);
    assert.equal(under5k.json.order.zone, 'outside_dhaka');
    assert.equal(under5k.json.order.deliveryCost, 150);
    assert.equal(under5k.json.order.finalTotal, 2600);

    const over5k = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f9'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        city: 'Chittagong',
        zone: 'inside_dhaka',
        items: [{ id: 'NCU-0001', format: '100ml Full Presentation', qty: 1 }]
      })
    });
    assert.equal(over5k.status, 201);
    assert.equal(over5k.json.order.zone, 'outside_dhaka');
    assert.equal(over5k.json.order.deliveryCost, 0);
    assert.equal(over5k.json.order.finalTotal, 5100);

    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
    assert.ok(Array.isArray(meta.capabilities), 'metadata.json must have capabilities array');
    assert.equal(meta.capabilities.length, 0, 'metadata.json must not declare unused Gemini capability');
  });
});

// ============================================================================
// F10 — Patron Auth, Order History & Concierge Chat
// ============================================================================
describe('F10 — Patron Auth, Order History & Concierge Chat (Tier 1)', () => {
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

  it('[F10-T1-01] POST /api/auth/register creates customer with PBKDF2-SHA256 hash, sanitized user, and HttpOnly cookie', async () => {
    const res = await server.request('POST', '/api/auth/register', {
      ip: server.nextIp('t1-f10'),
      headers: { Origin: server.baseUrl },
      body: {
        name: 'Tahmid Hasan',
        email: 'tahmid.auth@example.com',
        phone: '01711009988',
        password: 'StrongPassword@2026'
      }
    });
    assert.equal(res.status, 201);
    assert.equal(res.json?.ok, true);
    assert.equal(res.json.user.role, 'customer');
    assert.equal('passwordHash' in res.json.user, false);
    assert.equal('salt' in res.json.user, false);

    const cDetail = res.cookieDetails.nefertum_session;
    assert.ok(cDetail, 'nefertum_session cookie must be set');
    assert.equal(cDetail.httpOnly, true);
    assert.equal(cDetail.sameSite, 'Lax');

    const rawDb = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const stored = rawDb.users.find(u => u.email === 'tahmid.auth@example.com');
    assert.ok(stored, 'Registered user must persist to data/db.json');
    assert.equal(stored.iterations, 100000);
    assert.equal(stored.passwordHash.length, 64);
    assert.ok(stored.salt && stored.salt.length >= 16);
  });

  it('[F10-T1-02] POST /api/auth/login authenticates user and GET /api/auth/me returns profile and role', async () => {
    await registerCustomer(server, {
      name: 'Login Patron',
      email: 'login.patron@example.com',
      password: 'LoginPass@2026'
    });

    const ip = server.nextIp('t1-f10');
    const loginRes = await server.request('POST', '/api/auth/login', {
      ip,
      headers: { Origin: server.baseUrl },
      body: { email: 'login.patron@example.com', password: 'LoginPass@2026' }
    });
    assert.equal(loginRes.status, 200);
    const cookie = `nefertum_session=${loginRes.cookies.nefertum_session}`;

    const meRes = await server.request('GET', '/api/auth/me', { ip, cookie });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json?.ok, true);
    assert.equal(meRes.json?.user?.email, 'login.patron@example.com');
    assert.equal(meRes.json?.role, 'customer');
  });

  it('[F10-T1-03] POST /api/auth/logout clears session cookie with Max-Age=0 and invalidates GET /api/auth/me', async () => {
    const cust = await registerCustomer(server, {
      name: 'Logout Patron',
      email: 'logout.patron@example.com'
    });

    const outRes = await cust.post('/api/auth/logout', {});
    assert.equal(outRes.status, 200);
    const cleared = outRes.cookieDetails.nefertum_session;
    assert.ok(cleared, 'Logout must emit Set-Cookie for nefertum_session');
    assert.equal(cleared.maxAge, 0);
    assert.equal(cleared.httpOnly, true);
    assert.equal(cleared.sameSite, 'Lax');

    const meAfter = await cust.get('/api/auth/me');
    assert.equal(meAfter.status, 401);
  });

  it('[F10-T1-04] Patron GET /api/orders returns strictly own orders and PUT /api/customer/profile strips unknown SKUs', async () => {
    const patronA = await registerCustomer(server, { name: 'Order Patron A', email: 'ord.a@example.com' });
    const patronB = await registerCustomer(server, { name: 'Order Patron B', email: 'ord.b@example.com' });

    const ordA = await patronA.post('/api/orders', buildGuestOrderPayload({ customerName: 'Order Patron A' }));
    const ordB = await patronB.post('/api/orders', buildGuestOrderPayload({ customerName: 'Order Patron B' }));
    assert.equal(ordA.status, 201);
    assert.equal(ordB.status, 201);

    const listA = await patronA.get('/api/orders');
    assert.equal(listA.status, 200);
    assert.equal(listA.json.orders.length, 1);
    assert.equal(listA.json.orders[0].orderId, ordA.json.order.orderId);

    const profRes = await patronA.put('/api/customer/profile', {
      addresses: {
        insideDhaka: { city: 'Banani, Dhaka', detail: 'Road 11, Block F' },
        outsideDhaka: { city: 'Sylhet', detail: 'Zindabazar' }
      },
      wardrobe: ['A1', 'FAKE_SKU_999'],
      wardrobeFormats: { A1: 'decant', FAKE_SKU_999: 'bottle' }
    });
    assert.equal(profRes.status, 200);
    assert.deepEqual(profRes.json.user.wardrobe, ['A1']);
    assert.deepEqual(profRes.json.user.wardrobeFormats, { A1: 'decant' });
    assert.equal(profRes.json.user.addresses.insideDhaka.city, 'Banani, Dhaka');
  });

  it('[F10-T1-05] Bidirectional Concierge Chat tracks unreadCount and delivers worker reply to customer', async () => {
    const cust = await registerCustomer(server, {
      name: 'Chat Patron',
      email: 'chat.patron@example.com'
    });
    const worker = await server.createSessionClient('worker');

    const sendRes = await cust.post('/api/chat', {
      message: 'Seeking recommendation for humid Dhaka monsoon evenings.'
    });
    assert.equal(sendRes.status, 201);
    assert.equal(sendRes.json.message.senderRole, 'customer');

    const threads1 = await worker.get('/api/chat/threads');
    assert.equal(threads1.status, 200);
    const t1 = threads1.json.threads.find(t => t.customerId === cust.user.id);
    assert.ok(t1, 'Customer thread must appear in GET /api/chat/threads');
    assert.ok(t1.unreadCount >= 1);

    const replyRes = await worker.post('/api/chat', {
      customerId: cust.user.id,
      message: 'We recommend Dhaka Monsoon Petrichor (B6) or Lotus Sacré.'
    });
    assert.equal(replyRes.status, 201);
    assert.equal(replyRes.json.message.senderRole, 'worker');

    const threads2 = await worker.get('/api/chat/threads');
    const t2 = threads2.json.threads.find(t => t.customerId === cust.user.id);
    assert.equal(t2.unreadCount, 0, 'Worker reply must reset unreadCount to 0');

    const custConvo = await cust.get('/api/chat');
    assert.equal(custConvo.status, 200);
    assert.ok(custConvo.json.messages.some(m => m.senderRole === 'worker' && m.message.includes('Monsoon Petrichor')));
  });
});

// ============================================================================
// F13 — Canonical PDP & Reviews API
// ============================================================================
describe('F13 — Reviews API & Verified Patron Rules (Tier 1)', () => {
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

  it('[F13-T1-01] GET /api/reviews/A1 returns average, histogram, and strips userId from every review', async () => {
    const res = await server.request('GET', '/api/reviews/A1', { ip: server.nextIp('t1-f13') });
    assert.equal(res.status, 200);
    assert.equal(res.json?.ok, true);
    assert.ok(res.json.totalReviews >= 2);
    assert.ok(res.json.averageRating > 0);
    const breakdown = res.json.ratingBreakdown || res.json.distribution;
    assert.ok(breakdown && typeof breakdown['5'] === 'number');
    for (const r of res.json.reviews) {
      assert.equal('userId' in r, false, 'Public review feed must strip userId');
    }
  });

  it('[F13-T1-02] POST /api/reviews accepts publicCatalog.json SKUs and -blend SKUs with formatPurchased', async () => {
    const r1 = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t1-f13'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NCU-0001',
        authorName: 'Zara Khan',
        formatPurchased: '10ml Travel Decant',
        rating: 5,
        title: 'Crisp sweet projection',
        comment: 'Lasted all evening at a Gulshan dinner.'
      }
    });
    assert.equal(r1.status, 201, `NCU-0001 review failed: ${r1.rawText}`);
    assert.equal(r1.json.review.formatPurchased, '10ml Travel Decant');

    const r2 = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t1-f13'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NAT-234-blend',
        authorName: 'Rafi Ahmed',
        format: 'Flacon (50ml)',
        rating: 4,
        title: 'Fresh apple musk blend',
        comment: 'Smooth layering base with clean drydown.'
      }
    });
    assert.equal(r2.status, 201, `NAT-234-blend review failed: ${r2.rawText}`);
    assert.equal(r2.json.review.format, 'Flacon (50ml)');

    const feed = await server.request('GET', '/api/reviews/NAT-234-blend', { ip: server.nextIp('t1-f13') });
    assert.equal(feed.status, 200);
    assert.equal(feed.json.totalReviews, 1);
    assert.equal('userId' in feed.json.reviews[0], false);
  });

  it('[F13-T1-03] Authenticated patron who ordered V5 receives verifiedPurchase=true on review', async () => {
    const cust = await registerCustomer(server, {
      name: 'Verified V5 Patron',
      email: 'verified.v5@example.com'
    });
    const ord = await cust.post('/api/orders', buildGuestOrderPayload({
      customerName: 'Verified V5 Patron',
      items: [{ id: 'V5', format: '10ml Travel Decant', qty: 1 }]
    }));
    assert.equal(ord.status, 201);

    const rev = await cust.post('/api/reviews', {
      productId: 'V5',
      rating: 5,
      formatPurchased: '10ml Travel Decant',
      comment: 'Genuine Sauvage Elixir decant, potent lavender spice.'
    });
    assert.equal(rev.status, 201);
    assert.equal(rev.json.review.verifiedPurchase, true);
  });

  it('[F13-T1-04] Unpurchased SKU review forces verifiedPurchase=false even if spoofed true in body', async () => {
    const res = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t1-f13'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NEX-001',
        authorName: 'Spoof Patron',
        verifiedPurchase: true,
        rating: 5,
        comment: 'Attempted spoofed verified badge on NEX-001.'
      }
    });
    assert.equal(res.status, 201);
    assert.equal(res.json.review.verifiedPurchase, false);
  });

  it('[F13-T1-05] Staff views /api/admin/reviews and admin DELETE updates public review totals', async () => {
    const postRes = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t1-f13'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'A2',
        authorName: 'Delete Target',
        rating: 1,
        comment: 'Temporary review for deletion verification.'
      }
    });
    assert.equal(postRes.status, 201);
    const revId = postRes.json.review.id;
    const countBefore = (await server.request('GET', '/api/reviews/A2')).json.totalReviews;

    const worker = await server.createSessionClient('worker');
    const admin = await server.createSessionClient('admin');

    const modList = await worker.get('/api/admin/reviews');
    assert.equal(modList.status, 200);
    assert.ok(modList.json.reviews.some(r => r.id === revId));

    const delRes = await admin.del(`/api/admin/reviews/${encodeURIComponent(revId)}`);
    assert.equal(delRes.status, 200);

    const afterFeed = (await server.request('GET', '/api/reviews/A2')).json;
    assert.equal(afterFeed.totalReviews, countBefore - 1);
  });
});

// ============================================================================
// F14 — Admin Portal APIs: Products, Stock, Customers, Analytics, Settings, Staff
// ============================================================================
describe('F14 — Admin Portal Persistence & Live Data APIs (Tier 1)', () => {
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

  it('[F14-T1-01] GET /api/products returns merged catalog with real db.stock and real sold30/reviews (no fabricated math)', async () => {
    const admin = await server.createSessionClient('admin');

    const beforeRes = await admin.get('/api/products');
    assert.equal(beforeRes.status, 200, `Expected 200 on GET /api/products, got ${beforeRes.status}: ${beforeRes.rawText}`);
    const beforeList = beforeRes.json?.products || beforeRes.json?.items || [];
    const a1Before = beforeList.find(p => p.id === 'A1');
    assert.ok(a1Before, 'A1 must exist in GET /api/products');
    assert.equal(a1Before.sold30, 0, 'Fresh DB with 0 orders must report sold30 === 0');

    // Place an order for A1 qty 2
    const ordRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f14'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ items: [{ id: 'A1', format: '50ml Flacon', qty: 2 }] })
    });
    assert.equal(ordRes.status, 201);

    const afterRes = await admin.get('/api/products');
    assert.equal(afterRes.status, 200);
    const a1After = (afterRes.json?.products || afterRes.json?.items || []).find(p => p.id === 'A1');
    assert.equal(a1After.stock, a1Before.stock - 2);
    assert.equal(a1After.sold30, 2, 'sold30 must increment strictly from real orders');
  });

  it('[F14-T1-02] POST /api/products creates custom SKU immediately purchasable at authoritative price', async () => {
    const admin = await server.createSessionClient('admin');
    const createRes = await admin.post('/api/products', {
      id: 'NCU-CUSTOM-01',
      name: 'Pharaoh Amber Reserve',
      brand: 'Nefertum Atelier',
      range: 'curated',
      sellPriceBdt: 4200,
      stock: 10
    });
    assert.ok(createRes.status === 200 || createRes.status === 201, `POST /api/products failed: ${createRes.rawText}`);

    const listRes = await admin.get('/api/products');
    const found = (listRes.json?.products || listRes.json?.items || []).find(p => p.id === 'NCU-CUSTOM-01');
    assert.ok(found, 'Custom SKU must appear in GET /api/products');

    const ordRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f14'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [{ id: 'NCU-CUSTOM-01', format: '50ml Flacon', price: 5, qty: 1 }]
      })
    });
    assert.equal(ordRes.status, 201, `Custom SKU checkout failed: ${ordRes.rawText}`);
    assert.equal(ordRes.json.order.items[0].price, 4200, 'Server must enforce custom SKU price 4200');
    assert.equal(ordRes.json.order.rawSubtotal, 4200);

    const stockRes = await admin.get('/api/products/stock');
    assert.equal(stockRes.json.stock['NCU-CUSTOM-01'], 9);
  });

  it('[F14-T1-03] PUT /api/products/:id/stock updates db.stock via absolute and delta and persists across restart', async () => {
    const worker = await server.createSessionClient('worker');

    const absRes = await worker.put('/api/products/A4/stock', { stock: 42 });
    assert.equal(absRes.status, 200, `Absolute stock update failed: ${absRes.rawText}`);

    const deltaRes = await worker.put('/api/products/A4/stock', { delta: -5 });
    assert.equal(deltaRes.status, 200, `Delta stock update failed: ${deltaRes.rawText}`);

    await server.stop();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });

    const workerAfter = await server.createSessionClient('worker');
    const stockRes = await workerAfter.get('/api/products/stock');
    assert.equal(stockRes.status, 200);
    assert.equal(stockRes.json.stock.A4, 37, 'Updated stock must survive cold server restart');
  });

  it('[F14-T1-04] Customer aggregation (GET/POST/PUT /api/customers) combines users, orders, newsletter, and notes/tags', async () => {
    const admin = await server.createSessionClient('admin');

    await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t1-f14'),
      headers: { Origin: server.baseUrl },
      body: { email: 'sub.cust@example.com', source: 'footer', consent: true }
    });

    await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f14'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ customerName: 'Guest Aggregation', phone: '01855667788' })
    });

    const getRes = await admin.get('/api/customers');
    assert.equal(getRes.status, 200, `GET /api/customers failed: ${getRes.rawText}`);
    const customers = getRes.json?.customers || [];
    assert.ok(customers.some(c => c.email === 'customer@nefertum.com.bd'), 'Must include registered patron');
    assert.ok(customers.some(c => c.email === 'sub.cust@example.com'), 'Must include newsletter subscriber');
    assert.ok(customers.some(c => String(c.phone || '').includes('1855667788')), 'Must include guest order patron');

    const createRes = await admin.post('/api/customers', {
      name: 'VIP Atelier Collector',
      email: 'vip.collector@example.com',
      phone: '01799001122',
      notes: 'Prefers aged Sylhet oud',
      tags: ['VIP', 'Oud']
    });
    assert.ok(createRes.status === 200 || createRes.status === 201, `POST /api/customers failed: ${createRes.rawText}`);
    const cid = createRes.json?.customer?.id;
    assert.ok(cid, 'Created customer must return id');

    const updRes = await admin.put(`/api/customers/${encodeURIComponent(cid)}`, {
      notes: 'Updated VIP note: prefers 50ml flacons',
      tags: ['VIP', 'Flacon']
    });
    assert.equal(updRes.status, 200, `PUT /api/customers/:id failed: ${updRes.rawText}`);

    const verifyRes = await admin.get('/api/customers');
    const updated = (verifyRes.json?.customers || []).find(c => c.id === cid || c.email === 'vip.collector@example.com');
    assert.ok(updated);
    assert.match(String(updated.notes || ''), /Updated VIP note/);
  });

  it('[F14-T1-05] GET /api/analytics derives real revenue and order count strictly from db.orders (zero PRNG)', async () => {
    // Restart on clean empty DB for accurate zero-baseline check
    await server.stop();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });

    const admin = await server.createSessionClient('admin');
    const emptyRes = await admin.get('/api/analytics?range=30D&channel=all');
    assert.equal(emptyRes.status, 200, `GET /api/analytics failed: ${emptyRes.rawText}`);
    const a0 = emptyRes.json?.analytics || emptyRes.json;
    const rev0 = Number(a0.totalRevenue ?? a0.revenue ?? a0.kpis?.revenue ?? 0);
    const cnt0 = Number(a0.totalOrders ?? a0.ordersCount ?? a0.orderCount ?? a0.kpis?.orders ?? 0);
    assert.equal(cnt0, 0, 'Empty DB must report 0 orders in analytics');
    assert.equal(rev0, 0, 'Empty DB must report 0 revenue in analytics');

    const ordRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f14'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }] })
    });
    assert.equal(ordRes.status, 201);
    const expectedTotal = ordRes.json.order.finalTotal;

    const afterRes = await admin.get('/api/analytics?range=30D&channel=all');
    assert.equal(afterRes.status, 200);
    const a1 = afterRes.json?.analytics || afterRes.json;
    const rev1 = Number(a1.totalRevenue ?? a1.revenue ?? a1.kpis?.revenue ?? 0);
    const cnt1 = Number(a1.totalOrders ?? a1.ordersCount ?? a1.orderCount ?? a1.kpis?.orders ?? 0);
    assert.equal(cnt1, 1);
    assert.equal(rev1, expectedTotal, `Expected real revenue ${expectedTotal}, got ${rev1}`);
    assert.equal(JSON.stringify(afterRes.json).includes('Beacon, NY'), false);
  });

  it('[F14-T1-06] Admin settings (BDT / Asia/Dhaka) persist across reload and GET /api/admin/staff returns real staff', async () => {
    const admin = await server.createSessionClient('admin');

    const s0 = await admin.get('/api/admin/settings');
    assert.equal(s0.status, 200, `GET /api/admin/settings failed: ${s0.rawText}`);
    const settingsObj = s0.json?.settings || s0.json;
    assert.equal(settingsObj.currency, 'BDT');
    assert.equal(settingsObj.timezone, 'Asia/Dhaka');

    const putRes = await admin.put('/api/admin/settings', {
      storeName: 'Nefertum Gulshan Flagship',
      salonAddress: 'Road 45, Gulshan 2, Dhaka 1212',
      currency: 'BDT',
      timezone: 'Asia/Dhaka'
    });
    assert.equal(putRes.status, 200, `PUT /api/admin/settings failed: ${putRes.rawText}`);

    await server.stop();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });

    const adminAfter = await server.createSessionClient('admin');
    const s1 = await adminAfter.get('/api/admin/settings');
    assert.equal(s1.status, 200);
    const s1Obj = s1.json?.settings || s1.json;
    assert.equal(s1Obj.storeName, 'Nefertum Gulshan Flagship');

    const staffRes = await adminAfter.get('/api/admin/staff');
    assert.equal(staffRes.status, 200, `GET /api/admin/staff failed: ${staffRes.rawText}`);
    const staff = staffRes.json?.staff || [];
    assert.ok(staff.some(m => m.role === 'admin'), 'Staff list must include admin');
    assert.ok(staff.some(m => m.role === 'worker'), 'Staff list must include worker');
  });
});

// ============================================================================
// F15 — Admin Ops & Order Status Unification
// ============================================================================
describe('F15 — Admin Ops & Order Status Unification (Tier 1)', () => {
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

  it('[F15-T1-01] PUT /api/orders/:id/status accepts all 6 canonical statuses and COD shortcut pending -> packed', async () => {
    const worker = await server.createSessionClient('worker');

    const o1 = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload()
    })).json.order;

    for (const st of ['paid', 'packed', 'shipped', 'delivered']) {
      const r = await worker.put(`/api/orders/${encodeURIComponent(o1.orderId)}/status`, { status: st });
      assert.equal(r.status, 200, `Transition to ${st} failed: ${r.rawText}`);
      assert.equal(r.json.order.status, st);
    }

    const o2 = (await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload()
    })).json.order;

    const packed = await worker.put(`/api/orders/${encodeURIComponent(o2.orderId)}/status`, { status: 'packed' });
    assert.equal(packed.status, 200);
    assert.equal(packed.json.order.status, 'packed');

    const cancelled = await worker.put(`/api/orders/${encodeURIComponent(o2.orderId)}/status`, { status: 'cancelled' });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.order.status, 'cancelled');
  });

  it('[F15-T1-02] Legacy status aliases normalize cleanly to canonical taxonomy', async () => {
    const worker = await server.createSessionClient('worker');

    for (const [legacy, canonical] of Object.entries(LEGACY_STATUS_ALIASES)) {
      const ord = (await server.request('POST', '/api/orders', {
        ip: server.nextIp('t1-f15'),
        headers: { Origin: server.baseUrl },
        body: buildGuestOrderPayload()
      })).json.order;
      const res = await worker.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: legacy });
      assert.equal(res.status, 200, `Legacy alias ${legacy} failed: ${res.rawText}`);
      assert.equal(res.json.order.status, canonical, `${legacy} must normalize to ${canonical}`);
    }
  });

  it('[F15-T1-03] Cancelling an active order atomically restores blendOilIds and comboIds stock and marks stockRestored', async () => {
    const worker = await server.createSessionClient('worker');
    const before = (await worker.get('/api/products/stock')).json.stock;
    const nat234Before = before['NAT-234'] ?? 20;
    const nat235Before = before['NAT-235'] ?? 20;
    const a1Before = before.A1;
    const a2Before = before.A2;

    const ordRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({
        items: [
          { id: 'NAT-234-blend', blendOilIds: ['NAT-234', 'NAT-235'], format: 'Flacon (50ml)', qty: 2 },
          { id: 'COMBO-DUO-1', comboType: 'duo', comboIds: ['A1', 'A2'], isCombo: true, format: '2x 50ml Flacons', qty: 1 }
        ]
      })
    });
    assert.equal(ordRes.status, 201);
    const ord = ordRes.json.order;

    const mid = (await worker.get('/api/products/stock')).json.stock;
    assert.equal(mid['NAT-234'], nat234Before - 2);
    assert.equal(mid['NAT-235'], nat235Before - 2);
    assert.equal(mid.A1, a1Before - 1);
    assert.equal(mid.A2, a2Before - 1);

    const cancelRes = await worker.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: 'cancelled' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.order.status, 'cancelled');
    assert.equal(cancelRes.json.order.stockRestored, true);

    const after = (await worker.get('/api/products/stock')).json.stock;
    assert.equal(after['NAT-234'], nat234Before);
    assert.equal(after['NAT-235'], nat235Before);
    assert.equal(after.A1, a1Before);
    assert.equal(after.A2, a2Before);
  });

  it('[F15-T1-04] admin.html exposes all 6 canonical statuses, #admin-coupon-feedback, and accessible #admin-signout-btn border', async () => {
    const res = await server.request('GET', '/admin');
    assert.equal(res.status, 200);
    const html = res.rawText;
    const shellJsRes = await server.request('GET', '/assets/admin-shell.js');
    assert.equal(shellJsRes.status, 200);
    assert.match(String(shellJsRes.headers['content-type'] || ''), /javascript/);
    assert.equal(shellJsRes.headers['cache-control'], 'no-cache');
    const shellCssRes = await server.request('GET', '/assets/admin-shell.css');
    assert.equal(shellCssRes.status, 200);
    assert.match(String(shellCssRes.headers['content-type'] || ''), /text\/css/);
    assert.equal(shellCssRes.headers['cache-control'], 'no-cache');
    const combined = html + '\n' + shellJsRes.rawText;

    for (const status of CANONICAL_ORDER_STATUSES) {
      assert.ok(
        combined.includes(`value="${status}"`) || combined.includes(`'${status}'`) || combined.includes(`"${status}"`),
        `admin shell must support canonical status "${status}"`
      );
    }
    assert.ok(html.includes('id="admin-coupon-feedback"'), 'admin.html must include #admin-coupon-feedback');
    assert.equal(combined.includes('rgba(27,49,87,0.28)'), false, '#admin-signout-btn must not use low-contrast rgba(27,49,87,0.28)');
  });

  it('[F15-T1-05] Updated order status persists across cold server restart in GET /api/orders/:id and tracker', async () => {
    const ordRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f15'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload({ phone: '01766778899' })
    });
    const orderId = ordRes.json.order.orderId;

    const worker = await server.createSessionClient('worker');
    const up = await worker.put(`/api/orders/${encodeURIComponent(orderId)}/status`, { status: 'delivered' });
    assert.equal(up.status, 200);

    await server.stop();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });

    const workerAfter = await server.createSessionClient('worker');
    const getOrd = await workerAfter.get(`/api/orders/${encodeURIComponent(orderId)}`);
    assert.equal(getOrd.status, 200);
    assert.equal(getOrd.json.order.status, 'delivered');

    const tr = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(orderId)}&phone=01766778899`,
      { ip: server.nextIp('t1-f15') }
    );
    assert.equal(tr.status, 200);
    assert.equal(tr.json.tracking.status, 'delivered');
    assert.equal(tr.json.tracking.stageIndex, 4);
  });
});

// ============================================================================
// F16 — Security Lockdown, Headers, Cookies, CSRF, Credentials & Firestore Rules
// ============================================================================
describe('F16 — Security Lockdown & Compliance Contracts (Tier 1)', () => {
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

  it('[F16-T1-01] Static allowlist returns 200 on permitted paths and 301 on /gesso', async () => {
    for (const p of EXPECTED_STATIC_ALLOWED) {
      const res = await server.request('GET', p);
      assert.equal(res.status, 200, `Expected 200 for allowlisted path ${p}, got ${res.status}`);
    }
    const gessoRes = await server.request('GET', '/gesso');
    assert.equal(gessoRes.status, 301);
    assert.equal(gessoRes.headers.location, '/');
  });

  it('[F16-T1-02] Security headers (nosniff, SAMEORIGIN, Referrer-Policy, Permissions-Policy, CSP, noindex/no-store) are enforced', async () => {
    const home = await server.request('GET', '/');
    assert.equal(home.status, 200);
    assert.equal(home.headers['x-content-type-options'], 'nosniff');
    assert.equal(home.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(home.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.match(home.headers['permissions-policy'] || '', /camera=\(\)/);
    assert.match(home.headers['permissions-policy'] || '', /microphone=\(\)/);
    assert.match(home.headers['permissions-policy'] || '', /geolocation=\(\)/);

    const csp = home.headers['content-security-policy'] || '';
    assert.match(csp, /default-src\s+'self'/);
    assert.match(csp, /object-src\s+'none'/);
    assert.match(csp, /frame-src[^;]*https:\/\/apis\.google\.com/);
    assert.match(csp, /frame-src[^;]*https:\/\/accounts\.google\.com/);

    const admin = await server.request('GET', '/admin');
    assert.equal(admin.status, 200);
    assert.match(admin.headers['x-robots-tag'] || '', /noindex,\s*nofollow/i);
    assert.match(admin.headers['cache-control'] || '', /no-store/i);
    assert.ok(admin.headers['content-security-policy'], '/admin must emit CSP');

    const api = await server.request('GET', '/api/catalog?limit=1');
    assert.equal(api.status, 200);
    assert.equal(api.headers['x-content-type-options'], 'nosniff');
    assert.equal(api.headers['x-frame-options'], 'SAMEORIGIN');
    assert.match(api.headers['permissions-policy'] || '', /camera=\(\)/);
  });

  it('[F16-T1-03] Conditional HSTS and Cookie Secure toggle with X-Forwarded-Proto: https', async () => {
    const httpLogin = await server.request('POST', '/api/auth/login', {
      ip: server.nextIp('t1-f16'),
      headers: { Origin: server.baseUrl },
      body: { email: 'customer@nefertum.com.bd', password: 'Customer@2026' }
    });
    assert.equal(httpLogin.status, 200);
    assert.equal(httpLogin.headers['strict-transport-security'], undefined);
    assert.equal(httpLogin.cookieDetails.nefertum_session?.secure, false);

    const httpsGet = await server.request('GET', '/', {
      headers: { 'X-Forwarded-Proto': 'https' }
    });
    assert.equal(httpsGet.status, 200);
    assert.match(httpsGet.headers['strict-transport-security'] || '', /max-age=31536000/);

    const httpsLogin = await server.request('POST', '/api/auth/login', {
      ip: server.nextIp('t1-f16'),
      headers: { Origin: server.baseUrl, 'X-Forwarded-Proto': 'https' },
      body: { email: 'customer@nefertum.com.bd', password: 'Customer@2026' }
    });
    assert.equal(httpsLogin.status, 200);
    assert.equal(httpsLogin.cookieDetails.nefertum_session?.secure, true);
  });

  it('[F16-T1-04] Same-origin mutation succeeds, firestore.rules.test.ts passes, and Firestore rules align with canonical taxonomy', async () => {
    const sameOriginOrder = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t1-f16'),
      headers: { Origin: server.baseUrl },
      body: buildGuestOrderPayload()
    });
    assert.equal(sameOriginOrder.status, 201);

    const proc = spawnSync(process.execPath, ['--test', 'firestore.rules.test.ts'], {
      cwd: ROOT,
      encoding: 'utf8'
    });
    assert.equal(proc.status, 0, `firestore.rules.test.ts failed:\n${proc.stdout}\n${proc.stderr}`);

    const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    const listLines = rulesText.split('\n').filter(line => /^\s*allow list:/.test(line));
    const hasAdminList = listLines.some(l => l.includes('isAdmin()'));
    const hasBootstrappedOnlyList = listLines.some(l => l.includes('isBootstrappedAdmin()'));
    assert.equal(hasAdminList, true, 'firestore.rules allow list must use isAdmin() for promoted staff');
    assert.equal(hasBootstrappedOnlyList, false, 'firestore.rules allow list must not restrict to isBootstrappedAdmin()');

    for (const st of CANONICAL_ORDER_STATUSES) {
      assert.ok(rulesText.includes(`'${st}'`), `firestore.rules must include canonical order status '${st}'`);
    }
    assert.match(rulesText, /finalTotal\s*==/);
  });

  it('[F16-T1-05] Admin & storefront assets contain zero hardcoded demo credentials and client.ts removes /test/connection probe', async () => {
    const adminHtml = (await server.request('GET', '/admin')).rawText;
    assert.equal(adminHtml.includes('Admin@2026'), false);
    assert.equal(adminHtml.includes('Worker@2026'), false);
    assert.equal(adminHtml.includes('quick-login-admin'), false);
    assert.equal(adminHtml.includes('quick-login-worker'), false);

    const editorialJs = (await server.request('GET', '/assets/editorial.js')).rawText;
    assert.equal(editorialJs.includes('Customer@2026'), false);
    assert.equal(editorialJs.includes('btn-demo-patron'), false);

    const fbClientTs = fs.readFileSync(path.join(ROOT, 'src', 'firebase', 'client.ts'), 'utf8');
    assert.equal(fbClientTs.includes("'test', 'connection'"), false, 'client.ts must remove /test/connection probe');
    assert.equal(fbClientTs.includes('"test", "connection"'), false);
  });
});
