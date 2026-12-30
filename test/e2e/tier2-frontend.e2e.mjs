import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  ROOT,
  dbGuard,
  startServer,
  httpRequest,
  launchBrowser,
  parseCssRules,
  hexToRgb,
  contrastRatio
} from './_harness.mjs';
import {
  DEMO_ACCOUNTS,
  SKU_FIXTURES,
  XSS_VECTORS,
  SHEETS_MOCK_SCRIPT
} from './_fixtures.mjs';

async function waitForCondition(page, fn, opts = {}, ...args) {
  const timeoutMs = opts.timeoutMs ?? 8000;
  const intervalMs = opts.intervalMs ?? 30;
  const message = opts.message || 'Condition timed out';
  const deadline = Date.now() + timeoutMs;
  let lastVal = null;
  while (Date.now() < deadline) {
    lastVal = await page.evalJs(fn, ...args);
    if (lastVal) return lastVal;
    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`${message} (last=${JSON.stringify(lastVal)})`);
}

async function dismissIntro(page) {
  await page.waitForSelector('body', 6000);
  await page.evalJs(() => {
    const skipBtn = document.getElementById('btn-skip-intro');
    if (skipBtn) skipBtn.click();
    const loader = document.getElementById('nefertum-loader');
    if (loader) {
      loader.classList.add('is-done');
      loader.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('is-intro-locked');
  });
  await waitForCondition(
    page,
    () => !document.body.classList.contains('is-intro-locked'),
    { message: 'Intro lock did not clear' }
  );
}

async function openStorefrontReady(page, baseUrl, { viewport = [1440, 900], urlSuffix = '/' } = {}) {
  await page.setViewport(viewport[0], viewport[1]);
  await page.goto(`${baseUrl}${urlSuffix}`);
  await dismissIntro(page);
  await waitForCondition(
    page,
    () => Boolean(
      window.NefertumStore &&
      document.querySelectorAll('#products-track .s-card').length > 0
    ),
    { timeoutMs: 10000, message: 'Storefront catalog cards did not hydrate' }
  );
  await waitForCondition(
    page,
    () => {
      const nav = document.getElementById('site-nav');
      if (!nav) return true;
      const rect = nav.getBoundingClientRect();
      const matrix = new DOMMatrix(getComputedStyle(nav).transform);
      return rect.top >= 0 && rect.bottom <= window.innerHeight && Math.abs(matrix.m42) < 1;
    },
    { timeoutMs: 4000, message: '#site-nav entrance animation did not settle in viewport' }
  );
}

async function openExploreReady(page, baseUrl, hash = '#/explore', viewport = [1440, 900]) {
  await page.setViewport(viewport[0], viewport[1]);
  const targetUrl = `${baseUrl}/${hash}`;
  const navMode = await page.evalJs((t, h) => {
    try {
      const cur = new URL(window.location.href);
      const dst = new URL(t);
      if (cur.origin === dst.origin && cur.pathname === dst.pathname && cur.search === dst.search) {
        return window.location.hash === h ? 'same-hash' : 'same-doc';
      }
    } catch (_) {}
    return 'full';
  }, targetUrl, hash).catch(() => 'full');
  if (navMode === 'same-doc') {
    await page.evalJs(h => new Promise(resolve => {
      window.addEventListener('hashchange', () => setTimeout(resolve, 20), { once: true });
      window.location.hash = h;
      setTimeout(resolve, 250);
    }), hash);
  } else {
    if (navMode === 'same-hash') await page.goto('about:blank');
    await page.goto(targetUrl);
    await dismissIntro(page);
  }
  await waitForCondition(
    page,
    () => Boolean(
      document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
      document.querySelectorAll('#nf-grid .nf-card').length > 0
    ),
    { timeoutMs: 10000, message: `Explore grid did not hydrate for ${hash}` }
  );
}

async function openPdpReady(page, baseUrl, sku = 'NCU-0001', viewport = [1440, 900]) {
  await page.setViewport(viewport[0], viewport[1]);
  const hash = `#/product/${encodeURIComponent(sku)}`;
  const targetUrl = `${baseUrl}/${hash}`;
  const navMode = await page.evalJs((t, h) => {
    try {
      const cur = new URL(window.location.href);
      const dst = new URL(t);
      if (cur.origin === dst.origin && cur.pathname === dst.pathname && cur.search === dst.search) {
        return window.location.hash === h ? 'same-hash' : 'same-doc';
      }
    } catch (_) {}
    return 'full';
  }, targetUrl, hash).catch(() => 'full');
  if (navMode === 'same-doc') {
    await page.evalJs(h => new Promise(resolve => {
      window.addEventListener('hashchange', () => setTimeout(resolve, 20), { once: true });
      window.location.hash = h;
      setTimeout(resolve, 250);
    }), hash);
  } else {
    if (navMode === 'same-hash') await page.goto('about:blank');
    await page.goto(targetUrl);
    await dismissIntro(page);
  }
  await waitForCondition(
    page,
    () => {
      const ov = document.getElementById('nf-pdp-overlay');
      const title = document.getElementById('nf-pdp-title')?.textContent?.trim();
      return Boolean(ov?.classList.contains('is-active') && title && title !== 'Fragrance Name');
    },
    { timeoutMs: 10000, message: `PDP did not hydrate for ${sku}` }
  );
}

async function setBrowserSessionCookie(page, serverCtx, role) {
  const client = await serverCtx.createSessionClient(role);
  await page.cdpSend('Network.setCookie', {
    name: 'nefertum_session',
    value: client.token,
    url: serverCtx.baseUrl,
    path: '/',
    httpOnly: true,
    sameSite: 'Lax'
  });
  const targetOrigin = new URL(serverCtx.baseUrl).origin;
  const currentOrigin = await page.evalJs(() => window.location.origin).catch(() => '');
  if (currentOrigin !== targetOrigin) {
    await page.goto(`${serverCtx.baseUrl}/favicon.ico`);
  }
  await page.evalJs(() => {
    try { localStorage.setItem('nefertum:has_session', '1'); } catch (_) {}
  });
  return client;
}

async function clearBrowserSessionCookie(page, _serverCtx) {
  await page.cdpSend('Network.clearBrowserCookies');
  await page.evalJs(() => {
    try { localStorage.removeItem('nefertum:has_session'); } catch (_) {}
  });
}

function compositeOver(fgColorStr, bgHexOrRgb) {
  const bg = hexToRgb(bgHexOrRgb);
  const rgbaMatch = /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i.exec(String(fgColorStr || '').trim());
  if (!rgbaMatch) {
    return hexToRgb(fgColorStr);
  }
  const r = Number(rgbaMatch[1]);
  const g = Number(rgbaMatch[2]);
  const b = Number(rgbaMatch[3]);
  const a = Math.max(0, Math.min(1, Number(rgbaMatch[4])));
  return {
    r: Math.round(r * a + bg.r * (1 - a)),
    g: Math.round(g * a + bg.g * (1 - a)),
    b: Math.round(b * a + bg.b * (1 - a))
  };
}

async function assertFocusTrappedIn(page, containerId, steps = 8) {
  const getActiveInfo = () => page.evalJs(cid => {
    const container = document.getElementById(cid);
    const active = document.activeElement;
    return {
      hasContainer: Boolean(container),
      inside: Boolean(container && active && container.contains(active)),
      activeTag: active?.tagName || '',
      activeId: active?.id || ''
    };
  }, containerId);

  const initial = await waitForCondition(
    page,
    cid => {
      const container = document.getElementById(cid);
      return Boolean(container && document.activeElement && container.contains(document.activeElement));
    },
    { timeoutMs: 4000, message: `Initial focus did not enter #${containerId}` },
    containerId
  );
  assert.equal(initial, true);

  for (let i = 0; i < steps; i++) {
    await page.pressKey('Tab');
    const info = await getActiveInfo();
    assert.equal(info.inside, true, `Tab step ${i + 1} escaped #${containerId} to <${info.activeTag} id="${info.activeId}">`);
  }
  for (let i = 0; i < steps; i++) {
    await page.pressKey('Tab', { shiftKey: true });
    const info = await getActiveInfo();
    assert.equal(info.inside, true, `Shift+Tab step ${i + 1} escaped #${containerId} to <${info.activeTag} id="${info.activeId}">`);
  }
}

// ============================================================================
// SUITE 1: STOREFRONT HERO, CATALOG, SEARCH, EDITORIAL, RITUAL & CONCIERGE
// (F1, F2, F3, F4, F6, F10-UI)
// ============================================================================
describe('Tier 2 Frontend — Storefront Edge Cases, Keyboard A11y & Concierge (F1-F4, F6, F10-UI)', () => {
  let server = null;
  let browser = null;

  before(async () => {
    if (!dbGuard.snapshotted) dbGuard.snapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1', trustProxy: '1' });
    browser = await launchBrowser();
  });

  after(async () => {
    try {
      await browser?.close().catch(() => {});
      await server?.stop().catch(() => {});
    } finally {
      await dbGuard.restore();
    }
  });

  // ---- F1: Hero, RubberSegment, Intro & Reduced Motion ----
  it('[F1-T2-01] Programmatic setRangeFilter("vault") emits nefertum:range-change and syncs RubberSegment slot 4', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#shop-range-tabs .rubber-segment[data-rubber-mounted="true"]')) ||
              Boolean(document.querySelector('#shop-range-tabs[data-rubber-mounted="true"] .rubber-segment')),
        { message: 'RubberSegment did not mount on #shop-range-tabs' }
      );
      const result = await page.evalJs(() => {
        const events = [];
        window.addEventListener('nefertum:range-change', e => events.push(e.detail));
        window.NefertumStore.setRangeFilter('vault');
        return events;
      });
      assert.ok(result.some(d => d?.range === 'vault'), 'nefertum:range-change must emit detail.range === "vault"');

      await waitForCondition(
        page,
        () => {
          const slot = document.querySelector('#shop-range-tabs .rubber-segment__slot[data-value="vault"]');
          return slot && slot.getAttribute('aria-checked') === 'true' && slot.classList.contains('is-active');
        },
        { message: 'RubberSegment vault slot did not sync active state after programmatic setRangeFilter("vault")' }
      );
      const idx = await page.evalJs(() =>
        document.querySelector('#shop-range-tabs .rubber-segment__slot[data-value="vault"]')?.getAttribute('data-rs-index')
      );
      assert.equal(idx, '4');
    } finally {
      await page.close();
    }
  });

  it('[F1-T2-02] Clicking #btn-skip-intro immediately dismisses #nefertum-loader and clears body overflow lock', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/`);
      const initState = await waitForCondition(
        page,
        () => {
          if (document.body.classList.contains('is-intro-locked')) return 'locked';
          if (document.body.classList.contains('is-hero-ready')) return 'ready';
          return null;
        },
        { timeoutMs: 6000, message: 'editorial-motion.js did not initialize intro state' }
      );
      if (initState === 'locked') {
        await page.waitForSelector('#btn-skip-intro', 5000);
        await page.click('#btn-skip-intro', { force: true });
      }
      await waitForCondition(
        page,
        () => !document.body.classList.contains('is-intro-locked') &&
              document.body.classList.contains('is-hero-ready'),
        { timeoutMs: 4000, message: 'Clicking #btn-skip-intro did not clear body.is-intro-locked' }
      );
      const state = await page.evalJs(() => {
        const loader = document.getElementById('nefertum-loader');
        return {
          dismissed: !loader || loader.classList.contains('is-done') || loader.getAttribute('aria-hidden') === 'true',
          overflow: document.body.style.overflow
        };
      });
      assert.equal(state.dismissed, true);
      assert.equal(state.overflow, '');
    } finally {
      await page.close();
    }
  });

  it('[F1-T2-03] Under prefers-reduced-motion: reduce, #hero-stat-counter renders 30 immediately and RubberSegment switches cleanly', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.setReducedMotion(true);
      await openStorefrontReady(page, server.baseUrl);
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#shop-range-tabs .rubber-segment')),
        { message: 'RubberSegment did not mount under reduced motion' }
      );
      const counter = await page.evalJs(() => document.getElementById('hero-stat-counter')?.textContent?.trim());
      assert.equal(counter, '30', `#hero-stat-counter must immediately read "30", got "${counter}"`);

      await page.click('#shop-range-tabs .rubber-segment__slot[data-value="atelier"]');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'atelier',
        { message: 'RubberSegment failed to switch slot under reduced motion' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F1-T2-04] Keyboard ArrowRight/ArrowLeft wrap and Home/End jump cleanly inside #shop-range-tabs RubberSegment', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#shop-range-tabs .rubber-segment__slot[data-value="vault"]')),
        { message: 'RubberSegment slots (including vault) did not render' }
      );
      await page.evalJs(() => {
        document.querySelector('#shop-range-tabs .rubber-segment__slot[data-value="all"]')?.focus();
      });
      await page.pressKey('End');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'vault',
        { message: 'End key did not jump to last slot (vault)' }
      );
      await page.pressKey('ArrowRight');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'all',
        { message: 'ArrowRight from last slot did not wrap to first slot (all)' }
      );
      await page.pressKey('ArrowLeft');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'vault',
        { message: 'ArrowLeft from first slot did not wrap to last slot (vault)' }
      );
      await page.pressKey('Home');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'all',
        { message: 'Home key did not jump to first slot (all)' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F1-T2-05] Zero console.error, pageerror, or >=400 same-origin network errors on 1440x900 and 390x844', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      for (const vp of [[1440, 900], [390, 844]]) {
        page.clearDiagnostics();
        await openStorefrontReady(page, server.baseUrl, { viewport: vp });
        await waitForCondition(
          page,
          () => Boolean(document.querySelector('#shop-range-tabs .rubber-segment')),
          { message: `RubberSegment did not mount at ${vp.join('x')}` }
        );
        const sameOriginFailures = page.getFailedRequests().filter(r => String(r.url || '').startsWith(server.baseUrl));
        assert.deepEqual(page.getPageErrors(), [], `Page errors at ${vp.join('x')}: ${JSON.stringify(page.getPageErrors())}`);
        assert.deepEqual(page.getConsoleErrors(), [], `Console errors at ${vp.join('x')}: ${JSON.stringify(page.getConsoleErrors())}`);
        assert.deepEqual(sameOriginFailures, [], `Failed same-origin requests at ${vp.join('x')}: ${JSON.stringify(sameOriginFailures)}`);
      }
    } finally {
      await page.close();
    }
  });

  // ---- F2: Catalog Edge Cases, Fallback, Empty State & Bag ----
  it('[F2-T2-01] Empty range+family match renders .s-empty-state + #btn-reset-filters and clicking reset restores all/all', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.evalJs(() => {
        window.dispatchEvent(new CustomEvent('nefertum:catalog-override', {
          detail: {
            items: [{
              id: 'NAT-M01',
              name: 'Nile Blue Lotus',
              brand: 'Nefertum Atelier',
              range: 'atelier',
              family: 'Floral',
              startingPrice: 500,
              sellPrices: { '50ml': 500 },
              stats: { accords: [{ name: 'Floral', weight: 100 }], metrics: { rating: 4.9, reviewsCount: 5 } }
            }]
          }
        }));
        const fam = document.getElementById('family-filter-select');
        fam.value = 'Gourmand';
        fam.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#products-track .s-empty-state #btn-reset-filters')),
        { message: '#btn-reset-filters did not render for empty filter match' }
      );
      await page.click('#btn-reset-filters');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'all' &&
              window.NefertumStore?.STATE?.familyFilter === 'all' &&
              document.querySelectorAll('#products-track .s-card').length > 0,
        { message: '#btn-reset-filters did not restore all/all filters and cards' }
      );
      const selVal = await page.evalJs(() => document.getElementById('family-filter-select')?.value);
      assert.equal(selVal, 'all');
    } finally {
      await page.close();
    }
  });

  it('[F2-T2-02] Carousel #btn-carousel-prev disabled at scrollLeft=0 and #btn-carousel-next scrolls & updates #carousel-progress-bar', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl, { viewport: [1200, 900] });
      const initial = await page.evalJs(() => {
        const track = document.getElementById('products-track');
        const bar = document.getElementById('carousel-progress-bar');
        const prev = document.getElementById('btn-carousel-prev');
        return {
          scrollLeft: track?.scrollLeft || 0,
          prevDisabled: prev?.disabled,
          barWidth: bar?.style.width || '',
          barTransform: bar?.style.transform || ''
        };
      });
      assert.equal(initial.scrollLeft, 0);
      assert.equal(initial.prevDisabled, true);

      await page.click('#btn-carousel-next');
      await waitForCondition(
        page,
        () => {
          const track = document.getElementById('products-track');
          const prev = document.getElementById('btn-carousel-prev');
          return Boolean(track && track.scrollLeft > 8 && prev && !prev.disabled);
        },
        { timeoutMs: 6000, message: '#products-track did not scroll on #btn-carousel-next' }
      );
      const after = await page.evalJs(() => {
        const bar = document.getElementById('carousel-progress-bar');
        return {
          prevDisabled: document.getElementById('btn-carousel-prev')?.disabled,
          barWidth: bar?.style.width || '',
          barTransform: bar?.style.transform || ''
        };
      });
      assert.equal(after.prevDisabled, false);
      assert.ok(
        after.barWidth !== initial.barWidth || after.barTransform !== initial.barTransform || parseFloat(after.barWidth) > 0,
        'Carousel progress bar must update after scrolling'
      );
    } finally {
      await page.close();
    }
  });

  it('[F2-T2-03] /api/catalog 503 falls back to publicCatalog.json; double failure renders #btn-retry-catalog [role="alert"] and recovers', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page1 = await browser.newPage();
    try {
      await page1.mockOnNewDocument(`(() => {
        const origFetch = window.fetch.bind(window);
        window.fetch = async (url, init) => {
          if (typeof url === 'string' && url.includes('/api/catalog')) {
            return new Response(JSON.stringify({ ok: false }), { status: 503, headers: { 'Content-Type': 'application/json' } });
          }
          return origFetch(url, init);
        };
      })();`);
      await openStorefrontReady(page1, server.baseUrl);
      const fallbackCount = await page1.evalJs(() => document.querySelectorAll('#products-track .s-card').length);
      assert.equal(fallbackCount, 24, 'Fallback to publicCatalog.json must render 24 showcase cards');
    } finally {
      await page1.close();
    }

    const page2 = await browser.newPage();
    try {
      await page2.mockOnNewDocument(`(() => {
        window.__allowCatalog = false;
        const origFetch = window.fetch.bind(window);
        window.fetch = async (url, init) => {
          if (!window.__allowCatalog && typeof url === 'string' && (url.includes('/api/catalog') || url.includes('publicCatalog.json'))) {
            return new Response('Unavailable', { status: 503 });
          }
          return origFetch(url, init);
        };
      })();`);
      await page2.setViewport(1440, 900);
      await page2.goto(`${server.baseUrl}/`);
      await dismissIntro(page2);
      await waitForCondition(
        page2,
        () => Boolean(document.querySelector('#products-track [role="alert"] #btn-retry-catalog')),
        { timeoutMs: 8000, message: 'Double catalog failure did not render [role="alert"] #btn-retry-catalog' }
      );
      await page2.evalJs(() => { window.__allowCatalog = true; });
      await page2.click('#btn-retry-catalog');
      await waitForCondition(
        page2,
        () => document.querySelectorAll('#products-track .s-card').length === 24,
        { timeoutMs: 8000, message: '#btn-retry-catalog did not recover catalog cards' }
      );
    } finally {
      await page2.close();
    }
  });

  it('[F2-T2-04] Clicking + Bag under prefers-reduced-motion increments #nav-bag-count, persists cart, and shows toast without errors', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.setReducedMotion(true);
      await openStorefrontReady(page, server.baseUrl);
      page.clearDiagnostics();
      await page.click('#products-track .s-card [data-add-bag]');
      await waitForCondition(
        page,
        () => document.getElementById('nav-bag-count')?.textContent?.trim() === '1',
        { message: '#nav-bag-count did not increment to 1' }
      );
      const check = await page.evalJs(() => ({
        cart: JSON.parse(localStorage.getItem('nefertum:cart') || '[]'),
        toastVisible: document.getElementById('s-toast')?.classList.contains('is-visible')
      }));
      assert.equal(check.cart.length, 1);
      assert.equal(check.toastVisible, true);
      assert.deepEqual(page.getPageErrors(), []);
    } finally {
      await page.close();
    }
  });

  it('[F2-T2-05] Clicking storefront card [data-open-pdp] opens #nf-pdp-overlay.is-active with matching product title', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const expected = await page.evalJs(() => {
        const card = document.querySelector('#products-track .s-card');
        return {
          id: card?.querySelector('[data-open-pdp]')?.getAttribute('data-open-pdp'),
          title: card?.querySelector('.s-card__title')?.textContent?.trim()
        };
      });
      await page.click(`#products-track .s-card .s-card__title-btn[data-open-pdp="${expected.id}"]`);
      await waitForCondition(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        { message: 'Clicking card [data-open-pdp] did not open #nf-pdp-overlay' }
      );
      const pdpTitle = await page.evalJs(() => document.getElementById('nf-pdp-title')?.textContent?.trim());
      assert.equal(pdpTitle, expected.title);
    } finally {
      await page.close();
    }
  });

  // ---- F3: Header Search Edge Cases ----
  it('[F3-T2-01] Zero-match query displays empty feedback with 0 [data-search-pick] nodes and Enter does not throw', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      page.clearDiagnostics();
      await page.type('#header-search-input', 'zzzznonexistent999');
      await waitForCondition(
        page,
        () => document.getElementById('header-search-results')?.classList.contains('is-open'),
        { message: 'Search dropdown did not open for zero-match message' }
      );
      await page.pressKey('Enter');
      const state = await page.evalJs(() => ({
        picks: document.querySelectorAll('#header-search-results [data-search-pick]').length,
        text: document.getElementById('header-search-results')?.textContent?.trim() || '',
        pdpOpen: document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')
      }));
      assert.equal(state.picks, 0);
      assert.match(state.text, /No fragrances or notes found/i);
      assert.equal(state.pdpOpen, false);
      assert.deepEqual(page.getPageErrors(), []);
    } finally {
      await page.close();
    }
  });

  it('[F3-T2-02] ArrowUp from first search option wraps to last; Escape closes listbox, clears aria-activedescendant, keeps focus', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.type('#header-search-input', 'Oud');
      await waitForCondition(
        page,
        () => document.querySelectorAll('#header-search-results [data-search-pick]').length >= 3,
        { message: 'Search needs >= 3 Oud matches' }
      );
      await page.pressKey('ArrowDown');
      await page.pressKey('ArrowUp');
      const wrapped = await page.evalJs(() => {
        const opts = Array.from(document.querySelectorAll('#header-search-results [data-search-pick]'));
        const last = opts[opts.length - 1];
        return {
          activeDesc: document.getElementById('header-search-input')?.getAttribute('aria-activedescendant'),
          lastId: last?.id,
          lastSelected: last?.getAttribute('aria-selected')
        };
      });
      assert.equal(wrapped.activeDesc, wrapped.lastId);
      assert.equal(wrapped.lastSelected, 'true');

      await page.pressKey('Escape');
      const escaped = await page.evalJs(() => {
        const input = document.getElementById('header-search-input');
        const results = document.getElementById('header-search-results');
        return {
          isOpen: results?.classList.contains('is-open'),
          expanded: input?.getAttribute('aria-expanded'),
          hasActiveDesc: input?.hasAttribute('aria-activedescendant'),
          focused: document.activeElement === input
        };
      });
      assert.equal(escaped.isOpen, false);
      assert.equal(escaped.expanded, 'false');
      assert.equal(escaped.hasActiveDesc, false);
      assert.equal(escaped.focused, true);
    } finally {
      await page.close();
    }
  });

  it('[F3-T2-03] Clicking outside .s-search-wrap closes #header-search-results and resets aria-expanded="false"', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.type('#header-search-input', 'Lotus');
      await waitForCondition(
        page,
        () => document.getElementById('header-search-results')?.classList.contains('is-open'),
        { message: 'Search results did not open' }
      );
      await page.click('.s-hero__title');
      const closed = await page.evalJs(() => ({
        isOpen: document.getElementById('header-search-results')?.classList.contains('is-open'),
        expanded: document.getElementById('header-search-input')?.getAttribute('aria-expanded')
      }));
      assert.equal(closed.isOpen, false);
      assert.equal(closed.expanded, 'false');
    } finally {
      await page.close();
    }
  });

  it('[F3-T2-04] Whitespace-only query keeps search dropdown closed and searchLiveCatalog returns []', async (t) => {
    const logic = await import(pathToFileURL(path.join(ROOT, 'assets', 'editorial-logic.js')).href);
    const sample = [{ id: 'NEX-001', name: 'Attar Al Kaba', brand: 'ASQ', family: 'Woody' }];
    assert.deepEqual(logic.searchLiveCatalog(sample, '   \t  '), []);

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.type('#header-search-input', '   ');
      const state = await page.evalJs(() => ({
        isOpen: document.getElementById('header-search-results')?.classList.contains('is-open'),
        expanded: document.getElementById('header-search-input')?.getAttribute('aria-expanded')
      }));
      assert.equal(state.isOpen, false);
      assert.equal(state.expanded, 'false');
    } finally {
      await page.close();
    }
  });

  it('[F3-T2-05] Multi-token note/inspired search ranks matching SKUs across all 2,078 live catalog items', async (t) => {
    const logic = await import(pathToFileURL(path.join(ROOT, 'assets', 'editorial-logic.js')).href);
    const { hydrateCatalogData } = await import(pathToFileURL(path.join(ROOT, 'assets', 'fragranceStats.js')).href);
    const catalogRaw = hydrateCatalogData(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'publicCatalog.json'), 'utf8')));
    const allNormalized = [
      ...(catalogRaw.atelier || []),
      ...(catalogRaw.expressions || []),
      ...(catalogRaw.curated || [])
    ].map(logic.normalizeLiveCatalogItem).filter(Boolean);

    const aventusMatches = logic.searchLiveCatalog(allNormalized, 'creed aventus', 8);
    assert.ok(aventusMatches.length > 0, 'Multi-token "creed aventus" must match live catalog items');
    assert.ok(aventusMatches.some(m => /creed|aventus/i.test(`${m.name} ${m.brand} ${m.inspiredBy} ${m.top} ${m.accord}`)));

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.type('#header-search-input', 'creed aventus');
      await waitForCondition(
        page,
        () => document.querySelectorAll('#header-search-results [data-search-pick]').length >= 1,
        { message: 'Multi-token live search returned no results' }
      );
      const titles = await page.evalJs(() =>
        Array.from(document.querySelectorAll('#header-search-results .s-search-item__title')).map(e => e.textContent.trim())
      );
      assert.ok(titles.length >= 1 && titles.length <= 8);
    } finally {
      await page.close();
    }
  });

  // ---- F4: Editorial Narrative, Reviews Carousel, Modals & Alt Hygiene ----
  it('[F4-T2-01] At 390x844 mobile viewport, #reviews-carousel scroll-snap updates prev/next disabled boundary states', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl, { viewport: [390, 844] });
      const initPrev = await page.evalJs(() => document.getElementById('btn-reviews-prev')?.disabled);
      assert.equal(initPrev, true);

      await page.evalJs(() => {
        const vp = document.getElementById('reviews-carousel');
        vp.scrollLeft = vp.scrollWidth - vp.clientWidth;
        vp.dispatchEvent(new Event('scroll'));
      });
      await waitForCondition(
        page,
        () => document.getElementById('btn-reviews-next')?.disabled === true &&
              document.getElementById('btn-reviews-prev')?.disabled === false,
        { message: 'Reviews carousel did not update disabled bounds at scroll end' }
      );
      await page.evalJs(() => {
        const vp = document.getElementById('reviews-carousel');
        vp.scrollLeft = 0;
        vp.dispatchEvent(new Event('scroll'));
      });
      await waitForCondition(
        page,
        () => document.getElementById('btn-reviews-prev')?.disabled === true &&
              document.getElementById('btn-reviews-next')?.disabled === false,
        { message: 'Reviews carousel did not update disabled bounds at scrollLeft=0' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F4-T2-02] #reviews-carousel has aria-label="Patron testimonials" and prev/next buttons have descriptive aria-labels', async () => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    assert.equal(res.status, 200);
    assert.match(res.rawText, /id="reviews-carousel"[^>]*aria-label="Patron testimonials"/);
    assert.match(res.rawText, /id="btn-reviews-prev"[^>]*aria-label="Previous patron reviews"/);
    assert.match(res.rawText, /id="btn-reviews-next"[^>]*aria-label="Next patron reviews"/);
  });

  it('[F4-T2-03] Editorial triggers #btn-open-atelier / #footer-open-atelier open #modal-atelier and track triggers open #modal-track', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      for (const sel of ['#btn-open-atelier', '#footer-open-atelier']) {
        await page.click(sel);
        await waitForCondition(
          page,
          () => document.getElementById('modal-atelier')?.classList.contains('is-open'),
          { message: `${sel} did not open #modal-atelier` }
        );
        await page.pressKey('Escape');
        await waitForCondition(
          page,
          () => !document.getElementById('modal-atelier')?.classList.contains('is-open'),
          { message: '#modal-atelier did not close on Escape' }
        );
      }

      for (const sel of ['#btn-open-track', '#promise-open-track', '#footer-open-track']) {
        await page.click(sel);
        await waitForCondition(
          page,
          () => document.getElementById('modal-track')?.classList.contains('is-open'),
          { message: `${sel} did not open #modal-track` }
        );
        await page.pressKey('Escape');
        await waitForCondition(
          page,
          () => !document.getElementById('modal-track')?.classList.contains('is-open'),
          { message: '#modal-track did not close on Escape' }
        );
      }
    } finally {
      await page.close();
    }
  });

  it('[F4-T2-04] Decorative .s-inline-pill images have alt="" while hero/craft/gallery/feature images have descriptive alt text', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const alts = await page.evalJs(() => {
        const pills = Array.from(document.querySelectorAll('.s-inline-pill img')).map(img => ({
          hasAlt: img.hasAttribute('alt'),
          alt: img.getAttribute('alt')
        }));
        const contentImgs = Array.from(
          document.querySelectorAll('.s-hero__media img, .s-craft__frame img, #atelier-feature img, #gallery-track img')
        ).map(img => ({
          src: img.getAttribute('src'),
          alt: (img.getAttribute('alt') || '').trim()
        }));
        return { pills, contentImgs };
      });
      assert.ok(alts.pills.length >= 2);
      for (const p of alts.pills) {
        assert.equal(p.hasAlt, true);
        assert.equal(p.alt, '', 'Decorative .s-inline-pill images must have alt=""');
      }
      assert.ok(alts.contentImgs.length >= 8);
      for (const c of alts.contentImgs) {
        assert.ok(c.alt.length >= 8, `Content image ${c.src} must have descriptive non-empty alt text`);
      }
    } finally {
      await page.close();
    }
  });

  it('[F4-T2-05] Zero initVelocityMarquee infinite loops interfere with user scroll/button control on #reviews-carousel', async (t) => {
    const motionSrc = fs.readFileSync(path.join(ROOT, 'assets', 'editorial-motion.js'), 'utf8');
    assert.equal(motionSrc.includes('initVelocityMarquee'), false, 'initVelocityMarquee must be removed from editorial-motion.js');

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl, { viewport: [900, 900] });
      const check = await page.evalJs(() => {
        const track = document.getElementById('reviews-marquee-track');
        return {
          hasJsDrivenClass: track?.classList.contains('is-js-driven'),
          inlineTransform: track?.style.transform || '',
          animationName: track ? getComputedStyle(track).animationName : ''
        };
      });
      assert.equal(check.hasJsDrivenClass, false);
      assert.equal(check.inlineTransform, '');
      assert.ok(!check.animationName || check.animationName === 'none', `Unexpected CSS marquee animation: ${check.animationName}`);
    } finally {
      await page.close();
    }
  });

  // ---- F6: Scent Ritual Matcher Edge Cases ----
  it('[F6-T2-01] Clicking #btn-ritual-restart returns to 3-question form while preserving prior selections', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#hero-open-ritual');
      await page.click('[data-rvibe="radiant"]');
      await page.click('[data-rocc="daily"]');
      await page.click('[data-rfmt="decant"]');
      await page.click('#btn-ritual-reveal');
      await page.waitForSelector('#btn-ritual-restart', 5000);
      await page.click('#btn-ritual-restart');
      await page.waitForSelector('#btn-ritual-reveal', 5000);
      const preserved = await page.evalJs(() => ({
        vibe: document.querySelector('[data-rvibe="radiant"]')?.classList.contains('is-active'),
        occ: document.querySelector('[data-rocc="daily"]')?.classList.contains('is-active'),
        fmt: document.querySelector('[data-rfmt="decant"]')?.classList.contains('is-active')
      }));
      assert.deepEqual(preserved, { vibe: true, occ: true, fmt: true });
    } finally {
      await page.close();
    }
  });

  it('[F6-T2-02] Re-opening #modal-ritual after viewing results resets STATE.ritualState.showResults = false cleanly', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#hero-open-ritual');
      await page.click('#btn-ritual-reveal');
      await page.waitForSelector('#btn-ritual-restart', 5000);
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('modal-ritual')?.classList.contains('is-open'),
        { message: '#modal-ritual did not close on Escape' }
      );
      await page.click('#btn-open-ritual');
      await page.waitForSelector('#btn-ritual-reveal', 5000);
      const showResults = await page.evalJs(() => window.NefertumStore?.STATE?.ritualState?.showResults);
      assert.equal(showResults, false);
    } finally {
      await page.close();
    }
  });

  it('[F6-T2-03] All 4 vibes x 2 formats via matchFragrances return 2 distinct live-catalog items with price > 0 (no A1-F6 IDs)', async () => {
    const logic = await import(pathToFileURL(path.join(ROOT, 'assets', 'editorial-logic.js')).href);
    const { hydrateCatalogData } = await import(pathToFileURL(path.join(ROOT, 'assets', 'fragranceStats.js')).href);
    const catalogRaw = hydrateCatalogData(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'publicCatalog.json'), 'utf8')));
    const allNormalized = [
      ...(catalogRaw.atelier || []),
      ...(catalogRaw.expressions || []),
      ...(catalogRaw.curated || [])
    ].map(logic.normalizeLiveCatalogItem).filter(Boolean);

    for (const vibe of ['sovereign', 'radiant', 'meditative', 'enigmatic']) {
      for (const format of ['bottle', 'decant']) {
        const matches = logic.matchFragrances(allNormalized, { vibe, occasion: 'evening', format });
        assert.equal(matches.length, 2, `${vibe}/${format} must return 2 recommendations`);
        assert.notEqual(matches[0].fragrance.id, matches[1].fragrance.id, `${vibe}/${format} must return 2 distinct SKUs`);
        for (const m of matches) {
          assert.ok(m.price > 0, `${vibe}/${format} match ${m.fragrance.id} must have price > 0`);
          assert.equal(/^[A-F]\d+$/.test(m.fragrance.id), false, `Dummy SKU ${m.fragrance.id} must not appear`);
        }
      }
    }
  });

  it('[F6-T2-04] Pressing Escape or clicking [data-close-overlay] closes #modal-ritual and restores focus to opener button', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.evalJs(() => document.getElementById('hero-open-ritual')?.focus());
      await page.click('#hero-open-ritual');
      await waitForCondition(
        page,
        () => document.getElementById('modal-ritual')?.classList.contains('is-open'),
        { message: '#modal-ritual did not open' }
      );
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('modal-ritual')?.classList.contains('is-open'),
        { message: '#modal-ritual did not close on Escape' }
      );
      const restoredId1 = await page.evalJs(() => document.activeElement?.id);
      assert.equal(restoredId1, 'hero-open-ritual', 'Escape must restore focus to opener #hero-open-ritual');

      await page.evalJs(() => document.getElementById('btn-open-ritual')?.focus());
      await page.click('#btn-open-ritual');
      await waitForCondition(
        page,
        () => document.getElementById('modal-ritual')?.classList.contains('is-open'),
        { message: '#modal-ritual did not open from #btn-open-ritual' }
      );
      await page.click('#modal-ritual [data-close-overlay]');
      await waitForCondition(
        page,
        () => !document.getElementById('modal-ritual')?.classList.contains('is-open'),
        { message: '#modal-ritual did not close on [data-close-overlay]' }
      );
      const restoredId2 = await page.evalJs(() => document.activeElement?.id);
      assert.equal(restoredId2, 'btn-open-ritual', 'Close button must restore focus to opener #btn-open-ritual');
    } finally {
      await page.close();
    }
  });

  it('[F6-T2-05] Tab and Shift+Tab remain trapped inside open #modal-ritual', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#hero-open-ritual');
      await waitForCondition(
        page,
        () => document.getElementById('modal-ritual')?.classList.contains('is-open'),
        { message: '#modal-ritual did not open' }
      );
      await assertFocusTrappedIn(page, 'modal-ritual', 10);
    } finally {
      await page.close();
    }
  });

  // ---- F10-UI: Concierge & Patron Auth Edge Cases ----
  it('[F10-T2-06] index.html, assets/editorial.js, and admin.html contain zero hardcoded demo credentials or quick-login buttons', async () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const editorialJs = fs.readFileSync(path.join(ROOT, 'assets', 'editorial.js'), 'utf8');
    const adminHtml = fs.readFileSync(path.join(ROOT, 'admin.html'), 'utf8');

    for (const [name, content] of [['index.html', indexHtml], ['assets/editorial.js', editorialJs], ['admin.html', adminHtml]]) {
      assert.equal(content.includes('btn-demo-patron'), false, `${name} must not contain btn-demo-patron`);
      assert.equal(content.includes('quick-login-admin'), false, `${name} must not contain quick-login-admin`);
      assert.equal(content.includes('quick-login-worker'), false, `${name} must not contain quick-login-worker`);
      assert.equal(content.includes('Customer@2026'), false, `${name} must not contain Customer@2026`);
      assert.equal(content.includes('Admin@2026'), false, `${name} must not contain Admin@2026`);
      assert.equal(content.includes('Worker@2026'), false, `${name} must not contain Worker@2026`);
    }
  });

  it('[F10-T2-07] Unauthenticated user clicking #customer-concierge-launcher sees sign-in CTA opening #modal-auth without crashing', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      page.clearDiagnostics();
      await page.click('#customer-concierge-launcher');
      await waitForCondition(
        page,
        () => {
          const panel = document.getElementById('customer-concierge-panel');
          return panel && !panel.hidden && getComputedStyle(panel).display !== 'none';
        },
        { message: '#customer-concierge-panel did not open' }
      );
      const ctaSelector = await page.evalJs(() => {
        const panel = document.getElementById('customer-concierge-panel');
        const btn = Array.from(panel?.querySelectorAll('button, a') || []).find(el =>
          /sign\s*in|patron|account|auth/i.test(el.textContent || '')
        );
        if (!btn) return null;
        if (!btn.id) btn.setAttribute('data-e2e-concierge-signin', '1');
        return btn.id ? `#${btn.id}` : '[data-e2e-concierge-signin="1"]';
      });
      assert.ok(ctaSelector, 'Unauthenticated concierge panel must show a clear Sign In CTA');
      await page.click(ctaSelector);
      await waitForCondition(
        page,
        () => document.getElementById('modal-auth')?.classList.contains('is-open'),
        { message: 'Concierge sign-in CTA did not open #modal-auth' }
      );
      assert.deepEqual(page.getPageErrors(), []);
    } finally {
      await page.close();
    }
  });

  it('[F10-T2-08] Invalid login inside #modal-auth renders #auth-feedback .s-alert--error (aria-live="polite") without reload', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.evalJs(() => { window.__authSpaMarker = 'alive'; });
      await page.click('#nav-auth-btn');
      await page.waitForSelector('#patron-auth-form', 5000);
      await page.evalJs(() => {
        const det = document.querySelector('#auth-modal-body details');
        if (det) det.open = true;
      });
      await page.type('#auth-email', DEMO_ACCOUNTS.customer.email);
      await page.type('#auth-pass', 'WrongPassword!999');
      await page.click('#patron-auth-form button[type="submit"]');
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#auth-feedback .s-alert--error')),
        { timeoutMs: 6000, message: '#auth-feedback .s-alert--error did not appear for invalid login' }
      );
      const info = await page.evalJs(() => ({
        spa: window.__authSpaMarker,
        ariaLive: document.getElementById('auth-feedback')?.getAttribute('aria-live'),
        msg: document.querySelector('#auth-feedback .s-alert--error')?.textContent?.trim() || ''
      }));
      assert.equal(info.spa, 'alive');
      assert.equal(info.ariaLive, 'polite');
      assert.ok(info.msg.length > 0);
    } finally {
      await page.close();
    }
  });

  it('[F10-T2-09] Pressing Escape closes #customer-concierge-panel (restoring launcher focus) and closes #modal-auth (restoring #nav-auth-btn focus)', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.evalJs(() => document.getElementById('customer-concierge-launcher')?.focus());
      await page.click('#customer-concierge-launcher');
      await waitForCondition(
        page,
        () => !document.getElementById('customer-concierge-panel')?.hidden,
        { message: '#customer-concierge-panel did not open' }
      );
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => Boolean(document.getElementById('customer-concierge-panel')?.hidden),
        { message: '#customer-concierge-panel did not close on Escape' }
      );
      const focusAfterConcierge = await page.evalJs(() => document.activeElement?.id);
      assert.equal(focusAfterConcierge, 'customer-concierge-launcher');

      await page.evalJs(() => document.getElementById('nav-auth-btn')?.focus());
      await page.click('#nav-auth-btn');
      await waitForCondition(
        page,
        () => document.getElementById('modal-auth')?.classList.contains('is-open'),
        { message: '#modal-auth did not open' }
      );
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('modal-auth')?.classList.contains('is-open'),
        { message: '#modal-auth did not close on Escape' }
      );
      const focusAfterAuth = await page.evalJs(() => document.activeElement?.id);
      assert.equal(focusAfterAuth, 'nav-auth-btn');
    } finally {
      await page.close();
    }
  });

  it('[F10-T2-10] Clicking #btn-patron-logout signs out, clears nefertum:has_session, resets #nav-auth-btn & #nf-nav-patron, reverts #modal-auth', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await setBrowserSessionCookie(page, server, 'customer');
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#nav-auth-btn');
      await page.waitForSelector('#btn-patron-logout', 6000);
      await page.click('#btn-patron-logout');
      await waitForCondition(
        page,
        () => Boolean(document.getElementById('patron-auth-form')) &&
              !localStorage.getItem('nefertum:has_session'),
        { timeoutMs: 6000, message: 'Logout did not revert #modal-auth and clear nefertum:has_session' }
      );
      const labels = await page.evalJs(() => ({
        signedInClass: document.getElementById('nav-auth-btn')?.classList.contains('is-signed-in'),
        patronNavText: document.getElementById('nf-nav-patron')?.textContent?.trim() || ''
      }));
      assert.equal(labels.signedInClass, false);
      assert.match(labels.patronNavText, /sign\s*in/i);
    } finally {
      await page.close();
    }
  });
});

