import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT,
  dbGuard,
  startServer,
  launchBrowser,
  findDuplicateIds,
  contrastRatio
} from './_harness.mjs';
import {
  SKU_FIXTURES,
  DEMO_ACCOUNTS,
  PAYMENT_FIXTURES,
  XSS_VECTORS,
  CSRF_VECTORS,
  SHEETS_MOCK_SCRIPT
} from './_fixtures.mjs';
import { calculateBagTotals } from '../../assets/editorial-logic.js';

async function waitFor(page, predicateFn, timeoutMs = 6000, label = 'condition', ...args) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await page.evalJs(predicateFn, ...args);
    if (ok) return ok;
    await new Promise(r => setTimeout(r, 35));
  }
  throw new Error(`waitFor(${label}) timed out after ${timeoutMs}ms`);
}

async function waitForSiteNavReady(page) {
  await waitFor(
    page,
    () => {
      const nav = document.getElementById('site-nav');
      if (!nav) return true;
      const rect = nav.getBoundingClientRect();
      return rect.top >= 0 && rect.height > 0;
    },
    3000,
    '#site-nav entrance settled'
  );
}

async function dismissIntro(page) {
  await page.evalJs(() => {
    const btn = document.getElementById('btn-skip-intro');
    if (btn) btn.click();
  });
  await waitFor(
    page,
    () => !document.body.classList.contains('is-intro-locked'),
    5000,
    'intro unlocked'
  );
  const onStorefront = await page.evalJs(
    () => !window.location.hash.startsWith('#/explore') && !window.location.hash.startsWith('#/product/')
  );
  if (onStorefront) {
    await waitForSiteNavReady(page);
  }
}

let fileOwnsSnapshot = null;

function claimFileSnapshot() {
  if (fileOwnsSnapshot === null) {
    fileOwnsSnapshot = !dbGuard.snapshotted;
    if (fileOwnsSnapshot) {
      dbGuard.snapshot();
    }
  }
  return fileOwnsSnapshot;
}

async function clearBrowserSessionCookie(page, baseUrl = null) {
  await page.cdpSend('Network.clearBrowserCookies');
  if (baseUrl) {
    try {
      await page.cdpSend('Storage.clearDataForOrigin', {
        origin: new URL(baseUrl).origin,
        storageTypes: 'local_storage'
      });
    } catch (_) {}
  }
  await page.evalJs(() => {
    try {
      localStorage.removeItem('nefertum:has_session');
      localStorage.removeItem('nefertum:cart');
      localStorage.removeItem('nefertum:wishlist');
    } catch (_) {}
  });
}

async function openCleanPage(browser, baseUrl = null) {
  const page = await browser.newPage();
  await clearBrowserSessionCookie(page, baseUrl);
  return page;
}

async function clickInstant(page, sel, clickOpts = {}) {
  await page.waitForSelector(sel, clickOpts.timeoutMs ?? 5000);
  await page.evalJs(s => {
    document.querySelector(s)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  }, sel);
  await page.click(sel, clickOpts);
}

