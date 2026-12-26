import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  DB_FILE,
  DB_TEMP_FILE,
  dbGuard,
  startServer,
  httpRequest,
  createSessionClient,
  launchBrowser,
  contrastRatio,
  findDuplicateIds
} from './_harness.mjs';
import { DEMO_ACCOUNTS } from './_fixtures.mjs';

function restoreDbBytesSync(prevBytes) {
  if (!prevBytes) return;
  fs.writeFileSync(DB_TEMP_FILE, prevBytes);
  fs.renameSync(DB_TEMP_FILE, DB_FILE);
  try {
    fs.unlinkSync(path.join(path.dirname(DB_FILE), 'db.wal'));
  } catch (_) {}
}

async function waitFor(page, predicateFn, timeoutMs = 8000, label = 'condition', ...args) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await page.evalJs(predicateFn, ...args);
    if (val) return val;
    await new Promise(r => setTimeout(r, 40));
  }
  throw new Error(`waitFor(${label}) timed out after ${timeoutMs}ms`);
}

function sendRawHttp(port, rawRequest) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
      sock.write(rawRequest);
    });
    const chunks = [];
    sock.on('data', c => chunks.push(c));
    sock.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      const statusMatch = /^HTTP\/\d\.\d\s+(\d{3})/i.exec(text);
      resolve({ status: statusMatch ? Number(statusMatch[1]) : 0, text });
    });
    sock.on('error', reject);
    sock.setTimeout(5000, () => {
      sock.destroy(new Error('Raw HTTP socket timeout'));
    });
  });
}

