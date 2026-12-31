/**
 * NEFERTUM LUXURY COMMERCE — EXPLORE & PRODUCT DETAIL CONTROLLER
 * Modeled on Nf layout references & Fragrantica scent stats reference.
 * Hash router: #/explore, #/product/:id
 */

import { ACCORD_PALETTE, getAccessibleAccordStyle, hydrateCatalogData } from './fragranceStats.js';
import { toLocalWebpUrl, isExternalBottleUrl, resolveBottleImageUrl } from './editorial-logic.js';

let BOTTLE_IMAGES_MAP = (typeof window !== 'undefined' && window.__nefertumBottleImagesMap) || null;
function loadBottleImagesMap() {
  if (BOTTLE_IMAGES_MAP) return Promise.resolve(BOTTLE_IMAGES_MAP);
  if (!window.__nefertumBottleImagesPromise) {
    window.__nefertumBottleImagesPromise = (async () => {
      try {
        const res = await fetch('/assets/bottle-images.json');
        if (!res.ok) return null;
        const data = JSON.parse(await res.text());
        if (data && data.ids && typeof data.ids === 'object') {
          window.__nefertumBottleImagesMap = data;
          return data;
        }
      } catch (_) {}
      return null;
    })();
  }
  return window.__nefertumBottleImagesPromise.then(m => {
    if (m) BOTTLE_IMAGES_MAP = m;
    return m;
  });
}

function renderFlaconPictureHtml(srcUrl, fallbackUrl, { alt = '', className = '', loading = '', thumb = false } = {}) {
  const safeSrc = sanitizeImageUrl(srcUrl) || fallbackUrl;
  const fbWebp = toLocalWebpUrl(fallbackUrl, thumb ? { thumb: true } : undefined) || fallbackUrl;
  if (isExternalBottleUrl(safeSrc)) {
    const cls = [className, 'is-bottle-photo'].filter(Boolean).join(' ');
    const loadAttr = loading ? ` loading="${escapeHtml(loading)}"` : '';
    return `<img${cls ? ` class="${escapeHtml(cls)}"` : ''} src="${escapeHtml(safeSrc)}" alt="${escapeHtml(alt)}"${loadAttr} decoding="async" referrerpolicy="no-referrer" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.classList.remove('is-bottle-photo');this.src='${escapeHtml(fbWebp)}';}" />`;
  }
  const clsAttr = className ? ` class="${escapeHtml(className)}"` : '';
  const loadAttr = loading ? ` loading="${escapeHtml(loading)}"` : '';
  return `<picture><source type="image/webp" srcset="${escapeHtml(toLocalWebpUrl(safeSrc, thumb ? { thumb: true } : undefined))}" /><img${clsAttr} src="${escapeHtml(safeSrc)}" alt="${escapeHtml(alt)}"${loadAttr} decoding="async" /></picture>`;
}

function applyMainPdpImage(mainSourceEl, mainImgEl, srcUrl, fallbackUrl) {
  const safeSrc = sanitizeImageUrl(srcUrl) || fallbackUrl;
  const fbWebp = toLocalWebpUrl(fallbackUrl) || fallbackUrl;
  const ext = isExternalBottleUrl(safeSrc);
  if (mainSourceEl) {
    if (ext) {
      mainSourceEl.removeAttribute('srcset');
      mainSourceEl.removeAttribute('type');
    } else {
      mainSourceEl.setAttribute('type', 'image/webp');
      mainSourceEl.srcset = toLocalWebpUrl(safeSrc);
    }
  }
  if (mainImgEl) {
    delete mainImgEl.dataset.fb;
    mainImgEl.classList.toggle('is-bottle-photo', ext);
    mainImgEl.setAttribute('referrerpolicy', 'no-referrer');
    mainImgEl.onerror = ext ? function () {
      if (!this.dataset.fb) {
        this.dataset.fb = '1';
        this.classList.remove('is-bottle-photo');
        this.src = fbWebp;
      }
    } : null;
    mainImgEl.src = safeSrc;
  }
}

let CATALOG_DATA = {
  atelier: [],
  expressions: [],
  curated: [],
  vault: [],
  all: [],
  byId: new Map()
};

let CATALOG_VERSION = 0;
let CATALOG_ACCORDS_CACHE = null;
let LAST_SIDEBAR_ACCORDS_KEY = '';
let BRAND_RADIO_BY_LOWER = new Map();
let prevCheckedBrandRadio = null;
let LAST_FILTERED_CACHE = { key: '', items: null };
let WISHLIST_VERSION = 0;
let debouncedExploreSearchRender = null;

function debounce(fn, ms = 200) {
  let timer = null;
  const debounced = function(...args) {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args);
    }, ms);
  };
  debounced.cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return debounced;
}

function buildSearchHaystack(item) {
  if (!item) return '';
  const notes = `${item.stats?.pyramid?.top || ''}\n${item.stats?.pyramid?.heart || ''}\n${item.stats?.pyramid?.base || ''}`;
  const accords = (item.stats?.accords || []).map(a => a.name || '').join('\n');
  return [
    item.name || '',
    item.brand || '',
    item.inspiredBy || '',
    item.originTier || '',
    item.concentration || '',
    notes,
    accords
  ].join('\n').toLowerCase();
}

function getExploreRenderKey() {
  return [
    CATALOG_VERSION,
    EXPLORE_STATE.range,
    EXPLORE_STATE.onlyWishlist ? `1:${WISHLIST_VERSION}` : '0',
    EXPLORE_STATE.inspiredType,
    EXPLORE_STATE.gender,
    EXPLORE_STATE.originTier,
    EXPLORE_STATE.brand,
    EXPLORE_STATE.accord,
    EXPLORE_STATE.concentration,
    EXPLORE_STATE.pricingTier,
    EXPLORE_STATE.isSellFilterActive ? 1 : 0,
    EXPLORE_STATE.sellMin ?? '',
    EXPLORE_STATE.sellMax ?? '',
    EXPLORE_STATE.minPrice ?? '',
    EXPLORE_STATE.maxPrice ?? '',
    EXPLORE_STATE.availability,
    EXPLORE_STATE.searchQuery,
    EXPLORE_STATE.sort
  ].join('|');
}

const isVaultItem = item => Boolean(item && (item.decantPrices || item.sellPrices?.['6ml']));
const itemHasTester = item => Boolean(
  item && (item.hasTester || item.hasTesterAvailable || item.isTester || /tester/i.test(item.edition || ''))
);

let deactivateExploreA11y = null;
let deactivateSidebarA11y = null;
let deactivateFilterA11y = null;
let deactivatePdpA11y = null;
let deactivateWholesaleA11y = null;
let sidebarReturnFocusEl = null;
let filterReturnFocusEl = null;
let wholesaleReturnFocusEl = null;
let pendingFilterA11yRaf = 0;
let pendingWholesaleA11yRaf = 0;
let lastAccordOptionsCatalogRef = null;
let lastAccordOptionsCatalogLen = -1;
let lastBaseFiltered = { key: '', list: null };
let pdpSelectorCache = null;

function setElementInert(node, isInert) {
  if (!node) return;
  if (isInert) {
    if (!node.inert) node.inert = true;
    if (node.getAttribute('aria-hidden') !== 'true') node.setAttribute('aria-hidden', 'true');
  } else {
    if (node.inert) node.inert = false;
    if (node.hasAttribute('inert')) node.removeAttribute('inert');
    if (node.hasAttribute('aria-hidden')) node.removeAttribute('aria-hidden');
  }
}

function syncBackgroundInert() {
  const exploreEl = document.getElementById('nf-explore-overlay');
  const pdpEl = document.getElementById('nf-pdp-overlay');
  const sidebarEl = document.getElementById('nf-sidebar');
  const exploreActive = Boolean(exploreEl?.classList.contains('is-active'));
  const pdpActive = Boolean(pdpEl?.classList.contains('is-active'));
  const mobileSidebarOpen = Boolean(sidebarEl?.classList.contains('is-mobile-open'));
  const anyOverlayActive = exploreActive || pdpActive;

  const bgNodes = [
    document.getElementById('site-nav'),
    document.getElementById('main'),
    document.querySelector('body > footer.s-footer')
  ].filter(Boolean);
  for (const node of bgNodes) {
    setElementInert(node, anyOverlayActive);
  }
  if (exploreEl) {
    setElementInert(exploreEl, exploreActive && pdpActive);
    const topbar = exploreEl.querySelector('.nf-topbar');
    const mainArea = exploreEl.querySelector('.nf-main');
    setElementInert(topbar, mobileSidebarOpen);
    setElementInert(mainArea, mobileSidebarOpen);
  }
}

function pickFirstVisible(container, selectors = []) {
  if (!container) return null;
  for (const sel of selectors) {
    const nodes = container.querySelectorAll(sel);
    for (const el of nodes) {
      if (
        el &&
        typeof el.focus === 'function' &&
        !el.disabled &&
        !el.closest('[hidden], [inert]') &&
        window.getComputedStyle(el).display !== 'none' &&
        window.getComputedStyle(el).visibility !== 'hidden'
      ) {
        return el;
      }
    }
  }
  return null;
}

function isConciergePanelOpen() {
  const conciergePanel = document.getElementById('customer-concierge-panel');
  return Boolean(conciergePanel && (!conciergePanel.hidden || conciergePanel.classList.contains('is-open')));
}

function isWholesaleModalOpen() {
  const wsEl = document.getElementById('nf-wholesale-modal');
  return Boolean(wsEl && wsEl.style.display && wsEl.style.display !== 'none');
}

function isExploreTopmost() {
  const exploreEl = document.getElementById('nf-explore-overlay');
  if (!exploreEl || !exploreEl.classList.contains('is-active')) return false;
  if (document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')) return false;
  if (document.getElementById('nf-filter-drawer')?.classList.contains('is-open')) return false;
  if (document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open')) return false;
  if (isWholesaleModalOpen()) return false;
  if (document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')) return false;
  if (isConciergePanelOpen()) return false;
  return true;
}

function isPdpTopmost() {
  const pdpEl = document.getElementById('nf-pdp-overlay');
  if (!pdpEl || !pdpEl.classList.contains('is-active')) return false;
  if (isWholesaleModalOpen()) return false;
  if (document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')) return false;
  if (isConciergePanelOpen()) return false;
  return true;
}

let exploreOpenSeq = 0;

function ensureExploreCssReady() {
  if (document.documentElement.classList.contains('nf-explore-css-ready')) {
    return Promise.resolve();
  }
  if (typeof window.__ensureExploreCss === 'function') {
    return window.__ensureExploreCss();
  }
  return Promise.resolve();
}

function openExplore() {
  const exploreEl = document.getElementById('nf-explore-overlay');
  if (!exploreEl) return false;
  const seq = ++exploreOpenSeq;
  const activate = () => {
    if (seq !== exploreOpenSeq) return;
    if (!window.location.hash.startsWith('#/explore')) return;
    const wasActive = exploreEl.classList.contains('is-active');
    exploreEl.classList.add('is-active');
    ensureBrandFilterOptions();
    if (!wasActive && !deactivateExploreA11y && window.NefertumStore?.activateModalA11y) {
      deactivateExploreA11y = window.NefertumStore.activateModalA11y(exploreEl, {
        initialFocus: () => pickFirstVisible(exploreEl, ['.nf-back-btn', '#nf-search-input']),
        isTopmost: isExploreTopmost
      });
    }
    syncBackgroundInert();
    syncScrollLock();
  };
  if (document.documentElement.classList.contains('nf-explore-css-ready')) {
    const wasActive = exploreEl.classList.contains('is-active');
    activate();
    return wasActive;
  }
  ensureExploreCssReady().then(activate);
  return exploreEl.classList.contains('is-active');
}

function closeExplore({ restoreFocus = true } = {}) {
  exploreOpenSeq++;
  const sidebarEl = document.getElementById('nf-sidebar');
  if (sidebarEl?.classList.contains('is-mobile-open')) {
    sidebarEl.classList.remove('is-mobile-open');
    sidebarEl.removeAttribute('role');
    sidebarEl.removeAttribute('aria-modal');
    sidebarEl.removeAttribute('aria-label');
    document.getElementById('nf-sidebar-backdrop')?.classList.remove('is-visible');
    document.getElementById('nf-btn-open-sidebar')?.setAttribute('aria-expanded', 'false');
    if (deactivateSidebarA11y) {
      deactivateSidebarA11y({ restoreFocus: false });
      deactivateSidebarA11y = null;
    }
    sidebarReturnFocusEl = null;
  }
  const exploreEl = document.getElementById('nf-explore-overlay');
  const wasActive = Boolean(exploreEl?.classList.contains('is-active'));
  if (exploreEl) exploreEl.classList.remove('is-active');
  syncBackgroundInert();
  if (deactivateExploreA11y) {
    deactivateExploreA11y({ restoreFocus: restoreFocus && wasActive });
    deactivateExploreA11y = null;
  }
  syncScrollLock();
}

function syncScrollLock() {
  if (typeof window.NefertumStore?.syncScrollLock === 'function') {
    window.NefertumStore.syncScrollLock();
    return;
  }
  const wsModal = document.getElementById('nf-wholesale-modal');
  const wsOpen = Boolean(wsModal && wsModal.style.display && wsModal.style.display !== 'none');
  const locked = Boolean(
    document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open') ||
    document.getElementById('nf-explore-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-filter-drawer')?.classList.contains('is-open') ||
    wsOpen ||
    document.body.classList.contains('is-intro-locked')
  );
  const nextOverflow = locked ? 'hidden' : '';
  if (document.body.style.overflow !== nextOverflow) {
    document.body.style.overflow = nextOverflow;
  }
}

function deactivatePdpIfOpen() {
  if (deactivatePdpA11y) {
    deactivatePdpA11y({ restoreFocus: true });
    deactivatePdpA11y = null;
  }
}

let DEFAULT_CATALOG_ITEMS = [];
let ACTIVE_SHEET_SOURCE = null; // { title, tabTitle, mode, count, spreadsheetId, spreadsheetUrl }

// O(1) in-memory indices and caches for instant (<50ms) product navigation
const CATALOG_BY_FAMILY = new Map();
const REVIEWS_CACHE = new Map();
const REVIEWS_CACHE_MAX = 50;

function getCachedReviews(productId) {
  if (!REVIEWS_CACHE.has(productId)) return undefined;
  const cached = REVIEWS_CACHE.get(productId);
  REVIEWS_CACHE.delete(productId);
  REVIEWS_CACHE.set(productId, cached);
  return cached;
}

function setCachedReviews(productId, summary) {
  if (REVIEWS_CACHE.has(productId)) {
    REVIEWS_CACHE.delete(productId);
  }
  REVIEWS_CACHE.set(productId, summary);
  while (REVIEWS_CACHE.size > REVIEWS_CACHE_MAX) {
    const oldestKey = REVIEWS_CACHE.keys().next().value;
    REVIEWS_CACHE.delete(oldestKey);
  }
}

function clearPdpReviewsDom() {
  if (typeof window.__nfReviewsUnsub === 'function') {
    window.__nfReviewsUnsub();
    window.__nfReviewsUnsub = null;
  }
  const listEl = document.getElementById('nf-reviews-list');
  if (listEl) listEl.textContent = '';
}

export function showNfToast(msg) {
  if (window.NefertumStore?.showToast) {
    window.NefertumStore.showToast(msg);
    return;
  }
  let toastEl = document.getElementById('s-toast');
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.id = 's-toast';
    toastEl.className = 's-toast';
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  clearTimeout(toastEl._timer);
  toastEl._timer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 3200);
}

let EXPLORE_STATE = {
  range: 'all',
  gender: 'all',
  originTier: 'all',
  brand: 'all',
  accord: 'all',
  concentration: 'all',
  availability: 'all',
  inspiredType: 'all',
  searchQuery: '',
  sort: 'featured',
  pricingTier: 'starting', // 'starting' | '6ml' | '30ml' | '50ml' | '100ml' | 'bottle'
  sellMin: null,
  sellMax: 35000,
  isSellFilterActive: false,
  minPrice: 0,
  maxPrice: 35000,
  page: 1,
  pageSize: 36,
  wishlist: new Set(),
  activeBlendOils: [],
  onlyWishlist: false
};

// Current PDP state
let PDP_STATE = {
  product: null,
  activeVariant: null,
  format: 'bottle', // 'decant' | 'bottle' | 'tester' | 'miniature' | 'set' | 'custom_blend'
  size: '50ml',
  calculatedPrice: 0,
  regularPrice: null,
  activeImageIndex: 0
};

/**
 * Strict Bangladeshi Taka (৳) Formatter
 */
export function formatBDT(value, { perMl = false, fallback = 'Price TBA' } = {}) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || isNaN(num) || num <= 0) return fallback;

  if (perMl) {
    return `৳${num.toFixed(2)}/ml`;
  }
  return `৳${Math.round(num).toLocaleString('en-BD')}`;
}

function formatBdt(n) {
  return formatBDT(n, { fallback: 'Price on Request' });
}

function sanitizeImageUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/["'()\\<>\r\n\t\0]/.test(s)) return '';
  if (/^(?:\/(?!\/)|https?:\/\/)/i.test(s)) return s;
  return '';
}

function getMinPositiveDecantPrice(decantPrices) {
  if (!decantPrices || typeof decantPrices !== 'object') return null;
  const vals = Object.values(decantPrices).map(Number).filter(n => Number.isFinite(n) && n > 0);
  return vals.length > 0 ? Math.min(...vals) : null;
}

function getFirstPositiveDecant(decantPrices) {
  if (!decantPrices || typeof decantPrices !== 'object') return null;
  const preferred = ['10ml', '5ml', '8ml', '2ml'];
  for (const key of preferred) {
    const val = Number(decantPrices[key]);
    if (Number.isFinite(val) && val > 0) return { size: key, price: val };
  }
  for (const [key, raw] of Object.entries(decantPrices)) {
    const val = Number(raw);
    if (Number.isFinite(val) && val > 0) return { size: key, price: val };
  }
  return null;
}

function getItemEvaluatedSell(item, tier = 'starting') {
  if (!item) return null;
  if (tier === '6ml') {
    if (item.sellPrices?.['6ml']) return item.sellPrices['6ml'];
    if (item.bottleSizeMl === 6) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === '30ml') {
    if (item.sellPrices?.['30ml']) return item.sellPrices['30ml'];
    if (item.bottleSizeMl === 30) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === '50ml') {
    if (item.sellPrices?.['50ml']) return item.sellPrices['50ml'];
    if (item.bottleSizeMl === 50) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === '100ml') {
    if (item.sellPrices?.['100ml']) return item.sellPrices['100ml'];
    if (item.bottleSizeMl === 100) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === 'bottle') {
    if (item.range === 'curated') return item.priceOnRequest ? null : (item.sellPriceBdt ?? null);
    return item.sellPrices?.['100ml'] ?? item.sellPrices?.['50ml'] ?? null;
  }
  // 'starting' / default
  if (item.range === 'curated' && item.priceOnRequest) {
    return getMinPositiveDecantPrice(item.decantPrices);
  }
  return item.startingPrice ?? item.sellPriceBdt ?? item.sellPrices?.['6ml'] ?? null;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ============================================================================
// 1. DATA INITIALIZATION (Deferred until #/explore, search, filter, or PDP)
// ============================================================================
let brandFilterNeedsRender = true;

function isExploreOrFilterOpen() {
  return Boolean(
    document.getElementById('nf-explore-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-filter-drawer')?.classList.contains('is-open')
  );
}

function ensureBrandFilterOptions() {
  if (!brandFilterNeedsRender) return;
  if (!CATALOG_DATA.all.length) return;
  renderBrandFilterOptions();
  brandFilterNeedsRender = false;
}


let CATALOG_FULL_LOADED = false;
let CATALOG_INIT_PROMISE = null;
let PENDING_ROUTE_REFRESH = false;

async function initCatalogData({ skipRouteRefresh = false } = {}) {
  if (CATALOG_FULL_LOADED && CATALOG_DATA.all.length > 0) return CATALOG_DATA.all;
  if (!skipRouteRefresh) PENDING_ROUTE_REFRESH = true;
  if (CATALOG_INIT_PROMISE) return CATALOG_INIT_PROMISE;

  CATALOG_INIT_PROMISE = (async () => {
    let loadedFull = false;
    try {
      if (!window.__nefertumCatalogPromise) {
        window.__nefertumCatalogPromise = (async () => {
          const res = await fetch('/api/catalog?limit=3000');
          if (res.ok) {
            const data = JSON.parse(await res.text());
            if (data.ok && Array.isArray(data.items) && data.items.length > 0) {
              return data.items;
            }
          }
          return null;
        })();
      }
      const [items] = await Promise.all([window.__nefertumCatalogPromise, loadBottleImagesMap()]);
      if (Array.isArray(items) && items.length > 0) {
        loadedFull = true;
        CATALOG_FULL_LOADED = true;
        const doRefresh = PENDING_ROUTE_REFRESH;
        PENDING_ROUTE_REFRESH = false;
        populateCatalogs(items, { skipRouteRefresh: !doRefresh });
        return CATALOG_DATA.all;
      } else {
        window.__nefertumCatalogPromise = null;
      }
    } catch (_) {
      window.__nefertumCatalogPromise = null;
    }

    // Fallback 1: Try relative path to static publicCatalog.json
    try {
      const res = await fetch('./assets/publicCatalog.json');
      if (res.ok) {
        const data = hydrateCatalogData(JSON.parse(await res.text()))
        const all = [
          ...(data.atelier || []),
          ...(data.expressions || []),
          ...(data.curated || [])
        ];
        if (all.length > 0) {
          loadedFull = true;
          CATALOG_FULL_LOADED = true;
          const doRefresh = PENDING_ROUTE_REFRESH;
          PENDING_ROUTE_REFRESH = false;
          populateCatalogs(all, { skipRouteRefresh: !doRefresh });
          return CATALOG_DATA.all;
        }
      }
    } catch (_) {}

    // Fallback 2: Try root-relative path to static publicCatalog.json
    try {
      const res = await fetch('/assets/publicCatalog.json');
      if (res.ok) {
        const data = hydrateCatalogData(JSON.parse(await res.text()))
        const all = [
          ...(data.atelier || []),
          ...(data.expressions || []),
          ...(data.curated || [])
        ];
        if (all.length > 0) {
          loadedFull = true;
          CATALOG_FULL_LOADED = true;
          const doRefresh = PENDING_ROUTE_REFRESH;
          PENDING_ROUTE_REFRESH = false;
          populateCatalogs(all, { skipRouteRefresh: !doRefresh });
          return CATALOG_DATA.all;
        }
      }
    } catch (_) {}

    // Fallback 3: Fallback to showcase catalog from art.js (ensures never empty even on file://)
    try {
      const { FRAGRANCES } = await import('./art.js');
      if (FRAGRANCES && Object.keys(FRAGRANCES).length > 0) {
        const items = Object.values(FRAGRANCES).map(f => ({
          id: f.id,
          name: f.name,
          rawName: f.name,
          brand: f.house || 'Nefertum House',
          range: f.range === 'inspired' ? 'expressions' : (f.brandTier === 'curated' ? 'curated' : 'atelier'),
          rangeLabel: f.rangeLabel || f.sub,
          gender: f.gender || 'Unisex',
          concentration: f.concentration || 'Extrait de Parfum (30%)',
          startingPrice: f.prices?.sample || f.prices?.decant5 || f.prices?.bottle || 200,
          sellPrices: {
            '6ml': f.prices?.sample || 250,
            '30ml': f.prices?.flacon30 || 600,
            '50ml': f.prices?.bottle || f.prices?.flacon50 || 900,
            '100ml': Math.round((f.prices?.bottle || 900) * 1.8)
          },
          decants: f.prices?.decant ? { '5ml': f.prices.decant5 || 400, '10ml': f.prices.decant || 750 } : null,
          stats: {
            accords: f.accord ? f.accord.split('&').map((a, i) => ({ name: a.trim().toLowerCase(), weight: 100 - i * 20, color: f.color || '#8c6239', textColor: '#ffffff' })) : [],
            pyramid: { top: f.top, heart: f.heart, base: f.base },
            metrics: { longevity: { rating: f.longevity || '14+ Hours', score: 88 }, sillage: { rating: f.sillage || 'Enveloping', score: 85 }, season: f.season || 'All Season', dayNight: 'Day & Night', rating: 4.8 }
          }
        }));
        const doRefresh = PENDING_ROUTE_REFRESH;
        PENDING_ROUTE_REFRESH = false;
        populateCatalogs(items, { skipRouteRefresh: !doRefresh });
      }
    } catch (e) {
      console.error('All catalog fallbacks failed:', e);
    }

    if (!loadedFull) {
      PENDING_ROUTE_REFRESH = false;
    }
    return CATALOG_DATA.all;
  })().finally(() => {
    if (!CATALOG_FULL_LOADED) {
      CATALOG_INIT_PROMISE = null;
    }
  });

  return CATALOG_INIT_PROMISE;
}

function renderSheetsSourceBanner() {
  const banner = document.getElementById('nf-sheets-source-banner');
  if (!banner) return;
  if (!ACTIVE_SHEET_SOURCE) {
    banner.style.display = 'none';
    banner.innerHTML = '';
    return;
  }
  const modeLabel = ACTIVE_SHEET_SOURCE.mode === 'merge' ? 'Merged with Default' : 'Live Sheet Replace';
  banner.style.display = 'flex';
  banner.innerHTML = `
    <div>
      <strong>Google Sheets Active:</strong>
      <span>${escapeHtml(ACTIVE_SHEET_SOURCE.title || 'Spreadsheet')}</span>
      <span class="s-mono" style="opacity:0.8"> · Tab "${escapeHtml(ACTIVE_SHEET_SOURCE.tabTitle || 'Sheet')}" · ${ACTIVE_SHEET_SOURCE.count} perfumes (${modeLabel})</span>
    </div>
    <div class="s-sheets-banner__actions">
      <button type="button" class="nf-btn-reset" id="nf-banner-manage-sheet" style="height:32px;padding:0 12px;font-size:12px">Manage Sheet</button>
      <button type="button" class="nf-btn-apply" id="nf-banner-restore-default" style="height:32px;padding:0 12px;font-size:12px">Restore Default</button>
    </div>
  `;
  document.getElementById('nf-banner-manage-sheet')?.addEventListener('click', () => {
    window.NefertumStore?.openSheetsManager?.();
  });
  document.getElementById('nf-banner-restore-default')?.addEventListener('click', () => {
    window.NefertumExploreCatalog?.resetDefault?.();
  });
}

function populateCatalogs(items, { isDefault = true, skipRouteRefresh = false } = {}) {
  if (isDefault && (!DEFAULT_CATALOG_ITEMS.length || !ACTIVE_SHEET_SOURCE)) {
    DEFAULT_CATALOG_ITEMS = [...items];
  }

  CATALOG_DATA.all = items;
  CATALOG_DATA.atelier = items.filter(i => i.range === 'atelier');
  CATALOG_DATA.expressions = items.filter(i => i.range === 'expressions');
  CATALOG_DATA.curated = items.filter(i => i.range === 'curated');
  CATALOG_DATA.vault = items.filter(isVaultItem);

  CATALOG_VERSION++;
  CATALOG_ACCORDS_CACHE = null;
  LAST_SIDEBAR_ACCORDS_KEY = '';
  LAST_FILTERED_CACHE = { key: '', items: null };
  prevCheckedBrandRadio = null;

  CATALOG_DATA.byId.clear();
  CATALOG_BY_FAMILY.clear();
  for (const item of items) {
    item._searchHaystack = buildSearchHaystack(item);
    CATALOG_DATA.byId.set(item.id, item);

    // O(1) Pre-indexing by olfactory family for instant recommendation lookups
    const fam = item.family || 'Woody';
    if (!CATALOG_BY_FAMILY.has(fam)) {
      CATALOG_BY_FAMILY.set(fam, []);
    }
    CATALOG_BY_FAMILY.get(fam).push(item);
  }

  // Update tab counts
  const countAll = document.getElementById('nf-count-all');
  const countExp = document.getElementById('nf-count-expressions');
  const countAt = document.getElementById('nf-count-atelier');
  const countCu = document.getElementById('nf-count-curated');
  const countVault = document.getElementById('nf-count-vault');
  if (countAll) countAll.textContent = `(${CATALOG_DATA.all.length.toLocaleString('en-BD')})`;
  if (countExp) countExp.textContent = `(${CATALOG_DATA.expressions.length.toLocaleString('en-BD')})`;
  if (countAt) countAt.textContent = `(${CATALOG_DATA.atelier.length.toLocaleString('en-BD')})`;
  if (countCu) countCu.textContent = `(${CATALOG_DATA.curated.length.toLocaleString('en-BD')})`;
  if (countVault) countVault.textContent = `(${CATALOG_DATA.vault.length.toLocaleString('en-BD')})`;

  // Defer heavy ~1,575-node brand radio list until Explore or Filter Drawer opens
  brandFilterNeedsRender = true;
  if (isExploreOrFilterOpen()) {
    ensureBrandFilterOptions();
  }
  renderSidebarAccords();
  renderAccordFilterOptions();
  renderSheetsSourceBanner();
  updateWishlistCount();

  // Re-run router so any deep link or initial route immediately populates
  if (!skipRouteRefresh) {
    handleRoute();
  }
}

function applyExternalCatalogItems(items, { mode = 'replace', title = 'Google Sheet', tabTitle = '', spreadsheetId = '', spreadsheetUrl = '' } = {}) {
  if (!Array.isArray(items) || items.length === 0) return;
  let nextList;
  if (mode === 'merge') {
    const byId = new Map(DEFAULT_CATALOG_ITEMS.map(item => [item.id, item]));
    const extIds = new Set();
    for (const item of items) {
      byId.set(item.id, item);
      extIds.add(item.id);
    }
    nextList = [...items];
    for (const item of byId.values()) {
      if (!extIds.has(item.id)) nextList.push(item);
    }
  } else {
    nextList = [...items];
  }
  ACTIVE_SHEET_SOURCE = {
    mode,
    title,
    tabTitle,
    spreadsheetId,
    spreadsheetUrl,
    count: items.length
  };
  EXPLORE_STATE.page = 1;
  populateCatalogs(nextList, { isDefault: false });
  renderExploreView();
  window.dispatchEvent(new CustomEvent('nefertum:catalog-override', {
    detail: { items: nextList, source: ACTIVE_SHEET_SOURCE }
  }));
}

function resetExternalCatalog() {
  ACTIVE_SHEET_SOURCE = null;
  EXPLORE_STATE.page = 1;
  if (DEFAULT_CATALOG_ITEMS.length > 0) {
    populateCatalogs([...DEFAULT_CATALOG_ITEMS], { isDefault: true });
    renderExploreView();
    window.dispatchEvent(new CustomEvent('nefertum:catalog-override', {
      detail: { items: [...DEFAULT_CATALOG_ITEMS], source: null }
    }));
    showNfToast('Restored default NEFERTUM perfume catalog.');
  } else {
    initCatalogData();
  }
}

window.NefertumExploreCatalog = {
  getAllItems: () => [...CATALOG_DATA.all],
  getDefaultItems: () => [...DEFAULT_CATALOG_ITEMS],
  getActiveSheetSource: () => ACTIVE_SHEET_SOURCE,
  applyItems: applyExternalCatalogItems,
  resetDefault: resetExternalCatalog
};

function loadWishlist() {
  try {
    const saved = JSON.parse(localStorage.getItem('nefertum:wishlist') || '[]');
    EXPLORE_STATE.wishlist = new Set(saved);
  } catch (_) {
    EXPLORE_STATE.wishlist = new Set();
  }
  updateWishlistCount();
}

function updateWishlistCount() {
  const el = document.getElementById('nf-sidebar-wish-count');
  if (el) el.textContent = `(${EXPLORE_STATE.wishlist.size})`;
}

function triggerWishSpark(btn) {
  if (!btn) return;
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rect = prefersReduced ? null : btn.getBoundingClientRect();

  btn.classList.remove('nf-wish-bump');
  if (btn._nfBumpTimer) clearTimeout(btn._nfBumpTimer);
  requestAnimationFrame(() => {
    btn.classList.add('nf-wish-bump');
    btn._nfBumpTimer = setTimeout(() => {
      btn.classList.remove('nf-wish-bump');
      btn._nfBumpTimer = null;
    }, 400);
  });

  if (prefersReduced || !rect) return;

  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const numDots = 6;
  const distance = 22;
  const frag = document.createDocumentFragment();
  const dots = [];

  for (let i = 0; i < numDots; i++) {
    const dot = document.createElement('i');
    dot.className = 'nf-spark-dot';
    dot.style.left = `${centerX}px`;
    dot.style.top = `${centerY}px`;
    frag.appendChild(dot);

    const angle = (i / numDots) * Math.PI * 2 - Math.PI / 2;
    dots.push({
      el: dot,
      destX: Math.cos(angle) * distance,
      destY: Math.sin(angle) * distance
    });
  }

  document.body.appendChild(frag);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      for (let i = 0; i < dots.length; i++) {
        const { el, destX, destY } = dots[i];
        el.style.transform = `translate(calc(-50% + ${destX}px), calc(-50% + ${destY}px)) scale(0.2)`;
        el.style.opacity = '0';
      }
      setTimeout(() => {
        for (let i = 0; i < dots.length; i++) {
          dots[i].el.remove();
        }
      }, 550);
    });
  });
}

