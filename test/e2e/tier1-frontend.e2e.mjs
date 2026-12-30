import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ROOT,
  dbGuard,
  startServer,
  httpRequest,
  launchBrowser,
  parseHtmlIds,
  findDuplicateIds,
  extractAssetRefs,
  parseCssRules,
  hexToRgb,
  contrastRatio
} from './_harness.mjs';
import {
  DEMO_ACCOUNTS,
  SKU_FIXTURES,
  SHEETS_MOCK_SCRIPT,
  CANONICAL_ORDER_STATUSES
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

// ============================================================================
// SUITE 1: STOREFRONT HERO, CATALOG, SEARCH, EDITORIAL, RITUAL, CONCIERGE (F1-F4, F6, F10-UI)
// ============================================================================
describe('Tier 1 Frontend — Storefront, Islands, Search, Editorial, Ritual & Concierge (F1-F4, F6, F10-UI)', () => {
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

  // ---- F1: Hero Showcase, Interactive Islands & #tab-vault Parity ----
  it('[F1-T1-01] GET / returns 200 with hero H1, #hero-open-ritual, #hero-stat-counter (30%), and #nefertum-loader', async () => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    assert.equal(res.status, 200);
    assert.match(res.rawText, /<h1[^>]*class="s-hero__title"/i);
    assert.match(res.rawText, /id="hero-open-ritual"/);
    assert.match(res.rawText, /id="hero-stat-counter"[^>]*>30<\/span>/);
    assert.match(res.rawText, /id="nefertum-loader"/);
  });

  it('[F1-T1-02] Layer A asset crawl of all <script>, <link>, and <img> tags on / returns 200 OK with zero 404s', async () => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    assert.equal(res.status, 200);
    const refs = extractAssetRefs(res.rawText).filter(r => !r.isExternal);
    assert.ok(refs.length >= 10, `Expected >= 10 local asset refs on /, got ${refs.length}`);

    const requiredAssets = [
      '/assets/rubber-segments.bundle.js',
      '/assets/rubber-segments.bundle.css',
      '/assets/favicon.svg',
      '/src/assets/images/nefertum_hero_sanctuary_1795070136056.jpg'
    ];
    for (const reqAsset of requiredAssets) {
      assert.ok(
        refs.some(r => r.url.replace(/^\./, '') === reqAsset),
        `index.html must reference ${reqAsset}`
      );
    }

    // Firebase client bundle is lazy-loaded on demand; ensure it is not an eager script tag and still serves 200 OK
    assert.equal(
      refs.some(r => r.url.replace(/^\./, '') === '/assets/firebase-client.bundle.js'),
      false,
      'firebase-client.bundle.js must be lazy-loaded rather than an eager <script> tag on /'
    );
    const fbAssetRes = await httpRequest(server.baseUrl, 'GET', '/assets/firebase-client.bundle.js');
    assert.equal(fbAssetRes.status, 200, `Lazy asset /assets/firebase-client.bundle.js returned ${fbAssetRes.status}, expected 200`);

    const uniquePaths = [...new Set(refs.map(r => (r.url.startsWith('./') ? r.url.slice(1) : r.url)))];
    for (const assetPath of uniquePaths) {
      const assetRes = await httpRequest(server.baseUrl, 'GET', assetPath);
      assert.equal(assetRes.status, 200, `Asset ${assetPath} returned ${assetRes.status}, expected 200`);
    }
  });

  it('[F1-T1-03] CDP 1440x900 mounts React RubberSegment on #shop-range-tabs & #site-nav and TargetCursor on #nefertum-target-cursor-root', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await waitForCondition(
        page,
        () => Boolean(
          document.querySelector('#shop-range-tabs[data-rubber-mounted="true"] .rubber-segment') &&
          document.querySelector('#site-nav nav.s-nav__links[data-rubber-mounted="true"] .rubber-segment') &&
          document.querySelector('.target-cursor')
        ),
        { timeoutMs: 8000, message: 'React RubberSegment or TargetCursor did not mount' }
      );
      const state = await page.evalJs(() => {
        const shopSeg = document.querySelector('#shop-range-tabs[data-rubber-mounted="true"] .rubber-segment');
        const navSeg = document.querySelector('#site-nav nav.s-nav__links[data-rubber-mounted="true"] .rubber-segment');
        const cursor = document.querySelector('.target-cursor');
        return {
          shopMounted: Boolean(shopSeg),
          navMounted: Boolean(navSeg),
          cursorMounted: Boolean(cursor),
          cursorAriaHidden: cursor?.getAttribute('aria-hidden')
        };
      });
      assert.equal(state.shopMounted, true);
      assert.equal(state.navMounted, true);
      assert.equal(state.cursorMounted, true);
      assert.equal(state.cursorAriaHidden, 'true');
    } finally {
      await page.close();
    }
  });

  it('[F1-T1-04] #tab-vault appears exactly once pre- and post-hydration inside #shop-range-tabs and is visible with data-range-filter="vault"', async (t) => {
    const htmlRes = await httpRequest(server.baseUrl, 'GET', '/');
    const preIds = parseHtmlIds(htmlRes.rawText).filter(id => id === 'tab-vault');
    assert.equal(preIds.length, 1, `Pre-hydration HTML must contain #tab-vault exactly once (found ${preIds.length})`);
    assert.match(htmlRes.rawText, /id="shop-range-tabs"[\s\S]*?id="tab-vault"[\s\S]*?data-range-filter="vault"/);

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#shop-range-tabs[data-rubber-mounted="true"] .rubber-segment')),
        { message: 'RubberSegment did not hydrate' }
      );
      const post = await page.evalJs(() => {
        const els = Array.from(document.querySelectorAll('#tab-vault'));
        const el = els[0];
        const insideShopTabs = Boolean(el?.closest('#shop-range-tabs'));
        return {
          count: els.length,
          insideShopTabs,
          offsetWidth: el?.offsetWidth || 0,
          ariaHidden: el?.getAttribute('aria-hidden'),
          rangeFilter: el?.getAttribute('data-range-filter')
        };
      });
      assert.equal(post.count, 1, 'Post-hydration DOM must have exactly 1 #tab-vault');
      assert.equal(post.insideShopTabs, true, '#tab-vault must reside inside #shop-range-tabs');
      assert.ok(post.offsetWidth > 0, '#tab-vault must be visible (offsetWidth > 0)');
      assert.notEqual(post.ariaHidden, 'true', '#tab-vault must not have aria-hidden="true"');
      assert.equal(post.rangeFilter, 'vault');
    } finally {
      await page.close();
    }
  });

  it('[F1-T1-05] Clicking #tab-vault sets active state and updates #products-track to decant-capable items', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#tab-vault')),
        { message: '#tab-vault missing' }
      );
      await page.click('#tab-vault');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'vault',
        { message: 'Clicking #tab-vault did not update STATE.rangeFilter to vault' }
      );
      const info = await page.evalJs(() => {
        const tab = document.getElementById('tab-vault');
        const cards = Array.from(document.querySelectorAll('#products-track .s-card'));
        const labels = cards.map(c => c.textContent || '');
        return {
          active: tab?.classList.contains('is-active') || tab?.getAttribute('aria-checked') === 'true' || tab?.getAttribute('aria-selected') === 'true',
          cardCount: cards.length,
          allHaveDecants: cards.every(c => {
            const hasDecantSwatch = Boolean(c.querySelector('[data-swatch-fmt="decant"], [data-swatch-fmt="decant5"]'));
            const mentionsDecant = /5ml|6ml|10ml|decant/i.test(c.textContent || '');
            return hasDecantSwatch || mentionsDecant;
          }),
          sampleText: labels[0]?.slice(0, 80) || ''
        };
      });
      assert.equal(info.active, true, '#tab-vault must be marked active/checked/selected');
      assert.ok(info.cardCount > 0, 'Vault tab must render decant-capable cards');
      assert.equal(info.allHaveDecants, true, `All vault cards must support decants (${info.sampleText})`);
    } finally {
      await page.close();
    }
  });

  // ---- F2: Live Catalog Grid/Carousel & Filtering ----
  it('[F2-T1-01] Storefront boot populates #products-track with 24 live SKUs across 3 ranges (no dummy A1..F6) and en-BD count', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const result = await page.evalJs(() => {
        const cards = Array.from(document.querySelectorAll('#products-track .s-card'));
        const ids = cards.map(c => c.querySelector('[data-open-pdp]')?.getAttribute('data-open-pdp') || '');
        const ranges = new Set(cards.map(c => c.querySelector('.s-card__tag, .s-card__badge')?.textContent?.trim() || ''));
        const countLabel = document.getElementById('catalog-count-label')?.textContent?.trim() || '';
        return { count: cards.length, ids, rangeCount: ranges.size, countLabel };
      });
      assert.equal(result.count, 24, `Expected 24 showcase cards on /, got ${result.count}`);
      assert.ok(result.ids.every(id => !/^[A-F]\d+$/.test(id)), `Dummy A1..F6 IDs found: ${result.ids.join(',')}`);
      assert.ok(result.ids.some(id => /^N(EX|AT|CU)-/.test(id)), 'Must contain live NEX/NAT/NCU SKUs');
      assert.ok(result.rangeCount >= 2, 'Showcase must span multiple ranges');
      assert.match(result.countLabel, /\d[\d,]*/);
    } finally {
      await page.close();
    }
  });

  it('[F2-T1-02] Selecting each #shop-range-tabs tab (all, expressions, atelier, curated, vault) filters #products-track', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      for (const range of ['expressions', 'atelier', 'curated', 'vault', 'all']) {
        await page.evalJs(r => {
          const btn = document.querySelector(`[data-range-filter="${r}"]`);
          if (btn) btn.click();
          else window.NefertumStore.setRangeFilter(r);
        }, range);
        await waitForCondition(
          page,
          r => window.NefertumStore?.STATE?.rangeFilter === r,
          { message: `Range ${range} did not activate` },
          range
        );
        const ids = await page.evalJs(() =>
          Array.from(document.querySelectorAll('#products-track .s-card [data-open-pdp]'))
            .map(el => el.getAttribute('data-open-pdp'))
        );
        assert.ok(ids.length > 0, `Range ${range} should render > 0 cards`);
        if (range === 'expressions') assert.ok(ids.every(id => id.startsWith('NEX-')));
        if (range === 'atelier') assert.ok(ids.every(id => id.startsWith('NAT-')));
        if (range === 'curated') assert.ok(ids.every(id => id.startsWith('NCU-')));
      }
    } finally {
      await page.close();
    }
  });

  it('[F2-T1-03] Selecting #family-filter-select filters displayed .s-card items to matching olfactory family', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      for (const family of ['Woody', 'Floral', 'Amber', 'Fresh', 'Oriental', 'Gourmand']) {
        await page.evalJs(fam => {
          const sel = document.getElementById('family-filter-select');
          sel.value = fam;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }, family);
        await waitForCondition(
          page,
          fam => window.NefertumStore?.STATE?.familyFilter === fam,
          { message: `Family filter ${family} not applied` },
          family
        );
        const check = await page.evalJs(() => ({
          cards: document.querySelectorAll('#products-track .s-card').length,
          empty: Boolean(document.querySelector('#products-track .s-empty-state'))
        }));
        assert.ok(check.cards > 0 || check.empty, `Family ${family} must render cards or empty state`);
      }
    } finally {
      await page.close();
    }
  });

  it('[F2-T1-04] Clicking #btn-toggle-catalog-view toggles #products-track.is-grid (<= 36 cards) without hijacking hash to #/explore', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#btn-toggle-catalog-view');
      const state = await page.evalJs(() => ({
        hash: window.location.hash,
        isGrid: document.getElementById('products-track')?.classList.contains('is-grid'),
        stateGrid: window.NefertumStore?.STATE?.isGridView,
        btnText: document.getElementById('btn-toggle-catalog-view')?.textContent?.trim(),
        cardCount: document.querySelectorAll('#products-track .s-card').length
      }));
      assert.notEqual(state.hash, '#/explore', '#btn-toggle-catalog-view must NOT hijack hash to #/explore');
      assert.equal(state.isGrid, true, '#products-track must gain .is-grid');
      assert.equal(state.stateGrid, true);
      assert.equal(state.btnText, 'Switch to carousel →');
      assert.ok(state.cardCount >= 24 && state.cardCount <= 36);
    } finally {
      await page.close();
    }
  });

  it('[F2-T1-05] Adjacent Explore link navigates to #/explore and clicking card .s-swatch updates aria-checked, label, and price', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const swatchCheck = await page.evalJs(() => {
        const card = Array.from(document.querySelectorAll('#products-track .s-card'))
          .find(c => c.querySelectorAll('.s-swatch').length >= 2);
        if (!card) return null;
        const swatches = Array.from(card.querySelectorAll('.s-swatch'));
        const second = swatches[1];
        const beforePrice = card.querySelector('[data-card-price]')?.textContent?.trim();
        second.click();
        return {
          checked: second.getAttribute('aria-checked'),
          firstChecked: swatches[0].getAttribute('aria-checked'),
          label: card.querySelector('[data-swatch-label]')?.textContent?.trim(),
          afterPrice: card.querySelector('[data-card-price]')?.textContent?.trim(),
          beforePrice
        };
      });
      assert.ok(swatchCheck, 'At least one card must have >= 2 format swatches');
      assert.equal(swatchCheck.checked, 'true');
      assert.equal(swatchCheck.firstChecked, 'false');
      assert.ok(swatchCheck.label && swatchCheck.afterPrice.startsWith('৳'));

      const exploreLinkExists = await page.evalJs(() =>
        Boolean(document.querySelector('#shop .s-section-head a[href="#/explore"]'))
      );
      assert.equal(exploreLinkExists, true, 'Adjacent a[href="#/explore"] link must exist in #shop section header');
      await page.click('#shop .s-section-head a[href="#/explore"]');
      await waitForCondition(
        page,
        () => document.getElementById('nf-explore-overlay')?.classList.contains('is-active'),
        { message: 'Explore link did not open #nf-explore-overlay' }
      );
    } finally {
      await page.close();
    }
  });

  // ---- F3: Header Live Search Autocomplete ----
  it('[F3-T1-01] #header-search-input carries combobox ARIA attributes on initial load', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const attrs = await page.evalJs(() => {
        const el = document.getElementById('header-search-input');
        return {
          role: el?.getAttribute('role'),
          autocomplete: el?.getAttribute('aria-autocomplete'),
          controls: el?.getAttribute('aria-controls'),
          expanded: el?.getAttribute('aria-expanded')
        };
      });
      assert.equal(attrs.role, 'combobox');
      assert.equal(attrs.autocomplete, 'list');
      assert.equal(attrs.controls, 'header-search-results');
      assert.equal(attrs.expanded, 'false');
    } finally {
      await page.close();
    }
  });

  it('[F3-T1-02] Typing "Attar Al Kaba" opens #header-search-results.is-open with <= 8 options including NEX-001 and ৳ price', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.type('#header-search-input', 'Attar Al Kaba');
      await waitForCondition(
        page,
        () => document.getElementById('header-search-results')?.classList.contains('is-open') &&
              document.querySelectorAll('#header-search-results [data-search-pick]').length > 0,
        { message: 'Search dropdown did not populate options' }
      );
      const res = await page.evalJs(() => {
        const input = document.getElementById('header-search-input');
        const opts = Array.from(document.querySelectorAll('#header-search-results [role="option"]'));
        return {
          expanded: input?.getAttribute('aria-expanded'),
          count: opts.length,
          firstHref: opts[0]?.getAttribute('href'),
          firstText: opts[0]?.textContent || ''
        };
      });
      assert.equal(res.expanded, 'true');
      assert.ok(res.count >= 1 && res.count <= 8);
      assert.equal(res.firstHref, '#/product/NEX-001');
      assert.match(res.firstText, /৳/);
    } finally {
      await page.close();
    }
  });

  it('[F3-T1-03] Pressing ArrowDown moves .is-active / aria-selected="true" and updates aria-activedescendant', async (t) => {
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
        () => document.querySelectorAll('#header-search-results [data-search-pick]').length >= 2,
        { message: 'Search needs >= 2 Oud options' }
      );
      await page.pressKey('ArrowDown');
      const first = await page.evalJs(() => ({
        activeDesc: document.getElementById('header-search-input')?.getAttribute('aria-activedescendant'),
        opt0Selected: document.getElementById('header-search-opt-0')?.getAttribute('aria-selected'),
        opt0Active: document.getElementById('header-search-opt-0')?.classList.contains('is-active')
      }));
      assert.equal(first.activeDesc, 'header-search-opt-0');
      assert.equal(first.opt0Selected, 'true');
      assert.equal(first.opt0Active, true);

      await page.pressKey('ArrowDown');
      const second = await page.evalJs(() => ({
        activeDesc: document.getElementById('header-search-input')?.getAttribute('aria-activedescendant'),
        opt1Selected: document.getElementById('header-search-opt-1')?.getAttribute('aria-selected')
      }));
      assert.equal(second.activeDesc, 'header-search-opt-1');
      assert.equal(second.opt1Selected, 'true');
    } finally {
      await page.close();
    }
  });

  it('[F3-T1-04] Pressing Enter on highlighted search option closes dropdown, clears input, and opens PDP', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.type('#header-search-input', 'Apple Musk');
      await waitForCondition(
        page,
        () => document.querySelectorAll('#header-search-results [data-search-pick]').length >= 1,
        { message: 'Apple Musk search option missing' }
      );
      await page.pressKey('ArrowDown');
      await page.pressKey('Enter');
      await waitForCondition(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        { message: 'Enter did not open PDP overlay' }
      );
      const state = await page.evalJs(() => ({
        expanded: document.getElementById('header-search-input')?.getAttribute('aria-expanded'),
        inputVal: document.getElementById('header-search-input')?.value,
        hash: window.location.hash,
        pdpTitle: document.getElementById('nf-pdp-title')?.textContent?.trim()
      }));
      assert.equal(state.expanded, 'false');
      assert.equal(state.inputVal, '');
      assert.match(state.hash, /^#\/product\/NAT-234/);
      assert.match(state.pdpTitle, /Apple Musk/i);
    } finally {
      await page.close();
    }
  });

  it('[F3-T1-05] Clicking a search option opens exact product PDP without full-page reload', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.evalJs(() => { window.__spaMarker = 'alive'; });
      await page.type('#header-search-input', 'Attar Al Kaba');
      await waitForCondition(
        page,
        () => Boolean(document.querySelector('#header-search-results [data-search-pick="NEX-001"]')),
        { message: 'NEX-001 option missing' }
      );
      await page.click('#header-search-results [data-search-pick="NEX-001"]');
      await waitForCondition(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        { message: 'Clicking option did not open PDP' }
      );
      const res = await page.evalJs(() => ({
        spaMarker: window.__spaMarker,
        hash: window.location.hash,
        title: document.getElementById('nf-pdp-title')?.textContent?.trim()
      }));
      assert.equal(res.spaMarker, 'alive', 'Must route via SPA without full reload');
      assert.equal(res.hash, '#/product/NEX-001');
      assert.match(res.title, /Attar Al Kaba/i);
    } finally {
      await page.close();
    }
  });

  // ---- F4: Editorial Narrative, Craft Manifesto, Gallery & Reviews Carousel ----
  it('[F4-T1-01] All editorial sections exist in live DOM with loaded images (naturalWidth > 0)', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const check = await page.evalJs(() => {
        const selectors = ['#about', '.s-values', '.s-cats', '#best', '#atelier-feature', '#gallery', '.s-reviews', '.s-promise', '.s-footer'];
        const missing = selectors.filter(s => !document.querySelector(s));
        const imgs = Array.from(document.querySelectorAll('main img'));
        const broken = imgs.filter(img => img.complete && img.naturalWidth === 0).map(img => img.getAttribute('src'));
        return { missing, imgCount: imgs.length, broken };
      });
      assert.deepEqual(check.missing, [], `Missing editorial sections: ${check.missing.join(', ')}`);
      assert.ok(check.imgCount >= 8);
      assert.deepEqual(check.broken, [], `Broken images: ${check.broken.join(', ')}`);
    } finally {
      await page.close();
    }
  });

  it('[F4-T1-02] #craft-manifesto wraps words into .s-craft__word spans preserving <em> italics and toggling .is-lit on scroll', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const info = await page.evalJs(() => {
        const el = document.getElementById('craft-manifesto');
        el?.scrollIntoView({ block: 'center' });
        window.dispatchEvent(new Event('scroll'));
        const words = el?.querySelectorAll('.s-craft__word') || [];
        const emWords = el?.querySelectorAll('em .s-craft__word') || [];
        const litWords = el?.querySelectorAll('.s-craft__word.is-lit') || [];
        return { total: words.length, emCount: emWords.length, litCount: litWords.length };
      });
      assert.ok(info.total >= 20, `Expected >= 20 wrapped craft words, got ${info.total}`);
      assert.ok(info.emCount >= 3, '<em> italicized words must be preserved inside #craft-manifesto');
      assert.ok(info.litCount > 0, 'Scrolling to #craft-manifesto must toggle .is-lit');
    } finally {
      await page.close();
    }
  });

  it('[F4-T1-03] Clicking .s-cats [data-jump-range="atelier"] or footer [data-jump-range="vault"] switches range filter in #shop', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('.s-cats [data-jump-range="atelier"]');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'atelier',
        { message: 'Jump to atelier did not activate atelier filter' }
      );
      await page.click('.s-footer [data-jump-range="vault"]');
      await waitForCondition(
        page,
        () => window.NefertumStore?.STATE?.rangeFilter === 'vault',
        { message: 'Footer jump to vault did not activate vault filter' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F4-T1-04] #reviews-marquee-track renders 6 .s-review-card items with #btn-reviews-prev disabled initially and #btn-reviews-next enabled', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const state = await page.evalJs(() => {
        const cards = document.querySelectorAll('#reviews-marquee-track .s-review-card');
        const viewport = document.getElementById('reviews-carousel');
        const prev = document.getElementById('btn-reviews-prev');
        const next = document.getElementById('btn-reviews-next');
        return {
          count: cards.length,
          prevDisabled: prev?.disabled,
          nextDisabled: next?.disabled,
          overflows: viewport ? viewport.scrollWidth > viewport.clientWidth : false
        };
      });
      assert.equal(state.count, 6);
      assert.equal(state.prevDisabled, true);
      if (state.overflows) {
        assert.equal(state.nextDisabled, false);
      }
    } finally {
      await page.close();
    }
  });

  it('[F4-T1-05] Clicking #btn-reviews-next scrolls #reviews-carousel and #btn-gallery-next scrolls #gallery-track', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl, { viewport: [900, 900] });
      await page.click('#btn-reviews-next');
      await waitForCondition(
        page,
        () => {
          const vp = document.getElementById('reviews-carousel');
          const prev = document.getElementById('btn-reviews-prev');
          return Boolean(vp && vp.scrollLeft > 2 && prev && !prev.disabled);
        },
        { timeoutMs: 6000, message: '#reviews-carousel did not scroll on #btn-reviews-next click' }
      );
      const prevDisabled = await page.evalJs(() => document.getElementById('btn-reviews-prev')?.disabled);
      assert.equal(prevDisabled, false);

      await page.click('#btn-gallery-next');
      await waitForCondition(
        page,
        () => (document.getElementById('gallery-track')?.scrollLeft || 0) > 0,
        { message: '#gallery-track did not scroll on #btn-gallery-next click' }
      );
    } finally {
      await page.close();
    }
  });

  // ---- F6: Scent Ritual Matcher ----
  it('[F6-T1-01] Exactly 1 #modal-ritual, 1 #btn-open-ritual, and 1 #ritual-body exist in index.html', async () => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    const ids = parseHtmlIds(res.rawText);
    assert.equal(ids.filter(i => i === 'modal-ritual').length, 1);
    assert.equal(ids.filter(i => i === 'btn-open-ritual').length, 1);
    assert.equal(ids.filter(i => i === 'ritual-body').length, 1);
  });

  it('[F6-T1-02] Ritual triggers (#hero-open-ritual, #btn-open-ritual, #footer-open-ritual, #mobile-open-ritual) open #modal-ritual.is-open dialog', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      for (const sel of ['#hero-open-ritual', '#btn-open-ritual', '#footer-open-ritual']) {
        await page.click(sel);
        const modal = await page.evalJs(() => {
          const el = document.getElementById('modal-ritual');
          return {
            isOpen: el?.classList.contains('is-open'),
            role: el?.getAttribute('role'),
            ariaModal: el?.getAttribute('aria-modal')
          };
        });
        assert.equal(modal.isOpen, true, `${sel} did not open #modal-ritual`);
        assert.equal(modal.role, 'dialog');
        assert.equal(modal.ariaModal, 'true');
        await page.pressKey('Escape');
        await waitForCondition(
          page,
          () => !document.getElementById('modal-ritual')?.classList.contains('is-open'),
          { message: '#modal-ritual did not close on Escape' }
        );
      }

      // Also verify #mobile-open-ritual at mobile viewport
      await page.setViewport(390, 844);
      await page.click('#btn-open-mobile-nav');
      await waitForCondition(
        page,
        () => document.getElementById('mobile-nav-drawer')?.classList.contains('is-open'),
        { message: 'Mobile drawer did not open' }
      );
      await page.click('#mobile-open-ritual');
      const mobileOpen = await page.evalJs(() => document.getElementById('modal-ritual')?.classList.contains('is-open'));
      assert.equal(mobileOpen, true, '#mobile-open-ritual must open #modal-ritual');
    } finally {
      await page.close();
    }
  });

  it('[F6-T1-03] Selecting vibe, occasion, and format highlights .is-active across re-renders', async (t) => {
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
      const active = await page.evalJs(() => ({
        vibe: document.querySelector('[data-rvibe="radiant"]')?.classList.contains('is-active'),
        occ: document.querySelector('[data-rocc="daily"]')?.classList.contains('is-active'),
        fmt: document.querySelector('[data-rfmt="decant"]')?.classList.contains('is-active')
      }));
      assert.deepEqual(active, { vibe: true, occ: true, fmt: true });
    } finally {
      await page.close();
    }
  });

  it('[F6-T1-04] Clicking #btn-ritual-reveal renders exactly 2 live-catalog matches with image, badge, rationale, and BDT price', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#hero-open-ritual');
      await page.click('[data-rvibe="meditative"]');
      await page.click('#btn-ritual-reveal');
      const matches = await page.evalJs(() => {
        const body = document.getElementById('ritual-body');
        const links = Array.from(body.querySelectorAll('[data-ritual-open]'));
        const imgs = Array.from(body.querySelectorAll('img'));
        return {
          count: links.length,
          ids: links.map(l => l.getAttribute('data-ritual-open')),
          allHaveImg: imgs.length === 2 && imgs.every(i => Boolean(i.getAttribute('src'))),
          text: body.textContent || ''
        };
      });
      assert.equal(matches.count, 2);
      assert.equal(matches.allHaveImg, true);
      assert.match(matches.text, /৳/);
      assert.ok(matches.ids.every(id => !/^[A-F]\d+$/.test(id)), 'Matches must come from live catalog');
    } finally {
      await page.close();
    }
  });

  it('[F6-T1-05] Clicking [data-ritual-add] adds matched SKU to bag and closes modal; [data-ritual-open] opens its PDP', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#hero-open-ritual');
      await page.click('#btn-ritual-reveal');
      await page.click('[data-ritual-add]');
      await waitForCondition(
        page,
        () => !document.getElementById('modal-ritual')?.classList.contains('is-open'),
        { message: 'Ritual modal did not close after [data-ritual-add]' }
      );
      const bagCount = await page.evalJs(() => document.getElementById('nav-bag-count')?.textContent?.trim());
      assert.equal(bagCount, '1');

      await page.click('#hero-open-ritual');
      await page.click('#btn-ritual-reveal');
      const targetId = await page.evalJs(() => document.querySelector('[data-ritual-open]')?.getAttribute('data-ritual-open'));
      await page.click('[data-ritual-open]');
      await waitForCondition(
        page,
        () => document.getElementById('nf-pdp-overlay')?.classList.contains('is-active'),
        { message: '[data-ritual-open] did not open PDP' }
      );
      const hash = await page.evalJs(() => window.location.hash);
      assert.equal(hash, `#/product/${targetId}`);
    } finally {
      await page.close();
    }
  });

  // ---- F10-UI: Concierge Launcher/Panel, #modal-auth & #nf-nav-patron ----
  it('[F10-T1-06] #customer-concierge-launcher, #customer-concierge-panel, and #customer-concierge-msgs exist in live DOM and toggle visibility', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const domCheck = await page.evalJs(() => {
        const launcher = document.getElementById('customer-concierge-launcher');
        const panel = document.getElementById('customer-concierge-panel');
        const msgs = document.getElementById('customer-concierge-msgs');
        return {
          hasLauncher: Boolean(launcher),
          hasPanel: Boolean(panel),
          hasMsgs: Boolean(msgs),
          inScaffolding: Boolean(launcher?.closest('#nf-structural-scaffolding') || launcher?.closest('[hidden]')),
          initialExpanded: launcher?.getAttribute('aria-expanded'),
          boxW: launcher?.getBoundingClientRect().width || 0
        };
      });
      assert.equal(domCheck.hasLauncher, true, '#customer-concierge-launcher must exist in live DOM');
      assert.equal(domCheck.hasPanel, true, '#customer-concierge-panel must exist in live DOM');
      assert.equal(domCheck.hasMsgs, true, '#customer-concierge-msgs must exist in live DOM');
      assert.equal(domCheck.inScaffolding, false, 'Concierge controls must not reside inside hidden scaffolding');
      assert.equal(domCheck.initialExpanded, 'false');
      assert.ok(domCheck.boxW > 0, 'Concierge launcher must be visible');

      await page.click('#customer-concierge-launcher');
      const opened = await page.evalJs(() => {
        const launcher = document.getElementById('customer-concierge-launcher');
        const panel = document.getElementById('customer-concierge-panel');
        return {
          expanded: launcher?.getAttribute('aria-expanded'),
          panelHidden: panel?.hidden,
          panelVisible: panel ? getComputedStyle(panel).display !== 'none' : false
        };
      });
      assert.equal(opened.expanded, 'true');
      assert.equal(opened.panelHidden, false);
      assert.equal(opened.panelVisible, true);
    } finally {
      await page.close();
    }
  });

  it('[F10-T1-07] #modal-auth is sole canonical auth/account modal (legacy stubs absent)', async () => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    const ids = new Set(parseHtmlIds(res.rawText));
    assert.equal(ids.has('modal-auth'), true);
    assert.equal(ids.has('auth-modal-body'), true);
    assert.equal(ids.has('auth-modal'), false, 'Legacy #auth-modal stub must be removed');
    assert.equal(ids.has('account-portal-modal'), false, 'Legacy #account-portal-modal stub must be removed');
    assert.equal(ids.has('order-chat-modal'), false, 'Legacy #order-chat-modal stub must be removed');
  });

  it('[F10-T1-08] #nf-nav-patron exists in #nf-sidebar, closes mobile sidebar, opens #modal-auth, and reflects auth state', async (t) => {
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
      const exists = await page.evalJs(() => Boolean(document.querySelector('#nf-sidebar #nf-nav-patron')));
      assert.equal(exists, true, '#nf-nav-patron must exist inside #nf-sidebar');

      await page.click('#nf-nav-patron');
      await waitForCondition(
        page,
        () => document.getElementById('modal-auth')?.classList.contains('is-open'),
        { message: '#nf-nav-patron did not open #modal-auth' }
      );
      const sidebarOpen = await page.evalJs(() => document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open'));
      assert.equal(sidebarOpen, false, 'Clicking #nf-nav-patron must close mobile sidebar');

      await page.pressKey('Escape');
      await setBrowserSessionCookie(page, server, 'customer');
      await page.goto('about:blank');
      await page.goto(`${server.baseUrl}/#/explore`);
      await dismissIntro(page);
      await waitForCondition(
        page,
        () => /account/i.test(document.getElementById('nf-nav-patron')?.textContent || ''),
        { message: '#nf-nav-patron label did not update for signed-in patron' }
      );
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F10-T1-09] Signing in locally inside #modal-auth renders #account-portal-pane with My Orders and Atelier Concierge tabs', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      await page.click('#nav-auth-btn');
      await page.waitForSelector('#patron-auth-form', 5000);
      await page.evalJs(() => {
        const det = document.querySelector('#auth-modal-body details');
        if (det) det.open = true;
      });
      await page.type('#auth-email', DEMO_ACCOUNTS.customer.email);
      await page.type('#auth-pass', DEMO_ACCOUNTS.customer.password);
      await page.click('#patron-auth-form button[type="submit"]');
      await waitForCondition(
        page,
        () => Boolean(document.getElementById('account-portal-pane') && document.getElementById('acc-tab-orders')),
        { timeoutMs: 8000, message: 'Account portal pane did not render after local sign-in' }
      );
      await page.click('#acc-tab-chat');
      await page.waitForSelector('#concierge-thread', 5000);
      await page.waitForSelector('#concierge-send-form', 5000);
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F10-T1-10] Sending message in #customer-concierge-panel / #concierge-send-form posts to /api/chat and renders message bubble', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await setBrowserSessionCookie(page, server, 'customer');
      await openStorefrontReady(page, server.baseUrl);
      const uniqueMsg = `E2E Tier1 Concierge Inquiry ${Date.now()}`;

      await page.click('#customer-concierge-launcher');
      await page.waitForSelector('#customer-concierge-panel form input, #customer-concierge-input', 5000);
      const inputSel = await page.evalJs(() =>
        document.getElementById('customer-concierge-input')
          ? '#customer-concierge-input'
          : '#customer-concierge-panel form input[type="text"], #customer-concierge-panel form input'
      );
      await page.type(inputSel, uniqueMsg);
      await page.click('#customer-concierge-panel form button[type="submit"]');
      await waitForCondition(
        page,
        msg => (document.getElementById('customer-concierge-msgs')?.textContent || '').includes(msg),
        { timeoutMs: 6000, message: 'Sent concierge message did not render in #customer-concierge-msgs' },
        uniqueMsg
      );
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });
});

