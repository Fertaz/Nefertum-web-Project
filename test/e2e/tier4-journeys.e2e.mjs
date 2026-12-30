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
  extractAssetRefs,
  contrastRatio
} from './_harness.mjs';
import {
  DEMO_ACCOUNTS,
  PAYMENT_FIXTURES,
  CSRF_VECTORS,
  PATH_TRAVERSAL_VECTORS,
  EXPECTED_STATIC_BLOCKED,
  SHEETS_MOCK_SCRIPT
} from './_fixtures.mjs';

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

async function ensureCleanOriginStorage(page, targetUrl) {
  const hadStale = await page.evalJs(() => {
    const cart = localStorage.getItem('nefertum:cart');
    const wish = localStorage.getItem('nefertum:wishlist');
    const sess = localStorage.getItem('nefertum:has_session');
    localStorage.removeItem('nefertum:cart');
    localStorage.removeItem('nefertum:wishlist');
    localStorage.removeItem('nefertum:has_session');
    return Boolean((cart && cart !== '[]') || (wish && wish !== '[]') || sess);
  });
  if (hadStale) {
    await page.goto(targetUrl);
  }
}

async function waitForMobileSidebarSettled(page) {
  await waitFor(
    page,
    () => {
      const sb = document.getElementById('nf-sidebar');
      if (!sb || !sb.classList.contains('is-mobile-open')) return false;
      const rect = sb.getBoundingClientRect();
      return rect.left >= -1 && Boolean(document.activeElement && sb.contains(document.activeElement));
    },
    4000,
    'mobile sidebar open + focus settled'
  );
}

async function clickInstant(page, sel, clickOpts = {}) {
  await page.waitForSelector(sel, clickOpts.timeoutMs ?? 5000);
  await page.evalJs(s => {
    document.querySelector(s)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  }, sel);
  await page.click(sel, clickOpts);
}