function updateWishlistButtonEl(btn, isWished) {
  const glyph = isWished ? '♥' : '♡';
  const pressed = isWished ? 'true' : 'false';
  btn.classList.toggle('is-wished', isWished);
  if (btn.textContent !== glyph) btn.textContent = glyph;
  if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
}

function updateWishlistButtonsForId(id, fallbackBtn) {
  const isWished = EXPLORE_STATE.wishlist.has(id);
  const safeId = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function')
    ? CSS.escape(id)
    : String(id).replace(/["\\]/g, '\\$&');
  document.querySelectorAll(`[data-wish-id="${safeId}"]`).forEach(btn => {
    updateWishlistButtonEl(btn, isWished);
  });

  const pdpWishBtn = document.getElementById('nf-pdp-wish-btn');
  if (pdpWishBtn && PDP_STATE.product && PDP_STATE.product.id === id) {
    updateWishlistButtonEl(pdpWishBtn, isWished);
  }
  if (fallbackBtn && fallbackBtn !== pdpWishBtn && !fallbackBtn.hasAttribute('data-wish-id')) {
    updateWishlistButtonEl(fallbackBtn, isWished);
  }
}

function toggleWishlist(id, btn) {
  const isSaved = EXPLORE_STATE.wishlist.has(id);
  if (isSaved) {
    EXPLORE_STATE.wishlist.delete(id);
    WISHLIST_VERSION++;
    if (window.NefertumStore?.showToast) window.NefertumStore.showToast('Removed from saved wishlist');
    if (window.NefertumFirebase?.getCurrentPatron?.()) {
      window.NefertumFirebase.deleteWishlistItem?.(id)?.catch?.(() => {});
    }
  } else {
    EXPLORE_STATE.wishlist.add(id);
    WISHLIST_VERSION++;
    if (window.NefertumStore?.showToast) window.NefertumStore.showToast('Saved to your olfactory wishlist ♡');
    if (window.NefertumFirebase?.getCurrentPatron?.()) {
      const found = CATALOG_DATA.byId.get(id) || PDP_STATE.product;
      window.NefertumFirebase.saveWishlistItem?.({
        id,
        name: found?.name || id,
        brand: found?.brand || 'Nefertum',
        range: found?.range || 'curated',
        price: Number(found?.startingPrice || found?.price || 0),
        image: found?.image || ''
      })?.catch?.(() => {});
    }
  }
  if (btn) {
    triggerWishSpark(btn);
  }
  try {
    localStorage.setItem('nefertum:wishlist', JSON.stringify(Array.from(EXPLORE_STATE.wishlist)));
  } catch (_) {}
  updateWishlistButtonsForId(id, btn);
  updateWishlistCount();
}

function updateWishlistButtons() {
  document.querySelectorAll('[data-wish-id]').forEach(btn => {
    const id = btn.getAttribute('data-wish-id');
    updateWishlistButtonEl(btn, EXPLORE_STATE.wishlist.has(id));
  });

  const pdpWishBtn = document.getElementById('nf-pdp-wish-btn');
  if (pdpWishBtn && PDP_STATE.product) {
    updateWishlistButtonEl(pdpWishBtn, EXPLORE_STATE.wishlist.has(PDP_STATE.product.id));
  }
}

// ============================================================================
// 2. HASH ROUTER
// ============================================================================
function handleRoute() {
  debouncedExploreSearchRender?.cancel();
  closeQsizePop();
  const hash = window.location.hash || '';
  updateNfBagBadge();
  const exploreEl = document.getElementById('nf-explore-overlay');
  const pdpEl = document.getElementById('nf-pdp-overlay');

  if (hash.startsWith('#/product/')) {
    const rawId = hash.slice('#/product/'.length).split('?')[0];
    let id = rawId;
    try {
      id = decodeURIComponent(rawId);
    } catch (_) {}
    openPDP(id);
    // Keep explore active underneath so closing PDP returns instantly to exact scroll position
  } else if (hash.startsWith('#/explore')) {
    parseExploreParamsFromHash();
    if (pdpEl && pdpEl.classList.contains('is-active')) {
      pdpEl.classList.remove('is-active');
      clearPdpReviewsDom();
      syncBackgroundInert();
      deactivatePdpIfOpen();
    }
    if (exploreEl) {
      openExplore();
      if (!CATALOG_DATA.all.length) {
        const gridEl = document.getElementById('nf-grid');
        if (gridEl && !gridEl.children.length) {
          gridEl.innerHTML = '<div style="grid-column:1/-1;padding:48px 20px;text-align:center;color:var(--muted);font-size:14px" role="status" aria-live="polite">Loading full NEFERTUM catalog…</div>';
        }
        initCatalogData().then(() => {
          if (window.location.hash.startsWith('#/explore')) {
            renderExploreView();
          }
        });
      } else {
        renderExploreView();
      }
    }
  } else {
    // Normal storefront
    if (pdpEl && pdpEl.classList.contains('is-active')) {
      pdpEl.classList.remove('is-active');
      clearPdpReviewsDom();
      syncBackgroundInert();
      deactivatePdpIfOpen();
    }
    closeExplore({ restoreFocus: true });
  }
}

function resolveCanonicalBrandParam(rawBrand) {
  const trimmed = String(rawBrand || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return 'all';
  const lower = trimmed.toLowerCase();
  for (const item of CATALOG_DATA.all) {
    if (item.brand && item.brand.toLowerCase() === lower) return item.brand;
    if (item.inspiredBy && item.inspiredBy.toLowerCase() === lower) return item.inspiredBy;
  }
  return trimmed;
}

function parseExploreParamsFromHash() {
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex !== -1) {
    const params = new URLSearchParams(hash.slice(qIndex));
    EXPLORE_STATE.range = params.get('range') || 'all';
    EXPLORE_STATE.accord = params.get('accord') || 'all';
    EXPLORE_STATE.brand = resolveCanonicalBrandParam(params.get('brand') || 'all');
    EXPLORE_STATE.searchQuery = params.get('search') || '';
    EXPLORE_STATE.sort = params.get('sort') || 'featured';
    EXPLORE_STATE.gender = params.get('gender') || 'all';
    EXPLORE_STATE.onlyWishlist = params.get('wishlist') === '1';
    EXPLORE_STATE.inspiredType = params.get('inspiredType') || params.get('inspired') || 'all';
    EXPLORE_STATE.page = 1;
  } else {
    EXPLORE_STATE.range = 'all';
    EXPLORE_STATE.accord = 'all';
    EXPLORE_STATE.brand = 'all';
    EXPLORE_STATE.searchQuery = '';
    EXPLORE_STATE.sort = 'featured';
    EXPLORE_STATE.gender = 'all';
    EXPLORE_STATE.onlyWishlist = false;
    EXPLORE_STATE.inspiredType = 'all';
    EXPLORE_STATE.page = 1;
  }
}

// ============================================================================
// 3. EXPLORE FILTERING & RENDERING
// ============================================================================
function getExploreBaseFilterKey() {
  const wishKey = EXPLORE_STATE.onlyWishlist
    ? Array.from(EXPLORE_STATE.wishlist).join(',')
    : '';
  return [
    CATALOG_DATA.all.length,
    EXPLORE_STATE.range,
    EXPLORE_STATE.onlyWishlist ? `1:${wishKey}` : '0',
    EXPLORE_STATE.inspiredType,
    EXPLORE_STATE.gender,
    EXPLORE_STATE.originTier,
    EXPLORE_STATE.brand,
    EXPLORE_STATE.accord,
    EXPLORE_STATE.concentration,
    EXPLORE_STATE.pricingTier || 'starting',
    EXPLORE_STATE.isSellFilterActive ? 1 : 0,
    EXPLORE_STATE.sellMin ?? '',
    EXPLORE_STATE.sellMax ?? '',
    EXPLORE_STATE.minPrice ?? '',
    EXPLORE_STATE.maxPrice ?? '',
    EXPLORE_STATE.availability,
    EXPLORE_STATE.searchQuery
  ].join('|');
}

function getFilteredProducts() {
  const pTier = EXPLORE_STATE.pricingTier || 'starting';
  const baseKey = getExploreBaseFilterKey();
  let list;
  if (lastBaseFiltered.key === baseKey && lastBaseFiltered.catalogRef === CATALOG_DATA.all && lastBaseFiltered.list) {
    list = lastBaseFiltered.list;
  } else {
    list = CATALOG_DATA.all;

    // Range
    if (EXPLORE_STATE.range === 'expressions') list = CATALOG_DATA.expressions;
    else if (EXPLORE_STATE.range === 'atelier') list = CATALOG_DATA.atelier;
    else if (EXPLORE_STATE.range === 'curated') list = CATALOG_DATA.curated;
    else if (EXPLORE_STATE.range === 'vault') list = CATALOG_DATA.vault;

    // Wishlist only filter
    if (EXPLORE_STATE.onlyWishlist) {
      list = list.filter(i => EXPLORE_STATE.wishlist.has(i.id));
    }

    // Inspiration & Provenance Filter
    if (EXPLORE_STATE.inspiredType && EXPLORE_STATE.inspiredType !== 'all') {
      const it = EXPLORE_STATE.inspiredType.toLowerCase();
      if (it === 'inspired_all' || it === 'yes' || it === 'true') {
        list = list.filter(i => Boolean(i.isInspired));
      } else if (it === 'none' || it === 'no' || it === 'false') {
        list = list.filter(i => !i.isInspired || i.inspiredType === 'none');
      } else {
        list = list.filter(i => (i.inspiredType || 'none').toLowerCase() === it);
      }
    }

    // Gender
    if (EXPLORE_STATE.gender !== 'all') {
      list = list.filter(i => (i.gender || 'unisex').toLowerCase() === EXPLORE_STATE.gender.toLowerCase());
    }

    // Origin Tier
    if (EXPLORE_STATE.originTier !== 'all') {
      list = list.filter(i => (i.originTier || '').toLowerCase().includes(EXPLORE_STATE.originTier.toLowerCase()));
    }

    // Brand
    if (EXPLORE_STATE.brand !== 'all') {
      const b = EXPLORE_STATE.brand.toLowerCase();
      list = list.filter(i => (i.brand || '').toLowerCase() === b || (i.inspiredBy || '').toLowerCase() === b);
    }

    // Main Accord
    if (EXPLORE_STATE.accord !== 'all') {
      const acc = EXPLORE_STATE.accord.toLowerCase();
      list = list.filter(i => {
        const accords = i.stats?.accords || [];
        return accords.some(a => a.name.toLowerCase() === acc);
      });
    }

    // Concentration
    if (EXPLORE_STATE.concentration !== 'all') {
      const conc = EXPLORE_STATE.concentration.toLowerCase();
      list = list.filter(i => (i.concentration || '').toLowerCase().includes(conc));
    }

    // Retail Price Filter (AND logic)
    if (EXPLORE_STATE.isSellFilterActive || (EXPLORE_STATE.maxPrice && EXPLORE_STATE.maxPrice < 35000)) {
      const sMin = EXPLORE_STATE.sellMin !== null ? EXPLORE_STATE.sellMin : (EXPLORE_STATE.minPrice || null);
      const sMax = EXPLORE_STATE.sellMax !== null ? EXPLORE_STATE.sellMax : (EXPLORE_STATE.maxPrice || null);
      list = list.filter(i => {
        const s = getItemEvaluatedSell(i, pTier);
        if (s === null || !Number.isFinite(s)) return false;
        if (sMin !== null && s < sMin) return false;
        if (sMax !== null && s > sMax) return false;
        return true;
      });
    }

    // Availability
    if (EXPLORE_STATE.availability === 'decant') {
      list = list.filter(i => i.decantPrices !== null && i.decantPrices !== undefined);
    } else if (EXPLORE_STATE.availability === 'tester') {
      list = list.filter(itemHasTester);
    } else if (EXPLORE_STATE.availability === 'bottle') {
      list = list.filter(i => i.sellPriceBdt !== null || (i.sellPrices && i.sellPrices['50ml']));
    }

    // Search Query
    if (EXPLORE_STATE.searchQuery.trim()) {
      const q = EXPLORE_STATE.searchQuery.toLowerCase().trim();
      list = list.filter(i => {
        const name = (i.name || '').toLowerCase();
        const brand = (i.brand || '').toLowerCase();
        const inspired = (i.inspiredBy || '').toLowerCase();
        const tier = (i.originTier || '').toLowerCase();
        const conc = (i.concentration || '').toLowerCase();
        const notes = `${i.stats?.pyramid?.top || ''} ${i.stats?.pyramid?.heart || ''} ${i.stats?.pyramid?.base || ''}`.toLowerCase();
        const accords = (i.stats?.accords || []).map(a => a.name.toLowerCase()).join(' ');
        return name.includes(q) || brand.includes(q) || inspired.includes(q) || tier.includes(q) || conc.includes(q) || notes.includes(q) || accords.includes(q);
      });
    }

    lastBaseFiltered = { key: baseKey, catalogRef: CATALOG_DATA.all, list };
  }

  // Availability
  if (EXPLORE_STATE.availability === 'decant') {
    list = list.filter(i => i.decantPrices !== null && i.decantPrices !== undefined);
  } else if (EXPLORE_STATE.availability === 'tester') {
    list = list.filter(itemHasTester);
  } else if (EXPLORE_STATE.availability === 'bottle') {
    list = list.filter(i => i.sellPriceBdt !== null || (i.sellPrices && i.sellPrices['50ml']));
  }

  // Search Query (uses precomputed lowercase haystack)
  if (EXPLORE_STATE.searchQuery.trim()) {
    const q = EXPLORE_STATE.searchQuery.toLowerCase().trim();
    list = list.filter(i => {
      const hay = i._searchHaystack ?? (i._searchHaystack = buildSearchHaystack(i));
      return hay.includes(q);
    });
  }

  // Sorting
    // Sorting (Schwartzian transform avoids O(N log N) price/key recomputation)

  const rawSort = String(EXPLORE_STATE.sort || 'featured').replace(/_/g, '-');
  const sortKey = rawSort === 'alpha' ? 'name-asc' : rawSort;
  if (sortKey === 'price-asc' || sortKey === 'price-desc') {
    const dir = sortKey === 'price-asc' ? 1 : -1;
    const decorated = list.map(item => ({
      item,
      k: getItemEvaluatedSell(item, pTier) || item.startingPrice || 0
    }));
    decorated.sort((a, b) => (a.k - b.k) * dir);
    return decorated.map(d => d.item);
  }
  if (sortKey === 'name-asc') {
    const decorated = list.map(item => ({
      item,
      k: (item.name || item.id || '').toLowerCase()
    }));
    decorated.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
    return decorated.map(d => d.item);
  }
  const sorted = [...list];
  if (sortKey === 'rating') {
    sorted.sort((a, b) => (b.stats?.metrics?.rating || 4.5) - (a.stats?.metrics?.rating || 4.5));
  } else if (sortKey === 'newest') {
    sorted.sort((a, b) => (b.sl || 0) - (a.sl || 0));
  } else if (sortKey === 'popular') {
    sorted.sort((a, b) => (b.stats?.metrics?.reviewsCount || 0) - (a.stats?.metrics?.reviewsCount || 0));
  }

  return sorted;
}

function renderExploreResultsOnly({ updateMeta = false } = {}) {
  const renderKey = getExploreRenderKey();
  const products = (LAST_FILTERED_CACHE.key === renderKey && LAST_FILTERED_CACHE.items)
    ? LAST_FILTERED_CACHE.items
    : (LAST_FILTERED_CACHE = { key: renderKey, items: getFilteredProducts() }).items;
  const total = products.length;
  const pageLimit = EXPLORE_STATE.page * EXPLORE_STATE.pageSize;
  const pageItems = products.slice(0, pageLimit);

  if (updateMeta) {
    const resultsCountEl = document.getElementById('nf-results-count');
    if (resultsCountEl) {
      resultsCountEl.textContent = `${total.toLocaleString('en-BD')} flacons available`;
    }
    renderActiveFilterTags();
  }

  const gridEl = document.getElementById('nf-grid');
  if (gridEl && pageItems.length > 0) {
    gridEl.innerHTML = pageItems.map(renderProductCard).join('');
  } else {
    renderExploreView();
    return;
  }

  const loadMoreBtn = document.getElementById('nf-load-btn');
  if (loadMoreBtn) {
    const nextDisplay = pageLimit < total ? 'inline-flex' : 'none';
    if (loadMoreBtn.style.display !== nextDisplay) loadMoreBtn.style.display = nextDisplay;
  }
}

function renderExploreView({ appendFrom = null } = {}) {
  const renderKey = getExploreRenderKey();
  const products = (LAST_FILTERED_CACHE.key === renderKey && LAST_FILTERED_CACHE.items)
    ? LAST_FILTERED_CACHE.items
    : (LAST_FILTERED_CACHE = { key: renderKey, items: getFilteredProducts() }).items;

  const total = products.length;
  const pageLimit = EXPLORE_STATE.page * EXPLORE_STATE.pageSize;
  const gridEl = document.getElementById('nf-grid');
  const loadMoreBtn = document.getElementById('nf-load-btn');

  // Incremental "Load More" append: render ONLY newly visible slice
  if (
    appendFrom !== null &&
    gridEl &&
    gridEl.dataset.nfRenderKey === renderKey &&
    gridEl.childElementCount === appendFrom &&
    appendFrom > 0 &&
    appendFrom < pageLimit
  ) {
    const nextSlice = products.slice(appendFrom, pageLimit);
    if (nextSlice.length > 0) {
      gridEl.insertAdjacentHTML('beforeend', nextSlice.map(renderProductCard).join(''));
    }
    if (loadMoreBtn) {
      loadMoreBtn.style.display = pageLimit < total ? 'inline-flex' : 'none';
    }
    return;
  }

  // Active range tab styling
  document.querySelectorAll('.nf-range-tab').forEach(tab => {
    const r = tab.getAttribute('data-range');
    tab.classList.toggle('is-active', r === EXPLORE_STATE.range && !EXPLORE_STATE.onlyWishlist);
  });

  // Active gender pills styling & ARIA state across topbar and mobile sidebar
  document.querySelectorAll('.nf-gender-pill').forEach(pill => {
    const g = pill.getAttribute('data-gender');
    const active = g === EXPLORE_STATE.gender;
    pill.classList.toggle('is-active', active);
    pill.setAttribute('aria-checked', active ? 'true' : 'false');
  });

  // Results count
  const resultsCountEl = document.getElementById('nf-results-count');
  if (resultsCountEl) {
    resultsCountEl.textContent = `${total.toLocaleString('en-BD')} flacons available`;
  }

  // Active filter tags
  renderActiveFilterTags();
  renderSidebarAccords();
  const targetBrandLower = (EXPLORE_STATE.brand || 'all').toLowerCase();
  const targetBrandRadio = targetBrandLower !== 'all' ? (BRAND_RADIO_BY_LOWER.get(targetBrandLower) || null) : null;
  if (prevCheckedBrandRadio && prevCheckedBrandRadio !== targetBrandRadio) {
    prevCheckedBrandRadio.checked = false;
    prevCheckedBrandRadio = null;
  }
  if (targetBrandRadio) {
    if (!targetBrandRadio.checked) targetBrandRadio.checked = true;
    prevCheckedBrandRadio = targetBrandRadio;
  }
  const searchInputEl = document.getElementById('nf-search-input');
  if (searchInputEl && searchInputEl.value !== (EXPLORE_STATE.searchQuery || '')) {
    searchInputEl.value = EXPLORE_STATE.searchQuery || '';
  }
  const searchClearEl = document.getElementById('nf-search-clear');
  if (searchClearEl) {
    searchClearEl.classList.toggle('is-visible', Boolean(EXPLORE_STATE.searchQuery));
  }
  const accordSelect = document.getElementById('nf-filter-accord');
  if (accordSelect) {
    const targetVal = (EXPLORE_STATE.accord || 'all').toLowerCase();
    for (let i = 0; i < accordSelect.options.length; i++) {
      if (accordSelect.options[i].value.toLowerCase() === targetVal) {
        accordSelect.selectedIndex = i;
        break;
      }
    }
  }
  const sortSel = document.getElementById('nf-sort-select');
  if (sortSel) {
    const rawSort = String(EXPLORE_STATE.sort || 'featured').replace(/_/g, '-');
    const sortKey = rawSort === 'alpha' ? 'name-asc' : rawSort;
    const hasOpt = Array.from(sortSel.options).some(o => o.value === sortKey);
    sortSel.value = hasOpt ? sortKey : 'featured';
  }

  // Paginated chunk
  const pageItems = products.slice(0, pageLimit);

  if (gridEl) {
    gridEl.dataset.nfRenderKey = renderKey;
    if (pageItems.length === 0) {
      gridEl.innerHTML = `
        <div class="nf-empty-state" style="padding:48px 20px;text-align:center;grid-column:1/-1">
          <div style="font-size:32px;margin-bottom:12px;opacity:0.8">𓋹</div>
          <h3 style="font-family:var(--font-serif, serif);font-size:22px;font-weight:600;margin:0 0 8px;color:var(--ink)">Atelier Formulation Sanctuary</h3>
          <p style="color:var(--muted);font-size:13.5px;max-width:440px;margin:0 auto 18px;line-height:1.5">No flacons match this exact formulation criteria. Explore by noble olfactory accord or reset parameters.</p>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-bottom:20px">
            <button type="button" class="nf-filter-chip" data-accord-filter="Oud">Oud (326)</button>
            <button type="button" class="nf-filter-chip" data-accord-filter="Rose">Rose (312)</button>
            <button type="button" class="nf-filter-chip" data-accord-filter="Amber">Amber (418)</button>
            <button type="button" class="nf-filter-chip" data-accord-filter="Woody">Woody (520)</button>
            <button type="button" class="nf-filter-chip" data-accord-filter="Warm Spicy">Warm Spicy (290)</button>
          </div>
          <button type="button" class="nf-btn-reset" data-reset-filters="true" style="padding:10px 24px;border-radius:999px;cursor:pointer">Reset All Filters</button>
        </div>
      `;
    } else {
      gridEl.innerHTML = pageItems.map(renderProductCard).join('');
    }
  }

  // Load more button
  if (loadMoreBtn) {
    loadMoreBtn.style.display = pageLimit < total ? 'inline-flex' : 'none';
  }

  // renderProductCard already sets is-wished, ♥/♡, and aria-pressed on grid cards;
  // only sync the PDP wishlist button if open (avoids sweeping all cards again).
  const pdpWishBtn = document.getElementById('nf-pdp-wish-btn');
  if (pdpWishBtn && PDP_STATE.product) {
    const isWished = EXPLORE_STATE.wishlist.has(PDP_STATE.product.id);
    pdpWishBtn.classList.toggle('is-wished', isWished);
    pdpWishBtn.innerHTML = isWished ? '♥' : '♡';
    pdpWishBtn.setAttribute('aria-pressed', isWished ? 'true' : 'false');
  }
}

function renderProductCard(item) {
  const minDecantP = getMinPositiveDecantPrice(item.decantPrices);
  const startP = item.range === 'curated'
    ? (item.priceOnRequest
      ? minDecantP
      : (minDecantP && (!Number(item.sellPriceBdt) || minDecantP < Number(item.sellPriceBdt))
        ? minDecantP
        : (Number(item.sellPriceBdt) > 0 ? Number(item.sellPriceBdt) : (minDecantP || item.startingPrice))))
    : (item.startingPrice || item.sellPriceBdt);
  let priceHtml = '';
  if (item.range === 'curated' && item.priceOnRequest) {
    priceHtml = minDecantP
      ? `<span class="nf-card__price-badge">From ${formatBdt(minDecantP)}</span>`
      : `<span class="nf-card__price-badge">Price on Request</span>`;
  } else if (item.priceOnRequest || !startP) {
    priceHtml = `<span class="nf-card__price-badge">Price on Request</span>`;
  } else if (item.range === 'expressions' || item.range === 'atelier') {
    priceHtml = `<span class="nf-card__price-badge">From ${formatBdt(startP)}</span>`;
  } else {
    const regP = item.regularPriceBdt ? `<span class="nf-card__regular-price">${formatBdt(item.regularPriceBdt)}</span>` : '';
    priceHtml = `<span class="nf-card__price-badge">${minDecantP ? 'From ' : ''}${formatBdt(startP)}</span> ${regP}`;
  }

  const isWished = EXPLORE_STATE.wishlist.has(item.id);
  let badgeText = 'Authentic';
  let brandSub = item.brand;

  if (item.inspiredType === 'bd_inspired') {
    badgeText = 'BD Artisanal Extrait';
    brandSub = item.inspiredBy
      ? `Handcrafted in Dhaka · Inspired by ${item.inspiredBy}`
      : (item.brand || 'Handcrafted in Dhaka');
  } else if (item.inspiredType === 'imported_clone') {
    badgeText = 'Masterpiece Expression';
    brandSub = item.inspiredBy
      ? `${item.brand} · Expression of ${item.inspiredBy}`
      : (item.brand || 'Masterpiece Expression');
  } else if (item.range === 'atelier') {
    badgeText = 'House Atelier';
    brandSub = 'Dhaka Sanctuary Formulary';
  } else {
    badgeText = item.originTier || 'Authentic Import';
    brandSub = item.brand;
  }

  const flaconImg = sanitizeImageUrl(getFlaconImage(item)) || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
  const fallbackImg = getFallbackFlaconImage(item);
  const topAccords = (item.stats?.accords || []).slice(0, 2);
  const quickOptions = getProductQuickOptions(item);
  const primaryActionHtml = quickOptions.length > 0
    ? `<button class="nf-card__quick-add" data-quick-add-id="${escapeHtml(item.id)}" type="button" title="Quick add to Scent Bag">+ Bag</button>`
    : `<button class="nf-card__action-btn nf-card__inquire-btn" data-inquire-id="${escapeHtml(item.id)}" type="button" title="Inquire about availability and pricing">Inquire</button>`;

  return `
    <article class="nf-card" data-card-id="${escapeHtml(item.id)}" data-product-id="${escapeHtml(item.id)}">
      <div class="nf-card__visual">
        <span class="nf-card__badge">${escapeHtml(badgeText)}</span>
        <button class="nf-card__wish ${isWished ? 'is-wished' : ''}" data-wish-id="${escapeHtml(item.id)}" type="button" aria-label="Save to wishlist" aria-pressed="${isWished ? 'true' : 'false'}">
          ${isWished ? '♥' : '♡'}
        </button>
        ${renderFlaconPictureHtml(flaconImg, fallbackImg, { alt: item.name, className: 'nf-card__img', loading: 'lazy' })}
      </div>

      <div class="nf-card__content">
        <div class="nf-card__brand">${escapeHtml(brandSub)}</div>
        <h3 class="nf-card__title">${escapeHtml(item.name)}</h3>
        <div class="nf-card__conc">${escapeHtml(item.concentration || 'Extrait de Parfum')}</div>
        <div class="nf-card__accords">
          ${topAccords.map(a => {
            const st = getAccessibleAccordStyle(a.name, a.color, a.textColor);
            return `<span class="nf-card__accord-pill" style="background:${st.bg};color:${st.text}">${escapeHtml(a.name)}</span>`;
          }).join('')}
        </div>
      </div>

      <div class="nf-card__footer">
        <div class="nf-card__price-block">
          ${priceHtml}
        </div>
        <div class="nf-card__actions">
          ${primaryActionHtml}
          <button class="nf-card__action-btn" type="button" aria-label="View flacon details">Details →</button>
        </div>
      </div>
    </article>
  `;
}

function getFallbackFlaconImage(item) {
  if (!item) return '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
  if (item.range === 'atelier') return '/src/assets/images/nefertum_flacon_oud_1795070134997.jpg';
  if (item.range === 'expressions') return '/src/assets/images/nefertum_flacon_lotus_1795070135671.jpg';
  if (/rose|flower|bloom/i.test(item.name || '')) return '/src/assets/images/nefertum_flacon_rose_1795070135027.jpg';
  return '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
}

function getFlaconImage(item) {
  if (!item) return '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
  const resolved = resolveBottleImageUrl(item, BOTTLE_IMAGES_MAP);
  if (resolved && isExternalBottleUrl(resolved)) return resolved;
  const custom = item.imageUrl || item.image;
  if (custom && typeof custom === 'string' && /^(?:\/(?!\/)|https?:\/\/)/i.test(custom.trim())) return custom.trim();
  return getFallbackFlaconImage(item);
}

function renderActiveFilterTags() {
  const container = document.getElementById('nf-active-tags');
  if (!container) return;

  const tags = [];
  if (EXPLORE_STATE.onlyWishlist) tags.push({ label: 'Saved Wishlist', clear: () => { EXPLORE_STATE.onlyWishlist = false; } });
  if (EXPLORE_STATE.range !== 'all') tags.push({ label: `Range: ${EXPLORE_STATE.range}`, clear: () => { EXPLORE_STATE.range = 'all'; } });
  if (EXPLORE_STATE.accord !== 'all') tags.push({ label: `Accord: ${EXPLORE_STATE.accord}`, clear: () => { EXPLORE_STATE.accord = 'all'; } });
  if (EXPLORE_STATE.brand !== 'all') tags.push({ label: `Brand: ${EXPLORE_STATE.brand}`, clear: () => { EXPLORE_STATE.brand = 'all'; } });
  if (EXPLORE_STATE.originTier !== 'all') tags.push({ label: `Origin: ${EXPLORE_STATE.originTier}`, clear: () => { EXPLORE_STATE.originTier = 'all'; } });
  if (EXPLORE_STATE.gender !== 'all') tags.push({ label: `Gender: ${EXPLORE_STATE.gender}`, clear: () => { EXPLORE_STATE.gender = 'all'; } });
  if (EXPLORE_STATE.pricingTier && EXPLORE_STATE.pricingTier !== 'starting') {
    tags.push({
      label: `Volume: ${EXPLORE_STATE.pricingTier}`,
      clear: () => {
        EXPLORE_STATE.pricingTier = 'starting';
        const tierSel = document.getElementById('nf-pricing-tier');
        if (tierSel) tierSel.value = 'starting';
        updatePricingTierBounds('starting');
      }
    });
  }
  if (EXPLORE_STATE.isSellFilterActive || (EXPLORE_STATE.maxPrice && EXPLORE_STATE.maxPrice < 35000)) {
    const sMax = EXPLORE_STATE.sellMax !== null ? EXPLORE_STATE.sellMax : EXPLORE_STATE.maxPrice;
    const sLabel = (EXPLORE_STATE.sellMin ? `৳${EXPLORE_STATE.sellMin.toLocaleString('en-BD')} – ` : '≤ ') + `৳${(sMax || 0).toLocaleString('en-BD')}`;
    tags.push({
      label: `Price (${EXPLORE_STATE.pricingTier}): ${sLabel}`,
      clear: () => {
        EXPLORE_STATE.isSellFilterActive = false;
        EXPLORE_STATE.sellMin = null;
        EXPLORE_STATE.sellMax = 35000;
        EXPLORE_STATE.maxPrice = 35000;
        EXPLORE_STATE.minPrice = 0;
        const sMinIn = document.getElementById('nf-sell-min-input');
        const sMaxIn = document.getElementById('nf-sell-max-input');
        const sSlider = document.getElementById('nf-price-slider');
        if (sMinIn) sMinIn.value = '';
        if (sMaxIn) sMaxIn.value = '';
        if (sSlider) sSlider.value = sSlider.max || 35000;
        const sSliderVal = document.getElementById('nf-price-slider-val');
        if (sSliderVal) sSliderVal.textContent = formatBDT(sSlider ? sSlider.max : 35000);
      }
    });
  }
  if (EXPLORE_STATE.searchQuery) tags.push({ label: `Search: "${EXPLORE_STATE.searchQuery}"`, clear: () => { EXPLORE_STATE.searchQuery = ''; const el = document.getElementById('nf-search-input'); if (el) el.value = ''; } });

  container.innerHTML = tags.map((t, idx) => `
    <span class="nf-active-tag">
      ${escapeHtml(t.label)}
      <button type="button" data-clear-tag-idx="${idx}" aria-label="Remove ${escapeHtml(t.label)}">×</button>
    </span>
  `).join('') + (tags.length > 1 ? `<button type="button" class="nf-clear-all-tags" data-reset-filters="true" style="font-size:11px;padding:3px 8px;border-radius:999px;border:1px solid rgba(120,89,4,0.4);background:transparent;color:var(--gold-text, #785904);cursor:pointer">Clear All</button>` : '');

  window._activeTags = tags;
}

window.clearNfFilterTag = function(idx) {
  if (window._activeTags && window._activeTags[idx]) {
    window._activeTags[idx].clear();
    EXPLORE_STATE.page = 1;
    renderExploreView();
  }
};

function renderBrandFilterOptions() {
  const container = document.getElementById('nf-brand-list-scroll');
  if (!container) return;

  const brands = new Set();
  for (const item of CATALOG_DATA.all) {
    if (item.brand) brands.add(item.brand);
    if (item.inspiredBy) brands.add(item.inspiredBy);
  }
  const sorted = Array.from(brands).sort();

  container.innerHTML = sorted.map(b => `
    <label class="nf-brand-item">
      <input type="radio" name="brand_filter" value="${escapeHtml(b)}" data-brand="${escapeHtml(b)}" ${EXPLORE_STATE.brand === b ? 'checked' : ''}>
      <span>${escapeHtml(b)}</span>
    </label>
  `).join('');

  BRAND_RADIO_BY_LOWER = new Map();
  prevCheckedBrandRadio = null;
  container.querySelectorAll('input[name="brand_filter"]').forEach(radio => {
    const key = (radio.dataset.brand || '').toLowerCase();
    if (key) BRAND_RADIO_BY_LOWER.set(key, radio);
    if (radio.checked) prevCheckedBrandRadio = radio;
  });
}

function getCatalogAccordsWithCounts() {
  if (CATALOG_ACCORDS_CACHE) return CATALOG_ACCORDS_CACHE;
  const counts = new Map();
  for (const item of CATALOG_DATA.all) {
    const rawAccords = item.stats?.accords || [];
    for (const a of rawAccords) {
      const name = a.name ? a.name.toLowerCase() : '';
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  // Ensure all 53 palette accords are included
  for (const key of Object.keys(ACCORD_PALETTE)) {
    if (!counts.has(key)) {
      counts.set(key, 0);
    }
  }
  CATALOG_ACCORDS_CACHE = Array.from(counts.entries())
    .map(([raw, count]) => {
      const name = raw.replace(/(?:^|\s|-)\b\w/g, c => c.toUpperCase());
      const pal = getAccessibleAccordStyle(raw);
      return { raw, name, count, color: pal.bg, textColor: pal.text };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return CATALOG_ACCORDS_CACHE;
}

let SHOW_ALL_ACCORDS = false;

function renderSidebarAccords() {
  const container = document.getElementById('nf-sidebar-accords');
  if (!container) return;

  const activeRaw = (EXPLORE_STATE.accord || 'all').toLowerCase();
  const cacheKey = `${CATALOG_VERSION}|${activeRaw}|${SHOW_ALL_ACCORDS ? 1 : 0}`;
  if (cacheKey === LAST_SIDEBAR_ACCORDS_KEY && container.childElementCount > 0) return;
  LAST_SIDEBAR_ACCORDS_KEY = cacheKey;

  const accords = getCatalogAccordsWithCounts();
  const badge = document.getElementById('nf-accord-count-badge');
  if (badge) badge.textContent = `(${accords.length})`;

  const visible = SHOW_ALL_ACCORDS ? accords : accords.slice(0, 16);

  const pillsHtml = visible.map(a => {
    const isActive = activeRaw === a.raw || activeRaw === a.name.toLowerCase();
    const countDisplay = a.count > 0 ? `<span class="nf-accord-count">(${a.count})</span>` : '';
    return `<button type="button" class="nf-accord-tag ${isActive ? 'is-active' : ''}" data-accord="${escapeHtml(a.name)}" style="background:${a.color};color:${a.textColor}">${escapeHtml(a.name)} ${countDisplay}</button>`;
  }).join('');

  const moreCount = accords.length - 16;
  const toggleBtnHtml = accords.length > 16 ? `
    <button type="button" class="nf-accord-more-btn" data-toggle-accords="true">
      ${SHOW_ALL_ACCORDS ? 'Show Less ▴' : `+ ${moreCount} More Accords ▾`}
    </button>
  ` : '';

  container.innerHTML = pillsHtml + toggleBtnHtml;
}

window.toggleAllAccords = function() {
  SHOW_ALL_ACCORDS = !SHOW_ALL_ACCORDS;
  renderSidebarAccords();
};

function renderAccordFilterOptions() {
  const select = document.getElementById('nf-filter-accord');
  if (!select) return;

  const activeRaw = (EXPLORE_STATE.accord || 'all').toLowerCase();
  if (
    lastAccordOptionsCatalogRef === CATALOG_DATA.all &&
    lastAccordOptionsCatalogLen === CATALOG_DATA.all.length &&
    select.options.length > 1
  ) {
    let matchedIdx = 0;
    for (let i = 0; i < select.options.length; i++) {
      if (select.options[i].value.toLowerCase() === activeRaw) {
        matchedIdx = i;
        break;
      }
    }
    if (select.selectedIndex !== matchedIdx) select.selectedIndex = matchedIdx;
    return;
  }

  const accords = getCatalogAccordsWithCounts();

  const options = [
    `<option value="all">All Main Accords (${accords.length})</option>`,
    ...accords.map(a => {
      const isSelected = activeRaw === a.raw || activeRaw === a.name.toLowerCase();
      const countLabel = a.count > 0 ? ` (${a.count})` : '';
      return `<option value="${escapeHtml(a.name)}" ${isSelected ? 'selected' : ''}>${escapeHtml(a.name)}${countLabel}</option>`;
    })
  ];

  select.innerHTML = options.join('');
  lastAccordOptionsCatalogRef = CATALOG_DATA.all;
  lastAccordOptionsCatalogLen = CATALOG_DATA.all.length;
}

window.selectNfBrand = function(brand) {
  EXPLORE_STATE.brand = brand;
  EXPLORE_STATE.page = 1;
  renderExploreView();
};

window.resetAllNfFilters = function() {
  debouncedExploreSearchRender?.cancel();
  EXPLORE_STATE.range = 'all';
  EXPLORE_STATE.gender = 'all';
  EXPLORE_STATE.originTier = 'all';
  EXPLORE_STATE.brand = 'all';
  EXPLORE_STATE.accord = 'all';
  EXPLORE_STATE.concentration = 'all';
  EXPLORE_STATE.availability = 'all';
  EXPLORE_STATE.inspiredType = 'all';
  EXPLORE_STATE.searchQuery = '';
  EXPLORE_STATE.sort = 'featured';
  EXPLORE_STATE.pricingTier = 'starting';
  EXPLORE_STATE.sellMin = null;
  EXPLORE_STATE.sellMax = 35000;
  EXPLORE_STATE.isSellFilterActive = false;
  EXPLORE_STATE.minPrice = 0;
  EXPLORE_STATE.maxPrice = 35000;
  EXPLORE_STATE.onlyWishlist = false;
  EXPLORE_STATE.page = 1;

  const input = document.getElementById('nf-search-input');
  if (input) input.value = '';

  const tierSel = document.getElementById('nf-pricing-tier');
  if (tierSel) tierSel.value = 'starting';

  const sellMinIn = document.getElementById('nf-sell-min-input');
  if (sellMinIn) sellMinIn.value = '';
  const sellMaxIn = document.getElementById('nf-sell-max-input');
  if (sellMaxIn) sellMaxIn.value = '';
  const slider = document.getElementById('nf-price-slider');
  if (slider) slider.value = slider.max || 35000;
  const sliderVal = document.getElementById('nf-price-slider-val');
  if (sliderVal) sliderVal.textContent = formatBDT(slider ? slider.value : 35000);

  const rangeSel = document.getElementById('nf-filter-range');
  if (rangeSel) rangeSel.value = 'all';
  const accordSel = document.getElementById('nf-filter-accord');
  if (accordSel) accordSel.value = 'all';
  const originSel = document.getElementById('nf-filter-origin');
  if (originSel) originSel.value = 'all';
  const concSel = document.getElementById('nf-filter-conc');
  if (concSel) concSel.value = 'all';
  const availSel = document.getElementById('nf-filter-avail');
  if (availSel) availSel.value = 'all';
  const inspiredSel = document.getElementById('nf-filter-inspired-type');
  if (inspiredSel) inspiredSel.value = 'all';
  document.querySelectorAll('#nf-filter-inspired-pills .nf-filter-pill').forEach(pill => {
    pill.classList.toggle('is-active', pill.getAttribute('data-inspired-type') === 'all');
  });
  const brandSearch = document.getElementById('nf-brand-search');
  if (brandSearch) {
    brandSearch.value = '';
    document.querySelectorAll('.nf-brand-item').forEach(el => el.style.display = 'flex');
  }

  window.location.hash = '#/explore';
  renderExploreView();
};

// ============================================================================
// 4. PRODUCT DETAIL PAGE (PDP) LOGIC
// ============================================================================
async function openPDP(id) {
  closeQsizePop();
  let product = CATALOG_DATA.byId.get(id);
  if (!product) {
    product = CATALOG_DATA.all.find(i => i.id === id);
  }

  // If not yet in memory (e.g. direct URL visit before catalog loaded), fetch directly
  if (!product) {
    try {
      const res = await fetch(`/api/catalog/${encodeURIComponent(id)}`);
      if (res.ok) {
        const data = JSON.parse(await res.text());
        if (data.ok && data.product) product = data.product;
      }
    } catch (_) {}
  }
  if (!product) return;

  PDP_STATE.product = product;
  PDP_STATE.activeImageIndex = 0;
  PDP_STATE.activeVariant = null;
  EXPLORE_STATE.activeBlendOils = [];

  // Determine initial format & size
  if (product.range === 'curated') {
    const firstDecant = getFirstPositiveDecant(product.decantPrices);
    if (firstDecant) {
      PDP_STATE.format = 'decant';
      PDP_STATE.size = firstDecant.size;
      PDP_STATE.calculatedPrice = firstDecant.price;
    } else {
      PDP_STATE.format = 'bottle';
      PDP_STATE.size = product.size || '100ML';
      PDP_STATE.calculatedPrice = product.priceOnRequest ? null : product.sellPriceBdt;
    }
  } else {
    PDP_STATE.format = 'bottle';
    PDP_STATE.size = '50ml';
    PDP_STATE.calculatedPrice = product.sellPrices?.['50ml'] || product.startingPrice;
  }
  PDP_STATE.regularPrice = product.regularPriceBdt || null;

  renderPDP();

  await ensureExploreCssReady();
  if (!CATALOG_FULL_LOADED && !ACTIVE_SHEET_SOURCE) {
    const openedId = product.id;
    initCatalogData({ skipRouteRefresh: true }).then(() => {
      const pdpOverlay = document.getElementById('nf-pdp-overlay');
      if (pdpOverlay?.classList.contains('is-active') && PDP_STATE.product?.id === openedId) {
        renderPDPRelated(PDP_STATE.product);
        if (PDP_STATE.product.range === 'atelier' && EXPLORE_STATE.activeBlendOils.length === 0) {
          const blendBox = document.querySelector('#nf-pdp-selectors .nf-blend-notes');
          if (blendBox && !blendBox.children.length) {
            const blendCandidates = CATALOG_DATA.atelier.filter(o => o.id !== PDP_STATE.product.id).slice(0, 16);
            blendBox.innerHTML = blendCandidates.map(o =>
              `<button class="nf-blend-chip nf-blend-pill" type="button" data-blend-oil-id="${escapeHtml(o.id)}">${escapeHtml(o.name)}</button>`
            ).join('');
          }
        }
      }
    });
  }


  const pdpEl = document.getElementById('nf-pdp-overlay');
  if (pdpEl) {
    if (!window.location.hash.startsWith('#/product/')) return;
    const wasActive = pdpEl.classList.contains('is-active');
    pdpEl.classList.add('is-active');
    pdpEl.scrollTop = 0;
    if (!wasActive && !deactivatePdpA11y && window.NefertumStore?.activateModalA11y) {
      deactivatePdpA11y = window.NefertumStore.activateModalA11y(pdpEl, {
        initialFocus: () => pickFirstVisible(pdpEl, ['.nf-back-btn', '.nf-drawer-close', 'button', 'a[href]']),
        isTopmost: isPdpTopmost
      });
    } else if (!pdpEl.contains(document.activeElement)) {
      pickFirstVisible(pdpEl, ['.nf-back-btn', '.nf-drawer-close', 'button', 'a[href]'])?.focus?.();
    }
    syncBackgroundInert();
    syncScrollLock();
  }
}

function renderPDP() {
  const p = PDP_STATE.product;
  if (!p) return;

  // Clean brand name typo if present
  const cleanBrand = (p.brand || 'Nefertum Atelier').replace(/Nerfertum/g, 'Nefertum');

  // Breadcrumb
  const bc = document.getElementById('nf-pdp-breadcrumb');
  if (bc) {
    const rangeName = p.rangeLabel || (p.range === 'expressions' ? 'Expressions (Inspired)' : p.range === 'atelier' ? 'Atelier (Custom)' : 'Curated (Authentic)');
    bc.innerHTML = `
      <a href="#/">Home</a>
      <span aria-hidden="true">/</span>
      <a href="#/explore">Explore</a>
      <span aria-hidden="true">/</span>
      <a href="#/explore?range=${encodeURIComponent(p.range)}">${escapeHtml(rangeName)}</a>
      <span aria-hidden="true">/</span>
      <a href="#/explore?brand=${encodeURIComponent(cleanBrand)}">${escapeHtml(cleanBrand)}</a>
      <span aria-hidden="true">/</span>
      <span class="nf-crumb--current" aria-current="page">${escapeHtml(p.name)}</span>
    `;
  }

  // Metadata & Headers
  const badgeEl = document.getElementById('nf-pdp-badge');
  const metaTagEl = document.getElementById('nf-pdp-meta-tag');
  const titleEl = document.getElementById('nf-pdp-title');
  const subtitleEl = document.getElementById('nf-pdp-subtitle');
  const descEl = document.getElementById('nf-pdp-desc');
  const mainImgEl = document.getElementById('nf-pdp-main-img');

  if (badgeEl) {
    if (p.inspiredType === 'bd_inspired') badgeEl.textContent = 'BD Artisanal Extrait';
    else if (p.inspiredType === 'imported_clone') badgeEl.textContent = 'Masterpiece Expression';
    else if (p.range === 'atelier') badgeEl.textContent = 'House Atelier';
    else badgeEl.textContent = p.originTier || 'Authentic Import';
  }
  if (metaTagEl) {
    const conc = p.concentration || (p.range === 'atelier' ? 'Pure Perfume Oil / Attar' : 'Extrait de Parfum');
    const family = p.family || (p.stats?.accords?.[0]?.name ? p.stats.accords[0].name.replace(/(?:^|\s)\S/g, a => a.toUpperCase()) : 'Artisanal');
    metaTagEl.textContent = `${cleanBrand} · ${conc} · ${family} · In Stock (Dhaka Reserve)`;
  }
  if (titleEl) titleEl.textContent = p.name;
  if (subtitleEl) {
    if (p.inspiredType === 'bd_inspired') {
      subtitleEl.textContent = `Artisanal High-Fidelity Interpretation (Handcrafted in Dhaka) · Inspired by ${p.inspiredBy}`;
    } else if (p.inspiredType === 'imported_clone') {
      subtitleEl.textContent = `Masterpiece Tribute & Expression · Inspired by ${p.inspiredBy}`;
    } else if (p.range === 'atelier') {
      subtitleEl.textContent = 'Dhaka In-House Sanctuary Formulary · Pure Attar Formulation';
    } else {
      subtitleEl.textContent = `Authentic Sealed Import · ${p.categoryOrigin || 'Verified Batch Allocation'}`;
    }
  }
  if (descEl) descEl.textContent = p.description || 'Refined compounding crafted for longevity and sublime projection across Bangladesh climate.';

  // Media Gallery Thumbnails
  const flaconImg = getFlaconImage(p);
  const galleryImages = [
    flaconImg,
    '/src/assets/images/nefertum_trio_bestsellers_1795070135681.jpg',
    '/src/assets/images/nefertum_custom_atelier_1795070135577.jpg',
    '/src/assets/images/nefertum_atelier_wall_1795070135504.jpg'
  ];

  const fallbackImg = getFallbackFlaconImage(p);
  const activeMainImg = galleryImages[PDP_STATE.activeImageIndex] || flaconImg || fallbackImg;
  const mainSourceEl = document.getElementById('nf-pdp-main-source');
  applyMainPdpImage(mainSourceEl, mainImgEl, activeMainImg, fallbackImg);

  const thumbsContainer = document.getElementById('nf-pdp-thumbs');
  if (thumbsContainer) {
    thumbsContainer.innerHTML = galleryImages.map((src, idx) => {
      const safeSrc = sanitizeImageUrl(src) || flaconImg;
      return `
      <button type="button" class="nf-thumb ${idx === PDP_STATE.activeImageIndex ? 'is-active' : ''}" data-image-idx="${idx}">
        ${renderFlaconPictureHtml(safeSrc, fallbackImg, { alt: `Flacon view ${idx + 1}`, thumb: true })}
      </button>
    `;
    }).join('');
  }

  // Universal Olfactory Accord Cards
  renderUniversalAccordCards(p);

  // 3-Tier Scent Pyramid Timeline
  const pyramidEl = document.getElementById('nf-pyramid-timeline');
  const topEl = document.getElementById('nf-pyramid-top');
  const heartEl = document.getElementById('nf-pyramid-heart');
  const baseEl = document.getElementById('nf-pyramid-base');
  const pyr = p.stats?.pyramid || p.pyramid;
  if (pyramidEl) {
    if (pyr && (pyr.top || pyr.heart || pyr.base)) {
      pyramidEl.style.display = 'grid';
      if (topEl) topEl.textContent = pyr.top || 'Fresh awakening & initial notes';
      if (heartEl) heartEl.textContent = pyr.heart || 'Distilled heart florals & noble spices';
      if (baseEl) baseEl.textContent = pyr.base || 'Enduring musks, ambergris & sacred woods';
    } else {
      pyramidEl.style.display = 'none';
    }
  }

  // Performance Metrics (Sillage & Longevity)
  renderPerformanceMetrics(p);

  // Vessel Format Selection Grid & Checkout display
  wirePdpWishBtn(p);
  renderPDPSelectors();
  updatePDPPriceDisplay();

  // Patron Impressions & Reviews
  loadProductReviews(p.id);

  // Harmonized Recommendations
  renderPDPRelated(p);
  updateWishlistButtons();
}

function renderPDPRelated(p) {
  const relatedGrid = document.getElementById('nf-pdp-related-grid');
  const relatedFamilyLabel = document.getElementById('nf-related-family-name');
  if (!relatedGrid) return;

  const family = p.family || 'Woody';
  if (relatedFamilyLabel) {
    relatedFamilyLabel.textContent = `${family} Olfactory Resonance`;
  }

  // O(1) indexed lookup from pre-compiled Map instead of scanning 2,078 items
  const familyList = CATALOG_BY_FAMILY.get(family) || [];
  const picks = [];
  for (let i = 0; i < familyList.length && picks.length < 4; i++) {
    const item = familyList[i];
    if (item.id !== p.id) {
      picks.push(item);
    }
  }

  if (picks.length < 4) {
    const fallbackList = (p.range === 'atelier' ? CATALOG_DATA.atelier : (p.range === 'expressions' ? CATALOG_DATA.expressions : CATALOG_DATA.curated)) || [];
    for (let i = 0; i < fallbackList.length && picks.length < 4; i++) {
      const item = fallbackList[i];
      if (item.id !== p.id && !picks.some(pk => pk.id === item.id)) {
        picks.push(item);
      }
    }
  }

  relatedGrid.innerHTML = picks.map(item => {
    const img = sanitizeImageUrl(getFlaconImage(item)) || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
    const minDecantP = getMinPositiveDecantPrice(item.decantPrices);
    const price = item.range === 'curated' && item.priceOnRequest ? minDecantP : (item.startingPrice || item.sellPriceBdt || minDecantP);
    const topAccord = (item.stats?.accords || [])[0];
    const brandRaw = item.range === 'expressions' ? `Inspired by ${item.inspiredBy}` : (item.brand || 'Nefertum Atelier');
    const brandLabel = brandRaw.replace(/Nerfertum/gi, 'Nefertum');
    const isWished = EXPLORE_STATE.wishlist.has(item.id);
    const topAccordStyle = topAccord ? getAccessibleAccordStyle(topAccord.name, topAccord.color, topAccord.textColor) : null;
    const quickOptions = getProductQuickOptions(item);
    const priceLabel = !price || (item.priceOnRequest && !(item.range === 'curated' && minDecantP))
      ? 'Price on Request'
      : `From ${formatBdt(price)}`;
    const quickBtnHtml = quickOptions.length > 0
      ? `<button class="nf-related-card__quick-add" data-quick-add-id="${escapeHtml(item.id)}" type="button" title="Quick add to Scent Bag">+ Bag</button>`
      : `<button class="nf-related-card__quick-add" data-related-open="${escapeHtml(item.id)}" type="button" title="Inquire about availability">Inquire</button>`;
    return `
      <div class="nf-related-card" data-card-id="${escapeHtml(item.id)}">
        <div class="nf-related-card__media" role="button" tabindex="0" data-related-open="${escapeHtml(item.id)}" aria-label="View ${escapeHtml(item.name)}">
          ${renderFlaconPictureHtml(img, getFallbackFlaconImage(item), { alt: item.name, loading: 'lazy' })}
          <button class="nf-related-card__wish ${isWished ? 'is-wished' : ''}" data-wish-id="${escapeHtml(item.id)}" type="button" aria-label="Save to wishlist">
            ${isWished ? '♥' : '♡'}
          </button>
        </div>
        <div class="nf-related-card__info">
          <a class="nf-related-card__link" href="#/product/${encodeURIComponent(item.id)}" data-related-open="${escapeHtml(item.id)}">
            <span class="nf-related-card__brand">${escapeHtml(brandLabel)}</span>
            <h3 class="nf-related-card__name">${escapeHtml(item.name)}</h3>
          </a>
          <div class="nf-related-card__bottom">
            <span class="nf-related-card__price">${escapeHtml(priceLabel)}</span>
            <div class="nf-related-card__actions">
              ${topAccord ? `<span class="nf-related-card__accord" style="background:${topAccordStyle.bg};color:${topAccordStyle.text}">${escapeHtml(topAccord.name)}</span>` : ''}
              ${quickBtnHtml}
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.selectNfImage = function(index) {
  PDP_STATE.activeImageIndex = index;
  const p = PDP_STATE.product;
  const galleryImages = [
    getFlaconImage(p),
    '/src/assets/images/nefertum_trio_bestsellers_1795070135681.jpg',
    '/src/assets/images/nefertum_custom_atelier_1795070135577.jpg',
    '/src/assets/images/nefertum_atelier_wall_1795070135504.jpg'
  ];
  const nextMainImg = galleryImages[index];
  const mainSourceEl = document.getElementById('nf-pdp-main-source');
  const mainImgEl = document.getElementById('nf-pdp-main-img');
  applyMainPdpImage(mainSourceEl, mainImgEl, nextMainImg, getFallbackFlaconImage(p));

  document.querySelectorAll('.nf-thumb').forEach((btn, idx) => {
    btn.classList.toggle('is-active', idx === index);
  });
};

function wirePdpWishBtn(p) {
  const wishBtn = document.getElementById('nf-pdp-wish-btn');
  if (!wishBtn || !p) return;
  const syncWishState = wished => {
    wishBtn.classList.toggle('is-wished', wished);
    wishBtn.setAttribute('aria-pressed', wished ? 'true' : 'false');
    wishBtn.innerHTML = wished ? '♥' : '♡';
  };
  syncWishState(EXPLORE_STATE.wishlist.has(p.id));
  wishBtn.onclick = () => {
    toggleWishlist(p.id);
    syncWishState(EXPLORE_STATE.wishlist.has(p.id));
  };
}

function updatePDPPriceDisplay() {
  const p = PDP_STATE.product;
  const priceEl = document.getElementById('nf-pdp-price');
  const regEl = document.getElementById('nf-pdp-regular-price');
  const ctaBtn = document.getElementById('nf-pdp-add-btn');

  const hasPositivePrice = Number(PDP_STATE.calculatedPrice) > 0;
  const isPrimaryPorLocked = PDP_STATE.format !== 'decant' && Boolean(p.priceOnRequest) && (
    !PDP_STATE.activeVariant || PDP_STATE.activeVariant.id === p.id
  );
  const isVariantPriceOnRequest = !hasPositivePrice || isPrimaryPorLocked || (
    PDP_STATE.format !== 'decant' && Boolean(PDP_STATE.activeVariant) && !(Number(PDP_STATE.activeVariant.price) > 0)
  );
  if (isVariantPriceOnRequest) {
    if (priceEl && priceEl.textContent !== 'Price on Request') priceEl.textContent = 'Price on Request';
    if (regEl && regEl.style.display !== 'none') regEl.style.display = 'none';
    if (ctaBtn) {
      if (ctaBtn.textContent !== 'Inquire / Notify Me') ctaBtn.textContent = 'Inquire / Notify Me';
      if (ctaBtn.dataset.ctaMode !== 'inquire' || ctaBtn.dataset.ctaProduct !== p.id) {
        ctaBtn.dataset.ctaMode = 'inquire';
        ctaBtn.dataset.ctaProduct = p.id;
        ctaBtn.onclick = () => window.location.href = 'https://wa.me/8801711000001?text=Inquiry%20for%20' + encodeURIComponent(p.name);
      }
    }
    return;
  }

  const priceFormatted = formatBdt(PDP_STATE.calculatedPrice);
  if (priceEl && priceEl.textContent !== priceFormatted) priceEl.textContent = priceFormatted;

  if (regEl) {
    if (PDP_STATE.regularPrice && PDP_STATE.regularPrice > PDP_STATE.calculatedPrice) {
      const regFormatted = formatBdt(PDP_STATE.regularPrice);
      if (regEl.textContent !== regFormatted) regEl.textContent = regFormatted;
      if (regEl.style.display !== 'inline-block') regEl.style.display = 'inline-block';
    } else if (regEl.style.display !== 'none') {
      regEl.style.display = 'none';
    }
  }

  if (ctaBtn) {
    if (ctaBtn.disabled) ctaBtn.disabled = false;
    const nextCtaText = `Add to Scent Bag — ${priceFormatted}`;
    if (ctaBtn.textContent !== nextCtaText) ctaBtn.textContent = nextCtaText;
    if (ctaBtn.dataset.ctaMode !== 'bag' || ctaBtn.onclick !== handlePDPAddToBag) {
      ctaBtn.dataset.ctaMode = 'bag';
      ctaBtn.dataset.ctaProduct = p.id;
      ctaBtn.onclick = handlePDPAddToBag;
    }
  }
}

function renderPDPSelectors() {
  const container = document.getElementById('nf-pdp-selectors');
  if (!container) return;

  const p = PDP_STATE.product;
  let cardsHtml = '';

  if (p.range === 'curated') {
    // Smart Variant & Decant Grouping for Curated Authentic fragrances
    const hasDecants = p.decantPrices !== null && p.decantPrices !== undefined;
    const variants = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants : [{
      id: p.id,
      edition: p.edition || 'Full Presentation',
      size: p.size || '100ML',
      price: p.sellPriceBdt,
      regularPrice: p.regularPriceBdt,
      hasDecants
    }];

    for (const v of variants) {
      const isSelected = PDP_STATE.format !== 'decant' && (PDP_STATE.activeVariant?.id === v.id || (!PDP_STATE.activeVariant && v.id === p.id));
      const sizeLabel = v.size || '100ML';
      const subLabel = p.concentration || 'EDP';
      const vPrice = (p.priceOnRequest && v.id === p.id) ? null : v.price;
      cardsHtml += `
        <button class="nf-vessel-card ${isSelected ? 'is-active' : ''}" type="button" aria-pressed="${isSelected ? 'true' : 'false'}" data-select-variant="${escapeHtml(v.id)}">
          <span class="nf-vessel-card__size">${escapeHtml(sizeLabel)}</span>
          <span class="nf-vessel-card__sub">${escapeHtml(subLabel)}</span>
          <span class="nf-vessel-card__price s-mono">${formatBdt(vPrice)}</span>
        </button>
      `;
    }

    if (hasDecants) {
      const decantKeys = [];
      if (Number(p.decantPrices?.['10ml']) > 0) decantKeys.push('10ml');
      if (Number(p.decantPrices?.['5ml']) > 0) decantKeys.push('5ml');
      for (const k of Object.keys(p.decantPrices || {})) {
        if (!decantKeys.includes(k) && Number(p.decantPrices[k]) > 0) decantKeys.push(k);
      }
      for (const dk of decantKeys) {
        const dp = Number(p.decantPrices[dk]);
        const isSelected = PDP_STATE.format === 'decant' && PDP_STATE.size === dk;
        cardsHtml += `
          <button class="nf-vessel-card ${isSelected ? 'is-active' : ''}" type="button" aria-pressed="${isSelected ? 'true' : 'false'}" data-select-decant="${escapeHtml(dk)}" data-decant-price="${dp}">
            <span class="nf-vessel-card__size">${escapeHtml(dk)}</span>
            <span class="nf-vessel-card__sub">Decant</span>
            <span class="nf-vessel-card__price s-mono">${formatBdt(dp)}</span>
          </button>
        `;
      }
    }

    container.innerHTML = cardsHtml;
  } else if (p.range === 'expressions') {
    // Expressions: ascending vessel sizes (6ml, 30ml, 50ml, 100ml); default selection remains 50ml
    const sizes = ['6ml', '30ml', '50ml', '100ml'];
    const base50 = p.sellPrices?.['50ml'] || p.sellPriceBdt || p.startingPrice || 600;
    cardsHtml = sizes.map(s => {
      const pr = p.sellPrices?.[s] || (s === '50ml' ? base50 : Math.round(base50 * (s === '100ml' ? 1.8 : s === '30ml' ? 0.75 : 0.35)));
      const isSelected = PDP_STATE.size === s;
      return `
        <button class="nf-vessel-card ${isSelected ? 'is-active' : ''}" type="button" aria-pressed="${isSelected ? 'true' : 'false'}" data-select-size="${escapeHtml(s)}" data-size-price="${Number(pr)}">
          <span class="nf-vessel-card__size">${s}</span>
          <span class="nf-vessel-card__sub">Extrait</span>
          <span class="nf-vessel-card__price s-mono">${formatBdt(pr)}</span>
        </button>
      `;
    }).join('');

    container.innerHTML = `
      ${cardsHtml}
      <div class="nf-trade-inquiry-row" style="grid-column: 1 / -1; margin-top: 8px; text-align: right">
        <button type="button" class="nf-btn-trade-inquiry" data-open-wholesale="true" style="background:none;border:none;color:var(--gold-text, #785904);font-size:11.5px;font-family:inherit;cursor:pointer;text-decoration:underline;display:inline-flex;align-items:center;gap:4px;min-height:24px;padding:4px 0">
          <span>💼 Atelier Trade &amp; 1kg Bulk Drum Inquiries →</span>
        </button>
      </div>
    `;
  } else if (p.range === 'atelier') {
    // Atelier: ascending vessel sizes (6ml, 30ml, 50ml, 100ml); default selection remains 50ml
    const sizes = ['6ml', '30ml', '50ml', '100ml'];
    const base50 = p.sellPrices?.['50ml'] || p.sellPriceBdt || p.startingPrice || 750;
    cardsHtml = sizes.map(s => {
      const pr = p.sellPrices?.[s] || (s === '50ml' ? base50 : Math.round(base50 * (s === '100ml' ? 1.73 : s === '30ml' ? 0.73 : 0.27)));
      const isSelected = PDP_STATE.size === s;
      return `
        <button class="nf-vessel-card ${isSelected ? 'is-active' : ''}" type="button" aria-pressed="${isSelected ? 'true' : 'false'}" data-select-size="${escapeHtml(s)}" data-size-price="${Number(pr)}">
          <span class="nf-vessel-card__size">${s}</span>
          <span class="nf-vessel-card__sub">Pure Attar</span>
          <span class="nf-vessel-card__price s-mono">${formatBdt(pr)}</span>
        </button>
      `;
    }).join('');

    // Custom blending candidates: signature Atelier house formulations
    const blendCandidates = CATALOG_DATA.atelier.filter(o => o.id !== p.id).slice(0, 16);
    const blendNotesHtml = blendCandidates.map(o => {
      const isSelected = EXPLORE_STATE.activeBlendOils.some(b => b.id === o.id);
      return `<button class="nf-blend-chip nf-blend-pill ${isSelected ? 'is-selected' : ''}" type="button" aria-pressed="${isSelected ? 'true' : 'false'}" data-blend-oil-id="${escapeHtml(o.id)}">${escapeHtml(o.name)}</button>`;
    }).join('');

    container.innerHTML = `
      ${cardsHtml}
      <div class="nf-trade-inquiry-row" style="grid-column: 1 / -1; margin-top: 8px; text-align: right">
        <button type="button" class="nf-btn-trade-inquiry" data-open-wholesale="true" style="background:none;border:none;color:var(--gold-text, #785904);font-size:11.5px;font-family:inherit;cursor:pointer;text-decoration:underline;display:inline-flex;align-items:center;gap:4px;min-height:24px;padding:4px 0">
          <span>💼 Atelier Trade &amp; 1kg Bulk Drum Inquiries →</span>
        </button>
      </div>
      <details class="nf-blend-box" style="grid-column: 1 / -1; margin-top: 10px">
        <summary class="nf-blend-title" style="cursor:pointer;user-select:none;display:flex;justify-content:space-between;align-items:center">
          <span>Desire a Custom Formulation? (+৳ 250)</span>
          <span style="font-size:12px;color:var(--gold-text, #785904);font-weight:600">Select Notes ▾</span>
        </summary>
        <p style="font-size:12px;margin:8px 0 0;opacity:0.85">Combine this note with 1–2 other signature Atelier extracts for a personalized Dhaka-blended flacon:</p>
        <div class="nf-blend-notes" style="margin-top:8px">${blendNotesHtml}</div>
        <div id="nf-blend-status" style="font-size:12px;font-weight:600;margin-top:6px">
          ${EXPLORE_STATE.activeBlendOils.length > 0 ? `Selected Custom Blend: ${p.name} + ${EXPLORE_STATE.activeBlendOils.map(o => o.name).join(' + ')}` : 'Single Note Selected. Click 1–2 notes above to craft a custom blend.'}
        </div>
      </details>
    `;
  }

  pdpSelectorCache = {
    container,
    productId: p.id,
    variantBtns: Array.from(container.querySelectorAll('[data-select-variant]')),
    decantBtns: Array.from(container.querySelectorAll('[data-select-decant]')),
    sizeBtns: Array.from(container.querySelectorAll('[data-select-size]')),
    blendBtns: Array.from(container.querySelectorAll('[data-blend-oil-id]')),
    blendStatusEl: document.getElementById('nf-blend-status')
  };
}

function syncPDPSelectorActiveStates() {
  const container = document.getElementById('nf-pdp-selectors');
  if (!container || !PDP_STATE.product) return;
  const cache = (pdpSelectorCache && pdpSelectorCache.container === container && pdpSelectorCache.productId === PDP_STATE.product.id)
    ? pdpSelectorCache
    : {
      variantBtns: container.querySelectorAll('[data-select-variant]'),
      decantBtns: container.querySelectorAll('[data-select-decant]'),
      sizeBtns: container.querySelectorAll('[data-select-size]'),
      blendBtns: container.querySelectorAll('[data-blend-oil-id]'),
      blendStatusEl: document.getElementById('nf-blend-status')
    };

  const toggleBtnState = (btn, cls, isSel) => {
    if (btn.classList.contains(cls) !== isSel) btn.classList.toggle(cls, isSel);
    const pressed = isSel ? 'true' : 'false';
    if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
  };

  for (const btn of cache.variantBtns) {
    const isSel = Boolean(
      PDP_STATE.format !== 'decant' &&
      (PDP_STATE.activeVariant?.id === btn.dataset.selectVariant || (!PDP_STATE.activeVariant && btn.dataset.selectVariant === PDP_STATE.product.id))
    );
    toggleBtnState(btn, 'is-active', isSel);
  }
  for (const btn of cache.decantBtns) {
    const isSel = Boolean(PDP_STATE.format === 'decant' && PDP_STATE.size === btn.dataset.selectDecant);
    toggleBtnState(btn, 'is-active', isSel);
  }
  for (const btn of cache.sizeBtns) {
    const isSel = Boolean(PDP_STATE.size === btn.dataset.selectSize);
    toggleBtnState(btn, 'is-active', isSel);
  }
  if (cache.blendBtns.length > 0) {
    const activeBlend = EXPLORE_STATE.activeBlendOils;
    for (const btn of cache.blendBtns) {
      const id = btn.dataset.blendOilId;
      let isSel = false;
      for (let i = 0; i < activeBlend.length; i++) {
        if (activeBlend[i].id === id) { isSel = true; break; }
      }
      toggleBtnState(btn, 'is-selected', isSel);
    }
    if (cache.blendStatusEl) {
      const nextText = activeBlend.length > 0
        ? `Selected Custom Blend: ${PDP_STATE.product.name} + ${activeBlend.map(o => o.name).join(' + ')}`
        : 'Single Note Selected. Click 1–2 notes above to craft a custom blend.';
      if (cache.blendStatusEl.textContent !== nextText) cache.blendStatusEl.textContent = nextText;
    }
  }
}

window.selectNfDecant = function(size, price) {
  PDP_STATE.format = 'decant';
  PDP_STATE.size = size;
  PDP_STATE.activeVariant = null;
  PDP_STATE.calculatedPrice = price || (size === '10ml' ? PDP_STATE.product.decantPrices?.['10ml'] : PDP_STATE.product.decantPrices?.['5ml']);
  syncPDPSelectorActiveStates();
  updatePDPPriceDisplay();
};

window.selectNfVariant = function(variantId) {
  const p = PDP_STATE.product;
  const v = p.variants?.find(item => item.id === variantId);
  if (!v) return;

  PDP_STATE.activeVariant = v;
  PDP_STATE.format = /tester/i.test(v.edition) ? 'tester' : (/miniature/i.test(v.edition) ? 'miniature' : (/set/i.test(v.edition) ? 'set' : 'bottle'));
  PDP_STATE.size = v.size || '100ML';
  PDP_STATE.calculatedPrice = (p.priceOnRequest && v.id === p.id) ? null : v.price;
  PDP_STATE.regularPrice = v.regularPrice;

  syncPDPSelectorActiveStates();
  updatePDPPriceDisplay();
};

window.selectNfFormat = function(fmt) {
  PDP_STATE.format = fmt;
  const p = PDP_STATE.product;
  if (fmt === 'decant') {
    PDP_STATE.activeVariant = null;
    const firstDecant = getFirstPositiveDecant(p.decantPrices);
    PDP_STATE.size = firstDecant ? firstDecant.size : '10ml';
    PDP_STATE.calculatedPrice = firstDecant ? firstDecant.price : 0;
  } else {
    PDP_STATE.size = p.size || '100ML';
    PDP_STATE.calculatedPrice = p.priceOnRequest ? null : p.sellPriceBdt;
  }
  syncPDPSelectorActiveStates();
  updatePDPPriceDisplay();
};

window.selectNfSize = function(size, price) {
  PDP_STATE.size = size;
  const p = PDP_STATE.product;

  if (p.range === 'atelier' && EXPLORE_STATE.activeBlendOils.length > 0) {
    // Preserve custom blend calculation with new size
    const oils = [p, ...EXPLORE_STATE.activeBlendOils];
    const totalCost = oils.reduce((sum, o) => sum + (o.sellPrices?.[size] || o.startingPrice || 1000), 0);
    const avgSell = Math.round(totalCost / oils.length);
    PDP_STATE.calculatedPrice = Math.round((avgSell + 250) / 50) * 50;
  } else {
    PDP_STATE.calculatedPrice = p.sellPrices?.[size] || p.startingPrice;
  }

  syncPDPSelectorActiveStates();
  updatePDPPriceDisplay();
};

window.toggleBlendOil = function(oilId) {
  const oil = CATALOG_DATA.byId.get(oilId);
  if (!oil) return;

  const idx = EXPLORE_STATE.activeBlendOils.findIndex(o => o.id === oilId);
  if (idx !== -1) {
    EXPLORE_STATE.activeBlendOils.splice(idx, 1);
  } else {
    if (EXPLORE_STATE.activeBlendOils.length >= 2) {
      EXPLORE_STATE.activeBlendOils.shift();
    }
    EXPLORE_STATE.activeBlendOils.push(oil);
  }

  // Recalculate blend price
  const p = PDP_STATE.product;
  const size = PDP_STATE.size || '50ml';

  if (EXPLORE_STATE.activeBlendOils.length > 0) {
    const oils = [p, ...EXPLORE_STATE.activeBlendOils];
    const totalCost = oils.reduce((sum, o) => sum + (o.sellPrices?.[size] || o.startingPrice || 1000), 0);
    const avgSell = Math.round(totalCost / oils.length);
    PDP_STATE.calculatedPrice = Math.round((avgSell + 250) / 50) * 50; // + ৳250 formulation fee, rounded to nearest ৳50
  } else {
    PDP_STATE.calculatedPrice = p.sellPrices?.[size] || p.startingPrice;
  }

  syncPDPSelectorActiveStates();
  updatePDPPriceDisplay();
};

window.openWholesaleModal = function() {
  const p = PDP_STATE.product;
  const quote = p ? (p.wholesalePriceBdt || 10000) : 18000;
  const modal = document.getElementById('nf-wholesale-modal');
  const nameEl = document.getElementById('nf-ws-name');
  const quoteEl = document.getElementById('nf-ws-quote');
  const waBtn = document.getElementById('nf-ws-whatsapp');

  if (nameEl) {
    nameEl.textContent = p ? (p.name + (p.inspiredBy ? ` (Inspired by ${p.inspiredBy})` : '')) : 'Nefertum Pure Extrait Compounds';
  }
  if (quoteEl) quoteEl.textContent = formatBdt(quote);
  if (waBtn) {
    const msg = encodeURIComponent(p
      ? `Hello Nefertum Atelier, I would like to inquire about a 1kg Bulk Wholesale trade order for "${p.name}" (Estimated Quote: ${formatBdt(quote)}).`
      : 'Hello Nefertum Atelier, I would like to inquire about B2B bulk 1kg compound trade orders.');
    waBtn.href = `https://wa.me/8801711000001?text=${msg}`;
  }
  if (modal) {
    const show = () => {
      const alreadyOpen = modal.style.display === 'flex';
      if (!alreadyOpen && document.activeElement && document.activeElement !== document.body && !modal.contains(document.activeElement)) {
        wholesaleReturnFocusEl = document.activeElement;
      }
      if (!alreadyOpen) modal.style.display = 'flex';
      if (document.body.style.overflow !== 'hidden') syncScrollLock();
      if (!deactivateWholesaleA11y && window.NefertumStore?.activateModalA11y) {
        deactivateWholesaleA11y = window.NefertumStore.activateModalA11y(modal, {
          initialFocus: () => modal.querySelector('.nf-drawer-close, button')
        });
      }
    };
    if (document.documentElement.classList.contains('nf-explore-css-ready')) {
      show();
    } else {
      ensureExploreCssReady().then(show);
    }
  }
};

window.closeWholesaleModal = function() {
  if (pendingWholesaleA11yRaf) {
    cancelAnimationFrame(pendingWholesaleA11yRaf);
    pendingWholesaleA11yRaf = 0;
  }
  const modal = document.getElementById('nf-wholesale-modal');
  const wasOpen = Boolean(modal && modal.style.display && modal.style.display !== 'none');
  if (modal && modal.style.display !== 'none') modal.style.display = 'none';
  if (deactivateWholesaleA11y) {
    deactivateWholesaleA11y({ restoreFocus: false });
    deactivateWholesaleA11y = null;
  }
  const target = wholesaleReturnFocusEl;
  wholesaleReturnFocusEl = null;
  if (wasOpen && target && document.contains(target) && typeof target.focus === 'function' && !target.closest('[hidden], [inert]')) {
    try { target.focus({ preventScroll: true }); } catch (_) {}
  }
  const exploreLocked = Boolean(
    document.getElementById('nf-explore-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-filter-drawer')?.classList.contains('is-open')
  );
  if (!exploreLocked || document.body.style.overflow !== 'hidden') {
    syncScrollLock();
  }
};

// ============================================================================
// NEFERTUM CART INTEGRATION & FLY-TO-BAG ANIMATION
// ============================================================================
export function updateNfBagBadge() {
  const countEl = document.getElementById('nf-bag-count');
  const pdpCountEl = document.getElementById('nf-pdp-bag-count');
  const bagPicsEl = document.getElementById('nf-bag-pics');
  const pdpBagPicsEl = document.getElementById('nf-pdp-bag-pics');
  const cart = window.NefertumStore?.STATE?.cart || [];
  const totalQty = cart.reduce((sum, item) => sum + (item.qty || 1), 0);

  if (countEl) {
    countEl.textContent = String(totalQty);
    countEl.style.display = totalQty > 0 ? 'inline-flex' : 'none';
  }
  if (pdpCountEl) {
    pdpCountEl.textContent = String(totalQty);
    pdpCountEl.style.display = totalQty > 0 ? 'inline-flex' : 'none';
  }

  // Render Nf-style avatar thumbnail stack (.cartpill__pics)
  const renderPics = (container) => {
    if (!container) return;
    if (totalQty === 0) {
      container.innerHTML = '';
      container.style.display = 'none';
      return;
    }
    const uniquePics = [];
    for (const it of cart) {
      const pic = sanitizeImageUrl(it.photo || it.image);
      if (pic && !uniquePics.includes(pic)) {
        uniquePics.push(pic);
        if (uniquePics.length >= 3) break;
      }
    }
    if (uniquePics.length > 0) {
      container.innerHTML = '';
      for (const p of uniquePics) {
        const span = document.createElement('span');
        const ext = isExternalBottleUrl(p);
        span.className = ext ? 'nf-cartpill__pic is-bottle-photo' : 'nf-cartpill__pic';
        span.setAttribute('aria-hidden', 'true');
        span.style.backgroundImage = `url("${ext ? p : (toLocalWebpUrl(p, { thumb: true }) || p)}")`;
        container.appendChild(span);
      }
      container.style.display = 'inline-flex';
    } else {
      container.innerHTML = '';
      container.style.display = 'none';
    }
  };

  renderPics(bagPicsEl);
  renderPics(pdpBagPicsEl);
}
window.updateNfBagBadge = updateNfBagBadge;

function bumpBagButton(bagBtn) {
  if (!bagBtn) return;
  bagBtn.classList.remove('nf-btn-bag--bump');
  void bagBtn.offsetWidth;
  bagBtn.classList.add('nf-btn-bag--bump');
  setTimeout(() => bagBtn.classList.remove('nf-btn-bag--bump'), 400);
}

function flyToBag(sourceEl, imgSrc) {
  const bagBtn = (document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')
    ? document.getElementById('nf-btn-bag-pdp')
    : null) ||
    document.getElementById('nf-btn-bag') ||
    document.getElementById('nav-bag-btn') ||
    document.querySelector('.nav__cart-btn');
  if (!bagBtn) return;

  const safeImgSrc = sanitizeImageUrl(imgSrc);
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || !sourceEl || !safeImgSrc) {
    bumpBagButton(bagBtn);
    return;
  }

  const from = sourceEl.getBoundingClientRect();
  const to = bagBtn.getBoundingClientRect();

  const flyer = document.createElement('div');
  flyer.className = 'nf-flyer';
  const size = Math.min(80, Math.max(48, from.width * 0.35));
  flyer.style.cssText = `
    position: fixed;
    z-index: 100000;
    left: ${from.left + from.width / 2 - size / 2}px;
    top: ${from.top + from.height / 2 - size / 2}px;
    width: ${size}px;
    height: ${size}px;
    border-radius: 50%;
    background-size: cover;
    background-position: center;
    border: 2px solid var(--gold, #d4af37);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
    pointer-events: none;
    transition: transform 0.65s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.65s ease-in;
  `;
  flyer.style.backgroundImage = `url("${toLocalWebpUrl(safeImgSrc, { thumb: true }) || safeImgSrc}")`;
  document.body.appendChild(flyer);

  flyer.getBoundingClientRect();

  const deltaX = (to.left + to.width / 2) - (from.left + from.width / 2);
  const deltaY = (to.top + to.height / 2) - (from.top + from.height / 2);

  flyer.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(0.2) rotate(15deg)`;
  flyer.style.opacity = '0.3';

  setTimeout(() => {
    flyer.remove();
    bumpBagButton(bagBtn);
  }, 650);
}

// Nf Quick Size Resolver & Micro-Popover
function getProductQuickOptions(item) {
  const options = [];
  if (!item) return options;
  if (item.range === 'curated') {
    if (item.decantPrices && typeof item.decantPrices === 'object') {
      const p5 = Number(item.decantPrices['5ml']);
      if (Number.isFinite(p5) && p5 > 0) {
        options.push({
          label: '5ml Decant',
          formatKey: 'decant',
          format: 'Decant Atomizer (5ml)',
          sizeMl: 5,
          price: p5
        });
      }
      const p10 = Number(item.decantPrices['10ml']);
      if (Number.isFinite(p10) && p10 > 0) {
        options.push({
          label: '10ml Travel',
          formatKey: 'decant',
          format: 'Decant Atomizer (10ml)',
          sizeMl: 10,
          price: p10
        });
      }
      for (const [szKey, rawVal] of Object.entries(item.decantPrices)) {
        if (szKey === '5ml' || szKey === '10ml') continue;
        const val = Number(rawVal);
        if (Number.isFinite(val) && val > 0) {
          options.push({
            label: `${szKey} Decant`,
            formatKey: 'decant',
            format: `Decant Atomizer (${szKey})`,
            sizeMl: parseInt(szKey, 10) || 5,
            price: val
          });
        }
      }
    }
    const bottlePrice = Number(item.sellPriceBdt || 0);
    if (!item.priceOnRequest && Number.isFinite(bottlePrice) && bottlePrice > 0) {
      const bottleSize = item.bottleSizeMl || 100;
      options.push({
        label: `${bottleSize}ml Flacon`,
        formatKey: 'bottle',
        format: `Flacon (${bottleSize}ml)`,
        sizeMl: bottleSize,
        price: bottlePrice
      });
    }
  } else {
    // expressions or atelier
    if (item.sellPrices && typeof item.sellPrices === 'object') {
      const sizes = ['6ml', '30ml', '50ml', '100ml'];
      for (const sz of sizes) {
        const szPrice = Number(item.sellPrices[sz]);
        if (Number.isFinite(szPrice) && szPrice > 0) {
          const isPocket = sz === '6ml';
          options.push({
            label: isPocket ? '6ml Attar' : `${sz} Flacon`,
            formatKey: isPocket ? 'pocket' : 'bottle',
            format: isPocket ? 'Pocket Attar (6ml)' : `Flacon (${sz})`,
            sizeMl: parseInt(sz, 10),
            price: szPrice
          });
        }
      }
    }
    if (options.length === 0 && !item.priceOnRequest) {
      const fallbackPrice = Number(item.sellPrices?.['50ml'] || item.startingPrice || item.sellPriceBdt || 0);
      if (Number.isFinite(fallbackPrice) && fallbackPrice > 0) {
        options.push({
          label: `${item.bottleSizeMl || 50}ml Flacon`,
          formatKey: 'bottle',
          format: `Flacon (${item.bottleSizeMl || 50}ml)`,
          sizeMl: item.bottleSizeMl || 50,
          price: fallbackPrice
        });
      }
    }
  }
  return options;
}

let activeQsizePop = null;
function closeQsizePop({ restoreFocus = false } = {}) {
  const closingPop = activeQsizePop;
  const sourceBtn = closingPop?._sourceBtn || null;
  if (closingPop) {
    if (sourceBtn) {
      sourceBtn.setAttribute('aria-expanded', 'false');
    }
    closingPop.remove();
    activeQsizePop = null;
  }
  document.querySelectorAll('.nf-qsize-pop, #nf-qsize-pop').forEach(el => el.remove());
  if (restoreFocus && sourceBtn && document.contains(sourceBtn) && typeof sourceBtn.focus === 'function' && !sourceBtn.closest('[hidden], [inert]')) {
    try { sourceBtn.focus({ preventScroll: true }); } catch (_) {}
  }
}

function executeNfAdd(item, opt, sourceBtn) {
  const willNavigateToPdp = !opt || !Number.isFinite(Number(opt.price)) || Number(opt.price) <= 0;
  closeQsizePop({ restoreFocus: !willNavigateToPdp });
  if (willNavigateToPdp) {
    showNfToast('Price is available on inquiry — opening fragrance details.');
    if (item?.id) {
      window.location.hash = `#/product/${encodeURIComponent(item.id)}`;
    }
    return;
  }
  const card = sourceBtn?.closest('.nf-card, .nf-related-card');
  const imgEl = card?.querySelector('.nf-card__img, .nf-related-card__media img');
  const imgSrc = getFlaconImage(item);

  const itemToAdd = {
    id: item.id,
    name: item.name,
    range: item.range || 'curated',
    formatKey: opt.formatKey,
    format: opt.format,
    sizeMl: opt.sizeMl,
    price: opt.price,
    image: imgSrc
  };

  if (window.NefertumStore?.addToBag) {
    window.NefertumStore.addToBag(itemToAdd);
    flyToBag(imgEl || sourceBtn, imgSrc);
    updateNfBagBadge();
  } else {
    alert(`Added ${itemToAdd.name} (${itemToAdd.format}) to your bag — ${formatBdt(itemToAdd.price)}`);
  }
}

window.nfQuickAdd = function(id, btn) {
  const item = CATALOG_DATA.byId.get(id);
  if (!item) return;

  const options = getProductQuickOptions(item);
  if (options.length === 0) {
    closeQsizePop();
    window.location.hash = `#/product/${encodeURIComponent(item.id)}`;
    return;
  }
  if (options.length === 1) {
    executeNfAdd(item, options[0], btn);
    return;
  }

  // If already open for this button, toggle off
  if (activeQsizePop && activeQsizePop._sourceBtn === btn) {
    closeQsizePop({ restoreFocus: true });
    return;
  }
  closeQsizePop();

  const pop = document.createElement('div');
  pop.className = 'nf-qsize-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', `Select size for ${item.name || 'fragrance'}`);
  pop._sourceBtn = btn;
  if (btn) {
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'true');
  }
  pop.innerHTML = `
    <small class="nf-qsize-pop__title">Select Size</small>
    <div class="nf-qsize-pop__options">
      ${options.map((opt, i) => `
        <button type="button" class="nf-qsize-btn" data-opt-idx="${i}">
          <span>${escapeHtml(opt.label)}</span>
          <b>${formatBdt(opt.price)}</b>
        </button>
      `).join('')}
    </div>
  `;

  document.body.appendChild(pop);
  activeQsizePop = pop;

  // Position popover relative to button
  const rect = btn.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  let top = rect.bottom + 6;
  let left = rect.right - popRect.width;
  if (left < 10) left = 10;
  if (left + popRect.width > window.innerWidth - 10) left = window.innerWidth - popRect.width - 10;
  if (top + popRect.height > window.innerHeight - 10) top = rect.top - popRect.height - 6;

  pop.style.top = `${Math.max(10, top)}px`;
  pop.style.left = `${Math.max(10, left)}px`;

  const optButtons = Array.from(pop.querySelectorAll('.nf-qsize-btn'));
  optButtons.forEach((optBtn, btnIdx) => {
    optBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = parseInt(optBtn.dataset.optIdx, 10);
      const selectedOpt = options[idx];
      if (selectedOpt) {
        executeNfAdd(item, selectedOpt, btn);
      }
    });
    optBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        optButtons[(btnIdx + 1) % optButtons.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        optButtons[(btnIdx - 1 + optButtons.length) % optButtons.length]?.focus();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const nextIdx = e.shiftKey
          ? (btnIdx - 1 + optButtons.length) % optButtons.length
          : (btnIdx + 1) % optButtons.length;
        optButtons[nextIdx]?.focus();
      }
    });
  });

  if (optButtons[0]) {
    try { optButtons[0].focus({ preventScroll: true }); } catch (_) {}
  }
};