describe('Tier 3A: Backend Cross-Feature Pairwise Integration', () => {
  let server = null;
  let adminClient = null;
  let workerClient = null;

  before(async () => {
    claimFileSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
    adminClient = await server.createSessionClient('admin');
    workerClient = await server.createSessionClient('worker');
  });

  after(async () => {
    await server?.stop().catch(() => {});
    server = null;
    if (fileOwnsSnapshot) {
      await dbGuard.restore();
    } else {
      dbGuard.resetCleanSeed();
    }
  });

  test('[T3-01] (F9,F15) Checkout multi-oil blend -> stock deduction -> admin cancel -> idempotent stock restore', async () => {
    const beforeStockRes = await workerClient.get('/api/products/stock');
    assert.equal(beforeStockRes.status, 200);
    const before234 = beforeStockRes.json.stock['NAT-234'];
    const before235 = beforeStockRes.json.stock['NAT-235'];
    assert.equal(typeof before234, 'number');
    assert.equal(typeof before235, 'number');

    const orderIp = server.nextIp('t3-01');
    const orderRes = await server.request('POST', '/api/orders', {
      ip: orderIp,
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Blend Patron',
        phone: '01712345678',
        address: 'House 10, Road 45, Gulshan 2',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'cod',
        items: [
          {
            id: 'NAT-234-blend',
            name: 'Apple & Banana Musk Custom Blend',
            range: 'atelier',
            format: 'Flacon (50ml)',
            sizeMl: 50,
            blendOilIds: ['NAT-234', 'NAT-235'],
            price: 1, // tampered client price; server must compute round50(avg(750,750)+250) = 1000
            qty: 2
          }
        ]
      }
    });
    assert.equal(orderRes.status, 201);
    const order = orderRes.json.order;
    assert.equal(order.rawSubtotal, 2000);
    assert.equal(order.items[0].price, 1000);

    const midStockRes = await workerClient.get('/api/products/stock');
    assert.equal(midStockRes.status, 200);
    assert.equal(midStockRes.json.stock['NAT-234'], before234 - 2);
    assert.equal(midStockRes.json.stock['NAT-235'], before235 - 2);

    const cancelRes = await workerClient.put(`/api/orders/${encodeURIComponent(order.orderId)}/status`, {
      status: 'cancelled'
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.order.status, 'cancelled');
    assert.equal(cancelRes.json.order.stockRestored, true);

    const afterStockRes = await workerClient.get('/api/products/stock');
    assert.equal(afterStockRes.json.stock['NAT-234'], before234);
    assert.equal(afterStockRes.json.stock['NAT-235'], before235);

    // Repeat cancel / admin re-submission must never double-restore stock
    await adminClient.put(`/api/orders/${encodeURIComponent(order.orderId)}/status`, {
      status: 'cancelled'
    });
    const repeatStockRes = await workerClient.get('/api/products/stock');
    assert.equal(repeatStockRes.json.stock['NAT-234'], before234);
    assert.equal(repeatStockRes.json.stock['NAT-235'], before235);
  });

  test('[T3-02] (F9,F14) Admin custom product creation -> storefront checkout -> stock & analytics update', async () => {
    const baseAnalytics = await adminClient.get('/api/analytics?range=30D&channel=all');
    assert.equal(baseAnalytics.status, 200);
    const baseOrders = Number(baseAnalytics.json.totalOrders ?? baseAnalytics.json.ordersCount ?? 0);
    const baseRevenue = Number(baseAnalytics.json.totalRevenue ?? baseAnalytics.json.revenue ?? 0);

    const skuId = 'NCU-CUSTOM-T302';
    const createRes = await adminClient.post('/api/products', {
      id: skuId,
      name: 'Nile Saffron Reserve',
      brand: 'Nefertum Curated',
      range: 'curated',
      sellPriceBdt: 3500,
      stock: 5,
      size: '100ML',
      concentration: 'Extrait de Parfum'
    });
    assert.ok(createRes.status === 200 || createRes.status === 201, `Unexpected status ${createRes.status}`);

    const listRes = await adminClient.get('/api/products');
    assert.equal(listRes.status, 200);
    const createdItem = (listRes.json.products || []).find(p => p.id === skuId);
    assert.ok(createdItem, 'Custom SKU must appear in GET /api/products');
    assert.equal(createdItem.stock, 5);

    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t3-02'),
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Custom SKU Buyer',
        phone: '01812345678',
        address: 'Banani Road 11',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'cod',
        items: [
          {
            id: skuId,
            name: 'Nile Saffron Reserve',
            range: 'curated',
            format: 'Full Presentation (100ML)',
            sizeMl: 100,
            price: 10, // tampered; server must enforce 3500
            qty: 2
          }
        ]
      }
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.json.order.rawSubtotal, 7000);
    assert.equal(orderRes.json.order.finalTotal, 7000); // >= 5000 free shipping

    const afterList = await adminClient.get('/api/products');
    const updatedItem = (afterList.json.products || []).find(p => p.id === skuId);
    assert.equal(updatedItem.stock, 3);
    assert.ok(updatedItem.sold30 >= 2);

    const afterAnalytics = await adminClient.get('/api/analytics?range=30D&channel=all');
    assert.equal(afterAnalytics.status, 200);
    const afterOrders = Number(afterAnalytics.json.totalOrders ?? afterAnalytics.json.ordersCount ?? 0);
    const afterRevenue = Number(afterAnalytics.json.totalRevenue ?? afterAnalytics.json.revenue ?? 0);
    assert.equal(afterOrders, baseOrders + 1);
    assert.equal(afterRevenue, baseRevenue + 7000);
  });

  test('[T3-03] (F10,F13) Patron registration + order -> verified review -> public PII strip', async () => {
    const patronIp = server.nextIp('t3-03');
    const regRes = await server.request('POST', '/api/auth/register', {
      ip: patronIp,
      headers: { Origin: server.baseUrl },
      body: {
        name: 'Ayesha Rahman',
        email: 'ayesha.t303@example.com',
        phone: '01755667788',
        password: 'PatronPass#2026'
      }
    });
    assert.equal(regRes.status, 201);
    const cookie = regRes.cookies.nefertum_session;
    assert.ok(cookie);

    const orderRes = await server.request('POST', '/api/orders', {
      ip: patronIp,
      cookie,
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Ayesha Rahman',
        phone: '01755667788',
        address: 'Dhanmondi 27',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'cod',
        items: [
          {
            id: 'NCU-0001',
            name: SKU_FIXTURES['NCU-0001'].name,
            range: 'curated',
            format: 'Decant Atomizer (5ml)',
            sizeMl: 5,
            qty: 1
          }
        ]
      }
    });
    assert.equal(orderRes.status, 201);

    const revRes = await server.request('POST', '/api/reviews', {
      ip: patronIp,
      cookie,
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NCU-0001',
        authorName: 'Ayesha Rahman',
        rating: 5,
        title: 'Authentic sillage',
        comment: 'Lasted all evening in Dhaka humidity.',
        format: 'Decant Atomizer (5ml)',
        formatPurchased: 'Decant Atomizer (5ml)'
      }
    });
    assert.equal(revRes.status, 201);
    assert.equal(revRes.json.review.verifiedPurchase, true);
    assert.match(String(revRes.json.review.formatPurchased || revRes.json.review.format || ''), /5ml/i);

    const pubRes = await server.request('GET', '/api/reviews/NCU-0001', {
      ip: server.nextIp('t3-03-pub')
    });
    assert.equal(pubRes.status, 200);
    const reviews = pubRes.json.reviews || pubRes.json.summary?.reviews || [];
    const target = reviews.find(r => r.title === 'Authentic sillage');
    assert.ok(target, 'Submitted review must be returned by public GET /api/reviews/NCU-0001');
    assert.equal(target.verifiedPurchase, true);
    assert.equal('userId' in target, false, 'Public reviews must strip userId');
    assert.equal('phone' in target, false, 'Public reviews must strip phone');
    assert.equal('email' in target, false, 'Public reviews must strip email');
  });

  test('[T3-04] (F8,F9,F15) bKash + coupon + gift wrap checkout -> status advance -> public tracker & escaped HTML invoice', async () => {
    const xssGiftNote = XSS_VECTORS[0]; // <img src=x onerror=alert(1)>
    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t3-04'),
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Tariq Mahmud',
        phone: '+880 1712-998877',
        address: 'Secret Street 42, Gulshan',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'bkash',
        paymentDetails: PAYMENT_FIXTURES.valid.bkash.paymentDetails,
        couponCode: 'DECANT8',
        giftWrap: true,
        giftNote: xssGiftNote,
        items: [
          {
            id: 'A1',
            name: SKU_FIXTURES.A1.name,
            range: 'atelier',
            format: '50ml Flacon',
            sizeMl: 50,
            qty: 2
          }
        ]
      }
    });
    assert.equal(orderRes.status, 201);
    const order = orderRes.json.order;
    assert.equal(order.paymentDetails?.trxId, PAYMENT_FIXTURES.valid.bkash.expectedNormalizedTrxId);

    const paidRes = await workerClient.put(`/api/orders/${encodeURIComponent(order.orderId)}/status`, {
      status: 'paid'
    });
    assert.equal(paidRes.status, 200);
    const packedRes = await workerClient.put(`/api/orders/${encodeURIComponent(order.orderId)}/status`, {
      status: 'packed'
    });
    assert.equal(packedRes.status, 200);

    const trackRes = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(order.orderId)}&phone=01712998877`,
      { ip: server.nextIp('t3-04-track') }
    );
    assert.equal(trackRes.status, 200);
    const tracking = trackRes.json.tracking || trackRes.json.order;
    assert.equal(tracking.status, 'packed');
    assert.equal(tracking.stageIndex, 2);
    assert.equal(tracking.stages.length, 5);
    assert.equal(tracking.couponCode, 'DECANT8');
    assert.equal(tracking.giftWrap, true);
    assert.equal(tracking.trxId, PAYMENT_FIXTURES.valid.bkash.expectedNormalizedTrxId);
    assert.equal('address' in tracking, false, 'Public tracker must omit street address');
    assert.equal('phone' in tracking, false, 'Public tracker must omit recipient phone');

    const invRes = await server.request(
      'GET',
      `/api/orders/${encodeURIComponent(order.orderId)}/invoice?phone=01712998877`,
      { ip: server.nextIp('t3-04-inv') }
    );
    assert.equal(invRes.status, 200);
    assert.match(String(invRes.headers['cache-control'] || ''), /no-store/i);
    assert.match(String(invRes.headers['x-robots-tag'] || ''), /noindex/i);
    assert.equal(invRes.rawText.includes(xssGiftNote), false, 'Raw XSS payload must not appear in invoice HTML');
    assert.ok(invRes.rawText.includes('&lt;img'), 'Escaped giftNote must appear in invoice HTML');
  });

  test('[T3-05] (F7,F10,F14) Atelier commission scoping -> staff workflow transition -> patron visibility', async () => {
    const regA = await server.request('POST', '/api/auth/register', {
      ip: server.nextIp('t3-05-a'),
      headers: { Origin: server.baseUrl },
      body: { name: 'Patron Alpha', email: 'alpha.t305@example.com', phone: '01711112222', password: 'PatronPass#2026' }
    });
    const regB = await server.request('POST', '/api/auth/register', {
      ip: server.nextIp('t3-05-b'),
      headers: { Origin: server.baseUrl },
      body: { name: 'Patron Beta', email: 'beta.t305@example.com', phone: '01711113333', password: 'PatronPass#2026' }
    });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);
    const cookieA = regA.cookies.nefertum_session;
    const cookieB = regB.cookies.nefertum_session;

    const commA = await server.request('POST', '/api/commissions', {
      ip: server.nextIp('t3-05-ca'),
      cookie: cookieA,
      headers: { Origin: server.baseUrl },
      body: {
        patronName: 'Patron Alpha',
        phone: '01711112222',
        email: 'alpha.t305@example.com',
        accordFamily: 'Woody · Sylhet Wild Agarwood',
        occasion: 'Wedding / Celebration',
        inscription: 'ALPHA-2026',
        notes: 'Deep oud & rose'
      }
    });
    assert.equal(commA.status, 201);
    const commAId = commA.json.commission.id;

    const commGuest = await server.request('POST', '/api/commissions', {
      ip: server.nextIp('t3-05-cg'),
      headers: { Origin: server.baseUrl },
      body: {
        patronName: 'Guest Patron',
        phone: '01811114444',
        accordFamily: 'Floral',
        occasion: 'Personal Signature',
        inscription: 'GUEST-2026'
      }
    });
    assert.equal(commGuest.status, 201);

    const listB = await server.request('GET', '/api/commissions', {
      ip: server.nextIp('t3-05-lb'),
      cookie: cookieB
    });
    assert.equal(listB.status, 200);
    assert.equal((listB.json.commissions || []).length, 0);

    const listStaff = await workerClient.get('/api/commissions');
    assert.equal(listStaff.status, 200);
    assert.ok((listStaff.json.commissions || []).length >= 2);

    const upd = await workerClient.put(`/api/admin/commissions/${encodeURIComponent(commAId)}`, {
      status: 'compounding'
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.commission.status, 'compounding');

    const listA = await server.request('GET', '/api/commissions', {
      ip: server.nextIp('t3-05-la'),
      cookie: cookieA
    });
    assert.equal(listA.status, 200);
    const seenA = (listA.json.commissions || []).find(c => c.id === commAId);
    assert.ok(seenA);
    assert.equal(seenA.status, 'compounding');
  });

  test('[T3-06] (F5,F14) Newsletter subscription -> admin subscriber list & customer aggregation deduplication', async () => {
    const emailRaw = '  Merged.Patron.T306@Example.COM  ';
    const emailNorm = 'merged.patron.t306@example.com';

    const subRes = await server.request('POST', '/api/newsletter', {
      ip: server.nextIp('t3-06-sub'),
      headers: { Origin: server.baseUrl },
      body: { email: emailRaw, source: 'footer', consent: true }
    });
    assert.equal(subRes.status, 201);

    const regRes = await server.request('POST', '/api/auth/register', {
      ip: server.nextIp('t3-06-reg'),
      headers: { Origin: server.baseUrl },
      body: {
        name: 'Merged Patron',
        email: emailNorm,
        phone: '01733445566',
        password: 'PatronPass#2026'
      }
    });
    assert.equal(regRes.status, 201);

    const adminSub = await adminClient.get('/api/admin/newsletter');
    assert.equal(adminSub.status, 200);
    const subRecord = (adminSub.json.subscribers || []).find(s => s.email === emailNorm);
    assert.ok(subRecord, 'Normalized email must exist in GET /api/admin/newsletter');
    assert.ok(subRecord.consentedAt, 'consentedAt timestamp must be persisted');

    const custRes = await adminClient.get('/api/customers');
    assert.equal(custRes.status, 200);
    const matches = (custRes.json.customers || []).filter(c => String(c.email || '').toLowerCase() === emailNorm);
    assert.equal(matches.length, 1, 'Merged subscriber + registered patron must not create duplicate customer entries');
  });

  test('[T3-07] (F9,F11,F13) Catalog brands/accords discovery -> 3-oil Atelier blend formula parity with server', async () => {
    const [brandsRes, accordsRes, catalogRes] = await Promise.all([
      server.request('GET', '/api/brands', { ip: server.nextIp('t3-07-b') }),
      server.request('GET', '/api/accords', { ip: server.nextIp('t3-07-a') }),
      server.request('GET', '/api/catalog?range=atelier&limit=100', { ip: server.nextIp('t3-07-c') })
    ]);
    assert.equal(brandsRes.status, 200);
    assert.ok(Array.isArray(brandsRes.json.brands) && brandsRes.json.brands.length > 0);
    assert.equal(accordsRes.status, 200);
    assert.equal(accordsRes.json.total, 53);
    assert.equal(catalogRes.status, 200);

    const items = catalogRes.json.items || catalogRes.json.products || [];
    const oil1 = items.find(i => i.id === 'NAT-234');
    const oil2 = items.find(i => i.id === 'NAT-235');
    const oil3 = items.find(i => i.id === 'NAT-236');
    assert.ok(oil1 && oil2 && oil3);

    const avgSell = Math.round((oil1.sellPrices['50ml'] + oil2.sellPrices['50ml'] + oil3.sellPrices['50ml']) / 3);
    const expectedUnit = Math.round((avgSell + 250) / 50) * 50; // 1550

    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t3-07-ord'),
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Blend Parity Patron',
        phone: '01744556677',
        address: 'Gulshan 1',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'cod',
        items: [
          {
            id: 'NAT-234-blend',
            blendOilIds: ['NAT-234', 'NAT-235', 'NAT-236'],
            format: 'Flacon (50ml)',
            sizeMl: 50,
            price: 99, // tampered
            qty: 1
          }
        ]
      }
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.json.order.items[0].price, expectedUnit);
  });

  test('[T3-08] (F10,F14,F16) CSRF + RBAC + Session cookie lifecycle', async () => {
    const sess = await server.createSessionClient('admin');
    const cookieDetails = sess.loginResponse.cookieDetails.nefertum_session;
    assert.equal(cookieDetails.httpOnly, true);
    assert.equal(String(cookieDetails.sameSite).toLowerCase(), 'lax');

    // Cross-origin CSRF attempt with valid admin session cookie must be blocked 403
    for (const vec of CSRF_VECTORS) {
      const csrfRes = await server.request('POST', '/api/products', {
        ip: sess.ip,
        cookie: sess.cookie,
        headers: vec.headers,
        body: { id: 'NCU-CSRF-BAD', name: 'Blocked', range: 'curated', sellPriceBdt: 1000, stock: 1 }
      });
      assert.equal(csrfRes.status, 403, `Expected 403 for ${vec.name}`);
    }

    // Same-origin mutation succeeds
    const okRes = await sess.post('/api/products', {
      id: 'NCU-CSRF-OK',
      name: 'Allowed Admin SKU',
      range: 'curated',
      sellPriceBdt: 2200,
      stock: 4
    });
    assert.ok(okRes.status === 200 || okRes.status === 201);

    const oldCookie = sess.cookie;
    const logoutRes = await sess.logout();
    assert.equal(logoutRes.status, 200);
    const clearDet = logoutRes.cookieDetails.nefertum_session;
    assert.equal(clearDet.maxAge, 0);
    assert.equal(clearDet.httpOnly, true);

    // Replaying invalidated cookie returns 401
    const replayMe = await server.request('GET', '/api/auth/me', {
      ip: server.nextIp('t3-08-replay'),
      cookie: oldCookie
    });
    assert.equal(replayMe.status, 401);
  });
});

describe('Tier 3B: UI/CDP Cross-Feature Pairwise Integration', () => {
  let server = null;
  let browser = null;

  before(async () => {
    claimFileSnapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
    browser = await launchBrowser();
  });

  after(async () => {
    await browser?.close().catch(() => {});
    browser = null;
    await server?.stop().catch(() => {});
    server = null;
    if (fileOwnsSnapshot) {
      await dbGuard.restore();
    } else {
      dbGuard.resetCleanSeed();
    }
  });

  function skipIfNoBrowser(t) {
    if (!browser || !browser.available) {
      t.skip(browser?.reason || 'Headless Chrome/Edge unavailable');
      return true;
    }
    return false;
  }

  test('[T3-09] (F1,F2) RubberSegment #tab-vault <-> Live Catalog decant filter & grid toggle', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/`);
      await dismissIntro(page);
      await waitFor(
        page,
        () =>
          document.querySelectorAll('#products-track .s-card').length > 0 &&
          Boolean(document.querySelector('#shop-range-tabs[data-rubber-mounted="true"] .rubber-segment')),
        7000,
        'catalog + RubberSegment mount'
      );

      const vaultPlacement = await page.evalJs(() => {
        const tabs = document.querySelectorAll('#tab-vault');
        const container = document.getElementById('shop-range-tabs');
        return {
          count: tabs.length,
          insideShopTabs: Boolean(container && tabs[0] && container.contains(tabs[0])),
          visible: Boolean(tabs[0] && tabs[0].offsetWidth > 0 && tabs[0].getAttribute('aria-hidden') !== 'true')
        };
      });
      assert.equal(vaultPlacement.count, 1, 'Exactly one #tab-vault element must exist');
      assert.equal(vaultPlacement.insideShopTabs, true);
      assert.equal(vaultPlacement.visible, true);

      await clickInstant(page, '#tab-vault');
      await waitFor(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'vault',
        4000,
        'rangeFilter === vault'
      );

      const vaultCheck = await page.evalJs(() => {
        const tab = document.getElementById('tab-vault');
        const cards = Array.from(document.querySelectorAll('#products-track .s-card'));
        return {
          checked: tab?.getAttribute('aria-checked') === 'true' || tab?.classList.contains('is-active'),
          cardCount: cards.length,
          hasDecantSwatches: cards.every(c => c.querySelectorAll('.s-swatch').length > 0)
        };
      });
      assert.equal(vaultCheck.checked, true);
      assert.ok(vaultCheck.cardCount > 0);
      assert.equal(vaultCheck.hasDecantSwatches, true);

      await clickInstant(page, '#btn-toggle-catalog-view');
      const gridState = await page.evalJs(() => ({
        isGrid: document.getElementById('products-track')?.classList.contains('is-grid'),
        hash: window.location.hash,
        rangeFilter: window.NefertumStore?.STATE?.rangeFilter
      }));
      assert.equal(gridState.isGrid, true);
      assert.notEqual(gridState.hash, '#/explore');
      assert.equal(gridState.rangeFilter, 'vault');
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-10] (F2,F11) Storefront family filter + bag add <-> Explore overlay bag & scroll-lock parity', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/`);
      await dismissIntro(page);
      await waitFor(page, () => document.querySelectorAll('#products-track .s-card').length > 0, 7000, 'cards');

      await page.evalJs(() => {
        localStorage.removeItem('nefertum:cart');
        const sel = document.getElementById('family-filter-select');
        sel.value = 'Woody';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await waitFor(
        page,
        () => window.NefertumStore?.STATE?.familyFilter === 'Woody',
        4000,
        'Woody family filter'
      );

      await clickInstant(page, '#products-track .s-card [data-add-bag]');
      await waitFor(
        page,
        () => document.getElementById('nav-bag-count')?.textContent?.trim() === '1',
        4000,
        'nav bag count 1'
      );

      await clickInstant(page, '#shop a[href="#/explore"]');
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        6000,
        'explore active'
      );

      const exploreBag = await page.evalJs(() => ({
        count: document.getElementById('nf-bag-count')?.textContent?.trim(),
        picsDisplay: getComputedStyle(document.getElementById('nf-bag-pics')).display,
        overflow: document.body.style.overflow
      }));
      assert.equal(exploreBag.count, '1');
      assert.notEqual(exploreBag.picsDisplay, 'none');
      assert.equal(exploreBag.overflow, 'hidden');
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-11] (F3,F13,F17) Header Search keyboard pick <-> Canonical PDP & Scroll Lock', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/`);
      await dismissIntro(page);
      await waitFor(page, () => document.querySelectorAll('#products-track .s-card').length > 0, 7000, 'catalog');

      await page.type('#header-search-input', 'Apple Musk');
      await waitFor(
        page,
        () =>
          document.getElementById('header-search-results')?.classList.contains('is-open') &&
          document.querySelectorAll('#header-search-results [data-search-pick]').length > 0,
        5000,
        'search options'
      );

      await page.pressKey('ArrowDown');
      const activeId = await page.evalJs(
        () => document.getElementById('header-search-input')?.getAttribute('aria-activedescendant')
      );
      assert.ok(activeId && activeId.startsWith('header-search-opt-'));

      await page.pressKey('Enter');
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        6000,
        'PDP opened from search'
      );

      const pdp = await page.evalJs(() => {
        const overlay = document.getElementById('nf-pdp-overlay');
        const sill = document.getElementById('nf-metric-sill-bar');
        const long = document.getElementById('nf-metric-long-bar');
        return {
          title: document.getElementById('nf-pdp-title')?.textContent?.trim(),
          hasTypo: /nerfertum/i.test(overlay?.textContent || ''),
          sillRole: sill?.getAttribute('role'),
          longRole: long?.getAttribute('role'),
          sillNow: Number(sill?.getAttribute('aria-valuenow')),
          overflow: document.body.style.overflow
        };
      });
      assert.match(pdp.title, /Apple Musk/i);
      assert.equal(pdp.hasTypo, false);
      assert.equal(pdp.sillRole, 'progressbar');
      assert.equal(pdp.longRole, 'progressbar');
      assert.ok(Number.isFinite(pdp.sillNow) && pdp.sillNow > 0);
      assert.equal(pdp.overflow, 'hidden');

      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        4000,
        'PDP closed on Escape'
      );
      const afterOverflow = await page.evalJs(() => document.body.style.overflow);
      assert.equal(afterOverflow, '');
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-12] (F2,F11,F12) Explore <-> Google Sheets Manager replace override <-> Storefront sync & restore', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await page.goto(`${server.baseUrl}/#/explore`);
      await dismissIntro(page);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        6000,
        'explore active'
      );

      await clickInstant(page, '#nf-btn-sheets');
      await waitFor(
        page,
        () => document.getElementById('modal-sheets')?.classList.contains('is-open'),
        4000,
        '#modal-sheets open'
      );

      await clickInstant(page, '#btn-sheets-google-signin');
      await waitFor(
        page,
        () => document.querySelectorAll('.s-sheets-file-btn').length > 0,
        4000,
        'Drive spreadsheet list'
      );
      await clickInstant(page, '.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]');
      await waitFor(
        page,
        () => Boolean(document.getElementById('btn-sheets-apply-replace')),
        4000,
        'Apply Replace button'
      );

      await clickInstant(page, '#btn-sheets-apply-replace');
      await waitFor(
        page,
        () =>
          document.getElementById('nf-sheets-source-banner')?.style.display !== 'none' &&
          document.querySelectorAll('#nf-grid .nf-card').length === 3,
        4000,
        'Explore updated to 3 synced sheet items'
      );

      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('modal-sheets')?.classList.contains('is-open'),
        4000,
        'sheets modal closed'
      );
      await page.evalJs(() => { window.location.hash = ''; });
      await waitFor(
        page,
        () => !document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        4000,
        'back to storefront'
      );

      const storefrontSynced = await page.evalJs(() => {
        const trackText = document.getElementById('products-track')?.textContent || '';
        return trackText.includes('Nile Blue Lotus Reserve') || trackText.includes('Dhaka Velvet Oud');
      });
      assert.equal(storefrontSynced, true, 'Storefront #products-track must sync on nefertum:catalog-override');

      await page.evalJs(() => { window.location.hash = '#/explore'; });
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        4000,
        'explore reopened'
      );
      await clickInstant(page, '#nf-banner-restore-default');
      await waitFor(
        page,
        () =>
          document.getElementById('nf-sheets-source-banner')?.style.display === 'none' &&
          document.getElementById('nf-count-all')?.textContent?.includes('2,078'),
        5000,
        'catalog restored to 2,078'
      );
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-13] (F6,F13,F17) Ritual Matcher -> Reveal matches -> Open PDP -> Scroll & Focus integrity', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/`);
      await dismissIntro(page);
      await waitFor(page, () => document.querySelectorAll('#products-track .s-card').length > 0, 7000, 'cards');

      await clickInstant(page, '#hero-open-ritual');
      await waitFor(
        page,
        () => document.getElementById('modal-ritual')?.classList.contains('is-open'),
        4000,
        'ritual modal open'
      );

      await clickInstant(page, '[data-rvibe="sovereign"]');
      await clickInstant(page, '[data-rocc="evening"]');
      await clickInstant(page, '[data-rfmt="decant"]');
      await clickInstant(page, '#btn-ritual-reveal');

      const matchCount = await page.evalJs(() => document.querySelectorAll('[data-ritual-open]').length);
      assert.equal(matchCount, 2);

      await clickInstant(page, '[data-ritual-open]');
      await waitFor(
        page,
        () =>
          !document.getElementById('modal-ritual')?.classList.contains('is-open') &&
          document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        5000,
        'PDP opened from ritual match'
      );

      const overflowWhilePdp = await page.evalJs(() => document.body.style.overflow);
      assert.equal(overflowWhilePdp, 'hidden');

      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        4000,
        'PDP closed'
      );
      const overflowAfter = await page.evalJs(() => document.body.style.overflow);
      assert.equal(overflowAfter, '');
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-14] (F10,F11,F13) Patron Auth via #nf-nav-patron <-> Concierge <-> PDP Review format & PII strip', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/#/explore`);
      await dismissIntro(page);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        6000,
        'explore active'
      );

      await clickInstant(page, '#nf-nav-patron');
      await waitFor(
        page,
        () => document.getElementById('modal-auth')?.classList.contains('is-open'),
        4000,
        '#modal-auth open'
      );

      // Expand local sign-in <details> inside #modal-auth
      await clickInstant(page, '#modal-auth details summary');
      await page.type('#auth-email', DEMO_ACCOUNTS.customer.email);
      await page.type('#auth-pass', DEMO_ACCOUNTS.customer.password);
      await clickInstant(page, '#patron-auth-form button[type="submit"]');

      await waitFor(
        page,
        () => Boolean(document.getElementById('account-portal-pane')),
        5000,
        'patron authenticated'
      );

      const patronBtnText = await page.evalJs(() => document.getElementById('nf-nav-patron')?.textContent?.trim());
      assert.match(patronBtnText, /Navid · Account/i);

      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('modal-auth')?.classList.contains('is-open'), 4000, 'auth closed');

      // Concierge launcher/panel in live DOM
      await clickInstant(page, '#customer-concierge-launcher');
      await waitFor(
        page,
        () => {
          const p = document.getElementById('customer-concierge-panel');
          return Boolean(p && !p.hidden && getComputedStyle(p).display !== 'none');
        },
        4000,
        'concierge panel visible'
      );
      await page.pressKey('Escape');

      // Navigate to PDP & submit review with selected 10ml decant
      await page.evalJs(() => { window.location.hash = '#/product/NCU-0001'; });
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        5000,
        'NCU-0001 PDP'
      );

      await page.evalJs(() => {
        const decantBtn = Array.from(document.querySelectorAll('#nf-pdp-selectors .nf-vessel-card'))
          .find(b => b.textContent.includes('10ml'));
        if (decantBtn) decantBtn.click();
      });

      await page.type('#nf-rev-name', 'Navid Chowdhury');
      await page.type('#nf-rev-headline', 'Crisp 10ml projection');
      await page.type('#nf-rev-body', 'Clean projection throughout Dhaka afternoon.');
      await clickInstant(page, '#nf-rev-submit-btn');

      await waitFor(
        page,
        () => (document.getElementById('nf-reviews-list')?.textContent || '').includes('Crisp 10ml projection'),
        5000,
        'review rendered'
      );

      const apiCheck = await server.request('GET', '/api/reviews/NCU-0001', {
        ip: server.nextIp('t3-14-rev')
      });
      assert.equal(apiCheck.status, 200);
      const rev = (apiCheck.json.reviews || apiCheck.json.summary?.reviews || []).find(
        r => r.title === 'Crisp 10ml projection'
      );
      assert.ok(rev);
      assert.match(String(rev.formatPurchased || rev.format || ''), /10ml/i);
      assert.equal('userId' in rev, false);
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-15] (F8,F13,F14,F15) Storefront COD + Review <-> Admin Ops Dock Status Advance & Review Delete <-> Tracker', async t => {
    if (skipIfNoBrowser(t)) return;
    // Seed order + review via API
    const ordRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t3-15-ord'),
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Ops Dock Patron',
        phone: '01788990011',
        address: 'House 7, Banani',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'cod',
        items: [{ id: 'A1', name: SKU_FIXTURES.A1.name, range: 'atelier', format: '50ml Flacon', sizeMl: 50, qty: 1 }]
      }
    });
    assert.equal(ordRes.status, 201);
    const orderId = ordRes.json.order.orderId;

    const revRes = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t3-15-rev'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'A1',
        authorName: 'Moderation Target',
        rating: 4,
        title: 'Moderate Me T315',
        comment: 'Review scheduled for admin removal.'
      }
    });
    assert.equal(revRes.status, 201);
    const reviewId = revRes.json.review.id;

    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin`);
      await waitFor(page, () => Boolean(document.getElementById('admin-login-form')), 5000, 'admin login form');

      await page.type('#admin-login-email', DEMO_ACCOUNTS.admin.email);
      await page.type('#admin-login-pass', DEMO_ACCOUNTS.admin.password);
      await clickInstant(page, '#admin-login-submit');

      await waitFor(
        page,
        oid =>
          window.__adminAuthenticated === true &&
          Boolean(document.querySelector(`.ops-status-select[data-order-id="${oid}"]`)),
        6000,
        'ops dock order row',
        orderId
      );

      const statusOptions = await page.evalJs(oid => {
        const sel = document.querySelector(`.ops-status-select[data-order-id="${oid}"]`);
        return Array.from(sel?.options || []).map(o => o.value);
      }, orderId);
      assert.deepEqual(statusOptions, ['pending', 'paid', 'packed', 'shipped', 'delivered', 'cancelled']);

      // Advance status to delivered and delete target review
      await page.evalJs(oid => {
        const sel = document.querySelector(`.ops-status-select[data-order-id="${oid}"]`);
        sel.value = 'delivered';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }, orderId);

      await waitFor(
        page,
        oid => {
          const row = document.querySelector(`tr[data-order-row="${oid}"]`);
          return Boolean(row && row.textContent.toUpperCase().includes('DELIVERED'));
        },
        5000,
        'order marked DELIVERED',
        orderId
      );

      await clickInstant(page, `tr[data-review-row="${reviewId}"] .btn-delete-review`);
      await waitFor(
        page,
        rid => !document.querySelector(`tr[data-review-row="${rid}"]`),
        5000,
        'review deleted in admin',
        reviewId
      );

      // Verify on storefront tracker & PDP
      await page.goto(`${server.baseUrl}/`);
      await dismissIntro(page);
      await clickInstant(page, '#btn-open-track');
      await waitFor(page, () => document.getElementById('modal-track')?.classList.contains('is-open'), 4000, 'tracker');
      await page.type('#track-order-id', orderId);
      await page.type('#track-order-phone', '01788990011');
      await clickInstant(page, '#track-order-form button[type="submit"]');

      await waitFor(
        page,
        () => (document.getElementById('track-order-result')?.textContent || '').toUpperCase().includes('DELIVERED'),
        5000,
        'tracker shows DELIVERED'
      );
      const trackerText = await page.evalJs(() => document.getElementById('track-order-result')?.textContent || '');
      assert.equal(trackerText.includes('House 7, Banani'), false, 'Tracker UI must not expose street address');

      await page.evalJs(() => { window.location.hash = '#/product/A1'; });
      await waitFor(page, () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'), 5000, 'A1 PDP');
      await waitFor(
        page,
        () => (document.getElementById('nf-reviews-list')?.textContent || '').trim().length > 0,
        4000,
        'reviews loaded'
      );
      const revListText = await page.evalJs(() => document.getElementById('nf-reviews-list')?.textContent || '');
      assert.equal(revListText.includes('Moderate Me T315'), false, 'Deleted review must not appear on PDP');
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-16] (F11,F12,F13,F17) Dark Mode & WCAG AA Contrast across Explore Inputs, Wishlist, Review Badge & Sheets Banner', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await page.goto(`${server.baseUrl}/#/explore`);
      await dismissIntro(page);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        6000,
        'explore active'
      );

      // Load mock sheet so banner is visible
      await clickInstant(page, '#nf-btn-sheets');
      await waitFor(page, () => document.getElementById('modal-sheets')?.classList.contains('is-open'), 4000, 'sheets');
      await clickInstant(page, '#btn-sheets-google-signin');
      await waitFor(page, () => Boolean(document.querySelector('.s-sheets-file-btn')), 4000, 'drive list');
      await clickInstant(page, '.s-sheets-file-btn');
      await waitFor(page, () => Boolean(document.getElementById('btn-sheets-apply-replace')), 4000, 'apply btn');
      await clickInstant(page, '#btn-sheets-apply-replace');
      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('modal-sheets')?.classList.contains('is-open'),
        4000,
        'sheets closed'
      );

      // Toggle dark mode and open filter drawer
      await clickInstant(page, '#nf-theme-toggle');
      await waitFor(
        page,
        () => document.documentElement.getAttribute('data-theme') === 'dark',
        3000,
        'dark theme enabled'
      );

      await clickInstant(page, '#nf-btn-open-filter');
      await waitFor(
        page,
        () => document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        4000,
        'filter drawer open'
      );

      const darkMetrics = await page.evalJs(() => {
        const minInput = document.getElementById('nf-sell-min-input');
        const banner = document.getElementById('nf-sheets-source-banner');
        const minStyle = getComputedStyle(minInput);
        const banStyle = getComputedStyle(banner);
        return {
          inputFg: minStyle.color,
          inputBg: minStyle.backgroundColor,
          bannerFg: banStyle.color,
          bannerBg: banStyle.backgroundColor
        };
      });
      assert.ok(
        contrastRatio(darkMetrics.inputFg, darkMetrics.inputBg) >= 4.5,
        `Dark #nf-sell-min-input contrast failed: ${JSON.stringify(darkMetrics)}`
      );
      assert.ok(
        contrastRatio(darkMetrics.bannerFg, darkMetrics.bannerBg) >= 4.5,
        `Dark #nf-sheets-source-banner contrast failed: ${JSON.stringify(darkMetrics)}`
      );

      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        4000,
        'filter drawer closed'
      );
      await page.evalJs(() => { window.location.hash = '#/product/NAT-M01'; });
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        5000,
        'PDP open'
      );
      await clickInstant(page, '#nf-pdp-wish-btn');

      const wishMetrics = await page.evalJs(() => {
        const btn = document.getElementById('nf-pdp-wish-btn');
        const st = getComputedStyle(btn);
        return {
          isWished: btn?.classList.contains('is-wished'),
          fg: st.color,
          bg: st.backgroundColor
        };
      });
      assert.equal(wishMetrics.isWished, true);
      assert.ok(
        contrastRatio(wishMetrics.fg, wishMetrics.bg) >= 4.5,
        `Dark .nf-pdp-wish-btn.is-wished contrast failed: ${JSON.stringify(wishMetrics)}`
      );
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-17] (F1,F17) Reduced-Motion Hero Counter & RubberSegment + Zero Duplicate #tab-vault', async t => {
    if (skipIfNoBrowser(t)) return;
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.equal(html.includes('id="nf-structural-scaffolding"'), false, '#nf-structural-scaffolding must be removed');
    assert.deepEqual(findDuplicateIds(html), [], 'index.html must have zero duplicate IDs');

    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.setReducedMotion(true);
      await page.goto(`${server.baseUrl}/`);
      await dismissIntro(page);
      await waitFor(
        page,
        () => Boolean(document.querySelector('#shop-range-tabs[data-rubber-mounted="true"] .rubber-segment')),
        6000,
        'RubberSegment mounted'
      );

      const state = await page.evalJs(() => ({
        counter: document.getElementById('hero-stat-counter')?.textContent?.trim(),
        tabVaultCount: document.querySelectorAll('#tab-vault').length,
        scaffolding: Boolean(document.getElementById('nf-structural-scaffolding'))
      }));
      assert.equal(state.counter, '30');
      assert.equal(state.tabVaultCount, 1);
      assert.equal(state.scaffolding, false);
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T3-18] (F4,F6,F9) Editorial Reviews Carousel -> Ritual Matcher Add -> Cart Drawer & Totals Parity', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/`);
      const hadStaleCart = await page.evalJs(() => {
        const raw = localStorage.getItem('nefertum:cart');
        localStorage.removeItem('nefertum:cart');
        localStorage.removeItem('nefertum:wishlist');
        localStorage.removeItem('nefertum:has_session');
        return Boolean(raw && raw !== '[]');
      });
      if (hadStaleCart) {
        await page.goto(`${server.baseUrl}/`);
      }
      await dismissIntro(page);
      await waitFor(
        page,
        () =>
          document.querySelectorAll('#reviews-marquee-track .s-review-card').length === 6 &&
          document.querySelectorAll('#products-track .s-card').length > 0,
        6000,
        'editorial hydrated'
      );

      await clickInstant(page, '#btn-reviews-next');
      await waitFor(
        page,
        () => (document.getElementById('reviews-carousel')?.scrollLeft || 0) > 0,
        4000,
        'reviews carousel scrolled'
      );

      await clickInstant(page, '#btn-open-ritual');
      await waitFor(page, () => document.getElementById('modal-ritual')?.classList.contains('is-open'), 4000, 'ritual open');
      await clickInstant(page, '[data-rvibe="radiant"]');
      await clickInstant(page, '[data-rocc="daily"]');
      await clickInstant(page, '[data-rfmt="bottle"]');
      await clickInstant(page, '#btn-ritual-reveal');

      await clickInstant(page, '[data-ritual-add]');
      await waitFor(
        page,
        () => !document.getElementById('modal-ritual')?.classList.contains('is-open'),
        4000,
        'ritual closed after add'
      );

      await waitForSiteNavReady(page);
      await clickInstant(page, '#nav-bag-btn');
      await waitFor(
        page,
        () => document.getElementById('cart-drawer')?.classList.contains('is-open'),
        4000,
        'cart drawer open'
      );

      const bagCheck = await page.evalJs(() => ({
        items: window.NefertumStore?.STATE?.cart || [],
        zone: window.NefertumStore?.STATE?.deliveryZone || 'inside_dhaka',
        btnText: document.getElementById('btn-place-order')?.textContent || ''
      }));
      assert.equal(bagCheck.items.length, 1);
      const expected = calculateBagTotals(bagCheck.items, { zone: bagCheck.zone });
      const normalizedText = bagCheck.btnText.replace(/,/g, '');
      assert.ok(
        normalizedText.includes(String(expected.finalTotal)),
        `Expected checkout CTA "${bagCheck.btnText}" to include ${expected.finalTotal}`
      );
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });
});