// ============================================================================
// SUITE 2: EXPLORE DIRECTORY, GOOGLE SHEETS MANAGER & CANONICAL PDP
// (F11, F12, F13-UI)
// ============================================================================
describe('Tier 2 Frontend — Explore A11y/Cascade, Sheets Guardrails & PDP Security/Cold-Load (F11, F12, F13-UI)', () => {
  let server = null;
  let browser = null;

  before(async () => {
    if (!dbGuard.snapshotted) dbGuard.snapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1', trustProxy: '1' });
    browser = await launchBrowser();
  });

  after(async () => {
    try {
      await browser?.close().catch(() => {});
      await server?.stop().catch(() => {});
    } finally {
      await dbGuard.restore();
    }
  });

  // ---- F11: Deep-Link, Focus Trap, Escape Cascade, Backdrop & Empty State ----
  it('[F11-T2-01] Deep-linking #/explore?sort=price-asc&range=vault&gender=unisex syncs sort select, range tab, and gender pill', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl, '#/explore?sort=price-asc&range=vault&gender=unisex');
      const state = await page.evalJs(() => {
        const prices = Array.from(document.querySelectorAll('#nf-grid .nf-card')).map(c =>
          Number((c.querySelector('.nf-card__price-main, .nf-card__price')?.textContent || '0').replace(/[^\d]/g, '')) || 0
        );
        return {
          sortValue: document.getElementById('nf-sort-select')?.value,
          vaultActive: document.querySelector('.nf-range-tab[data-range="vault"]')?.classList.contains('is-active'),
          unisexChecked: document.querySelector('.nf-gender-pill[data-gender="unisex"]')?.getAttribute('aria-checked'),
          prices
        };
      });
      assert.equal(state.sortValue, 'price-asc');
      assert.equal(state.vaultActive, true);
      assert.equal(state.unisexChecked, 'true');
      assert.ok(state.prices.length > 0);
      for (let i = 1; i < state.prices.length; i++) {
        assert.ok(state.prices[i] >= state.prices[i - 1], `Sort mismatch at ${i}: ${state.prices[i - 1]} -> ${state.prices[i]}`);
      }
    } finally {
      await page.close();
    }
  });

  it('[F11-T2-02] #nf-filter-drawer, #nf-wholesale-modal, and mobile #nf-sidebar enforce role=dialog, aria-modal=true, focus trap, and focus restore', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      // 1. Filter drawer
      await openExploreReady(page, server.baseUrl, '#/explore', [1440, 900]);
      await page.evalJs(() => document.getElementById('nf-btn-open-filter')?.focus());
      await page.click('#nf-btn-open-filter');
      await waitForCondition(
        page,
        () => document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        { message: '#nf-filter-drawer did not open' }
      );
      const filterAttrs = await page.evalJs(() => ({
        role: document.getElementById('nf-filter-drawer')?.getAttribute('role'),
        modal: document.getElementById('nf-filter-drawer')?.getAttribute('aria-modal')
      }));
      assert.equal(filterAttrs.role, 'dialog');
      assert.equal(filterAttrs.modal, 'true');
      await assertFocusTrappedIn(page, 'nf-filter-drawer', 6);
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        { message: '#nf-filter-drawer did not close on Escape' }
      );
      assert.equal(await page.evalJs(() => document.activeElement?.id), 'nf-btn-open-filter');

      // 2. Wholesale modal (opened from PDP NAT-234)
      await openPdpReady(page, server.baseUrl, 'NAT-234');
      await page.waitForSelector('.nf-btn-trade-inquiry', 5000);
      await page.evalJs(() => document.querySelector('.nf-btn-trade-inquiry')?.focus());
      await page.click('.nf-btn-trade-inquiry');
      await waitForCondition(
        page,
        () => document.getElementById('nf-wholesale-modal')?.style.display === 'flex',
        { message: '#nf-wholesale-modal did not open' }
      );
      const wsAttrs = await page.evalJs(() => ({
        role: document.getElementById('nf-wholesale-modal')?.getAttribute('role'),
        modal: document.getElementById('nf-wholesale-modal')?.getAttribute('aria-modal')
      }));
      assert.equal(wsAttrs.role, 'dialog');
      assert.equal(wsAttrs.modal, 'true');
      await assertFocusTrappedIn(page, 'nf-wholesale-modal', 5);
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => document.getElementById('nf-wholesale-modal')?.style.display === 'none',
        { message: '#nf-wholesale-modal did not close on Escape' }
      );
      const wsRestored = await page.evalJs(() => document.activeElement?.classList.contains('nf-btn-trade-inquiry'));
      assert.equal(wsRestored, true, 'Closing #nf-wholesale-modal must restore focus to .nf-btn-trade-inquiry');

      // 3. Mobile #nf-sidebar at 390x844
      await openExploreReady(page, server.baseUrl, '#/explore', [390, 844]);
      await page.evalJs(() => document.getElementById('nf-btn-open-sidebar')?.focus());
      await page.click('#nf-btn-open-sidebar');
      await waitForCondition(
        page,
        () => document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open'),
        { message: 'Mobile #nf-sidebar did not open' }
      );
      const sbAttrs = await page.evalJs(() => ({
        role: document.getElementById('nf-sidebar')?.getAttribute('role'),
        modal: document.getElementById('nf-sidebar')?.getAttribute('aria-modal')
      }));
      assert.equal(sbAttrs.role, 'dialog');
      assert.equal(sbAttrs.modal, 'true');
      await assertFocusTrappedIn(page, 'nf-sidebar', 5);
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open'),
        { message: 'Mobile #nf-sidebar did not close on Escape' }
      );
      assert.equal(await page.evalJs(() => document.activeElement?.id), 'nf-btn-open-sidebar');
    } finally {
      await page.close();
    }
  });

  it('[F11-T2-03] Escape cascade dismisses strictly topmost layer (#modal-sheets -> #nf-wholesale-modal -> #nf-pdp-overlay)', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NAT-234');
      await page.click('.nf-btn-trade-inquiry');
      await waitForCondition(
        page,
        () => document.getElementById('nf-wholesale-modal')?.style.display === 'flex',
        { message: '#nf-wholesale-modal did not open' }
      );
      await page.evalJs(() => window.NefertumStore.openSheetsManager());
      await waitForCondition(
        page,
        () => document.getElementById('modal-sheets')?.classList.contains('is-open'),
        { message: '#modal-sheets did not open on top' }
      );

      // Step 1: Escape closes ONLY #modal-sheets
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('modal-sheets')?.classList.contains('is-open'),
        { message: 'First Escape did not close #modal-sheets' }
      );
      const after1 = await page.evalJs(() => ({
        wsOpen: document.getElementById('nf-wholesale-modal')?.style.display === 'flex',
        pdpOpen: document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')
      }));
      assert.equal(after1.wsOpen, true, 'First Escape must NOT close #nf-wholesale-modal');
      assert.equal(after1.pdpOpen, true, 'First Escape must NOT close #nf-pdp-overlay');

      // Step 2: Escape closes ONLY #nf-wholesale-modal
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => document.getElementById('nf-wholesale-modal')?.style.display === 'none',
        { message: 'Second Escape did not close #nf-wholesale-modal' }
      );
      const after2 = await page.evalJs(() => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'));
      assert.equal(after2, true, 'Second Escape must NOT close #nf-pdp-overlay');

      // Step 3: Escape closes #nf-pdp-overlay
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        { message: 'Third Escape did not close #nf-pdp-overlay' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F11-T2-04] Clicking backdrop of #nf-wholesale-modal (e.target === modal) closes modal cleanly', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NAT-234');
      await page.click('.nf-btn-trade-inquiry');
      await waitForCondition(
        page,
        () => document.getElementById('nf-wholesale-modal')?.style.display === 'flex',
        { message: '#nf-wholesale-modal did not open' }
      );
      await page.evalJs(() => {
        const modal = document.getElementById('nf-wholesale-modal');
        modal.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      });
      await waitForCondition(
        page,
        () => document.getElementById('nf-wholesale-modal')?.style.display === 'none',
        { message: 'Backdrop click did not close #nf-wholesale-modal' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F11-T2-05] Impossible filter combination shows .nf-empty-state with quick-accord chips and working Reset All Filters', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl, '#/explore?range=curated');
      await page.click('#nf-btn-open-filter');
      await page.waitForSelector('#nf-sell-max-input', 5000, { visible: true });
      await page.type('#nf-sell-max-input', '50');
      await waitForCondition(
        page,
        () => (document.getElementById('nf-filter-apply')?.textContent || '').includes('(0'),
        { message: 'Preview count did not update to 0 for impossible price max=50' }
      );
      await page.click('#nf-filter-apply');
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#nf-grid .nf-empty-state')),
        { message: '.nf-empty-state did not render for impossible filter' }
      );
      const chips = await page.evalJs(() => document.querySelectorAll('#nf-grid .nf-empty-state .nf-filter-chip').length);
      assert.ok(chips >= 3, 'Empty state must offer quick-accord chips');
      await page.click('#nf-grid .nf-empty-state .nf-btn-reset');
      await waitForCondition(
        page,
        () => (document.getElementById('nf-results-count')?.textContent || '').includes('2,078'),
        { message: 'Reset All Filters did not restore 2,078 items' }
      );
    } finally {
      await page.close();
    }
  });

  // ---- F12: Google Sheets Guardrails, Mobile Sidebar, Token Expiration & Dark Mode ----
  it('[F12-T2-01] At 390x844, clicking #nf-nav-sheets closes mobile #nf-sidebar (removes is-mobile-open & is-visible) and opens #modal-sheets', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl, '#/explore', [390, 844]);
      await page.click('#nf-btn-open-sidebar');
      await waitForCondition(
        page,
        () => {
          const sb = document.getElementById('nf-sidebar');
          if (!sb?.classList.contains('is-mobile-open')) return false;
          const m = new DOMMatrix(getComputedStyle(sb).transform);
          return sb.contains(document.activeElement) && Math.abs(m.m41) < 1;
        },
        { message: 'Mobile sidebar did not open and settle' }
      );
      await page.click('#nf-nav-sheets');
      await waitForCondition(
        page,
        () => document.getElementById('modal-sheets')?.classList.contains('is-open'),
        { message: '#nf-nav-sheets did not open #modal-sheets' }
      );
      const state = await page.evalJs(() => ({
        sidebarMobileOpen: document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open'),
        backdropVisible: document.getElementById('nf-sidebar-backdrop')?.classList.contains('is-visible')
      }));
      assert.equal(state.sidebarMobileOpen, false);
      assert.equal(state.backdropVisible, false);
    } finally {
      await page.close();
    }
  });

  it('[F12-T2-02] Submitting invalid Google Sheets URL renders .s-alert--error without calling Drive/Sheets API', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-sheets');
      await page.click('#btn-sheets-google-signin');
      await page.waitForSelector('#sheets-url-input', 5000);
      await page.type('#sheets-url-input', 'https://evil.example/not-a-google-sheet');
      await page.click('#sheets-url-load-form button[type="submit"]');
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#sheets-modal-body .s-alert--error')),
        { message: 'Invalid Sheets URL did not display .s-alert--error' }
      );
      const metaCalls = await page.evalJs(() => window.__SHEETS_MOCK_CONTROL__.calls.getMeta);
      assert.equal(metaCalls, 0, 'Invalid Sheets URL must not trigger getSpreadsheetMetadata API call');
    } finally {
      await page.close();
    }
  });

  it('[F12-T2-03] All Sheets write paths (append row, create sheet, overwrite tab) render #sheets-confirm-dialog first and Cancel aborts with 0 API writes', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-sheets');
      await page.click('#btn-sheets-google-signin');
      await page.waitForSelector('.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]', 5000);
      await page.click('.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]');
      await page.waitForSelector('.s-sheets-table', 5000);

      // 1. Append Row -> Cancel
      await page.click('[data-sheets-section="add"]');
      await page.waitForSelector('#sh-add-name', 5000);
      await page.type('#sh-add-name', 'Unconfirmed Lotus');
      await page.click('#sheets-add-row-form button[type="submit"]');
      await waitForCondition(
        page,
        () => document.getElementById('sheets-confirm-dialog')?.getAttribute('role') === 'alertdialog',
        { message: 'Append Row did not show #sheets-confirm-dialog[role="alertdialog"]' }
      );
      assert.equal(await page.evalJs(() => window.__SHEETS_MOCK_CONTROL__.calls.appendRow), 0);
      await page.click('#btn-sheets-confirm-cancel');
      await waitForCondition(
        page,
        () => !document.getElementById('sheets-confirm-dialog'),
        { message: 'Cancel did not dismiss append confirm dialog' }
      );

      // 2. Create Export Sheet -> Cancel
      await page.click('[data-sheets-section="export"]');
      await page.waitForSelector('#sheets-create-export-form', 5000);
      await page.click('#sheets-create-export-form button[type="submit"]');
      await waitForCondition(
        page,
        () => document.getElementById('sheets-confirm-dialog')?.getAttribute('role') === 'alertdialog',
        { message: 'Create Sheet did not show #sheets-confirm-dialog' }
      );
      assert.equal(await page.evalJs(() => window.__SHEETS_MOCK_CONTROL__.calls.createSheet), 0);
      await page.click('#btn-sheets-confirm-cancel');
      await waitForCondition(
        page,
        () => !document.getElementById('sheets-confirm-dialog'),
        { message: 'Cancel did not dismiss create confirm dialog' }
      );

      // 3. Overwrite Selected Tab -> Cancel
      await page.click('#btn-sheets-overwrite-selected');
      await waitForCondition(
        page,
        () => document.getElementById('sheets-confirm-dialog')?.getAttribute('role') === 'alertdialog',
        { message: 'Overwrite Tab did not show #sheets-confirm-dialog' }
      );
      assert.equal(await page.evalJs(() => window.__SHEETS_MOCK_CONTROL__.calls.overwriteTab), 0);
      await page.click('#btn-sheets-confirm-cancel');

      const calls = await page.evalJs(() => window.__SHEETS_MOCK_CONTROL__.calls);
      assert.equal(calls.appendRow, 0);
      assert.equal(calls.createSheet, 0);
      assert.equal(calls.overwriteTab, 0);
    } finally {
      await page.close();
    }
  });

  it('[F12-T2-04] Simulated 401/403 from Sheets API clears in-memory token, reverts to State 1, shows error, writes zero tokens to storage', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-sheets');
      await page.click('#btn-sheets-google-signin');
      await page.waitForSelector('#btn-sheets-refresh-drive', 5000);

      // Verify zero OAuth token leakage to web storage while connected
      const storageDuringAuth = await page.evalJs(() => ({
        ls: JSON.stringify(localStorage),
        ss: JSON.stringify(sessionStorage)
      }));
      assert.equal(storageDuringAuth.ls.includes('mock-google-oauth-token'), false);
      assert.equal(storageDuringAuth.ss.includes('mock-google-oauth-token'), false);

      await page.evalJs(() => { window.__SHEETS_MOCK_CONTROL__.nextErrorStatus = 401; });
      await page.click('#btn-sheets-refresh-drive');
      await waitForCondition(
        page,
        () => Boolean(document.getElementById('btn-sheets-google-signin')) &&
              Boolean(document.querySelector('#sheets-modal-body .s-alert--error')),
        { message: '401 error did not clear token and revert to State 1 with error alert' }
      );
      const hasAccess = await page.evalJs(() => window.NefertumFirebase.sheets.hasWorkspaceAccess());
      assert.equal(hasAccess, false);
    } finally {
      await page.close();
    }
  });

  it('[F12-T2-05] Dark mode #nf-sheets-source-banner & #modal-sheets links meet >=4.5:1 AA, zero hardcoded #135334, and .s-sheets-* rules present', async (t) => {
    const sheetsSrc = fs.readFileSync(path.join(ROOT, 'assets', 'sheets-manager.js'), 'utf8');
    assert.equal(sheetsSrc.includes('#135334'), false, 'sheets-manager.js must use var(--moss, #2b5944) instead of #135334');

    const edCss = fs.readFileSync(path.join(ROOT, 'assets', 'editorial.css'), 'utf8');
    for (const cls of ['.s-sheets-panel', '.s-sheets-box', '.s-sheets-banner', '.s-sheets-table', '.s-sheets-confirm-box', '.gsi-material-button']) {
      assert.ok(edCss.includes(cls), `editorial.css missing Sheets rule ${cls}`);
    }

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-sheets');
      await page.click('#btn-sheets-google-signin');
      await page.waitForSelector('.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]', 5000);
      await page.click('.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]');
      await page.waitForSelector('#btn-sheets-apply-replace', 5000);
      await page.click('#btn-sheets-apply-replace');
      await page.pressKey('Escape');
      await page.click('#nf-theme-toggle');

      const colors = await page.evalJs(() => {
        const banner = document.getElementById('nf-sheets-source-banner');
        const st = getComputedStyle(banner);
        return {
          theme: document.documentElement.getAttribute('data-theme'),
          fg: st.color,
          bg: st.backgroundColor
        };
      });
      assert.equal(colors.theme, 'dark');
      const resolvedBg = compositeOver(colors.bg, '#17140f');
      const ratio = contrastRatio(colors.fg, resolvedBg);
      assert.ok(ratio >= 4.5, `Dark mode #nf-sheets-source-banner contrast ${ratio.toFixed(2)} < 4.5 (${JSON.stringify(colors)})`);
    } finally {
      await page.close();
    }
  });

  // ---- F13-UI: PDP Review Validation, PII Stripping, XSS, Cold Load & Related ----
  it('[F13-T2-06] Review submission succeeds for custom blend NAT-234-blend and rejects fake SKU FAKE-SKU-999 with 400', async (t) => {
    const validRes = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t2'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NAT-234-blend',
        authorName: 'Blend Patron',
        rating: 5,
        title: 'Custom Maceration',
        body: 'Apple Musk blended with Black Oud lasted 18 hours.',
        format: 'Flacon (50ml)',
        formatPurchased: 'Flacon (50ml)'
      }
    });
    assert.ok(validRes.status === 200 || validRes.status === 201, `NAT-234-blend review failed: ${validRes.status} ${validRes.rawText}`);

    const fakeRes = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t2'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'FAKE-SKU-999',
        authorName: 'Bad Actor',
        rating: 5,
        title: 'Fake SKU',
        body: 'Should not persist in archive.'
      }
    });
    assert.equal(fakeRes.status, 400, 'Fake unregistered SKU FAKE-SKU-999 must be rejected 400');

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NCU-0001');
      await page.type('#nf-rev-name', 'Sadia Islam');
      await page.type('#nf-rev-headline', 'Vibrant evening trail');
      await page.type('#nf-rev-body', 'Clean sweetness across humid Dhaka evening.');
      await page.click('#nf-rev-submit-btn');
      await waitForCondition(
        page,
        () => (document.getElementById('nf-reviews-list')?.textContent || '').includes('Vibrant evening trail'),
        { timeoutMs: 6000, message: 'Submitted review did not render in #nf-reviews-list' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F13-T2-07] Public GET /api/reviews/:productId never leaks userId, email, or phone after authenticated PDP submission', async (t) => {
    const cust = await server.createSessionClient('customer');
    const postRes = await cust.post('/api/reviews', {
      productId: SKU_FIXTURES['NAT-235'].id,
      authorName: cust.user.name,
      rating: 5,
      title: 'PII Strip Check',
      body: 'Banana Musk holds wonderfully in monsoon weather.'
    });
    assert.ok(postRes.status === 200 || postRes.status === 201);

    const pubRes = await server.request('GET', `/api/reviews/${SKU_FIXTURES['NAT-235'].id}`);
    assert.equal(pubRes.status, 200);
    assert.equal(Array.isArray(pubRes.json?.reviews), true, 'GET /api/reviews/:productId must return top-level reviews array');
    const reviews = pubRes.json?.reviews || pubRes.json?.summary?.reviews || [];
    assert.ok(reviews.length >= 1);
    for (const r of reviews) {
      assert.equal('userId' in r, false, 'Public review must strip userId');
      assert.equal('email' in r, false, 'Public review must strip email');
      assert.equal('phone' in r, false, 'Public review must strip phone');
    }
  });

  it('[F13-T2-08] Review dates format in en-BD (Asia/Dhaka) and XSS payloads in author/title/body are HTML-escaped on render', async (t) => {
    const exploreSrc = fs.readFileSync(path.join(ROOT, 'assets', 'explore.js'), 'utf8');
    assert.equal(exploreSrc.includes("toLocaleDateString('en-GB'"), false, 'explore.js must not use en-GB for review dates');
    assert.match(exploreSrc, /(?:toLocaleDateString|new Intl\.DateTimeFormat)\(\s*['"]en-BD['"]/);

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.mockOnNewDocument(`(() => {
        const origFetch = window.fetch.bind(window);
        window.fetch = async (url, init) => {
          if (typeof url === 'string' && url.includes('/api/reviews/NCU-0004') && (!init || !init.method || init.method === 'GET')) {
            return new Response(JSON.stringify({
              ok: true,
              productId: 'NCU-0004',
              averageRating: 5,
              totalReviews: 1,
              totalCount: 1,
              ratingBreakdown: { 5: 1, 4: 0, 3: 0, 2: 0, 1: 0 },
              distribution: { 5: 1, 4: 0, 3: 0, 2: 0, 1: 0 },
              reviews: [{
                id: 'r_xss',
                authorName: ${JSON.stringify(XSS_VECTORS[0])},
                rating: 5,
                title: ${JSON.stringify(XSS_VECTORS[2])},
                body: ${JSON.stringify(XSS_VECTORS[1])},
                verifiedPurchase: false,
                createdAt: '2026-11-15T18:30:00Z'
              }]
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
          return origFetch(url, init);
        };
      })();`);
      await openPdpReady(page, server.baseUrl, 'NCU-0004');
      await waitForCondition(
        page,
        () => document.querySelectorAll('#nf-reviews-list .nf-review-item').length === 1,
        { message: 'XSS test review did not render' }
      );
      const domCheck = await page.evalJs(() => {
        const list = document.getElementById('nf-reviews-list');
        return {
          injectedNodes: list.querySelectorAll('img, svg, script').length,
          text: list.textContent || ''
        };
      });
      assert.equal(domCheck.injectedNodes, 0, 'XSS vectors must be HTML-escaped (zero injected img/svg/script elements)');
      assert.match(domCheck.text, /<img src=x onerror=alert\(1\)>/);
    } finally {
      await page.close();
    }
  });

  it('[F13-T2-09] Cold-load navigation directly to #/product/NCU-0001 fetches /api/catalog/NCU-0001 and renders full PDP', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NCU-0001');
      const pdp = await page.evalJs(() => ({
        exploreActive: document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        pdpActive: document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        title: document.getElementById('nf-pdp-title')?.textContent?.trim(),
        price: document.getElementById('nf-pdp-price')?.textContent?.trim(),
        selectors: document.querySelectorAll('#nf-pdp-selectors button').length,
        crumbCurrent: document.querySelector('#nf-pdp-breadcrumb [aria-current="page"]')?.textContent?.trim()
      }));
      assert.equal(pdp.pdpActive, true);
      assert.match(pdp.title, /9\s*Pm\s*Rebel/i);
      assert.match(pdp.price, /৳/);
      assert.ok(pdp.selectors >= 1);
      assert.match(pdp.crumbCurrent, /9\s*Pm\s*Rebel/i);
    } finally {
      await page.close();
    }
  });

  it('[F13-T2-10] Clicking #nf-pdp-related-grid card switches PDP cleanly with updated title/hash and zero stale reviews', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      // Seed a unique review on NAT-236 so we can prove it doesn't bleed into the related SKU
      await server.request('POST', '/api/reviews', {
        ip: server.nextIp('t2'),
        headers: { Origin: server.baseUrl },
        body: {
          productId: 'NAT-236',
          authorName: 'Stale Guard',
          rating: 5,
          title: 'UNIQUE_NAT236_MARKER',
          body: 'Black Oud review that must not bleed onto related PDP.'
        }
      });

      await openPdpReady(page, server.baseUrl, 'NAT-236');
      await waitForCondition(
        page,
        () => (document.getElementById('nf-reviews-list')?.textContent || '').includes('UNIQUE_NAT236_MARKER') &&
              document.querySelectorAll('#nf-pdp-related-grid .nf-related-card[data-card-id]').length > 0,
        { message: 'NAT-236 reviews or related grid did not render' }
      );
      const nextId = await page.evalJs(() => {
        const card = document.querySelector('#nf-pdp-related-grid .nf-related-card[data-card-id]');
        return card?.getAttribute('data-card-id') || card?.querySelector('[data-card-id]')?.getAttribute('data-card-id');
      });
      assert.ok(nextId && nextId !== 'NAT-236');
      await page.click('#nf-pdp-related-grid .nf-related-card .nf-related-card__name');
      await waitForCondition(
        page,
        targetId => window.location.hash === `#/product/${targetId}` &&
                    !(document.getElementById('nf-reviews-list')?.textContent || '').includes('UNIQUE_NAT236_MARKER'),
        { timeoutMs: 8000, message: 'Related PDP navigation did not update hash or leaked stale reviews' },
        nextId
      );
      const newTitle = await page.evalJs(() => document.getElementById('nf-pdp-title')?.textContent?.trim());
      assert.ok(newTitle && !/Black Oud/i.test(newTitle));
    } finally {
      await page.close();
    }
  });
});