window.addEventListener('click', (e) => {
  if (activeQsizePop && !activeQsizePop.contains(e.target) && !e.target.closest('.nf-card__quick-add, .nf-related-card__quick-add')) {
    closeQsizePop();
  }
});

function handlePDPAddToBag() {
  const p = PDP_STATE.product;
  if (!p) return;
  if (!(Number(PDP_STATE.calculatedPrice) > 0)) return;

  const isBlend = p.range === 'atelier' && EXPLORE_STATE.activeBlendOils.length > 0;
  const blendOilIds = isBlend ? [p.id, ...EXPLORE_STATE.activeBlendOils.map(o => o.id)] : null;
  const blendTitle = isBlend
    ? `${p.name} Custom Blend (${[p.name, ...EXPLORE_STATE.activeBlendOils.map(o => o.name)].join(' · ')})`
    : (PDP_STATE.activeVariant ? `${p.name} (${PDP_STATE.activeVariant.edition})` : p.name);

  const formatLabel = PDP_STATE.format === 'decant'
    ? `Decant Atomizer (${PDP_STATE.size})`
    : (PDP_STATE.activeVariant ? `${PDP_STATE.activeVariant.edition} (${PDP_STATE.size})` : `Flacon (${PDP_STATE.size})`);

  const itemToAdd = {
    id: isBlend ? `${p.id}-blend` : (PDP_STATE.activeVariant ? PDP_STATE.activeVariant.id : p.id),
    name: blendTitle,
    range: p.range,
    formatKey: PDP_STATE.format,
    format: formatLabel,
    sizeMl: parseInt(PDP_STATE.size) || (p.bottleSizeMl || 50),
    price: PDP_STATE.calculatedPrice,
    image: getFlaconImage(p),
    ...(blendOilIds ? { blendOilIds } : {})
  };

  if (window.NefertumStore?.addToBag) {
    window.NefertumStore.addToBag(itemToAdd);
    const heroImg = document.getElementById('nf-pdp-main-img');
    const addBtn = document.getElementById('nf-pdp-add-btn');
    flyToBag(heroImg || addBtn, itemToAdd.image);
    updateNfBagBadge();
  } else {
    alert(`Added ${itemToAdd.name} (${itemToAdd.format}) to your bag — ${formatBdt(itemToAdd.price)}`);
  }
}