// ============================================================================
// SUITE 2: EXPLORE DIRECTORY, GOOGLE SHEETS MANAGER & CANONICAL PDP (F11, F12, F13-UI)
// ============================================================================
describe('Tier 1 Frontend — Explore Directory, Google Sheets Manager & PDP UI (F11, F12, F13-UI)', () => {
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

  // ---- F11: Explore Directory, Sort, Tester Count & Endpoints ----
  it('[F11-T1-01] #/explore opens #nf-explore-overlay.is-active with 2,078 flacons paginated 36/page and synced sidebar counts', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl);
      const info = await page.evalJs(() => ({
        cards: document.querySelectorAll('#nf-grid .nf-card').length,
        hasLoadBtn: Boolean(document.getElementById('nf-load-btn')),
        allCount: document.getElementById('nf-count-all')?.textContent?.trim(),
        curatedCount: document.getElementById('nf-count-curated')?.textContent?.trim(),
        expressionsCount: document.getElementById('nf-count-expressions')?.textContent?.trim(),
        atelierCount: document.getElementById('nf-count-atelier')?.textContent?.trim(),
        vaultCount: document.getElementById('nf-count-vault')?.textContent?.trim(),
        resultsText: document.getElementById('nf-results-count')?.textContent?.trim()
      }));
      assert.equal(info.cards, 36);
      assert.equal(info.hasLoadBtn, true);
      assert.match(info.allCount, /2,078/);
      assert.match(info.curatedCount, /1,439/);
      assert.match(info.expressionsCount, /564/);
      assert.match(info.atelierCount, /75/);
      assert.ok(info.vaultCount && !/\(0\)/.test(info.vaultCount), `Vault sidebar count must be non-zero, got ${info.vaultCount}`);
      assert.match(info.resultsText, /2,078/);
    } finally {
      await page.close();
    }
  });

  it('[F11-T1-02] #nf-sort-select option values match explore.js and price-asc/price-desc/name-asc sort accurately', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl);
      const optVals = await page.evalJs(() =>
        Array.from(document.querySelectorAll('#nf-sort-select option')).map(o => o.value)
      );
      for (const expected of ['featured', 'price-asc', 'price-desc', 'rating', 'name-asc']) {
        assert.ok(optVals.includes(expected), `#nf-sort-select must have option value "${expected}" (got ${optVals.join(',')})`);
      }

      const readCardPricesAndNames = () => page.evalJs(() =>
        Array.from(document.querySelectorAll('#nf-grid .nf-card')).map(card => {
          const priceTxt = card.querySelector('.nf-card__price-main, .nf-card__price')?.textContent || '0';
          const digits = Number(priceTxt.replace(/[^\d]/g, '')) || 0;
          const name = card.querySelector('.nf-card__title')?.textContent?.trim() || '';
          return { price: digits, name };
        })
      );

      await page.evalJs(() => {
        const s = document.getElementById('nf-sort-select');
        s.value = 'price-asc';
        s.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const ascCards = await readCardPricesAndNames();
      for (let i = 1; i < ascCards.length; i++) {
        assert.ok(ascCards[i].price >= ascCards[i - 1].price, `price-asc violated at idx ${i}: ${ascCards[i - 1].price} -> ${ascCards[i].price}`);
      }

      await page.evalJs(() => {
        const s = document.getElementById('nf-sort-select');
        s.value = 'price-desc';
        s.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const descCards = await readCardPricesAndNames();
      for (let i = 1; i < descCards.length; i++) {
        assert.ok(descCards[i].price <= descCards[i - 1].price, `price-desc violated at idx ${i}: ${descCards[i - 1].price} -> ${descCards[i].price}`);
      }

      await page.evalJs(() => {
        const s = document.getElementById('nf-sort-select');
        s.value = 'name-asc';
        s.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const nameCards = await readCardPricesAndNames();
      for (let i = 1; i < nameCards.length; i++) {
        assert.ok(
          nameCards[i - 1].name.localeCompare(nameCards[i].name) <= 0,
          `name-asc violated: "${nameCards[i - 1].name}" vs "${nameCards[i].name}"`
        );
      }
    } finally {
      await page.close();
    }
  });

  it('[F11-T1-03] Filter drawer Availability=tester updates #nf-filter-apply preview count (> 0) matching applied #nf-results-count', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-open-filter');
      await waitForCondition(
        page,
        () => document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        { message: 'Filter drawer did not open' }
      );
      await page.evalJs(() => {
        const sel = document.getElementById('nf-filter-avail');
        sel.value = 'tester';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const previewText = await page.evalJs(() => document.getElementById('nf-filter-apply')?.textContent?.trim() || '');
      const previewMatch = previewText.match(/(\d[\d,]*)/);
      const previewCount = previewMatch ? Number(previewMatch[1].replace(/,/g, '')) : 0;
      assert.ok(previewCount > 0, `Tester filter preview count must be > 0 (got "${previewText}")`);

      await page.click('#nf-filter-apply');
      await waitForCondition(
        page,
        () => !document.getElementById('nf-filter-drawer')?.classList.contains('is-open'),
        { message: 'Filter drawer did not close on apply' }
      );
      const appliedText = await page.evalJs(() => document.getElementById('nf-results-count')?.textContent?.trim() || '');
      const appliedMatch = appliedText.match(/(\d[\d,]*)/);
      const appliedCount = appliedMatch ? Number(appliedMatch[1].replace(/,/g, '')) : -1;
      assert.equal(appliedCount, previewCount, `Applied count (${appliedCount}) must match preview (${previewCount})`);
    } finally {
      await page.close();
    }
  });

  it('[F11-T1-04] GET /api/brands and GET /api/accords (53 accords) return 200 with structured catalog taxonomy', async () => {
    const brandsRes = await httpRequest(server.baseUrl, 'GET', '/api/brands');
    assert.equal(brandsRes.status, 200);
    assert.equal(brandsRes.json?.ok, true);
    assert.ok(Array.isArray(brandsRes.json?.brands) && brandsRes.json.brands.length > 0);
    assert.equal(brandsRes.json.total, brandsRes.json.brands.length);

    const accordsRes = await httpRequest(server.baseUrl, 'GET', '/api/accords');
    assert.equal(accordsRes.status, 200);
    assert.equal(accordsRes.json?.ok, true);
    assert.equal(accordsRes.json?.total, 53);
    assert.equal(accordsRes.json?.accords?.length, 53);
    assert.ok(accordsRes.json?.accordStats);
  });

  it('[F11-T1-05] Clicking #nf-nav-orders closes mobile #nf-sidebar and opens #modal-track (not broken #modal-order-track)', async (t) => {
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
      await page.click('#nf-nav-orders');
      await waitForCondition(
        page,
        () => document.getElementById('modal-track')?.classList.contains('is-open'),
        { message: '#nf-nav-orders did not open #modal-track' }
      );
      const state = await page.evalJs(() => ({
        sidebarOpen: document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open'),
        legacyStubExists: Boolean(document.getElementById('modal-order-track'))
      }));
      assert.equal(state.sidebarOpen, false);
      assert.equal(state.legacyStubExists, false);
    } finally {
      await page.close();
    }
  });

  // ---- F12: Google Sheets Perfume List Manager ----
  it('[F12-T1-01] #modal-sheets, #sheets-modal-body, #nf-btn-sheets, #nf-nav-sheets, #nf-sheets-source-banner exist and openSheetsManager is a function', async (t) => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    const ids = new Set(parseHtmlIds(res.rawText));
    for (const id of ['modal-sheets', 'sheets-modal-body', 'nf-btn-sheets', 'nf-nav-sheets', 'nf-sheets-source-banner']) {
      assert.equal(ids.has(id), true, `index.html missing #${id}`);
    }
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openStorefrontReady(page, server.baseUrl);
      const fnType = await page.evalJs(() => typeof window.NefertumStore?.openSheetsManager);
      assert.equal(fnType, 'function');
    } finally {
      await page.close();
    }
  });

  it('[F12-T1-02] Clicking #nf-btn-sheets opens #modal-sheets.is-open State 1 with .s-sheets-panel, .s-sheets-box, and visible .gsi-material-button', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-sheets');
      await waitForCondition(
        page,
        () => document.getElementById('modal-sheets')?.classList.contains('is-open'),
        { message: '#modal-sheets did not open' }
      );
      const ui = await page.evalJs(() => {
        const btn = document.getElementById('btn-sheets-google-signin');
        const box = btn?.getBoundingClientRect();
        const style = btn ? getComputedStyle(btn) : null;
        return {
          hasPanel: Boolean(document.querySelector('#sheets-modal-body .s-sheets-panel')),
          hasBox: Boolean(document.querySelector('#sheets-modal-body .s-sheets-box')),
          hasGsiClass: btn?.classList.contains('gsi-material-button'),
          width: box?.width || 0,
          height: box?.height || 0,
          borderRadius: style?.borderRadius || ''
        };
      });
      assert.equal(ui.hasPanel, true);
      assert.equal(ui.hasBox, true);
      assert.equal(ui.hasGsiClass, true);
      assert.ok(ui.width > 80 && ui.height >= 36, `Google sign-in button bbox too small: ${ui.width}x${ui.height}`);
    } finally {
      await page.close();
    }
  });

  it('[F12-T1-03] With mocked window.NefertumFirebase.sheets token, #modal-sheets loads Drive list, tab chips, and preview table', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-sheets');
      await page.waitForSelector('#btn-sheets-google-signin', 5000);
      await page.click('#btn-sheets-google-signin');
      await waitForCondition(
        page,
        () => document.querySelectorAll('.s-sheets-drive-list .s-sheets-file-btn').length >= 2,
        { message: 'Drive spreadsheet list did not render' }
      );
      await page.click('.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]');
      await waitForCondition(
        page,
        () => document.querySelectorAll('.s-sheets-tabs .s-sheets-tab-chip').length >= 2 &&
              document.querySelectorAll('.s-sheets-table-wrap .s-sheets-table tbody tr').length === 3,
        { message: 'Sheet tabs or preview table did not render 3 rows' }
      );
    } finally {
      await page.close();
    }
  });

  it('[F12-T1-04] Clicking #btn-sheets-apply-replace dispatches nefertum:catalog-override, updates #nf-grid, shows #nf-sheets-source-banner, and syncs /', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.mockOnNewDocument(SHEETS_MOCK_SCRIPT);
      await openExploreReady(page, server.baseUrl);
      await page.evalJs(() => {
        window.__overrideEvents = 0;
        window.addEventListener('nefertum:catalog-override', () => { window.__overrideEvents++; });
      });
      await page.click('#nf-btn-sheets');
      await page.click('#btn-sheets-google-signin');
      await page.waitForSelector('.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]', 5000);
      await page.click('.s-sheets-file-btn[data-drive-sheet-id="mock_sheet_nefertum_2026"]');
      await page.waitForSelector('#btn-sheets-apply-replace', 5000);
      await page.click('#btn-sheets-apply-replace');

      await waitForCondition(
        page,
        () => document.querySelectorAll('#nf-grid .nf-card').length === 3,
        { message: 'Explore grid did not update to 3 Sheets items' }
      );
      const syncState = await page.evalJs(() => {
        const banner = document.getElementById('nf-sheets-source-banner');
        const storefrontCards = Array.from(document.querySelectorAll('#products-track .s-card'))
          .map(el => el.getAttribute('data-card-id'));
        return {
          events: window.__overrideEvents,
          bannerVisible: banner ? getComputedStyle(banner).display !== 'none' : false,
          bannerHasClass: banner?.classList.contains('s-sheets-banner'),
          storefrontCards
        };
      });
      assert.ok(syncState.events >= 1, 'nefertum:catalog-override event must fire');
      assert.equal(syncState.bannerVisible, true);
      assert.equal(syncState.bannerHasClass, true);
      assert.deepEqual(syncState.storefrontCards.sort(), ['NAT-M01', 'NCU-M03', 'NEX-M02']);
    } finally {
      await page.close();
    }
  });

  it('[F12-T1-05] Clicking #nf-banner-restore-default / #btn-sheets-restore-default restores all 2,078 SKUs and hides banner', async (t) => {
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
      await waitForCondition(
        page,
        () => document.querySelectorAll('#nf-grid .nf-card').length === 3,
        { message: 'Sheets replace did not apply' }
      );
      await page.pressKey('Escape');
      await page.waitForSelector('#nf-banner-restore-default', 5000, { visible: true });
      await page.click('#nf-banner-restore-default');
      await waitForCondition(
        page,
        () => (document.getElementById('nf-results-count')?.textContent || '').includes('2,078'),
        { message: 'Restore default did not restore 2,078 items' }
      );
      const restored = await page.evalJs(() => ({
        bannerDisplay: getComputedStyle(document.getElementById('nf-sheets-source-banner')).display,
        storefrontCount: document.querySelectorAll('#products-track .s-card').length
      }));
      assert.equal(restored.bannerDisplay, 'none');
      assert.equal(restored.storefrontCount, 24);
    } finally {
      await page.close();
    }
  });

  // ---- F13-UI: Canonical PDP & Reviews UI ----
  it('[F13-T1-06] Opening #/product/NCU-0001 populates #nf-pdp-breadcrumb with aria-current="page" and zero Nerfertum text', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NCU-0001');
      const bc = await page.evalJs(() => {
        const nav = document.getElementById('nf-pdp-breadcrumb');
        const current = nav?.querySelector('[aria-current="page"]');
        const pdpText = document.getElementById('nf-pdp-overlay')?.textContent || '';
        return {
          tag: nav?.tagName,
          ariaLabel: nav?.getAttribute('aria-label'),
          text: nav?.textContent?.trim() || '',
          currentText: current?.textContent?.trim() || '',
          hasNerfertumTypo: /nerfertum/i.test(pdpText)
        };
      });
      assert.equal(bc.tag, 'NAV');
      assert.equal(bc.ariaLabel, 'Breadcrumb');
      assert.match(bc.text, /Home[\s\S]*Explore/i);
      assert.ok(bc.currentText.length > 0, 'Breadcrumb must mark current item with aria-current="page"');
      assert.equal(bc.hasNerfertumTypo, false);
    } finally {
      await page.close();
    }
  });

  it('[F13-T1-07] PDP heading hierarchy is valid (h1 -> h2 -> h3 with zero skipped heading levels)', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NCU-0001');
      const headings = await page.evalJs(() => {
        const overlay = document.getElementById('nf-pdp-overlay');
        return Array.from(overlay.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(h => ({
          level: Number(h.tagName.slice(1)),
          id: h.id || null,
          text: h.textContent?.trim()
        }));
      });
      assert.ok(headings.length >= 4);
      assert.equal(headings[0].level, 1);
      assert.equal(headings[0].id, 'nf-pdp-title');
      for (let i = 1; i < headings.length; i++) {
        assert.ok(
          headings[i].level <= headings[i - 1].level + 1,
          `Skipped heading level: H${headings[i - 1].level} ("${headings[i - 1].text}") -> H${headings[i].level} ("${headings[i].text}")`
        );
      }
    } finally {
      await page.close();
    }
  });

  it('[F13-T1-08] #nf-metric-sill-bar and #nf-metric-long-bar expose role="progressbar" with 0..100 bounds and aria-valuetext', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NAT-234');
      const bars = await page.evalJs(() => {
        return ['nf-metric-sill-bar', 'nf-metric-long-bar'].map(id => {
          const el = document.getElementById(id);
          return {
            id,
            role: el?.getAttribute('role'),
            min: el?.getAttribute('aria-valuemin'),
            max: el?.getAttribute('aria-valuemax'),
            now: Number(el?.getAttribute('aria-valuenow')),
            text: el?.getAttribute('aria-valuetext')?.trim() || ''
          };
        });
      });
      for (const b of bars) {
        assert.equal(b.role, 'progressbar');
        assert.equal(b.min, '0');
        assert.equal(b.max, '100');
        assert.ok(Number.isFinite(b.now) && b.now > 0 && b.now <= 100);
        assert.ok(b.text.length > 0);
      }
    } finally {
      await page.close();
    }
  });

  it('[F13-T1-09] Selecting PDP vessel card updates #nf-pdp-price & #nf-pdp-add-btn and review submission sends format & formatPurchased', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NAT-234');
      await page.evalJs(() => {
        window.__capturedReviewPayloads = [];
        const origFetch = window.fetch.bind(window);
        window.fetch = async (url, init) => {
          if (typeof url === 'string' && url.includes('/api/reviews') && init?.method === 'POST') {
            window.__capturedReviewPayloads.push(JSON.parse(init.body));
          }
          return origFetch(url, init);
        };
      });

      const vesselCheck = await page.evalJs(() => {
        const cards = Array.from(document.querySelectorAll('#nf-pdp-selectors button, #nf-pdp-selectors .nf-vessel-card'));
        const card30 = cards.find(c => /30ml/i.test(c.textContent || ''));
        const card50 = cards.find(c => /50ml/i.test(c.textContent || ''));
        card30?.click();
        const price30 = document.getElementById('nf-pdp-price')?.textContent?.trim();
        card50?.click();
        const price50 = document.getElementById('nf-pdp-price')?.textContent?.trim();
        const btnText = document.getElementById('nf-pdp-add-btn')?.textContent?.trim();
        return { price30, price50, btnText };
      });
      assert.match(vesselCheck.price30 || '', /550/);
      assert.match(vesselCheck.price50 || '', /750/);
      assert.match(vesselCheck.btnText || '', /750/);

      await page.type('#nf-rev-name', 'Tariq Hasan');
      await page.type('#nf-rev-headline', 'Crisp apple musk projection');
      await page.type('#nf-rev-body', 'Tested 50ml flacon across Dhaka afternoon.');
      await page.click('#nf-rev-submit-btn');

      await waitForCondition(
        page,
        () => (window.__capturedReviewPayloads?.length || 0) >= 1,
        { message: 'POST /api/reviews was not dispatched' }
      );
      const payload = await page.evalJs(() => window.__capturedReviewPayloads[0]);
      assert.ok(payload.format && /50ml/i.test(payload.format), `Review payload must include format (got ${payload.format})`);
      assert.ok(payload.formatPurchased && /50ml/i.test(payload.formatPurchased), `Review payload must include formatPurchased (got ${payload.formatPurchased})`);
    } finally {
      await page.close();
    }
  });

  it('[F13-T1-10] #nf-reviews-list renders ✓ Verified Patron badge ONLY when r.verifiedPurchase === true', async (t) => {
    const cust = await server.createSessionClient('customer');
    const ordRes = await cust.post('/api/orders', {
      customerName: 'Verified Buyer',
      phone: '01712345678',
      address: 'House 14, Road 45, Gulshan 2',
      city: 'Gulshan, Dhaka',
      zone: 'inside_dhaka',
      paymentMethod: 'cod',
      items: [{ id: 'NCU-0001', format: '100ml Full Flacon', qty: 1 }]
    });
    assert.equal(ordRes.status, 201);

    const verRevRes = await cust.post('/api/reviews', {
      productId: 'NCU-0001',
      authorName: 'Verified Buyer',
      rating: 5,
      title: 'Authentic',
      body: 'Ordered and loved it.'
    });
    assert.ok(verRevRes.status === 200 || verRevRes.status === 201, `Verified review POST failed: ${verRevRes.status}`);

    const guestRevRes = await server.request('POST', '/api/reviews', {
      ip: server.nextIp('t1'),
      headers: { Origin: server.baseUrl },
      body: {
        productId: 'NCU-0001',
        authorName: 'Unverified Guest',
        rating: 4,
        title: 'Sampled in salon',
        body: 'Nice drydown.'
      }
    });
    assert.ok(guestRevRes.status === 200 || guestRevRes.status === 201, `Guest review POST failed: ${guestRevRes.status}`);

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NCU-0001');
      await waitForCondition(
        page,
        () => {
          const text = document.getElementById('nf-reviews-list')?.textContent || '';
          return text.includes('Verified Buyer') && text.includes('Unverified Guest');
        },
        { message: 'Submitted reviews did not render in #nf-reviews-list' }
      );
      const items = await page.evalJs(() =>
        Array.from(document.querySelectorAll('#nf-reviews-list .nf-review-item')).map(el => ({
          author: el.querySelector('.nf-review-item__author')?.textContent?.trim(),
          hasBadge: Boolean(el.querySelector('.nf-review-item__badge'))
        }))
      );
      const verified = items.find(i => i.author === 'Verified Buyer');
      const unverified = items.find(i => i.author === 'Unverified Guest');
      assert.equal(verified?.hasBadge, true, 'verifiedPurchase=true must show Verified Patron badge');
      assert.equal(unverified?.hasBadge, false, 'verifiedPurchase=false must NOT show Verified Patron badge');
    } finally {
      await page.close();
    }
  });
});