describe('Tier 5 — White-Box Adversarial Hardening Suite', () => {
  let serverCtx;
  let adminClient;
  let customerClient;
  let browserCtx;

  before(async () => {
    dbGuard.snapshot();
    serverCtx = await startServer({ trustProxy: false });
    adminClient = await createSessionClient(serverCtx, 'admin');
    customerClient = await createSessionClient(serverCtx, 'customer');
    browserCtx = await launchBrowser();
  });

  after(async () => {
    try {
      await browserCtx?.close?.();
    } finally {
      try {
        await serverCtx?.stop?.();
      } finally {
        dbGuard.restore();
      }
    }
  });

  test('[T5-01] (F15, F8) SKU alias & blend case stock normalization blocks over-ordering and stores canonical IDs', async () => {
    // 1. Set canonical stock on NCU-0001 = 2 and NAT-234 = 1
    const s1 = await adminClient.request('PUT', '/api/products/NCU-0001/stock', { body: { stock: 2 } });
    assert.equal(s1.status, 200);
    assert.equal(s1.json.id, 'NCU-0001');
    assert.equal(s1.json.stock, 2);

    const s2 = await adminClient.request('PUT', '/api/products/NAT-234/stock', { body: { stock: 1 } });
    assert.equal(s2.status, 200);
    assert.equal(s2.json.id, 'NAT-234');
    assert.equal(s2.json.stock, 1);

    // 2. Alias 'NCU-1' with qty 3 must fail 400 (stock is 2, not default 20)
    const overAlias = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'NCU-1', name: 'Afnan Supremacy Not Only Intense', format: '100ml', qty: 3 }],
        customerName: 'Tier5 Patron',
        phone: '01711112222',
        address: 'Banani Road 11, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(overAlias.status, 400, `Expected alias NCU-1 qty 3 to reject 400, got ${overAlias.status}: ${overAlias.rawText}`);

    // 3. Lowercase alias 'ncu-0001' qty 2 succeeds and persists canonical 'NCU-0001'
    const okOrder = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'ncu-0001', name: 'Afnan Supremacy Not Only Intense', format: '100ml', qty: 2 }],
        customerName: 'Tier5 Patron',
        phone: '01711112222',
        address: 'Banani Road 11, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(okOrder.status, 201, `Expected ncu-0001 qty 2 to succeed: ${okOrder.rawText}`);
    assert.equal(okOrder.json.order.items[0].id, 'NCU-0001');

    // 4. Subsequent order for 'NCU-1' qty 1 must fail 400 because canonical NCU-0001 stock is now 0
    const depletedAlias = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'NCU-1', name: 'Afnan Supremacy Not Only Intense', format: '100ml', qty: 1 }],
        customerName: 'Tier5 Patron',
        phone: '01711112222',
        address: 'Banani Road 11, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(depletedAlias.status, 400, 'Expected depleted NCU-1 to fail 400');

    // 5. Lowercase custom blend oil IDs check and deduct canonical NAT-234 stock
    const overBlend = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{
          id: 'nat-234-blend',
          name: 'Custom Blend',
          format: '50ml Custom Blend',
          qty: 2,
          blendOilIds: ['nat-234', 'nat-235']
        }],
        customerName: 'Tier5 Blend',
        phone: '01711112222',
        address: 'Gulshan 2, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(overBlend.status, 400, 'Expected lowercase blendOilIds exceeding stock=1 to fail 400');

    const okBlend = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{
          id: 'nat-234-blend',
          name: 'Custom Blend',
          format: '50ml Custom Blend',
          qty: 1,
          blendOilIds: ['nat-234', 'nat-235']
        }],
        customerName: 'Tier5 Blend',
        phone: '01711112222',
        address: 'Gulshan 2, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(okBlend.status, 201, `Expected valid lowercase blend qty 1 to succeed: ${okBlend.rawText}`);
    assert.deepEqual(okBlend.json.order.items[0].blendOilIds, ['NAT-234', 'NAT-235']);

    const stockRes = await adminClient.request('GET', '/api/products/stock');
    assert.equal(stockRes.status, 200);
    assert.equal(stockRes.json.stock['NCU-0001'], 0);
    assert.equal(stockRes.json.stock['NAT-234'], 0);
  });

  test('[T5-02] (F7, F15) Curated decant prices preserved on sellPriceBdt update and /api/catalog syncs admin CRUD', async () => {
    // Baseline curated product before override
    const beforeProd = await httpRequest(serverCtx.baseUrl, 'GET', '/api/catalog/NCU-0001');
    assert.equal(beforeProd.status, 200);
    const orig5ml = beforeProd.json.product.decantPrices['5ml'];
    const orig10ml = beforeProd.json.product.decantPrices['10ml'];
    assert.ok(Number.isFinite(orig5ml) && orig5ml > 0 && orig5ml < 2000);
    assert.ok(Number.isFinite(orig10ml) && orig10ml > orig5ml);

    // Ensure stock available for order test
    await adminClient.request('PUT', '/api/products/NCU-0001/stock', { body: { stock: 10 } });

    // Admin updates bottle sellPriceBdt only
    const patchRes = await adminClient.request('PUT', '/api/products/NCU-0001', {
      body: { sellPriceBdt: 9999 }
    });
    assert.equal(patchRes.status, 200);

    // Single catalog GET preserves decantPrices and reasonable startingPrice
    const afterProd = await httpRequest(serverCtx.baseUrl, 'GET', '/api/catalog/NCU-0001');
    assert.equal(afterProd.status, 200);
    assert.equal(afterProd.json.product.sellPriceBdt, 9999);
    assert.equal(afterProd.json.product.decantPrices['5ml'], orig5ml);
    assert.equal(afterProd.json.product.decantPrices['10ml'], orig10ml);
    assert.equal(afterProd.json.product.startingPrice, orig5ml);

    // Ordering 5ml decant charges decant price, NOT 9999
    const decantOrd = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'NCU-0001', name: beforeProd.json.product.name, format: '5ml Decant', qty: 1 }],
        customerName: 'Tier5 Decant',
        phone: '01711112222',
        address: 'Dhanmondi 27, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(decantOrd.status, 201);
    assert.equal(decantOrd.json.order.items[0].price, orig5ml);

    // /api/catalog list reflects override without leaking cost fields
    const listUpdated = await httpRequest(serverCtx.baseUrl, 'GET', '/api/catalog?q=NCU-0001');
    assert.equal(listUpdated.status, 200);
    const listedItem = listUpdated.json.items.find(i => i.id === 'NCU-0001');
    assert.ok(listedItem);
    assert.equal(listedItem.sellPriceBdt, 9999);
    assert.equal(listedItem.decantPrices['5ml'], orig5ml);
    assert.equal(listedItem.costStorePriceBdt, undefined);

    // Admin creates custom SKU -> visible in /api/catalog
    const createRes = await adminClient.request('POST', '/api/products', {
      body: {
        id: 'NCU-T5-NEW',
        name: 'Tier5 Sanctuary Reserve',
        brand: 'Nefertum Atelier',
        range: 'atelier',
        sellPriceBdt: 3400,
        stock: 8
      }
    });
    assert.equal(createRes.status, 201);

    const searchNew = await httpRequest(serverCtx.baseUrl, 'GET', '/api/catalog?q=NCU-T5-NEW');
    assert.equal(searchNew.status, 200);
    assert.ok(searchNew.json.items.some(i => i.id === 'NCU-T5-NEW'));

    // Admin archives SKU -> excluded from /api/catalog and 404 on /api/catalog/:id
    const archRes = await adminClient.request('DELETE', '/api/products/NCU-T5-NEW');
    assert.equal(archRes.status, 200);

    const searchArchived = await httpRequest(serverCtx.baseUrl, 'GET', '/api/catalog?q=NCU-T5-NEW');
    assert.equal(searchArchived.status, 200);
    assert.equal(searchArchived.json.items.some(i => i.id === 'NCU-T5-NEW'), false);

    const singleArchived = await httpRequest(serverCtx.baseUrl, 'GET', '/api/catalog/NCU-T5-NEW');
    assert.equal(singleArchived.status, 404);
  });

  test('[T5-03] (F3, F10) Mobile 390x844 Explore & PDP topbar have zero horizontal overflow and zero control clipping', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(390, 844);
      await page.goto(`${serverCtx.baseUrl}/#/explore`);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0,
        10000,
        'explore cards on mobile'
      );

      const layout = await page.evalJs(() => {
        const overlay = document.getElementById('nf-explore-overlay');
        const ids = ['nf-btn-open-sidebar', 'nf-btn-open-filter', 'nf-theme-toggle', 'nf-btn-sheets', 'nf-btn-bag'];
        const rects = ids.map(id => {
          const el = document.getElementById(id);
          if (!el) return { id, missing: true };
          const r = el.getBoundingClientRect();
          return {
            id,
            left: Math.round(r.left),
            right: Math.round(r.right),
            width: Math.round(r.width),
            height: Math.round(r.height)
          };
        });
        return {
          docScrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          overlayScrollWidth: overlay ? overlay.scrollWidth : 0,
          overlayClientWidth: overlay ? overlay.clientWidth : 0,
          rects
        };
      });

      assert.ok(layout.docScrollWidth <= 390, `docScrollWidth ${layout.docScrollWidth} > 390`);
      assert.ok(
        layout.overlayScrollWidth <= layout.overlayClientWidth,
        `overlay overflow: ${layout.overlayScrollWidth} > ${layout.overlayClientWidth}`
      );
      for (const r of layout.rects) {
        assert.ok(!r.missing, `Missing topbar button #${r.id}`);
        assert.ok(r.width > 0 && r.height >= 24, `#${r.id} collapsed or undersized: ${JSON.stringify(r)}`);
        assert.ok(r.left >= 0 && r.right <= 390, `#${r.id} clipped outside 0..390: ${JSON.stringify(r)}`);
      }

      // Check PDP topbar & overlay at 390x844
      await page.goto(`${serverCtx.baseUrl}/#/product/NCU-0001`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        8000,
        'PDP active on mobile'
      );
      const pdpLayout = await page.evalJs(() => {
        const pdp = document.getElementById('nf-pdp-overlay');
        return {
          docScrollWidth: document.documentElement.scrollWidth,
          pdpScrollWidth: pdp ? pdp.scrollWidth : 0,
          pdpClientWidth: pdp ? pdp.clientWidth : 0
        };
      });
      assert.ok(pdpLayout.docScrollWidth <= 390, `PDP docScrollWidth ${pdpLayout.docScrollWidth} > 390`);
      assert.ok(
        pdpLayout.pdpScrollWidth <= pdpLayout.pdpClientWidth,
        `PDP overlay overflow: ${pdpLayout.pdpScrollWidth} > ${pdpLayout.pdpClientWidth}`
      );
    } finally {
      await page.close();
    }
  });

  test('[T5-04] (F3, F11, F16) Inline event-attribute XSS elimination, URL sanitization & apostrophe brand filters', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${serverCtx.baseUrl}/#/explore`);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0 &&
          document.querySelectorAll('#nf-brand-list-scroll input[name="brand_filter"]').length > 0,
        10000,
        'explore loaded'
      );
      page.clearDiagnostics();

      // 1. Verify zero inline onclick/onchange/onkeydown inside delegated containers
      const inlineCount = await page.evalJs(() => {
        const containers = [
          '#nf-grid',
          '#nf-active-tags',
          '#nf-brand-list-scroll',
          '#nf-sidebar-accords',
          '#nf-accord-cards-container'
        ];
        let count = 0;
        for (const sel of containers) {
          const root = document.querySelector(sel);
          if (!root) continue;
          count += root.querySelectorAll('[onclick],[onchange],[onkeydown]').length;
        }
        return count;
      });
      assert.equal(inlineCount, 0, 'Expected zero inline event attributes in Explore delegated containers');

      // 2. Test apostrophe brand selection (e.g. Penhaligon's or any brand with apostrophe)
      const apostropheBrandResult = await page.evalJs(() => {
        const inputs = Array.from(document.querySelectorAll('#nf-brand-list-scroll input[name="brand_filter"]'));
        const target = inputs.find(i => (i.dataset.brand || '').includes("'"));
        if (!target) return { found: false };
        target.checked = true;
        target.dispatchEvent(new Event('change', { bubbles: true }));
        return {
          found: true,
          brand: target.dataset.brand,
          activeText: document.getElementById('nf-active-tags')?.textContent || ''
        };
      });
      assert.equal(apostropheBrandResult.found, true, 'Expected at least one brand with an apostrophe');
      assert.ok(
        apostropheBrandResult.activeText.includes(apostropheBrandResult.brand),
        `Expected apostrophe brand active tag to render cleanly: ${JSON.stringify(apostropheBrandResult)}`
      );

      // 3. Test bag-badge & flyer background-image URL injection sanitization
      const xssResult = await page.evalJs(() => {
        window.__xssHit = false;
        if (window.NefertumStore?.STATE) {
          window.NefertumStore.STATE.cart = [
            {
              id: 'NCU-0001',
              name: 'XSS Test Flacon',
              format: '5ml Decant',
              price: 350,
              qty: 1,
              photo: "https://evil.test/x.jpg') ; window.__xssHit=true; //"
            },
            {
              id: 'NCU-0002',
              name: 'JS URL Flacon',
              format: '5ml Decant',
              price: 350,
              qty: 1,
              photo: 'javascript:alert(1)'
            },
            {
              id: 'NCU-0003',
              name: 'Safe Flacon',
              format: '5ml Decant',
              price: 350,
              qty: 1,
              photo: '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg'
            }
          ];
        }
        window.updateNfBagBadge?.();
        const pics = Array.from(document.querySelectorAll('#nf-bag-pics .nf-cartpill__pic'));
        return {
          xssHit: Boolean(window.__xssHit),
          picCount: pics.length,
          bgValues: pics.map(el => el.style.backgroundImage)
        };
      });
      assert.equal(xssResult.xssHit, false);
      assert.equal(xssResult.picCount, 1, 'Only safe relative image URL should render in bag pills');
      assert.ok(xssResult.bgValues[0].includes('/src/assets/images/'));

      // 4. Open PDP and verify zero inline event attributes in PDP selectors & related cards
      await page.goto(`${serverCtx.baseUrl}/#/product/NCU-0001`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-pdp-related-grid .nf-related-card').length > 0,
        8000,
        'PDP loaded for XSS check'
      );
      const pdpInlineCount = await page.evalJs(() => {
        return ['#nf-pdp-thumbs', '#nf-pdp-related-grid', '#nf-pdp-selectors', '#nf-accord-cards-container']
          .reduce((acc, s) => acc + (document.querySelector(s)?.querySelectorAll('[onclick],[onchange],[onkeydown]').length || 0), 0);
      });
      assert.equal(pdpInlineCount, 0, 'Expected zero inline event attributes in PDP delegated containers');
      assert.deepEqual(page.getPageErrors(), []);
    } finally {
      await page.close();
    }
  });

  test('[T5-05] (F13, F15) Admin delivery fees and free-delivery threshold synchronize across API and storefront UI', async () => {
    // 1. Update delivery fees and threshold
    const updRes = await adminClient.request('PUT', '/api/admin/settings', {
      body: { deliveryDhaka: 120, deliveryOutside: 220, freeDeliveryThreshold: 6000 }
    });
    assert.equal(updRes.status, 200);
    assert.equal(updRes.json.settings.deliveryDhaka, 120);
    assert.equal(updRes.json.settings.deliveryOutside, 220);
    assert.equal(updRes.json.settings.freeDeliveryThreshold, 6000);

    // 2. Verify /api/config exposes updated settings
    const cfgRes = await httpRequest(serverCtx.baseUrl, 'GET', '/api/config');
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.json.delivery.deliveryDhaka, 120);
    assert.equal(cfgRes.json.delivery.deliveryOutside, 220);
    assert.equal(cfgRes.json.delivery.freeDeliveryThreshold, 6000);

    // 3. Backend order pricing: A4 (3200) x 1 -> 3200 (<6000) Inside Dhaka => +120; A4 x 2 -> 6400 (>=6000) => +0
    // First ensure stock for A4
    await adminClient.request('PUT', '/api/products/A4/stock', { body: { stock: 10 } });
    const ordBelow = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'A4', name: 'Nefertum Sovereign', format: '50ml', qty: 1 }],
        customerName: 'Delivery Test',
        phone: '01711112222',
        address: 'Banani, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(ordBelow.status, 201);
    assert.equal(ordBelow.json.order.deliveryCost, 120);
    assert.equal(ordBelow.json.order.finalTotal, ordBelow.json.order.subtotal + 120);

    const ordOutside = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'A4', name: 'Nefertum Sovereign', format: '50ml', qty: 1 }],
        customerName: 'Delivery Outside',
        phone: '01711112222',
        address: 'Agrabad, Chattogram',
        city: 'Chattogram',
        deliveryZone: 'outside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(ordOutside.status, 201);
    assert.equal(ordOutside.json.order.deliveryCost, 220);

    const ordFree = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'A4', name: 'Nefertum Sovereign', format: '50ml', qty: 2 }],
        customerName: 'Delivery Free',
        phone: '01711112222',
        address: 'Agrabad, Chattogram',
        city: 'Chattogram',
        deliveryZone: 'outside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(ordFree.status, 201);
    assert.equal(ordFree.json.order.deliveryCost, 0);

    // 4. Verify storefront bag drawer displays updated delivery fees & threshold
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${serverCtx.baseUrl}/`);
      await page.evalJs(() => {
        document.getElementById('btn-skip-intro')?.click();
        window.NefertumStore?.addToBag?.({
          id: 'A4',
          name: 'Nefertum Sovereign',
          format: '50ml Bottle',
          price: 3200,
          qty: 1,
          photo: '/src/assets/images/nefertum_flacon_oud_1795070134997.jpg'
        });
      });
      await waitFor(
        page,
        () => {
          window.NefertumStore?.openBag?.();
          const txt = document.getElementById('cart-drawer-body')?.textContent || '';
          return txt.includes('৳120') && txt.includes('৳220');
        },
        8000,
        'bag drawer shows updated delivery fees'
      );
    } finally {
      await page.close();
    }
  });

  test('[T5-06] (F8, F15) Cancelled-order reactivation enforces stock re-deduction and safe integer qty bounds', async () => {
    await adminClient.request('PUT', '/api/products/A1/stock', { body: { stock: 3 } });

    // Place order consuming 2 units -> remaining 1
    const o1 = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'A1', name: 'Lotus Sacre', format: '50ml', qty: 2 }],
        customerName: 'Reactivate User',
        phone: '01711112222',
        address: 'Dhanmondi, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(o1.status, 201);
    const o1Id = o1.json.order.id;

    // Cancel -> stock restored to 3
    const cancelRes = await adminClient.request('PUT', `/api/orders/${o1Id}/status`, { body: { status: 'cancelled' } });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.order.stockRestored, true);

    // Second order consumes 2 -> remaining 1
    const o2 = await customerClient.request('POST', '/api/orders', {
      body: {
        items: [{ id: 'A1', name: 'Lotus Sacre', format: '50ml', qty: 2 }],
        customerName: 'Competing Buyer',
        phone: '01711112222',
        address: 'Uttara, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      }
    });
    assert.equal(o2.status, 201);

    // Attempt reactivating cancelled order (needs 2, stock is 1) -> MUST fail 400
    const badReactivate = await adminClient.request('PUT', `/api/orders/${o1Id}/status`, { body: { status: 'paid' } });
    assert.equal(badReactivate.status, 400, `Expected insufficient stock on reactivation to fail 400: ${badReactivate.rawText}`);

    // Restock A1 to 5 and reactivate -> succeeds and deducts back to 3
    await adminClient.request('PUT', '/api/products/A1/stock', { body: { stock: 5 } });
    const okReactivate = await adminClient.request('PUT', `/api/orders/${o1Id}/status`, { body: { status: 'paid' } });
    assert.equal(okReactivate.status, 200);
    assert.equal(okReactivate.json.order.stockRestored, false);

    const stockAfter = await adminClient.request('GET', '/api/products/stock');
    assert.equal(stockAfter.json.stock.A1, 3);

    // Reject scientific-notation, fractional, zero, negative, and >100 quantities
    for (const badQty of [1e21, '1e5', '1E3', 1.5, 0, -2, 101, '2abc', 'Infinity']) {
      const badRes = await customerClient.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', name: 'Lotus Sacre', format: '50ml', qty: badQty }],
          customerName: 'Bad Qty',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(badRes.status, 400, `Expected qty=${JSON.stringify(badQty)} to be rejected with 400, got ${badRes.status}`);
    }
  });

  test('[T5-07] (F3, F11, F12) Accessibility labels, keyboard targets, swatch >=24px, concierge z-index & /admin parity', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${serverCtx.baseUrl}/#/explore`);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-sidebar-accords .nf-accord-tag').length > 0,
        10000,
        'explore ready for a11y checks'
      );

      // Verify search & price inputs have accessible labels, accord tags are buttons >=24px, brand link >=24x24, swatches >=24x24, concierge z-index > 1050
      const a11yReport = await page.evalJs(() => {
        const searchLabel = document.getElementById('nf-search-input')?.getAttribute('aria-label') || '';
        const minLabel = document.getElementById('nf-sell-min-input')?.getAttribute('aria-label') || '';
        const maxLabel = document.getElementById('nf-sell-max-input')?.getAttribute('aria-label') || '';
        const accordTags = Array.from(document.querySelectorAll('#nf-sidebar-accords .nf-accord-tag')).slice(0, 6);
        const accordChecks = accordTags.map(el => {
          const r = el.getBoundingClientRect();
          return { tag: el.tagName, width: r.width, height: r.height };
        });
        const brandRect = document.querySelector('.nf-topbar__brand')?.getBoundingClientRect();
        const swatch = document.querySelector('.s-swatch');
        const swatchRect = swatch ? swatch.getBoundingClientRect() : null;
        const conciergePanel = document.getElementById('customer-concierge-panel');
        const conciergeZ = conciergePanel ? Number(getComputedStyle(conciergePanel).zIndex) : 0;
        const exploreZ = Number(getComputedStyle(document.getElementById('nf-explore-overlay')).zIndex);
        return {
          searchLabel,
          minLabel,
          maxLabel,
          accordChecks,
          brandW: brandRect ? brandRect.width : 0,
          brandH: brandRect ? brandRect.height : 0,
          swatchW: swatchRect ? swatchRect.width : 0,
          swatchH: swatchRect ? swatchRect.height : 0,
          conciergeZ,
          exploreZ
        };
      });

      assert.ok(a11yReport.searchLabel.trim().length > 0, 'Search input missing aria-label');
      assert.ok(a11yReport.minLabel.trim().length > 0, 'Min price input missing aria-label');
      assert.ok(a11yReport.maxLabel.trim().length > 0, 'Max price input missing aria-label');
      for (const ac of a11yReport.accordChecks) {
        assert.equal(ac.tag, 'BUTTON', 'Accord tag should be a native <button>');
        assert.ok(ac.height >= 24 && ac.width >= 24, `Accord button target undersized: ${JSON.stringify(ac)}`);
      }
      assert.ok(a11yReport.brandW >= 24 && a11yReport.brandH >= 24, `Topbar brand target < 24px: ${a11yReport.brandW}x${a11yReport.brandH}`);
      if (a11yReport.swatchW > 0) {
        assert.ok(a11yReport.swatchW >= 24 && a11yReport.swatchH >= 24, `Swatch < 24px: ${a11yReport.swatchW}x${a11yReport.swatchH}`);
      }
      assert.ok(
        a11yReport.conciergeZ > a11yReport.exploreZ,
        `Expected concierge z-index (${a11yReport.conciergeZ}) > explore overlay z-index (${a11yReport.exploreZ})`
      );

      // Verify PDP related card keyboard access + light/dark review badge contrast >= 4.5:1
      await customerClient.request('POST', '/api/reviews', {
        body: {
          productId: 'NCU-0001',
          authorName: 'A11y Patron',
          rating: 5,
          title: 'Verified Luxury',
          comment: 'Sublime projection and authentic batch presentation.'
        }
      });
      await page.goto(`${serverCtx.baseUrl}/#/product/NCU-0001`);
      await waitFor(
        page,
        () => document.querySelectorAll('#nf-pdp-related-grid .nf-related-card__media').length > 0 &&
          document.querySelectorAll('#nf-reviews-list .nf-review-item').length > 0,
        8000,
        'PDP related and reviews ready'
      );

      const pdpA11y = await page.evalJs(() => {
        const parseRgba = (str) => {
          const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i.exec(str || '');
          if (!m) return null;
          return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
        };
        const composite = (fg, bg) => {
          const a = fg.a ?? 1;
          return {
            r: Math.round(fg.r * a + bg.r * (1 - a)),
            g: Math.round(fg.g * a + bg.g * (1 - a)),
            b: Math.round(fg.b * a + bg.b * (1 - a))
          };
        };
        const resolveRenderedBg = (el, fallback) => {
          const layers = [];
          let cur = el;
          while (cur) {
            const parsed = parseRgba(getComputedStyle(cur).backgroundColor);
            if (parsed && parsed.a > 0) layers.push(parsed);
            if (parsed && parsed.a >= 0.99) break;
            cur = cur.parentElement;
          }
          let acc = fallback;
          for (let i = layers.length - 1; i >= 0; i--) {
            acc = composite(layers[i], acc);
          }
          return `rgb(${acc.r}, ${acc.g}, ${acc.b})`;
        };
        const media = document.querySelector('.nf-related-card__media');
        const link = document.querySelector('.nf-related-card__link');
        const badge = document.querySelector('.nf-review-item__badge');
        const lightBadge = badge
          ? { fg: getComputedStyle(badge).color, bg: resolveRenderedBg(badge, { r: 255, g: 255, b: 255 }) }
          : null;
        document.documentElement.setAttribute('data-theme', 'dark');
        const darkBadge = badge
          ? { fg: getComputedStyle(badge).color, bg: resolveRenderedBg(badge, { r: 18, g: 16, b: 14 }) }
          : null;
        document.documentElement.removeAttribute('data-theme');
        return {
          mediaRole: media?.getAttribute('role'),
          mediaTabIndex: media?.getAttribute('tabindex'),
          linkTag: link?.tagName,
          lightBadge,
          darkBadge
        };
      });
      assert.equal(pdpA11y.mediaRole, 'button');
      assert.equal(pdpA11y.mediaTabIndex, '0');
      assert.equal(pdpA11y.linkTag, 'A');
      if (pdpA11y.lightBadge) {
        const crLight = contrastRatio(pdpA11y.lightBadge.fg, pdpA11y.lightBadge.bg);
        const crDark = contrastRatio(pdpA11y.darkBadge.fg, pdpA11y.darkBadge.bg);
        assert.ok(crLight >= 4.5, `Light review badge contrast ${crLight.toFixed(2)} < 4.5`);
        assert.ok(crDark >= 4.5, `Dark review badge contrast ${crDark.toFixed(2)} < 4.5`);
      }

      // Check /admin login + desktop 1440 + mobile 390 parity
      await page.setViewport(1440, 900);
      await page.goto(`${serverCtx.baseUrl}/admin`);
      await waitFor(page, () => Boolean(document.getElementById('admin-login-email')), 6000, '/admin login form');
      await page.evalJs((em, pw) => {
        document.getElementById('admin-login-email').value = em;
        document.getElementById('admin-login-pass').value = pw;
        document.getElementById('admin-login-submit')?.click();
      }, DEMO_ACCOUNTS.admin.email, DEMO_ACCOUNTS.admin.password);
      await waitFor(
        page,
        () => Boolean(document.querySelector('a.tab[data-route="orders"]')) &&
          !document.getElementById('admin-login-email')?.offsetParent,
        8000,
        '/admin shell active'
      );

      const adminHtml = await page.evalJs(() => document.documentElement.outerHTML);
      assert.deepEqual(findDuplicateIds(adminHtml), []);

      await page.setViewport(390, 844);
      const adminMobileOverflow = await page.evalJs(() => document.documentElement.scrollWidth <= 390);
      assert.equal(adminMobileOverflow, true, 'Admin mobile 390px horizontal overflow detected');
      assert.deepEqual(page.getPageErrors(), []);
    } finally {
      await page.close();
    }
  });

  test('[T5-08] (F16) Prototype pollution, CSRF scheme/host mismatch, malformed Host & decodeURIComponent hardening', async () => {
    const s508 = await startServer({ trustProxy: false });
    try {
      const s508Admin = await createSessionClient(s508, 'admin');
      const s508Cust = await createSessionClient(s508, 'customer');

      // 1. Prototype pollution keys in JSON bodies -> 400 cleanly
      const protoOrder = await s508Cust.request('POST', '/api/orders', {
        body: '{"items":[{"id":"A1","qty":1,"__proto__":{"polluted":true}}],"customerName":"P","phone":"01711112222","address":"Dhaka","city":"Dhaka","deliveryZone":"inside_dhaka","paymentMethod":"cod"}'
      });
      assert.equal(protoOrder.status, 400);
      assert.equal(({}).polluted, undefined);

      const protoSettings = await s508Admin.request('PUT', '/api/admin/settings', {
        body: '{"constructor":{"prototype":{"polluted":true}}}'
      });
      assert.equal(protoSettings.status, 400);

      const protoCatalogGet = await httpRequest(s508.baseUrl, 'GET', '/api/catalog/__proto__');
      assert.equal(protoCatalogGet.status, 400);

      const protoStockPut = await s508Admin.request('PUT', '/api/products/__proto__/stock', { body: { stock: 10 } });
      assert.equal(protoStockPut.status, 400);

      const protoCustPut = await s508Admin.request('PUT', '/api/customers/constructor', { body: { name: 'Bad' } });
      assert.equal(protoCustPut.status, 400);

      // 2. CSRF: HTTPS Origin against plain HTTP server without TRUST_PROXY=1 must return 403
      const port = new URL(s508.baseUrl).port;
      const httpsOriginSpoof = await httpRequest(s508.baseUrl, 'POST', '/api/auth/login', {
        headers: {
          Origin: `https://127.0.0.1:${port}`,
          'X-Forwarded-Proto': 'https'
        },
        body: { email: DEMO_ACCOUNTS.customer.email, password: DEMO_ACCOUNTS.customer.password }
      });
      assert.equal(httpsOriginSpoof.status, 403);

      // 3. Malformed Host header -> clean 400 without crashing URL parser
      const badHost = await sendRawHttp(
        Number(port),
        `GET /api/catalog HTTP/1.1\r\nHost: bad host:99999\r\nConnection: close\r\n\r\n`
      );
      assert.equal(badHost.status, 400);

      // 4. Malformed URL encodings on route params -> clean 400
      for (const badRoute of [
        ['GET', '/api/catalog/%ZZ'],
        ['GET', '/api/orders/%ZZ'],
        ['PUT', '/api/orders/%ZZ/status'],
        ['PUT', '/api/admin/users/%ZZ/role']
      ]) {
        const res = await s508Admin.request(badRoute[0], badRoute[1], { body: badRoute[0] === 'PUT' ? { status: 'paid', role: 'worker' } : undefined });
        assert.equal(res.status, 400, `Expected 400 for malformed param on ${badRoute[0]} ${badRoute[1]}, got ${res.status}`);
      }
    } finally {
      await s508.stop();
    }

    // 5. Verify TRUST_PROXY=1 backward compatibility for T1/T4 (Origin: http://127.0.0.1:<port> + X-Forwarded-Proto: https)
    const trustedProxyServer = await startServer({ trustProxy: true });
    try {
      const tpRes = await httpRequest(trustedProxyServer.baseUrl, 'POST', '/api/auth/login', {
        headers: {
          Origin: trustedProxyServer.baseUrl,
          'X-Forwarded-Proto': 'https'
        },
        body: { email: DEMO_ACCOUNTS.customer.email, password: DEMO_ACCOUNTS.customer.password }
      });
      assert.equal(tpRes.status, 200);
    } finally {
      await trustedProxyServer.stop();
    }
  });

  test('[T5-10] (F9) COMBO-DUO, COMBO-TRIO, and legacy isCombo block arbitrage and cross-item spillover', async () => {
    const logicMod = await import('../../assets/editorial-logic.js');
    const { calculateBagTotals } = logicMod;

    const prevDbBytes = fs.existsSync(DB_FILE) ? fs.readFileSync(DB_FILE) : null;
    const s510 = await startServer({ trustProxy: false });
    try {
      const s510Admin = await createSessionClient(s510, 'admin');
      const s510Cust = await createSessionClient(s510, 'customer');

      // 1. Admin creates curated bottle SKU without decantPrices
      const expRes = await s510Admin.request('POST', '/api/products', {
        body: {
          id: 'NCU-EXP-1',
          name: 'Luxury Niche Reserve',
          brand: 'Maison Sovereign',
          range: 'curated',
          sellPriceBdt: 45000,
          stock: 10
        }
      });
      assert.equal(expRes.status, 201);

      // COMBO-TRIO must reject non-decant/unpriced curated bottle SKU (NCU-EXP-1)
      const badTrioExp = await s510Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'COMBO-TRIO-1',
            format: '3x 10ml Travel Decants',
            comboType: 'trio',
            comboIds: ['NCU-EXP-1', 'NCU-EXP-1', 'NCU-EXP-1'],
            isCombo: true,
            qty: 1
          }],
          customerName: 'Trio Exploit',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(badTrioExp.status, 400);

      // COMBO-TRIO must reject luxury decants exceeding Discovery Triptych tier (A7=1450, D2=1500, V5=1350)
      const badTrioLux = await s510Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'COMBO-TRIO-2',
            format: '3x 10ml Travel Decants',
            comboType: 'trio',
            comboIds: ['A7', 'D2', 'V5'],
            isCombo: true,
            qty: 1
          }],
          customerName: 'Trio Lux',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(badTrioLux.status, 400);

      // COMBO-DUO must reject cheap 5ml miniature (NCU-0079: 300 BDT, 5ml)
      const badDuoMini = await s510Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'COMBO-DUO-1',
            format: '2x 50ml Flacons',
            comboType: 'duo',
            comboIds: ['NCU-0079', 'NCU-0079'],
            isCombo: true,
            qty: 1
          }],
          customerName: 'Duo Mini',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(badDuoMini.status, 400);

      // 2. isCombo on 2ml Discovery Samples must award 0 discount and never spill over onto A7 50ml
      await s510Admin.request('PUT', '/api/products/A3/stock', { body: { stock: 100 } });
      await s510Admin.request('PUT', '/api/products/A7/stock', { body: { stock: 10 } });

      const sampleComboRes = await s510Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A3', format: '2ml Discovery Sample', qty: 2, isCombo: true }],
          customerName: 'Sample Combo',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(sampleComboRes.status, 201);
      assert.equal(sampleComboRes.json.order.rawSubtotal, 340);
      assert.equal(sampleComboRes.json.order.comboDiscount, 0);
      assert.equal(sampleComboRes.json.order.subtotal, 340);

      const spilloverRes = await s510Cust.request('POST', '/api/orders', {
        body: {
          items: [
            { id: 'A7', format: '50ml Flacon', qty: 1 },
            { id: 'A3', format: '2ml Discovery Sample', qty: 20, isCombo: true }
          ],
          customerName: 'Spillover Test',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(spilloverRes.status, 201);
      assert.equal(spilloverRes.json.order.rawSubtotal, 38500 + 3400);
      assert.equal(spilloverRes.json.order.comboDiscount, 0);
      assert.equal(spilloverRes.json.order.subtotal, 41900);
    } finally {
      await s510.stop();
      restoreDbBytesSync(prevDbBytes);
    }

    // Client calculateBagTotals mirrors server rejection of 2ml isCombo while preserving 50ml Duet pair
    const clientSamples = calculateBagTotals([
      { id: 'A3', format: '2ml Discovery Sample', price: 170, qty: 2, isCombo: true }
    ]);
    assert.equal(clientSamples.comboDiscount, 0);
    assert.equal(clientSamples.subtotal, 340);

    const clientLegit = calculateBagTotals([
      { id: 'A1', format: '50ml Flacon', price: 2450, qty: 1, isCombo: true },
      { id: 'A2', format: '50ml Flacon', price: 2850, qty: 1, isCombo: true }
    ]);
    assert.equal(clientLegit.comboDiscount, 400);
    assert.equal(clientLegit.subtotal, 4900);
  });

  test('[T5-11] (F15, F9) PUT /api/products/a1 normalizes to canonical A1 without duplicate SKU or broken checkout', async () => {
    const s511 = await startServer({ trustProxy: false });
    try {
      const s511Admin = await createSessionClient(s511, 'admin');
      const s511Cust = await createSessionClient(s511, 'customer');

      const putRes = await s511Admin.request('PUT', '/api/products/a1', {
        body: { stock: 3 }
      });
      assert.equal(putRes.status, 200);
      assert.equal(putRes.json.product.id, 'A1');
      assert.equal(putRes.json.product.sku, 'A1');
      assert.equal(putRes.json.product.stock, 3);
      assert.equal(putRes.json.product.sellPriceBdt, 2450);

      const listRes = await s511Admin.request('GET', '/api/products');
      assert.equal(listRes.status, 200);
      const a1Matches = listRes.json.products.filter(p => String(p.id).toUpperCase() === 'A1');
      assert.equal(a1Matches.length, 1, `Expected single canonical A1 product, found ${a1Matches.length}`);
      assert.equal(a1Matches[0].id, 'A1');
      assert.equal(a1Matches[0].stock, 3);

      // Over-ordering (qty 4 > stock 3) fails 400, valid order (qty 1) succeeds at authoritative 2450
      const overRes = await s511Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Flacon', qty: 4 }],
          customerName: 'Case Check',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(overRes.status, 400);

      const okRes = await s511Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }],
          customerName: 'Case Check',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(okRes.status, 201);
      assert.equal(okRes.json.order.items[0].id, 'A1');
      assert.equal(okRes.json.order.items[0].price, 2450);
    } finally {
      await s511.stop();
    }
  });

  test('[T5-12] (F9, F13, F15) Atelier/Expressions PDP vs server size prices match, 15ml does not hit 5ml, and invalid price maps return 400', async () => {
    const s512 = await startServer({ trustProxy: false });
    try {
      const s512Admin = await createSessionClient(s512, 'admin');
      const s512Cust = await createSessionClient(s512, 'customer');

      // 1. Reject invalid sellPrices / decantPrices on POST & PUT
      const invalidPayloads = [
        { id: 'BAD-NEG-1', name: 'Bad Neg', range: 'atelier', sellPriceBdt: 4000, sellPrices: { '50ml': -100 } },
        { id: 'BAD-STR-1', name: 'Bad Str', range: 'curated', sellPriceBdt: 4000, decantPrices: { '5ml': 'free' } },
        { id: 'BAD-ARR-1', name: 'Bad Arr', range: 'atelier', sellPriceBdt: 4000, sellPrices: [100] },
        { id: 'BAD-ARR-2', name: 'Bad Arr2', range: 'curated', sellPriceBdt: 4000, decantPrices: ['x'] },
        { id: 'BAD-ZERO-1', name: 'Bad Zero', range: 'atelier', sellPriceBdt: 4000, sellPrices: { '6ml': 0 } }
      ];
      for (const body of invalidPayloads) {
        const r = await s512Admin.request('POST', '/api/products', { body });
        assert.equal(r.status, 400, `Expected 400 for invalid price map on ${body.id}, got ${r.status}`);
      }

      // 2. Create atelier & expressions SKUs without explicit sellPrices
      const atRes = await s512Admin.request('POST', '/api/products', {
        body: { id: 'AT-PROBE-1', name: 'Atelier Probe', range: 'atelier', sellPriceBdt: 4000, stock: 20 }
      });
      assert.equal(atRes.status, 201);
      const exRes = await s512Admin.request('POST', '/api/products', {
        body: { id: 'EX-PROBE-1', name: 'Expressions Probe', range: 'expressions', sellPriceBdt: 2000, stock: 20 }
      });
      assert.equal(exRes.status, 201);
      const putBad = await s512Admin.request('PUT', '/api/products/AT-PROBE-1', {
        body: { sellPrices: { '30ml': -50 } }
      });
      assert.equal(putBad.status, 400);

      // Verify PDP displayed prices match server order prices for 6ml, 30ml, 50ml, 100ml
      assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
      const page = await browserCtx.newPage();
      let pdpPrices = {};
      let exPdpPrices = {};
      try {
        await page.setViewport(1440, 900);
        await page.goto(`${s512.baseUrl}/#/product/AT-PROBE-1`);
        await waitFor(
          page,
          () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
            document.querySelectorAll('#nf-pdp-selectors [data-select-size]').length === 4,
          8000,
          'AT-PROBE-1 PDP size cards'
        );
        pdpPrices = await page.evalJs(() => {
          const out = {};
          document.querySelectorAll('#nf-pdp-selectors [data-select-size]').forEach(btn => {
            out[btn.dataset.selectSize] = Number(btn.dataset.sizePrice);
          });
          return out;
        });

        await page.goto(`${s512.baseUrl}/#/product/EX-PROBE-1`);
        await waitFor(
          page,
          () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
            document.getElementById('nf-pdp-title')?.textContent?.includes('Expressions Probe'),
          8000,
          'EX-PROBE-1 PDP size cards'
        );
        exPdpPrices = await page.evalJs(() => {
          const out = {};
          document.querySelectorAll('#nf-pdp-selectors [data-select-size]').forEach(btn => {
            out[btn.dataset.selectSize] = Number(btn.dataset.sizePrice);
          });
          return out;
        });
      } finally {
        await page.close();
      }
      assert.deepEqual(pdpPrices, { '6ml': 1080, '30ml': 2920, '50ml': 4000, '100ml': 6920 });
      assert.deepEqual(exPdpPrices, { '6ml': 700, '30ml': 1500, '50ml': 2000, '100ml': 3600 });

      for (const sz of ['6ml', '30ml', '50ml', '100ml']) {
        const ordRes = await s512Cust.request('POST', '/api/orders', {
          body: {
            items: [{ id: 'AT-PROBE-1', format: `${sz} Pure Attar`, qty: 1 }],
            customerName: 'Atelier Size Check',
            phone: '01711112222',
            address: 'Dhaka',
            city: 'Dhaka',
            deliveryZone: 'inside_dhaka',
            paymentMethod: 'cod'
          }
        });
        assert.equal(ordRes.status, 201);
        assert.equal(ordRes.json.order.items[0].price, pdpPrices[sz], `Server price for ${sz} must match PDP ${pdpPrices[sz]}`);

        const exOrdRes = await s512Cust.request('POST', '/api/orders', {
          body: {
            items: [{ id: 'EX-PROBE-1', format: `${sz} Extrait`, qty: 1 }],
            customerName: 'Expressions Size Check',
            phone: '01711112222',
            address: 'Dhaka',
            city: 'Dhaka',
            deliveryZone: 'inside_dhaka',
            paymentMethod: 'cod'
          }
        });
        assert.equal(exOrdRes.status, 201);
        assert.equal(exOrdRes.json.order.items[0].price, exPdpPrices[sz], `Server price for EX ${sz} must match PDP ${exPdpPrices[sz]}`);
      }

      // 3. 'Decant 15ml' on NCU-0002 must NOT collide with '5ml' (350)
      const decant15Res = await s512Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0002', format: 'Decant 15ml', qty: 1 }],
          customerName: 'Collision Check',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(decant15Res.status, 400);
    } finally {
      await s512.stop();
    }
  });

  test('[T5-13] (F16, F13, F2) Host allowlist CSRF, depth>20 proto cap, invoice rate limit, review alias/cancelled-order & range=vault', async () => {
    const s513 = await startServer({ trustProxy: false });
    try {
      const s513Admin = await createSessionClient(s513, 'admin');
      const port = Number(new URL(s513.baseUrl).port);

      // 1. Host header spoofing matching Origin must be rejected 403
      const payload = JSON.stringify({
        items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }],
        customerName: 'Evil Host',
        phone: '01711112222',
        address: 'Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      });
      const spoofHostRes = await sendRawHttp(
        port,
        `POST /api/orders HTTP/1.1\r\nHost: evil.attacker.com\r\nOrigin: http://evil.attacker.com\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(payload)}\r\nConnection: close\r\n\r\n${payload}`
      );
      assert.equal(spoofHostRes.status, 403);

      // 2. Deep >20 level payload with __proto__ at depth 23 must return 400
      let deepObj = { ['__proto__']: { polluted: true } };
      for (let i = 0; i < 23; i++) deepObj = { nest: deepObj };
      const deepRes = await s513Admin.request('PUT', '/api/admin/settings', {
        body: JSON.stringify(deepObj)
      });
      assert.equal(deepRes.status, 400);
      assert.equal(({}).polluted, undefined);

      // 3. Cancelled order does not grant verifiedPurchase; alias 'NCU-3' normalizes into 'NCU-0003'
      const regRes = await httpRequest(s513.baseUrl, 'POST', '/api/auth/register', {
        body: {
          name: 'Cancelled Reviewer',
          email: `cancel_rev_${Date.now()}@nefertum.com.bd`,
          phone: '01799887766',
          password: 'Patron@2026!'
        }
      });
      assert.equal(regRes.status, 201);
      const token = regRes.json.token;

      await s513Admin.request('PUT', '/api/products/NCU-0003/stock', { body: { stock: 10 } });
      const ord = await httpRequest(s513.baseUrl, 'POST', '/api/orders', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          items: [{ id: 'NCU-0003', format: '100ml Full Flacon', qty: 1 }],
          customerName: 'Cancelled Reviewer',
          phone: '01799887766',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(ord.status, 201);
      const oid = ord.json.order.orderId;
      const cancelOrd = await s513Admin.request('PUT', `/api/orders/${oid}/status`, { body: { status: 'cancelled' } });
      assert.equal(cancelOrd.status, 200);

      const aliasRev = await httpRequest(s513.baseUrl, 'POST', '/api/reviews', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          productId: 'NCU-3',
          authorName: 'Cancelled Patron',
          phone: '01799887766',
          rating: 5,
          comment: 'Testing alias normalization and cancelled verifiedPurchase exclusion.'
        }
      });
      assert.equal(aliasRev.status, 201);
      assert.equal(aliasRev.json.review.productId, 'NCU-0003');
      assert.equal(aliasRev.json.review.verifiedPurchase, false);

      const canonFeed = await httpRequest(s513.baseUrl, 'GET', '/api/reviews/NCU-0003');
      assert.equal(canonFeed.status, 200);
      assert.ok(canonFeed.json.reviews.some(r => r.id === aliasRev.json.review.id));

      // 4. GET /api/orders/:id/invoice rate limit returns 429 after 30 requests from same IP
      for (let i = 0; i < 30; i++) {
        const r = await httpRequest(s513.baseUrl, 'GET', `/api/orders/${oid}/invoice?phone=01799887766`);
        assert.equal(r.status, 200);
      }
      const blockedInv = await httpRequest(s513.baseUrl, 'GET', `/api/orders/${oid}/invoice?phone=01799887766`);
      assert.equal(blockedInv.status, 429);
      assert.ok(blockedInv.headers['retry-after']);

      // 5. GET /api/catalog?range=vault filters strictly to decant/vault-eligible items
      const allCat = await httpRequest(s513.baseUrl, 'GET', '/api/catalog?limit=1');
      const vaultCat = await httpRequest(s513.baseUrl, 'GET', '/api/catalog?range=vault&limit=2500');
      assert.equal(vaultCat.status, 200);
      assert.ok(vaultCat.json.total > 0 && vaultCat.json.total < allCat.json.total);
      assert.ok(vaultCat.json.items.every(it => Boolean(it.decantPrices || it.sellPrices?.['6ml'])));
    } finally {
      await s513.stop();
    }
  });

  test('[T5-14] (F10, F11, F15) Accessible concierge input labels, stacked wholesale Escape, and admin >=24x24px targets', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1440, 900);
      // 1. Authenticate customer in browser and check concierge widget + modal input labels
      await page.goto(`${serverCtx.baseUrl}/`);
      await page.evalJs(() => document.getElementById('btn-skip-intro')?.click());
      const loginRes = await page.evalJs(async (em, pw) => {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: em, password: pw })
        });
        localStorage.setItem('nefertum:has_session', '1');
        return res.ok;
      }, DEMO_ACCOUNTS.customer.email, DEMO_ACCOUNTS.customer.password);
      assert.equal(loginRes, true);

      await page.evalJs(() => document.getElementById('customer-concierge-launcher')?.click());
      await waitFor(page, () => Boolean(document.getElementById('customer-concierge-input')), 6000, 'concierge input');
      const panelLabel = await page.evalJs(() => {
        const inp = document.getElementById('customer-concierge-input');
        const lbl = inp?.labels?.[0]?.textContent?.trim() || '';
        return (inp?.getAttribute('aria-label') || lbl).trim();
      });
      assert.ok(panelLabel.length > 0, 'Customer concierge input missing accessible label');

      // Check auth modal concierge input label, then close auth modal cleanly
      await page.evalJs(() => {
        document.getElementById('customer-concierge-close')?.click();
        document.getElementById('nav-auth-btn')?.click();
      });
      await waitFor(page, () => Boolean(document.getElementById('acc-tab-chat')), 6000, 'auth modal chat tab');
      await page.evalJs(() => document.getElementById('acc-tab-chat')?.click());
      await waitFor(page, () => Boolean(document.getElementById('concierge-msg-input')), 6000, 'auth modal chat input');
      const modalLabel = await page.evalJs(() => {
        const inp = document.getElementById('concierge-msg-input');
        const lbl = inp?.labels?.[0]?.textContent?.trim() || '';
        return (inp?.getAttribute('aria-label') || lbl).trim();
      });
      assert.ok(modalLabel.length > 0, 'Auth modal concierge input missing accessible label');
      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('modal-auth')?.classList.contains('is-open'), 5000, 'auth modal closed');

      // 2. Stacked wholesale modal Escape closes ONLY #nf-wholesale-modal and preserves #nf-pdp-overlay
      await page.goto(`${serverCtx.baseUrl}/#/product/NAT-234`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          Boolean(document.querySelector('[data-open-wholesale]')),
        8000,
        'PDP wholesale trigger'
      );
      await page.click('[data-open-wholesale]');
      await waitFor(page, () => document.getElementById('nf-wholesale-modal')?.style.display === 'flex', 5000, 'wholesale open');
      await page.pressKey('Escape');
      await waitFor(page, () => document.getElementById('nf-wholesale-modal')?.style.display === 'none', 5000, 'wholesale closed on Esc');
      const wsEscResult = await page.evalJs(() => ({
        pdpOpen: document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        focusRestored: Boolean(document.activeElement?.closest('[data-open-wholesale]'))
      }));
      assert.equal(wsEscResult.pdpOpen, true, 'Escape on wholesale modal must NOT close underlying PDP');
      assert.equal(wsEscResult.focusRestored, true, 'Escape on wholesale modal must restore focus to wholesale button');

      // 3. Admin Orders & Analytics WCAG 2.5.8 target size (>= 24x24px)
      await page.goto(`${serverCtx.baseUrl}/admin#/orders`);
      await waitFor(page, () => Boolean(document.getElementById('admin-login-email')), 6000, 'admin login');
      await page.evalJs((em, pw) => {
        document.getElementById('admin-login-email').value = em;
        document.getElementById('admin-login-pass').value = pw;
        document.getElementById('admin-login-submit')?.click();
      }, DEMO_ACCOUNTS.admin.email, DEMO_ACCOUNTS.admin.password);
      await waitFor(
        page,
        () => Boolean(document.querySelector('#ord-check-all')) &&
          document.querySelectorAll('.ord-row-check').length > 0,
        8000,
        'admin orders table populated'
      );
      const ordTargets = await page.evalJs(() => {
        const els = [
          document.getElementById('ord-check-all'),
          document.querySelector('.ord-row-check'),
          document.querySelector('button.ord-id'),
          document.querySelector('td a.link-btn')
        ].filter(Boolean);
        return els.map(el => {
          const r = el.getBoundingClientRect();
          return { cls: el.className || el.id, w: r.width, h: r.height };
        });
      });
      assert.ok(ordTargets.length >= 4, 'Expected all 4 order table interactive controls');
      for (const t of ordTargets) {
        assert.ok(t.w >= 24 && t.h >= 24, `Admin Orders target ${t.cls} undersized: ${t.w}x${t.h}`);
      }

      // Check Analytics top products link (.an-plink) >= 24x24px
      await page.goto(`${serverCtx.baseUrl}/admin#/analytics`);
      await waitFor(page, () => document.querySelectorAll('.an-plink').length > 0, 8000, 'admin analytics top products');
      const anTarget = await page.evalJs(() => {
        const el = document.querySelector('.an-plink');
        const r = el?.getBoundingClientRect();
        return r ? { w: r.width, h: r.height } : null;
      });
      assert.ok(anTarget && anTarget.w >= 24 && anTarget.h >= 24, `Analytics .an-plink undersized: ${JSON.stringify(anTarget)}`);
    } finally {
      await page.close();
    }
  });

  test('[T5-15] (F9, F15) Admin product override preserves Trio/Duo/Miniature pricing and rejects ambiguous 50ml Discovery', async () => {
    const s515 = await startServer({ trustProxy: false });
    try {
      const s515Admin = await createSessionClient(s515, 'admin');
      const s515Cust = await createSessionClient(s515, 'customer');

      // 1. Before override: A1 Trio (2450), Duo Atomizer (1450), 2ml Discovery (180) succeed; 50ml Discovery rejects 400
      const preTrio = await s515Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '3x 8ml Trio', qty: 1 }],
          customerName: 'Pre Override Trio',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(preTrio.status, 201);
      assert.equal(preTrio.json.order.rawSubtotal, 2450);

      const preAmbig = await s515Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Discovery', qty: 1 }],
          customerName: 'Ambiguous Discovery',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(preAmbig.status, 400, `Expected 50ml Discovery pre-override to return 400, got ${preAmbig.status}`);

      // 2. Admin overrides A1 stock via lowercase route (creates db.products entry) and V9 stock
      const ovA1 = await s515Admin.request('PUT', '/api/products/a1', { body: { stock: 25 } });
      assert.equal(ovA1.status, 200);
      const ovV9 = await s515Admin.request('PUT', '/api/products/V9', { body: { stock: 15 } });
      assert.equal(ovV9.status, 200);

      // 3. Post-override: A1 Trio MUST still charge 2450, Duo Atomizer MUST charge 1450, 2ml Discovery Sample 180, V9 Miniature Dab 1850
      const postTrio = await s515Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '3x 8ml Trio', qty: 1 }],
          customerName: 'Post Override Trio',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(postTrio.status, 201);
      assert.equal(postTrio.json.order.rawSubtotal, 2450);

      const postDuo = await s515Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '2x 8ml Duo Atomizer', qty: 1 }],
          customerName: 'Post Override Duo',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(postDuo.status, 201);
      assert.equal(postDuo.json.order.rawSubtotal, 1450);

      const postSample = await s515Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '2ml Discovery Sample', qty: 1 }],
          customerName: 'Post Override Sample',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(postSample.status, 201);
      assert.equal(postSample.json.order.rawSubtotal, 180);

      const postMini = await s515Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'V9', format: '5ml Collector Miniature Dab', qty: 1 }],
          customerName: 'Post Override Mini',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(postMini.status, 201);
      assert.equal(postMini.json.order.rawSubtotal, 1850);

      // 4. Post-override ambiguous '50ml Discovery' MUST reject 400
      const postAmbig = await s515Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Discovery', qty: 1 }],
          customerName: 'Post Ambiguous Discovery',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(postAmbig.status, 400, `Expected 50ml Discovery post-override to return 400, got ${postAmbig.status}`);
    } finally {
      await s515.stop();
    }
  });

  test('[T5-16] (F9, F13, F15) Admin sellPriceBdt edit syncs sellPrices across Admin, PDP, and Checkout', async () => {
    const prevDbBytes = fs.existsSync(DB_FILE) ? fs.readFileSync(DB_FILE) : null;
    const s516 = await startServer({ trustProxy: false });
    try {
      const s516Admin = await createSessionClient(s516, 'admin');
      const s516Cust = await createSessionClient(s516, 'customer');

      // 1. Create custom Atelier SKU with explicit sellPrices
      const createRes = await s516Admin.request('POST', '/api/products', {
        body: {
          id: 'NAT-PROBE-1',
          name: 'AP Atelier Parity Probe',
          brand: 'Nefertum Atelier',
          range: 'atelier',
          sellPriceBdt: 4000,
          sellPrices: { '6ml': 1080, '30ml': 2920, '50ml': 4000, '100ml': 6920 },
          stock: 10
        }
      });
      assert.equal(createRes.status, 201);

      // 2. Admin updates sellPriceBdt only (omitting sellPrices)
      const putRes = await s516Admin.request('PUT', '/api/products/NAT-PROBE-1', {
        body: { sellPriceBdt: 8000 }
      });
      assert.equal(putRes.status, 200);

      // 3. Catalog GET must return synced 50ml=8000 and 100ml=13840 (>50ml)
      const catGet = await httpRequest(s516.baseUrl, 'GET', '/api/catalog/NAT-PROBE-1');
      assert.equal(catGet.status, 200);
      assert.equal(catGet.json.product.sellPriceBdt, 8000);
      assert.equal(catGet.json.product.sellPrices['50ml'], 8000);
      assert.equal(catGet.json.product.sellPrices['100ml'], 13840);
      assert.ok(catGet.json.product.sellPrices['100ml'] > catGet.json.product.sellPrices['50ml']);

      // 4. Also verify catalog NAT-234 (base publicCatalog atelier SKU) sellPriceBdt update syncs
      const natPut = await s516Admin.request('PUT', '/api/products/NAT-234', {
        body: { sellPriceBdt: 1500 }
      });
      assert.equal(natPut.status, 200);
      const natGet = await httpRequest(s516.baseUrl, 'GET', '/api/catalog/NAT-234');
      assert.equal(natGet.status, 200);
      assert.equal(natGet.json.product.sellPriceBdt, 1500);
      assert.equal(natGet.json.product.sellPrices['50ml'], 1500);
      assert.ok(natGet.json.product.sellPrices['100ml'] > 1500);

      // Admin GET /api/products also reflects synced sellPriceBdt and sellPrices
      const adminProds = await s516Admin.request('GET', '/api/products');
      assert.equal(adminProds.status, 200);
      const adminProbe = adminProds.json.products.find(p => p.id === 'NAT-PROBE-1');
      assert.ok(adminProbe);
      assert.equal(adminProbe.sellPriceBdt, 8000);
      assert.equal(adminProbe.sellPrices['50ml'], 8000);
      assert.equal(adminProbe.sellPrices['100ml'], 13840);

      // 5. Verify PDP renders synced 50ml & 100ml prices and Checkout charges 8000
      assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
      const page = await browserCtx.newPage();
      try {
        await page.setViewport(1440, 900);
        await page.goto(`${s516.baseUrl}/#/product/NAT-PROBE-1`);
        await waitFor(
          page,
          () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
            document.querySelectorAll('#nf-pdp-selectors [data-select-size]').length === 4,
          8000,
          'NAT-PROBE-1 PDP loaded'
        );
        const pdpInfo = await page.evalJs(() => {
          const sizes = {};
          document.querySelectorAll('#nf-pdp-selectors [data-select-size]').forEach(b => {
            sizes[b.dataset.selectSize] = Number(b.dataset.sizePrice);
          });
          return {
            priceText: document.getElementById('nf-pdp-price')?.textContent || '',
            sizes
          };
        });
        assert.ok(pdpInfo.priceText.includes('8,000'), `Expected PDP price ৳8,000, got ${pdpInfo.priceText}`);
        assert.deepEqual(pdpInfo.sizes, { '6ml': 2160, '30ml': 5840, '50ml': 8000, '100ml': 13840 });
      } finally {
        await page.close();
      }

      const ordRes = await s516Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NAT-PROBE-1', format: 'Flacon (50ml)', qty: 1 }],
          customerName: 'Atelier Price Sync',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(ordRes.status, 201);
      assert.equal(ordRes.json.order.rawSubtotal, 8000);
    } finally {
      await s516.stop();
      restoreDbBytesSync(prevDbBytes);
    }
  });

  test('[T5-17] (F11, F15) Draft products are excluded from public catalog and checkout while visible in Admin', async () => {
    const s517 = await startServer({ trustProxy: false });
    try {
      const s517Admin = await createSessionClient(s517, 'admin');
      const s517Cust = await createSessionClient(s517, 'customer');

      // 1. Invalid status rejected 400
      const badSt = await s517Admin.request('POST', '/api/products', {
        body: { id: 'DRAFT-BAD-1', name: 'Bad Status', range: 'atelier', sellPriceBdt: 2000, status: 'bogus' }
      });
      assert.equal(badSt.status, 400);

      // 2. Create directly as 'draft'
      const createDraft = await s517Admin.request('POST', '/api/products', {
        body: { id: 'DRAFT-TEST-1', name: 'Unpublished Draft', range: 'atelier', sellPriceBdt: 3000, status: 'draft', stock: 10 }
      });
      assert.equal(createDraft.status, 201);
      assert.equal(createDraft.json.product.status, 'draft');

      // Public catalog search, single GET, and order checkout MUST exclude/reject draft SKU
      const searchDraft1 = await httpRequest(s517.baseUrl, 'GET', '/api/catalog?q=DRAFT-TEST-1');
      assert.equal(searchDraft1.status, 200);
      assert.equal(searchDraft1.json.items.some(i => i.id === 'DRAFT-TEST-1'), false);

      const getDraft1 = await httpRequest(s517.baseUrl, 'GET', '/api/catalog/DRAFT-TEST-1');
      assert.equal(getDraft1.status, 404);

      const ordDraft1 = await s517Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'DRAFT-TEST-1', format: '50ml Flacon', qty: 1 }],
          customerName: 'Draft Order Attempt',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(ordDraft1.status, 400);

      // Admin GET /api/products MUST still return draft SKU for editing
      const adminList1 = await s517Admin.request('GET', '/api/products');
      assert.equal(adminList1.status, 200);
      const foundAdmin = adminList1.json.products.find(p => p.id === 'DRAFT-TEST-1');
      assert.ok(foundAdmin && foundAdmin.status === 'draft');

      // 3. Transition active SKU (custom + catalog NCU-0001) -> 'draft' -> excluded publicly, then -> 'active' -> restored
      const pubRes = await s517Admin.request('PUT', '/api/products/DRAFT-TEST-1', { body: { status: 'active' } });
      assert.equal(pubRes.status, 200);
      assert.equal((await httpRequest(s517.baseUrl, 'GET', '/api/catalog/DRAFT-TEST-1')).status, 200);

      const demoteCustom = await s517Admin.request('PUT', '/api/products/DRAFT-TEST-1', { body: { status: 'draft' } });
      assert.equal(demoteCustom.status, 200);
      assert.equal((await httpRequest(s517.baseUrl, 'GET', '/api/catalog/DRAFT-TEST-1')).status, 404);

      const demoteCatalog = await s517Admin.request('PUT', '/api/products/NCU-0001', { body: { status: 'draft' } });
      assert.equal(demoteCatalog.status, 200);
      assert.equal((await httpRequest(s517.baseUrl, 'GET', '/api/catalog/NCU-0001')).status, 404);
      const searchNcu = await httpRequest(s517.baseUrl, 'GET', '/api/catalog?q=NCU-0001');
      assert.equal(searchNcu.json.items.some(i => i.id === 'NCU-0001'), false);

      // Restore NCU-0001 to active so subsequent tests have full catalog availability
      const restoreCatalog = await s517Admin.request('PUT', '/api/products/NCU-0001', { body: { status: 'active' } });
      assert.equal(restoreCatalog.status, 200);
      assert.equal((await httpRequest(s517.baseUrl, 'GET', '/api/catalog/NCU-0001')).status, 200);
    } finally {
      await s517.stop();
    }
  });

  test('[T5-18] (F15) Archiving lowercase SKU then recreating uppercase SKU does not shadow new product', async () => {
    const s518 = await startServer({ trustProxy: false });
    try {
      const s518Admin = await createSessionClient(s518, 'admin');
      const s518Cust = await createSessionClient(s518, 'customer');

      const c1 = await s518Admin.request('POST', '/api/products', {
        body: { id: 'foo-case', name: 'Lowercase SKU', range: 'atelier', sellPriceBdt: 2500, stock: 5 }
      });
      assert.equal(c1.status, 201);

      const del1 = await s518Admin.request('DELETE', '/api/products/foo-case');
      assert.equal(del1.status, 200);

      const c2 = await s518Admin.request('POST', '/api/products', {
        body: { id: 'FOO-CASE', name: 'Uppercase SKU', range: 'atelier', sellPriceBdt: 3500, stock: 5 }
      });
      assert.equal(c2.status, 201);

      const getUpper = await httpRequest(s518.baseUrl, 'GET', '/api/catalog/FOO-CASE');
      assert.equal(getUpper.status, 200);
      assert.equal(getUpper.json.product.id, 'FOO-CASE');
      assert.equal(getUpper.json.product.sellPriceBdt, 3500);

      const ordUpper = await s518Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'FOO-CASE', format: '50ml Flacon', qty: 1 }],
          customerName: 'Case Collision Patron',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(ordUpper.status, 201);
      assert.equal(ordUpper.json.order.rawSubtotal, 3500);
    } finally {
      await s518.stop();
    }
  });

  test('[T5-19] (F15) Sub-1 BDT positive prices (e.g. 0.4) are rejected 400 across create and update', async () => {
    const s519 = await startServer({ trustProxy: false });
    try {
      const s519Admin = await createSessionClient(s519, 'admin');

      const badCreates = [
        { id: 'SUB1-A', name: 'Sub1 Sell', range: 'atelier', sellPriceBdt: 0.4 },
        { id: 'SUB1-B', name: 'Sub1 Start', range: 'atelier', sellPriceBdt: 1000, startingPrice: 0.4 },
        { id: 'SUB1-C', name: 'Sub1 Map', range: 'atelier', sellPriceBdt: 1000, sellPrices: { '50ml': 0.4 } },
        { id: 'SUB1-D', name: 'Sub1 Decant', range: 'curated', sellPriceBdt: 1000, decantPrices: { '5ml': 0.4 } }
      ];
      for (const body of badCreates) {
        const res = await s519Admin.request('POST', '/api/products', { body });
        assert.equal(res.status, 400, `Expected 400 for sub-1 create ${body.id}, got ${res.status}`);
      }

      const okCreate = await s519Admin.request('POST', '/api/products', {
        body: { id: 'SUB1-OK', name: 'Valid Product', range: 'atelier', sellPriceBdt: 2000, stock: 5 }
      });
      assert.equal(okCreate.status, 201);

      for (const patch of [
        { sellPriceBdt: 0.4 },
        { startingPrice: 0.4 },
        { sellPrices: { '50ml': 0.4 } },
        { decantPrices: { '5ml': 0.4 } }
      ]) {
        const putRes = await s519Admin.request('PUT', '/api/products/SUB1-OK', { body: patch });
        assert.equal(putRes.status, 400, `Expected 400 for sub-1 update ${JSON.stringify(patch)}, got ${putRes.status}`);
      }
    } finally {
      await s519.stop();
    }
  });

  test('[T5-20] (F9) Client/server -blend isCombo parity and spaced decant formats (Decant 5 ml / 10 ml)', async () => {
    const logicMod = await import('../../assets/editorial-logic.js');
    const { calculateBagTotals } = logicMod;

    // 1. Client calculateBagTotals must exclude -blend items from legacyComboUnits and round qty to integer
    const clientBlendCombo = calculateBagTotals([
      {
        id: 'NAT-234-blend',
        format: '50ml Custom Blend',
        sizeMl: 50,
        blendOilIds: ['NAT-234', 'NAT-235'],
        isCombo: true,
        qty: 1,
        price: 1500
      },
      {
        id: 'A1',
        format: '50ml Flacon',
        isCombo: true,
        qty: 1,
        price: 2450
      }
    ]);
    assert.equal(clientBlendCombo.comboDiscount, 0);
    assert.equal(clientBlendCombo.rawSubtotal, 3950);

    const fractionalClient = calculateBagTotals([
      { id: 'A1', format: '50ml Flacon', price: 2450, qty: 1.4, isCombo: true },
      { id: 'A2', format: '50ml Flacon', price: 2850, qty: 1, isCombo: true }
    ]);
    assert.equal(fractionalClient.itemCount, 2);
    assert.equal(fractionalClient.rawSubtotal, 5300);

    const s520 = await startServer({ trustProxy: false });
    try {
      const s520Admin = await createSessionClient(s520, 'admin');
      const s520Cust = await createSessionClient(s520, 'customer');

      await s520Admin.request('PUT', '/api/products/NCU-0001/stock', { body: { stock: 10 } });
      await s520Admin.request('PUT', '/api/products/NAT-234/stock', { body: { stock: 10 } });
      await s520Admin.request('PUT', '/api/products/NAT-235/stock', { body: { stock: 10 } });
      await s520Admin.request('PUT', '/api/products/A1/stock', { body: { stock: 10 } });

      // 2. Server order with -blend isCombo + A1 isCombo must also yield comboDiscount: 0
      const srvBlendCombo = await s520Cust.request('POST', '/api/orders', {
        body: {
          items: [
            { id: 'NAT-234-blend', format: '50ml Custom Blend', sizeMl: 50, blendOilIds: ['NAT-234', 'NAT-235'], isCombo: true, qty: 1 },
            { id: 'A1', format: '50ml Flacon', isCombo: true, qty: 1 }
          ],
          customerName: 'Blend Combo Parity',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(srvBlendCombo.status, 201);
      assert.equal(srvBlendCombo.json.order.comboDiscount, 0);

      // 3. Spaced decant formats ('Decant 5 ml', 'Decant 10 ml', '6 ml') must resolve cleanly
      const spaced5 = await s520Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0001', format: 'Decant 5 ml', qty: 1 }],
          customerName: 'Spaced 5ml',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(spaced5.status, 201);

      const spaced10 = await s520Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0001', format: 'Decant 10 ml', qty: 1 }],
          customerName: 'Spaced 10ml',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(spaced10.status, 201);
      assert.ok(spaced10.json.order.rawSubtotal > spaced5.json.order.rawSubtotal);

      const spaced6 = await s520Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NAT-234', format: '6 ml', qty: 1 }],
          customerName: 'Spaced 6ml',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(spaced6.status, 201);
    } finally {
      await s520.stop();
    }
  });

  test('[T5-21] (F8, F9, F13) Non-bundle orders strip client comboIds/comboType, preventing stock inflation and fake verifiedPurchase', async () => {
    const s521 = await startServer({ trustProxy: false });
    try {
      const s521Admin = await createSessionClient(s521, 'admin');
      const s521Cust = await createSessionClient(s521, 'customer');

      await s521Admin.request('PUT', '/api/products/A1/stock', { body: { stock: 25 } });
      await s521Admin.request('PUT', '/api/products/A2/stock', { body: { stock: 18 } });
      await s521Admin.request('PUT', '/api/products/A7/stock', { body: { stock: 16 } });

      // 1. Non-bundle order attempting to inject comboIds & bogus comboType
      const injectOrd = await s521Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'A1',
            format: '2ml Discovery Sample',
            qty: 10,
            comboIds: ['A7', 'A7', 'A7'],
            comboType: 'bogus'
          }],
          customerName: 'Combo Inject Patron',
          phone: '01711112233',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(injectOrd.status, 201, `Expected 201, got ${injectOrd.status}: ${injectOrd.rawText}`);
      assert.equal(injectOrd.json.order.rawSubtotal, 1800);
      assert.equal(injectOrd.json.order.items[0].comboIds, undefined);
      assert.equal(injectOrd.json.order.items[0].comboType, undefined);

      // Spoofing comboType: 'trio' with ineligible A7 rejects 400 in bundle validator
      const trioSpoofOrd = await s521Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'A1',
            format: '2ml Discovery Sample',
            qty: 1,
            comboIds: ['A7', 'A7', 'A7'],
            comboType: 'trio'
          }],
          customerName: 'Trio Spoof',
          phone: '01711112233',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(trioSpoofOrd.status, 400);

      const midStock = await s521Admin.request('GET', '/api/products/stock');
      assert.equal(midStock.json.stock.A1, 15);
      assert.equal(midStock.json.stock.A7, 16);

      // 2. Cancelling must restore A1 (15 -> 25) and NEVER inflate A7 (>16)
      const cancelRes = await s521Admin.request('PUT', `/api/orders/${injectOrd.json.order.orderId}/status`, {
        body: { status: 'cancelled' }
      });
      assert.equal(cancelRes.status, 200);
      const afterCancelStock = await s521Admin.request('GET', '/api/products/stock');
      assert.equal(afterCancelStock.json.stock.A1, 25);
      assert.equal(afterCancelStock.json.stock.A7, 16);

      // 3. Active non-bundle order with injected comboIds must NOT grant verifiedPurchase on A7
      const revOrd = await s521Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '2ml Discovery Sample', qty: 1, comboIds: ['A7'] }],
          customerName: 'Fake Review Patron',
          phone: '01711112233',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(revOrd.status, 201);
      assert.equal(revOrd.json.order.items[0].comboIds, undefined);

      const fakeRev = await s521Cust.request('POST', '/api/reviews', {
        body: {
          productId: 'A7',
          authorName: 'Fake Review Patron',
          phone: '01711112233',
          rating: 5,
          comment: 'Trying to forge verifiedPurchase via injected comboIds.'
        }
      });
      assert.equal(fakeRev.status, 201);
      assert.equal(fakeRev.json.review.verifiedPurchase, false);

      // 4. Genuine COMBO-DUO still persists comboIds/comboType and restores both SKUs on cancel
      const duoOrd = await s521Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'COMBO-DUO-1',
            format: '2x 50ml Flacons',
            isCombo: true,
            comboType: 'duo',
            comboIds: ['A1', 'A2'],
            qty: 1
          }],
          customerName: 'Legit Duo Patron',
          phone: '01711112233',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(duoOrd.status, 201);
      assert.deepEqual(duoOrd.json.order.items[0].comboIds, ['A1', 'A2']);
      assert.equal(duoOrd.json.order.items[0].comboType, 'duo');
      const duoCancel = await s521Admin.request('PUT', `/api/orders/${duoOrd.json.order.orderId}/status`, {
        body: { status: 'cancelled' }
      });
      assert.equal(duoCancel.status, 200);
      const finalStock = await s521Admin.request('GET', '/api/products/stock');
      assert.equal(finalStock.json.stock.A1, 24);
      assert.equal(finalStock.json.stock.A2, 18);
    } finally {
      await s521.stop();
    }
  });

  test('[T5-22] (F9, F15) CATALOG_PRICES sellPriceBdt override syncs flacon50/bottle/Trio and sellPrices updates startingPrice & rejects conflicts', async () => {
    const s522 = await startServer({ trustProxy: false });
    try {
      const s522Admin = await createSessionClient(s522, 'admin');
      const s522Cust = await createSessionClient(s522, 'customer');

      // 1. Update A1 sellPriceBdt to 5000 -> flacon50, bottle, and 3x 8ml Trio must all charge 5000 (sample remains 180)
      const putA1 = await s522Admin.request('PUT', '/api/products/A1', {
        body: { sellPriceBdt: 5000, stock: 25 }
      });
      assert.equal(putA1.status, 200);

      const catA1 = await httpRequest(s522.baseUrl, 'GET', '/api/catalog/A1');
      assert.equal(catA1.status, 200);
      assert.equal(catA1.json.product.sellPriceBdt, 5000);
      assert.equal(catA1.json.product.prices.flacon50, 5000);
      assert.equal(catA1.json.product.prices.bottle, 5000);

      for (const fmt of ['50ml Flacon', 'flacon50', 'bottle', '3x 8ml Trio']) {
        const ord = await s522Cust.request('POST', '/api/orders', {
          body: {
            items: [{ id: 'A1', format: fmt, qty: 1 }],
            customerName: 'A1 Price Sync',
            phone: '01711112233',
            address: 'Dhaka',
            city: 'Dhaka',
            zone: 'inside_dhaka',
            paymentMethod: 'cod'
          }
        });
        assert.equal(ord.status, 201, `Order for ${fmt} failed: ${ord.rawText}`);
        assert.equal(ord.json.order.rawSubtotal, 5000, `Expected format '${fmt}' to charge 5000`);
      }

      const sampleOrd = await s522Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '2ml Discovery Sample', qty: 1 }],
          customerName: 'A1 Sample Check',
          phone: '01711112233',
          address: 'Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(sampleOrd.status, 201);
      assert.equal(sampleOrd.json.order.rawSubtotal, 180);

      // 2. Custom Atelier SKU sellPrices update recalculates startingPrice and rejects 50ml conflict
      const createAt = await s522Admin.request('POST', '/api/products', {
        body: {
          id: 'NAT-PROBE-2',
          name: 'Atelier Sync Probe 2',
          range: 'atelier',
          sellPriceBdt: 4000,
          sellPrices: { '6ml': 1080, '30ml': 2920, '50ml': 4000, '100ml': 6920 },
          stock: 10
        }
      });
      assert.equal(createAt.status, 201);
      assert.equal(createAt.json.product.startingPrice, 1080);

      const updMap = await s522Admin.request('PUT', '/api/products/NAT-PROBE-2', {
        body: { sellPrices: { '6ml': 1500, '100ml': 9000 } }
      });
      assert.equal(updMap.status, 200);
      assert.equal(updMap.json.product.startingPrice, 1500);

      const catProbe2 = await httpRequest(s522.baseUrl, 'GET', '/api/catalog/NAT-PROBE-2');
      assert.equal(catProbe2.status, 200);
      assert.equal(catProbe2.json.product.startingPrice, 1500);

      const conflictPut = await s522Admin.request('PUT', '/api/products/NAT-PROBE-2', {
        body: { sellPriceBdt: 5000, sellPrices: { '50ml': 9000 } }
      });
      assert.equal(conflictPut.status, 400, 'Conflicting sellPriceBdt and sellPrices[50ml] must return 400');
    } finally {
      await s522.stop();
    }
  });

  test('[T5-23] (F13, F15) Draft products (custom and catalog override) reject public reviews with 400', async () => {
    const s523 = await startServer({ trustProxy: false });
    try {
      const s523Admin = await createSessionClient(s523, 'admin');
      const s523Cust = await createSessionClient(s523, 'customer');

      // 1. Custom draft SKU rejects reviews
      const cDraft = await s523Admin.request('POST', '/api/products', {
        body: { id: 'DRAFT-REV-1', name: 'Draft Review Guard', range: 'atelier', sellPriceBdt: 3000, status: 'draft', stock: 5 }
      });
      assert.equal(cDraft.status, 201);

      const rCustomDraft = await s523Cust.request('POST', '/api/reviews', {
        body: { productId: 'DRAFT-REV-1', rating: 5, comment: 'Attempting review on custom draft SKU.' }
      });
      assert.equal(rCustomDraft.status, 400);

      // 2. Catalog SKU demoted to draft rejects reviews, then accepts once restored to active
      const demoteNcu = await s523Admin.request('PUT', '/api/products/NCU-0001', { body: { status: 'draft' } });
      assert.equal(demoteNcu.status, 200);

      const rCatDraft = await s523Cust.request('POST', '/api/reviews', {
        body: { productId: 'NCU-0001', rating: 5, comment: 'Attempting review on demoted catalog draft SKU.' }
      });
      assert.equal(rCatDraft.status, 400);

      const restoreNcu = await s523Admin.request('PUT', '/api/products/NCU-0001', { body: { status: 'active' } });
      assert.equal(restoreNcu.status, 200);

      const rCatActive = await s523Cust.request('POST', '/api/reviews', {
        body: { productId: 'NCU-0001', rating: 5, comment: 'Review succeeds once restored to active.' }
      });
      assert.equal(rCatActive.status, 201);
    } finally {
      await s523.stop();
    }
  });

  test('[T5-24] (F9, F15) Order whitespace/zone validation, PUT product status validation, and V9 client/server isCombo parity', async () => {
    const logicMod = await import('../../assets/editorial-logic.js');
    const { calculateBagTotals } = logicMod;
    const req = createRequire(import.meta.url);
    const { resolveDeliveryZone } = req('../../db.js');

    // 1. resolveDeliveryZone strictly constrains fallback to inside_dhaka | outside_dhaka
    assert.equal(resolveDeliveryZone('UnknownDistrictXYZ', 'evil_zone'), 'inside_dhaka');
    assert.equal(resolveDeliveryZone('UnknownDistrictXYZ', 'outside_dhaka'), 'outside_dhaka');

    // 2. Client calculateBagTotals excludes V9 (5ml miniature) from legacyComboUnits matching server
    const v9ClientTotals = calculateBagTotals([
      { id: 'V9', name: 'Versace Eros Miniature Dab (5ml)', format: '50ml Flacon', price: 1850, qty: 1, isCombo: true },
      { id: 'A2', name: 'Smoked Agarwood 1984', format: '50ml Flacon', price: 2850, qty: 1, isCombo: true }
    ]);
    assert.equal(v9ClientTotals.comboDiscount, 0);

    const s524 = await startServer({ trustProxy: false });
    try {
      const s524Admin = await createSessionClient(s524, 'admin');
      const s524Cust = await createSessionClient(s524, 'customer');

      await s524Admin.request('PUT', '/api/products/V9/stock', { body: { stock: 15 } });
      await s524Admin.request('PUT', '/api/products/A2/stock', { body: { stock: 15 } });

      // Server also awards comboDiscount: 0 for V9 + A2
      const v9ServerOrder = await s524Cust.request('POST', '/api/orders', {
        body: {
          items: [
            { id: 'V9', format: '50ml Flacon', qty: 1, isCombo: true },
            { id: 'A2', format: '50ml Flacon', qty: 1, isCombo: true }
          ],
          customerName: 'V9 Parity',
          phone: '01711112233',
          address: 'Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(v9ServerOrder.status, 201);
      assert.equal(v9ServerOrder.json.order.comboDiscount, 0);

      // 3. Whitespace-only customer fields rejected 400
      const wsOrd = await s524Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A2', format: '50ml Flacon', qty: 1 }],
          customerName: '   ',
          phone: '   ',
          address: '   ',
          city: '   ',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(wsOrd.status, 400);

      // 4. Unrecognized zone rejected 400
      const badZoneOrd = await s524Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A2', format: '50ml Flacon', qty: 1 }],
          customerName: 'Zone Test',
          phone: '01711112233',
          address: 'Road 11',
          city: 'UnknownDistrictXYZ',
          zone: 'evil_zone',
          paymentMethod: 'cod'
        }
      });
      assert.equal(badZoneOrd.status, 400);

      // 5. PUT /api/products/:id normalizes status ('Active' -> 'active') and rejects bogus status 400
      const normStatus = await s524Admin.request('PUT', '/api/products/NAT-234', { body: { status: 'Active' } });
      assert.equal(normStatus.status, 200);
      assert.equal(normStatus.json.product.status, 'active');

      const bogusStatus = await s524Admin.request('PUT', '/api/products/NAT-234', { body: { status: 'bogus' } });
      assert.equal(bogusStatus.status, 400);
    } finally {
      await s524.stop();
    }
  });

  test('[T5-25] (F9, F13) Custom blend ignores spoofed item.id for verifiedPurchase and rejects curated/priceOnRequest oils', async () => {
    const s525 = await startServer({ trustProxy: false });
    try {
      const s525Admin = await createSessionClient(s525, 'admin');
      const freshEmail = `t525_blend_${Date.now()}@example.com`;
      const freshPass = 'PatronBlend@2026';
      const regRes = await httpRequest(s525.baseUrl, 'POST', '/api/auth/register', {
        ip: s525.nextIp('t525-reg'),
        headers: { Origin: s525.baseUrl },
        body: { name: 'T525 Blend Spoof', email: freshEmail, phone: '01755250001', password: freshPass }
      });
      assert.equal(regRes.status, 201);
      const s525Cust = await createSessionClient(s525, { role: 'customer', email: freshEmail, password: freshPass });

      await s525Admin.request('PUT', '/api/products/NAT-234/stock', { body: { stock: 10 } });
      await s525Admin.request('PUT', '/api/products/NAT-235/stock', { body: { stock: 10 } });
      await s525Admin.request('PUT', '/api/products/NCU-0001/stock', { body: { stock: 19 } });

      // 1. Custom blend spoofing id: "NCU-0001" must canonicalize item.id to "NAT-234-blend"
      const spoofBlend = await s525Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'NCU-0001',
            isCustomBlend: true,
            blendOilIds: ['NAT-234', 'NAT-235'],
            format: '50ml Flacon',
            sizeMl: 50,
            qty: 1,
            price: 1
          }],
          customerName: 'Blend Spoof Tester',
          phone: '01755250001',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(spoofBlend.status, 201, `Expected 201, got ${spoofBlend.status}: ${spoofBlend.rawText}`);
      assert.equal(spoofBlend.json.order.items[0].id, 'NAT-234-blend');
      assert.equal(spoofBlend.json.order.items[0].range, 'atelier');
      assert.deepEqual(spoofBlend.json.order.items[0].blendOilIds, ['NAT-234', 'NAT-235']);

      const deliv = await s525Admin.request('PUT', `/api/orders/${spoofBlend.json.order.orderId}/status`, {
        body: { status: 'delivered' }
      });
      assert.equal(deliv.status, 200);

      // 2. Review on NCU-0001 must NOT receive verifiedPurchase: true
      const revRes = await s525Cust.request('POST', '/api/reviews', {
        body: {
          productId: 'NCU-0001',
          rating: 5,
          comment: 'Attempting verifiedPurchase via spoofed blend id.'
        }
      });
      assert.equal(revRes.status, 201);
      assert.equal(revRes.json.review.verifiedPurchase, false);

      // 3. Blending curated SKU (NCU-0001) or priceOnRequest SKU (NCU-0829) must return 400 and deduct 0 stock
      const curatedBlend = await s525Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'NCU-0001-blend',
            isCustomBlend: true,
            blendOilIds: ['NCU-0001', 'NAT-234'],
            format: '50ml Flacon',
            sizeMl: 50,
            qty: 1
          }],
          customerName: 'Curated Blend Reject',
          phone: '01711112233',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(curatedBlend.status, 400);

      const porBlend = await s525Cust.request('POST', '/api/orders', {
        body: {
          items: [{
            id: 'NAT-234-blend',
            isCustomBlend: true,
            blendOilIds: ['NAT-234', 'NCU-0829'],
            format: '50ml Flacon',
            sizeMl: 50,
            qty: 1
          }],
          customerName: 'POR Blend Reject',
          phone: '01711112233',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(porBlend.status, 400);

      const stockAfter = await s525Admin.request('GET', '/api/products/stock');
      assert.equal(stockAfter.json.stock['NCU-0001'], 19);
    } finally {
      await s525.stop();
    }
  });

  test('[T5-26] (F9, F11) Explore quick-add blocks priceOnRequest SKUs (NCU-0829) from adding price:0 to cart', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);
      await page.goto(`${serverCtx.baseUrl}/?autostart=1`);
      await page.evalJs(() => {
        localStorage.removeItem('nefertum:cart');
        if (window.NefertumStore?.STATE) {
          window.NefertumStore.STATE.cart = [];
        }
      });
      await page.goto(`${serverCtx.baseUrl}/#/explore`);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0,
        10000,
        'explore loaded for T5-26'
      );

      await page.evalJs(() => {
        const input = document.getElementById('nf-search-input');
        input.value = 'Bayaan For Women';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });

      await waitFor(
        page,
        () => Boolean(document.querySelector('.nf-card[data-product-id="NCU-0829"]')),
        8000,
        'NCU-0829 card rendered'
      );

      const cardState = await page.evalJs(() => {
        const card = document.querySelector('.nf-card[data-product-id="NCU-0829"]');
        const quickAddBtn = card?.querySelector('.nf-card__quick-add');
        const inquireBtn = card?.querySelector('[data-inquire-id="NCU-0829"]');
        return {
          text: card?.textContent || '',
          hasQuickAdd: Boolean(quickAddBtn),
          inquireText: inquireBtn?.textContent?.trim() || ''
        };
      });
      assert.ok(cardState.text.includes('Price on Request'));
      assert.equal(cardState.hasQuickAdd, false, 'priceOnRequest SKU without decants must not render + Bag quick-add button');
      assert.equal(cardState.inquireText, 'Inquire');

      // Direct nfQuickAdd / addToBag defense must also reject price:0 / priceOnRequest
      const bagState = await page.evalJs(() => {
        window.nfQuickAdd?.('NCU-0829');
        const addedDirect = window.NefertumStore?.addToBag?.({ id: 'NCU-0829', name: 'Bayaan For Women', price: 0 });
        let cart = [];
        try { cart = JSON.parse(localStorage.getItem('nefertum:cart') || '[]'); } catch (_) {}
        return {
          addedDirect,
          cart,
          navBagCount: document.getElementById('nav-bag-count')?.textContent?.trim() || '0'
        };
      });
      assert.equal(bagState.addedDirect, false);
      assert.equal(bagState.cart.length, 0, 'nefertum:cart must remain empty for priceOnRequest SKU');
      assert.equal(bagState.navBagCount, '0');
    } finally {
      await page.close();
    }
  });

  test('[T5-27] (F13, F15) GET /api/catalog/:id syncs curated variants[0].price after admin sellPriceBdt override', async () => {
    const s527 = await startServer({ trustProxy: false });
    try {
      const s527Admin = await createSessionClient(s527, 'admin');
      const updRes = await s527Admin.request('PUT', '/api/products/NCU-0001', {
        body: { sellPriceBdt: 7777 }
      });
      assert.equal(updRes.status, 200);

      const singleRes = await httpRequest(s527.baseUrl, 'GET', '/api/catalog/NCU-0001');
      assert.equal(singleRes.status, 200);
      assert.equal(singleRes.json.product.sellPriceBdt, 7777);
      assert.ok(Array.isArray(singleRes.json.product.variants) && singleRes.json.product.variants.length > 0);
      assert.equal(singleRes.json.product.variants[0].price, 7777);

      const listRes = await httpRequest(s527.baseUrl, 'GET', '/api/catalog?q=NCU-0001');
      assert.equal(listRes.status, 200);
      const listed = listRes.json.items.find(i => i.id === 'NCU-0001');
      assert.equal(listed.variants[0].price, 7777);
    } finally {
      await s527.stop();
    }
  });

  test('[T5-28] (F9) COMBO-DUO/TRIO enforce distinct SKUs, strict bundle ID prefix, and COD Bangladesh phone format', async () => {
    const s528 = await startServer({ trustProxy: false });
    try {
      const s528Admin = await createSessionClient(s528, 'admin');
      const s528Cust = await createSessionClient(s528, 'customer');

      await s528Admin.request('PUT', '/api/products/NAT-234/stock', { body: { stock: 10 } });
      await s528Admin.request('PUT', '/api/products/NAT-235/stock', { body: { stock: 10 } });
      await s528Admin.request('PUT', '/api/products/NCU-0001/stock', { body: { stock: 10 } });
      await s528Admin.request('PUT', '/api/products/NCU-0002/stock', { body: { stock: 10 } });

      // 1. Duplicate SKUs in COMBO-DUO (exact & alias) -> 400
      for (const pair of [['NAT-234', 'NAT-234'], ['NAT-234', 'nat-234'], ['NCU-1', 'NCU-0001']]) {
        const dupDuo = await s528Cust.request('POST', '/api/orders', {
          body: {
            items: [{ id: 'COMBO-DUO', isCombo: true, comboIds: pair, format: '2x 50ml', sizeMl: 50, qty: 1 }],
            customerName: 'Dup Duo',
            phone: '01711112233',
            address: 'Dhaka',
            city: 'Dhaka',
            zone: 'inside_dhaka',
            paymentMethod: 'cod'
          }
        });
        assert.equal(dupDuo.status, 400, `Expected duplicate COMBO-DUO ${JSON.stringify(pair)} to fail 400`);
      }

      // 2. Duplicate curated decants in COMBO-TRIO -> 400
      const dupTrio = await s528Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'COMBO-TRIO', isCombo: true, comboIds: ['NCU-0001', 'NCU-0001', 'NCU-0002'], format: '3x 10ml', sizeMl: 10, qty: 1 }],
          customerName: 'Dup Trio',
          phone: '01711112233',
          address: 'Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(dupTrio.status, 400);

      // 3. Arbitrary single SKU morphing via isCombo + 2x 50ml -> 400
      const morphDuo = await s528Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NAT-234', isCombo: true, comboIds: ['NAT-234', 'NAT-235'], format: '2x 50ml Flacon', sizeMl: 50, qty: 1 }],
          customerName: 'Morph Duo',
          phone: '01711112233',
          address: 'Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(morphDuo.status, 400);

      // 4. COD order with invalid phone '123' -> 400
      const badCodPhone = await s528Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NAT-234', format: '50ml Flacon', qty: 1 }],
          customerName: 'Bad COD Phone',
          phone: '123',
          address: 'Dhaka',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(badCodPhone.status, 400);
    } finally {
      await s528.stop();
    }
  });

  test('[T5-29] (F10, F15) registerUser rejects invalid name/email/short password and createAdminProduct rejects 50ml price conflict', async () => {
    const s529 = await startServer({ trustProxy: false });
    try {
      const s529Admin = await createSessionClient(s529, 'admin');

      const badRegs = [
        { name: '   ', email: 'valid@example.com', password: 'Password@2026' },
        { name: 'Valid Name', email: 'notanemail', password: 'Password@2026' },
        { name: 'Valid Name', email: 'shortpw@example.com', password: 'x' },
        { name: 'Valid Name', email: 'shortpw2@example.com', password: '12345' }
      ];
      for (const payload of badRegs) {
        const res = await httpRequest(s529.baseUrl, 'POST', '/api/auth/register', {
          ip: s529.nextIp('t529-reg'),
          headers: { Origin: s529.baseUrl },
          body: payload
        });
        assert.equal(res.status, 400, `Expected 400 for register payload ${JSON.stringify(payload)}, got ${res.status}`);
      }

      const conflictCreate = await s529Admin.request('POST', '/api/products', {
        body: {
          id: 'NAT-TEST-CONFLICT-1',
          name: 'Conflict Draft Guard',
          range: 'atelier',
          sellPriceBdt: 900,
          sellPrices: { '50ml': 500 },
          startingPrice: 500,
          stock: 10
        }
      });
      assert.equal(conflictCreate.status, 400);
    } finally {
      await s529.stop();
    }
  });

  test('[T5-30] (F11, F13, F17) Explore desktop WCAG 2.5.8 target spacing and PDP/Bag initial focus + Escape restore', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);

      const scanWcag258 = () => page.evalJs(() => {
        const els = Array.from(document.querySelectorAll('a, button, input, select, textarea, [role="button"]')).filter(el => {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
        });
        const items = els.map(el => {
          const r = el.getBoundingClientRect();
          return {
            tag: el.tagName,
            id: el.id || '',
            cls: String(el.className || '').slice(0, 60),
            w: r.width,
            h: r.height,
            cx: r.left + r.width / 2,
            cy: r.top + r.height / 2,
            boxLeft: r.left + r.width / 2 - 12,
            boxRight: r.left + r.width / 2 + 12,
            boxTop: r.top + r.height / 2 - 12,
            boxBottom: r.top + r.height / 2 + 12,
            rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
          };
        });
        const failures = [];
        for (let i = 0; i < items.length; i++) {
          const a = items[i];
          if (a.w >= 23.5 && a.h >= 23.5) continue;
          const overlaps = items.some((b, j) => {
            if (i === j) return false;
            return !(a.boxRight <= b.rect.left || a.boxLeft >= b.rect.right || a.boxBottom <= b.rect.top || a.boxTop >= b.rect.bottom);
          });
          if (overlaps) {
            failures.push({ tag: a.tag, id: a.id, cls: a.cls, w: Math.round(a.w), h: Math.round(a.h) });
          }
        }
        return failures;
      });

      // 1. Homepage WCAG 2.5.8 check
      await page.goto(`${serverCtx.baseUrl}/?autostart=1`);
      await waitFor(page, () => Boolean(document.getElementById('nav-bag-btn')), 8000, 'home ready');
      const homeFailures = await scanWcag258();
      assert.deepEqual(homeFailures, [], `Homepage WCAG 2.5.8 failures: ${JSON.stringify(homeFailures)}`);

      // 2. Scent Bag drawer moves focus inside #cart-drawer on open & restores to #nav-bag-btn on Escape
      await page.click('#nav-bag-btn');
      await waitFor(
        page,
        () => {
          const drawer = document.getElementById('cart-drawer');
          return drawer?.classList.contains('is-open') && drawer.contains(document.activeElement);
        },
        5000,
        'bag drawer open with focus inside'
      );
      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('cart-drawer')?.classList.contains('is-open') &&
          document.activeElement?.id === 'nav-bag-btn',
        5000,
        'bag drawer Escape restores focus to #nav-bag-btn'
      );

      // 3. Explore WCAG 2.5.8 check (with active search query showing clear button & active tag)
      await page.goto(`${serverCtx.baseUrl}/#/explore`);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0,
        10000,
        'explore ready for T5-30'
      );
      await page.evalJs(() => {
        const input = document.getElementById('nf-search-input');
        input.value = 'Oud';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await waitFor(
        page,
        () => document.getElementById('nf-search-clear')?.classList.contains('is-visible') &&
          document.querySelectorAll('#nf-active-tags .nf-active-tag button').length > 0,
        5000,
        'explore search tag rendered'
      );
      const exploreFailures = await scanWcag258();
      assert.deepEqual(exploreFailures, [], `Explore WCAG 2.5.8 failures: ${JSON.stringify(exploreFailures)}`);

      // 4. Direct #/product/NCU-0001 route moves focus inside #nf-pdp-overlay
      await page.goto(`${serverCtx.baseUrl}/#/product/NCU-0001`);
      await waitFor(
        page,
        () => {
          const pdp = document.getElementById('nf-pdp-overlay');
          return pdp?.classList.contains('is-active') && pdp.contains(document.activeElement);
        },
        8000,
        'direct PDP route moves focus inside #nf-pdp-overlay'
      );
    } finally {
      await page.close();
    }
  });

  test('[T5-31] (F10, F16) /api/auth/login rate limit cannot be reset by interleaving valid customer logins', async () => {
    const s531 = await startServer({ trustProxy: '1' });
    try {
      const rlIp = '10.250.53.1';
      const probeEmail = 'probe_rl@example.com';
      const probePass = 'ProbePass@2026';

      const regRes = await httpRequest(s531.baseUrl, 'POST', '/api/auth/register', {
        ip: s531.nextIp('t531-reg'),
        headers: { Origin: s531.baseUrl },
        body: { name: 'Probe Patron', email: probeEmail, phone: '01711998877', password: probePass }
      });
      assert.equal(regRes.status, 201);

      // 4 failed guesses against admin, then 1 valid login for probe_rl@example.com
      for (let i = 0; i < 4; i++) {
        const failRes = await httpRequest(s531.baseUrl, 'POST', '/api/auth/login', {
          ip: rlIp,
          headers: { Origin: s531.baseUrl },
          body: { email: DEMO_ACCOUNTS.admin.email, password: `WrongGuess${i}!` }
        });
        assert.equal(failRes.status, 401);
      }

      const validProbe = await httpRequest(s531.baseUrl, 'POST', '/api/auth/login', {
        ip: rlIp,
        headers: { Origin: s531.baseUrl },
        body: { email: probeEmail, password: probePass }
      });
      assert.equal(validProbe.status, 200);

      // 5th failed guess on admin is 401; 6th attempt (even with valid password) must return 429
      const fifthFail = await httpRequest(s531.baseUrl, 'POST', '/api/auth/login', {
        ip: rlIp,
        headers: { Origin: s531.baseUrl },
        body: { email: '  ADMIN@nefertum.com.bd  ', password: 'WrongGuess5!' }
      });
      assert.equal(fifthFail.status, 401);

      const lockedOut = await httpRequest(s531.baseUrl, 'POST', '/api/auth/login', {
        ip: rlIp,
        headers: { Origin: s531.baseUrl },
        body: { email: DEMO_ACCOUNTS.admin.email, password: DEMO_ACCOUNTS.admin.password }
      });
      assert.equal(lockedOut.status, 429, `Expected 429 after 5 failed admin attempts despite interleaved valid login, got ${lockedOut.status}`);
      assert.ok(Number(lockedOut.headers['retry-after']) >= 1);

      // IP-wide failed-attempt bucket also blocks multi-account password spraying despite valid logins
      const sprayIp = '10.250.53.2';
      for (let acct = 0; acct < 4; acct++) {
        for (let g = 0; g < 4; g++) {
          const r = await httpRequest(s531.baseUrl, 'POST', '/api/auth/login', {
            ip: sprayIp,
            headers: { Origin: s531.baseUrl },
            body: { email: `spray${acct}@example.com`, password: 'Wrong!' }
          });
          if (acct * 4 + g < 15) {
            assert.equal(r.status, 401);
          } else {
            assert.equal(r.status, 429, '16th IP-wide failure across rotated emails must return 429');
          }
        }
        if (acct < 3) {
          const interleave = await httpRequest(s531.baseUrl, 'POST', '/api/auth/login', {
            ip: sprayIp,
            headers: { Origin: s531.baseUrl },
            body: { email: probeEmail, password: probePass }
          });
          assert.equal(interleave.status, 200);
        }
      }
    } finally {
      await s531.stop();
    }
  });

  test('[T5-32] (F13) Unauthenticated POST /api/reviews cannot spoof verifiedPurchase via customer phone alone', async () => {
    const s532 = await startServer({ trustProxy: false });
    try {
      const cust = await createSessionClient(s532, 'customer');
      const targetPhone = '01711223344';
      const ordRes = await cust.request('POST', '/api/orders', {
        body: {
          customerName: 'Verified Buyer',
          phone: targetPhone,
          address: 'House 10, Banani',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [
            { id: 'A1', format: '50ml Flacon', qty: 1 },
            { id: 'COMBO-DUO-T532', comboType: 'duo', comboIds: ['NAT-235', 'NAT-236'], isCombo: true, format: '2x 50ml Flacons', qty: 1 }
          ]
        }
      });
      assert.equal(ordRes.status, 201);
      const orderId = ordRes.json.order.orderId;

      // 1. Unauthenticated guest passing customer phone without orderId -> verifiedPurchase: false
      const spoofA1 = await httpRequest(s532.baseUrl, 'POST', '/api/reviews', {
        ip: s532.nextIp('t532-g1'),
        headers: { Origin: s532.baseUrl },
        body: { productId: 'A1', authorName: 'Spoofer', phone: targetPhone, rating: 5, comment: 'Spoofed phone on A1.' }
      });
      assert.equal(spoofA1.status, 201);
      assert.equal(spoofA1.json.review.verifiedPurchase, false);

      const spoofCombo = await httpRequest(s532.baseUrl, 'POST', '/api/reviews', {
        ip: s532.nextIp('t532-g2'),
        headers: { Origin: s532.baseUrl },
        body: { productId: 'NAT-235', authorName: 'Spoofer', phone: targetPhone, rating: 5, comment: 'Spoofed phone on NAT-235.' }
      });
      assert.equal(spoofCombo.status, 201);
      assert.equal(spoofCombo.json.review.verifiedPurchase, false);

      // 2. Seeded patron phone alone -> verifiedPurchase: false
      const spoofSeed = await httpRequest(s532.baseUrl, 'POST', '/api/reviews', {
        ip: s532.nextIp('t532-g3'),
        headers: { Origin: s532.baseUrl },
        body: { productId: 'A1', authorName: 'Seed Spoofer', phone: '01712345678', rating: 5, comment: 'Spoofed seeded phone.' }
      });
      assert.equal(spoofSeed.status, 201);
      assert.equal(spoofSeed.json.review.verifiedPurchase, false);

      // 3. Guest with orderId + wrong phone -> verifiedPurchase: false
      const wrongPhoneGuest = await httpRequest(s532.baseUrl, 'POST', '/api/reviews', {
        ip: s532.nextIp('t532-g4'),
        headers: { Origin: s532.baseUrl },
        body: { productId: 'A1', authorName: 'Wrong Phone', orderId, phone: '01999999999', rating: 5, comment: 'Wrong phone with orderId.' }
      });
      assert.equal(wrongPhoneGuest.status, 201);
      assert.equal(wrongPhoneGuest.json.review.verifiedPurchase, false);

      // 4. Guest with matching orderId + phone AND authenticated buyer both receive verifiedPurchase: true
      const validGuest = await httpRequest(s532.baseUrl, 'POST', '/api/reviews', {
        ip: s532.nextIp('t532-g5'),
        headers: { Origin: s532.baseUrl },
        body: { productId: 'A1', authorName: 'Guest Proof', orderId, phone: targetPhone, rating: 5, comment: 'Verified with orderId + phone.' }
      });
      assert.equal(validGuest.status, 201);
      assert.equal(validGuest.json.review.verifiedPurchase, true);

      const authBuyer = await cust.request('POST', '/api/reviews', {
        body: { productId: 'NAT-235', rating: 5, comment: 'Authenticated buyer review.' }
      });
      assert.equal(authBuyer.status, 201);
      assert.equal(authBuyer.json.review.verifiedPurchase, true);
    } finally {
      await s532.stop();
    }
  });

  test('[T5-33] (F9) Legacy isCombo blocks duplicate-SKU -400 bypass and enforces sizeMl client/server parity', async () => {
    const { calculateBagTotals } = await import('../../assets/editorial-logic.js');
    const s533 = await startServer({ trustProxy: false });
    try {
      const a1Cat = await httpRequest(s533.baseUrl, 'GET', '/api/catalog/A1', { ip: s533.nextIp('t533-cat1') });
      const a2Cat = await httpRequest(s533.baseUrl, 'GET', '/api/catalog/A2', { ip: s533.nextIp('t533-cat2') });
      const a1Price = a1Cat.json.product.sellPriceBdt;
      const a2Price = a2Cat.json.product.sellPriceBdt;

      // 1. Single SKU qty 2 (A1 x2, isCombo: true) -> 0 comboDiscount on both client & server
      const dupQtyCart = [{ id: 'A1', name: 'Lotus Sacre', format: '50ml Flacon', price: a1Price, qty: 2, isCombo: true }];
      const clientDupQty = calculateBagTotals(dupQtyCart, { zone: 'inside_dhaka' });
      assert.equal(clientDupQty.comboDiscount, 0);

      const srvDupQty = await httpRequest(s533.baseUrl, 'POST', '/api/orders', {
        ip: s533.nextIp('t533-1'),
        headers: { Origin: s533.baseUrl },
        body: {
          customerName: 'Dup Qty',
          phone: '01712345678',
          address: 'Banani',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: dupQtyCart
        }
      });
      assert.equal(srvDupQty.status, 201);
      assert.equal(srvDupQty.json.order.comboDiscount, 0);
      assert.equal(srvDupQty.json.order.finalTotal, clientDupQty.finalTotal);

      // 2. Two lines of the same canonical SKU ('A1' + 'a1') -> 0 comboDiscount on both client & server
      const dupCaseCart = [
        { id: 'A1', format: '50ml Flacon', price: a1Price, qty: 1, isCombo: true },
        { id: 'a1', format: '50ml Flacon', price: a1Price, qty: 1, isCombo: true }
      ];
      const clientDupCase = calculateBagTotals(dupCaseCart, { zone: 'inside_dhaka' });
      assert.equal(clientDupCase.comboDiscount, 0);

      const srvDupCase = await httpRequest(s533.baseUrl, 'POST', '/api/orders', {
        ip: s533.nextIp('t533-2'),
        headers: { Origin: s533.baseUrl },
        body: {
          customerName: 'Dup Case',
          phone: '01712345678',
          address: 'Banani',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: dupCaseCart
        }
      });
      assert.equal(srvDupCase.status, 201);
      assert.equal(srvDupCase.json.order.comboDiscount, 0);

      // 3. Explicit non-50 sizeMl (sizeMl: 10, format: '') -> 0 comboDiscount on both client & server
      const non50Cart = [
        { id: 'A1', format: '', sizeMl: 10, price: a1Price, qty: 1, isCombo: true },
        { id: 'A2', format: '', sizeMl: 10, price: a2Price, qty: 1, isCombo: true }
      ];
      const clientNon50 = calculateBagTotals(non50Cart, { zone: 'inside_dhaka' });
      assert.equal(clientNon50.comboDiscount, 0);

      const srvNon50 = await httpRequest(s533.baseUrl, 'POST', '/api/orders', {
        ip: s533.nextIp('t533-3'),
        headers: { Origin: s533.baseUrl },
        body: {
          customerName: 'Non50 SizeMl',
          phone: '01712345678',
          address: 'Banani',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: non50Cart
        }
      });
      assert.equal(srvNon50.status, 201);
      assert.equal(srvNon50.json.order.comboDiscount, 0);
      assert.equal(srvNon50.json.order.finalTotal, clientNon50.finalTotal);

      // 4. Genuine distinct 50ml pair (A1 + A2) -> 400 comboDiscount on both client & server
      const validPairCart = [
        { id: 'A1', format: '50ml Flacon', sizeMl: 50, price: a1Price, qty: 1, isCombo: true },
        { id: 'A2', format: '50ml Flacon', sizeMl: 50, price: a2Price, qty: 1, isCombo: true }
      ];
      const clientValid = calculateBagTotals(validPairCart, { zone: 'inside_dhaka' });
      assert.equal(clientValid.comboDiscount, 400);
      const srvValid = await httpRequest(s533.baseUrl, 'POST', '/api/orders', {
        ip: s533.nextIp('t533-4'),
        headers: { Origin: s533.baseUrl },
        body: {
          customerName: 'Valid Legacy Pair',
          phone: '01712345678',
          address: 'Banani',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: validPairCart
        }
      });
      assert.equal(srvValid.status, 201);
      assert.equal(srvValid.json.order.comboDiscount, 400);
      assert.equal(srvValid.json.order.finalTotal, clientValid.finalTotal);
    } finally {
      await s533.stop();
    }
  });

  test('[T5-34] (F11, F13) Multi-variant Curated PDPs (NCU-0386, NCU-1099) unlock priced variants while preserving POR on null variant', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);

      // 1. NCU-0386: variant 0 is Price on Request, variant 1 (NCU-0387) is ৳5,700
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/NCU-0386`);
      await waitFor(
        page,
        () => !document.body.classList.contains('is-intro-locked') &&
          document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          Boolean(document.querySelector('[data-select-variant="NCU-0387"]')),
        8000,
        'NCU-0386 variants rendered'
      );

      const initial0386 = await page.evalJs(() => ({
        price: document.getElementById('nf-pdp-price')?.textContent?.trim(),
        cta: document.getElementById('nf-pdp-add-btn')?.textContent?.trim()
      }));
      assert.equal(initial0386.price, 'Price on Request');
      assert.equal(initial0386.cta, 'Inquire / Notify Me');

      await page.click('[data-select-variant="NCU-0387"]');
      await waitFor(
        page,
        () => (document.getElementById('nf-pdp-price')?.textContent || '').includes('5,700'),
        4000,
        'NCU-0387 price displayed'
      );
      const switched0387 = await page.evalJs(() => ({
        price: document.getElementById('nf-pdp-price')?.textContent?.trim(),
        cta: document.getElementById('nf-pdp-add-btn')?.textContent?.trim()
      }));
      assert.equal(switched0387.price, '৳5,700');
      assert.equal(switched0387.cta, 'Add to Scent Bag — ৳5,700');

      await page.click('#nf-pdp-add-btn');
      await waitFor(
        page,
        () => {
          const raw = localStorage.getItem('nefertum:cart');
          const arr = raw ? JSON.parse(raw) : [];
          return arr.some(item => item.id === 'NCU-0387' && Number(item.price) === 5700);
        },
        4000,
        'NCU-0387 added to cart'
      );

      // Switching back to null-price variant 0 restores Price on Request
      await page.click('[data-select-variant="NCU-0386"]');
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-price')?.textContent?.trim() === 'Price on Request',
        4000,
        'NCU-0386 restored to Price on Request'
      );
      assert.equal(
        await page.evalJs(() => document.getElementById('nf-pdp-add-btn')?.textContent?.trim()),
        'Inquire / Notify Me'
      );

      // 2. NCU-1099: variant 1 (NCU-1100) unlocks ৳3,800
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/NCU-1099`);
      await waitFor(
        page,
        () => Boolean(document.querySelector('[data-select-variant="NCU-1100"]')),
        8000,
        'NCU-1099 variants rendered'
      );
      await page.click('[data-select-variant="NCU-1100"]');
      await waitFor(
        page,
        () => (document.getElementById('nf-pdp-price')?.textContent || '').includes('3,800'),
        4000,
        'NCU-1100 price displayed'
      );
      assert.equal(
        await page.evalJs(() => document.getElementById('nf-pdp-add-btn')?.textContent?.trim()),
        'Add to Scent Bag — ৳3,800'
      );
    } finally {
      await page.close();
    }
  });

  test('[T5-35] (F14, F15) createAdminProduct enforces startingPrice vs sellPrices[50ml] conflict and derives sellPriceBdt from sellPrices[50ml]', async () => {
    const s535 = await startServer({ trustProxy: false });
    try {
      const s535Admin = await createSessionClient(s535, 'admin');

      const startingConflict = await s535Admin.request('POST', '/api/products', {
        body: {
          id: 'NAT-T535-CONFLICT',
          name: 'Starting Price Conflict',
          range: 'atelier',
          startingPrice: 900,
          sellPrices: { '50ml': 500 },
          stock: 5
        }
      });
      assert.equal(startingConflict.status, 400);

      const derivedMulti = await s535Admin.request('POST', '/api/products', {
        body: {
          id: 'NAT-T535-DERIVE',
          name: 'SellPrices Derived Multi',
          range: 'atelier',
          sellPrices: { '50ml': 500, '6ml': 200 },
          stock: 5
        }
      });
      assert.equal(derivedMulti.status, 201);
      assert.equal(derivedMulti.json.product.sellPriceBdt, 500);
      assert.equal(derivedMulti.json.product.startingPrice, 200);

      const derivedSingle = await s535Admin.request('POST', '/api/products', {
        body: {
          id: 'NAT-T535-SINGLE',
          name: 'SellPrices Only 50ml',
          range: 'atelier',
          sellPrices: { '50ml': 500 },
          stock: 5
        }
      });
      assert.equal(derivedSingle.status, 201);
      assert.equal(derivedSingle.json.product.sellPriceBdt, 500);
      assert.equal(derivedSingle.json.product.startingPrice, 500);
    } finally {
      await s535.stop();
    }
  });

  test('[T5-36] (F10) registerUser and updateUserProfile reject whitespace passwords and invalid BD phones', async () => {
    const s536 = await startServer({ trustProxy: false });
    try {
      const wsPass = await httpRequest(s536.baseUrl, 'POST', '/api/auth/register', {
        ip: s536.nextIp('t536-ws'),
        headers: { Origin: s536.baseUrl },
        body: { name: 'Whitespace Pass', email: 'ws.pass@example.com', password: '      ' }
      });
      assert.equal(wsPass.status, 400);

      const badPhoneReg = await httpRequest(s536.baseUrl, 'POST', '/api/auth/register', {
        ip: s536.nextIp('t536-bp'),
        headers: { Origin: s536.baseUrl },
        body: { name: 'Bad Phone', email: 'bad.phone@example.com', phone: '123', password: 'Password@2026' }
      });
      assert.equal(badPhoneReg.status, 400);

      const emptyPhoneReg = await httpRequest(s536.baseUrl, 'POST', '/api/auth/register', {
        ip: s536.nextIp('t536-ep'),
        headers: { Origin: s536.baseUrl },
        body: { name: 'Optional Phone', email: 'opt.phone@example.com', phone: '', password: 'Password@2026' }
      });
      assert.equal(emptyPhoneReg.status, 201);
      const cookie = emptyPhoneReg.cookies.nefertum_session;

      const badProfilePhone = await httpRequest(s536.baseUrl, 'PUT', '/api/customer/profile', {
        ip: s536.nextIp('t536-up1'),
        cookie,
        headers: { Origin: s536.baseUrl },
        body: { phone: '123' }
      });
      assert.equal(badProfilePhone.status, 400);

      const validProfilePhone = await httpRequest(s536.baseUrl, 'PUT', '/api/customer/profile', {
        ip: s536.nextIp('t536-up2'),
        cookie,
        headers: { Origin: s536.baseUrl },
        body: { phone: '+880 1712-345678' }
      });
      assert.equal(validProfilePhone.status, 200);
      assert.equal(validProfilePhone.json.user.phone, '01712345678');
    } finally {
      await s536.stop();
    }
  });

  test('[T5-37] (F11, F17) #nf-explore-overlay marks background header/main/footer inert & aria-hidden, traps Tab, and restores on close', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);
      await page.goto(`${serverCtx.baseUrl}/?autostart=1`);
      await waitFor(page, () => Boolean(document.querySelector('#main a[href="#/explore"]')), 8000, 'home ready');

      await page.click('#main a[href="#/explore"]');
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0,
        10000,
        'explore active with cards'
      );

      const openState = await page.evalJs(() => {
        const exp = document.getElementById('nf-explore-overlay');
        const header = document.getElementById('site-nav');
        const main = document.getElementById('main');
        const footer = document.querySelector('body > footer.s-footer');
        const innerMain = document.querySelector('#nf-explore-overlay .nf-main');
        const active = document.activeElement;
        const activeVisible = Boolean(
          active &&
          !active.closest('[hidden], [inert]') &&
          getComputedStyle(active).display !== 'none' &&
          getComputedStyle(active).visibility !== 'hidden'
        );
        return {
          activeInsideExplore: Boolean(exp && exp.contains(active)),
          activeTag: active?.tagName || '',
          activeId: active?.id || '',
          activeIsBackBtn: Boolean(active?.classList?.contains('nf-back-btn')),
          activeVisible,
          headerInert: Boolean(header?.inert),
          headerAriaHidden: header?.getAttribute('aria-hidden'),
          mainInert: Boolean(main?.inert),
          mainAriaHidden: main?.getAttribute('aria-hidden'),
          footerInert: Boolean(footer?.inert),
          footerAriaHidden: footer?.getAttribute('aria-hidden'),
          innerMainInert: Boolean(innerMain?.inert)
        };
      });
      assert.equal(openState.activeInsideExplore, true, `Expected focus inside #nf-explore-overlay on open, got <${openState.activeTag} id="${openState.activeId}">`);
      assert.notEqual(openState.activeTag, 'BODY', 'Focus must not remain on BODY after opening #nf-explore-overlay');
      assert.notEqual(openState.activeId, 'nf-btn-open-sidebar', 'Focus must not target hidden mobile #nf-btn-open-sidebar on desktop');
      assert.equal(openState.activeIsBackBtn, true, `Expected initial focus on .nf-back-btn, got <${openState.activeTag} id="${openState.activeId}">`);
      assert.equal(openState.activeVisible, true, 'Initial focused element in #nf-explore-overlay must be visible');
      assert.equal(openState.headerInert, true);
      assert.equal(openState.headerAriaHidden, 'true');
      assert.equal(openState.mainInert, true);
      assert.equal(openState.mainAriaHidden, 'true');
      assert.equal(openState.footerInert, true);
      assert.equal(openState.footerAriaHidden, 'true');
      assert.equal(openState.innerMainInert, false);

      // Focus last visible focusable inside #nf-explore-overlay and Tab -> wraps inside Explore
      await page.evalJs(() => {
        const exp = document.getElementById('nf-explore-overlay');
        const focusables = Array.from(exp.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter(el => !el.closest('[hidden], [inert]') && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden');
        focusables[focusables.length - 1]?.focus();
      });
      await page.pressKey('Tab');
      const afterForwardTab = await page.evalJs(() => {
        const exp = document.getElementById('nf-explore-overlay');
        return {
          inside: Boolean(exp && exp.contains(document.activeElement)),
          tag: document.activeElement?.tagName
        };
      });
      assert.equal(afterForwardTab.inside, true, `Tab escaped #nf-explore-overlay to ${afterForwardTab.tag}`);

      // Shift+Tab from first visible focusable wraps to last inside #nf-explore-overlay
      await page.evalJs(() => {
        const exp = document.getElementById('nf-explore-overlay');
        const focusables = Array.from(exp.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter(el => !el.closest('[hidden], [inert]') && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden');
        focusables[0]?.focus();
      });
      await page.pressKey('Tab', { shiftKey: true });
      const afterShiftTab = await page.evalJs(() => {
        const exp = document.getElementById('nf-explore-overlay');
        return {
          inside: Boolean(exp && exp.contains(document.activeElement)),
          tag: document.activeElement?.tagName
        };
      });
      assert.equal(afterShiftTab.inside, true, `Shift+Tab escaped #nf-explore-overlay to ${afterShiftTab.tag}`);

      // Stacked #nf-filter-drawer must still trap focus without Explore stealing it
      await page.click('#nf-btn-open-filter');
      await waitFor(page, () => document.getElementById('nf-filter-drawer')?.classList.contains('is-open'), 4000, 'filter drawer open');
      await page.pressKey('Tab');
      const insideFilter = await page.evalJs(() => document.getElementById('nf-filter-drawer')?.contains(document.activeElement));
      assert.equal(insideFilter, true, 'Explore Tab trap must yield when #nf-filter-drawer is on top');
      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'), 4000, 'filter drawer closed');
      const afterFilterEscapeId = await page.evalJs(() => document.activeElement?.id || '');
      assert.equal(afterFilterEscapeId, 'nf-btn-open-filter', 'Escape on #nf-filter-drawer must restore focus to #nf-btn-open-filter');

      // Closing Explore restores header/main/footer inert=false, removes aria-hidden, and restores focus to trigger
      await page.click('#nf-explore-overlay .nf-back-btn');
      await waitFor(page, () => !document.getElementById('nf-explore-overlay')?.classList.contains('is-active'), 4000, 'explore closed');

      const closedState = await page.evalJs(() => {
        const header = document.getElementById('site-nav');
        const main = document.getElementById('main');
        const footer = document.querySelector('body > footer.s-footer');
        const trigger = document.querySelector('#main a[href="#/explore"]');
        return {
          focusRestoredToTrigger: Boolean(trigger && document.activeElement === trigger),
          activeTag: document.activeElement?.tagName || '',
          activeHref: document.activeElement?.getAttribute?.('href') || '',
          headerInert: Boolean(header?.inert),
          headerAriaHidden: header?.getAttribute('aria-hidden'),
          mainInert: Boolean(main?.inert),
          mainAriaHidden: main?.getAttribute('aria-hidden'),
          footerInert: Boolean(footer?.inert),
          footerAriaHidden: footer?.getAttribute('aria-hidden')
        };
      });
      assert.equal(closedState.focusRestoredToTrigger, true, `Closing #nf-explore-overlay must restore focus to #main a[href="#/explore"], got <${closedState.activeTag} href="${closedState.activeHref}">`);
      assert.equal(closedState.headerInert, false);
      assert.equal(closedState.headerAriaHidden, null);
      assert.equal(closedState.mainInert, false);
      assert.equal(closedState.mainAriaHidden, null);
      assert.equal(closedState.footerInert, false);
      assert.equal(closedState.footerAriaHidden, null);
    } finally {
      await page.close();
    }
  });

  test('[T5-38] (F14, F11, F13) Admin price override unlocks priceOnRequest SKUs across catalog, PDP UI, and checkout', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const s538 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s538Admin = await createSessionClient(s538, 'admin');
      const s538Cust = await createSessionClient(s538, 'customer');

      // 1. Admin overrides NCU-0386 (originally priceOnRequest: true, sellPriceBdt: null) with sellPriceBdt: 9999
      const putRes = await s538Admin.request('PUT', '/api/products/NCU-0386', {
        body: { sellPriceBdt: 9999 }
      });
      assert.equal(putRes.status, 200, `Expected 200 on PUT /api/products/NCU-0386, got ${putRes.status}: ${putRes.rawText}`);
      assert.equal(putRes.json?.product?.priceOnRequest, false, 'Admin override with positive sellPriceBdt must set priceOnRequest=false');
      assert.equal(putRes.json?.product?.sellPriceBdt, 9999);

      // 2. Single-product catalog endpoint and search list both reflect priceOnRequest: false & 9999
      const catOne = await httpRequest(s538.baseUrl, 'GET', '/api/catalog/NCU-0386', { ip: s538.nextIp('t538-c1') });
      assert.equal(catOne.status, 200);
      assert.equal(catOne.json?.product?.priceOnRequest, false);
      assert.equal(catOne.json?.product?.sellPriceBdt, 9999);
      assert.equal(catOne.json?.product?.startingPrice, 9999);
      assert.equal(catOne.json?.product?.variants?.[0]?.price, 9999);

      const catList = await httpRequest(s538.baseUrl, 'GET', '/api/catalog?search=Bvlgari&limit=50', { ip: s538.nextIp('t538-c2') });
      assert.equal(catList.status, 200);
      const listHit = (catList.json?.items || []).find(i => i.id === 'NCU-0386');
      assert.ok(listHit, 'NCU-0386 should appear in catalog search');
      assert.equal(listHit.priceOnRequest, false);
      assert.equal(listHit.sellPriceBdt, 9999);
      assert.equal(listHit.startingPrice, 9999);

      // 3. PDP renders ৳9,999 and enabled "Add to Scent Bag — ৳9,999" (not "Price on Request" / "Inquire / Notify Me")
      await page.setViewport(1280, 800);
      await page.goto(`${s538.baseUrl}/?autostart=1#/product/NCU-0386`);
      await waitFor(
        page,
        () => (document.getElementById('nf-pdp-price')?.textContent || '').includes('9,999'),
        8000,
        'NCU-0386 overridden PDP price rendered'
      );
      const pdpState = await page.evalJs(() => {
        const price = document.getElementById('nf-pdp-price')?.textContent?.trim() || '';
        const cta = document.getElementById('nf-pdp-add-btn');
        return {
          price,
          ctaText: cta?.textContent?.trim() || '',
          ctaDisabled: Boolean(cta?.disabled)
        };
      });
      assert.notEqual(pdpState.price, 'Price on Request');
      assert.equal(pdpState.ctaText, 'Add to Scent Bag — ৳9,999');
      assert.equal(pdpState.ctaDisabled, false);

      await page.click('#nf-pdp-add-btn');
      await waitFor(
        page,
        () => {
          const cart = JSON.parse(localStorage.getItem('nefertum:cart') || '[]');
          return cart.some(c => c.id === 'NCU-0386' && Number(c.price) === 9999);
        },
        4000,
        'Overridden NCU-0386 added to cart'
      );

      // 4. Authoritative checkout succeeds at ৳9,999
      const orderRes = await s538Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0386', name: 'Man', format: 'Flacon (100ML)', qty: 1 }],
          customerName: 'Tier5 Override Patron',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(orderRes.status, 201, `Expected 201 for overridden SKU order, got ${orderRes.status}: ${orderRes.rawText}`);
      assert.equal(orderRes.json?.order?.items?.[0]?.price, 9999);

      // 5. Explicit { priceOnRequest: true } re-locks the SKU
      const relockRes = await s538Admin.request('PUT', '/api/products/NCU-0386', {
        body: { priceOnRequest: true }
      });
      assert.equal(relockRes.status, 200);
      assert.equal(relockRes.json?.product?.priceOnRequest, true);
      const catRelocked = await httpRequest(s538.baseUrl, 'GET', '/api/catalog/NCU-0386', { ip: s538.nextIp('t538-c3') });
      assert.equal(catRelocked.json?.product?.priceOnRequest, true);
    } finally {
      await page.close();
      await s538.stop();
    }
  });

  test('[T5-39] (F9, F11, F17) Stacked modals over #nf-pdp-overlay yield Tab trap cleanly and restore focus on Escape', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/A1`);
      await waitFor(page, () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'), 8000, 'PDP A1 active');
      await page.evalJs(() => {
        localStorage.removeItem('nefertum:cart');
        if (window.NefertumStore?.STATE) {
          window.NefertumStore.STATE.cart = [];
        }
      });

      // 1. Open #cart-drawer on top of #nf-pdp-overlay
      await page.click('#nf-btn-bag-pdp');
      await waitFor(page, () => document.getElementById('cart-drawer')?.classList.contains('is-open'), 4000, 'cart drawer open');

      await page.evalJs(() => document.querySelector('#cart-drawer .s-close-btn')?.focus());
      await page.pressKey('Tab');
      const afterCartTab = await page.evalJs(() => ({
        activeId: document.activeElement?.id || '',
        inCart: Boolean(document.getElementById('cart-drawer')?.contains(document.activeElement)),
        inPdp: Boolean(document.getElementById('nf-pdp-overlay')?.contains(document.activeElement))
      }));
      assert.equal(afterCartTab.inCart, true, 'Tab inside stacked #cart-drawer must remain in #cart-drawer');
      assert.equal(afterCartTab.inPdp, false, 'PDP Tab trap must not hijack focus back from #cart-drawer');
      assert.equal(afterCartTab.activeId, 'btn-empty-browse', `Expected Tab to advance to #btn-empty-browse, got #${afterCartTab.activeId}`);

      await page.pressKey('Tab', { shiftKey: true });
      const afterCartShiftTab = await page.evalJs(() => ({
        isCloseBtn: Boolean(document.activeElement?.classList?.contains('s-close-btn')),
        inCart: Boolean(document.getElementById('cart-drawer')?.contains(document.activeElement))
      }));
      assert.equal(afterCartShiftTab.inCart, true);
      assert.equal(afterCartShiftTab.isCloseBtn, true, 'Shift+Tab must wrap/return to #cart-drawer .s-close-btn');

      // Escape closes #cart-drawer and restores focus to #nf-btn-bag-pdp
      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('cart-drawer')?.classList.contains('is-open'), 4000, 'cart drawer closed');
      const restoredToBagBtn = await page.evalJs(() => document.activeElement?.id || '');
      assert.equal(restoredToBagBtn, 'nf-btn-bag-pdp', `Escape must restore focus to #nf-btn-bag-pdp, got #${restoredToBagBtn}`);

      // 2. Stacked #nf-wholesale-modal over Atelier PDP also yields PDP Tab trap
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/NAT-234`);
      await waitFor(page, () => Boolean(document.querySelector('[data-open-wholesale="true"]')), 8000, 'wholesale button rendered');
      await page.click('[data-open-wholesale="true"]');
      await waitFor(
        page,
        () => {
          const ws = document.getElementById('nf-wholesale-modal');
          return Boolean(ws && getComputedStyle(ws).display !== 'none');
        },
        4000,
        'wholesale modal open'
      );

      await page.pressKey('Tab');
      const afterWsTab = await page.evalJs(() => {
        const ws = document.getElementById('nf-wholesale-modal');
        return {
          inWs: Boolean(ws && ws.contains(document.activeElement)),
          tag: document.activeElement?.tagName || '',
          text: document.activeElement?.textContent?.trim() || ''
        };
      });
      assert.equal(afterWsTab.inWs, true, 'Tab must advance inside #nf-wholesale-modal without PDP interference');
      assert.notEqual(afterWsTab.text, '×', 'Tab must advance past close button inside #nf-wholesale-modal');

      await page.pressKey('Escape');
      await waitFor(
        page,
        () => {
          const ws = document.getElementById('nf-wholesale-modal');
          return Boolean(!ws || getComputedStyle(ws).display === 'none');
        },
        4000,
        'wholesale modal closed'
      );
      const afterWsEsc = await page.evalJs(() => Boolean(document.getElementById('nf-pdp-overlay')?.contains(document.activeElement)));
      assert.equal(afterWsEsc, true, 'Escape on #nf-wholesale-modal must restore focus inside #nf-pdp-overlay');
    } finally {
      await page.close();
    }
  });

  test('[T5-40] (F11, F17) Direct & stacked #nf-pdp-overlay sets background inert & aria-hidden and restores cleanly on close', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);

      // Part A: Direct PDP visit
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/A1`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          document.getElementById('nf-pdp-overlay')?.contains(document.activeElement),
        8000,
        'direct PDP active with focus'
      );
      const directOpen = await page.evalJs(() => {
        const pdp = document.getElementById('nf-pdp-overlay');
        const header = document.getElementById('site-nav');
        const main = document.getElementById('main');
        const footer = document.querySelector('body > footer.s-footer');
        return {
          inPdp: Boolean(pdp && pdp.contains(document.activeElement)),
          activeClass: document.activeElement?.className || '',
          headerInert: Boolean(header?.inert),
          headerAriaHidden: header?.getAttribute('aria-hidden'),
          mainInert: Boolean(main?.inert),
          mainAriaHidden: main?.getAttribute('aria-hidden'),
          footerInert: Boolean(footer?.inert),
          footerAriaHidden: footer?.getAttribute('aria-hidden')
        };
      });
      assert.equal(directOpen.inPdp, true);
      assert.ok(directOpen.activeClass.includes('nf-back-btn'), `Expected initial focus on .nf-back-btn, got "${directOpen.activeClass}"`);
      assert.equal(directOpen.headerInert, true);
      assert.equal(directOpen.headerAriaHidden, 'true');
      assert.equal(directOpen.mainInert, true);
      assert.equal(directOpen.mainAriaHidden, 'true');
      assert.equal(directOpen.footerInert, true);
      assert.equal(directOpen.footerAriaHidden, 'true');

      // Navigate back to storefront -> all inert/aria-hidden cleared
      await page.evalJs(() => { window.location.hash = '#/'; });
      await waitFor(page, () => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'), 4000, 'direct PDP closed');
      const directClosed = await page.evalJs(() => {
        const header = document.getElementById('site-nav');
        const main = document.getElementById('main');
        const footer = document.querySelector('body > footer.s-footer');
        return {
          headerInert: Boolean(header?.inert),
          headerAriaHidden: header?.getAttribute('aria-hidden'),
          mainInert: Boolean(main?.inert),
          mainAriaHidden: main?.getAttribute('aria-hidden'),
          footerInert: Boolean(footer?.inert),
          footerAriaHidden: footer?.getAttribute('aria-hidden')
        };
      });
      assert.equal(directClosed.headerInert, false);
      assert.equal(directClosed.headerAriaHidden, null);
      assert.equal(directClosed.mainInert, false);
      assert.equal(directClosed.mainAriaHidden, null);
      assert.equal(directClosed.footerInert, false);
      assert.equal(directClosed.footerAriaHidden, null);

      // Part B: Stacked Explore -> PDP -> Close PDP -> Close Explore
      await page.click('#main a[href="#/explore"]');
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card[data-product-id]').length > 0,
        8000,
        'explore open with cards'
      );
      await page.click('#nf-grid .nf-card[data-product-id]');
      await waitFor(page, () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'), 6000, 'stacked PDP open');

      const stackedState = await page.evalJs(() => {
        const exp = document.getElementById('nf-explore-overlay');
        const pdp = document.getElementById('nf-pdp-overlay');
        const header = document.getElementById('site-nav');
        const main = document.getElementById('main');
        const footer = document.querySelector('body > footer.s-footer');
        return {
          exploreInert: Boolean(exp?.inert),
          exploreAriaHidden: exp?.getAttribute('aria-hidden'),
          pdpInert: Boolean(pdp?.inert),
          activeInPdp: Boolean(pdp && pdp.contains(document.activeElement)),
          headerInert: Boolean(header?.inert),
          mainInert: Boolean(main?.inert),
          footerInert: Boolean(footer?.inert)
        };
      });
      assert.equal(stackedState.exploreInert, true, '#nf-explore-overlay must be inert while #nf-pdp-overlay is stacked on top');
      assert.equal(stackedState.exploreAriaHidden, 'true');
      assert.equal(stackedState.pdpInert, false);
      assert.equal(stackedState.activeInPdp, true);
      assert.equal(stackedState.headerInert, true);
      assert.equal(stackedState.mainInert, true);
      assert.equal(stackedState.footerInert, true);

      // Closing PDP restores #nf-explore-overlay while keeping storefront inert
      await page.click('#nf-pdp-overlay .nf-back-btn');
      await waitFor(page, () => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'), 4000, 'stacked PDP closed');
      const backToExplore = await page.evalJs(() => {
        const exp = document.getElementById('nf-explore-overlay');
        const header = document.getElementById('site-nav');
        const main = document.getElementById('main');
        const footer = document.querySelector('body > footer.s-footer');
        return {
          exploreActive: Boolean(exp?.classList.contains('is-active')),
          exploreInert: Boolean(exp?.inert),
          exploreAriaHidden: exp?.getAttribute('aria-hidden'),
          headerInert: Boolean(header?.inert),
          mainInert: Boolean(main?.inert),
          footerInert: Boolean(footer?.inert)
        };
      });
      assert.equal(backToExplore.exploreActive, true);
      assert.equal(backToExplore.exploreInert, false, '#nf-explore-overlay must become non-inert when PDP closes');
      assert.equal(backToExplore.exploreAriaHidden, null);
      assert.equal(backToExplore.headerInert, true);
      assert.equal(backToExplore.mainInert, true);
      assert.equal(backToExplore.footerInert, true);

      // Closing Explore restores storefront inert=false
      await page.click('#nf-explore-overlay .nf-back-btn');
      await waitFor(page, () => !document.getElementById('nf-explore-overlay')?.classList.contains('is-active'), 4000, 'explore closed');
      const fullyClosed = await page.evalJs(() => ({
        headerInert: Boolean(document.getElementById('site-nav')?.inert),
        mainInert: Boolean(document.getElementById('main')?.inert),
        footerInert: Boolean(document.querySelector('body > footer.s-footer')?.inert)
      }));
      assert.equal(fullyClosed.headerInert, false);
      assert.equal(fullyClosed.mainInert, false);
      assert.equal(fullyClosed.footerInert, false);
    } finally {
      await page.close();
    }
  });

  test('[T5-41] (F14, F17) Admin #/products grid cards & table rows expose role="button" and open product sheet via Enter/Space', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);
      await page.goto(`${serverCtx.baseUrl}/admin`);
      await waitFor(page, () => Boolean(document.getElementById('admin-login-email')), 6000, '/admin login form');
      await page.evalJs((em, pw) => {
        document.getElementById('admin-login-email').value = em;
        document.getElementById('admin-login-pass').value = pw;
        document.getElementById('admin-login-submit')?.click();
      }, DEMO_ACCOUNTS.admin.email, DEMO_ACCOUNTS.admin.password);
      await waitFor(
        page,
        () => Boolean(document.querySelector('a.tab[data-route="products"]')) &&
          !document.getElementById('admin-login-email')?.offsetParent,
        8000,
        '/admin shell active'
      );

      await page.goto(`${serverCtx.baseUrl}/admin#/products`);
      await waitFor(
        page,
        () => {
          const view = document.querySelector('[data-view="products"]:not([hidden])');
          return Boolean(view && view.querySelector('tr[data-pid]') && view.querySelector('.prd-stat .stat__val')?.textContent?.trim() !== '0');
        },
        8000,
        'admin products table hydrated'
      );

      // 1. Table row keyboard Enter opens sheet
      const tableMeta = await page.evalJs(() => {
        const row = document.querySelector('tr[data-pid]');
        row?.focus();
        return {
          role: row?.getAttribute('role'),
          tabindex: row?.getAttribute('tabindex'),
          pid: row?.getAttribute('data-pid'),
          focused: document.activeElement === row
        };
      });
      assert.equal(tableMeta.role, 'button');
      assert.equal(tableMeta.tabindex, '0');
      assert.equal(tableMeta.focused, true);
      await page.pressKey('Enter');
      await waitFor(page, () => Boolean(document.querySelector('dialog.sheet[open]')), 4000, 'sheet opened via table Enter');
      await page.pressKey('Escape');
      await waitFor(page, () => !document.querySelector('dialog.sheet[open]'), 4000, 'sheet closed after table Enter');

      // 2. Switch to Grid view and verify Enter & Space open product sheet
      await page.click('[data-view-mode="grid"]');
      await waitFor(page, () => Boolean(document.querySelector('.prd-card__in')), 6000, 'grid cards rendered');

      const gridMeta = await page.evalJs(() => {
        const card = document.querySelector('.prd-card__in');
        card?.focus();
        return {
          role: card?.getAttribute('role'),
          tabindex: card?.getAttribute('tabindex'),
          name: card?.querySelector('.prd-card__name b')?.textContent?.trim() || ''
        };
      });
      assert.equal(gridMeta.role, 'button');
      assert.equal(gridMeta.tabindex, '0');

      await page.pressKey('Enter');
      await waitFor(page, () => Boolean(document.querySelector('dialog.sheet[open]')), 4000, 'sheet opened via grid Enter');
      const sheetTitleEnter = await page.evalJs(() => document.querySelector('dialog.sheet[open] #sheet-title, dialog.sheet[open] h2')?.textContent?.trim() || '');
      assert.ok(sheetTitleEnter.includes(gridMeta.name), `Expected sheet title to include "${gridMeta.name}", got "${sheetTitleEnter}"`);

      await page.pressKey('Escape');
      await waitFor(page, () => !document.querySelector('dialog.sheet[open]'), 4000, 'sheet closed after grid Enter');

      await page.evalJs(() => document.querySelector('.prd-card__in')?.focus());
      await page.pressKey(' ');
      await waitFor(page, () => Boolean(document.querySelector('dialog.sheet[open]')), 4000, 'sheet opened via grid Space');
      const sheetTitleSpace = await page.evalJs(() => document.querySelector('dialog.sheet[open] #sheet-title, dialog.sheet[open] h2')?.textContent?.trim() || '');
      assert.ok(sheetTitleSpace.includes(gridMeta.name), `Expected sheet title to include "${gridMeta.name}", got "${sheetTitleSpace}"`);
    } finally {
      await page.close();
    }
  });

  test('[T5-42] (F14, F17) CRM customers enforce validateOptionalBdPhone and PDP .nf-btn-trade-inquiry meets >=24px target height', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const s542 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s542Admin = await createSessionClient(s542, 'admin');

      // 1. Invalid phone rejected on createCustomer & updateCustomer
      const badCreate = await s542Admin.request('POST', '/api/customers', {
        body: { name: 'Bad Phone Patron', email: 'badcust542@example.com', phone: 'not-a-phone' }
      });
      assert.equal(badCreate.status, 400);

      const okCreate = await s542Admin.request('POST', '/api/customers', {
        body: { name: 'Valid Phone Patron', email: 'goodcust542@example.com', phone: '+880 1712-345678' }
      });
      assert.equal(okCreate.status, 201);
      assert.equal(okCreate.json?.customer?.phone, '01712345678');

      const cid = okCreate.json.customer.id;
      const badUpdate = await s542Admin.request('PUT', `/api/customers/${encodeURIComponent(cid)}`, {
        body: { phone: 'still-not-a-phone' }
      });
      assert.equal(badUpdate.status, 400);

      const okUpdate = await s542Admin.request('PUT', `/api/customers/${encodeURIComponent(cid)}`, {
        body: { phone: '+880 1811-223344' }
      });
      assert.equal(okUpdate.status, 200);
      assert.equal(okUpdate.json?.customer?.phone, '01811223344');

      // 2. WCAG 2.5.8 target height >= 24px on .nf-btn-trade-inquiry on Desktop & Mobile
      await page.setViewport(1280, 800);
      await page.goto(`${s542.baseUrl}/?autostart=1#/product/NAT-234`);
      await waitFor(page, () => Boolean(document.querySelector('.nf-btn-trade-inquiry')), 8000, 'trade inquiry button rendered');
      const desktopRect = await page.evalJs(() => {
        const r = document.querySelector('.nf-btn-trade-inquiry')?.getBoundingClientRect();
        return r ? { w: r.width, h: r.height } : null;
      });
      assert.ok(desktopRect && desktopRect.h >= 24, `Desktop .nf-btn-trade-inquiry height ${desktopRect?.h} < 24px`);

      await page.setViewport(375, 812);
      const mobileRect = await page.evalJs(() => {
        const r = document.querySelector('.nf-btn-trade-inquiry')?.getBoundingClientRect();
        return r ? { w: r.width, h: r.height } : null;
      });
      assert.ok(mobileRect && mobileRect.h >= 24, `Mobile .nf-btn-trade-inquiry height ${mobileRect?.h} < 24px`);
    } finally {
      await page.close();
      await s542.stop();
    }
  });

  test('[T5-43] (F9, F11, F13, F14) Decant-only admin override on POR SKU keeps bottle locked and renders decant PDP/quick-add cleanly', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const s543 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s543Admin = await createSessionClient(s543, 'admin');
      const s543Cust = await createSessionClient(s543, 'customer');

      await s543Admin.request('PUT', '/api/products/NCU-0829/stock', { body: { stock: 10 } });
      const putRes = await s543Admin.request('PUT', '/api/products/NCU-0829', {
        body: { decantPrices: { '5ml': 900 } }
      });
      assert.equal(putRes.status, 200);
      assert.equal(putRes.json?.product?.priceOnRequest, true, 'Decant-only override must keep bottle priceOnRequest=true');

      const catOne = await httpRequest(s543.baseUrl, 'GET', '/api/catalog/NCU-0829', { ip: s543.nextIp('t543-c1') });
      assert.equal(catOne.status, 200);
      assert.equal(catOne.json?.product?.priceOnRequest, true);
      assert.equal(catOne.json?.product?.sellPriceBdt, null);
      assert.equal(catOne.json?.product?.decantPrices?.['5ml'], 900);
      assert.equal(catOne.json?.product?.startingPrice, 900);

      // Bottle checkout and unpriced 10ml decant checkout must both reject 400
      const bottleOrder = await s543Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0829', name: 'Bayaan For Women', format: 'Flacon (100ML)', qty: 1 }],
          customerName: 'Tier5 DecantOnly Bottle',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(bottleOrder.status, 400, `Expected 400 for POR bottle checkout, got ${bottleOrder.status}: ${bottleOrder.rawText}`);

      const unpricedDecantOrder = await s543Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0829', name: 'Bayaan For Women', format: '10ml Decant', qty: 1 }],
          customerName: 'Tier5 Unpriced Decant',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(unpricedDecantOrder.status, 400, `Expected 400 for unpriced 10ml decant, got ${unpricedDecantOrder.status}`);

      // Priced 5ml Decant checkout succeeds at ৳900
      const decantOrder = await s543Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0829', name: 'Bayaan For Women', format: '5ml Decant', qty: 1 }],
          customerName: 'Tier5 Valid 5ml Decant',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(decantOrder.status, 201, `Expected 201 for 5ml decant order, got ${decantOrder.status}: ${decantOrder.rawText}`);
      assert.equal(decantOrder.json?.order?.items?.[0]?.price, 900);

      // Browser PDP opens on 5ml ৳900 (not "Add to Scent Bag — Price on Request")
      await page.setViewport(1280, 800);
      await page.goto(`${s543.baseUrl}/?autostart=1#/product/NCU-0829`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          (document.getElementById('nf-pdp-price')?.textContent || '').includes('900'),
        8000,
        'NCU-0829 PDP opened on 5ml 900'
      );
      const pdpDecant = await page.evalJs(() => ({
        price: document.getElementById('nf-pdp-price')?.textContent?.trim() || '',
        cta: document.getElementById('nf-pdp-add-btn')?.textContent?.trim() || '',
        activeDecant: document.querySelector('#nf-pdp-selectors [data-select-decant].is-active')?.getAttribute('data-select-decant') || ''
      }));
      assert.equal(pdpDecant.activeDecant, '5ml');
      assert.ok(pdpDecant.price.includes('900'), `Expected ৳900, got ${pdpDecant.price}`);
      assert.equal(pdpDecant.cta, 'Add to Scent Bag — ৳900');

      // Clicking 100ML bottle chip keeps bottle locked as Price on Request
      await page.click('#nf-pdp-selectors [data-select-variant="NCU-0829"]');
      await waitFor(
        page,
        () => (document.getElementById('nf-pdp-price')?.textContent || '').trim() === 'Price on Request',
        4000,
        'NCU-0829 bottle chip shows Price on Request'
      );
      const bottleCta = await page.evalJs(() => document.getElementById('nf-pdp-add-btn')?.textContent?.trim() || '');
      assert.equal(bottleCta, 'Inquire / Notify Me');

      // Explore card displays "From ৳900" and quick-add adds ONLY 5ml Decant ৳900 (not 100ml Flacon ৳900)
      await page.goto(`${s543.baseUrl}/?autostart=1#/explore?search=Bayaan`);
      await waitFor(
        page,
        () => Boolean(document.querySelector('#nf-grid .nf-card[data-product-id="NCU-0829"]')),
        8000,
        'NCU-0829 Explore card rendered'
      );
      const cardInfo = await page.evalJs(() => {
        localStorage.removeItem('nefertum:cart');
        if (window.NefertumStore?.STATE) window.NefertumStore.STATE.cart = [];
        const card = document.querySelector('#nf-grid .nf-card[data-product-id="NCU-0829"]');
        return {
          priceBadge: card?.querySelector('.nf-card__price-badge')?.textContent?.trim() || '',
          quickBtn: card?.querySelector('.nf-card__quick-add')?.textContent?.trim() || ''
        };
      });
      assert.equal(cardInfo.priceBadge, 'From ৳900');
      assert.equal(cardInfo.quickBtn, '+ Bag');

      await page.click('#nf-grid .nf-card[data-product-id="NCU-0829"] .nf-card__quick-add');
      await waitFor(
        page,
        () => {
          const cart = JSON.parse(localStorage.getItem('nefertum:cart') || '[]');
          return cart.some(c => c.id === 'NCU-0829');
        },
        4000,
        'NCU-0829 quick-add added to cart'
      );
      const cartAfterQuick = await page.evalJs(() => JSON.parse(localStorage.getItem('nefertum:cart') || '[]'));
      const added829 = cartAfterQuick.find(c => c.id === 'NCU-0829');
      assert.ok(added829);
      assert.equal(added829.formatKey, 'decant');
      assert.equal(added829.sizeMl, 5);
      assert.equal(added829.price, 900);
      const qsizeCount = await page.evalJs(() => document.querySelectorAll('.nf-qsize-pop').length);
      assert.equal(qsizeCount, 0, 'Single 5ml option should not offer 100ml Flacon popover');
    } finally {
      await page.close();
      await s543.stop();
    }
  });

  test('[T5-44] (F9, F13, F14) Re-locking priceOnRequest=true blocks checkout, clears variants[0].price, and keeps variant chip locked', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const s544 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s544Admin = await createSessionClient(s544, 'admin');
      const s544Cust = await createSessionClient(s544, 'customer');

      await s544Admin.request('PUT', '/api/products/NCU-0386/stock', { body: { stock: 10 } });
      const unlockRes = await s544Admin.request('PUT', '/api/products/NCU-0386', {
        body: { sellPriceBdt: 9999 }
      });
      assert.equal(unlockRes.status, 200);

      const relockRes = await s544Admin.request('PUT', '/api/products/NCU-0386', {
        body: { priceOnRequest: true }
      });
      assert.equal(relockRes.status, 200);
      assert.equal(relockRes.json?.product?.priceOnRequest, true);

      // Authoritative checkout must reject re-locked NCU-0386 with 400 (both bottle and generic decant)
      const relockedOrder = await s544Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0386', name: 'Man', format: 'Flacon (100ML)', qty: 1 }],
          customerName: 'Tier5 Relock Attempt',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(relockedOrder.status, 400, `Expected 400 for re-locked POR SKU, got ${relockedOrder.status}: ${relockedOrder.rawText}`);

      const relockedDecant = await s544Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0386', name: 'Man', format: 'Decant', qty: 1 }],
          customerName: 'Tier5 Relock Decant Attempt',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(relockedDecant.status, 400, `Expected 400 for generic decant on re-locked POR SKU without decantPrices, got ${relockedDecant.status}`);

      // Single catalog GET clears variants[0].price and sellPriceBdt while preserving sibling NCU-0387
      const catRelocked = await httpRequest(s544.baseUrl, 'GET', '/api/catalog/NCU-0386', { ip: s544.nextIp('t544-c1') });
      assert.equal(catRelocked.status, 200);
      assert.equal(catRelocked.json?.product?.priceOnRequest, true);
      assert.equal(catRelocked.json?.product?.sellPriceBdt, null);
      assert.equal(catRelocked.json?.product?.variants?.[0]?.id, 'NCU-0386');
      assert.equal(catRelocked.json?.product?.variants?.[0]?.price, null);
      assert.equal(catRelocked.json?.product?.variants?.[1]?.id, 'NCU-0387');
      assert.equal(catRelocked.json?.product?.variants?.[1]?.price, 5700);

      // Browser PDP: clicking NCU-0386 chip stays locked; clicking NCU-0387 unlocks ৳5,700
      await page.setViewport(1280, 800);
      await page.goto(`${s544.baseUrl}/?autostart=1#/product/NCU-0386`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          Boolean(document.querySelector('[data-select-variant="NCU-0386"]')),
        8000,
        'NCU-0386 PDP loaded'
      );

      await page.click('[data-select-variant="NCU-0386"]');
      const after386Click = await page.evalJs(() => ({
        price: document.getElementById('nf-pdp-price')?.textContent?.trim() || '',
        cta: document.getElementById('nf-pdp-add-btn')?.textContent?.trim() || '',
        chipText: document.querySelector('[data-select-variant="NCU-0386"] .nf-vessel-card__price')?.textContent?.trim() || ''
      }));
      assert.equal(after386Click.price, 'Price on Request');
      assert.equal(after386Click.cta, 'Inquire / Notify Me');
      assert.equal(after386Click.chipText, 'Price on Request');

      await page.click('[data-select-variant="NCU-0387"]');
      await waitFor(
        page,
        () => (document.getElementById('nf-pdp-price')?.textContent || '').includes('5,700'),
        4000,
        'NCU-0387 sibling variant unlocked'
      );
      const after387Click = await page.evalJs(() => ({
        price: document.getElementById('nf-pdp-price')?.textContent?.trim() || '',
        cta: document.getElementById('nf-pdp-add-btn')?.textContent?.trim() || ''
      }));
      assert.ok(after387Click.price.includes('5,700'));
      assert.equal(after387Click.cta, 'Add to Scent Bag — ৳5,700');
    } finally {
      await page.close();
      await s544.stop();
    }
  });

  test('[T5-45] (F10, F11, F17) Concierge Escape does not close PDP and global hotkeys (b, /) are suppressed inside open modals', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);

      // 1. Ensure guest state, open PDP A1 -> open #customer-concierge-panel -> press Escape -> ONLY concierge closes
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/A1`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          Boolean(document.getElementById('customer-concierge-launcher')),
        8000,
        'PDP A1 & concierge launcher ready'
      );
      await page.evalJs(async () => {
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      });
      await page.click('#customer-concierge-launcher');
      await waitFor(
        page,
        () => {
          const p = document.getElementById('customer-concierge-panel');
          return Boolean(p && !p.hidden);
        },
        4000,
        'concierge panel opened'
      );
      await page.evalJs(() => {
        const focusEl = document.getElementById('customer-concierge-signin') || document.getElementById('customer-concierge-close');
        focusEl?.focus();
      });
      await page.pressKey('Escape');
      await waitFor(
        page,
        () => Boolean(document.getElementById('customer-concierge-panel')?.hidden),
        4000,
        'concierge panel closed on Escape'
      );
      const afterConciergeEsc = await page.evalJs(() => ({
        pdpActive: Boolean(document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')),
        hash: window.location.hash,
        panelHidden: Boolean(document.getElementById('customer-concierge-panel')?.hidden)
      }));
      assert.equal(afterConciergeEsc.panelHidden, true);
      assert.equal(afterConciergeEsc.pdpActive, true, 'Escape on concierge panel must NOT close underlying PDP');
      assert.equal(afterConciergeEsc.hash, '#/product/A1');

      // 1b. Concierge Sign-In -> #modal-auth -> Escape over PDP restores focus to visible PDP/launcher (not stranded in closing #modal-auth)
      await page.click('#customer-concierge-launcher');
      await waitFor(
        page,
        () => {
          const p = document.getElementById('customer-concierge-panel');
          return Boolean(p && !p.hidden && document.getElementById('customer-concierge-signin'));
        },
        4000,
        'concierge signin button visible'
      );
      await page.click('#customer-concierge-signin');
      await waitFor(
        page,
        () => Boolean(document.getElementById('modal-auth')?.classList.contains('is-open')),
        4000,
        'modal-auth opened from concierge signin'
      );
      await page.evalJs(() => document.querySelector('#modal-auth .s-close-btn')?.focus());
      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('modal-auth')?.classList.contains('is-open'),
        4000,
        'modal-auth closed on Escape over PDP'
      );
      const afterAuthEsc = await page.evalJs(() => {
        const modal = document.getElementById('modal-auth');
        const pdp = document.getElementById('nf-pdp-overlay');
        const launcher = document.getElementById('customer-concierge-launcher');
        const active = document.activeElement;
        const rect = active?.getBoundingClientRect?.() || { width: 0, height: 0 };
        const style = active ? window.getComputedStyle(active) : null;
        return {
          modalOpen: Boolean(modal?.classList.contains('is-open')),
          pdpActive: Boolean(pdp?.classList.contains('is-active')),
          isBody: active === document.body,
          inModalAuth: Boolean(modal && active && modal.contains(active)),
          inPdpOrLauncher: Boolean(active && ((pdp && pdp.contains(active)) || (launcher && (active === launcher || launcher.contains(active))))),
          isVisible: Boolean(active && style && style.display !== 'none' && style.visibility !== 'hidden' && (rect.width > 0 || rect.height > 0))
        };
      });
      assert.equal(afterAuthEsc.modalOpen, false);
      assert.equal(afterAuthEsc.pdpActive, true, 'Escape on #modal-auth must keep underlying PDP active');
      assert.equal(afterAuthEsc.isBody, false, 'Focus must not drop to document.body');
      assert.equal(afterAuthEsc.inModalAuth, false, 'Focus must not remain stranded inside closing #modal-auth');
      assert.equal(afterAuthEsc.inPdpOrLauncher, true, 'Focus must restore to #nf-pdp-overlay or #customer-concierge-launcher');
      assert.equal(afterAuthEsc.isVisible, true, 'Restored activeElement must be visible');

      // 2. Open #nf-wholesale-modal over NAT-234 -> focus .nf-drawer-close -> press 'b' -> #cart-drawer stays closed
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/NAT-234`);
      await waitFor(page, () => Boolean(document.querySelector('[data-open-wholesale="true"]')), 8000, 'NAT-234 wholesale button');
      await page.click('[data-open-wholesale="true"]');
      await waitFor(
        page,
        () => {
          const ws = document.getElementById('nf-wholesale-modal');
          return Boolean(ws && getComputedStyle(ws).display !== 'none');
        },
        4000,
        'wholesale modal open'
      );
      await page.evalJs(() => document.querySelector('#nf-wholesale-modal .nf-drawer-close')?.focus());
      await page.pressKey('b');
      await new Promise(r => setTimeout(r, 150));
      const afterBHotkey = await page.evalJs(() => ({
        cartOpen: Boolean(document.getElementById('cart-drawer')?.classList.contains('is-open')),
        inWs: Boolean(document.getElementById('nf-wholesale-modal')?.contains(document.activeElement))
      }));
      assert.equal(afterBHotkey.cartOpen, false, 'Hotkey b must NOT open #cart-drawer while #nf-wholesale-modal is open');
      assert.equal(afterBHotkey.inWs, true);

      // 3. Close wholesale/PDP cleanly, open #modal-auth -> focus .s-close-btn -> press '/' -> hash must NOT navigate to #/explore
      await page.pressKey('Escape');
      await waitFor(
        page,
        () => {
          const ws = document.getElementById('nf-wholesale-modal');
          return Boolean(!ws || getComputedStyle(ws).display === 'none');
        },
        4000,
        'wholesale modal closed'
      );
      await page.evalJs(() => { window.location.hash = '#/'; });
      await waitFor(
        page,
        () => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          !document.getElementById('site-nav')?.inert,
        4000,
        'PDP closed & nav active'
      );
      await page.click('#nav-auth-btn');
      await waitFor(page, () => Boolean(document.getElementById('modal-auth')?.classList.contains('is-open')), 4000, 'modal-auth open');
      await page.evalJs(() => document.querySelector('#modal-auth .s-close-btn')?.focus());
      await page.pressKey('/');
      await new Promise(r => setTimeout(r, 150));
      const afterSlashHotkey = await page.evalJs(() => ({
        hash: window.location.hash,
        exploreActive: Boolean(document.getElementById('nf-explore-overlay')?.classList.contains('is-active')),
        authOpen: Boolean(document.getElementById('modal-auth')?.classList.contains('is-open'))
      }));
      assert.equal(afterSlashHotkey.authOpen, true);
      assert.equal(afterSlashHotkey.exploreActive, false, 'Hotkey / must NOT open #nf-explore-overlay while #modal-auth is open');
      assert.notEqual(afterSlashHotkey.hash, '#/explore');
    } finally {
      await page.close();
    }
  });

  test('[T5-46] (F14, F17) Admin #/customers and #/dashboard table rows expose role="button" and activate via Enter/Space', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const s546 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s546Admin = await createSessionClient(s546, 'admin');
      const s546Cust = await createSessionClient(s546, 'customer');

      // Seed at least one customer & order so both tables have deterministic rows
      const custCreate = await s546Admin.request('POST', '/api/customers', {
        body: { name: 'Keyboard Audit Patron', email: 'kbd_patron_546@example.com', phone: '01712345678' }
      });
      assert.equal(custCreate.status, 201);
      await s546Admin.request('PUT', '/api/products/A1/stock', { body: { stock: 10 } });
      const ordCreate = await s546Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }],
          customerName: 'Dashboard Row Patron',
          phone: '01712345678',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(ordCreate.status, 201);

      await page.setViewport(1280, 800);
      await page.goto(`${s546.baseUrl}/admin`);
      await waitFor(page, () => Boolean(document.getElementById('admin-login-email')), 6000, '/admin login');
      await page.evalJs((em, pw) => {
        document.getElementById('admin-login-email').value = em;
        document.getElementById('admin-login-pass').value = pw;
        document.getElementById('admin-login-submit')?.click();
      }, DEMO_ACCOUNTS.admin.email, DEMO_ACCOUNTS.admin.password);
      await waitFor(
        page,
        () => Boolean(document.querySelector('a.tab[data-route="customers"]')) &&
          !document.getElementById('admin-login-email')?.offsetParent,
        8000,
        '/admin shell loaded'
      );

      // 1. #/customers row keyboard Enter & Space
      await page.goto(`${s546.baseUrl}/admin#/customers`);
      await waitFor(
        page,
        () => Boolean(document.querySelector('[data-view="customers"]:not([hidden]) tbody tr[data-cid]')),
        8000,
        'customers table row rendered'
      );
      const cusRowMeta = await page.evalJs(() => {
        const row = document.querySelector('[data-view="customers"] tbody tr[data-cid]');
        row?.focus();
        return {
          role: row?.getAttribute('role'),
          tabindex: row?.getAttribute('tabindex'),
          name: row?.querySelector('.cus-who b')?.textContent?.trim() || '',
          focused: document.activeElement === row
        };
      });
      assert.equal(cusRowMeta.role, 'button');
      assert.equal(cusRowMeta.tabindex, '0');
      assert.equal(cusRowMeta.focused, true);

      await page.pressKey('Enter');
      await waitFor(page, () => Boolean(document.querySelector('dialog.sheet[open]')), 4000, 'customer sheet opened via Enter');
      const sheetTitleEnter = await page.evalJs(() => document.querySelector('dialog.sheet[open] #sheet-title, dialog.sheet[open] h2')?.textContent?.trim() || '');
      assert.ok(sheetTitleEnter.includes(cusRowMeta.name), `Expected customer sheet "${cusRowMeta.name}", got "${sheetTitleEnter}"`);

      await page.pressKey('Escape');
      await waitFor(page, () => !document.querySelector('dialog.sheet[open]'), 4000, 'customer sheet closed');

      await page.evalJs(() => document.querySelector('[data-view="customers"] tbody tr[data-cid]')?.focus());
      await page.pressKey(' ');
      await waitFor(page, () => Boolean(document.querySelector('dialog.sheet[open]')), 4000, 'customer sheet opened via Space');

      await page.pressKey('Escape');
      await waitFor(page, () => !document.querySelector('dialog.sheet[open]'), 4000, 'customer sheet closed after Space');

      // 2. #/dashboard recent orders row keyboard Enter
      await page.goto(`${s546.baseUrl}/admin#/dashboard`);
      await waitFor(
        page,
        () => {
          const view = document.querySelector('[data-view="dashboard"]:not([hidden])');
          return Boolean(view && view.querySelector('tr[data-href]'));
        },
        8000,
        'dashboard recent order row rendered'
      );
      await waitFor(
        page,
        () => {
          const row = document.querySelector('[data-view="dashboard"] tr[data-href]');
          if (!row) return false;
          row.focus();
          return document.activeElement === row;
        },
        4000,
        'dashboard order row focused'
      );
      const dashRowMeta = await page.evalJs(() => {
        const row = document.querySelector('[data-view="dashboard"] tr[data-href]');
        return {
          role: row?.getAttribute('role'),
          tabindex: row?.getAttribute('tabindex'),
          href: row?.getAttribute('data-href') || '',
          focused: document.activeElement === row
        };
      });
      assert.equal(dashRowMeta.role, 'button');
      assert.equal(dashRowMeta.tabindex, '0');
      assert.equal(dashRowMeta.focused, true);

      await page.pressKey('Enter');
      await waitFor(
        page,
        expectedHash => window.location.hash === expectedHash,
        4000,
        'dashboard Enter navigated to order',
        dashRowMeta.href
      );
    } finally {
      await page.close();
      await s546.stop();
    }
  });

  test('[T5-47] (F9, F13, F14) Sibling variant POR lock and archival block host checkout and sync catalog variants[]', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const s547 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s547Admin = await createSessionClient(s547, 'admin');
      const s547Cust = await createSessionClient(s547, 'customer');

      await s547Admin.request('PUT', '/api/products/NCU-0005/stock', { body: { stock: 10 } });
      await s547Admin.request('PUT', '/api/products/NCU-0004/stock', { body: { stock: 10 } });

      // 1. Lock sibling NCU-0004 (Tester Bottle) to priceOnRequest: true
      const lockRes = await s547Admin.request('PUT', '/api/products/NCU-0004', {
        body: { priceOnRequest: true }
      });
      assert.equal(lockRes.status, 200);

      const catSinglePor = await httpRequest(s547.baseUrl, 'GET', '/api/catalog/NCU-0005', { ip: s547.nextIp('t547-c1') });
      assert.equal(catSinglePor.status, 200);
      const porSibling = catSinglePor.json?.product?.variants?.find(v => v.id === 'NCU-0004');
      assert.ok(porSibling, 'NCU-0004 variant entry should still exist when POR-locked');
      assert.equal(porSibling.price, null, 'GET /api/catalog/NCU-0005 must set POR sibling NCU-0004 price=null');

      const catListPor = await httpRequest(s547.baseUrl, 'GET', '/api/catalog?q=NCU-0005', { ip: s547.nextIp('t547-l1') });
      assert.equal(catListPor.status, 200);
      const listHostPor = catListPor.json?.items?.find(i => i.id === 'NCU-0005');
      assert.equal(listHostPor?.variants?.find(v => v.id === 'NCU-0004')?.price, null, 'GET /api/catalog list must sync POR sibling price=null');

      // Ordering host NCU-0005 with format: 'Tester' must reject 400 while Full Presentation succeeds 201
      const porTesterOrder = await s547Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0005', format: 'Tester', size: '100ML', qty: 1 }],
          customerName: 'Sibling POR Tester',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(porTesterOrder.status, 400, `Expected 400 for POR sibling tester via host SKU, got ${porTesterOrder.status}`);

      const validHostOrder = await s547Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0005', format: 'Full Presentation', size: '100ML', qty: 1 }],
          customerName: 'Host Active Bottle',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(validHostOrder.status, 201);
      assert.equal(validHostOrder.json?.order?.items?.[0]?.price, 3050);

      // Browser PDP on NCU-0005 must show NCU-0004 chip as Price on Request
      await page.setViewport(1280, 800);
      await page.goto(`${s547.baseUrl}/?autostart=1#/product/NCU-0005`);
      await waitFor(page, () => Boolean(document.querySelector('[data-select-variant="NCU-0004"]')), 8000, 'NCU-0005 PDP variants');
      await page.click('[data-select-variant="NCU-0004"]');
      const porChipState = await page.evalJs(() => ({
        price: document.getElementById('nf-pdp-price')?.textContent?.trim() || '',
        cta: document.getElementById('nf-pdp-add-btn')?.textContent?.trim() || ''
      }));
      assert.equal(porChipState.price, 'Price on Request');
      assert.equal(porChipState.cta, 'Inquire / Notify Me');

      // 2. Archive sibling NCU-0004 via DELETE /api/products/NCU-0004
      const delRes = await s547Admin.request('DELETE', '/api/products/NCU-0004');
      assert.equal(delRes.status, 200);

      const catSingleArch = await httpRequest(s547.baseUrl, 'GET', '/api/catalog/NCU-0005', { ip: s547.nextIp('t547-c2') });
      assert.equal(catSingleArch.status, 200);
      assert.equal(catSingleArch.json?.product?.variants?.some(v => v.id === 'NCU-0004'), false, 'Archived sibling NCU-0004 must be omitted from GET /api/catalog/NCU-0005 variants[]');

      const catListArch = await httpRequest(s547.baseUrl, 'GET', '/api/catalog?q=NCU-0005', { ip: s547.nextIp('t547-l2') });
      const listHostArch = catListArch.json?.items?.find(i => i.id === 'NCU-0005');
      assert.equal(listHostArch?.variants?.some(v => v.id === 'NCU-0004'), false, 'Archived sibling NCU-0004 must be omitted from GET /api/catalog list variants[]');

      const archTesterOrder = await s547Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0005', format: 'Tester', size: '100ML', qty: 1 }],
          customerName: 'Archived Sibling Tester',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(archTesterOrder.status, 400, `Expected 400 for archived sibling tester via host SKU, got ${archTesterOrder.status}`);
    } finally {
      await page.close();
      await s547.stop();
    }
  });

  test('[T5-48] (F2, F9, F14) normalizeLiveCatalogItem gates bottle swatch on POR curated SKUs & createOrder persists decant item.size as sizeMl', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const { normalizeLiveCatalogItem } = await import('../../assets/editorial-logic.js');
    const s548 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s548Admin = await createSessionClient(s548, 'admin');
      const s548Cust = await createSessionClient(s548, 'customer');

      await s548Admin.request('PUT', '/api/products/NCU-0829/stock', { body: { stock: 20 } });

      // 1. Single 5ml decant override on POR NCU-0829
      const put5 = await s548Admin.request('PUT', '/api/products/NCU-0829', {
        body: { decantPrices: { '5ml': 900 } }
      });
      assert.equal(put5.status, 200);
      const cat5 = await httpRequest(s548.baseUrl, 'GET', '/api/catalog/NCU-0829', { ip: s548.nextIp('t548-c1') });
      assert.equal(cat5.status, 200);

      const norm5 = normalizeLiveCatalogItem(cat5.json.product);
      assert.equal(norm5.swatches.some(s => s.key === 'bottle'), false, 'POR decant-only item must not fabricate bottle swatch');
      assert.equal(norm5.prices.bottle, undefined);
      assert.deepEqual(norm5.swatches.map(s => [s.key, s.price, s.sizeMl]), [['decant5', 900, 5]]);

      // 2. Multi-decant override (8ml, 2ml alongside 5ml) on POR NCU-0829
      const putMulti = await s548Admin.request('PUT', '/api/products/NCU-0829', {
        body: { decantPrices: { '8ml': 1200, '2ml': 400 } }
      });
      assert.equal(putMulti.status, 200);
      const catMulti = await httpRequest(s548.baseUrl, 'GET', '/api/catalog/NCU-0829', { ip: s548.nextIp('t548-c2') });
      assert.equal(catMulti.status, 200);

      const normMulti = normalizeLiveCatalogItem(catMulti.json.product);
      assert.equal(normMulti.swatches.some(s => s.key === 'bottle'), false, 'POR multi-decant item must not fabricate bottle swatch');
      assert.deepEqual(
        normMulti.swatches.map(s => [s.key, s.price, s.sizeMl]),
        [
          ['decant8', 1200, 8],
          ['decant5', 900, 5],
          ['decant2', 400, 2]
        ]
      );

      // Browser module check on storefront page
      await page.setViewport(1280, 800);
      await page.goto(`${s548.baseUrl}/?autostart=1`);
      const browserNorm = await page.evalJs(async () => {
        const mod = await import('/assets/editorial-logic.js');
        const res = await fetch('/api/catalog/NCU-0829');
        const data = await res.json();
        const norm = mod.normalizeLiveCatalogItem(data.product);
        return {
          keys: norm.swatches.map(s => s.key),
          prices: norm.swatches.map(s => s.price),
          hasBottlePrice: norm.prices.bottle !== undefined
        };
      });
      assert.deepEqual(browserNorm.keys, ['decant8', 'decant5', 'decant2']);
      assert.deepEqual(browserNorm.prices, [1200, 900, 400]);
      assert.equal(browserNorm.hasBottlePrice, false);

      // 3. Bug 3: POST /api/orders with format: 'Decant' and size: '5ml'/'8ml'/'2ml' (omitting sizeMl) persists exact sizeMl & price
      for (const [sz, expectedMl, expectedPrice] of [['5ml', 5, 900], ['8ml', 8, 1200], ['2ml', 2, 400]]) {
        const decOrd = await s548Cust.request('POST', '/api/orders', {
          body: {
            items: [{ id: 'NCU-0829', format: 'Decant', size: sz, qty: 1 }],
            customerName: `Decant ${sz} Patron`,
            phone: '01711112222',
            address: 'Gulshan 2, Dhaka',
            city: 'Dhaka',
            deliveryZone: 'inside_dhaka',
            paymentMethod: 'cod'
          }
        });
        assert.equal(decOrd.status, 201, `Decant order ${sz} failed: ${decOrd.rawText}`);
        assert.equal(decOrd.json?.order?.items?.[0]?.sizeMl, expectedMl, `Expected sizeMl=${expectedMl} for size='${sz}'`);
        assert.equal(decOrd.json?.order?.items?.[0]?.price, expectedPrice, `Expected price=${expectedPrice} for size='${sz}'`);
      }
    } finally {
      await page.close();
      await s548.stop();
    }
  });

  test('[T5-49] (F10, F16) Auth login and registration reject non-string input types without TypeError leaks or coercion', async () => {
    const s549 = await startServer({ trustProxy: false });
    try {
      const loginPayloads = [
        { email: ['admin@nefertum.com.bd'], password: 'x' },
        { email: 123, password: {} },
        { email: 'admin@nefertum.com.bd', password: { $ne: '' } },
        { email: { $gt: '' }, password: ['pass'] }
      ];
      for (const body of loginPayloads) {
        const res = await httpRequest(s549.baseUrl, 'POST', '/api/auth/login', {
          ip: s549.nextIp('t549-login'),
          headers: { Origin: s549.baseUrl },
          body
        });
        assert.equal(res.status, 401, `Expected 401 for malformed login payload ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
        assert.equal(res.json?.error, 'Invalid email or password');
        assert.ok(!/trim|TypeError|function/i.test(res.rawText), `Raw JS error leaked: ${res.rawText}`);
      }

      const registerPayloads = [
        { name: ['bad'], email: ['a@b.com'], password: 'Password123!' },
        { name: 'Bad User', email: { a: 'b@c.com' }, password: 'Password123!' },
        { name: 'Bad User', email: 'badtype@example.com', password: ['Password123!'] },
        { name: 'Bad User', email: 'badphone@example.com', password: 'Password123!', phone: ['01712345678'] }
      ];
      for (const body of registerPayloads) {
        const res = await httpRequest(s549.baseUrl, 'POST', '/api/auth/register', {
          ip: s549.nextIp('t549-reg'),
          headers: { Origin: s549.baseUrl },
          body
        });
        assert.equal(res.status, 400, `Expected 400 for malformed register payload ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
        assert.ok(!/trim|TypeError|function/i.test(res.rawText), `Raw JS error leaked: ${res.rawText}`);
      }
    } finally {
      await s549.stop();
    }
  });

  test('[T5-50] (F9, F14) Reverse sibling variant Full Presentation enforces sibling price, POR lock, and archive state', async () => {
    const s550 = await startServer({ trustProxy: false });
    try {
      const s550Admin = await createSessionClient(s550, 'admin');
      const s550Cust = await createSessionClient(s550, 'customer');

      await s550Admin.request('PUT', '/api/products/NCU-0084/stock', { body: { stock: 10 } });
      await s550Admin.request('PUT', '/api/products/NCU-0085/stock', { body: { stock: 10 } });
      await s550Admin.request('PUT', '/api/products/NCU-0428/stock', { body: { stock: 10 } });
      await s550Admin.request('PUT', '/api/products/NCU-0429/stock', { body: { stock: 10 } });

      // 1. Active NCU-0085 (Tester Bottle ৳4,450) ordered with format 'Full Presentation' must charge NCU-0084 price (৳5,850)
      const activeFullOrder = await s550Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0085', format: 'Full Presentation', size: '100ML', qty: 1 }],
          customerName: 'Reverse Sibling Active',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(activeFullOrder.status, 201, activeFullOrder.rawText);
      assert.equal(activeFullOrder.json?.order?.items?.[0]?.price, 5850);

      // 1b. Multi-Full-Presentation host NCU-0429 (EDT ৳14,900) preserves host price rather than colliding with NCU-0428 (EDP ৳14,550)
      const hostFullOrder = await s550Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0429', format: 'Full Presentation', size: '100ML', qty: 1 }],
          customerName: 'Multi-Full Host',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(hostFullOrder.status, 201, hostFullOrder.rawText);
      assert.equal(hostFullOrder.json?.order?.items?.[0]?.price, 14900);

      // 2. Lock NCU-0084 to priceOnRequest: true -> ordering NCU-0085 as 'Full Presentation' must reject 400
      const lockFullRes = await s550Admin.request('PUT', '/api/products/NCU-0084', {
        body: { priceOnRequest: true }
      });
      assert.equal(lockFullRes.status, 200);

      const catCheckPor = await httpRequest(s550.baseUrl, 'GET', '/api/catalog/NCU-0085', { ip: s550.nextIp('t550-c1') });
      assert.equal(catCheckPor.status, 200);
      assert.equal(catCheckPor.json?.product?.variants?.find(v => v.id === 'NCU-0084')?.price, null);
      assert.equal(catCheckPor.json?.product?.variants?.find(v => v.id === 'NCU-0085')?.price, 4450);

      const porFullOrder = await s550Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0085', format: 'Full Presentation', size: '100ML', qty: 1 }],
          customerName: 'Reverse Sibling POR',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(porFullOrder.status, 400, `Expected 400 when Full Presentation sibling NCU-0084 is POR, got ${porFullOrder.status}: ${porFullOrder.rawText}`);

      // Ordering NCU-0085's own Tester Bottle still succeeds at 4450
      const testerOrderWhileFullPor = await s550Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0085', format: 'Tester Bottle', size: '100ML', qty: 1 }],
          customerName: 'Host Tester Active',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(testerOrderWhileFullPor.status, 201);
      assert.equal(testerOrderWhileFullPor.json?.order?.items?.[0]?.price, 4450);

      // 3. Unlock NCU-0084 and lock host NCU-0085 (isPor=true on dbProd) -> Full Presentation sibling remains purchasable at 5850 while Tester fails 400
      assert.equal((await s550Admin.request('PUT', '/api/products/NCU-0084', { body: { priceOnRequest: false, sellPriceBdt: 5850 } })).status, 200);
      assert.equal((await s550Admin.request('PUT', '/api/products/NCU-0085', { body: { priceOnRequest: true } })).status, 200);

      const fullWhileHostPor = await s550Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0085', format: 'Full Presentation', size: '100ML', qty: 1 }],
          customerName: 'Sibling Active While Host POR',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(fullWhileHostPor.status, 201, fullWhileHostPor.rawText);
      assert.equal(fullWhileHostPor.json?.order?.items?.[0]?.price, 5850);

      const hostPorTesterBlocked = await s550Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0085', format: 'Tester Bottle', size: '100ML', qty: 1 }],
          customerName: 'Host POR Tester Blocked',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(hostPorTesterBlocked.status, 400);

      // 4. Unlock NCU-0085 and archive NCU-0084 -> Full Presentation via NCU-0085 must reject 400
      assert.equal((await s550Admin.request('PUT', '/api/products/NCU-0085', { body: { priceOnRequest: false, sellPriceBdt: 4450 } })).status, 200);
      assert.equal((await s550Admin.request('DELETE', '/api/products/NCU-0084')).status, 200);

      const archFullOrder = await s550Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0085', format: 'Full Presentation', size: '100ML', qty: 1 }],
          customerName: 'Reverse Sibling Archived',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(archFullOrder.status, 400, `Expected 400 when Full Presentation sibling NCU-0084 is archived, got ${archFullOrder.status}`);
    } finally {
      try {
        const s550CleanupAdmin = await createSessionClient(s550, 'admin');
        await s550CleanupAdmin.request('PUT', '/api/products/NCU-0084', { body: { status: 'active', priceOnRequest: false, sellPriceBdt: 5850 } });
        await s550CleanupAdmin.request('PUT', '/api/products/NCU-0085', { body: { status: 'active', priceOnRequest: false, sellPriceBdt: 4450 } });
      } catch (_) {}
      await s550.stop();
    }
  });

  test('[T5-51] (F9, F14, F15) Sibling variant stock: 0 blocks host order and deducts/restores exact resolved variant SKU', async () => {
    const s551 = await startServer({ trustProxy: false });
    try {
      const s551Admin = await createSessionClient(s551, 'admin');
      const s551Cust = await createSessionClient(s551, 'customer');

      await s551Admin.request('PUT', '/api/products/NCU-0004', { body: { status: 'active', priceOnRequest: false, sellPriceBdt: 3600 } });
      await s551Admin.request('PUT', '/api/products/NCU-0005', { body: { status: 'active', priceOnRequest: false, sellPriceBdt: 3050 } });
      await s551Admin.request('PUT', '/api/products/NCU-0004/stock', { body: { stock: 0 } });
      await s551Admin.request('PUT', '/api/products/NCU-0005/stock', { body: { stock: 10 } });

      // 1. NCU-0004 stock=0 must block host NCU-0005 with format='Tester' (even though NCU-0005 stock=10)
      const oosRes = await s551Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0005', format: 'Tester', size: '100ML', qty: 1 }],
          customerName: 'OOS Sibling Check',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(oosRes.status, 400, `Expected 400 Insufficient stock when sibling NCU-0004 stock=0, got ${oosRes.status}: ${oosRes.rawText}`);

      const stockAfterOos = (await s551Admin.request('GET', '/api/products/stock')).json.stock;
      assert.equal(stockAfterOos['NCU-0004'], 0);
      assert.equal(stockAfterOos['NCU-0005'], 10);

      // 2. Set NCU-0004 stock=2 -> ordering NCU-0005 format='Tester' deducts NCU-0004 (2->1) and leaves NCU-0005 at 10
      await s551Admin.request('PUT', '/api/products/NCU-0004/stock', { body: { stock: 2 } });
      const okRes = await s551Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0005', format: 'Tester', size: '100ML', qty: 1 }],
          customerName: 'Sibling Stock Deduct',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(okRes.status, 201, okRes.rawText);
      assert.equal(okRes.json?.order?.items?.[0]?.price, 3600);
      assert.equal(okRes.json?.order?.items?.[0]?.stockSkuId, 'NCU-0004');

      const stockAfterOrder = (await s551Admin.request('GET', '/api/products/stock')).json.stock;
      assert.equal(stockAfterOrder['NCU-0004'], 1, 'Sibling NCU-0004 stock must decrement to 1');
      assert.equal(stockAfterOrder['NCU-0005'], 10, 'Host NCU-0005 stock must remain 10');

      // 3. Cancel order -> restores NCU-0004 to 2 (leaving NCU-0005 at 10)
      const orderId = okRes.json.order.orderId;
      const cancelRes = await s551Admin.request('PUT', `/api/orders/${orderId}/status`, { body: { status: 'cancelled' } });
      assert.equal(cancelRes.status, 200);
      assert.equal(cancelRes.json?.order?.stockRestored, true);

      const stockAfterCancel = (await s551Admin.request('GET', '/api/products/stock')).json.stock;
      assert.equal(stockAfterCancel['NCU-0004'], 2, 'Cancelling order must restore sibling NCU-0004 stock to 2');
      assert.equal(stockAfterCancel['NCU-0005'], 10);

      // 4. Reactivate order -> re-deducts NCU-0004 to 1 (leaving NCU-0005 at 10)
      const reactivateRes = await s551Admin.request('PUT', `/api/orders/${orderId}/status`, { body: { status: 'paid' } });
      assert.equal(reactivateRes.status, 200);

      const stockAfterReactivate = (await s551Admin.request('GET', '/api/products/stock')).json.stock;
      assert.equal(stockAfterReactivate['NCU-0004'], 1, 'Reactivating order must re-deduct sibling NCU-0004 stock to 1');
      assert.equal(stockAfterReactivate['NCU-0005'], 10);

      // 5. Decant on host NCU-0005 deducts host NCU-0005 (10->9), not NCU-0004
      const decantOrder = await s551Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0005', format: 'Decant', size: '5ml', qty: 1 }],
          customerName: 'Host Decant Stock',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(decantOrder.status, 201, decantOrder.rawText);
      assert.equal(decantOrder.json?.order?.items?.[0]?.price, 300);

      const stockAfterDecant = (await s551Admin.request('GET', '/api/products/stock')).json.stock;
      assert.equal(stockAfterDecant['NCU-0005'], 9);
      assert.equal(stockAfterDecant['NCU-0004'], 1);
    } finally {
      await s551.stop();
    }
  });

  test('[T5-52] (F9) Custom blend item.size drives authoritative pricing and non-numeric-leading size extracts sizeMl', async () => {
    const s552 = await startServer({ trustProxy: false });
    try {
      const s552Admin = await createSessionClient(s552, 'admin');
      const s552Cust = await createSessionClient(s552, 'customer');

      await s552Admin.request('PUT', '/api/products/NAT-234/stock', { body: { stock: 20 } });
      await s552Admin.request('PUT', '/api/products/NAT-235/stock', { body: { stock: 20 } });
      await s552Admin.request('PUT', '/api/products/NCU-0829/stock', { body: { stock: 20 } });
      await s552Admin.request('PUT', '/api/products/NCU-0829', { body: { decantPrices: { '5ml': 900 } } });

      for (const [sz, expectedMl, expectedPrice] of [['30ml', 30, 800], ['100ml', 100, 1550], ['6ml', 6, 450]]) {
        const blendRes = await s552Cust.request('POST', '/api/orders', {
          body: {
            items: [{
              id: 'NAT-234-blend',
              blendOilIds: ['NAT-234', 'NAT-235'],
              format: 'Custom Blend',
              size: sz,
              qty: 1
            }],
            customerName: `Blend ${sz} Patron`,
            phone: '01711112222',
            address: 'Gulshan 2, Dhaka',
            city: 'Dhaka',
            deliveryZone: 'inside_dhaka',
            paymentMethod: 'cod'
          }
        });
        assert.equal(blendRes.status, 201, `Custom blend ${sz} failed: ${blendRes.rawText}`);
        assert.equal(blendRes.json?.order?.items?.[0]?.sizeMl, expectedMl);
        assert.equal(blendRes.json?.order?.items?.[0]?.price, expectedPrice, `Expected price ${expectedPrice} for Custom Blend size=${sz}`);
      }

      // Non-numeric-leading size string ('Travel 5ml') must persist sizeMl: 5 instead of bottleSizeMl (100)
      const travelDecantRes = await s552Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'NCU-0829', format: 'Decant', size: 'Travel 5ml', qty: 1 }],
          customerName: 'Travel Decant Patron',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(travelDecantRes.status, 201, travelDecantRes.rawText);
      assert.equal(travelDecantRes.json?.order?.items?.[0]?.price, 900);
      assert.equal(travelDecantRes.json?.order?.items?.[0]?.sizeMl, 5);
    } finally {
      await s552.stop();
    }
  });

  test('[T5-53] (F10, F16) Order, profile, chat, and login endpoints reject non-string fields and null/non-object JSON bodies without TypeError leaks', async () => {
    const s553 = await startServer({ trustProxy: false });
    try {
      const s553Admin = await createSessionClient(s553, 'admin');
      const s553Cust = await createSessionClient(s553, 'customer');

      await s553Admin.request('PUT', '/api/products/A1/stock', { body: { stock: 20 } });
      const seedOrder = await s553Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }],
          customerName: 'Chat Seed Patron',
          phone: '01711112222',
          address: 'Gulshan 2, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(seedOrder.status, 201);
      const seedOrderId = seedOrder.json.order.orderId;

      const assertNoLeak = (res, expectedStatuses, label) => {
        assert.ok(expectedStatuses.includes(res.status), `${label}: expected status in ${expectedStatuses}, got ${res.status}: ${res.rawText}`);
        assert.ok(
          !/TypeError|\.trim|is not a function|Cannot destructure|Cannot read properties/i.test(res.rawText),
          `${label}: raw JS error leaked: ${res.rawText}`
        );
      };

      // 1. Type-confused text fields
      const badOrderNotes = await s553Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }],
          customerName: 'Bad Notes',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          notes: ['a'],
          paymentMethod: 'cod'
        }
      });
      assertNoLeak(badOrderNotes, [400], 'POST /api/orders notes=array');

      const badOrderName = await s553Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }],
          customerName: ['Bad Name'],
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          paymentMethod: 'cod'
        }
      });
      assertNoLeak(badOrderName, [400], 'POST /api/orders customerName=array');

      const badOrderItemSize = await s553Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: ['50ml'], size: ['50ml'], qty: 1 }],
          customerName: 'Bad Item',
          phone: '01711112222',
          address: 'Dhaka',
          city: 'Dhaka',
          paymentMethod: 'cod'
        }
      });
      assertNoLeak(badOrderItemSize, [400], 'POST /api/orders item format/size=array');

      const badProfileName = await s553Cust.request('PUT', '/api/customer/profile', {
        body: { name: ['a'] }
      });
      assertNoLeak(badProfileName, [400], 'PUT /api/customer/profile name=array');

      const badChatMsg = await s553Cust.request('POST', '/api/chat', {
        body: { message: ['a'] }
      });
      assertNoLeak(badChatMsg, [400], 'POST /api/chat message=array');

      const badOrderChatMsg = await s553Cust.request('POST', `/api/chat/${seedOrderId}`, {
        body: { message: ['a'] }
      });
      assertNoLeak(badOrderChatMsg, [400], 'POST /api/chat/:id message=array');

      // 2. Null, array, and primitive JSON bodies
      for (const rawBody of ['null', '[]', '123', '"str"']) {
        const loginNull = await httpRequest(s553.baseUrl, 'POST', '/api/auth/login', {
          ip: s553.nextIp('t553-login'),
          headers: { Origin: s553.baseUrl },
          body: rawBody
        });
        assertNoLeak(loginNull, [400], `POST /api/auth/login body=${rawBody}`);

        const orderNull = await s553Cust.request('POST', '/api/orders', { body: rawBody });
        assertNoLeak(orderNull, [400], `POST /api/orders body=${rawBody}`);

        const profileNull = await s553Cust.request('PUT', '/api/customer/profile', { body: rawBody });
        assertNoLeak(profileNull, [400], `PUT /api/customer/profile body=${rawBody}`);

        const chatNull = await s553Cust.request('POST', '/api/chat', { body: rawBody });
        assertNoLeak(chatNull, [400], `POST /api/chat body=${rawBody}`);

        const orderChatNull = await s553Cust.request('POST', `/api/chat/${seedOrderId}`, { body: rawBody });
        assertNoLeak(orderChatNull, [400], `POST /api/chat/:id body=${rawBody}`);
      }
    } finally {
      await s553.stop();
    }
  });

  test('[T5-54] (F11, F14) GET /api/catalog?availability=tester includes hasTesterAvailable SKUs and updates on tester archival', async () => {
    const s554 = await startServer({ trustProxy: false });
    const s554Admin = await createSessionClient(s554, 'admin');
    try {
      await s554Admin.request('PUT', '/api/products/NCU-0004', { body: { status: 'active', priceOnRequest: false, sellPriceBdt: 3600 } });
      await s554Admin.request('PUT', '/api/products/NCU-0005', { body: { status: 'active', priceOnRequest: false, sellPriceBdt: 3050 } });

      const beforeRes = await httpRequest(s554.baseUrl, 'GET', '/api/catalog?availability=tester&limit=500', {
        ip: s554.nextIp('t554-1')
      });
      assert.equal(beforeRes.status, 200);
      assert.ok(beforeRes.json.total >= 230, `Expected >=230 tester-available items, got ${beforeRes.json.total}`);
      assert.ok(beforeRes.json.items.some(i => i.id === 'NCU-0004'), 'NCU-0004 Tester Bottle must be in availability=tester');
      assert.ok(beforeRes.json.items.some(i => i.id === 'NCU-0005'), 'NCU-0005 (hasTesterAvailable=true) must be in availability=tester');
      assert.ok(
        beforeRes.json.items.every(i => Boolean(i.hasTester || i.hasTesterAvailable || i.isTester || /tester/i.test(i.edition || ''))),
        'All availability=tester results must match tester eligibility'
      );

      // Archive tester sibling NCU-0004 -> both NCU-0004 and NCU-0005 must disappear from availability=tester
      assert.equal((await s554Admin.request('DELETE', '/api/products/NCU-0004')).status, 200);

      const afterRes = await httpRequest(s554.baseUrl, 'GET', '/api/catalog?availability=tester&limit=500', {
        ip: s554.nextIp('t554-2')
      });
      assert.equal(afterRes.status, 200);
      assert.equal(afterRes.json.items.some(i => i.id === 'NCU-0004'), false);
      assert.equal(afterRes.json.items.some(i => i.id === 'NCU-0005'), false, 'NCU-0005 must drop out of availability=tester once NCU-0004 is archived');
    } finally {
      try {
        await s554Admin.request('PUT', '/api/products/NCU-0004', { body: { status: 'active', priceOnRequest: false, sellPriceBdt: 3600 } });
      } catch (_) {}
      await s554.stop();
    }
  });

  test('[T5-55] (F9) createOrder rejects conflicting or invalid sizeMl and aligns billed tier with persisted sizeMl', async () => {
    const s555 = await startServer({ trustProxy: false });
    try {
      const s555Admin = await createSessionClient(s555, 'admin');
      const s555Cust = await createSessionClient(s555, 'customer');

      await s555Admin.request('PUT', '/api/products/NAT-234/stock', { body: { stock: 30 } });
      await s555Admin.request('PUT', '/api/products/NAT-235/stock', { body: { stock: 30 } });

      const baseBody = {
        customerName: 'SizeMl Consistency Patron',
        phone: '01711112222',
        address: 'Gulshan 2, Dhaka',
        city: 'Dhaka',
        deliveryZone: 'inside_dhaka',
        paymentMethod: 'cod'
      };

      // 1. Standard SKU conflicting sizeMl vs size/format -> 400
      const stdConflicts = [
        { id: 'NAT-234', format: 'Flacon', size: '6ml', sizeMl: 100, qty: 1 },
        { id: 'NAT-234', format: 'Flacon (6ml)', sizeMl: 100, qty: 1 },
        { id: 'NAT-234', format: 'Flacon (50ml)', size: '6ml', qty: 1 },
        { id: 'NAT-234', format: 'Flacon (50ml)', sizeMl: true, qty: 1 },
        { id: 'NAT-234', format: 'Flacon (50ml)', sizeMl: '100', qty: 1 },
        { id: 'NAT-234', format: 'Flacon (50ml)', sizeMl: -10, qty: 1 }
      ];
      for (const item of stdConflicts) {
        const res = await s555Cust.request('POST', '/api/orders', { body: { ...baseBody, items: [item] } });
        assert.equal(res.status, 400, `Expected 400 for conflicting/invalid item ${JSON.stringify(item)}, got ${res.status}: ${res.rawText}`);
      }

      // 2. Custom blend conflicting sizeMl vs size/format -> 400
      const blendConflict = await s555Cust.request('POST', '/api/orders', {
        body: {
          ...baseBody,
          items: [{
            id: 'NAT-234-blend',
            blendOilIds: ['NAT-234', 'NAT-235'],
            format: 'Custom Blend',
            size: '6ml',
            sizeMl: 100,
            qty: 1
          }]
        }
      });
      assert.equal(blendConflict.status, 400, `Expected 400 for blend size='6ml' vs sizeMl=100, got ${blendConflict.status}`);

      // 3. Standard SKU with format lacking ml ('Attar Oil') + sizeMl=100 -> persisted sizeMl must match billed 50ml tier (750 -> 50ml)
      const stdNoMl = await s555Cust.request('POST', '/api/orders', {
        body: {
          ...baseBody,
          items: [{ id: 'NAT-234', format: 'Attar Oil', sizeMl: 100, qty: 1 }]
        }
      });
      assert.equal(stdNoMl.status, 201, stdNoMl.rawText);
      assert.equal(stdNoMl.json?.order?.items?.[0]?.price, 750);
      assert.equal(stdNoMl.json?.order?.items?.[0]?.sizeMl, 50, 'Persisted sizeMl must match billed 50ml tier (not unbilled 100)');

      // 4. Custom blend without ml in format/size + sizeMl=100 -> bills 100ml blend (1550) AND persists sizeMl=100
      const blend100 = await s555Cust.request('POST', '/api/orders', {
        body: {
          ...baseBody,
          items: [{
            id: 'NAT-234-blend',
            blendOilIds: ['NAT-234', 'NAT-235'],
            format: 'Custom Blend',
            sizeMl: 100,
            qty: 1
          }]
        }
      });
      assert.equal(blend100.status, 201, blend100.rawText);
      assert.equal(blend100.json?.order?.items?.[0]?.price, 1550);
      assert.equal(blend100.json?.order?.items?.[0]?.sizeMl, 100);

      // 5. Custom blend with non-existent sizeMl=77 falls back to 50ml (1000) AND persists sizeMl=50
      const blend77 = await s555Cust.request('POST', '/api/orders', {
        body: {
          ...baseBody,
          items: [{
            id: 'NAT-234-blend',
            blendOilIds: ['NAT-234', 'NAT-235'],
            format: 'Custom Blend',
            sizeMl: 77,
            qty: 1
          }]
        }
      });
      assert.equal(blend77.status, 201, blend77.rawText);
      assert.equal(blend77.json?.order?.items?.[0]?.price, 1000);
      assert.equal(blend77.json?.order?.items?.[0]?.sizeMl, 50);
    } finally {
      await s555.stop();
    }
  });

  test('[T5-56] (F11, F13) #/explore?brand=... routing, PDP brand breadcrumb filter, and #/explore brand reset', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const page = await browserCtx.newPage();
    try {
      await page.setViewport(1280, 800);

      // 1. Direct deep link #/explore?brand=Armaf filters catalog to Armaf (33) and syncs tag & radio
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/explore?brand=Armaf`);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0 &&
          (document.getElementById('nf-active-tags')?.textContent || '').includes('Brand: Armaf'),
        10000,
        'explore filtered by brand=Armaf'
      );
      const directBrandState = await page.evalJs(() => ({
        countText: document.getElementById('nf-results-count')?.textContent?.trim() || '',
        tagsText: document.getElementById('nf-active-tags')?.textContent?.trim() || '',
        radioChecked: Boolean(document.querySelector('#nf-brand-list-scroll input[data-brand="Armaf"]')?.checked),
        cards: document.querySelectorAll('#nf-grid .nf-card').length
      }));
      assert.equal(directBrandState.countText, '33 flacons available');
      assert.ok(directBrandState.tagsText.includes('Brand: Armaf'));
      assert.equal(directBrandState.radioChecked, true);
      assert.equal(directBrandState.cards, 33);

      // 2. PDP brand breadcrumb click navigates to #/explore?brand=Afnan and filters Explore to 38
      await page.goto(`${serverCtx.baseUrl}/?autostart=1#/product/NCU-0001`);
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          Boolean(document.querySelector('#nf-pdp-breadcrumb a[href^="#/explore?brand="]')),
        8000,
        'PDP brand breadcrumb visible'
      );
      const crumbBrand = await page.evalJs(() => {
        const a = document.querySelector('#nf-pdp-breadcrumb a[href^="#/explore?brand="]');
        return { text: a?.textContent?.trim() || '', href: a?.getAttribute('href') || '' };
      });
      assert.equal(crumbBrand.text, 'Afnan');
      await page.click('#nf-pdp-breadcrumb a[href^="#/explore?brand="]');
      await waitFor(
        page,
        expectedBrand => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') &&
          document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          (document.getElementById('nf-active-tags')?.textContent || '').includes(`Brand: ${expectedBrand}`),
        8000,
        'PDP brand breadcrumb filtered Explore',
        crumbBrand.text
      );
      const afterCrumb = await page.evalJs(() => ({
        hash: window.location.hash,
        countText: document.getElementById('nf-results-count')?.textContent?.trim() || '',
        cards: document.querySelectorAll('#nf-grid .nf-card').length
      }));
      assert.equal(afterCrumb.hash, crumbBrand.href);
      assert.equal(afterCrumb.countText, '38 flacons available');
      assert.equal(afterCrumb.cards, 36);

      // 3. Manual drawer brand selection resets cleanly on navigation to #/explore
      await page.evalJs(() => {
        window.selectNfBrand?.('Armaf');
      });
      await waitFor(
        page,
        () => document.getElementById('nf-results-count')?.textContent?.trim() === '33 flacons available',
        4000,
        'manual brand select filtered to 33'
      );
      await page.evalJs(() => {
        window.location.hash = '#/explore';
      });
      await waitFor(
        page,
        () => {
          const txt = document.getElementById('nf-results-count')?.textContent?.trim() || '';
          const m = txt.replace(/,/g, '').match(/^(\d+)\s+flacons available$/);
          return Boolean(m && Number(m[1]) >= 2000);
        },
        5000,
        'plain #/explore reset brand filter'
      );
      const afterReset = await page.evalJs(() => ({
        tagsText: document.getElementById('nf-active-tags')?.textContent?.trim() || '',
        anyBrandChecked: Array.from(document.querySelectorAll('#nf-brand-list-scroll input[name="brand_filter"]')).some(r => r.checked)
      }));
      assert.equal(afterReset.tagsText.includes('Brand:'), false);
      assert.equal(afterReset.anyBrandChecked, false);
    } finally {
      await page.close();
    }
  });

  test('[T5-57] (F9, F13, F14, F15, F16) Non-order/non-auth mutating endpoints reject boolean/object/array type-confusion with 400', async () => {
    const s557 = await startServer({ trustProxy: false });
    try {
      const s557Admin = await createSessionClient(s557, 'admin');
      const s557Cust = await createSessionClient(s557, 'customer');

      // 1. PUT /api/admin/settings
      const settingsBefore = (await s557Admin.request('GET', '/api/admin/settings')).json?.settings;
      const badSettings = [
        { storeName: ['ArrStore'] },
        { salonAddress: { a: 1 } },
        { deliveryDhaka: true },
        { freeDeliveryThreshold: false },
        { notifyNewOrder: 'yes' }
      ];
      for (const body of badSettings) {
        const res = await s557Admin.request('PUT', '/api/admin/settings', { body });
        assert.equal(res.status, 400, `Expected 400 for settings ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }
      const settingsAfter = (await s557Admin.request('GET', '/api/admin/settings')).json?.settings;
      assert.deepEqual(settingsAfter, settingsBefore, 'Malformed settings payloads must not mutate persisted settings');

      // 2. POST /api/reviews
      const badReviews = [
        { productId: 'A1', rating: true, comment: 'Bool rating' },
        { productId: 'A1', rating: [5], comment: 'Arr rating' },
        { productId: 'A1', rating: 4.5, comment: 'Float rating' },
        { productId: 'A1', rating: 5, authorName: false, comment: 'Bool author' }
      ];
      for (const body of badReviews) {
        const res = await s557Cust.request('POST', '/api/reviews', { body });
        assert.equal(res.status, 400, `Expected 400 for review ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }

      // 3. POST /api/commissions & PUT /api/admin/commissions/:id
      const badComms = [
        { patronName: ['ArrayName'], phone: '01712345678' },
        { patronName: 'Valid Patron', phone: '01712345678', accordFamily: { a: 1 } },
        { patronName: 'Valid Patron', phone: '01712345678', occasion: ['Eid'] }
      ];
      for (const body of badComms) {
        const res = await s557Cust.request('POST', '/api/commissions', { body });
        assert.equal(res.status, 400, `Expected 400 for commission ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }
      const validComm = await s557Cust.request('POST', '/api/commissions', {
        body: { patronName: 'Valid Patron', phone: '01712345678', accordFamily: 'Oud', occasion: 'Evening' }
      });
      assert.equal(validComm.status, 201);
      const badCommStatus = await s557Admin.request('PUT', `/api/admin/commissions/${encodeURIComponent(validComm.json.commission.id)}`, {
        body: { status: ['consulting'] }
      });
      assert.equal(badCommStatus.status, 400);

      // 4. POST /api/customers & PUT /api/customers/:id
      const badCustCreates = [
        { name: { a: 1 }, email: 'cust557a@example.com' },
        { name: 'Valid Patron', email: 'cust557b@example.com', city: ['Dhaka'] },
        { name: 'Valid Patron', email: 'cust557c@example.com', tags: [123] }
      ];
      for (const body of badCustCreates) {
        const res = await s557Admin.request('POST', '/api/customers', { body });
        assert.equal(res.status, 400, `Expected 400 for customer create ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }
      const validCust = await s557Admin.request('POST', '/api/customers', {
        body: { name: 'Clean Patron', email: 'clean557@example.com', phone: '01712345678' }
      });
      assert.equal(validCust.status, 201);
      const badCustNotes = await s557Admin.request('PUT', `/api/customers/${encodeURIComponent(validCust.json.customer.id)}`, {
        body: { notes: { x: 1 } }
      });
      assert.equal(badCustNotes.status, 400);
      const badCustTags = await s557Admin.request('PUT', `/api/customers/${encodeURIComponent(validCust.json.customer.id)}`, {
        body: { tags: 'vip' }
      });
      assert.equal(badCustTags.status, 400);

      // 5. POST /api/products, PUT /api/products/:id, PUT /api/products/:id/stock
      const badProdCreates = [
        { id: 'NAT-T557-1', name: ['Arr Prod'], sellPriceBdt: 1000 },
        { id: 'NAT-T557-2', name: 'Obj Brand', brand: { b: 1 }, sellPriceBdt: 1000 },
        { id: 'NAT-T557-3', name: 'Bool Stock', sellPriceBdt: 1000, stock: true },
        { id: 'NAT-T557-4', name: 'Bool Reorder', sellPriceBdt: 1000, reorderAt: false }
      ];
      for (const body of badProdCreates) {
        const res = await s557Admin.request('POST', '/api/products', { body });
        assert.equal(res.status, 400, `Expected 400 for product create ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }
      for (const body of [{ stock: true }, { stock: false }, { stock: [5] }, { delta: true }]) {
        const res = await s557Admin.request('PUT', '/api/products/A1/stock', { body });
        assert.equal(res.status, 400, `Expected 400 for stock ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }
      for (const body of [{ brand: ['Arr'] }, { reorderAt: true }, { stock: false }]) {
        const res = await s557Admin.request('PUT', '/api/products/A1', { body });
        assert.equal(res.status, 400, `Expected 400 for product update ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }

      // 6. POST /api/admin/coupons
      const badCoupons = [
        { code: 'BOOLCP', type: 'fixed', value: true },
        { code: 'ARRCP', type: 'percent', value: [10] },
        { code: 'STRCP', type: 'fixed', value: 100, minOrder: false },
        { code: 'BOOLACT', type: 'fixed', value: 100, active: 'true' },
        { code: ['ARR'], type: 'fixed', value: 100 }
      ];
      for (const body of badCoupons) {
        const res = await s557Admin.request('POST', '/api/admin/coupons', { body });
        assert.equal(res.status, 400, `Expected 400 for coupon ${JSON.stringify(body)}, got ${res.status}: ${res.rawText}`);
      }
    } finally {
      await s557.stop();
    }
  });

  test('[T5-58] (F11, F15, F17) Admin #/orders row Enter/Space & focus restore; Explore mobile sidebar inert/focus/Escape, filter aria-expanded, and qsize-pop ARIA/focus', async () => {
    assert.ok(browserCtx?.available, `Browser required: ${browserCtx?.reason}`);
    const s558 = await startServer({ trustProxy: false });
    const page = await browserCtx.newPage();
    try {
      const s558Admin = await createSessionClient(s558, 'admin');
      const s558Cust = await createSessionClient(s558, 'customer');
      await s558Admin.request('PUT', '/api/products/A1/stock', { body: { stock: 20 } });
      const ordRes = await s558Cust.request('POST', '/api/orders', {
        body: {
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }],
          customerName: 'Orders Keyboard Patron',
          phone: '01712345678',
          address: 'Banani, Dhaka',
          city: 'Dhaka',
          deliveryZone: 'inside_dhaka',
          paymentMethod: 'cod'
        }
      });
      assert.equal(ordRes.status, 201);
      const seededOrderId = ordRes.json.order.orderId;

      // 1. Admin #/orders table row keyboard Enter/Space + focus restoration
      await page.setViewport(1280, 800);
      await page.goto(`${s558.baseUrl}/admin`);
      await waitFor(page, () => Boolean(document.getElementById('admin-login-email')), 6000, '/admin login');
      await page.evalJs((em, pw) => {
        document.getElementById('admin-login-email').value = em;
        document.getElementById('admin-login-pass').value = pw;
        document.getElementById('admin-login-submit')?.click();
      }, DEMO_ACCOUNTS.admin.email, DEMO_ACCOUNTS.admin.password);
      await waitFor(
        page,
        () => Boolean(document.querySelector('a.tab[data-route="orders"]')) &&
          !document.getElementById('admin-login-email')?.offsetParent,
        8000,
        '/admin shell active'
      );

      await page.goto(`${s558.baseUrl}/admin#/orders`);
      await waitFor(
        page,
        oid => Boolean(document.querySelector(`[data-view="orders"]:not([hidden]) tbody tr[data-order-id="${oid}"]`)),
        8000,
        'admin orders row rendered',
        seededOrderId
      );

      const orderRowMeta = await page.evalJs((oid) => {
        const row = document.querySelector(`[data-view="orders"] tbody tr[data-order-id="${oid}"]`);
        row?.focus();
        return {
          role: row?.getAttribute('role'),
          tabindex: row?.getAttribute('tabindex'),
          ariaLabel: row?.getAttribute('aria-label') || '',
          focused: document.activeElement === row
        };
      }, seededOrderId);
      assert.equal(orderRowMeta.role, 'button');
      assert.equal(orderRowMeta.tabindex, '0');
      assert.ok(orderRowMeta.ariaLabel.includes(seededOrderId));
      assert.equal(orderRowMeta.focused, true);

      await page.pressKey('Enter');
      await waitFor(page, () => Boolean(document.querySelector('dialog.sheet[open]')), 4000, 'order sheet opened via Enter');
      const sheetTitleEnter = await page.evalJs(() => document.querySelector('dialog.sheet[open] #sheet-title')?.textContent?.trim() || '');
      assert.ok(sheetTitleEnter.includes(seededOrderId), `Expected sheet title to include ${seededOrderId}, got "${sheetTitleEnter}"`);

      await page.pressKey('Escape');
      await waitFor(page, () => !document.querySelector('dialog.sheet[open]'), 4000, 'order sheet closed after Enter');
      const focusAfterEnterEsc = await page.evalJs(() => document.activeElement?.getAttribute('data-order-id') || '');
      assert.equal(focusAfterEnterEsc, seededOrderId, 'Focus must restore to tr[data-order-id] when order sheet closes');

      await page.evalJs((oid) => document.querySelector(`[data-view="orders"] tbody tr[data-order-id="${oid}"]`)?.focus(), seededOrderId);
      await page.pressKey(' ');
      await waitFor(page, () => Boolean(document.querySelector('dialog.sheet[open]')), 4000, 'order sheet opened via Space');
      await page.pressKey('Escape');
      await waitFor(page, () => !document.querySelector('dialog.sheet[open]'), 4000, 'order sheet closed after Space');

      // 2. Mobile #nf-sidebar (390x844): focus moves inside, siblings inert, Escape restores #nf-btn-open-sidebar
      await page.setViewport(390, 844);
      await page.goto(`${s558.baseUrl}/?autostart=1#/explore`);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0,
        10000,
        'mobile explore active'
      );

      const preMobile = await page.evalJs(() => ({
        sidebarExpanded: document.getElementById('nf-btn-open-sidebar')?.getAttribute('aria-expanded'),
        filterExpanded: document.getElementById('nf-btn-open-filter')?.getAttribute('aria-expanded')
      }));
      assert.equal(preMobile.sidebarExpanded, 'false');
      assert.equal(preMobile.filterExpanded, 'false');

      await page.click('#nf-btn-open-sidebar');
      await waitFor(
        page,
        () => Boolean(document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open')),
        4000,
        'mobile sidebar opened'
      );
      const mobileOpenState = await page.evalJs(() => {
        const sb = document.getElementById('nf-sidebar');
        const topbar = document.querySelector('#nf-explore-overlay .nf-topbar');
        const nfMain = document.querySelector('#nf-explore-overlay .nf-main');
        return {
          activeInSidebar: Boolean(sb && sb.contains(document.activeElement)),
          activeId: document.activeElement?.id || '',
          role: sb?.getAttribute('role'),
          ariaModal: sb?.getAttribute('aria-modal'),
          btnExpanded: document.getElementById('nf-btn-open-sidebar')?.getAttribute('aria-expanded'),
          topbarInert: Boolean(topbar?.inert),
          mainInert: Boolean(nfMain?.inert)
        };
      });
      assert.equal(mobileOpenState.activeInSidebar, true, `Expected focus inside #nf-sidebar, got "${mobileOpenState.activeId}"`);
      assert.equal(mobileOpenState.role, 'dialog');
      assert.equal(mobileOpenState.ariaModal, 'true');
      assert.equal(mobileOpenState.btnExpanded, 'true');
      assert.equal(mobileOpenState.topbarInert, true);
      assert.equal(mobileOpenState.mainInert, true);

      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open'),
        4000,
        'mobile sidebar closed on Escape'
      );
      const mobileClosedState = await page.evalJs(() => ({
        activeId: document.activeElement?.id || '',
        btnExpanded: document.getElementById('nf-btn-open-sidebar')?.getAttribute('aria-expanded'),
        topbarInert: Boolean(document.querySelector('#nf-explore-overlay .nf-topbar')?.inert),
        mainInert: Boolean(document.querySelector('#nf-explore-overlay .nf-main')?.inert)
      }));
      assert.equal(mobileClosedState.activeId, 'nf-btn-open-sidebar');
      assert.equal(mobileClosedState.btnExpanded, 'false');
      assert.equal(mobileClosedState.topbarInert, false);
      assert.equal(mobileClosedState.mainInert, false);

      // 3. Filter drawer aria-expanded + .nf-qsize-pop ARIA role, initial focus, and Escape focus restore
      await page.setViewport(1280, 800);
      await page.click('#nf-btn-open-filter');
      await waitFor(page, () => Boolean(document.getElementById('nf-filter-drawer')?.classList.contains('is-open')), 4000, 'filter drawer open');
      assert.equal(await page.evalJs(() => document.getElementById('nf-btn-open-filter')?.getAttribute('aria-expanded')), 'true');

      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'), 4000, 'filter drawer closed');
      const afterFilterEsc = await page.evalJs(() => ({
        expanded: document.getElementById('nf-btn-open-filter')?.getAttribute('aria-expanded'),
        activeId: document.activeElement?.id || ''
      }));
      assert.equal(afterFilterEsc.expanded, 'false');
      assert.equal(afterFilterEsc.activeId, 'nf-btn-open-filter');

      // Find a multi-option quick-add button (e.g. an atelier/expressions card with 4 sizes)
      const qTargetId = await page.evalJs(() => {
        const cards = Array.from(document.querySelectorAll('#nf-grid .nf-card[data-product-id]'));
        for (const c of cards) {
          const btn = c.querySelector('.nf-card__quick-add');
          if (btn && (c.getAttribute('data-product-id') || '').startsWith('NAT-')) {
            return c.getAttribute('data-product-id');
          }
        }
        return '';
      });
      await page.goto(`${s558.baseUrl}/?autostart=1#/explore?range=atelier`);
      await waitFor(
        page,
        () => Boolean(document.querySelector('#nf-grid .nf-card .nf-card__quick-add')),
        8000,
        'atelier quick-add visible'
      );
      const quickSel = '#nf-grid .nf-card .nf-card__quick-add';
      const quickId = await page.evalJs(() => document.querySelector('#nf-grid .nf-card .nf-card__quick-add')?.getAttribute('data-quick-add-id') || '');
      assert.ok(quickId || qTargetId !== undefined);
      await page.click(quickSel);
      await waitFor(page, () => Boolean(document.querySelector('.nf-qsize-pop')), 4000, 'qsize popover opened');
      const qOpenState = await page.evalJs(() => {
        const pop = document.querySelector('.nf-qsize-pop');
        const btn = document.querySelector('#nf-grid .nf-card .nf-card__quick-add');
        return {
          role: pop?.getAttribute('role'),
          activeInsidePop: Boolean(pop && pop.contains(document.activeElement)),
          activeClass: document.activeElement?.className || '',
          btnExpanded: btn?.getAttribute('aria-expanded')
        };
      });
      assert.equal(qOpenState.role, 'dialog');
      assert.equal(qOpenState.activeInsidePop, true);
      assert.ok(qOpenState.activeClass.includes('nf-qsize-btn'));
      assert.equal(qOpenState.btnExpanded, 'true');

      await page.pressKey('Escape');
      await waitFor(page, () => !document.querySelector('.nf-qsize-pop'), 4000, 'qsize popover closed');
      const qCloseState = await page.evalJs(() => {
        const btn = document.querySelector('#nf-grid .nf-card .nf-card__quick-add');
        return {
          activeIsTrigger: document.activeElement === btn,
          btnExpanded: btn?.getAttribute('aria-expanded')
        };
      });
      assert.equal(qCloseState.activeIsTrigger, true);
      assert.equal(qCloseState.btnExpanded, 'false');
    } finally {
      await page.close();
      await s558.stop();
    }
  });
});