// ============================================================================
// 5. UNIVERSAL ACCORDS, METRICS & PATRON IMPRESSIONS SUITE
// ============================================================================
const NOTE_ACCORD_SYNONYMS = [
  { re: /\b(agarwood|oud|dehn al oud)\b/i, accord: 'oud' },
  { re: /\b(lotus|water lily|aquatic|petrichor|rain|marine|sea salt|calone)\b/i, accord: 'aquatic' },
  { re: /\b(rose|taif|geranium|peony)\b/i, accord: 'rose' },
  { re: /\b(jasmine|tuberose|orange blossom|neroli|gardenia)\b/i, accord: 'white floral' },
  { re: /\b(floral|blossom|magnolia|lily)\b/i, accord: 'floral' },
  { re: /\b(iris|orris|violet|powder|heliotrope|cashmere)\b/i, accord: 'powdery' },
  { re: /\b(sandalwood|cedar|vetiver|birch|patchouli|oak|cypress|pine|wood|woods|woody)\b/i, accord: 'woody' },
  { re: /\b(bergamot|lemon|lime|mandarin|orange|grapefruit|yuzu|citron|citrus)\b/i, accord: 'citrus' },
  { re: /\b(cardamom|saffron|cinnamon|clove|nutmeg|pink pepper|black pepper|pepper|ginger|spice|spicy)\b/i, accord: 'warm spicy' },
  { re: /\b(ambergris|labdanum|benzoin|frankincense|myrrh|resin|amber|olibanum|incense)\b/i, accord: 'amber' },
  { re: /\b(vanilla|tonka|cacao|cocoa|chocolate|honey|caramel|praline|gourmand|sweet)\b/i, accord: 'sweet' },
  { re: /\b(musk|musky|ambroxan|iso e super)\b/i, accord: 'musky' },
  { re: /\b(leather|suede|birch tar)\b/i, accord: 'leather' },
  { re: /\b(smoke|smoked|smoky|tobacco)\b/i, accord: 'smoky' },
  { re: /\b(moss|earthy|soil|truffle|root)\b/i, accord: 'earthy' },
  { re: /\b(lavender|sage|rosemary|basil|mint|herb|aromatic)\b/i, accord: 'aromatic' }
];