// ============================================================================
// SUITE 3: ADMIN UI MODULES, 6-STATUS TAXONOMY & DESIGN TOKENS / WCAG / HYGIENE (F14-UI, F15-UI, F17)
// ============================================================================
describe('Tier 1 Frontend — Admin Portal UI, Ops Dock & WCAG / Design / Brand Hygiene (F14-UI, F15-UI, F17)', () => {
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

  it('[F14-T1-07] GET /admin returns 200 + X-Robots-Tag: noindex, nofollow, renders #admin-auth-overlay, zero quick-login or hardcoded passwords', async () => {
    const res = await httpRequest(server.baseUrl, 'GET', '/admin');
    assert.equal(res.status, 200);
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');
    assert.match(res.rawText, /id="admin-auth-overlay"/);
    assert.equal(res.rawText.includes('quick-login-admin'), false);
    assert.equal(res.rawText.includes('quick-login-worker'), false);
    assert.equal(res.rawText.includes('Admin@2026'), false);
    assert.equal(res.rawText.includes('Worker@2026'), false);
  });

  it('[F14-T1-08] Authenticating as admin dismisses #admin-auth-overlay, shows .role-badge--admin & #admin-signout-btn, populates .team from /api/admin/staff, enables all 12 views', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin`);
      await page.waitForSelector('#admin-login-form', 5000);
      await page.type('#admin-login-email', DEMO_ACCOUNTS.admin.email);
      await page.type('#admin-login-pass', DEMO_ACCOUNTS.admin.password);
      await page.click('#admin-login-submit');
      await waitForCondition(
        page,
        () => window.__adminAuthenticated === true && document.getElementById('admin-auth-overlay')?.style.display === 'none',
        { timeoutMs: 8000, message: 'Admin login failed in UI' }
      );
      await waitForCondition(
        page,
        () => {
          const teamText = document.querySelector('.team')?.textContent || '';
          return teamText.length > 0 && !teamText.includes('ZT') && !teamText.includes('TA');
        },
        { timeoutMs: 6000, message: '.team must hydrate from /api/admin/staff instead of hardcoded ZT/TA' }
      );
      const state = await page.evalJs(() => ({
        roleBadge: Boolean(document.querySelector('.role-badge--admin')),
        signoutBtn: Boolean(document.getElementById('admin-signout-btn')),
        viewCount: document.querySelectorAll('.views .view[data-view]').length,
        hiddenTabs: Array.from(document.querySelectorAll('.tab[data-route]')).filter(t => t.style.display === 'none').length
      }));
      assert.equal(state.roleBadge, true);
      assert.equal(state.signoutBtn, true);
      assert.equal(state.viewCount, 12);
      assert.equal(state.hiddenTabs, 0);
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F14-T1-09] Admin views display ৳ (en-BD) with zero $ USD signs, zero homeware strings (oak serving board/skillet/Beacon, NY), and API-derived metrics', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await setBrowserSessionCookie(page, server, 'admin');
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin#/dashboard`);
      for (const route of ['dashboard', 'orders', 'products', 'customers', 'analytics', 'settings']) {
        if (route !== 'dashboard') {
          await page.evalJs(r => { window.location.hash = `#/${r}`; }, route);
        }
        await waitForCondition(
          page,
          r => {
            const v = document.querySelector(`.view[data-view="${r}"]`);
            return Boolean(v && !v.hidden && v.textContent.trim().length > 0);
          },
          { timeoutMs: 8000, message: `Admin view #/${route} did not render` },
          route
        );
        const text = await page.evalJs(r => document.querySelector(`.view[data-view="${r}"]`)?.textContent || '', route);
        assert.equal(/oak serving board|skillet|Beacon,\s*NY|Mara Reyes/i.test(text), false, `Homeware demo leak in #/${route}`);
        assert.equal(/\$\s?\d/.test(text), false, `USD "$" price leak in #/${route}: ${text.slice(0, 200)}`);
        if (['dashboard', 'orders', 'products', 'analytics'].includes(route)) {
          assert.match(text, /৳|BDT|No orders/i);
        }
      }
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F15-T1-06] #atelier-ops-dock .ops-status-select exposes all 6 canonical statuses and persists status transition across reload', async (t) => {
    const cust = await server.createSessionClient('customer');
    const orderRes = await cust.post('/api/orders', {
      customerName: 'Ops Dock Patron',
      phone: '01712345678',
      address: 'Road 71, Gulshan',
      city: 'Gulshan, Dhaka',
      zone: 'inside_dhaka',
      paymentMethod: 'cod',
      items: [{ id: SKU_FIXTURES.A1.id, format: '50ml Flacon', qty: 1 }]
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.json.order.orderId;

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
        { timeoutMs: 8000, message: `Order ${orderId} not found in #admin-live-orders-list` },
        orderId
      );
      const options = await page.evalJs(
        oid => Array.from(document.querySelectorAll(`.ops-status-select[data-order-id="${oid}"] option`)).map(o => o.value),
        orderId
      );
      assert.deepEqual(options, CANONICAL_ORDER_STATUSES);

      await page.evalJs(oid => {
        const sel = document.querySelector(`.ops-status-select[data-order-id="${oid}"]`);
        sel.value = 'packed';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }, orderId);

      await waitForCondition(
        page,
        () => (document.getElementById('toasts')?.textContent || '').includes('PACKED'),
        { timeoutMs: 6000, message: 'Status transition toast not shown' }
      );

      await page.goto('about:blank');
      await page.goto(`${server.baseUrl}/admin#/orders`);
      await waitForCondition(
        page,
        oid => document.querySelector(`.ops-status-select[data-order-id="${oid}"]`)?.value === 'packed',
        { timeoutMs: 8000, message: 'Order status transition did not persist across reload' },
        orderId
      );
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  it('[F15-T1-07] #admin-coupon-feedback exists inside #admin-coupon-manager and shows 400 error feedback on invalid coupon action', async (t) => {
    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await setBrowserSessionCookie(page, server, 'admin');
      await page.setViewport(1440, 900);
      await page.goto(`${server.baseUrl}/admin#/orders`);
      await page.waitForSelector('#admin-coupon-manager', 6000);
      const hasFeedback = await page.evalJs(() => Boolean(document.querySelector('#admin-coupon-manager #admin-coupon-feedback')));
      assert.equal(hasFeedback, true, '#admin-coupon-feedback must exist inside #admin-coupon-manager');

      const code = `E2E${Date.now().toString().slice(-5)}`;
      await page.type('#coupon-form-code', code);
      await page.type('#coupon-form-value', '15');
      await page.type('#coupon-form-label', '15% test promo');
      await page.click('#btn-save-coupon');
      await waitForCondition(
        page,
        c => Boolean(document.querySelector(`#admin-coupons-list [data-coupon-row="${c}"]`)),
        { timeoutMs: 6000, message: `Coupon ${code} not rendered in #admin-coupons-list` },
        code
      );

      // Force a 400 error on toggle via fetch wrapper and confirm #admin-coupon-feedback updates
      await page.evalJs(() => {
        const origFetch = window.fetch.bind(window);
        window.fetch = async (url, init) => {
          if (typeof url === 'string' && url.includes('/api/admin/coupons') && init?.method === 'POST') {
            return new Response(JSON.stringify({ ok: false, error: 'Coupon validation failed' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' }
            });
          }
          return origFetch(url, init);
        };
      });
      await page.click(`#admin-coupons-list .btn-toggle-coupon[data-code="${code}"]`);
      await waitForCondition(
        page,
        () => (document.getElementById('admin-coupon-feedback')?.textContent || '').includes('Coupon validation failed'),
        { timeoutMs: 5000, message: '#admin-coupon-feedback did not display 400 error' }
      );
      await clearBrowserSessionCookie(page, server);
    } finally {
      await page.close();
    }
  });

  // ---- F17: Light Mode, AA Contrast, Typography, Scaffolding & Brand Hygiene ----
  it('[F17-T1-01] #nf-sell-min-input & #nf-sell-max-input use .nf-price-input (no dark inline style) and pass >= 4.5:1 contrast in light & dark modes', async (t) => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    assert.match(res.rawText, /id="nf-sell-min-input"[^>]*class="nf-price-input"|class="nf-price-input"[^>]*id="nf-sell-min-input"/);
    assert.match(res.rawText, /id="nf-sell-max-input"[^>]*class="nf-price-input"|class="nf-price-input"[^>]*id="nf-sell-max-input"/);
    assert.equal(res.rawText.includes('rgba(255,255,255,0.05);color:#fff'), false, 'Dark inline styles must be removed from price inputs');

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openExploreReady(page, server.baseUrl);
      await page.click('#nf-btn-open-filter');
      await page.waitForSelector('#nf-sell-min-input', 5000, { visible: true });

      const lightColors = await page.evalJs(() => {
        const inp = document.getElementById('nf-sell-min-input');
        const st = getComputedStyle(inp);
        return { fg: st.color, bg: st.backgroundColor };
      });
      assert.ok(contrastRatio(lightColors.fg, lightColors.bg) >= 4.5, `Light mode .nf-price-input contrast < 4.5: ${JSON.stringify(lightColors)}`);

      await page.click('#nf-theme-toggle');
      const darkColors = await page.evalJs(() => {
        const inp = document.getElementById('nf-sell-min-input');
        const st = getComputedStyle(inp);
        return { fg: st.color, bg: st.backgroundColor, theme: document.documentElement.getAttribute('data-theme') };
      });
      assert.equal(darkColors.theme, 'dark');
      assert.ok(contrastRatio(darkColors.fg, darkColors.bg) >= 4.5, `Dark mode .nf-price-input contrast < 4.5: ${JSON.stringify(darkColors)}`);
    } finally {
      await page.close();
    }
  });

  it('[F17-T1-02] Schibsted Grotesk loaded across index.html, editorial.css, and invoice HTML; explore.css has 0 var(--mono, monospace) and 0 #b08d57', async () => {
    const htmlRes = await httpRequest(server.baseUrl, 'GET', '/');
    assert.match(htmlRes.rawText, /Schibsted\+Grotesk/);
    assert.match(htmlRes.rawText, /id="nf-accord-count-badge"[^>]*var\(--muted,\s*#665f54\)/);

    const edCss = await httpRequest(server.baseUrl, 'GET', '/assets/editorial.css');
    assert.match(edCss.rawText, /--sans:\s*'Schibsted Grotesk'/);

    const exCss = await httpRequest(server.baseUrl, 'GET', '/assets/explore.css');
    assert.equal(/var\(--mono,\s*monospace\)/.test(exCss.rawText), false, 'explore.css must not contain var(--mono, monospace)');
    assert.equal(/#b08d57/i.test(exCss.rawText), false, 'explore.css must not contain #b08d57 gold fallback');

    // Invoice HTML check
    const orderRes = await server.request('POST', '/api/orders', {
      body: {
        customerName: 'Typography Patron',
        phone: '01712345678',
        address: 'Road 4, Banani',
        city: 'Banani, Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'cod',
        items: [{ id: SKU_FIXTURES.A1.id, format: '50ml Flacon', qty: 1 }]
      }
    });
    assert.equal(orderRes.status, 201);
    const invRes = await server.request(
      'GET',
      `/api/orders/${encodeURIComponent(orderRes.json.order.orderId)}/invoice?phone=01712345678`
    );
    assert.equal(invRes.status, 200);
    assert.match(invRes.rawText, /Schibsted\+Grotesk|Schibsted Grotesk/);
    assert.equal(invRes.rawText.includes('Newsreader'), false);
  });

  it('[F17-T1-03] All 53 ACCORD_PALETTE entries, 10 static #nf-sidebar-accords pills, .nf-review-item__badge, and dark wish btn pass >= 4.5:1 WCAG AA', async (t) => {
    const statsMod = await import(pathToFileURL(path.join(ROOT, 'src', 'data', 'fragranceStats.js')).href);
    const entries = Object.entries(statsMod.ACCORD_PALETTE);
    assert.equal(entries.length, 53);
    for (const [name, pal] of entries) {
      const ratio = contrastRatio(pal.text, pal.bg);
      assert.ok(ratio >= 4.5, `ACCORD_PALETTE["${name}"] (${pal.text} on ${pal.bg}) failed WCAG AA: ${ratio.toFixed(2)}`);
    }

    const htmlRes = await httpRequest(server.baseUrl, 'GET', '/');
    const accordBlock = htmlRes.rawText.match(/id="nf-sidebar-accords"[^>]*>([\s\S]*?)<\/div>/)?.[1] || '';
    const pillMatches = [...accordBlock.matchAll(/style="background:\s*(#[0-9a-fA-F]{6})\s*;\s*color:\s*(#[0-9a-fA-F]{6})"/g)];
    assert.equal(pillMatches.length, 10, 'Expected 10 static accord pills in #nf-sidebar-accords');
    for (const m of pillMatches) {
      assert.ok(contrastRatio(m[2], m[1]) >= 4.5, `Static pill ${m[2]} on ${m[1]} < 4.5:1`);
    }

    const cust = await server.createSessionClient('customer');
    const ordRes = await cust.post('/api/orders', {
      customerName: 'A11y Patron',
      phone: '01712345678',
      address: 'House 14, Road 45, Gulshan 2',
      city: 'Gulshan, Dhaka',
      zone: 'inside_dhaka',
      paymentMethod: 'cod',
      items: [{ id: 'NCU-0001', format: '100ml Full Flacon', qty: 1 }]
    });
    assert.equal(ordRes.status, 201);
    const revRes = await cust.post('/api/reviews', {
      productId: 'NCU-0001',
      authorName: 'A11y Patron',
      rating: 5,
      title: 'AA Contrast Check',
      body: 'Real verified review for light and dark badge contrast.'
    });
    assert.ok(revRes.status === 200 || revRes.status === 201);

    if (!browser?.available) {
      t.skip(browser?.reason || 'Headless browser unavailable');
      return;
    }
    const page = await browser.newPage();
    try {
      await openPdpReady(page, server.baseUrl, 'NCU-0001');
      await page.waitForSelector('.nf-review-item__badge', 5000);
      await page.click('#nf-pdp-wish-btn');

      const lightBadge = await page.evalJs(() => {
        const b = document.querySelector('.nf-review-item__badge');
        const st = getComputedStyle(b);
        return { fg: st.color, bg: st.backgroundColor };
      });
      const lightCompBg = compositeOver(lightBadge.bg, '#fbfaf6');
      assert.ok(contrastRatio(lightBadge.fg, lightCompBg) >= 4.5, `Light review badge contrast < 4.5: ${JSON.stringify(lightBadge)}`);

      await page.evalJs(() => document.documentElement.setAttribute('data-theme', 'dark'));
      const darkCheck = await page.evalJs(() => {
        const b = document.querySelector('.nf-review-item__badge');
        const w = document.querySelector('.nf-pdp-wish-btn.is-wished');
        const bs = getComputedStyle(b);
        const ws = getComputedStyle(w);
        return {
          badge: { fg: bs.color, bg: bs.backgroundColor },
          wish: { fg: ws.color, bg: ws.backgroundColor, border: ws.borderColor }
        };
      });
      const darkBadgeBg = compositeOver(darkCheck.badge.bg, '#17140f');
      assert.ok(contrastRatio(darkCheck.badge.fg, darkBadgeBg) >= 4.5, `Dark review badge contrast < 4.5`);
      assert.ok(contrastRatio(darkCheck.wish.fg, darkCheck.wish.bg) >= 4.5, `Dark wished btn text contrast < 4.5`);
    } finally {
      await page.close();
    }
  });

  it('[F17-T1-04] index.html contains zero #nf-structural-scaffolding and zero duplicate id="..." attributes', async () => {
    const res = await httpRequest(server.baseUrl, 'GET', '/');
    assert.equal(res.rawText.includes('nf-structural-scaffolding'), false, '#nf-structural-scaffolding must be removed');
    const dups = findDuplicateIds(res.rawText);
    assert.deepEqual(dups, [], `Duplicate IDs in index.html: ${JSON.stringify(dups)}`);
  });

  it('[F17-T1-05] Brand/Locale/Asset Hygiene: zero Nerfertum typos, zero Bespoke in explore.js/index.html, en-BD locale, art.js retained, dead aistudio assets absent', async () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const catalogJson = fs.readFileSync(path.join(ROOT, 'assets', 'publicCatalog.json'), 'utf8');
    const fragStats = fs.readFileSync(path.join(ROOT, 'src', 'data', 'fragranceStats.js'), 'utf8');
    const exploreCss = fs.readFileSync(path.join(ROOT, 'assets', 'explore.css'), 'utf8');
    const exploreJs = fs.readFileSync(path.join(ROOT, 'assets', 'explore.js'), 'utf8');
    const editorialJs = fs.readFileSync(path.join(ROOT, 'assets', 'editorial.js'), 'utf8');
    const sheetsJs = fs.readFileSync(path.join(ROOT, 'assets', 'sheets-manager.js'), 'utf8');

    assert.equal(/nerfertum/i.test(html), false, 'index.html must not contain Nerfertum');
    assert.equal(/nerfertum/i.test(catalogJson), false, 'publicCatalog.json must not contain Nerfertum');
    assert.equal(/nerfertum/i.test(fragStats), false, 'src/data/fragranceStats.js must not contain Nerfertum');
    assert.equal(/nerfertum/i.test(exploreCss), false, 'assets/explore.css must not contain Nerfertum');

    assert.equal(/bespoke/i.test(html), false, 'index.html must not contain Bespoke');
    assert.equal(/bespoke/i.test(exploreJs), false, 'explore.js must not contain Bespoke');

    assert.equal(/'en-IN'|'en-GB'/.test(exploreJs), false, 'explore.js must standardize on en-BD');
    assert.equal(/'en-IN'|'en-GB'/.test(sheetsJs), false, 'sheets-manager.js must standardize on en-BD');
    assert.match(exploreJs, /en-BD/);
    assert.match(exploreJs, /Asia\/Dhaka/);

    assert.equal(fs.existsSync(path.join(ROOT, 'assets', 'art.js')), true, 'assets/art.js must be retained');
    assert.equal(editorialJs.includes("from './art.js'"), false, 'editorial.js must not import art.js');
    assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets', 'aistudio', 'image_4fd03a0b.png')), false);
  });
});