// ============================================================================
// SUITE 3: ADMIN RBAC/OPS/PERSISTENCE & DESIGN/SCROLL-LOCK/HYGIENE
// (F14-UI, F15-UI, F17)
// ============================================================================
describe('Tier 2 Frontend — Admin RBAC/Ops Persistence & Design/Scroll-Lock/Hygiene (F14-UI, F15-UI, F17)', () => {
  let server = null;
  let browser = null;

  before(async () => {
    if (!dbGuard.snapshotted) dbGuard.snapshot();
    dbGuard.resetCleanSeed();
    server = await startServer({ nodeEnv: 'test', demoSeed: '1', trustProxy: '1' });
    browser = await launchBrowser();
  });

  after(async () => {
    try {
      await browser?.close().catch(() => {});
      await server?.stop().catch(() => {});
    } finally {
      await dbGuard.restore();
    }
  });

  // Run 0-order analytics & persistence test first while DB has 0 orders
  it('[F14-T2-08] 0-order fresh DB renders clean #/analytics & #/dashboard (no NaN/undefined) and stock/settings mutations persist across reload', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      const adminClient = await setBrowserSessionCookie(page, server, 'admin');
      await page.setViewport(1440, 900);

      await page.goto(`${server.baseUrl}/admin#/dashboard`);
      for (const route of ['dashboard', 'analytics']) {
        if (route !== 'dashboard') {
          await page.evalJs(r => { window.location.hash = `#/${r}`; }, route);
        }
        await waitForCondition(
          page,
          r => {
            const v = document.querySelector(`.view[data-view="${r}"]`);
            return Boolean(v && !v.hidden && v.textContent.trim().length > 0);
          },
          { timeoutMs: 8000, message: `Empty DB #/${route} did not render` },
          route
        );
        const text = await page.evalJs(r => document.querySelector(`.view[data-view="${r}"]`)?.textContent || '', route);
        assert.equal(/\bNaN\b|\bundefined\b/.test(text), false, `0-order #/${route} leaked NaN/undefined`);
      }

      // Mutate stock on the first product returned by /api/products & store settings via real APIs
      const prodListRes = await adminClient.get('/api/products');
      assert.equal(prodListRes.status, 200);
      const firstProdId = prodListRes.json?.products?.[0]?.id || 'A1';
      const stockRes = await adminClient.put(`/api/products/${encodeURIComponent(firstProdId)}/stock`, { stock: 77 });
      assert.equal(stockRes.status, 200);
      const setRes = await adminClient.put('/api/admin/settings', { storeName: 'Nefertum Gulshan Flagship' });
      assert.equal(setRes.status, 200);

      await page.goto('about:blank');
      await page.goto(`${server.baseUrl}/admin#/products`);
      await waitForCondition(
        page,
        () => (document.querySelector('.view[data-view="products"]')?.textContent || '').includes('77'),
        { timeoutMs: 8000, message: `Updated stock (77) for ${firstProdId} did not persist after reload in #/products` }
      );
      const afterProdRes = await adminClient.get('/api/products');
      const persistedProd = afterProdRes.json?.products?.find(p => p.id === firstProdId);
      assert.equal(persistedProd?.stock, 77);

      await page.goto('about:blank');
      await page.goto(`${server.baseUrl}/admin#/settings`);
      await waitForCondition(
        page,
        () => {
          const v = document.querySelector('.view[data-view="settings"]');
          const inputs = Array.from(v?.querySelectorAll('input') || []).map(i => i.value);
          return (v?.textContent || '').includes('Nefertum Gulshan Flagship') || inputs.some(val => val.includes('Nefertum Gulshan Flagship'));
        },
        { timeoutMs: 8000, message: 'Updated settings did not persist after reload in #/settings' }
      );
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F14-T2-06] Authenticating on /admin as worker hides restricted tabs, redirects #/dashboard -> #/orders, hides #admin-coupon-manager & .btn-delete-review', async (t) => {
    // Seed a review so we can verify .btn-delete-review is hidden for worker
    await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t2'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NCU-0001',
        authorName: 'Worker RBAC Test',
        rating: 5,
        title: 'RBAC Check',
        body: 'Verify worker cannot see delete review button.'
      }
    });

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.cdpSend('Network.clearBrowserCookies');
      await page.cdpSend('Storage.clearDataForOrigin', { origin: server.baseUrl, storageTypes: 'local_storage' }).catch(() => {});
      await page.evalJs(() => {
        try { localStorage.clear(); } catch (_) {}
      });
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin`);
      await page.waitForSelector('#admin-login-form', 5000);
      await page.type('#admin-login-email', DEMO_ACCOUNTS.worker.email);
      await page.type('#admin-login-pass', DEMO_ACCOUNTS.worker.password);
      await page.click('#admin-login-submit');
      await waitForCondition(
        page,
        () => window.__adminAuthenticated === true && window.location.hash.startsWith('#/orders'),
        { timeoutMs: 8000, message: 'Worker login did not authenticate and redirect to #/orders' }
      );
      const rbac = await page.evalJs(() => {
        const restricted = ['dashboard', 'analytics', 'automations', 'customers', 'settings', 'email', 'integrations'];
        const hiddenMap = Object.fromEntries(restricted.map(r => [r, document.querySelector(`.tab[data-route="${r}"]`)?.style.display === 'none']));
        return {
          hiddenMap,
          roleBadgeWorker: Boolean(document.querySelector('.role-badge--worker')),
          couponHidden: document.getElementById('admin-coupon-manager')?.hidden,
          deleteBtns: document.querySelectorAll('.btn-delete-review').length
        };
      });
      for (const [route, isHidden] of Object.entries(rbac.hiddenMap)) {
        assert.equal(isHidden, true, `Restricted tab ${route} must be hidden for worker`);
      }
      assert.equal(rbac.roleBadgeWorker, true);
      assert.equal(rbac.couponHidden, true);
      assert.equal(rbac.deleteBtns, 0);
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F14-T2-07] Authenticating on /admin as customer displays #admin-auth-error (Access Restricted) and keeps __adminAuthenticated !== true', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.cdpSend('Network.clearBrowserCookies');
      await page.cdpSend('Storage.clearDataForOrigin', { origin: server.baseUrl, storageTypes: 'local_storage' }).catch(() => {});
      await page.evalJs(() => {
        try { localStorage.clear(); } catch (_) {}
      });
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin`);
      await page.waitForSelector('#admin-login-form', 5000);
      await page.type('#admin-login-email', DEMO_ACCOUNTS.customer.email);
      await page.type('#admin-login-pass', DEMO_ACCOUNTS.customer.password);
      await page.click('#admin-login-submit');
      await waitForCondition(
        page,
        () => {
          const err = document.getElementById('admin-auth-error');
          return Boolean(err && getComputedStyle(err).display !== 'none' && err.textContent.trim().length > 0);
        },
        { timeoutMs: 6000, message: 'Customer login on /admin did not display #admin-auth-error' }
      );
      const state = await page.evalJs(() => ({
        errText: document.getElementById('admin-auth-error')?.textContent?.trim() || '',
        adminAuthed: window.__adminAuthenticated,
        dockHidden: document.getElementById('atelier-ops-dock')?.hidden
      }));
      assert.match(state.errText, /Access Restricted/i);
      assert.notEqual(state.adminAuthed, true);
      assert.equal(state.dockHidden, true);
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F15-T2-06] #admin-signout-btn uses var(--line-2) border (not rgba(27,49,87,0.28)), meets AA contrast, and signs out cleanly', async (t) => {
    const adminHtml = fs.readFileSync(path.join(ROOT, 'admin.html'), 'utf8');
    const adminShellJs = fs.readFileSync(path.join(ROOT, 'assets', 'admin-shell.js'), 'utf8');
    assert.equal((adminHtml + '\n' + adminShellJs).includes('rgba(27,49,87,0.28)'), false, 'admin shell must not use low-contrast rgba(27,49,87,0.28) on #admin-signout-btn');

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await setBrowserSessionCookie(page, server, 'admin');
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin`);
      await page.waitForSelector('#admin-signout-btn', 6000);
      const btnStyles = await page.evalJs(() => {
        const btn = document.getElementById('admin-signout-btn');
        const st = getComputedStyle(btn);
        const parentSt = getComputedStyle(btn.parentElement);
        return {
          inlineStyle: btn.getAttribute('style') || '',
          fg: st.color,
          bg: st.backgroundColor === 'rgba(0, 0, 0, 0)' ? parentSt.backgroundColor : st.backgroundColor,
          border: st.borderColor
        };
      });
      assert.match(btnStyles.inlineStyle, /--line-2/);
      const bg = /^rgba\([^)]*,\s*0\s*\)$/.test(btnStyles.bg) ? '#fbfaf6' : compositeOver(btnStyles.bg, '#fbfaf6');
      assert.ok(contrastRatio(btnStyles.fg, bg) >= 4.5, `#admin-signout-btn text contrast < 4.5: ${JSON.stringify(btnStyles)}`);

      await page.click('#admin-signout-btn');
      await waitForCondition(
        page,
        () => !window.location.pathname.startsWith('/admin') || Boolean(document.getElementById('admin-auth-overlay')),
        { timeoutMs: 6000, message: 'Clicking #admin-signout-btn did not log out' }
      );
      const meCheck = await page.evalJs(async () => (await fetch('/api/auth/me')).status);
      assert.equal(meCheck, 401);
    } finally {
      await page.close();
    }
  });

  it('[F15-T2-07] Cancelling an order via #atelier-ops-dock .ops-status-select persists CANCELLED across reload and restores stock', async (t) => {
    const adminClient = await server.createSessionClient('admin');
    const beforeStockRes = await adminClient.get('/api/products/stock');
    assert.equal(beforeStockRes.status, 200);
    const stockBefore = Number(beforeStockRes.json.stock.A2);

    const cust = await server.createSessionClient('customer');
    const orderRes = await cust.post('/api/orders', {
      customerName: 'Cancel Dock Patron',
      phone: '01712345678',
      address: 'House 12, Banani',
      city: 'Banani, Dhaka',
      zone: 'inside_dhaka',
      paymentMethod: 'cod',
      items: [{ id: SKU_FIXTURES.A2.id, format: '50ml Flacon', qty: 2 }]
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.json.order.orderId;

    const afterOrderStock = Number((await adminClient.get('/api/products/stock')).json.stock.A2);
    assert.equal(afterOrderStock, stockBefore - 2);

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await setBrowserSessionCookie(page, server, 'admin');
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin#/orders`);
      await waitForCondition(
        page,
        oid => Boolean(document.querySelector(`#admin-live-orders-list .ops-status-select[data-order-id="${oid}"]`)),
        { timeoutMs: 8000, message: `Order ${orderId} missing in ops dock` },
        orderId
      );
      await page.evalJs(oid => {
        const sel = document.querySelector(`.ops-status-select[data-order-id="${oid}"]`);
        sel.value = 'cancelled';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }, orderId);

      await waitForCondition(
        page,
        () => (document.getElementById('toasts')?.textContent || '').includes('CANCELLED'),
        { timeoutMs: 6000, message: 'CANCELLED toast not shown' }
      );
      await page.goto('about:blank');
      await page.goto(`${server.baseUrl}/admin#/orders`);
      await waitForCondition(
        page,
        oid => document.querySelector(`.ops-status-select[data-order-id="${oid}"]`)?.value === 'cancelled',
        { timeoutMs: 8000, message: 'cancelled status did not persist across reload' },
        orderId
      );
      const restoredStock = Number((await adminClient.get('/api/products/stock')).json.stock.A2);
      assert.equal(restoredStock, stockBefore, 'Cancelling order in Ops Dock must restore stock');
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  // ---- F17: Scroll-Lock Race, Backward Compat, Tokens & Dead Code Prune ----
  it('[F17-T2-01] syncBodyScrollLock() keeps body overflow="hidden" when closing #cart-drawer / #modal-sheets over #/explore and clears when all close', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl);
      assert.equal(await page.evalJs(() => document.body.style.overflow), 'hidden');

      await page.click('#nf-btn-sheets');
      await waitForCondition(
        page,
        () => document.getElementById('modal-sheets')?.classList.contains('is-open'),
        { message: '#modal-sheets did not open over Explore' }
      );
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('modal-sheets')?.classList.contains('is-open'),
        { message: '#modal-sheets did not close on Escape' }
      );
      const overflowWhileExploreOpen = await page.evalJs(() => document.body.style.overflow);
      assert.equal(overflowWhileExploreOpen, 'hidden', 'body.style.overflow must remain hidden while #nf-explore-overlay is open');

      await page.click('#nf-btn-bag');
      await waitForCondition(
        page,
        () => document.getElementById('cart-drawer')?.classList.contains('is-open'),
        { message: '#cart-drawer did not open over Explore' }
      );
      await page.pressKey('Escape');
      await waitForCondition(
        page,
        () => !document.getElementById('cart-drawer')?.classList.contains('is-open'),
        { message: '#cart-drawer did not close on Escape' }
      );
      assert.equal(await page.evalJs(() => document.body.style.overflow), 'hidden');

      await page.evalJs(() => { window.location.hash = ''; });
      await waitForCondition(
        page,
        () => !document.getElementById('nf-explore-overlay')?.classList.contains('is-active') &&
              document.body.style.overflow === '',
        { message: 'body.style.overflow did not clear to "" once all overlays closed' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F17-T2-03] Backward-compatibility identifiers preserved in client.ts, catalogService.js, editorial-logic.js, and explore.js and CSV remains 404', async () => {
    const clientTs = fs.readFileSync(path.join(ROOT, 'src', 'firebase', 'client.ts'), 'utf8');
    const catalogSvc = fs.readFileSync(path.join(ROOT, 'src', 'catalogService.js'), 'utf8');
    const logicJs = fs.readFileSync(path.join(ROOT, 'assets', 'editorial-logic.js'), 'utf8');
    const exploreJs = fs.readFileSync(path.join(ROOT, 'assets', 'explore.js'), 'utf8');

    assert.ok(clientTs.includes('ai-studio-nerfertum-91db7763-faeb-4364-94f7-6580914789eb'), 'Provisioned Firestore DB ID must be preserved');
    assert.ok(catalogSvc.includes('nerfertum_catalog_2026_unified.csv'), 'CSV fallback compatibility must be preserved');
    const blockedCsv = await httpRequest(server.baseUrl, 'GET', '/data/nerfertum_catalog_2026_unified.csv');
    assert.equal(blockedCsv.status, 404);
    assert.ok(logicJs.includes('Nerfertum'), 'editorial-logic.js defensive sanitizer must remain');
    assert.ok(exploreJs.includes('Nerfertum'), 'explore.js defensive sanitizer must remain');
  });

  it('[F17-T2-04] Explore NEW pill uses var(--r-full), #nf-accord-count-badge uses --mono & --muted, and admin .ops-pill uses IBM Plex Mono + tabular-nums', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const adminHtml = fs.readFileSync(path.join(ROOT, 'admin.html'), 'utf8');

    const newPillBlock = indexHtml.match(/id="nf-nav-new"[\s\S]*?<\/button>/)?.[0] || '';
    assert.ok(newPillBlock.includes('var(--r-full'), 'NEW pill must use var(--r-full, 999px)');
    assert.equal(newPillBlock.includes('border-radius:10px'), false);

    assert.equal(indexHtml.includes('var(--font-mono'), false, 'index.html must not use undefined var(--font-mono)');
    assert.match(indexHtml, /id="nf-accord-count-badge"[^>]*--mono/);

    const adminCss = fs.readFileSync(path.join(ROOT, 'assets', 'admin-shell.css'), 'utf8');
    const opsPillBlock = adminCss.match(/\.ops-pill\s*\{[^}]*\}/)?.[0] || '';
    assert.match(opsPillBlock, /IBM Plex Mono/);
    assert.match(opsPillBlock, /tabular-nums\s+lining-nums/);
  });

  it('[F17-T2-05] Dead code/CSS (initVelocityMarquee, easeOutBack, legacy .s-pdp-*, .nf-cost-*, .nf-pdp-cost-box) pruned with zero PDP style regressions', async (t) => {
    const motionJs = fs.readFileSync(path.join(ROOT, 'assets', 'editorial-motion.js'), 'utf8');
    const edCss = fs.readFileSync(path.join(ROOT, 'assets', 'editorial.css'), 'utf8');
    const exCss = fs.readFileSync(path.join(ROOT, 'assets', 'explore.css'), 'utf8');

    assert.equal(motionJs.includes('initVelocityMarquee'), false);
    assert.equal(motionJs.includes('easeOutBack'), false);

    const edRules = parseCssRules(edCss);
    const exRules = parseCssRules(exCss);
    assert.equal(edRules.some(r => r.selector.includes('.s-pdp-')), false, 'Legacy .s-pdp-* CSS must be removed from editorial.css');
    assert.equal(exRules.some(r => r.selector.includes('.nf-cost-') || r.selector.includes('.nf-pdp-cost-box')), false, 'Dead .nf-cost-* / .nf-pdp-cost-box CSS must be removed from explore.css');

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NCU-0001');
      const layout = await page.evalJs(() => {
        const split = document.querySelector('#nf-pdp-overlay .nf-pdp-split');
        const hero = document.getElementById('nf-pdp-main-img');
        return {
          splitDisplay: split ? getComputedStyle(split).display : '',
          heroW: hero?.getBoundingClientRect().width || 0,
          heroH: hero?.getBoundingClientRect().height || 0
        };
      });
      assert.equal(layout.splitDisplay, 'grid');
      assert.ok(layout.heroW > 100 && layout.heroH > 100);
    } finally {
      await page.close();
    }
  });
});