function deriveFallbackAccords(product) {
  const scores = new Map();
  const bump = (accordName, pts) => {
    const key = String(accordName || '').trim().toLowerCase();
    if (!key) return;
    if (!ACCORD_PALETTE[key]) return;
    scores.set(key, (scores.get(key) || 0) + pts);
  };

  const notesObj = product?.notes;
  const noteParts = [];
  if (Array.isArray(notesObj)) {
    noteParts.push(...notesObj.map(n => [String(n || ''), 2]));
  } else if (notesObj && typeof notesObj === 'object') {
    for (const [tier, val] of Object.entries(notesObj)) {
      const w = tier === 'heart' ? 3 : tier === 'base' ? 3 : 2;
      const str = Array.isArray(val) ? val.join(', ') : String(val || '');
      if (str) noteParts.push([str, w]);
    }
  }
  const metaText = [product?.name, product?.family, product?.sub, product?.description].filter(Boolean).join(' ');
  if (metaText) noteParts.push([metaText, 1]);

  for (const [text, w] of noteParts) {
    for (const { re, accord } of NOTE_ACCORD_SYNONYMS) {
      if (re.test(text)) bump(accord, w);
    }
  }
  if (product?.family) {
    const fam = String(product.family).toLowerCase();
    const famMap = { oriental: 'warm spicy', gourmand: 'sweet', fresh: 'citrus' };
    bump(ACCORD_PALETTE[fam] ? fam : famMap[fam], 3);
  }
  const sorted = Array.from(scores.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!sorted.length) return [];
  const maxScore = sorted[0][1] || 1;
  return sorted.map(([name, sc], idx) => ({
    name,
    weight: Math.max(32, Math.round((sc / maxScore) * 100) - idx * 4)
  }));
}