describe('Tier 4: Real-World End-to-End Application Journeys', () => {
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

  test('[T4-J01] (F1,F2,F3,F6,F8,F9,F13,F17) Mobile Patron Discovery -> Ritual -> Search -> Custom Multi-Oil Blend -> COD Checkout -> Tracker & Invoice (390x844)', async t => {
    if (skipIfNoBrowser(t)) return;
    const workerClient = await server.createSessionClient('worker');
    const stockBefore = (await workerClient.get('/api/products/stock')).json.stock;
    const before234 = stockBefore['NAT-234'];
    const before235 = stockBefore['NAT-235'];

    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(390, 844);
      await page.goto(`${server.baseUrl}/`);
      await ensureCleanOriginStorage(page, `${server.baseUrl}/`);
      await dismissIntro(page);
      await waitFor(page, () => document.querySelectorAll('#products-track .s-card').length > 0, 7000, 'mobile catalog');

      // 1. Mobile Ritual Matcher
      await clickInstant(page, '#hero-open-ritual');
      await waitFor(page, () => document.getElementById('modal-ritual')?.classList.contains('is-open'), 4000, 'ritual open');
      await clickInstant(page, '[data-rvibe="sovereign"]');
      await clickInstant(page, '[data-rocc="evening"]');
      await clickInstant(page, '[data-rfmt="decant"]');
      await clickInstant(page, '#btn-ritual-reveal');
      assert.equal(await page.evalJs(() => document.querySelectorAll('[data-ritual-open]').length), 2);
      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('modal-ritual')?.classList.contains('is-open'), 4000, 'ritual closed');

      // 2. Navigate to Explore search on mobile -> search "Apple Musk" -> open NAT-234 PDP
      await page.evalJs(() => { window.location.hash = '#/explore'; });
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        6000,
        'explore active'
      );
      await page.type('#nf-search-input', 'Apple Musk');
      await waitFor(
        page,
        () => (document.getElementById('nf-grid')?.textContent || '').includes('Apple Musk'),
        5000,
        'Apple Musk search result'
      );

      await page.evalJs(() => { window.location.hash = '#/product/NAT-234'; });
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        5000,
        'NAT-234 PDP'
      );

      // 3. Select 50ml + add 2nd Atelier oil (NAT-235) -> verify round50(avg(750,750)+250) = 1000
      await page.evalJs(() => {
        window.selectNfSize?.('50ml', 750);
        const det = document.querySelector('.nf-blend-box');
        if (det) det.open = true;
        window.toggleBlendOil?.('NAT-235');
      });
      await waitFor(
        page,
        () => (document.getElementById('nf-pdp-price')?.textContent || '').replace(/,/g, '').includes('1000'),
        4000,
        'blend price 1000'
      );

      await clickInstant(page, '#nf-pdp-add-btn');
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-bag-count')?.textContent?.trim() === '1',
        4000,
        'pdp bag count 1'
      );

      // 4. Open Cart Drawer & verify blendOilIds + checkout COD Dhaka Gulshan
      await clickInstant(page, '#nf-btn-bag-pdp');
      await waitFor(
        page,
        () => document.getElementById('cart-drawer')?.classList.contains('is-open'),
        4000,
        'cart drawer open'
      );
      const cartItem = await page.evalJs(() => window.NefertumStore?.STATE?.cart?.[0] || null);
      assert.ok(cartItem);
      assert.equal(cartItem.id, 'NAT-234-blend');
      assert.deepEqual(cartItem.blendOilIds, ['NAT-234', 'NAT-235']);

      await page.type('#chk-name', 'Mobile Patron');
      await page.type('#chk-phone', '01712345678');
      await page.type('#chk-address', 'House 14, Road 45, Gulshan 2');
      await page.type('#chk-city', 'Gulshan, Dhaka');
      await clickInstant(page, '#btn-place-order');

      await waitFor(
        page,
        () => Boolean(window.NefertumStore?.STATE?.lastOrderReceipt?.orderId),
        7000,
        'order placed receipt'
      );
      const receipt = await page.evalJs(() => window.NefertumStore?.STATE?.lastOrderReceipt);
      assert.match(receipt.orderId, /^NF-DHAKA-/);
      assert.equal(receipt.finalTotal, 1080); // 1000 + 80 Inside Dhaka

      // Verify both oils deducted on backend
      const stockAfter = (await workerClient.get('/api/products/stock')).json.stock;
      assert.equal(stockAfter['NAT-234'], before234 - 1);
      assert.equal(stockAfter['NAT-235'], before235 - 1);

      // 5. Close drawer + PDP -> open mobile sidebar in Explore -> click #nf-nav-orders -> #modal-track
      await page.pressKey('Escape');
      await page.evalJs(() => { window.location.hash = '#/explore'; });
      await waitFor(
        page,
        () => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        4000,
        'pdp closed'
      );
      await clickInstant(page, '#nf-btn-open-sidebar');
      await waitForMobileSidebarSettled(page);
      await clickInstant(page, '#nf-nav-orders');
      await waitFor(
        page,
        () =>
          !document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open') &&
          document.getElementById('modal-track')?.classList.contains('is-open'),
        5000,
        'tracker opened from mobile sidebar'
      );

      await page.type('#track-order-id', receipt.orderId);
      await page.type('#track-order-phone', '01712345678');
      await clickInstant(page, '#track-order-form button[type="submit"]');
      await waitFor(
        page,
        oid => (document.getElementById('track-order-result')?.textContent || '').includes(oid),
        5000,
        'tracker order result',
        receipt.orderId
      );

      // Verify API tracker PII strip & invoice Schibsted Grotesk + Cache-Control
      const trackApi = await server.request(
        'GET',
        `/api/orders/track?orderId=${encodeURIComponent(receipt.orderId)}&phone=01712345678`,
        { ip: server.nextIp('t4-j01-trk') }
      );
      assert.equal(trackApi.status, 200);
      assert.equal(trackApi.json.tracking.stageIndex, 0);
      assert.equal(trackApi.json.tracking.stages.length, 5);
      assert.equal('address' in trackApi.json.tracking, false);
      assert.equal('phone' in trackApi.json.tracking, false);

      const invRes = await server.request(
        'GET',
        `/api/orders/${encodeURIComponent(receipt.orderId)}/invoice?phone=01712345678`,
        { ip: server.nextIp('t4-j01-inv') }
      );
      assert.equal(invRes.status, 200);
      assert.match(String(invRes.headers['cache-control'] || ''), /no-store/i);
      assert.match(invRes.rawText, /Schibsted\+Grotesk|Schibsted Grotesk/);
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T4-J02] (F11,F13,F17) Explore Deep-Filter -> Tester Preview Parity -> PDP Review Submission -> Wishlist Dark Mode', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/#/explore`);
      await ensureCleanOriginStorage(page, `${server.baseUrl}/#/explore`);
      await dismissIntro(page);
      await waitFor(
        page,
        () =>
          document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
          document.querySelectorAll('#nf-grid .nf-card').length > 0,
        7000,
        'explore grid hydrated'
      );

      // 1. Tester filter preview count parity
      await clickInstant(page, '#nf-btn-open-filter');
      await waitFor(
        page,
        () => document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        4000,
        'filter drawer open'
      );
      await page.evalJs(() => {
        const sel = document.getElementById('nf-filter-avail');
        sel.value = 'tester';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const previewText = await page.evalJs(() => document.getElementById('nf-filter-apply')?.textContent || '');
      const previewNumMatch = previewText.match(/(\d[\d,]*)/);
      const previewCount = previewNumMatch ? Number(previewNumMatch[1].replace(/,/g, '')) : 0;
      assert.ok(previewCount > 0, `Expected tester preview count > 0, got "${previewText}"`);

      await clickInstant(page, '#nf-filter-apply');
      await waitFor(
        page,
        () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        4000,
        'filter drawer closed'
      );
      const appliedText = await page.evalJs(() => document.getElementById('nf-results-count')?.textContent || '');
      const appliedNumMatch = appliedText.match(/(\d[\d,]*)/);
      const appliedCount = appliedNumMatch ? Number(appliedNumMatch[1].replace(/,/g, '')) : -1;
      assert.equal(appliedCount, previewCount, 'Applied #nf-results-count must match tester preview count');

      // 2. Reset -> Woody accord -> price-asc sort
      await clickInstant(page, '#nf-btn-open-filter');
      await clickInstant(page, '#nf-filter-reset');
      await page.pressKey('Escape');
      await waitFor(
        page,
        () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        4000,
        'filter drawer closed after reset'
      );
      await page.evalJs(() => { window.filterByAccord?.('Woody'); });
      await page.evalJs(() => {
        const sort = document.getElementById('nf-sort-select');
        sort.value = 'price-asc';
        sort.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await waitFor(
        page,
        () => document.getElementById('nf-sort-select')?.value === 'price-asc' && document.querySelectorAll('#nf-grid .nf-card').length > 0,
        4000,
        'sorted woody grid'
      );
      const sortedPrices = await page.evalJs(() =>
        Array.from(document.querySelectorAll('#nf-grid .nf-card .nf-card__price'))
          .slice(0, 12)
          .map(el => Number(String(el.textContent || '').replace(/[^\d]/g, '')))
          .filter(n => n > 0)
      );
      for (let i = 1; i < sortedPrices.length; i++) {
        assert.ok(sortedPrices[i] >= sortedPrices[i - 1], `Prices not sorted asc: ${sortedPrices.join(', ')}`);
      }

      // 3. Toggle dark mode on Explore topbar (before PDP overlay covers it) -> Open first card PDP -> Wishlist toggle -> Contrast check
      await clickInstant(page, '#nf-theme-toggle');
      await waitFor(page, () => document.documentElement.getAttribute('data-theme') === 'dark', 3000, 'dark mode');

      await clickInstant(page, '#nf-grid .nf-card .nf-card__title');
      await waitFor(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        5000,
        'PDP opened'
      );
      const pdpId = await page.evalJs(() => {
        const m = window.location.hash.match(/^#\/product\/(.+)$/);
        return m ? decodeURIComponent(m[1]) : '';
      });
      assert.ok(pdpId);

      await clickInstant(page, '#nf-pdp-wish-btn');

      const wishCheck = await page.evalJs(() => {
        const btn = document.getElementById('nf-pdp-wish-btn');
        const st = getComputedStyle(btn);
        return {
          isWished: btn?.classList.contains('is-wished'),
          fg: st.color,
          bg: st.backgroundColor
        };
      });
      assert.equal(wishCheck.isWished, true);
      assert.ok(contrastRatio(wishCheck.fg, wishCheck.bg) >= 4.5, 'Dark mode wishlist button must meet 4.5:1');

      // 4. Submit guest review -> verify format persisted & no Verified Patron badge
      await page.type('#nf-rev-name', 'Guest Explorer');
      await page.type('#nf-rev-headline', 'Woody Drydown J02');
      await page.type('#nf-rev-body', 'Balanced resinous drydown over six hours.');
      await clickInstant(page, '#nf-rev-submit-btn');

      await waitFor(
        page,
        () => (document.getElementById('nf-reviews-list')?.textContent || '').includes('Woody Drydown J02'),
        5000,
        'review rendered'
      );
      const hasFakeBadge = await page.evalJs(() => {
        const items = Array.from(document.querySelectorAll('#nf-reviews-list .nf-review-item'));
        const ours = items.find(el => el.textContent.includes('Woody Drydown J02'));
        return Boolean(ours?.querySelector('.nf-review-item__badge'));
      });
      assert.equal(hasFakeBadge, false, 'Unpurchased guest review must NOT render Verified Patron badge');

      const revApi = await server.request('GET', `/api/reviews/${encodeURIComponent(pdpId)}`, {
        ip: server.nextIp('t4-j02-rev')
      });
      assert.equal(revApi.status, 200);
      const saved = (revApi.json.reviews || []).find(r => r.title === 'Woody Drydown J02');
      assert.ok(saved);
      assert.equal(saved.verifiedPurchase, false);
      assert.ok(Boolean(saved.formatPurchased || saved.format), 'Selected format must persist on review');
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T4-J03] (F2,F11,F12,F17) Google Sheets Merchandising Sync, Safe Cancel & Full Catalog Restore Across Explore + Storefront', async t => {
    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      await page.setViewport(390, 844);
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await page.goto(`${server.baseUrl}/#/explore`);
      await ensureCleanOriginStorage(page, `${server.baseUrl}/#/explore`);
      await dismissIntro(page);
      await waitFor(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        6000,
        'explore active'
      );

      // Mobile sidebar -> #nf-nav-sheets closes sidebar via closeMobileSidebar & opens #modal-sheets
      await clickInstant(page, '#nf-btn-open-sidebar');
      await waitForMobileSidebarSettled(page);
      await clickInstant(page, '#nf-nav-sheets');
      await waitFor(
        page,
        () =>
          !document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open') &&
          !document.getElementById('nf-sidebar-backdrop')?.classList.contains('is-visible') &&
          document.getElementById('modal-sheets')?.classList.contains('is-open'),
        5000,
        'sidebar closed and sheets modal opened'
      );

      await clickInstant(page, '#btn-sheets-google-signin');
      await waitFor(page, () => Boolean(document.querySelector('.s-sheets-file-btn')), 4000, 'drive list');
      await clickInstant(page, '.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]');
      await waitFor(page, () => Boolean(document.getElementById('btn-sheets-apply-replace')), 4000, 'tab preview');

      // Test safe confirmation gate & Cancel on Add Perfume tab
      await clickInstant(page, '[data-sheets-section="add"]');
      await waitFor(page, () => Boolean(document.getElementById('sheets-add-row-form')), 4000, 'add row form');
      await page.type('#sh-add-name', 'Unwritten Lotus Draft');
      await clickInstant(page, '#sheets-add-row-form button[type="submit"]');
      await waitFor(
        page,
        () => document.getElementById('sheets-confirm-dialog')?.getAttribute('role') === 'alertdialog',
        4000,
        'confirm dialog'
      );
      await clickInstant(page, '#btn-sheets-confirm-cancel');
      const appendCalls = await page.evalJs(() => window.__SHEETS_MOCK_CONTROL__?.calls?.appendRow || 0);
      assert.equal(appendCalls, 0, 'Cancelling confirmation dialog must execute zero Sheets API writes');

      // Switch back to Browse & Apply Replace
      await clickInstant(page, '[data-sheets-section="browse"]');
      await waitFor(page, () => Boolean(document.getElementById('btn-sheets-apply-replace')), 4000, 'apply btn');
      await clickInstant(page, '#btn-sheets-apply-replace');
      await waitFor(
        page,
        () =>
          document.getElementById('nf-sheets-source-banner')?.style.display !== 'none' &&
          document.querySelectorAll('#nf-grid .nf-card').length === 3,
        4000,
        '3 sheet items rendered'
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
        'returned to storefront'
      );
      const storefrontSynced = await page.evalJs(() =>
        (document.getElementById('products-track')?.textContent || '').includes('Nile Blue Lotus Reserve')
      );
      assert.equal(storefrontSynced, true);

      await page.evalJs(() => { window.location.hash = '#/explore'; });
      await waitFor(page, () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'), 4000, 'explore');
      await clickInstant(page, '#nf-banner-restore-default');
      await waitFor(
        page,
        () =>
          document.getElementById('nf-sheets-source-banner')?.style.display === 'none' &&
          document.getElementById('nf-count-all')?.textContent?.includes('2,078'),
        5000,
        'default catalog restored'
      );
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  test('[T4-J04] (F8,F9,F15) Guest Collector\'s Duet + COD + Outside-Dhaka Zone Override + Worker Cancel Stock Restore', async () => {
    const workerClient = await server.createSessionClient('worker');
    const stockBefore = (await workerClient.get('/api/products/stock')).json.stock;
    const beforeA1 = stockBefore.A1;
    const beforeA2 = stockBefore.A2;

    const orderRes = await server.request('POST', '/api/orders', {
      ip: server.nextIp('t4-j04'),
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Chittagong Duet Patron',
        phone: '+880 1812-345678',
        address: 'Nasirabad Housing Society',
        city: 'Chittagong',
        zone: 'inside_dhaka', // spoofed inside_dhaka; server must override to outside_dhaka
        paymentMethod: 'cod',
        items: [
          {
            id: 'COMBO-DUO',
            name: "The Collector's Duet",
            range: 'atelier',
            format: 'Signature Duet (2 × 50ml)',
            comboType: 'duo',
            comboIds: ['A1', 'A2'],
            price: 100, // tampered
            qty: 1
          }
        ]
      }
    });
    assert.equal(orderRes.status, 201);
    const ord = orderRes.json.order;
    assert.equal(ord.zone, 'outside_dhaka');
    assert.equal(ord.rawSubtotal, 5300); // 2450 + 2850
    assert.equal(ord.comboDiscount, 400);
    assert.equal(ord.subtotalAfterCombo ?? ord.subtotal, 4900);
    assert.equal(ord.deliveryCost, 150);
    assert.equal(ord.finalTotal, 5050);

    const stockMid = (await workerClient.get('/api/products/stock')).json.stock;
    assert.equal(stockMid.A1, beforeA1 - 1);
    assert.equal(stockMid.A2, beforeA2 - 1);

    const trk1 = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(ord.orderId)}&phone=01812345678`,
      { ip: server.nextIp('t4-j04-trk1') }
    );
    assert.equal(trk1.status, 200);
    assert.equal(trk1.json.tracking.stageIndex, 0);

    const invRes = await server.request(
      'GET',
      `/api/orders/${encodeURIComponent(ord.orderId)}/invoice?phone=01812345678`,
      { ip: server.nextIp('t4-j04-inv') }
    );
    assert.equal(invRes.status, 200);

    const cancelRes = await workerClient.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, {
      status: 'cancelled'
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.order.status, 'cancelled');

    const stockAfter = (await workerClient.get('/api/products/stock')).json.stock;
    assert.equal(stockAfter.A1, beforeA1);
    assert.equal(stockAfter.A2, beforeA2);

    const trk2 = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(ord.orderId)}&phone=01812345678`,
      { ip: server.nextIp('t4-j04-trk2') }
    );
    assert.equal(trk2.status, 200);
    assert.equal(trk2.json.tracking.status, 'cancelled');
  });

  test('[T4-J05] (F8,F9,F10,F13,F15) Patron Registration -> Saved Addresses -> bKash Blend + Coupon -> Delivered -> Verified Review (PII-Stripped)', async () => {
    const workerClient = await server.createSessionClient('worker');
    const stockBefore = (await workerClient.get('/api/products/stock')).json.stock;
    const before234 = stockBefore['NAT-234'];
    const before236 = stockBefore['NAT-236'];

    const ip = server.nextIp('t4-j05');
    const reg = await server.request('POST', '/api/auth/register', {
      ip,
      headers: { Origin: server.baseUrl },
      body: {
        name: 'Zara Karim',
        email: 'zara.j05@example.com',
        phone: '01722334455',
        password: 'PatronSecure#2026'
      }
    });
    assert.equal(reg.status, 201);
    const cookie = reg.cookies.nefertum_session;

    const profRes = await server.request('PUT', '/api/customer/profile', {
      ip,
      cookie,
      headers: { Origin: server.baseUrl },
      body: {
        addresses: {
          insideDhaka: { detail: 'House 22, Baridhara', city: 'Dhaka' },
          outsideDhaka: { detail: '14 Agrabad C/A', city: 'Chittagong' }
        },
        wardrobe: ['NAT-234', 'NCU-0001', 'UNKNOWN-FAKE-SKU']
      }
    });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.json.user.wardrobe.includes('UNKNOWN-FAKE-SKU'), false);

    // 2-oil blend NAT-234 (750) + NAT-236 (2400) -> avgSell=1575 -> round50(1575+250)=1850; qty 3 = 5550
    // DECANT8 = 8% off = Math.round(5550 * 0.08) = 444 -> subtotal = 5106 (>= 5000 free shipping) -> finalTotal = 5106
    const ordRes = await server.request('POST', '/api/orders', {
      ip,
      cookie,
      headers: { Origin: server.baseUrl },
      body: {
        customerName: 'Zara Karim',
        phone: '01722334455',
        address: 'House 22, Baridhara',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'bkash',
        paymentDetails: PAYMENT_FIXTURES.valid.bkash.paymentDetails,
        couponCode: 'DECANT8',
        items: [
          {
            id: 'NAT-234-blend',
            blendOilIds: ['NAT-234', 'NAT-236'],
            format: 'Flacon (50ml)',
            sizeMl: 50,
            qty: 3
          }
        ]
      }
    });
    assert.equal(ordRes.status, 201);
    const ord = ordRes.json.order;
    assert.equal(ord.rawSubtotal, 5550);
    assert.equal(ord.couponDiscount, 444);
    assert.equal(ord.deliveryCost, 0);
    assert.equal(ord.finalTotal, 5106);

    const stockMid = (await workerClient.get('/api/products/stock')).json.stock;
    assert.equal(stockMid['NAT-234'], before234 - 3);
    assert.equal(stockMid['NAT-236'], before236 - 3);

    for (const st of ['paid', 'packed', 'shipped', 'delivered']) {
      const upd = await workerClient.put(`/api/orders/${encodeURIComponent(ord.orderId)}/status`, { status: st });
      assert.equal(upd.status, 200);
      assert.equal(upd.json.order.status, st);
    }

    const trk = await server.request(
      'GET',
      `/api/orders/track?orderId=${encodeURIComponent(ord.orderId)}&phone=01722334455`,
      { ip: server.nextIp('t4-j05-trk') }
    );
    assert.equal(trk.status, 200);
    assert.equal(trk.json.tracking.stageIndex, 4);
    assert.equal(trk.json.tracking.stages.length, 5);

    const inv = await server.request('GET', `/api/orders/${encodeURIComponent(ord.orderId)}/invoice`, {
      ip,
      cookie
    });
    assert.equal(inv.status, 200);

    const revRes = await server.request('POST', '/api/reviews', {
      ip,
      cookie,
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NAT-234-blend',
        authorName: 'Zara Karim',
        rating: 5,
        title: 'Bespoke Oud-Apple Blend',
        comment: 'Deep projection and refined amber-musk drydown.',
        format: 'Flacon (50ml)'
      }
    });
    assert.equal(revRes.status, 201);
    assert.equal(revRes.json.review.verifiedPurchase, true);

    const pubRev = await server.request('GET', '/api/reviews/NAT-234-blend', {
      ip: server.nextIp('t4-j05-pub')
    });
    assert.equal(pubRev.status, 200);
    const matched = (pubRev.json.reviews || []).find(r => r.title === 'Bespoke Oud-Apple Blend');
    assert.ok(matched);
    assert.equal(matched.verifiedPurchase, true);
    assert.equal('userId' in matched, false);
  });

  test('[T4-J06] (F14,F15,F16) Admin Governance: Settings Persistence, Custom SKU Lifecycle, Staff Role Promotion/Demotion & RBAC Guard', async () => {
    const adminClient = await server.createSessionClient('admin');

    const staffRes = await adminClient.get('/api/admin/staff');
    assert.equal(staffRes.status, 200);
    assert.ok(Array.isArray(staffRes.json.staff) && staffRes.json.staff.length >= 2);

    const putSettings = await adminClient.put('/api/admin/settings', {
      storeName: 'Nefertum Atelier Flagship',
      currency: 'BDT',
      timezone: 'Asia/Dhaka',
      salonAddress: 'Road 45, Gulshan 2, Dhaka 1212'
    });
    assert.equal(putSettings.status, 200);

    // Cold server restart to prove persistence in data/db.json
    await server.stop();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
    const adminAfter = await server.createSessionClient('admin');

    const getSettings = await adminAfter.get('/api/admin/settings');
    assert.equal(getSettings.status, 200);
    assert.equal(getSettings.json.settings.storeName, 'Nefertum Atelier Flagship');
    assert.equal(getSettings.json.settings.currency, 'BDT');
    assert.equal(getSettings.json.settings.timezone, 'Asia/Dhaka');

    // Custom SKU lifecycle
    const customSku = 'NCU-GOV-J06';
    const prodCreate = await adminAfter.post('/api/products', {
      id: customSku,
      name: 'Gulshan Amber Reserve',
      range: 'curated',
      sellPriceBdt: 4800,
      stock: 8
    });
    assert.ok(prodCreate.status === 200 || prodCreate.status === 201);

    const stockUpd = await adminAfter.put(`/api/products/${encodeURIComponent(customSku)}/stock`, { stock: 12 });
    assert.equal(stockUpd.status, 200);
    assert.equal(stockUpd.json.stock, 12);

    // Register customer -> promote to worker -> test RBAC -> demote back to customer
    const candidateIp = server.nextIp('t4-j06-cand');
    const reg = await server.request('POST', '/api/auth/register', {
      ip: candidateIp,
      headers: { Origin: server.baseUrl },
      body: {
        name: 'Farhan Staff Candidate',
        email: 'farhan.j06@nefertum.com.bd',
        phone: '01766778899',
        password: 'StaffPass#2026'
      }
    });
    assert.equal(reg.status, 201);
    const candidateId = reg.json.user.id;

    const promote = await adminAfter.put(`/api/admin/users/${encodeURIComponent(candidateId)}/role`, {
      role: 'worker'
    });
    assert.equal(promote.status, 200);
    assert.equal(promote.json.user.role, 'worker');

    const promotedWorker = await server.createSessionClient({
      email: 'farhan.j06@nefertum.com.bd',
      password: 'StaffPass#2026',
      role: 'worker'
    });
    assert.equal((await promotedWorker.get('/api/orders')).status, 200);
    assert.equal((await promotedWorker.get('/api/products')).status, 200);
    assert.equal((await promotedWorker.get('/api/commissions')).status, 200);
    assert.equal((await promotedWorker.get('/api/chat/threads')).status, 200);
    assert.equal((await promotedWorker.get('/api/admin/settings')).status, 403);
    assert.equal((await promotedWorker.get('/api/admin/users')).status, 403);
    assert.equal((await promotedWorker.get('/api/analytics')).status, 403);
    assert.equal(
      (await promotedWorker.post('/api/products', { id: 'BAD-W', name: 'X', range: 'curated', sellPriceBdt: 1000 })).status,
      403
    );

    const demote = await adminAfter.put(`/api/admin/users/${encodeURIComponent(candidateId)}/role`, {
      role: 'customer'
    });
    assert.equal(demote.status, 200);
    assert.equal(demote.json.user.role, 'customer');

    if (browser && browser.available) {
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
          () => window.__adminAuthenticated === true && Boolean(document.getElementById('admin-coupon-feedback')) && (document.querySelector('.team')?.textContent || '').trim().length > 0,
          6000,
          'admin authenticated + coupon feedback + staff team header'
        );

        const adminCheck = await page.evalJs(() => {
          const teamText = document.querySelector('.team')?.textContent || '';
          const bodyText = document.body.textContent || '';
          return {
            hasTeam: teamText.trim().length > 0 && !teamText.includes('ZT'),
            hasHomewareLeak: /oak serving board|skillet|Beacon, NY/i.test(bodyText),
            hasCouponFeedback: Boolean(document.getElementById('admin-coupon-feedback'))
          };
        });
        assert.equal(adminCheck.hasTeam, true, 'Admin .team must render real staff');
        assert.equal(adminCheck.hasHomewareLeak, false, 'Admin UI must have zero homeware demo text');
        assert.equal(adminCheck.hasCouponFeedback, true);
      } finally {
        await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
        await page.close().catch(() => {});
      }
    }
  });

  test('[T4-J07] (F5,F7,F10,F14) Atelier Commission End-to-End Lifecycle + Patron Concierge Chat + Newsletter -> Admin Aggregation', async () => {
    const adminClient = await server.createSessionClient('admin');
    const workerClient = await server.createSessionClient('worker');

    const patronIp = server.nextIp('t4-j07-pat');
    const reg = await server.request('POST', '/api/auth/register', {
      ip: patronIp,
      headers: { Origin: server.baseUrl },
      body: {
        name: 'Samira Haque',
        email: 'samira.j07@example.com',
        phone: '01911223344',
        password: 'PatronPass#2026'
      }
    });
    assert.equal(reg.status, 201);
    const cookie = reg.cookies.nefertum_session;
    const patronId = reg.json.user.id;

    // 1. Newsletter subscription
    const newsRes = await server.request('POST', '/api/newsletter', {
      ip: patronIp,
      headers: { Origin: server.baseUrl },
      body: { email: 'samira.j07@example.com', source: 'footer', consent: true }
    });
    assert.equal(newsRes.status, 201);

    // 2. Commission submission -> staff lifecycle
    const commRes = await server.request('POST', '/api/commissions', {
      ip: patronIp,
      cookie,
      headers: { Origin: server.baseUrl },
      body: {
        patronName: 'Samira Haque',
        phone: '01911223344',
        email: 'samira.j07@example.com',
        accordFamily: 'Oriental · Taif Rose & Frankincense',
        occasion: 'Collector Gift',
        inscription: 'SAMIRA-2026',
        notes: 'Balanced frankincense resin with dew rose'
      }
    });
    assert.equal(commRes.status, 201);
    const commId = commRes.json.commission.id;

    for (const status of ['consulting', 'compounding', 'completed']) {
      const upd = await workerClient.put(`/api/admin/commissions/${encodeURIComponent(commId)}`, { status });
      assert.equal(upd.status, 200);
      assert.equal(upd.json.commission.status, status);
    }

    const patronComms = await server.request('GET', '/api/commissions', { ip: patronIp, cookie });
    assert.equal(patronComms.status, 200);
    assert.equal(patronComms.json.commissions.find(c => c.id === commId)?.status, 'completed');

    // 3. Bidirectional Concierge Chat
    const chatPost = await server.request('POST', '/api/chat', {
      ip: patronIp,
      cookie,
      headers: { Origin: server.baseUrl },
      body: { message: 'Could you confirm maceration week 6 readiness?' }
    });
    assert.equal(chatPost.status, 201);

    const threadsRes = await workerClient.get('/api/chat/threads');
    assert.equal(threadsRes.status, 200);
    const thread = (threadsRes.json.threads || []).find(th => th.customerId === patronId);
    assert.ok(thread && thread.unreadCount >= 1);

    const replyRes = await workerClient.post('/api/chat', {
      customerId: patronId,
      message: 'Your SAMIRA-2026 batch is ready at our Gulshan 2 salon.'
    });
    assert.equal(replyRes.status, 201);

    const threadsAfter = await workerClient.get('/api/chat/threads');
    const threadAfter = (threadsAfter.json.threads || []).find(th => th.customerId === patronId);
    assert.equal(threadAfter.unreadCount, 0);

    const patronChat = await server.request('GET', '/api/chat', { ip: patronIp, cookie });
    assert.equal(patronChat.status, 200);
    assert.ok(
      (patronChat.json.messages || []).some(m => m.message.includes('SAMIRA-2026 batch is ready'))
    );

    // 4. Admin Aggregation checks
    const adminNews = await adminClient.get('/api/admin/newsletter');
    assert.equal(adminNews.status, 200);
    assert.ok((adminNews.json.subscribers || []).some(s => s.email === 'samira.j07@example.com'));

    const adminCusts = await adminClient.get('/api/customers');
    assert.equal(adminCusts.status, 200);
    assert.ok((adminCusts.json.customers || []).some(c => c.email === 'samira.j07@example.com'));
  });

  test('[T4-J08] (F10,F14,F16,F17) Production Security Hardening (NODE_ENV=production, NEFERTUM_DEMO_SEED=0, Allowlist, CSRF, Zero Demo UI)', async () => {
    await server.stop();
    server = null;
    dbGuard.resetCleanSeed();

    const prodAdminEmail = 'prod.admin@nefertum.com.bd';
    const prodAdminPass = 'ProdSecure#2026!Vault';
    let prodServer = null;

    try {
      prodServer = await startServer({
        nodeEnv: 'production',
        demoSeed: '0',
        env: {
          NEFERTUM_ADMIN_EMAIL: prodAdminEmail,
          NEFERTUM_ADMIN_PASSWORD: prodAdminPass
        }
      });

      // 1. Demo credentials must be completely rejected in production
      for (const acct of [DEMO_ACCOUNTS.admin, DEMO_ACCOUNTS.worker, DEMO_ACCOUNTS.customer]) {
        const failRes = await prodServer.request('POST', '/api/auth/login', {
          ip: prodServer.nextIp('t4-j08-demo'),
          headers: { Origin: prodServer.baseUrl },
          body: { email: acct.email, password: acct.password }
        });
        assert.equal(failRes.status, 401, `Demo account ${acct.email} must NOT exist in production mode`);
      }

      // 2. Env-bootstrapped admin succeeds + HTTPS proxy emits HSTS and Secure cookie
      const prodLogin = await prodServer.request('POST', '/api/auth/login', {
        ip: prodServer.nextIp('t4-j08-prod'),
        headers: {
          Origin: prodServer.baseUrl,
          'X-Forwarded-Proto': 'https'
        },
        body: { email: prodAdminEmail, password: prodAdminPass }
      });
      assert.equal(prodLogin.status, 200);
      assert.equal(prodLogin.cookieDetails.nefertum_session.httpOnly, true);
      assert.equal(prodLogin.cookieDetails.nefertum_session.secure, true);
      assert.match(String(prodLogin.headers['strict-transport-security'] || ''), /max-age=/i);

      // 3. Static allowlist & path traversal probes
      for (const blockedPath of EXPECTED_STATIC_BLOCKED) {
        const r = await prodServer.request('GET', blockedPath, { ip: prodServer.nextIp('t4-j08-blk') });
        assert.equal(r.status, 404, `Blocked path ${blockedPath} returned ${r.status} instead of 404`);
      }
      for (const trav of PATH_TRAVERSAL_VECTORS) {
        const r = await prodServer.request('GET', trav, { ip: prodServer.nextIp('t4-j08-trv') });
        assert.ok([400, 403, 404].includes(r.status), `Traversal ${trav} returned ${r.status}`);
      }

      // 4. CSRF defense on mutating endpoints
      for (const vec of CSRF_VECTORS) {
        const r = await prodServer.request('POST', '/api/newsletter', {
          ip: prodServer.nextIp('t4-j08-csrf'),
          headers: vec.headers,
          body: { email: 'csrf@example.com' }
        });
        assert.equal(r.status, 403, `Expected 403 for ${vec.name}`);
      }

      // 5. Security headers & zero demo credentials in rendered pages
      const [homeHtml, adminHtml, edJs] = await Promise.all([
        prodServer.request('GET', '/', { ip: prodServer.nextIp('t4-j08-h') }),
        prodServer.request('GET', '/admin', { ip: prodServer.nextIp('t4-j08-a') }),
        prodServer.request('GET', '/assets/editorial.js', { ip: prodServer.nextIp('t4-j08-e') })
      ]);
      assert.ok(homeHtml.headers['content-security-policy']);
      assert.ok(homeHtml.headers['permissions-policy']);
      assert.equal(homeHtml.headers['x-content-type-options'], 'nosniff');
      assert.match(String(adminHtml.headers['x-robots-tag'] || ''), /noindex/i);
      assert.equal(/Admin@2026|Worker@2026|quick-login-admin|quick-login-worker/.test(adminHtml.rawText), false);
      assert.equal(/Customer@2026|btn-demo-patron/.test(edJs.rawText), false);

      if (browser && browser.available) {
        const page = await openCleanPage(browser, prodServer.baseUrl);
        try {
          await page.goto(`${prodServer.baseUrl}/admin`);
          await waitFor(page, () => Boolean(document.getElementById('admin-login-form')), 5000, 'prod admin');
          assert.equal(page.getPageErrors().length, 0, 'Zero uncaught page errors on /admin');
          assert.equal(
            await page.evalJs(() => Boolean(document.getElementById('quick-login-admin') || document.getElementById('quick-login-worker'))),
            false
          );
        } finally {
          await clearBrowserSessionCookie(page, prodServer.baseUrl).catch(() => {});
          await page.close().catch(() => {});
        }
      }
    } finally {
      await prodServer?.stop().catch(() => {});
      dbGuard.resetCleanSeed();
      server = await startServer({ nodeEnv: 'test', demoSeed: '1' });
    }
  });

  test('[T4-J09] (F1,F4,F11,F13,F17) Multi-Surface Responsive, Typography, Contrast & Accessibility Audit (1440x900 & 390x844, Light & Dark)', async t => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const editorialCss = fs.readFileSync(path.join(ROOT, 'assets', 'editorial.css'), 'utf8');
    const exploreCss = fs.readFileSync(path.join(ROOT, 'assets', 'explore.css'), 'utf8');
    const exploreJs = fs.readFileSync(path.join(ROOT, 'assets', 'explore.js'), 'utf8');
    const catalogJson = fs.readFileSync(path.join(ROOT, 'assets', 'publicCatalog.json'), 'utf8');

    // Layer A: Static HTML, Token & Brand Hygiene
    assert.deepEqual(findDuplicateIds(indexHtml), [], 'index.html must contain zero duplicate IDs');
    assert.equal(indexHtml.includes('id="nf-structural-scaffolding"'), false);
    assert.match(indexHtml, /Schibsted\+Grotesk/);
    assert.match(editorialCss, /--sans:\s*['"]Schibsted Grotesk['"]/);
    assert.equal(/var\(--mono,\s*monospace\)/.test(exploreCss), false, 'explore.css must not use bare var(--mono, monospace)');
    assert.equal(/var\(--gold-text,\s*#b08d57\)/i.test(exploreCss), false, 'explore.css must not use #b08d57 fallback');
    assert.equal(/Nerfertum/i.test(indexHtml), false, 'index.html must contain zero Nerfertum typos');
    assert.equal(/Nerfertum/i.test(catalogJson), false, 'publicCatalog.json must contain zero Nerfertum typos');
    assert.equal(/\bbespoke\b/i.test(indexHtml), false, 'index.html must not contain Bespoke');
    assert.equal(/\bbespoke\b/i.test(exploreJs), false, 'explore.js must not contain Bespoke');

    // Asset crawl: every local <img src>, <script src>, <link href> returns 200 OK
    const refs = extractAssetRefs(indexHtml).filter(r => !r.isExternal);
    for (const ref of refs) {
      const cleanRef = ref.url.replace(/^\.\//, '/');
      const assetRes = await server.request('GET', cleanRef, { ip: server.nextIp('t4-j09-ast') });
      assert.equal(assetRes.status, 200, `Asset ${cleanRef} returned ${assetRes.status}`);
    }

    if (skipIfNoBrowser(t)) return;
    const page = await openCleanPage(browser, server.baseUrl);
    try {
      for (const [w, h] of [[1440, 900], [390, 844]]) {
        await page.setViewport(w, h);
        page.clearDiagnostics();
        await page.goto('about:blank');
        await page.goto(`${server.baseUrl}/`);
        await ensureCleanOriginStorage(page, `${server.baseUrl}/`);
        await dismissIntro(page);
        await waitFor(page, () => document.querySelectorAll('#products-track .s-card').length > 0, 7000, `cards ${w}x${h}`);

        const overflowCheck = await page.evalJs(() => ({
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          h1Count: document.querySelectorAll('h1').length
        }));
        assert.ok(
          overflowCheck.scrollW <= overflowCheck.innerW + 2,
          `Horizontal overflow at ${w}x${h}: scrollWidth=${overflowCheck.scrollW} > innerWidth=${overflowCheck.innerW}`
        );
        assert.ok(overflowCheck.h1Count >= 1);
        assert.equal(page.getPageErrors().length, 0, `Uncaught page errors at ${w}x${h}`);
        assert.equal(page.getConsoleErrors().length, 0, `Console errors at ${w}x${h}`);
      }

      // Explore + PDP + Scroll-lock & Dark/Light contrast audit
      await page.setViewport(1440, 900);
      await page.evalJs(() => { window.location.hash = '#/explore'; });
      await waitFor(page, () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'), 6000, 'explore');

      // Open cart drawer while Explore is open -> Escape closes drawer -> overflow MUST remain 'hidden'!
      await clickInstant(page, '#nf-btn-bag');
      await waitFor(page, () => document.getElementById('cart-drawer')?.classList.contains('is-open'), 4000, 'drawer open');
      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('cart-drawer')?.classList.contains('is-open'), 4000, 'drawer closed');
      assert.equal(
        await page.evalJs(() => document.body.style.overflow),
        'hidden',
        'syncBodyScrollLock() must keep overflow=hidden while Explore remains open'
      );

      // Contrast check in light & dark mode for .nf-price-input
      await clickInstant(page, '#nf-btn-open-filter');
      await waitFor(page, () => document.getElementById('nf-filter-drawer')?.classList.contains('is-open'), 4000, 'filter');
      const lightInput = await page.evalJs(() => {
        const st = getComputedStyle(document.getElementById('nf-sell-min-input'));
        return { fg: st.color, bg: st.backgroundColor };
      });
      assert.ok(contrastRatio(lightInput.fg, lightInput.bg) >= 4.5, 'Light .nf-price-input contrast must be >= 4.5:1');

      await page.pressKey('Escape');
      await waitFor(page, () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'), 4000, 'filter closed');
      await clickInstant(page, '#nf-theme-toggle');
      await waitFor(page, () => document.documentElement.getAttribute('data-theme') === 'dark', 3000, 'dark');
      await clickInstant(page, '#nf-btn-open-filter');
      await waitFor(page, () => document.getElementById('nf-filter-drawer')?.classList.contains('is-open'), 4000, 'filter dark');
      const darkInput = await page.evalJs(() => {
        const st = getComputedStyle(document.getElementById('nf-sell-min-input'));
        return { fg: st.color, bg: st.backgroundColor };
      });
      assert.ok(contrastRatio(darkInput.fg, darkInput.bg) >= 4.5, 'Dark .nf-price-input contrast must be >= 4.5:1');
    } finally {
      await clearBrowserSessionCookie(page, server.baseUrl).catch(() => {});
      await page.close().catch(() => {});
    }
  });
});