// ============================================================================
// SUITE 4: TEST.JS LIVE-DOM LOCKSTEP GUARD (ISOLATED FROM CONCURRENT SERVERS)
// ============================================================================
describe('Tier 2 Frontend — test.js Live-DOM Lockstep Guard (F17)', () => {
  before(() => {
    if (!dbGuard.snapshotted) dbGuard.snapshot();
  });

  after(async () => {
    await dbGuard.restore();
  });

  it('[F17-T2-02] test.js has zero hidden-scaffolding assertions and passes exit 0 against live DOM', async () => {
    const testJs = fs.readFileSync(path.join(ROOT, 'test.js'), 'utf8');
    for (const stub of ['nf-structural-scaffolding', 'modal-order-track', 'id="auth-modal"', 'id="account-portal-modal"', 'id="order-chat-modal"', "'class=\"hero\"'"]) {
      assert.equal(testJs.includes(stub), false, `test.js must not rely on removed scaffolding stub: ${stub}`);
    }

    dbGuard.resetCleanSeed();
    try {
      const output = execFileSync(process.execPath, ['test.js'], {
        cwd: ROOT,
        env: { ...process.env, NODE_ENV: 'test', NEFERTUM_DEMO_SEED: '1' },
        encoding: 'utf8',
        timeout: 30000
      });
      assert.ok(output.length > 0);
    } finally {
      await dbGuard.restore();
    }
  });
});