function renderUniversalAccordCards(product) {
  const container = document.getElementById('nf-accord-cards-container');
  if (!container) return;

  const explicitAccords = Array.isArray(product.stats?.accords) && product.stats.accords.length > 0
    ? product.stats.accords
    : [];
  const accords = explicitAccords.length > 0 ? explicitAccords : deriveFallbackAccords(product);

  if (accords.length === 0) {
    container.innerHTML = `<p style="font-size:12px;color:var(--muted);padding:8px">Artisanal proprietary formulation.</p>`;
    return;
  }

  container.innerHTML = accords.map((a, idx) => {
    const rawName = (a.name || '').toLowerCase();
    const displayName = rawName.replace(/(?:^|\s|-)\b\w/g, c => c.toUpperCase());
    const pal = getAccessibleAccordStyle(rawName, a.color, a.textColor);
    const bg = pal.bg;
    const text = pal.text;
    const weight = Math.round(a.weight || Math.max(25, 100 - idx * 15));

    return `
      <div class="nf-accord-bar-row" data-accord="${escapeHtml(rawName)}" role="button" tabindex="0" title="Explore all ${escapeHtml(displayName)} fragrances">
        <div class="nf-accord-bar-fill" style="width: ${Math.max(18, weight)}%; background: ${bg}; color: ${text};">
          <span class="nf-accord-bar-name">${escapeHtml(displayName)}</span>
          <span class="nf-accord-bar-metric">${weight}% ↗</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderPerformanceMetrics(product) {
  const m = product.stats?.metrics || {};
  const sillValEl = document.getElementById('nf-metric-sill-val');
  const sillFillEl = document.getElementById('nf-metric-sill-fill');
  const sillBarEl = document.getElementById('nf-metric-sill-bar');
  const longValEl = document.getElementById('nf-metric-long-val');
  const longFillEl = document.getElementById('nf-metric-long-fill');
  const longBarEl = document.getElementById('nf-metric-long-bar');

  const sillageScore = Math.round(m.sillage?.score || 82);
  const longevityScore = Math.round(m.longevity?.score || 88);
  const sillageRating = m.sillage?.rating || 'Magnetic Presence';
  const longevityRating = m.longevity?.rating || '14+ Hours on Skin';

  if (sillValEl) sillValEl.textContent = sillageRating;
  if (sillFillEl) sillFillEl.style.width = `${sillageScore}%`;
  if (sillBarEl) {
    sillBarEl.setAttribute('aria-valuenow', String(sillageScore));
    sillBarEl.setAttribute('aria-valuetext', sillageRating);
  }

  if (longValEl) longValEl.textContent = longevityRating;
  if (longFillEl) longFillEl.style.width = `${longevityScore}%`;
  if (longBarEl) {
    longBarEl.setAttribute('aria-valuenow', String(longevityScore));
    longBarEl.setAttribute('aria-valuetext', longevityRating);
  }
}

window.filterByAccord = function(accordName) {
  const current = (EXPLORE_STATE.accord || 'all').toLowerCase();
  const target = (accordName || '').toLowerCase();
  if (current === target) {
    window.location.hash = '#/explore';
  } else {
    window.location.hash = `#/explore?accord=${encodeURIComponent(accordName)}`;
  }
};

const REVIEWS_PAGE_SIZE = 20;
const REVIEW_DATE_FORMATTER = new Intl.DateTimeFormat('en-BD', {
  timeZone: 'Asia/Dhaka',
  day: 'numeric',
  month: 'short',
  year: 'numeric'
});
let activeReviewsProductId = null;
let activeReviewsVisibleCount = REVIEWS_PAGE_SIZE;

function formatReviewDate(createdAt) {
  if (!createdAt) return 'Verified Archive';
  const d = new Date(createdAt);
  return Number.isNaN(d.getTime()) ? 'Verified Archive' : REVIEW_DATE_FORMATTER.format(d);
}

function renderReviewItemHtml(r) {
  const author = escapeHtml(r.authorName || r.customerName || 'Anonymous Patron');
  const title = escapeHtml(r.title || 'Wear Impression');
  const body = escapeHtml(r.body || r.comment || '');
  const rating = Math.min(5, Math.max(1, Number(r.rating) || 5));
  const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
  const dateStr = formatReviewDate(r.createdAt);

  const fmtBadge = (r.format || r.formatPurchased)
    ? `<span class="nf-review-item__format s-mono">${escapeHtml(r.format || r.formatPurchased)}</span>`
    : '';

  return `
    <div class="nf-review-item">
      <div class="nf-review-item__head">
        <div class="nf-review-item__author-row">
          <span class="nf-review-item__author">${author}</span>
          ${r.verifiedPurchase === true ? '<span class="nf-review-item__badge">✓ Verified Patron</span>' : ''}
          ${fmtBadge}
        </div>
        <span class="nf-review-item__date s-mono">${dateStr}</span>
      </div>
      <div class="nf-review-item__rating-row">
        <span class="nf-review-item__stars">${stars}</span>
        <span class="nf-review-item__score s-mono">${rating}.0 / 5.0</span>
      </div>
      <h3 class="nf-review-item__title">${title}</h3>
      <p class="nf-review-item__body">${body}</p>
    </div>
  `;
}

function reviewDedupeKey(r) {
  return `${(r?.authorName || '').toLowerCase()}|${(r?.title || '').toLowerCase()}|${(r?.comment || r?.body || '').slice(0, 40).toLowerCase()}`;
}

async function loadProductReviews(productId, prefetchedSummary = null) {
  const listEl = document.getElementById('nf-reviews-list');
  const subEl = document.getElementById('nf-reviews-sub');
  const scoreEl = document.getElementById('nf-reviews-score');
  const countEl = document.getElementById('nf-reviews-count-text');
  if (!listEl) return;

  if (activeReviewsProductId !== productId) {
    activeReviewsProductId = productId;
    activeReviewsVisibleCount = REVIEWS_PAGE_SIZE;
  }

  let serverSummary = null;
  let loadMoreInFlight = false;

  function renderReviewsData(summary) {
    const reviews = Array.isArray(summary?.reviews) ? summary.reviews : [];
    const total = Math.max(Number(summary?.totalReviews ?? 0), reviews.length);

    if (total === 0 || reviews.length === 0) {
      if (scoreEl) scoreEl.textContent = '—';
      if (countEl) countEl.textContent = '/ 5 (0 reviews)';
      if (subEl) subEl.textContent = 'Be the first patron to record your scent impression for this flacon.';
      listEl.innerHTML = `
        <div class="nf-review-empty">
          <span class="nf-review-empty-icon">𓋹</span>
          <p class="nf-review-empty-text">No impressions recorded yet. Share your wear experience above.</p>
        </div>
      `;
      return;
    }

    const avg = summary.averageRating && summary.averageRating > 0 ? Number(summary.averageRating).toFixed(1) : '5.0';
    if (scoreEl) scoreEl.textContent = avg;
    if (countEl) countEl.textContent = `/ 5 (${total} review${total === 1 ? '' : 's'})`;
    if (subEl) subEl.textContent = `${total} verified patron impression${total === 1 ? '' : 's'} recorded for this composition.`;

    let renderedCount = Math.min(reviews.length, activeReviewsVisibleCount);
    const remaining = Math.max(0, total - renderedCount);
    const loadMoreHtml = remaining > 0
      ? `<div class="nf-pagination" id="nf-reviews-load-more-wrap"><button type="button" class="nf-load-btn" id="nf-reviews-load-more">Load more reviews (${remaining} remaining)</button></div>`
      : '';

    listEl.innerHTML = reviews.slice(0, renderedCount).map(renderReviewItemHtml).join('') + loadMoreHtml;

    const loadMoreBtn = document.getElementById('nf-reviews-load-more');
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', async () => {
        if (loadMoreInFlight) return;
        const wrap = document.getElementById('nf-reviews-load-more-wrap');
        if (!wrap) return;

        // Serve already-buffered items immediately with zero network cost
        if (reviews.length > renderedCount) {
          const nextEnd = Math.min(reviews.length, renderedCount + REVIEWS_PAGE_SIZE);
          const nextHtml = reviews.slice(renderedCount, nextEnd).map(renderReviewItemHtml).join('');
          renderedCount = nextEnd;
          activeReviewsVisibleCount = Math.max(activeReviewsVisibleCount, renderedCount);
          wrap.insertAdjacentHTML('beforebegin', nextHtml);
          const left = Math.max(0, total - renderedCount);
          if (left <= 0 && !summary?.pagination?.hasMore) {
            wrap.remove();
          } else {
            loadMoreBtn.textContent = `Load more reviews (${left} remaining)`;
          }
          return;
        }

        // Fetch next server page on demand
        const serverHasMore = summary?.pagination?.hasMore !== undefined
          ? Boolean(summary.pagination.hasMore)
          : (total > reviews.length);
        if (!serverHasMore) {
          wrap.remove();
          return;
        }

        const reqOffset = Number.isFinite(summary?.serverNextOffset)
          ? summary.serverNextOffset
          : serverReviews.length;
        loadMoreInFlight = true;
        loadMoreBtn.disabled = true;
        loadMoreBtn.textContent = 'Loading more reviews...';

        try {
          const pageRes = await fetch(
            `/api/reviews/${encodeURIComponent(productId)}?limit=${REVIEWS_PAGE_SIZE}&offset=${encodeURIComponent(reqOffset)}`
          );
          if (!pageRes.ok) throw new Error(`HTTP ${pageRes.status}`);
          const pageData = JSON.parse(await pageRes.text());
          const pdpActive = document.getElementById('nf-pdp-overlay')?.classList.contains('is-active');
          if (PDP_STATE.product?.id !== productId || !pdpActive) return;

          const incoming = Array.isArray(pageData.reviews) ? pageData.reviews : [];
          const seen = new Set(reviews.map(reviewDedupeKey));
          const fresh = [];
          for (const item of incoming) {
            const k = reviewDedupeKey(item);
            if (!seen.has(k)) {
              seen.add(k);
              fresh.push(item);
              reviews.push(item);
            }
          }
          serverReviews = [...serverReviews, ...incoming];
          const nextTotal = Math.max(Number(pageData.totalReviews ?? total), reviews.length);
          const nextOffset = pageData.pagination
            ? pageData.pagination.offset + incoming.length
            : reqOffset + incoming.length;
          summary.totalReviews = nextTotal;
          summary.serverNextOffset = nextOffset;
          summary.pagination = pageData.pagination || {
            hasMore: nextOffset < nextTotal && incoming.length > 0
          };
          if (pageData.averageRating !== undefined) summary.averageRating = pageData.averageRating;
          setCachedReviews(productId, summary);

          if (fresh.length > 0) {
            const appendHtml = fresh.map(renderReviewItemHtml).join('');
            wrap.insertAdjacentHTML('beforebegin', appendHtml);
            renderedCount = reviews.length;
            activeReviewsVisibleCount = Math.max(activeReviewsVisibleCount, renderedCount);
          }

          const left = Math.max(0, nextTotal - renderedCount);
          if (left <= 0 || !summary.pagination.hasMore || incoming.length === 0) {
            wrap.remove();
          } else {
            loadMoreBtn.disabled = false;
            loadMoreBtn.textContent = `Load more reviews (${left} remaining)`;
          }
        } catch (err) {
          console.error('Failed to load more reviews:', err);
          if (loadMoreBtn.isConnected) {
            loadMoreBtn.disabled = false;
            const left = Math.max(0, total - renderedCount);
            loadMoreBtn.textContent = `Load more reviews (${left} remaining)`;
          }
          if (typeof showNfToast === 'function') {
            showNfToast('Could not load more reviews. Please try again.');
          }
        } finally {
          loadMoreInFlight = false;
        }
      });
    }
  }

  // Reuse server-returned summary (e.g. from POST /api/reviews?limit=20) or in-memory LRU cache (<5ms)
  let serverReviews = [];
  let cached;
  if (prefetchedSummary && typeof prefetchedSummary === 'object' && Array.isArray(prefetchedSummary.reviews)) {
    serverSummary = {
      ...prefetchedSummary,
      reviews: [...prefetchedSummary.reviews],
      serverNextOffset: prefetchedSummary.pagination
        ? prefetchedSummary.pagination.offset + prefetchedSummary.reviews.length
        : prefetchedSummary.reviews.length
    };
    serverReviews = [...serverSummary.reviews];
    setCachedReviews(productId, serverSummary);
    renderReviewsData(serverSummary);
  } else if ((cached = getCachedReviews(productId)) !== undefined) {
    serverSummary = cached;
    serverReviews = Array.isArray(cached.reviews) ? [...cached.reviews] : [];
    renderReviewsData(cached);
  } else {
    listEl.innerHTML = `<div style="text-align:center;padding:24px;color:var(--muted);font-size:13px">Loading patron impressions...</div>`;
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(productId)}?limit=${REVIEWS_PAGE_SIZE}&offset=0`);
      if (res.ok) {
        const data = JSON.parse(await res.text());
        const rawSummary = data.summary || (Array.isArray(data.reviews) ? data : { totalReviews: 0, averageRating: 0, reviews: [] });
        const summary = {
          ...rawSummary,
          reviews: Array.isArray(rawSummary.reviews) ? [...rawSummary.reviews] : [],
          serverNextOffset: rawSummary.pagination
            ? rawSummary.pagination.offset + (Array.isArray(rawSummary.reviews) ? rawSummary.reviews.length : 0)
            : (Array.isArray(rawSummary.reviews) ? rawSummary.reviews.length : 0)
        };
        serverSummary = summary;
        serverReviews = [...summary.reviews];
        setCachedReviews(productId, summary);
        const pdpActive = document.getElementById('nf-pdp-overlay')?.classList.contains('is-active');
        if (PDP_STATE.product?.id === productId && pdpActive) {
          renderReviewsData(summary);
        }
      }
    } catch (err) {
      console.error('Failed to load reviews:', err);
      const pdpActive = document.getElementById('nf-pdp-overlay')?.classList.contains('is-active');
      if (PDP_STATE.product?.id === productId && pdpActive) {
        listEl.innerHTML = `<div style="text-align:center;padding:16px;color:var(--muted);font-size:12px">Unable to load patron reviews.</div>`;
      }

    }
  }

  if (PDP_STATE.product?.id !== productId) return;

  // Subscribe to live public Firestore reviews for this fragrance
  if (typeof window.__nfReviewsUnsub === 'function') {
    window.__nfReviewsUnsub();
    window.__nfReviewsUnsub = null;
  }
  if (window.NefertumFirebase?.subscribeProductReviews) {
    window.__nfReviewsUnsub = window.NefertumFirebase.subscribeProductReviews(productId, cloudReviews => {
      if (PDP_STATE.product?.id !== productId) return;
      if (!document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')) return;
      const incoming = Array.isArray(cloudReviews) ? cloudReviews : [];

      const serverKeys = new Set(serverReviews.map(reviewDedupeKey));
      let cloudOnlyCount = 0;
      const seen = new Set();
      const merged = [];
      for (const r of incoming) {
        const k = reviewDedupeKey(r);
        if (!seen.has(k)) {
          seen.add(k);
          if (!serverKeys.has(k)) cloudOnlyCount++;
          merged.push(r);
        }
      }
      for (const r of serverReviews) {
        const k = reviewDedupeKey(r);
        if (!seen.has(k)) {
          seen.add(k);
          merged.push(r);
        }
      }
      const serverTotal = Math.max(Number(serverSummary?.totalReviews || 0), serverReviews.length);
      const total = Math.max(merged.length, serverTotal + cloudOnlyCount);
      const avg = serverSummary?.pagination?.hasMore && serverSummary?.averageRating > 0
        ? serverSummary.averageRating
        : (total > 0 ? merged.reduce((s, r) => s + (Number(r.rating) || 5), 0) / merged.length : 0);
      const mergedSummary = {
        totalReviews: total,
        averageRating: avg,
        reviews: merged,
        pagination: serverSummary?.pagination,
        serverNextOffset: serverSummary?.serverNextOffset ?? serverReviews.length
      };
      setCachedReviews(productId, mergedSummary);
      renderReviewsData(mergedSummary);
    });
  }
}

window.handleNfReviewSubmit = async function(e) {
  e.preventDefault();
  const p = PDP_STATE.product;
  if (!p) return;

  const submitBtn = document.getElementById('nf-rev-submit-btn');
  const nameInput = document.getElementById('nf-rev-name');
  const ratingSelect = document.getElementById('nf-rev-rating');
  const headlineInput = document.getElementById('nf-rev-headline');
  const bodyInput = document.getElementById('nf-rev-body');

  const authorName = (nameInput?.value || '').trim();
  const rating = Number(ratingSelect?.value || 5);
  const title = (headlineInput?.value || '').trim();
  const body = (bodyInput?.value || '').trim();

  if (!authorName || !body) {
    showNfToast('Please enter your name and wear impression.');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Recording Impression...';
  }

  const formatLabel = PDP_STATE.format === 'decant'
    ? `Decant (${PDP_STATE.size})`
    : (PDP_STATE.activeVariant?.edition
      ? `${PDP_STATE.activeVariant.edition} (${PDP_STATE.size})`
      : `${PDP_STATE.size} Flacon`);

  try {
    let savedToCloud = false;
    if (window.NefertumFirebase?.getCurrentPatron?.() && window.NefertumFirebase?.submitCloudReview) {
      try {
        const revId = await window.NefertumFirebase.submitCloudReview({
          productId: p.id,
          authorName,
          rating,
          title: title || 'Patron Impression',
          comment: body,
          format: formatLabel,
          formatPurchased: formatLabel
        });
        savedToCloud = Boolean(revId);
      } catch (cloudErr) {
        console.error('Firestore review save failed, falling back to server:', cloudErr);
      }
    }

    const res = await fetch(`/api/reviews?limit=${REVIEWS_PAGE_SIZE}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: p.id,
        authorName,
        rating,
        title,
        body,
        format: formatLabel,
        formatPurchased: formatLabel
      })
    });

    const data = JSON.parse(await res.text());
    if ((res.ok && data.ok) || savedToCloud) {
      if (headlineInput) headlineInput.value = '';
      if (bodyInput) bodyInput.value = '';
      REVIEWS_CACHE.delete(p.id);
      showNfToast('Your scent impression has been recorded in the Nefertum archive.');
      const prefetchedSummary = (res.ok && data?.ok && data?.summary && Array.isArray(data.summary.reviews))
        ? data.summary
        : null;
      loadProductReviews(p.id, prefetchedSummary);
    } else {
      showNfToast(data.error || 'Failed to submit review.');
    }
  } catch (err) {
    showNfToast('Connection error while saving review.');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Record Scent Impression';
    }
  }
};

// ============================================================================
// 6. EVENT LISTENERS & FILTER DRAWER
// ============================================================================
let exploreBootstrapped = false;

async function bootstrapExplore() {
  if (exploreBootstrapped) return;
  exploreBootstrapped = true;

  loadWishlist();
  window.addEventListener('hashchange', handleRoute);

  // Warm-preload explore.css when user hovers/focuses Explore or Product links
  const prefetchExploreCss = (e) => {
    const link = e.target?.closest?.('a[href^="#/explore"], a[href^="#/product/"]');
    if (link) ensureExploreCssReady();
  };
  document.addEventListener('pointerover', prefetchExploreCss, { passive: true });
  document.addEventListener('focusin', prefetchExploreCss, { passive: true });

  // Register Escape/shortcut handler immediately (before async catalog fetch) so stacked modals layer deterministically
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const isInput = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape') {
      if (document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')) {
        return;
      }
      if (activeQsizePop) {
        e.preventDefault();
        e.stopPropagation();
        closeQsizePop({ restoreFocus: true });
        return;
      }
      const wsModal = document.getElementById('nf-wholesale-modal');
      if (wsModal && wsModal.style.display && wsModal.style.display !== 'none') {
        e.preventDefault();
        e.stopPropagation();
        window.closeWholesaleModal();
        return;
      }
      if (isConciergePanelOpen()) {
        return;
      }
      const filterDrawer = document.getElementById('nf-filter-drawer');
      if (filterDrawer && filterDrawer.classList.contains('is-open')) {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('nf-filter-close')?.click();
        return;
      }
      const sbEl = document.getElementById('nf-sidebar');
      if (sbEl && sbEl.classList.contains('is-mobile-open')) {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('nf-sidebar-close')?.click();
        return;
      }
      const pdpOverlay = document.getElementById('nf-pdp-overlay');
      if (pdpOverlay && pdpOverlay.classList.contains('is-active')) {
        e.preventDefault();
        e.stopPropagation();
        window.closeNfPDP();
        return;
      }
    }

    if (isInput || e.target?.isContentEditable) return;
    if (
      document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open') ||
      isWholesaleModalOpen() ||
      document.getElementById('nf-filter-drawer')?.classList.contains('is-open') ||
      document.getElementById('nf-sidebar')?.classList.contains('is-mobile-open') ||
      isConciergePanelOpen()
    ) {
      return;
    }

    if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      const exploreOverlay = document.getElementById('nf-explore-overlay');
      if (exploreOverlay && !exploreOverlay.classList.contains('is-active')) {
        window.location.hash = '#/explore';
      }
      setTimeout(() => {
        const searchInput = document.getElementById('nf-search-input');
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }, 50);
    }

    if (e.key === 'b' || e.key === 'B') {
      if (window.NefertumStore?.openBag) {
        e.preventDefault();
        window.NefertumStore.openBag();
      }
    }
  });

  // Defer full catalog load until #/explore, search, filter drawer, or PDP opens
  handleRoute();

  // Search input listeners (debounced 180ms; immediate clear when empty)
  const searchInput = document.getElementById('nf-search-input');
  const clearBtn = document.getElementById('nf-search-clear');
  debouncedExploreSearchRender = debounce(() => {
    renderExploreView();
  }, 180);
  if (searchInput) {
    searchInput.addEventListener('focus', () => {
      if (!CATALOG_FULL_LOADED && !ACTIVE_SHEET_SOURCE) {
        initCatalogData();
      }
    });
    searchInput.addEventListener('input', e => {
      const val = e.target.value;
      EXPLORE_STATE.searchQuery = val;
      EXPLORE_STATE.page = 1;
      if (clearBtn) clearBtn.classList.toggle('is-visible', Boolean(val));
      if (!CATALOG_FULL_LOADED && !ACTIVE_SHEET_SOURCE) {
        initCatalogData().then(() => renderExploreView());
        return;
      }
      if (!val) {
        debouncedExploreSearchRender.cancel();
        renderExploreView();
      } else {
        debouncedExploreSearchRender();
      }
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      debouncedExploreSearchRender?.cancel();
      if (searchInput) searchInput.value = '';
      EXPLORE_STATE.searchQuery = '';
      EXPLORE_STATE.page = 1;
      clearBtn.classList.remove('is-visible');
      renderExploreView();
    });
  }

  // Gender pills (topbar + mobile sidebar)
  document.querySelectorAll('.nf-gender-pill').forEach(btn => {
    btn.addEventListener('click', e => {
      EXPLORE_STATE.gender = e.currentTarget.getAttribute('data-gender') || 'all';
      EXPLORE_STATE.page = 1;
      renderExploreView();
      if (e.currentTarget.closest('#nf-sidebar')) {
        closeMobileSidebar();
      }
    });
  });

  // Range pills in explore sidebar
  document.querySelectorAll('.nf-range-tab').forEach(btn => {
    btn.addEventListener('click', e => {
      const r = e.currentTarget.getAttribute('data-range') || 'all';
      window.location.hash = r === 'all' ? '#/explore' : `#/explore?range=${encodeURIComponent(r)}`;
      closeMobileSidebar();
    });
  });

  // Sidebar extra navigation links
  document.getElementById('nf-nav-new')?.addEventListener('click', () => {
    EXPLORE_STATE.sort = 'newest';
    EXPLORE_STATE.range = 'all';
    EXPLORE_STATE.onlyWishlist = false;
    EXPLORE_STATE.page = 1;
    window.location.hash = '#/explore?sort=newest';
    closeMobileSidebar();
  });

  document.getElementById('nf-nav-popular')?.addEventListener('click', () => {
    EXPLORE_STATE.sort = 'popular';
    EXPLORE_STATE.range = 'all';
    EXPLORE_STATE.onlyWishlist = false;
    EXPLORE_STATE.page = 1;
    window.location.hash = '#/explore?sort=popular';
    closeMobileSidebar();
  });

  document.getElementById('nf-nav-wishlist')?.addEventListener('click', () => {
    EXPLORE_STATE.onlyWishlist = true;
    EXPLORE_STATE.page = 1;
    window.location.hash = '#/explore?wishlist=1';
    closeMobileSidebar();
  });

  document.getElementById('nf-nav-orders')?.addEventListener('click', () => {
    closeMobileSidebar();
    if (window.NefertumStore?.openOrderTracker) {
      window.NefertumStore.openOrderTracker();
    } else {
      document.getElementById('btn-open-track')?.click();
    }
  });

  document.getElementById('nf-nav-patron')?.addEventListener('click', () => {
    closeMobileSidebar();
    document.getElementById('nav-auth-btn')?.click();
  });

  // Mobile sidebar open / close
  const sidebarOpenBtn = document.getElementById('nf-btn-open-sidebar');
  const sidebarCloseBtn = document.getElementById('nf-sidebar-close');
  const sidebarEl = document.getElementById('nf-sidebar');
  const sidebarBackdrop = document.getElementById('nf-sidebar-backdrop');

  function openMobileSidebar() {
    if (!sidebarEl) return;
    sidebarReturnFocusEl = (document.activeElement && document.activeElement !== document.body && !sidebarEl.contains(document.activeElement))
      ? document.activeElement
      : sidebarOpenBtn;
    sidebarEl.classList.add('is-mobile-open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('is-visible');
    const isMobileMode = window.innerWidth <= 768 || window.getComputedStyle(sidebarEl).position === 'fixed';
    if (isMobileMode) {
      sidebarEl.setAttribute('role', 'dialog');
      sidebarEl.setAttribute('aria-modal', 'true');
      sidebarEl.setAttribute('aria-label', 'Explore navigation');
      sidebarOpenBtn?.setAttribute('aria-expanded', 'true');
      syncBackgroundInert();
      const initialBtn = pickFirstVisible(sidebarEl, ['#nf-sidebar-close', 'button', 'a[href]']);
      if (initialBtn) {
        try { initialBtn.focus({ preventScroll: true }); } catch (_) {}
      }
      if (!deactivateSidebarA11y && window.NefertumStore?.activateModalA11y) {
        deactivateSidebarA11y = window.NefertumStore.activateModalA11y(sidebarEl, {
          initialFocus: () => pickFirstVisible(sidebarEl, ['#nf-sidebar-close', 'button', 'a[href]']),
          isTopmost: () => Boolean(
            sidebarEl.classList.contains('is-mobile-open') &&
            !document.getElementById('nf-filter-drawer')?.classList.contains('is-open') &&
            !isWholesaleModalOpen() &&
            !isConciergePanelOpen() &&
            !document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')
          )
        });
      }
    }
  }

  function closeMobileSidebar({ restoreFocus = true } = {}) {
    const wasOpen = Boolean(sidebarEl?.classList.contains('is-mobile-open'));
    if (sidebarEl) {
      sidebarEl.classList.remove('is-mobile-open');
      sidebarEl.removeAttribute('role');
      sidebarEl.removeAttribute('aria-modal');
      sidebarEl.removeAttribute('aria-label');
    }
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('is-visible');
    sidebarOpenBtn?.setAttribute('aria-expanded', 'false');
    syncBackgroundInert();
    if (deactivateSidebarA11y) {
      deactivateSidebarA11y({ restoreFocus: false });
      deactivateSidebarA11y = null;
    }
    const target = (sidebarReturnFocusEl && document.contains(sidebarReturnFocusEl) && !sidebarEl?.contains(sidebarReturnFocusEl) && !sidebarReturnFocusEl.closest('[hidden], [inert]'))
      ? sidebarReturnFocusEl
      : sidebarOpenBtn;
    sidebarReturnFocusEl = null;
    if (restoreFocus && wasOpen && target && typeof target.focus === 'function' && !target.closest('[hidden], [inert]')) {
      try { target.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  if (sidebarOpenBtn) sidebarOpenBtn.addEventListener('click', openMobileSidebar);
  if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', () => closeMobileSidebar({ restoreFocus: true }));
  if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', () => closeMobileSidebar({ restoreFocus: true }));
  window.addEventListener('resize', () => {
    if (sidebarEl?.classList.contains('is-mobile-open') && window.innerWidth > 768 && window.getComputedStyle(sidebarEl).position !== 'fixed') {
      closeMobileSidebar({ restoreFocus: false });
    }
  });

  // Sort dropdown (fast path: re-renders only grid & pagination without sidebar/filter sweeps)
  const sortSelect = document.getElementById('nf-sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', e => {
      EXPLORE_STATE.sort = e.target.value;
      EXPLORE_STATE.page = 1;
      renderExploreResultsOnly();
    });
  }

  // Load more button (incremental append)
  const loadBtn = document.getElementById('nf-load-btn');
  if (loadBtn) {
    loadBtn.addEventListener('click', () => {
      const prevCount = EXPLORE_STATE.page * EXPLORE_STATE.pageSize;
      EXPLORE_STATE.page++;
      renderExploreView({ appendFrom: prevCount });
    });
  }

  // Filter drawer toggle
  const filterOpenBtn = document.getElementById('nf-btn-open-filter');
  const filterCloseBtn = document.getElementById('nf-filter-close');
  const filterDrawer = document.getElementById('nf-filter-drawer');
  const filterBackdrop = document.getElementById('nf-filter-backdrop');

  function updatePricingTierBounds(tier) {
    let sellMax = 0;
    for (const item of CATALOG_DATA.all) {
      const s = getItemEvaluatedSell(item, tier);
      if (s !== null && Number.isFinite(s)) {
        if (s > sellMax) sellMax = s;
      }
    }
    sellMax = Math.ceil(sellMax / 500) * 500 || 35000;

    const sellSlider = document.getElementById('nf-price-slider');
    const sellBound = document.getElementById('nf-sell-bound-label');
    if (sellSlider) {
      sellSlider.max = sellMax;
      if (!EXPLORE_STATE.isSellFilterActive || !EXPLORE_STATE.sellMax || EXPLORE_STATE.sellMax > sellMax) {
        sellSlider.value = sellMax;
      }
      if (sellBound) sellBound.textContent = `Max ${formatBDT(sellMax)}`;
      const sellSliderVal = document.getElementById('nf-price-slider-val');
      if (sellSliderVal) sellSliderVal.textContent = formatBDT(sellSlider.value);
    }
  }

  function openFilterDrawer() {
    if (document.activeElement && document.activeElement !== document.body && !filterDrawer?.contains(document.activeElement)) {
      filterReturnFocusEl = document.activeElement;
    }
    ensureBrandFilterOptions();
    if (!CATALOG_FULL_LOADED && !ACTIVE_SHEET_SOURCE) {
      initCatalogData({ skipRouteRefresh: true }).then(() => {
        updatePricingTierBounds(pricingTierSelect ? pricingTierSelect.value : (EXPLORE_STATE.pricingTier || 'starting'));
        renderAccordFilterOptions();
        if (accordSelect) {
          const targetVal = (EXPLORE_STATE.accord || 'all').toLowerCase();
          for (let i = 0; i < accordSelect.options.length; i++) {
            if (accordSelect.options[i].value.toLowerCase() === targetVal) {
              accordSelect.selectedIndex = i;
              break;
            }
          }
        }
        updateFilterDrawerApplyCount();
      });
    }


    if (inspiredSelect) inspiredSelect.value = EXPLORE_STATE.inspiredType || 'all';
    const targetInspired = EXPLORE_STATE.inspiredType || 'all';
    document.querySelectorAll('#nf-filter-inspired-pills .nf-filter-pill').forEach(pill => {
      const shouldBeActive = pill.getAttribute('data-inspired-type') === targetInspired;
      if (pill.classList.contains('is-active') !== shouldBeActive) {
        pill.classList.toggle('is-active', shouldBeActive);
      }
    });
    if (rangeSelect && rangeSelect.value !== (EXPLORE_STATE.range || 'all')) rangeSelect.value = EXPLORE_STATE.range || 'all';
    if (originSelect && originSelect.value !== (EXPLORE_STATE.originTier || 'all')) originSelect.value = EXPLORE_STATE.originTier || 'all';
    renderAccordFilterOptions();
    if (availSelect && availSelect.value !== (EXPLORE_STATE.availability || 'all')) availSelect.value = EXPLORE_STATE.availability || 'all';
    if (concSelect && concSelect.value !== (EXPLORE_STATE.concentration || 'all')) concSelect.value = EXPLORE_STATE.concentration || 'all';
    if (pricingTierSelect && pricingTierSelect.value !== (EXPLORE_STATE.pricingTier || 'starting')) pricingTierSelect.value = EXPLORE_STATE.pricingTier || 'starting';
    const nextMin = EXPLORE_STATE.sellMin !== null ? String(EXPLORE_STATE.sellMin) : '';
    const nextMax = (EXPLORE_STATE.sellMax !== null && EXPLORE_STATE.sellMax < 35000) ? String(EXPLORE_STATE.sellMax) : '';
    if (sellMinInput && sellMinInput.value !== nextMin) sellMinInput.value = nextMin;
    if (sellMaxInput && sellMaxInput.value !== nextMax) sellMaxInput.value = nextMax;
    if (priceSlider) {
      const nextSlider = String(EXPLORE_STATE.sellMax || EXPLORE_STATE.maxPrice || 35000);
      if (priceSlider.value !== nextSlider) priceSlider.value = nextSlider;
      if (priceSliderVal) {
        const nextSliderText = formatBDT(nextSlider);
        if (priceSliderVal.textContent !== nextSliderText) priceSliderVal.textContent = nextSliderText;
      }
    }
    updateFilterDrawerApplyCount();
    if (filterDrawer && !filterDrawer.classList.contains('is-open')) filterDrawer.classList.add('is-open');
    if (filterBackdrop && filterBackdrop.style.display !== 'block') filterBackdrop.style.display = 'block';
    if (filterOpenBtn && filterOpenBtn.getAttribute('aria-expanded') !== 'true') {
      filterOpenBtn.setAttribute('aria-expanded', 'true');
    }
    if (document.body.style.overflow !== 'hidden') syncScrollLock();
    if (!deactivateFilterA11y && !pendingFilterA11yRaf && filterDrawer && window.NefertumStore?.activateModalA11y) {
      pendingFilterA11yRaf = requestAnimationFrame(() => {
        pendingFilterA11yRaf = 0;
        if (filterDrawer.classList.contains('is-open') && !deactivateFilterA11y && window.NefertumStore?.activateModalA11y) {
          deactivateFilterA11y = window.NefertumStore.activateModalA11y(filterDrawer, {
            initialFocus: filterCloseBtn
          });
        }
      });
    }
  }
  function closeFilterDrawer() {
    if (pendingFilterA11yRaf) {
      cancelAnimationFrame(pendingFilterA11yRaf);
      pendingFilterA11yRaf = 0;
    }
    const wasOpen = Boolean(filterDrawer?.classList.contains('is-open'));
    if (filterDrawer) filterDrawer.classList.remove('is-open');
    if (filterBackdrop && filterBackdrop.style.display !== 'none') filterBackdrop.style.display = 'none';
    if (filterOpenBtn && filterOpenBtn.getAttribute('aria-expanded') !== 'false') {
      filterOpenBtn.setAttribute('aria-expanded', 'false');
    }
    if (deactivateFilterA11y) {
      deactivateFilterA11y({ restoreFocus: false });
      deactivateFilterA11y = null;
    }
    const target = (filterReturnFocusEl && document.contains(filterReturnFocusEl) && !filterDrawer?.contains(filterReturnFocusEl) && !filterReturnFocusEl.closest('[hidden], [inert]'))
      ? filterReturnFocusEl
      : filterOpenBtn;
    filterReturnFocusEl = null;
    if (wasOpen && target && typeof target.focus === 'function' && !target.closest('[hidden], [inert]')) {
      try { target.focus({ preventScroll: true }); } catch (_) {}
    }
    const exploreLocked = Boolean(
      document.getElementById('nf-explore-overlay')?.classList.contains('is-active') ||
      document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')
    );
    if (!exploreLocked || document.body.style.overflow !== 'hidden') {
      syncScrollLock();
    }
  }

  if (filterOpenBtn) filterOpenBtn.addEventListener('click', openFilterDrawer);
  if (filterCloseBtn) filterCloseBtn.addEventListener('click', closeFilterDrawer);
  if (filterBackdrop) filterBackdrop.addEventListener('click', closeFilterDrawer);

  // Filter drawer select controls
  const inspiredSelect = document.getElementById('nf-filter-inspired-type');
  const rangeSelect = document.getElementById('nf-filter-range');
  const originSelect = document.getElementById('nf-filter-origin');
  const accordSelect = document.getElementById('nf-filter-accord');
  const availSelect = document.getElementById('nf-filter-avail');
  const concSelect = document.getElementById('nf-filter-conc');
  const pricingTierSelect = document.getElementById('nf-pricing-tier');
  const sellMinInput = document.getElementById('nf-sell-min-input');
  const sellMaxInput = document.getElementById('nf-sell-max-input');
  const priceSlider = document.getElementById('nf-price-slider');
  const priceSliderVal = document.getElementById('nf-price-slider-val');
  const brandSearch = document.getElementById('nf-brand-search');

  function updateFilterDrawerApplyCount() {
    const applyBtn = document.getElementById('nf-filter-apply');
    if (!applyBtn) return;

    const draftRange = rangeSelect ? rangeSelect.value : (EXPLORE_STATE.range || 'all');
    const draftOrigin = originSelect ? originSelect.value : (EXPLORE_STATE.originTier || 'all');
    const draftAccord = accordSelect ? accordSelect.value : (EXPLORE_STATE.accord || 'all');
    const draftConc = concSelect ? concSelect.value : (EXPLORE_STATE.concentration || 'all');
    const draftAvail = availSelect ? availSelect.value : (EXPLORE_STATE.availability || 'all');
    const draftInspired = inspiredSelect ? inspiredSelect.value : (EXPLORE_STATE.inspiredType || 'all');
    const draftTier = pricingTierSelect ? pricingTierSelect.value : (EXPLORE_STATE.pricingTier || 'starting');

    // Fast path: reuse cached filtered list when drawer draft matches active filters & no search query narrows it differently
    const matchesActive =
      !EXPLORE_STATE.searchQuery.trim() &&
      draftRange === (EXPLORE_STATE.range || 'all') &&
      draftOrigin === (EXPLORE_STATE.originTier || 'all') &&
      draftAccord.toLowerCase() === (EXPLORE_STATE.accord || 'all').toLowerCase() &&
      draftConc === (EXPLORE_STATE.concentration || 'all') &&
      draftAvail === (EXPLORE_STATE.availability || 'all') &&
      draftInspired === (EXPLORE_STATE.inspiredType || 'all') &&
      draftTier === (EXPLORE_STATE.pricingTier || 'starting');
    if (matchesActive && lastBaseFiltered.list && lastBaseFiltered.catalogRef === CATALOG_DATA.all && lastBaseFiltered.key === getExploreBaseFilterKey()) {
      const nextText = `Apply Filters (${lastBaseFiltered.list.length.toLocaleString('en-BD')} Flacons)`;
      if (applyBtn.textContent !== nextText) applyBtn.textContent = nextText;
      return;
    }

    let list = CATALOG_DATA.all || [];

    if (draftRange === 'expressions') list = CATALOG_DATA.expressions;
    else if (draftRange === 'atelier') list = CATALOG_DATA.atelier;
    else if (draftRange === 'curated') list = CATALOG_DATA.curated;
    else if (draftRange === 'vault') list = CATALOG_DATA.vault;

    if (EXPLORE_STATE.onlyWishlist) {
      list = list.filter(i => EXPLORE_STATE.wishlist.has(i.id));
    }

    if (draftInspired && draftInspired !== 'all') {
      const it = draftInspired.toLowerCase();
      if (it === 'inspired_all' || it === 'yes' || it === 'true') {
        list = list.filter(i => Boolean(i.isInspired));
      } else if (it === 'none' || it === 'no' || it === 'false') {
        list = list.filter(i => !i.isInspired || i.inspiredType === 'none');
      } else {
        list = list.filter(i => (i.inspiredType || 'none').toLowerCase() === it);
      }
    }

    if (EXPLORE_STATE.gender && EXPLORE_STATE.gender !== 'all') {
      list = list.filter(i => (i.gender || 'unisex').toLowerCase() === EXPLORE_STATE.gender.toLowerCase());
    }

    if (draftOrigin !== 'all') {
      list = list.filter(i => (i.originTier || '').toLowerCase().includes(draftOrigin.toLowerCase()));
    }

    if (EXPLORE_STATE.brand && EXPLORE_STATE.brand !== 'all') {
      const b = EXPLORE_STATE.brand.toLowerCase();
      list = list.filter(i => (i.brand || '').toLowerCase() === b || (i.inspiredBy || '').toLowerCase() === b);
    }

    if (draftAccord !== 'all') {
      const acc = draftAccord.toLowerCase();
      list = list.filter(i => {
        const accords = i.stats?.accords || [];
        return accords.some(a => a.name.toLowerCase() === acc);
      });
    }

    if (draftConc !== 'all') {
      const conc = draftConc.toLowerCase();
      list = list.filter(i => (i.concentration || '').toLowerCase().includes(conc));
    }

    if (EXPLORE_STATE.isSellFilterActive) {
      list = list.filter(i => {
        const s = getItemEvaluatedSell(i, draftTier);
        if (s === null || !Number.isFinite(s)) return false;
        if (EXPLORE_STATE.sellMin !== null && s < EXPLORE_STATE.sellMin) return false;
        if (EXPLORE_STATE.sellMax !== null && s > EXPLORE_STATE.sellMax) return false;
        return true;
      });
    }

    if (draftAvail === 'decant') list = list.filter(i => Boolean(i.decantPrices));
    else if (draftAvail === 'tester') list = list.filter(itemHasTester);

    applyBtn.textContent = `Apply Filters (${list.length.toLocaleString('en-BD')} Flacons)`;
  }

  // Inspiration pills interactive synchronization
  document.querySelectorAll('#nf-filter-inspired-pills .nf-filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#nf-filter-inspired-pills .nf-filter-pill').forEach(p => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      const val = pill.getAttribute('data-inspired-type') || 'all';
      if (inspiredSelect) inspiredSelect.value = val;
      updateFilterDrawerApplyCount();
    });
  });

  [rangeSelect, originSelect, accordSelect, concSelect, availSelect].forEach(sel => {
    if (sel) sel.addEventListener('change', updateFilterDrawerApplyCount);
  });

  if (inspiredSelect) {
    inspiredSelect.addEventListener('change', e => {
      const val = e.target.value;
      document.querySelectorAll('#nf-filter-inspired-pills .nf-filter-pill').forEach(pill => {
        pill.classList.toggle('is-active', pill.getAttribute('data-inspired-type') === val);
      });
      updateFilterDrawerApplyCount();
    });
  }

  if (pricingTierSelect) {
    pricingTierSelect.addEventListener('change', e => {
      EXPLORE_STATE.pricingTier = e.target.value;
      updatePricingTierBounds(e.target.value);
      updateFilterDrawerApplyCount();
    });
  }

  if (sellMinInput) {
    sellMinInput.addEventListener('input', debounce(e => {
      EXPLORE_STATE.sellMin = e.target.value !== '' ? Number(e.target.value) : null;
      EXPLORE_STATE.minPrice = EXPLORE_STATE.sellMin || 0;
      EXPLORE_STATE.isSellFilterActive = EXPLORE_STATE.sellMin !== null || (EXPLORE_STATE.sellMax !== null && EXPLORE_STATE.sellMax < 35000);
      updateFilterDrawerApplyCount();
    }));
  }

  if (sellMaxInput) {
    sellMaxInput.addEventListener('input', debounce(e => {
      EXPLORE_STATE.sellMax = e.target.value !== '' ? Number(e.target.value) : null;
      EXPLORE_STATE.maxPrice = EXPLORE_STATE.sellMax || 35000;
      if (priceSlider && EXPLORE_STATE.sellMax !== null) {
        priceSlider.value = EXPLORE_STATE.sellMax;
        if (priceSliderVal) priceSliderVal.textContent = formatBDT(EXPLORE_STATE.sellMax);
      }
      EXPLORE_STATE.isSellFilterActive = EXPLORE_STATE.sellMin !== null || (EXPLORE_STATE.sellMax !== null && EXPLORE_STATE.sellMax < 35000);
      updateFilterDrawerApplyCount();
    }));
  }

  if (priceSlider) {
    priceSlider.addEventListener('input', e => {
      EXPLORE_STATE.sellMax = Number(e.target.value);
      EXPLORE_STATE.maxPrice = Number(e.target.value);
      if (sellMaxInput) sellMaxInput.value = e.target.value;
      if (priceSliderVal) priceSliderVal.textContent = formatBDT(e.target.value);
      EXPLORE_STATE.isSellFilterActive = true;
      updateFilterDrawerApplyCount();
    });
  }

  if (brandSearch) {
    brandSearch.addEventListener('input', e => {
      const q = e.target.value.toLowerCase().trim();
      document.querySelectorAll('.nf-brand-item').forEach(el => {
        const text = el.textContent.toLowerCase();
        el.style.display = text.includes(q) ? 'flex' : 'none';
      });
    });
  }

  // Filter apply & reset
  document.getElementById('nf-filter-apply')?.addEventListener('click', () => {
    if (rangeSelect) EXPLORE_STATE.range = rangeSelect.value;
    if (originSelect) EXPLORE_STATE.originTier = originSelect.value;
    if (accordSelect) EXPLORE_STATE.accord = accordSelect.value;
    if (concSelect) EXPLORE_STATE.concentration = concSelect.value;
    if (availSelect) EXPLORE_STATE.availability = availSelect.value;
    if (inspiredSelect) EXPLORE_STATE.inspiredType = inspiredSelect.value;
    closeFilterDrawer();
    EXPLORE_STATE.page = 1;
    renderExploreView();
  });

  document.getElementById('nf-filter-reset')?.addEventListener('click', () => {
    closeFilterDrawer();
    window.resetAllNfFilters();
  });

  // Delegated event handlers (eliminating inline JS string interpolations for XSS & quote safety)
  document.getElementById('nf-grid')?.addEventListener('click', e => {
    const accordBtn = e.target.closest('[data-accord-filter]');
    if (accordBtn) {
      window.setNfAccordFilter(accordBtn.dataset.accordFilter);
      return;
    }
    const resetBtn = e.target.closest('[data-reset-filters]');
    if (resetBtn) {
      window.resetAllNfFilters();
      return;
    }
    const wishBtn = e.target.closest('.nf-card__wish[data-wish-id]');
    if (wishBtn) {
      e.stopPropagation();
      window.toggleNfWish(wishBtn.dataset.wishId, wishBtn);
      return;
    }
    const quickAddBtn = e.target.closest('.nf-card__quick-add[data-quick-add-id]');
    if (quickAddBtn) {
      e.stopPropagation();
      window.nfQuickAdd(quickAddBtn.dataset.quickAddId, quickAddBtn);
      return;
    }
    const card = e.target.closest('.nf-card[data-product-id]');
    if (card) {
      window.location.hash = `#/product/${encodeURIComponent(card.dataset.productId)}`;
    }
  });

  document.getElementById('nf-active-tags')?.addEventListener('click', e => {
    const clearBtn = e.target.closest('[data-clear-tag-idx]');
    if (clearBtn) {
      window.clearNfFilterTag(Number(clearBtn.dataset.clearTagIdx));
      return;
    }
    const resetBtn = e.target.closest('[data-reset-filters]');
    if (resetBtn) {
      window.resetAllNfFilters();
    }
  });

  document.getElementById('nf-brand-list-scroll')?.addEventListener('change', e => {
    const input = e.target.closest('input[name="brand_filter"][data-brand]');
    if (input) {
      if (prevCheckedBrandRadio && prevCheckedBrandRadio !== input) {
        prevCheckedBrandRadio.checked = false;
      }
      prevCheckedBrandRadio = input;
            EXPLORE_STATE.brand = input.dataset.brand;
      EXPLORE_STATE.page = 1;
      renderExploreResultsOnly({ updateMeta: true });

    }
  });

  document.getElementById('nf-sidebar-accords')?.addEventListener('click', e => {
    const accordBtn = e.target.closest('.nf-accord-tag[data-accord]');
    if (accordBtn) {
      window.filterByAccord(accordBtn.dataset.accord);
      return;
    }
    const toggleBtn = e.target.closest('[data-toggle-accords]');
    if (toggleBtn) {
      window.toggleAllAccords();
    }
  });

  document.getElementById('nf-pdp-thumbs')?.addEventListener('click', e => {
    const thumb = e.target.closest('.nf-thumb[data-image-idx]');
    if (thumb) {
      window.selectNfImage(Number(thumb.dataset.imageIdx));
    }
  });

  const relatedGridEl = document.getElementById('nf-pdp-related-grid');
  if (relatedGridEl) {
    relatedGridEl.addEventListener('click', e => {
      const wishBtn = e.target.closest('.nf-related-card__wish[data-wish-id]');
      if (wishBtn) {
        e.stopPropagation();
        window.toggleNfWish(wishBtn.dataset.wishId, wishBtn);
        return;
      }
      const quickAddBtn = e.target.closest('.nf-related-card__quick-add[data-quick-add-id]');
      if (quickAddBtn) {
        e.stopPropagation();
        window.nfQuickAdd(quickAddBtn.dataset.quickAddId, quickAddBtn);
        return;
      }
      const openEl = e.target.closest('[data-related-open]');
      if (openEl) {
        e.preventDefault();
        window.location.hash = `#/product/${encodeURIComponent(openEl.dataset.relatedOpen)}`;
      }
    });
    relatedGridEl.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const openEl = e.target.closest('.nf-related-card__media[data-related-open]');
      if (openEl && !e.target.closest('.nf-related-card__wish')) {
        e.preventDefault();
        window.location.hash = `#/product/${encodeURIComponent(openEl.dataset.relatedOpen)}`;
      }
    });
  }

  document.getElementById('nf-pdp-selectors')?.addEventListener('click', e => {
    const variantBtn = e.target.closest('[data-select-variant]');
    if (variantBtn) {
      window.selectNfVariant(variantBtn.dataset.selectVariant);
      return;
    }
    const decantBtn = e.target.closest('[data-select-decant]');
    if (decantBtn) {
      window.selectNfDecant(decantBtn.dataset.selectDecant, Number(decantBtn.dataset.decantPrice));
      return;
    }
    const sizeBtn = e.target.closest('[data-select-size]');
    if (sizeBtn) {
      window.selectNfSize(sizeBtn.dataset.selectSize, Number(sizeBtn.dataset.sizePrice));
      return;
    }
    const wholesaleBtn = e.target.closest('[data-open-wholesale]');
    if (wholesaleBtn) {
      window.openWholesaleModal();
      return;
    }
    const blendBtn = e.target.closest('[data-blend-oil-id]');
    if (blendBtn) {
      window.toggleBlendOil(blendBtn.dataset.blendOilId);
    }
  });

  const accordCardsContainer = document.getElementById('nf-accord-cards-container');
  if (accordCardsContainer) {
    accordCardsContainer.addEventListener('click', e => {
      const row = e.target.closest('.nf-accord-bar-row[data-accord]');
      if (row) {
        window.filterByAccord(row.dataset.accord);
      }
    });
    accordCardsContainer.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('.nf-accord-bar-row[data-accord]');
      if (row) {
        e.preventDefault();
        window.filterByAccord(row.dataset.accord);
      }
    });
  }

  // Accordion triggers
  document.querySelectorAll('.nf-accordion-trigger').forEach(btn => {
    btn.addEventListener('click', e => {
      const item = e.currentTarget.closest('.nf-accordion-item');
      item.classList.toggle('is-open');
    });
  });

  // Theme toggle (scoped to Explore/PDP dark theme tokens, safe under strict privacy storage)
  function syncThemeControls(isDark) {
    const topBtn = document.getElementById('nf-theme-toggle');
    const sideBtn = document.getElementById('nf-side-theme-toggle');
    if (topBtn) {
      topBtn.setAttribute('aria-pressed', String(isDark));
      topBtn.setAttribute('aria-label', isDark ? 'Switch Explore to light mode' : 'Switch Explore to dark mode');
    }
    if (sideBtn) {
      sideBtn.setAttribute('aria-pressed', String(isDark));
    }
  }

  function toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const nextDark = !isDark;
    if (nextDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      sessionStorage.setItem('nefertum:theme', nextDark ? 'dark' : 'light');
    } catch (_) {}
    syncThemeControls(nextDark);
    if (window.NefertumFirebase?.getCurrentPatron?.()) {
      window.NefertumFirebase.updateUserProfilePreferences?.({
        theme: nextDark ? 'dark' : 'light'
      }).catch(() => {});
    }
  }

  document.getElementById('nf-theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('nf-pdp-share-btn')?.addEventListener('click', async () => {
    const p = PDP_STATE.product;
    if (!p?.id) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#/product/${encodeURIComponent(p.id)}`;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch (_) {}
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      } catch (_) {}
    }
    showNfToast(copied ? 'Fragrance link copied to clipboard.' : shareUrl);
  });
  document.getElementById('nf-side-theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('nf-btn-sheets')?.addEventListener('click', () => {
    window.NefertumStore?.openSheetsManager?.();
  });
  document.getElementById('nf-nav-sheets')?.addEventListener('click', () => {
    closeMobileSidebar();
    window.NefertumStore?.openSheetsManager?.();
  });
  document.getElementById('nf-wholesale-modal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) {
      window.closeWholesaleModal();
    }
  });

  // Firebase Auth Cloud Wishlist + Theme Sync
  let firebaseWishUnsub = null;
  function syncFirebaseExploreState(patron) {
    if (typeof firebaseWishUnsub === 'function') {
      firebaseWishUnsub();
      firebaseWishUnsub = null;
    }
    if (!patron || !window.NefertumFirebase?.subscribeWishlist) return;

    if (patron.theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      syncThemeControls(true);
    }

    let seededLocalWish = false;
    firebaseWishUnsub = window.NefertumFirebase.subscribeWishlist(cloudIds => {
      if (!seededLocalWish && cloudIds.length === 0 && EXPLORE_STATE.wishlist.size > 0) {
        seededLocalWish = true;
        EXPLORE_STATE.wishlist.forEach(wid => {
          const found = CATALOG_DATA.byId.get(wid);
          window.NefertumFirebase.saveWishlistItem({
            id: wid,
            name: found?.name || wid,
            brand: found?.brand || 'Nefertum',
            range: found?.range || 'curated',
            price: Number(found?.startingPrice || 0),
            image: found?.image || ''
          }).catch(() => {});
        });
        return;
      }
      seededLocalWish = true;
      EXPLORE_STATE.wishlist = new Set(cloudIds);
      try {
        localStorage.setItem('nefertum:wishlist', JSON.stringify(cloudIds));
      } catch (_) {}
      updateWishlistButtons();
      updateWishlistCount();
    });
  }

  window.addEventListener('nefertum:firebase-auth', e => {
    syncFirebaseExploreState(e.detail?.user || null);
  });
  if (window.NefertumFirebase?.getCurrentPatron?.()) {
    syncFirebaseExploreState(window.NefertumFirebase.getCurrentPatron());
  }

  // Initial theme check (tab-scoped so new tabs always boot in canonical Light theme)
  let savedTheme = 'light';
  try {
    savedTheme = sessionStorage.getItem('nefertum:theme') || 'light';
  } catch (_) {}
  if (savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    syncThemeControls(true);
  } else {
    syncThemeControls(false);
  }

  // Initial Bag Badge Sync
  updateNfBagBadge();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapExplore, { once: true });
} else {
  bootstrapExplore();
}

window.setNfAccordFilter = function(accordName) {
  EXPLORE_STATE.accord = accordName;
  const accordSelect = document.getElementById('nf-filter-accord');
  if (accordSelect) accordSelect.value = accordName;
  EXPLORE_STATE.page = 1;
  renderExploreView();
};

window.closeNfPDP = function() {
  closeQsizePop();
  clearPdpReviewsDom();
  const pdpEl = document.getElementById('nf-pdp-overlay');
  if (pdpEl) pdpEl.classList.remove('is-active');
  syncBackgroundInert();
  deactivatePdpIfOpen();
  syncScrollLock();
  if (window.location.hash.startsWith('#/product/')) {
    if (history.length > 1) {
      history.back();
    } else {
      window.location.hash = '#/explore';
    }
  }
};

window.toggleNfWish = toggleWishlist;
window.openNfPDP = openPDP;
window.closeQsizePop = closeQsizePop;
window.addEventListener('hashchange', closeQsizePop);
window.addEventListener('popstate', closeQsizePop);
