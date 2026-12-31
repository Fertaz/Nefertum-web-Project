// NEFERTUM — Editorial Storefront Interactive Controller
// Full live wiring to /api/* (Orders, Coupons, Reviews, Tracking, Auth, Concierge Chat)
// and real-time BroadcastChannel('nefertum-sync') bridge to the Operations Backend (/admin).

import {
  SWATCH_FORMATS,
  formatBdt,
  predictDeliveryZone,
  isValidBangladeshPhone,
  calculateBagTotals,
  matchFragrances,
  normalizeLiveCatalogItem,
  selectHomepageShowcase,
  searchLiveCatalog,
  toLocalWebpUrl,
  isExternalBottleUrl,
  resolveBottleImageUrl
} from './editorial-logic.js';
import { initEditorialMotion, refreshScrollReveals } from './editorial-motion.js';

let BOTTLE_IMAGES_MAP = null;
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

function renderCatalogMediaHtml(photoUrl, fallbackUrl, { alt = '', className = '', loading = '', style = '', thumb = false } = {}) {
  const safePhoto = photoUrl || fallbackUrl;
  const safeFallback = fallbackUrl || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
  const fbWebp = toLocalWebpUrl(safeFallback, thumb ? { thumb: true } : undefined) || safeFallback;
  if (isExternalBottleUrl(safePhoto)) {
    const cls = [className, 'is-bottle-photo'].filter(Boolean).join(' ');
    const loadAttr = loading ? ` loading="${escapeHtml(loading)}"` : '';
    const styleAttr = style ? ` style="${escapeHtml(style)}"` : '';
    return `<img${cls ? ` class="${escapeHtml(cls)}"` : ''} src="${escapeHtml(safePhoto)}" alt="${escapeHtml(alt)}"${loadAttr} decoding="async" referrerpolicy="no-referrer"${styleAttr} onerror="if(!this.dataset.fb){this.dataset.fb='1';this.classList.remove('is-bottle-photo');this.src='${escapeHtml(fbWebp)}';}" />`;
  }
  const clsAttr = className ? ` class="${escapeHtml(className)}"` : '';
  const loadAttr = loading ? ` loading="${escapeHtml(loading)}"` : '';
  const styleAttr = style ? ` style="${escapeHtml(style)}"` : '';
  return `<picture><source type="image/webp" srcset="${escapeHtml(toLocalWebpUrl(safePhoto, thumb ? { thumb: true } : undefined))}" /><img${clsAttr} src="${escapeHtml(safePhoto)}" alt="${escapeHtml(alt)}"${loadAttr} decoding="async" referrerpolicy="no-referrer"${styleAttr} /></picture>`;
}

function enrichCatalogItemPhoto(item) {
  if (!item) return item;
  const fallback = item.fallbackPhoto || item.photo || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
  const resolved = resolveBottleImageUrl({ ...item, photo: undefined }, BOTTLE_IMAGES_MAP);
  item.fallbackPhoto = fallback;
  item.photo = resolved || fallback;
  return item;
}

let LIVE_CATALOG = [];
let LIVE_CATALOG_BY_ID = new Map();
let CATALOG_TOTAL_COUNT = 0;
let CATALOG_LOADED = false;
let FULL_CATALOG_LOADED = false;
let CATALOG_LOAD_ERROR = false;
let CATALOG_LOAD_PROMISE = null;

// Slim homepage slice: fetch top-rated SKUs per range in parallel (~74 KB raw vs 3.59 MB full catalog)
// so / renders all 24 showcase cards (36 in grid view), range tabs (all/expressions/atelier/curated/vault),
// family filters, and ritual matcher without downloading the full 2,078-SKU catalog on cold load.
const HOMEPAGE_SLICE_PER_RANGE = 16;

async function loadLiveCatalog() {
  if (CATALOG_LOADED && LIVE_CATALOG.length > 0) return LIVE_CATALOG;
  if (CATALOG_LOAD_PROMISE) return CATALOG_LOAD_PROMISE;

  CATALOG_LOAD_PROMISE = (async () => {
    let rawItems = [];
    let totalFromRanges = 0;
    let allSlicesOk = true;

    try {
      const ranges = ['expressions', 'atelier', 'curated'];
      const [results] = await Promise.all([
        Promise.allSettled(
          ranges.map(async range => {
            const res = await fetch(`/api/catalog?range=${encodeURIComponent(range)}&sort=rating&limit=${HOMEPAGE_SLICE_PER_RANGE}`);
            if (!res.ok) return null;
            const data = JSON.parse(await res.text());
            if (data?.ok && Array.isArray(data.items) && data.items.length > 0) {
              return { items: data.items, total: Number(data.total) || data.items.length };
            }
            return null;
          })
        ),
        loadBottleImagesMap()
      ]);
      const seenIds = new Set();
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) {
          totalFromRanges += r.value.total;
          for (const item of r.value.items) {
            if (item?.id && !seenIds.has(item.id)) {
              seenIds.add(item.id);
              rawItems.push(item);
            }
          }
        } else {
          allSlicesOk = false;

        }
      }
    } catch (_) {
      allSlicesOk = false;
    }

    if (!rawItems.length) {
      const seenUrls = new Set();
      for (const fallbackUrl of ['./assets/publicCatalog.json', '/assets/publicCatalog.json']) {
        let key = fallbackUrl;
        try {
          key = new URL(fallbackUrl, window.location.href).href;
        } catch (_) {}
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        try {
          const res = await fetch(fallbackUrl);
          if (res.ok) {
            const rawJson = JSON.parse(await res.text());
            const data = rawJson && rawJson.format === 'nefertum-catalog-col-v1'
              ? (await import('./fragranceStats.js')).hydrateCatalogData(rawJson)
              : rawJson;
            const combined = [
              ...(data.atelier || []),
              ...(data.expressions || []),
              ...(data.curated || [])
            ];
            if (combined.length > 0) {
              rawItems = combined;
              totalFromRanges = combined.length;
              FULL_CATALOG_LOADED = true;
              break;
            }
          }
        } catch (_) {}
      }
    }

    if (Array.isArray(rawItems) && rawItems.length > 0) {
      await loadBottleImagesMap();
      LIVE_CATALOG = rawItems.map(normalizeLiveCatalogItem).filter(Boolean).map(enrichCatalogItemPhoto);
      LIVE_CATALOG_BY_ID = new Map(LIVE_CATALOG.map(item => [item.id, item]));
      CATALOG_TOTAL_COUNT = allSlicesOk && totalFromRanges > LIVE_CATALOG.length ? totalFromRanges : LIVE_CATALOG.length;
      CATALOG_LOADED = true;
      CATALOG_LOAD_ERROR = false;
    } else {
      CATALOG_LOAD_ERROR = true;
    }

    return LIVE_CATALOG;
  })();

  return CATALOG_LOAD_PROMISE;
}

// ============================================================================
// LAZY LOADER FOR EXPLORE & PDP CONTROLLER (assets/explore.js)
// Defers ~134 KB on cold `/` loads while keeping `#/explore`, `#/product/:id`,
// hover intents, keyboard shortcuts, and inline modal hooks instant and safe.
// ============================================================================
let EXPLORE_LOAD_PROMISE = null;
let EXPLORE_LOADED = false;

function isExploreHash(hash = window.location.hash || '') {
  return hash.startsWith('#/explore') || hash.startsWith('#/product/');
}

function ensureExploreLoaded() {
  if (EXPLORE_LOADED) return Promise.resolve();
  if (EXPLORE_LOAD_PROMISE) return EXPLORE_LOAD_PROMISE;
  EXPLORE_LOAD_PROMISE = import('./explore.js')
    .then(mod => {
      EXPLORE_LOADED = true;
      return mod;
    })
    .catch(err => {
      EXPLORE_LOAD_PROMISE = null;
      console.error('Failed to lazy-load explore.js:', err);
      throw err;
    });
  return EXPLORE_LOAD_PROMISE;
}

const _lazyOpenNfPDP = id => {
  const alreadyExploreHash = isExploreHash();
  ensureExploreLoaded()
    .then(() => {
      if (alreadyExploreHash && document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')) {
        return;
      }
      if (typeof window.openNfPDP === 'function' && window.openNfPDP !== _lazyOpenNfPDP) {
        window.openNfPDP(id);
      }
    })
    .catch(() => {});
};

const _lazyCloseNfPDP = () => {
  if (EXPLORE_LOADED && typeof window.closeNfPDP === 'function' && window.closeNfPDP !== _lazyCloseNfPDP) {
    window.closeNfPDP();
    return;
  }
  document.getElementById('nf-pdp-overlay')?.classList.remove('is-active');
  syncBodyScrollLock();
};

const _lazyOpenWholesaleModal = () => {
  ensureExploreLoaded()
    .then(() => {
      if (typeof window.openWholesaleModal === 'function' && window.openWholesaleModal !== _lazyOpenWholesaleModal) {
        window.openWholesaleModal();
      }
    })
    .catch(() => {});
};

const _lazyCloseWholesaleModal = () => {
  if (EXPLORE_LOADED && typeof window.closeWholesaleModal === 'function' && window.closeWholesaleModal !== _lazyCloseWholesaleModal) {
    window.closeWholesaleModal();
    return;
  }
  const modal = document.getElementById('nf-wholesale-modal');
  if (modal) modal.style.display = 'none';
  syncBodyScrollLock();
};

const _lazyHandleNfReviewSubmit = e => {
  if (e?.preventDefault) e.preventDefault();
  ensureExploreLoaded()
    .then(() => {
      if (typeof window.handleNfReviewSubmit === 'function' && window.handleNfReviewSubmit !== _lazyHandleNfReviewSubmit) {
        window.handleNfReviewSubmit(e);
      }
    })
    .catch(() => {});
};

if (typeof window !== 'undefined') {
  if (typeof window.openNfPDP !== 'function') window.openNfPDP = _lazyOpenNfPDP;
  if (typeof window.closeNfPDP !== 'function') window.closeNfPDP = _lazyCloseNfPDP;
  if (typeof window.openWholesaleModal !== 'function') window.openWholesaleModal = _lazyOpenWholesaleModal;
  if (typeof window.closeWholesaleModal !== 'function') window.closeWholesaleModal = _lazyCloseWholesaleModal;
  if (typeof window.handleNfReviewSubmit !== 'function') window.handleNfReviewSubmit = _lazyHandleNfReviewSubmit;

  if (isExploreHash()) {
    ensureExploreLoaded().catch(() => {});
  }

  window.addEventListener('hashchange', () => {
    if (isExploreHash()) {
      ensureExploreLoaded().catch(() => {});
    }
  });

  const prefetchExploreOnIntent = e => {
    if (EXPLORE_LOADED || EXPLORE_LOAD_PROMISE) return;
    if (e.target?.closest?.('a[href^="#/explore"], a[href^="#/product/"], [data-value^="#/explore"], [data-value^="#/product/"], #footer-open-wholesale')) {
      ensureExploreLoaded().catch(() => {});
    }
  };
  document.addEventListener('pointerover', prefetchExploreOnIntent, { passive: true });

  window.addEventListener('keydown', e => {
    if (EXPLORE_LOADED) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    const conciergePanel = document.getElementById('customer-concierge-panel');
    const conciergeOpen = Boolean(conciergePanel && (!conciergePanel.hidden || conciergePanel.classList.contains('is-open')));
    if (
      document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open') ||
      conciergeOpen
    ) {
      return;
    }
    if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      ensureExploreLoaded()
        .then(() => {
          setTimeout(() => {
            const searchInput = document.getElementById('nf-search-input');
            if (searchInput) {
              searchInput.focus();
              searchInput.select();
            }
          }, 80);
        })
        .catch(() => {});
      window.location.hash = '#/explore';
    } else if (e.key === 'b' || e.key === 'B') {
      if (window.NefertumStore?.openBag) {
        e.preventDefault();
        window.NefertumStore.openBag();
      }
    }
  });
}

const DEFAULT_PATRON_REVIEWS = [
  {
    author: 'Navid Chowdhury',
    role: 'Verified Patron · Gulshan 2',
    text: 'Wore the 10ml Attar Al Kaba Expression across 34°C Dhaka meetings before committing to the 50ml flacon. Poised oud, rose, and amber past midnight.'
  },
  {
    author: 'Farhan Kabir',
    role: 'Verified Patron · Banani',
    text: 'Apple Musk from the Dhaka Atelier series carries clean pure-oil depth without synthetic harshness. One swipe lasted straight into the next afternoon.'
  },
  {
    author: 'Mehreen Alam',
    role: 'Atelier Commission · Dhanmondi',
    text: 'Ordered an In-House Atelier custom extrait for a winter wedding. Velvet rose and incense smoke—every guest asked which house compounded it.'
  },
  {
    author: 'Rafiul Islam',
    role: 'Verified Patron · Chattogram',
    text: 'Verified Nishane Hacivat batch decanted cleanly with zero leakage to Chattogram. Crisp oakmoss and unmistakable authenticity.'
  },
  {
    author: 'Samira Karim',
    role: 'Verified Patron · Uttara',
    text: 'The 5ml pocket decant of Baccarat Rouge 540 Extrait is the smartest way to carry pure saffron-ambergris for evening dinners.'
  },
  {
    author: 'Tasnim Rahman',
    role: 'Verified Patron · Baridhara',
    text: 'Complimentary wax-sealed linen presentation arrived inside 24 hours in Dhaka. Finally a fragrance house with honest range transparency.'
  }
];

const STATE = {
  cart: [],
  selectedFormatById: {},
  rangeFilter: 'all',
  familyFilter: 'all',
  isGridView: false,
  deliveryZone: 'inside_dhaka',
  paymentMethod: 'cod',
  appliedCoupon: null,
  couponMessage: '',
  giftWrap: false,
  giftNote: '',
  lastOrderReceipt: null,
  currentUser: null,
  authTab: 'login',
  accountTab: 'orders',
  ritualState: { vibe: 'sovereign', occasion: 'evening', format: 'bottle', showResults: false },
  activeProductId: null,
  activeProductFormat: 'bottle',
  merchantNumbers: { bkash: '01712-345678', nagad: '01912-876543' },
  deliverySettings: { deliveryDhaka: 80, deliveryOutside: 150, freeDeliveryThreshold: 5000 },
  senderPhone: '',
  trxId: ''
};

let activeOverlay = null;
let lastFocusedElement = null;
let deactivateOverlayA11y = null;
let toastTimer = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  const el = document.getElementById('s-toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('is-visible');
  }, 3200);
}

function broadcastSync(payload) {
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('nefertum-sync');
      bc.postMessage(payload);
      bc.close();
    } catch (_) {}
  }
}

let isHydratingCloudCart = false;
let cloudCartSyncTimer = null;
let cartStorageTimer = null;
let cartStorageDirty = false;
const CART_STORAGE_DEBOUNCE_MS = 120;

function flushCartStorage() {
  if (cartStorageTimer) {
    clearTimeout(cartStorageTimer);
    cartStorageTimer = null;
  }
  if (!cartStorageDirty) return;
  cartStorageDirty = false;
  try {
    localStorage.setItem('nefertum:cart', JSON.stringify(STATE.cart));
  } catch (_) {}
}

function saveCart({ immediate = false } = {}) {
  cartStorageDirty = true;
  if (immediate) {
    flushCartStorage();
  } else {
    if (cartStorageTimer) clearTimeout(cartStorageTimer);
    cartStorageTimer = setTimeout(flushCartStorage, CART_STORAGE_DEBOUNCE_MS);
  }
  if (!isHydratingCloudCart && window.NefertumFirebase?.getCurrentPatron?.()) {

    clearTimeout(cloudCartSyncTimer);
    cloudCartSyncTimer = setTimeout(() => {
      window.NefertumFirebase.syncCartToCloud?.(STATE.cart)?.catch?.(err => {
        if (window.NefertumFirebase.isQuotaExceededError?.(err)) {
          showToast('Cloud sync quota reached for today — saved locally.');
        }
      });
    }, 250);
  }
}

function loadCart() {
  try {
    const raw = JSON.parse(localStorage.getItem('nefertum:cart') || '[]');
    if (Array.isArray(raw)) {
      STATE.cart = raw.filter(i => i && i.id && Number(i.price) > 0);
    }
  } catch (_) {
    STATE.cart = [];
  }
}

// Global bridge for Explore / PDP module
window.NefertumStore = {
  STATE,
  addToBag(item) {
    const unitPrice = Number(item?.price);
    if (!item || !item.id || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      showToast('This fragrance is available by inquiry only.');
      return false;
    }
    const fmt = item.formatKey || 'bottle';
    const formatLabel = item.format || `${item.sizeMl || 50}ml Flacon`;
    const blendKey = Array.isArray(item.blendOilIds) && item.blendOilIds.length
      ? [...new Set(item.blendOilIds.map(String))].sort().join('+')
      : '';
    const comboKey = Array.isArray(item.comboIds) && item.comboIds.length
      ? item.comboIds.map(String).join('+')
      : '';
    const existing = STATE.cart.find(c => {
      const cBlend = Array.isArray(c.blendOilIds) && c.blendOilIds.length
        ? [...new Set(c.blendOilIds.map(String))].sort().join('+')
        : '';
      const cCombo = Array.isArray(c.comboIds) && c.comboIds.length
        ? c.comboIds.map(String).join('+')
        : '';
      return (
        c.id === item.id &&
        c.formatKey === fmt &&
        c.format === formatLabel &&
        cBlend === blendKey &&
        cCombo === comboKey
      );
    });
    if (existing) {
      existing.qty = (existing.qty || 1) + (item.qty || 1);
    } else {
      STATE.cart.push({
        id: item.id,
        name: item.name,
        range: item.range || 'curated',
        formatKey: fmt,
        format: formatLabel,
        sizeMl: item.sizeMl || parseInt(item.format, 10) || 50,
        concentration: item.concentration || (item.range === 'atelier' ? 'Pure Attar Oil' : 'Extrait de Parfum'),
        price: Number(item.price) || 0,
        photo: item.image || item.photo || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg',
        qty: item.qty || 1,
        ...(Array.isArray(item.blendOilIds) && item.blendOilIds.length ? { blendOilIds: [...item.blendOilIds] } : {}),
        ...(item.isCombo ? { isCombo: true } : {}),
        ...(item.comboType ? { comboType: item.comboType } : {}),
        ...(Array.isArray(item.comboIds) && item.comboIds.length ? { comboIds: [...item.comboIds] } : {})
      });
    }
    STATE.lastOrderReceipt = null;
    saveCart({ immediate: true });
    updateBagHeaderCount();
    showToast(`Added ${item.name} (${formatLabel}) to your Scent Bag`);
  },
  openBag() {
    const triggerEl = document.activeElement && document.activeElement !== document.body
      ? document.activeElement
      : (document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')
          ? document.getElementById('nf-btn-bag-pdp')
          : (document.getElementById('nf-explore-overlay')?.classList.contains('is-active')
              ? document.getElementById('nf-btn-bag')
              : document.getElementById('nav-bag-btn')));
    renderCartDrawer();
    openOverlay(document.getElementById('cart-drawer'), triggerEl);
  },
  openSheetsManager() {
    return loadSheetsManager()
      .then(mgr => mgr.open())
      .catch(() => {
        showToast('Could not load Google Sheets manager. Please try again.');
      });
  },
  openOrderTracker() {
    openOverlay(document.getElementById('modal-track'));
  },
  activateModalA11y(container, opts) {
    return activateModalA11y(container, opts);
  },
  syncScrollLock() {
    syncBodyScrollLock();
  },
  setRangeFilter(range, opts = {}) {
    const nextRange = String(range || 'all');
    STATE.rangeFilter = nextRange;
    document.querySelectorAll('[data-range-filter]').forEach(t => {
      const active = t.dataset.rangeFilter === nextRange;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    const track = document.getElementById('products-track');
    if (track) track.scrollLeft = 0;
    if (opts.source !== 'rubber-segment') {
      window.dispatchEvent(new CustomEvent('nefertum:range-change', { detail: { range: nextRange } }));
    }
    renderCatalog();
  },
  showToast(msg) {
    showToast(msg);
  }
};

// ============================================================================
// OVERLAY & ACCESSIBILITY MANAGEMENT
// ============================================================================
function syncBodyScrollLock() {
  const editorialOpen = Boolean(
    document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')
  );
  const wsModal = document.getElementById('nf-wholesale-modal');
  const wsOpen = Boolean(wsModal && wsModal.style.display && wsModal.style.display !== 'none');
  const exploreOpen = Boolean(
    document.getElementById('nf-explore-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-pdp-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-filter-drawer')?.classList.contains('is-open') ||
    wsOpen
  );
  const introLocked = document.body.classList.contains('is-intro-locked');
  document.body.style.overflow = (editorialOpen || exploreOpen || introLocked) ? 'hidden' : '';
}
document.addEventListener('nefertum:intro-complete', syncBodyScrollLock);
document.addEventListener('nefertum:intro-complete', () => {
  if (document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')) return;
  const wsEl = document.getElementById('nf-wholesale-modal');
  if (wsEl && ((wsEl.style.display && wsEl.style.display !== 'none') || window.getComputedStyle(wsEl).display !== 'none')) return;
  const pickVisible = (container, selectors) => {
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
    return getFocusableDescendants(container)[0] || container;
  };
  const pdpEl = document.getElementById('nf-pdp-overlay');
  if (pdpEl?.classList.contains('is-active') && !pdpEl.contains(document.activeElement)) {
    pickVisible(pdpEl, ['.nf-back-btn', '.nf-drawer-close', 'button', 'a[href]'])?.focus?.();
    return;
  }
  const exploreEl = document.getElementById('nf-explore-overlay');
  if (exploreEl?.classList.contains('is-active') && !exploreEl.contains(document.activeElement)) {
    pickVisible(exploreEl, ['.nf-back-btn', '#nf-search-input'])?.focus?.();
  }
});

const FOCUSABLE_DESCENDANT_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

function isFocusableNodeVisible(el) {
  if (!el || typeof el.focus !== 'function' || el.disabled || el.hidden) return false;
  if (el.closest('[hidden], [inert]')) return false;
  if (el.style?.display === 'none' || el.style?.visibility === 'hidden') return false;
  if (el.offsetParent !== null) return true;
  if (el.getClientRects().length === 0) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function getFocusableDescendants(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_DESCENDANT_SELECTOR)).filter(isFocusableNodeVisible);
}

function getFirstFocusableDescendant(container) {
  if (!container) return null;
  const nodes = container.querySelectorAll(FOCUSABLE_DESCENDANT_SELECTOR);
  for (let i = 0; i < nodes.length; i++) {
    if (isFocusableNodeVisible(nodes[i])) return nodes[i];
  }
  return null;
}

const modalA11yStack = [];

function activateModalA11y(container, { initialFocus, isTopmost } = {}) {
  if (!container) {
    return () => {};
  }
  const previousFocus = document.activeElement;
  let active = true;
  const stackEntry = { container };
  modalA11yStack.push(stackEntry);
  const checkTopmost = () => {
    if (!active) return false;
    if (modalA11yStack.length > 0 && modalA11yStack[modalA11yStack.length - 1] !== stackEntry) {
      return false;
    }
    return typeof isTopmost === 'function' ? isTopmost() : true;
  };

  const focusInitial = () => {
    if (!active || !checkTopmost()) return;
    let target = typeof initialFocus === 'function' ? initialFocus() : initialFocus;
    if (!isFocusableNodeVisible(target)) {
      target = getFirstFocusableDescendant(container) || container;
    }
    if (target === container && !container.hasAttribute('tabindex')) {
      container.setAttribute('tabindex', '-1');
    }
    if (target && typeof target.focus === 'function') {
      try { target.focus(); } catch (_) {}
    }
  };

  focusInitial();
  const focusTimer = setTimeout(() => {
    if (!active || !checkTopmost()) return;
    if (!container.contains(document.activeElement)) {
      focusInitial();
    }
  }, 40);

  const onKeyDown = e => {
    if (!active || e.key !== 'Tab' || !checkTopmost()) return;
    const focusables = getFocusableDescendants(container);
    if (!focusables.length) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!container.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  document.addEventListener('keydown', onKeyDown, true);

  return function deactivate({ restoreFocus = true } = {}) {
    if (!active) return;
    active = false;
    const stackIdx = modalA11yStack.indexOf(stackEntry);
    if (stackIdx !== -1) modalA11yStack.splice(stackIdx, 1);
    clearTimeout(focusTimer);
    document.removeEventListener('keydown', onKeyDown, true);
    if (restoreFocus && previousFocus && typeof previousFocus.focus === 'function' && document.contains(previousFocus)) {
      try { previousFocus.focus(); } catch (_) {}
    }
  };
}

function isElementFocusableVisible(el) {
  if (!el || el === document.body || typeof el.focus !== 'function' || !document.contains(el)) return false;
  if (el.disabled || el.closest('[hidden], [inert]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
  if (el.offsetParent === null && style.position !== 'fixed') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0;
}

function openOverlay(el, triggerEl = null) {
  if (!el) return;
  if (activeOverlay && activeOverlay !== el) {
    activeOverlay.classList.remove('is-open');
    if (deactivateOverlayA11y) {
      deactivateOverlayA11y({ restoreFocus: false });
      deactivateOverlayA11y = null;
    }
  } else if (!activeOverlay) {
    const activeEl = document.activeElement;
    const activeUsable = isElementFocusableVisible(activeEl) && !el.contains(activeEl);
    lastFocusedElement = activeUsable
      ? activeEl
      : (isElementFocusableVisible(triggerEl) ? triggerEl : null);
  }
  activeOverlay = el;
  el.classList.add('is-open');
  document.getElementById('global-backdrop')?.classList.add('is-open');
  syncBodyScrollLock();

  deactivateOverlayA11y = activateModalA11y(el, {
    initialFocus: () => el.querySelector('input:not([type="hidden"]), select, textarea, button:not([disabled]), [href]')
  });
}

function closeOverlays() {
  const closingOverlay = activeOverlay;
  if (closingOverlay?.id === 'cart-drawer' || cartStorageDirty) {
    flushCartStorage();
  }
  if (activeOverlay) {
    activeOverlay.classList.remove('is-open');
    activeOverlay = null;
  }
  document.querySelectorAll('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open').forEach(node => {
    node.classList.remove('is-open');
  });
  document.getElementById('global-backdrop')?.classList.remove('is-open');
  document.getElementById('btn-open-mobile-nav')?.setAttribute('aria-expanded', 'false');
  if (deactivateOverlayA11y) {
    deactivateOverlayA11y({ restoreFocus: false });
    deactivateOverlayA11y = null;
  }
  syncBodyScrollLock();
  const resolveActiveFallbackFocus = () => {
    const pdpEl = document.getElementById('nf-pdp-overlay');
    if (pdpEl?.classList.contains('is-active')) {
      const pdpBack = pdpEl.querySelector('.nf-back-btn');
      if (isElementFocusableVisible(pdpBack)) return pdpBack;
      const pdpFocusable = getFocusableDescendants(pdpEl)[0];
      if (isElementFocusableVisible(pdpFocusable)) return pdpFocusable;
    }
    const exploreEl = document.getElementById('nf-explore-overlay');
    if (exploreEl?.classList.contains('is-active')) {
      const expBack = exploreEl.querySelector('.nf-back-btn');
      if (isElementFocusableVisible(expBack)) return expBack;
      const expFocusable = getFocusableDescendants(exploreEl)[0];
      if (isElementFocusableVisible(expFocusable)) return expFocusable;
    }
    const conciergeLauncher = document.getElementById('customer-concierge-launcher');
    if (isElementFocusableVisible(conciergeLauncher)) return conciergeLauncher;
    return null;
  };
  let focusTarget = isElementFocusableVisible(lastFocusedElement) ? lastFocusedElement : null;
  if (!focusTarget) {
    focusTarget = resolveActiveFallbackFocus();
  }
  if (focusTarget && typeof focusTarget.focus === 'function') {
    try { focusTarget.focus(); } catch (_) {}
  }
  if (closingOverlay && closingOverlay.contains(document.activeElement)) {
    const fallback = resolveActiveFallbackFocus();
    if (fallback && typeof fallback.focus === 'function') {
      try { fallback.focus(); } catch (_) {}
    } else {
      try { document.activeElement?.blur?.(); } catch (_) {}
    }
  }
  lastFocusedElement = null;
}

let sheetsManagerInstance = null;
let sheetsManagerLoadPromise = null;

function loadSheetsManager() {
  if (sheetsManagerInstance) return Promise.resolve(sheetsManagerInstance);
  if (!sheetsManagerLoadPromise) {
    sheetsManagerLoadPromise = import('./sheets-manager.js')
      .then(({ createGoogleSheetsManager }) => {
        sheetsManagerInstance = createGoogleSheetsManager({
          openOverlay,
          closeOverlays,
          showToast,
          getCurrentCatalogItems: () => LIVE_CATALOG
        });
        return sheetsManagerInstance;
      })
      .catch(err => {
        sheetsManagerLoadPromise = null;
        throw err;
      });
  }
  return sheetsManagerLoadPromise;
}
window.__loadSheetsManager = loadSheetsManager;

// ============================================================================
// SIGNATURE ANIMATION: "BOTTLES JUMP INTO THE BAG"
// ============================================================================
function animateBottleToBag(sourceEl, imgSrc) {
  const bagBtn = (document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')
    ? document.getElementById('nf-btn-bag-pdp')
    : null) ||
    document.getElementById('nf-btn-bag') ||
    document.getElementById('nav-bag-btn') ||
    document.querySelector('.nav__cart-btn');
  if (!bagBtn) return;

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || !sourceEl || !imgSrc) {
    bumpBagBadge();
    return;
  }

  const from = sourceEl.getBoundingClientRect();
  const to = bagBtn.getBoundingClientRect();

  const clone = document.createElement('img');
  clone.src = toLocalWebpUrl(imgSrc, { thumb: true }) || imgSrc;
  clone.alt = '';
  clone.className = 's-fly-bottle';
  const startW = Math.min(84, Math.max(54, from.width * 0.28));
  const startH = startW * 1.15;
  clone.style.width = `${startW}px`;
  clone.style.height = `${startH}px`;
  clone.style.left = `${from.left + from.width / 2 - startW / 2}px`;
  clone.style.top = `${from.top + from.height / 2 - startH / 2}px`;
  document.body.appendChild(clone);

  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  const endX = to.left + to.width / 2;
  const endY = to.top + to.height / 2;
  const ctrlX = (startX + endX) / 2 + (startX < endX ? -40 : 40);
  const ctrlY = Math.min(startY, endY) - 130;

  const duration = 620;
  const startTime = performance.now();

  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const easeT = 1 - Math.pow(1 - t, 3);
    const inv = 1 - easeT;
    const x = inv * inv * startX + 2 * inv * easeT * ctrlX + easeT * easeT * endX;
    const y = inv * inv * startY + 2 * inv * easeT * ctrlY + easeT * easeT * endY;
    const scale = 1 - easeT * 0.72;
    const rot = easeT * 22;
    clone.style.transform = `translate(${x - startX}px, ${y - startY}px) scale(${scale}) rotate(${rot}deg)`;
    clone.style.opacity = t > 0.82 ? String(Math.max(0, (1 - t) / 0.18)) : '1';

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      clone.remove();
      bumpBagBadge();
    }
  }
  requestAnimationFrame(step);
}

function bumpBagBadge() {
  const bagBtn = document.getElementById('nav-bag-btn');
  if (!bagBtn) return;
  bagBtn.classList.remove('is-bumped');
  void bagBtn.offsetWidth;
  bagBtn.classList.add('is-bumped');
}

// ============================================================================
// CATALOG CAROUSEL, SWATCHES & ADD TO BAG
// ============================================================================
function updateBagHeaderCount() {
  const totals = calculateBagTotals(STATE.cart, {
    zone: STATE.deliveryZone,
    appliedCoupon: STATE.appliedCoupon,
    deliverySettings: STATE.deliverySettings
  });
  const countEl = document.getElementById('nav-bag-count');
  const bagBtn = document.getElementById('nav-bag-btn');
  if (countEl) countEl.textContent = String(totals.itemCount);
  if (bagBtn) bagBtn.setAttribute('aria-label', `Open shopping bag, ${totals.itemCount} items`);
  if (typeof window.updateNfBagBadge === 'function') {
    window.updateNfBagBadge();
  }
}

function addItemToBag(fragId, formatKey, triggerImgEl) {
  const frag = LIVE_CATALOG_BY_ID.get(fragId);
  if (!frag) return;
  const swatches = Array.isArray(frag.swatches) && frag.swatches.length ? frag.swatches : SWATCH_FORMATS;
  const fmt = formatKey || STATE.selectedFormatById[fragId] || swatches[0]?.key || 'bottle';
  const swatchObj = swatches.find(s => s.key === fmt) || swatches[0];
  const unitPrice = frag.prices?.[fmt] || swatchObj?.price || frag.prices?.bottle || frag.startingPrice || 0;
  if (unitPrice <= 0) return;
  const formatLabel = frag.volumes?.[fmt] || swatchObj?.label || '50ml Flacon';
  const sizeMl = swatchObj?.sizeMl || parseInt(formatLabel, 10) || 50;

  const existing = STATE.cart.find(item => item.id === frag.id && item.formatKey === fmt);
  if (existing) {
    existing.qty += 1;
  } else {
    STATE.cart.push({
      id: frag.id,
      name: frag.name,
      range: frag.range || 'curated',
      formatKey: fmt,
      format: formatLabel,
      sizeMl,
      concentration: frag.concentration,
      price: unitPrice,
      photo: frag.photo || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg',
      qty: 1
    });
  }

  STATE.lastOrderReceipt = null;
  saveCart({ immediate: true });
  updateBagHeaderCount();
  animateBottleToBag(triggerImgEl, frag.photo);
  showToast(`Added ${frag.name} (${formatLabel}) to your Scent Bag`);
}

function renderCatalog() {
  const track = document.getElementById('products-track');
  const countLabel = document.getElementById('catalog-count-label');
  if (!track) return;

  if (!CATALOG_LOADED && !CATALOG_LOAD_ERROR) {
    if (countLabel) {
      countLabel.textContent = 'Loading live catalog…';
    }
    track.innerHTML = `
      <div class="s-empty-state" role="status" aria-live="polite">
        <p style="margin:0;font-size:15px;color:var(--muted)">Loading live NEFERTUM catalog…</p>
      </div>
    `;
    return;
  }

  if (CATALOG_LOAD_ERROR && !LIVE_CATALOG.length) {
    if (countLabel) {
      countLabel.textContent = 'Catalog unavailable';
    }
    track.innerHTML = `
      <div class="s-empty-state" role="alert">
        <p style="margin:0 0 12px;font-size:16px;font-weight:600">Unable to reach the live fragrance catalog right now.</p>
        <button class="s-btn s-btn--ink" type="button" id="btn-retry-catalog">Retry Loading Catalog</button>
      </div>
    `;
    document.getElementById('btn-retry-catalog')?.addEventListener('click', async () => {
      CATALOG_LOAD_PROMISE = null;
      window.__nefertumCatalogPromise = null;
      CATALOG_LOAD_ERROR = false;
      CATALOG_TOTAL_COUNT = 0;
      FULL_CATALOG_LOADED = false;
      renderCatalog();
      await loadLiveCatalog();
      renderCatalog();
    });
    return;
  }

  const filtered = selectHomepageShowcase(LIVE_CATALOG, {
    range: STATE.rangeFilter,
    family: STATE.familyFilter,
    limit: STATE.isGridView ? 36 : 24
  });

  if (countLabel) {
    const totalForLabel = CATALOG_TOTAL_COUNT > LIVE_CATALOG.length ? CATALOG_TOTAL_COUNT : LIVE_CATALOG.length;
    countLabel.textContent = `${filtered.length} featured · ${totalForLabel.toLocaleString('en-BD')} in Live Catalog`;
  }

  if (!filtered.length) {
    track.innerHTML = `
      <div class="s-empty-state">
        <p style="margin:0 0 12px;font-size:16px;font-weight:600">No fragrances match this filter combination.</p>
        <button class="s-btn s-btn--ink" type="button" id="btn-reset-filters">Reset Filters</button>
      </div>
    `;
    document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
      STATE.familyFilter = 'all';
      const sel = document.getElementById('family-filter-select');
      if (sel) sel.value = 'all';
      window.NefertumStore.setRangeFilter('all');
    });
    refreshScrollReveals();
    return;
  }

  track.innerHTML = filtered.map((frag, idx) => {
    const itemSwatches = Array.isArray(frag.swatches) && frag.swatches.length ? frag.swatches : SWATCH_FORMATS.slice(0, 1);
    const activeFmt =
      STATE.selectedFormatById[frag.id] && itemSwatches.some(s => s.key === STATE.selectedFormatById[frag.id])
        ? STATE.selectedFormatById[frag.id]
        : itemSwatches[0].key;
    const activeSwatchObj = itemSwatches.find(s => s.key === activeFmt) || itemSwatches[0];
    const currentPrice = frag.prices?.[activeFmt] || activeSwatchObj?.price || frag.startingPrice;

    const swatchesHtml = itemSwatches.map(sw => {
      const checked = sw.key === activeFmt;
      return `<button
        type="button"
        class="s-swatch"
        role="radio"
        aria-checked="${checked}"
        aria-label="${escapeHtml(frag.name)} ${escapeHtml(sw.label)}"
        title="${escapeHtml(sw.label)}"
        data-swatch-id="${escapeHtml(frag.id)}"
        data-swatch-fmt="${escapeHtml(sw.key)}"
        style="background:${sw.swatch}"
      ></button>`;
    }).join('');

    const provenanceLabel =
      frag.range === 'expressions' && frag.inspiredBy
        ? `Inspired by ${frag.inspiredBy}`
        : frag.brand || 'Nefertum Atelier';

    return `
      <article class="s-card" role="listitem" data-card-id="${escapeHtml(frag.id)}" style="--card-idx:${Math.min(idx, 5)}">
        <button type="button" class="s-card__media" data-open-pdp="${escapeHtml(frag.id)}" aria-label="View scent profile for ${escapeHtml(frag.name)}">
          <span class="s-card__tag">${escapeHtml(frag.badge)}</span>
          ${renderCatalogMediaHtml(frag.photo, frag.fallbackPhoto, { alt: `${frag.name} — ${frag.accord}`, loading: 'lazy' })}
        </button>

        <div class="s-card__body">
          <div class="s-swatches" role="radiogroup" aria-label="Select flacon size for ${escapeHtml(frag.name)}">
            ${swatchesHtml}
            <span class="s-swatch-label" data-swatch-label="${escapeHtml(frag.id)}">${escapeHtml(activeSwatchObj.short)}</span>
          </div>

          <button type="button" class="s-card__title-btn" data-open-pdp="${escapeHtml(frag.id)}">
            <h3 class="s-card__title">${escapeHtml(frag.name)}</h3>
          </button>
          <p class="s-card__accord">${escapeHtml(frag.accord)} · ${escapeHtml(frag.family)}</p>
          <div class="s-card__provenance-row">
            <span class="s-card__prov-pill s-card__prov-pill--gold">${escapeHtml(provenanceLabel)}</span>
            <span class="s-card__prov-pill">Dhaka 24h</span>
          </div>

          <div class="s-card__foot">
            <p class="s-card__price" data-card-price="${escapeHtml(frag.id)}">${formatBdt(currentPrice)}</p>
            <button type="button" class="s-add-btn" data-add-bag="${escapeHtml(frag.id)}" aria-label="Add ${escapeHtml(frag.name)} to bag">+ Bag</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  invalidateCarouselMetrics();
  scheduleCarouselProgress();
  refreshScrollReveals();
}

const carouselMetricsCache = {
  track: null,
  scrollWidth: 0,
  clientWidth: 0,
  dirty: true,
  lastThumbPct: '',
  lastTransform: '',
  lastPrevDisabled: null,
  lastNextDisabled: null
};
let carouselProgressRaf = 0;

function invalidateCarouselMetrics() {
  carouselMetricsCache.dirty = true;
}

function scheduleCarouselProgress() {
  if (carouselProgressRaf) return;
  carouselProgressRaf = requestAnimationFrame(() => {
    carouselProgressRaf = 0;
    updateCarouselProgress();
  });
}

function updateCarouselProgress() {
  const track = document.getElementById('products-track');
  const bar = document.getElementById('carousel-progress-bar');
  const prevBtn = document.getElementById('btn-carousel-prev');
  const nextBtn = document.getElementById('btn-carousel-next');
  if (!track || !bar) return;

  if (STATE.isGridView) {
    if (carouselMetricsCache.lastThumbPct !== '100%') {
      bar.style.width = '100%';
      carouselMetricsCache.lastThumbPct = '100%';
    }
    if (carouselMetricsCache.lastTransform !== 'translateX(0)') {
      bar.style.transform = 'translateX(0)';
      carouselMetricsCache.lastTransform = 'translateX(0)';
    }
    return;
  }

  // Read scrollLeft first, and only re-measure scrollWidth/clientWidth when invalidated
  const scrollLeft = track.scrollLeft;
  if (carouselMetricsCache.dirty || carouselMetricsCache.track !== track) {
    carouselMetricsCache.track = track;
    carouselMetricsCache.scrollWidth = track.scrollWidth;
    carouselMetricsCache.clientWidth = track.clientWidth;
    carouselMetricsCache.dirty = false;
  }

  const scrollWidth = carouselMetricsCache.scrollWidth;
  const clientWidth = carouselMetricsCache.clientWidth;
  const maxScroll = Math.max(1, scrollWidth - clientWidth);
  const ratio = Math.min(1, Math.max(0, scrollLeft / maxScroll));
  const thumbPctNum = Math.max(18, Math.min(100, (clientWidth / Math.max(clientWidth, scrollWidth)) * 100));
  const thumbPctStr = `${thumbPctNum}%`;
  const transformStr = `translateX(${ratio * ((100 - thumbPctNum) / thumbPctNum) * 100}%)`;

  if (carouselMetricsCache.lastThumbPct !== thumbPctStr) {
    bar.style.width = thumbPctStr;
    carouselMetricsCache.lastThumbPct = thumbPctStr;
  }
  if (carouselMetricsCache.lastTransform !== transformStr) {
    bar.style.transform = transformStr;
    carouselMetricsCache.lastTransform = transformStr;
  }

  const prevDisabled = scrollLeft <= 8;
  const nextDisabled = scrollLeft >= maxScroll - 8;
  if (prevBtn && carouselMetricsCache.lastPrevDisabled !== prevDisabled) {
    prevBtn.disabled = prevDisabled;
    carouselMetricsCache.lastPrevDisabled = prevDisabled;
  }
  if (nextBtn && carouselMetricsCache.lastNextDisabled !== nextDisabled) {
    nextBtn.disabled = nextDisabled;
    carouselMetricsCache.lastNextDisabled = nextDisabled;
  }
}

// ============================================================================
// CART & BANGLADESH CHECKOUT DRAWER
// ============================================================================
let cartDrawerBoundBody = null;
let cartDrawerRenderedMode = null; // 'empty' | 'receipt' | 'cart' | null
let cartDrawerRows = [];
let cartDrawerRefs = null;

function getCartItemRenderKey(item) {
  return [
    item?.id || '',
    item?.formatKey || '',
    item?.format || '',
    item?.name || '',
    item?.concentration || 'Extrait',
    Number(item?.price) || 0,
    item?.photo || ''
  ].join('\u0001');
}

function getMerchantDisplayNumber(paymentMethod) {
  return paymentMethod === 'bkash'
    ? (STATE.merchantNumbers?.bkash || '01712-345678')
    : (STATE.merchantNumbers?.nagad || '01912-876543');
}

function buildMerchantSectionHtml(paymentMethod, totals) {
  if (paymentMethod === 'cod') return '';
  const merchantNumDisplay = getMerchantDisplayNumber(paymentMethod);
  const label = paymentMethod === 'bkash' ? 'bKash' : 'Nagad';
  return `
    <div class="s-merchant-card" style="margin-top:10px;padding:12px;background:var(--sand,#e8e3d7);border:1px solid var(--line-strong,#c9c1b0);border-radius:8px;font-size:12.5px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span style="font-weight:700;color:var(--ink,#17140f)">
          ${label} Merchant Gateway
        </span>
        <span class="s-mono" style="font-size:11px;padding:2px 6px;border-radius:4px;background:var(--paper,#f4f1ea);color:var(--gold-text,#785904);font-weight:700;border:1px solid var(--line,#e2dccf)">
          Official Merchant
        </span>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;background:var(--paper,#f4f1ea);padding:8px 10px;border-radius:6px;border:1px solid var(--line,#e2dccf);margin-bottom:8px">
        <div>
          <div style="font-size:11px;color:var(--muted,#665f54);text-transform:uppercase;letter-spacing:0.04em">Merchant Recipient Number</div>
          <strong class="s-mono" id="merchant-wallet-num" style="font-size:14px;color:var(--ink,#17140f)">
            ${escapeHtml(merchantNumDisplay)}
          </strong>
        </div>
        <button type="button" class="s-btn s-btn--outline" id="btn-copy-merchant-num" style="padding:4px 10px;font-size:11.5px;height:auto">
          Copy Number
        </button>
      </div>

      <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px">
        <div style="width:52px;height:52px;background:#fff;border:1px solid var(--line-strong,#c9c1b0);border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;flex-shrink:0" title="Scan to pay in app">
          <svg style="width:26px;height:26px;opacity:0.85"><use href="#i-mark"/></svg>
          <span style="font-size:11px;font-weight:700;letter-spacing:0.02em;color:var(--muted,#665f54)">PAY QR</span>
        </div>
        <ol style="margin:0;padding-left:16px;font-size:11.5px;color:var(--ink-soft,#3a342c);line-height:1.4">
          <li>Open ${label} app &amp; select <strong>Make Payment</strong></li>
          <li>Recipient: <strong>${escapeHtml(merchantNumDisplay)}</strong> · Amt: <strong id="merchant-amt-text">${formatBdt(totals.finalTotal)}</strong></li>
          <li>Enter Reference <strong>NEFERTUM</strong> &amp; complete transaction</li>
        </ol>
      </div>
      <div style="font-size:11px;color:var(--muted,#665f54);font-style:italic">
        After sending payment, enter your wallet phone and Transaction ID (TrxID) below:
      </div>
    </div>

    <div class="s-grid-2" style="margin-top:8px">
      <div class="s-form-group">
        <label for="chk-sender">Wallet Sender Phone</label>
        <input class="s-input s-mono" id="chk-sender" type="tel" placeholder="01712345678" value="${escapeHtml(STATE.senderPhone || '')}" />
      </div>
      <div class="s-form-group">
        <label for="chk-trx">Transaction ID (TrxID)</label>
        <input class="s-input s-mono" id="chk-trx" type="text" placeholder="BK92A84X1" value="${escapeHtml(STATE.trxId || '')}" />
      </div>
    </div>
  `;
}

function buildGiftNoteHtml() {
  if (!STATE.giftWrap) return '';
  return `
    <div class="s-form-group">
      <label for="bag-gift-note">Handwritten Card Note (optional)</label>
      <input class="s-input" id="bag-gift-note" type="text" maxlength="200" placeholder="For an unforgettable evening…" value="${escapeHtml(STATE.giftNote)}" />
    </div>
  `;
}

function computeCurrentBagTotals() {
  return calculateBagTotals(STATE.cart, {
    zone: STATE.deliveryZone,
    appliedCoupon: STATE.appliedCoupon,
    deliverySettings: STATE.deliverySettings
  });
}

function syncCouponValidityAfterCartMutation() {
  if (!STATE.appliedCoupon) return false;
  const nextTotals = computeCurrentBagTotals();
  if (!nextTotals.couponValid) {
    const prevCode = STATE.appliedCoupon.code;
    STATE.appliedCoupon = null;
    STATE.couponMessage = STATE.cart.length
      ? `${prevCode} cleared: subtotal fell below minimum requirement.`
      : '';
    return true;
  }
  return false;
}

function patchCartDrawerShippingBar(totals) {
  if (!cartDrawerRefs) return;
  const isFree = totals.freeShippingRemaining === 0;
  if (cartDrawerRefs.lastShippingFree !== isFree || cartDrawerRefs.lastShippingRemaining !== totals.freeShippingRemaining) {
    cartDrawerRefs.lastShippingFree = isFree;
    cartDrawerRefs.lastShippingRemaining = totals.freeShippingRemaining;
    if (cartDrawerRefs.shippingText) {
      cartDrawerRefs.shippingText.innerHTML = isFree
        ? '<strong style="color:var(--moss)">Complimentary Nationwide Shipping Unlocked (৳0)</strong>'
        : `Add <strong class="s-mono">${formatBdt(totals.freeShippingRemaining)}</strong> more for complimentary delivery anywhere in Bangladesh.`;
    }
  }
  const pctStr = `${totals.freeShippingPct}%`;
  if (cartDrawerRefs.lastShippingPct !== pctStr && cartDrawerRefs.shippingFill) {
    cartDrawerRefs.lastShippingPct = pctStr;
    cartDrawerRefs.shippingFill.style.width = pctStr;
  }
}

function patchCartDrawerPromo() {
  if (!cartDrawerRefs) return;
  const input = cartDrawerRefs.promoInput;
  const targetCode = STATE.appliedCoupon?.code || '';
  if (input && document.activeElement !== input && input.value !== targetCode) {
    input.value = targetCode;
  }
  const msgEl = cartDrawerRefs.promoMsg;
  if (msgEl) {
    const msg = STATE.couponMessage || '';
    const color = STATE.appliedCoupon ? 'var(--moss)' : 'var(--danger)';
    if (cartDrawerRefs.lastPromoMsg !== msg) {
      cartDrawerRefs.lastPromoMsg = msg;
      msgEl.textContent = msg;
      msgEl.hidden = !msg;
    }
    if (cartDrawerRefs.lastPromoColor !== color) {
      cartDrawerRefs.lastPromoColor = color;
      msgEl.style.color = color;
    }
  }
}

function patchCartDrawerGiftWrap() {
  if (!cartDrawerRefs) return;
  if (cartDrawerRefs.giftWrapCheckbox && cartDrawerRefs.giftWrapCheckbox.checked !== Boolean(STATE.giftWrap)) {
    cartDrawerRefs.giftWrapCheckbox.checked = Boolean(STATE.giftWrap);
  }
  const activeGift = Boolean(STATE.giftWrap);
  if (cartDrawerRefs.lastGiftWrap !== activeGift && cartDrawerRefs.giftNoteWrap) {
    cartDrawerRefs.lastGiftWrap = activeGift;
    cartDrawerRefs.giftNoteWrap.innerHTML = buildGiftNoteHtml();
    cartDrawerRefs.giftNoteWrap.hidden = !activeGift;
  }
}

function patchCartDrawerZoneControls() {
  if (!cartDrawerRefs) return;
  if (cartDrawerRefs.zoneInsideRadio) {
    cartDrawerRefs.zoneInsideRadio.checked = STATE.deliveryZone === 'inside_dhaka';
  }
  if (cartDrawerRefs.zoneOutsideRadio) {
    cartDrawerRefs.zoneOutsideRadio.checked = STATE.deliveryZone === 'outside_dhaka';
  }
  const dhakaFee = `৳${Number(STATE.deliverySettings?.deliveryDhaka ?? 80)}`;
  const outsideFee = `৳${Number(STATE.deliverySettings?.deliveryOutside ?? 150)}`;
  if (cartDrawerRefs.lastDhakaFee !== dhakaFee && cartDrawerRefs.zoneInsideFee) {
    cartDrawerRefs.lastDhakaFee = dhakaFee;
    cartDrawerRefs.zoneInsideFee.textContent = dhakaFee;
  }
  if (cartDrawerRefs.lastOutsideFee !== outsideFee && cartDrawerRefs.zoneOutsideFee) {
    cartDrawerRefs.lastOutsideFee = outsideFee;
    cartDrawerRefs.zoneOutsideFee.textContent = outsideFee;
  }
}

function patchCartDrawerMerchantSection(totals) {
  if (!cartDrawerRefs) return;
  if (cartDrawerRefs.payCodRadio) cartDrawerRefs.payCodRadio.checked = STATE.paymentMethod === 'cod';
  if (cartDrawerRefs.payBkashRadio) cartDrawerRefs.payBkashRadio.checked = STATE.paymentMethod === 'bkash';
  if (cartDrawerRefs.payNagadRadio) cartDrawerRefs.payNagadRadio.checked = STATE.paymentMethod === 'nagad';

  const merchantKey = STATE.paymentMethod === 'cod'
    ? 'cod'
    : `${STATE.paymentMethod}:${getMerchantDisplayNumber(STATE.paymentMethod)}`;
  if (cartDrawerRefs.lastMerchantKey !== merchantKey && cartDrawerRefs.merchantWrap) {
    cartDrawerRefs.lastMerchantKey = merchantKey;
    cartDrawerRefs.merchantWrap.innerHTML = buildMerchantSectionHtml(STATE.paymentMethod, totals);
    cartDrawerRefs.merchantWrap.hidden = STATE.paymentMethod === 'cod';
    cartDrawerRefs.merchantAmtText = cartDrawerRefs.merchantWrap.querySelector('#merchant-amt-text');
    cartDrawerRefs.lastMerchantAmt = cartDrawerRefs.merchantAmtText?.textContent || '';
  } else if (cartDrawerRefs.merchantAmtText) {
    const amtStr = formatBdt(totals.finalTotal);
    if (cartDrawerRefs.lastMerchantAmt !== amtStr) {
      cartDrawerRefs.lastMerchantAmt = amtStr;
      cartDrawerRefs.merchantAmtText.textContent = amtStr;
    }
  }
}

function patchCartDrawerTotals(totalsInput) {
  if (!cartDrawerRefs) return;
  const totals = totalsInput || computeCurrentBagTotals();
  patchCartDrawerShippingBar(totals);

  const rawSubStr = formatBdt(totals.rawSubtotal);
  if (cartDrawerRefs.lastRawSub !== rawSubStr && cartDrawerRefs.rawSubVal) {
    cartDrawerRefs.lastRawSub = rawSubStr;
    cartDrawerRefs.rawSubVal.textContent = rawSubStr;
  }

  const showCombo = totals.comboDiscount > 0;
  if (cartDrawerRefs.comboRow && cartDrawerRefs.lastShowCombo !== showCombo) {
    cartDrawerRefs.lastShowCombo = showCombo;
    cartDrawerRefs.comboRow.hidden = !showCombo;
  }
  if (showCombo && cartDrawerRefs.comboVal) {
    const comboStr = `−${formatBdt(totals.comboDiscount)}`;
    if (cartDrawerRefs.lastComboVal !== comboStr) {
      cartDrawerRefs.lastComboVal = comboStr;
      cartDrawerRefs.comboVal.textContent = comboStr;
    }
  }

  const showCoupon = totals.couponDiscount > 0 && Boolean(STATE.appliedCoupon);
  if (cartDrawerRefs.couponRow && cartDrawerRefs.lastShowCoupon !== showCoupon) {
    cartDrawerRefs.lastShowCoupon = showCoupon;
    cartDrawerRefs.couponRow.hidden = !showCoupon;
  }
  if (showCoupon) {
    const couponLabel = `Promo (${STATE.appliedCoupon.code})`;
    const couponStr = `−${formatBdt(totals.couponDiscount)}`;
    if (cartDrawerRefs.couponLabel && cartDrawerRefs.lastCouponLabel !== couponLabel) {
      cartDrawerRefs.lastCouponLabel = couponLabel;
      cartDrawerRefs.couponLabel.textContent = couponLabel;
    }
    if (cartDrawerRefs.couponVal && cartDrawerRefs.lastCouponVal !== couponStr) {
      cartDrawerRefs.lastCouponVal = couponStr;
      cartDrawerRefs.couponVal.textContent = couponStr;
    }
  }

  const delivStr = totals.deliveryCost === 0 ? '৳0 (Free)' : formatBdt(totals.deliveryCost);
  if (cartDrawerRefs.lastDeliv !== delivStr && cartDrawerRefs.delivVal) {
    cartDrawerRefs.lastDeliv = delivStr;
    cartDrawerRefs.delivVal.textContent = delivStr;
  }

  const finalStr = formatBdt(totals.finalTotal);
  if (cartDrawerRefs.lastFinal !== finalStr && cartDrawerRefs.finalVal) {
    cartDrawerRefs.lastFinal = finalStr;
    cartDrawerRefs.finalVal.textContent = finalStr;
  }
  if (cartDrawerRefs.submitBtn && !cartDrawerRefs.submitBtn.disabled) {
    const btnLabel = `Confirm Order · ${finalStr}`;
    if (cartDrawerRefs.lastBtnLabel !== btnLabel) {
      cartDrawerRefs.lastBtnLabel = btnLabel;
      cartDrawerRefs.submitBtn.textContent = btnLabel;
    }
  }
  if (cartDrawerRefs.merchantAmtText && cartDrawerRefs.lastMerchantAmt !== finalStr) {
    cartDrawerRefs.lastMerchantAmt = finalStr;
    cartDrawerRefs.merchantAmtText.textContent = finalStr;
  }
}

function patchCartDrawerRow(idx) {
  const item = STATE.cart[idx];
  const row = cartDrawerRows[idx];
  if (!item || !row) return;
  const qtyStr = String(item.qty);
  if (row.lastQty !== qtyStr) {
    row.lastQty = qtyStr;
    row.qtySpan.textContent = qtyStr;
  }
  const priceStr = formatBdt(item.price * item.qty);
  if (row.lastPrice !== priceStr) {
    row.lastPrice = priceStr;
    row.priceSpan.textContent = priceStr;
  }
}

function removeCartDrawerRow(idx) {
  if (!STATE.cart[idx]) return;
  STATE.cart.splice(idx, 1);
  const couponChanged = syncCouponValidityAfterCartMutation();
  if (!STATE.cart.length) {
    saveCart({ immediate: true });
    updateBagHeaderCount();
    renderCartDrawer();
    return;
  }
  const [removed] = cartDrawerRows.splice(idx, 1);
  removed?.el?.remove();
  for (let j = idx; j < cartDrawerRows.length; j++) {
    const r = cartDrawerRows[j];
    const idxStr = String(j);
    r.el.dataset.bagRow = idxStr;
    r.decBtn.dataset.qtyDec = idxStr;
    r.incBtn.dataset.qtyInc = idxStr;
    r.remBtn.dataset.removeItem = idxStr;
  }
  saveCart();
  updateBagHeaderCount();
  if (couponChanged) patchCartDrawerPromo();
  patchCartDrawerTotals();
}

function canPatchExistingCartDrawer(body) {
  if (
    cartDrawerRenderedMode !== 'cart' ||
    !cartDrawerRefs?.form?.isConnected ||
    !body.contains(cartDrawerRefs.form)
  ) {
    return false;
  }
  if (cartDrawerRows.length !== STATE.cart.length) return false;
  for (let i = 0; i < STATE.cart.length; i++) {
    if (cartDrawerRows[i].key !== getCartItemRenderKey(STATE.cart[i])) return false;
  }
  return true;
}

function ensureCartDrawerDelegation(body) {
  if (!body || cartDrawerBoundBody === body) return;
  cartDrawerBoundBody = body;

  body.addEventListener('click', async e => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const incBtn = target.closest('[data-qty-inc]');
    if (incBtn && body.contains(incBtn)) {
      const i = Number(incBtn.dataset.qtyInc);
      if (STATE.cart[i]) {
        STATE.cart[i].qty += 1;
        const couponChanged = syncCouponValidityAfterCartMutation();
        saveCart();
        updateBagHeaderCount();
        if (cartDrawerRenderedMode === 'cart' && cartDrawerRows[i]) {
          patchCartDrawerRow(i);
          if (couponChanged) patchCartDrawerPromo();
          patchCartDrawerTotals();
        } else {
          renderCartDrawer();
        }
      }
      return;
    }

    const decBtn = target.closest('[data-qty-dec]');
    if (decBtn && body.contains(decBtn)) {
      const i = Number(decBtn.dataset.qtyDec);
      if (STATE.cart[i]) {
        if (STATE.cart[i].qty - 1 <= 0) {
          if (cartDrawerRenderedMode === 'cart' && cartDrawerRows[i]) {
            removeCartDrawerRow(i);
          } else {
            STATE.cart.splice(i, 1);
            syncCouponValidityAfterCartMutation();
            saveCart({ immediate: STATE.cart.length === 0 });
            updateBagHeaderCount();
            renderCartDrawer();
          }
        } else {
          STATE.cart[i].qty -= 1;
          const couponChanged = syncCouponValidityAfterCartMutation();
          saveCart();
          updateBagHeaderCount();
          if (cartDrawerRenderedMode === 'cart' && cartDrawerRows[i]) {
            patchCartDrawerRow(i);
            if (couponChanged) patchCartDrawerPromo();
            patchCartDrawerTotals();
          } else {
            renderCartDrawer();
          }
        }
      }
      return;
    }

    const remBtn = target.closest('[data-remove-item]');
    if (remBtn && body.contains(remBtn)) {
      const i = Number(remBtn.dataset.removeItem);
      if (cartDrawerRenderedMode === 'cart' && cartDrawerRows[i]) {
        removeCartDrawerRow(i);
      } else if (STATE.cart[i]) {
        STATE.cart.splice(i, 1);
        syncCouponValidityAfterCartMutation();
        saveCart({ immediate: STATE.cart.length === 0 });
        updateBagHeaderCount();
        renderCartDrawer();
      }
      return;
    }

    if (target.closest('#btn-copy-merchant-num')) {
      const num = getMerchantDisplayNumber(STATE.paymentMethod);
      window.copyMerchantNumber(num.replace(/\D/g, ''));
      return;
    }

    if (target.closest('#btn-apply-promo')) {
      const code = document.getElementById('bag-promo-input')?.value.trim().toUpperCase();
      if (!code) {
        STATE.appliedCoupon = null;
        STATE.couponMessage = '';
        patchCartDrawerPromo();
        patchCartDrawerTotals();
        return;
      }
      const prePromoTotals = calculateBagTotals(STATE.cart, {
        zone: STATE.deliveryZone,
        deliverySettings: STATE.deliverySettings
      });
      try {
        const res = await fetch(`/api/coupons/${encodeURIComponent(code)}?subtotal=${prePromoTotals.subtotalAfterCombo}`);
        const data = JSON.parse(await res.text());
        if (!res.ok) {
          STATE.appliedCoupon = null;
          STATE.couponMessage = data.error || 'Unable to apply coupon';
        } else {
          STATE.appliedCoupon = data.coupon || data;
          STATE.couponMessage = `Applied ${STATE.appliedCoupon.code}: −${formatBdt(data.discountAmount)}`;
        }
      } catch (_) {
        STATE.couponMessage = 'Network error checking coupon';
      }
      if (cartDrawerRenderedMode === 'cart' && cartDrawerRefs?.form?.isConnected) {
        patchCartDrawerPromo();
        patchCartDrawerTotals();
      } else {
        renderCartDrawer();
      }
      return;
    }

    if (target.closest('#btn-receipt-track') && STATE.lastOrderReceipt) {
      const ord = STATE.lastOrderReceipt;
      const idIn = document.getElementById('track-order-id');
      const phIn = document.getElementById('track-order-phone');
      if (idIn) idIn.value = ord.orderId;
      if (phIn) phIn.value = ord.phone;
      openOverlay(document.getElementById('modal-track'));
      document.getElementById('track-order-form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      return;
    }

    if (target.closest('#btn-receipt-continue')) {
      STATE.lastOrderReceipt = null;
      closeOverlays();
      return;
    }

    if (target.closest('#btn-empty-browse')) {
      closeOverlays();
      document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
    }
  });

  body.addEventListener('change', e => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.id === 'bag-gift-wrap') {
      STATE.giftWrap = target.checked;
      if (cartDrawerRenderedMode === 'cart' && cartDrawerRefs?.giftNoteWrap) {
        patchCartDrawerGiftWrap();
      } else {
        renderCartDrawer();
      }
      return;
    }

    if (target.name === 'zone') {
      STATE.deliveryZone = target.value;
      if (cartDrawerRenderedMode === 'cart' && cartDrawerRefs?.form?.isConnected) {
        patchCartDrawerZoneControls();
        patchCartDrawerTotals();
      } else {
        renderCartDrawer();
      }
      return;
    }

    if (target.name === 'pay') {
      STATE.paymentMethod = target.value;
      if (cartDrawerRenderedMode === 'cart' && cartDrawerRefs?.merchantWrap) {
        patchCartDrawerMerchantSection(computeCurrentBagTotals());
      } else {
        renderCartDrawer();
      }
    }
  });

  body.addEventListener('input', e => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.id === 'chk-sender') {
      STATE.senderPhone = target.value;
    } else if (target.id === 'chk-trx') {
      STATE.trxId = target.value;
    } else if (target.id === 'bag-gift-note') {
      STATE.giftNote = target.value;
    }
  });

  body.addEventListener('focusout', e => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement) || target.id !== 'chk-city') return;
    const predicted = predictDeliveryZone(target.value);
    if (predicted && predicted !== STATE.deliveryZone) {
      STATE.deliveryZone = predicted;
      if (cartDrawerRenderedMode === 'cart' && cartDrawerRefs?.form?.isConnected) {
        patchCartDrawerZoneControls();
        patchCartDrawerTotals();
      } else {
        renderCartDrawer();
      }
    }
  });

  body.addEventListener('submit', async e => {
    const target = e.target;
    if (!(target instanceof HTMLFormElement) || target.id !== 'bag-checkout-form') return;
    e.preventDefault();
    flushCartStorage();

    const totals = computeCurrentBagTotals();
    const errBox = document.getElementById('checkout-error-box');
    const name = document.getElementById('chk-name')?.value.trim();
    const phone = document.getElementById('chk-phone')?.value.trim();
    const address = document.getElementById('chk-address')?.value.trim();
    const city = document.getElementById('chk-city')?.value.trim();

    if (!name || !phone || !address || !city) {
      if (errBox) errBox.innerHTML = '<div class="s-alert s-alert--error">Please fill in your name, mobile number, address, and city.</div>';
      return;
    }
    if (!isValidBangladeshPhone(phone)) {
      if (errBox) errBox.innerHTML = '<div class="s-alert s-alert--error">Please enter a valid Bangladesh mobile number (e.g. 01712345678).</div>';
      return;
    }

    const senderPhone = document.getElementById('chk-sender')?.value.trim() || '';
    const trxId = document.getElementById('chk-trx')?.value.trim().toUpperCase() || '';
    STATE.senderPhone = senderPhone;
    STATE.trxId = trxId;

    if (STATE.paymentMethod !== 'cod') {
      if (!isValidBangladeshPhone(senderPhone)) {
        if (errBox) errBox.innerHTML = '<div class="s-alert s-alert--error">Please enter a valid Bangladesh wallet sender mobile number (e.g. 01712345678).</div>';
        return;
      }
      if (!/^[A-Z0-9-]{5,24}$/.test(trxId)) {
        if (errBox) errBox.innerHTML = '<div class="s-alert s-alert--error">Please enter a valid Transaction ID (5–24 letters or numbers).</div>';
        return;
      }
    }

    const submitBtn = document.getElementById('btn-place-order');
    if (submitBtn?.disabled) return;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Confirming order…';
    }

    let orderSucceeded = false;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          customerName: name,
          phone,
          address,
          city,
          zone: STATE.deliveryZone,
          paymentMethod: STATE.paymentMethod,
          paymentDetails: STATE.paymentMethod !== 'cod' ? { senderPhone, trxId } : null,
          couponCode: STATE.appliedCoupon ? STATE.appliedCoupon.code : '',
          giftWrap: STATE.giftWrap,
          giftNote: STATE.giftNote,
          items: STATE.cart.map(i => ({
            id: i.id,
            name: i.name,
            range: i.range,
            format: i.format,
            sizeMl: i.sizeMl,
            concentration: i.concentration,
            price: i.price,
            qty: i.qty,
            ...(Array.isArray(i.blendOilIds) && i.blendOilIds.length ? { blendOilIds: i.blendOilIds } : {}),
            ...(i.isCombo ? { isCombo: true } : {}),
            ...(i.comboType ? { comboType: i.comboType } : {}),
            ...(Array.isArray(i.comboIds) && i.comboIds.length ? { comboIds: i.comboIds } : {})
          }))
        })
      });
      const data = JSON.parse(await res.text());
      if (!res.ok) {
        if (errBox) errBox.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(data.error || 'Could not place order')}</div>`;
        if (submitBtn) {
          submitBtn.disabled = false;
          const label = `Confirm Order · ${formatBdt(totals.finalTotal)}`;
          submitBtn.textContent = label;
          if (cartDrawerRefs) cartDrawerRefs.lastBtnLabel = label;
        }
        return;
      }

      orderSucceeded = true;
      const placedOrder = data.order;
      // Sync to Firestore when patron is signed in with Firebase Auth
      if (window.NefertumFirebase?.getCurrentPatron?.()) {
        window.NefertumFirebase.createCloudOrder?.({
          orderId: placedOrder.orderId,
          customerName: name,
          phone,
          address,
          city,
          zone: placedOrder.zone || STATE.deliveryZone,
          paymentMethod: placedOrder.paymentMethod || STATE.paymentMethod,
          couponCode: placedOrder.couponCode || '',
          giftWrap: Boolean(placedOrder.giftWrap),
          giftNote: placedOrder.giftNote || '',
          subtotal: placedOrder.rawSubtotal ?? totals.rawSubtotal,
          discount: placedOrder.discount ?? totals.couponDiscount ?? 0,
          deliveryCost: placedOrder.deliveryCost ?? 0,
          finalTotal: placedOrder.finalTotal ?? totals.finalTotal,
          items: placedOrder.items || STATE.cart
        })?.catch?.(() => {});
        window.NefertumFirebase.updateUserProfilePreferences?.({
          phone,
          preferredAddress: address,
          preferredCity: city,
          preferredZone: STATE.deliveryZone
        })?.catch?.(() => {});
      }
      // Sync to localStorage & BroadcastChannel for /admin live sync
      try {
        const stored = JSON.parse(localStorage.getItem('nefertum:orders') || '[]');
        stored.unshift(placedOrder);
        localStorage.setItem('nefertum:orders', JSON.stringify(stored.slice(0, 50)));
      } catch (_) {}
      broadcastSync({ type: 'NEW_ORDER', orderId: placedOrder.orderId });

      STATE.cart = [];
      STATE.appliedCoupon = null;
      STATE.couponMessage = '';
      STATE.giftWrap = false;
      STATE.giftNote = '';
      STATE.senderPhone = '';
      STATE.trxId = '';
      STATE.lastOrderReceipt = placedOrder;
      saveCart({ immediate: true });
      updateBagHeaderCount();
      renderCartDrawer();
      showToast(`Order ${placedOrder.orderId} confirmed!`);
    } catch (err) {
      const msg = err?.name === 'AbortError'
        ? 'Order request timed out. Please check your connection and try again.'
        : 'Network error placing order. Please try again.';
      if (errBox) errBox.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(msg)}</div>`;
      showToast(msg);
    } finally {
      clearTimeout(timeoutId);
      if (!orderSucceeded && submitBtn) {
        submitBtn.disabled = false;
        const label = `Confirm Order · ${formatBdt(totals.finalTotal)}`;
        submitBtn.textContent = label;
        if (cartDrawerRefs) cartDrawerRefs.lastBtnLabel = label;
      }
    }
  });
}

function renderCartDrawer() {
  const body = document.getElementById('cart-drawer-body');
  if (!body) return;
  ensureCartDrawerDelegation(body);

  if (STATE.lastOrderReceipt) {
    const ord = STATE.lastOrderReceipt;
    const invoiceUrl = `/api/orders/${encodeURIComponent(ord.orderId)}/invoice?phone=${encodeURIComponent(ord.phone)}`;
    cartDrawerRenderedMode = 'receipt';
    cartDrawerRows = [];
    cartDrawerRefs = null;
    body.innerHTML = `
      <div class="s-alert s-alert--ok">
        <strong>Order Confirmed — Preparing Dispatch</strong>
        <p style="margin:6px 0 0">Your order has been logged with our Dhaka atelier and synced to the operations dashboard.</p>
      </div>
      <div class="s-totals">
        <div class="s-totals__row"><span>Order Reference</span><strong class="s-mono">${escapeHtml(ord.orderId)}</strong></div>
        <div class="s-totals__row"><span>Patron</span><strong>${escapeHtml(ord.customerName)}</strong></div>
        <div class="s-totals__row"><span>Destination</span><span>${escapeHtml(ord.city)} (${ord.zone === 'outside_dhaka' ? 'Outside Dhaka' : 'Inside Dhaka'})</span></div>
        <div class="s-totals__row"><span>Payment</span><strong class="s-mono">${escapeHtml((ord.paymentMethod || 'COD').toUpperCase())}</strong></div>
        ${ord.couponCode ? `<div class="s-totals__row"><span>Promo (${escapeHtml(ord.couponCode)})</span><span class="s-mono">−${formatBdt(ord.couponDiscount || 0)}</span></div>` : ''}
        <div class="s-totals__row s-totals__grand"><span>Total BDT</span><span class="s-mono">${formatBdt(ord.finalTotal)}</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <a class="s-btn s-btn--ink" href="${invoiceUrl}" target="_blank" rel="noopener" style="width:100%">Print Official Atelier Invoice ↗</a>
        <button class="s-btn s-btn--ghost" type="button" id="btn-receipt-track" style="width:100%">Track This Dispatch</button>
        <button class="s-btn s-btn--ghost" type="button" id="btn-receipt-continue" style="width:100%">Continue Exploring</button>
      </div>
    `;
    return;
  }

  if (!STATE.cart.length) {
    cartDrawerRenderedMode = 'empty';
    cartDrawerRows = [];
    cartDrawerRefs = null;
    body.innerHTML = `
      <div style="padding:36px 16px;text-align:center">
        <p style="font-family:var(--serif);font-style:italic;font-size:26px;margin:0 0 8px">Your Scent Bag is empty</p>
        <p style="font-size:14px;color:var(--muted);margin:0 0 22px">Explore our 30% Extraits, In-House Dhaka Atelier custom blends, or 2ml–10ml travel decants.</p>
        <button class="s-btn s-btn--ink" type="button" id="btn-empty-browse">Browse Fragrances</button>
      </div>
    `;
    return;
  }

  const totals = computeCurrentBagTotals();

  if (canPatchExistingCartDrawer(body)) {
    for (let i = 0; i < STATE.cart.length; i++) {
      patchCartDrawerRow(i);
    }
    patchCartDrawerPromo();
    patchCartDrawerGiftWrap();
    patchCartDrawerZoneControls();
    patchCartDrawerMerchantSection(totals);
    patchCartDrawerTotals(totals);
    return;
  }

  const savedName = STATE.currentUser?.name || '';
  const savedPhone = STATE.currentUser?.phone || '';
  const savedAddr = STATE.deliveryZone === 'outside_dhaka'
    ? (STATE.currentUser?.addresses?.outsideDhaka?.detail || '')
    : (STATE.currentUser?.addresses?.insideDhaka?.detail || '');
  const savedCity = STATE.deliveryZone === 'outside_dhaka'
    ? (STATE.currentUser?.addresses?.outsideDhaka?.city || '')
    : (STATE.currentUser?.addresses?.insideDhaka?.city || '');

  const dhakaFee = Number(STATE.deliverySettings?.deliveryDhaka ?? 80);
  const outsideFee = Number(STATE.deliverySettings?.deliveryOutside ?? 150);
  const showCombo = totals.comboDiscount > 0;
  const showCoupon = totals.couponDiscount > 0 && Boolean(STATE.appliedCoupon);
  const merchantKey = STATE.paymentMethod === 'cod'
    ? 'cod'
    : `${STATE.paymentMethod}:${getMerchantDisplayNumber(STATE.paymentMethod)}`;
  const rawSubStr = formatBdt(totals.rawSubtotal);
  const comboStr = showCombo ? `−${formatBdt(totals.comboDiscount)}` : '';
  const couponLabel = showCoupon ? `Promo (${STATE.appliedCoupon.code})` : '';
  const couponStr = showCoupon ? `−${formatBdt(totals.couponDiscount)}` : '';
  const delivStr = totals.deliveryCost === 0 ? '৳0 (Free)' : formatBdt(totals.deliveryCost);
  const finalStr = formatBdt(totals.finalTotal);
  const btnLabel = `Confirm Order · ${finalStr}`;

  const itemsHtml = STATE.cart.map((item, idx) => `
    <div class="s-bag-item" data-bag-row="${idx}">
      ${renderCatalogMediaHtml(item.photo, item.fallbackPhoto, { alt: item.name, thumb: true })}
      <div>
        <p class="s-bag-item__title">${escapeHtml(item.name)}</p>
        <div class="s-bag-item__meta">${escapeHtml(item.format)} · ${escapeHtml(item.concentration || 'Extrait')}</div>
        <div class="s-qty">
          <button type="button" data-qty-dec="${idx}" aria-label="Decrease quantity of ${escapeHtml(item.name)}">−</button>
          <span>${item.qty}</span>
          <button type="button" data-qty-inc="${idx}" aria-label="Increase quantity of ${escapeHtml(item.name)}">+</button>
        </div>
      </div>
      <div class="s-bag-item__right">
        <span class="s-bag-item__price">${formatBdt(item.price * item.qty)}</span>
        <button type="button" class="s-link-danger" data-remove-item="${idx}">Remove</button>
      </div>
    </div>
  `).join('');

  body.innerHTML = `
    <div class="s-shipping-bar">
      <div id="bag-shipping-text">${totals.freeShippingRemaining === 0
        ? '<strong style="color:var(--moss)">Complimentary Nationwide Shipping Unlocked (৳0)</strong>'
        : `Add <strong class="s-mono">${formatBdt(totals.freeShippingRemaining)}</strong> more for complimentary delivery anywhere in Bangladesh.`}</div>
      <div class="s-shipping-bar__track"><div class="s-shipping-bar__fill" style="width:${totals.freeShippingPct}%"></div></div>
    </div>

    <div class="s-bag-list">${itemsHtml}</div>

    <div class="s-form-group">
      <label for="bag-promo-input">Atelier Promo Code (try DECANT8 for 8% off ৳3,499+)</label>
      <div class="s-promo-row">
        <input class="s-input s-mono" id="bag-promo-input" type="text" placeholder="DECANT8" value="${escapeHtml(STATE.appliedCoupon?.code || '')}" />
        <button class="s-btn s-btn--ghost" type="button" id="btn-apply-promo" style="height:42px;padding:0 18px">Apply</button>
      </div>
      <div id="bag-promo-msg" style="font-size:12px;color:${STATE.appliedCoupon ? 'var(--moss)' : 'var(--danger)'}"${STATE.couponMessage ? '' : ' hidden'}>${escapeHtml(STATE.couponMessage)}</div>
    </div>

    <label style="display:flex;align-items:center;gap:10px;font-size:13.5px;cursor:pointer">
      <input type="checkbox" id="bag-gift-wrap" ${STATE.giftWrap ? 'checked' : ''} style="accent-color:var(--ink)" />
      <span>Complimentary Atelier Wax-Sealed Gift Wrap (৳0)</span>
    </label>
    <div id="bag-gift-note-wrap"${STATE.giftWrap ? '' : ' hidden'}>${buildGiftNoteHtml()}</div>

    <form id="bag-checkout-form" style="display:flex;flex-direction:column;gap:12px;padding-top:10px;border-top:1px solid var(--line)" novalidate>
      <div class="s-grid-2">
        <div class="s-form-group">
          <label for="chk-name">Full Name</label>
          <input class="s-input" id="chk-name" type="text" required placeholder="Navid Chowdhury" value="${escapeHtml(savedName)}" />
        </div>
        <div class="s-form-group">
          <label for="chk-phone">Bangladesh Mobile</label>
          <input class="s-input s-mono" id="chk-phone" type="tel" required placeholder="01712345678" value="${escapeHtml(savedPhone)}" />
        </div>
      </div>

      <div class="s-form-group">
        <label for="chk-address">Street Address / Apartment</label>
        <input class="s-input" id="chk-address" type="text" required placeholder="House 14, Road 45, Gulshan 2" value="${escapeHtml(savedAddr)}" />
      </div>

      <div class="s-form-group">
        <label for="chk-city">City / Area (auto-detects Dhaka vs Nationwide)</label>
        <input class="s-input" id="chk-city" type="text" required placeholder="Gulshan, Dhaka or Chattogram" value="${escapeHtml(savedCity)}" />
      </div>

      <div class="s-radio-row" role="radiogroup" aria-label="Delivery zone">
        <label class="s-radio-card">
          <input type="radio" name="zone" value="inside_dhaka" ${STATE.deliveryZone === 'inside_dhaka' ? 'checked' : ''} />
          <span>Inside Dhaka (<span class="s-mono" data-zone-fee="inside_dhaka">৳${dhakaFee}</span>)</span>
        </label>
        <label class="s-radio-card">
          <input type="radio" name="zone" value="outside_dhaka" ${STATE.deliveryZone === 'outside_dhaka' ? 'checked' : ''} />
          <span>Outside Dhaka (<span class="s-mono" data-zone-fee="outside_dhaka">৳${outsideFee}</span>)</span>
        </label>
      </div>

      <div class="s-radio-row s-radio-row--3" role="radiogroup" aria-label="Payment method">
        <label class="s-radio-card">
          <input type="radio" name="pay" value="cod" ${STATE.paymentMethod === 'cod' ? 'checked' : ''} />
          <span>COD</span>
        </label>
        <label class="s-radio-card">
          <input type="radio" name="pay" value="bkash" ${STATE.paymentMethod === 'bkash' ? 'checked' : ''} />
          <span>bKash</span>
        </label>
        <label class="s-radio-card">
          <input type="radio" name="pay" value="nagad" ${STATE.paymentMethod === 'nagad' ? 'checked' : ''} />
          <span>Nagad</span>
        </label>
      </div>

      <div id="bag-merchant-wrap"${STATE.paymentMethod === 'cod' ? ' hidden' : ''}>${buildMerchantSectionHtml(STATE.paymentMethod, totals)}</div>

      <div class="s-totals">
        <div class="s-totals__row"><span>Items Subtotal</span><span class="s-mono" id="bag-raw-sub">${rawSubStr}</span></div>
        <div class="s-totals__row" id="bag-combo-row" style="color:var(--moss)"${showCombo ? '' : ' hidden'}><span>Signature Duet / Triptych Savings</span><span class="s-mono" id="bag-combo-val">${comboStr}</span></div>
        <div class="s-totals__row" id="bag-coupon-row" style="color:var(--moss)"${showCoupon ? '' : ' hidden'}><span id="bag-coupon-label">${escapeHtml(couponLabel)}</span><span class="s-mono" id="bag-coupon-val">${couponStr}</span></div>
        <div class="s-totals__row"><span>Courier Dispatch</span><span class="s-mono" id="bag-deliv-val">${delivStr}</span></div>
        <div class="s-totals__row s-totals__grand"><span>Total BDT</span><span class="s-mono" id="bag-final-val">${finalStr}</span></div>
      </div>

      <div id="checkout-error-box" aria-live="polite"></div>
      <button class="s-btn s-btn--ink" type="submit" id="btn-place-order" style="width:100%">
        ${btnLabel}
      </button>
    </form>
  `;

  const listEl = body.querySelector('.s-bag-list');
  const rowChildren = listEl ? listEl.children : [];
  cartDrawerRows = new Array(rowChildren.length);
  for (let i = 0; i < rowChildren.length; i++) {
    const el = rowChildren[i];
    const item = STATE.cart[i];
    const qtyBox = el.children[1]?.children[2];
    const rightBox = el.children[2];
    cartDrawerRows[i] = {
      key: getCartItemRenderKey(item),
      el,
      decBtn: qtyBox?.children[0],
      qtySpan: qtyBox?.children[1],
      incBtn: qtyBox?.children[2],
      priceSpan: rightBox?.children[0],
      remBtn: rightBox?.children[1],
      lastQty: String(item.qty),
      lastPrice: formatBdt(item.price * item.qty)
    };
  }

  const merchantWrap = body.querySelector('#bag-merchant-wrap');
  cartDrawerRefs = {
    form: body.querySelector('#bag-checkout-form'),
    shippingText: body.querySelector('#bag-shipping-text'),
    shippingFill: body.querySelector('.s-shipping-bar__fill'),
    lastShippingFree: totals.freeShippingRemaining === 0,
    lastShippingRemaining: totals.freeShippingRemaining,
    lastShippingPct: `${totals.freeShippingPct}%`,
    promoInput: body.querySelector('#bag-promo-input'),
    promoMsg: body.querySelector('#bag-promo-msg'),
    lastPromoMsg: STATE.couponMessage || '',
    lastPromoColor: STATE.appliedCoupon ? 'var(--moss)' : 'var(--danger)',
    giftWrapCheckbox: body.querySelector('#bag-gift-wrap'),
    giftNoteWrap: body.querySelector('#bag-gift-note-wrap'),
    lastGiftWrap: Boolean(STATE.giftWrap),
    zoneInsideRadio: body.querySelector('input[name="zone"][value="inside_dhaka"]'),
    zoneOutsideRadio: body.querySelector('input[name="zone"][value="outside_dhaka"]'),
    zoneInsideFee: body.querySelector('[data-zone-fee="inside_dhaka"]'),
    zoneOutsideFee: body.querySelector('[data-zone-fee="outside_dhaka"]'),
    lastDhakaFee: `৳${dhakaFee}`,
    lastOutsideFee: `৳${outsideFee}`,
    payCodRadio: body.querySelector('input[name="pay"][value="cod"]'),
    payBkashRadio: body.querySelector('input[name="pay"][value="bkash"]'),
    payNagadRadio: body.querySelector('input[name="pay"][value="nagad"]'),
    merchantWrap,
    merchantAmtText: merchantWrap?.querySelector('#merchant-amt-text') || null,
    lastMerchantKey: merchantKey,
    lastMerchantAmt: finalStr,
    rawSubVal: body.querySelector('#bag-raw-sub'),
    comboRow: body.querySelector('#bag-combo-row'),
    comboVal: body.querySelector('#bag-combo-val'),
    couponRow: body.querySelector('#bag-coupon-row'),
    couponLabel: body.querySelector('#bag-coupon-label'),
    couponVal: body.querySelector('#bag-coupon-val'),
    delivVal: body.querySelector('#bag-deliv-val'),
    finalVal: body.querySelector('#bag-final-val'),
    submitBtn: body.querySelector('#btn-place-order'),
    lastRawSub: rawSubStr,
    lastShowCombo: showCombo,
    lastComboVal: comboStr,
    lastShowCoupon: showCoupon,
    lastCouponLabel: couponLabel,
    lastCouponVal: couponStr,
    lastDeliv: delivStr,
    lastFinal: finalStr,
    lastBtnLabel: btnLabel
  };
  cartDrawerRenderedMode = 'cart';
}

function fallbackCopyMerchantNumber(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.setAttribute('readonly', '');
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

window.copyMerchantNumber = function(num) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(num).catch(() => {
      fallbackCopyMerchantNumber(num);
    });
  } else {
    fallbackCopyMerchantNumber(num);
  }
  const btn = document.getElementById('btn-copy-merchant-num');
  if (btn) {
    const orig = btn.textContent;
    btn.textContent = 'Copied! ✓';
    btn.style.borderColor = 'var(--moss, #2e5a36)';
    btn.style.color = 'var(--moss, #2e5a36)';
    setTimeout(() => {
      btn.textContent = orig;
      btn.style.borderColor = '';
      btn.style.color = '';
    }, 2000);
  }
};

// ============================================================================
// CANONICAL FRAGRANCE DETAIL OVERLAY (ROUTER / PDP INTEGRATION)
// ============================================================================
function openProductModal(fragId) {
  if (!fragId) return;
  const targetHash = `#/product/${encodeURIComponent(fragId)}`;
  if (window.location.hash !== targetHash) {
    window.location.hash = targetHash;
  }
  if (typeof window.openNfPDP === 'function') {
    window.openNfPDP(fragId);
  }
}

// ============================================================================
// 3-QUESTION SCENT RITUAL MATCHER
// ============================================================================
function renderRitualModal() {
  const body = document.getElementById('ritual-body');
  if (!body) return;
  const r = STATE.ritualState;

  if (r.showResults) {
    const matches = matchFragrances(LIVE_CATALOG, r);
    body.innerHTML = `
      <p style="margin:0 0 14px;font-size:14px;color:var(--muted)">Curated for your olfactory profile (${escapeHtml(r.vibe)} · ${escapeHtml(r.occasion)}):</p>
      <div style="display:flex;flex-direction:column;gap:14px">
        ${matches.map(m => `
          <div style="display:grid;grid-template-columns:86px 1fr;gap:14px;padding:14px;border-radius:14px;background:var(--bg);border:1px solid var(--line);align-items:center">
            ${renderCatalogMediaHtml(m.fragrance.photo, m.fragrance.fallbackPhoto, { alt: m.fragrance.name, thumb: true, style: 'width:86px;height:106px;object-fit:cover;border-radius:10px' })}
            <div>
              <div style="font-size:12px;color:var(--gold-text);font-family:var(--mono)">${escapeHtml(m.fragrance.badge)}</div>
              <a href="#/product/${encodeURIComponent(m.fragrance.id)}" data-ritual-open="${escapeHtml(m.fragrance.id)}" style="font-size:16px;font-weight:700;display:block;margin:2px 0 4px;text-decoration:none;color:var(--ink)">${escapeHtml(m.fragrance.name)}</a>
              <p style="margin:0 0 10px;font-size:13px;color:var(--muted)">${escapeHtml(m.rationale)}</p>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                <span class="s-mono" style="font-weight:700">${formatBdt(m.price)} <small style="font-weight:400;color:var(--muted)">(${escapeHtml(m.formatLabel)})</small></span>
                <button type="button" class="s-add-btn" data-ritual-add="${escapeHtml(m.fragrance.id)}" data-ritual-fmt="${escapeHtml(m.formatKey)}">+ Bag</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="s-btn s-btn--ghost" type="button" id="btn-ritual-restart" style="margin-top:16px;width:100%">Adjust Preferences</button>
    `;
    body.querySelectorAll('[data-ritual-open]').forEach(link => {
      link.addEventListener('click', e => {
        e.preventDefault();
        closeOverlays();
        openProductModal(link.dataset.ritualOpen);
      });
    });
    body.querySelectorAll('[data-ritual-add]').forEach(btn => {
      btn.addEventListener('click', () => {
        addItemToBag(btn.dataset.ritualAdd, btn.dataset.ritualFmt, btn);
        closeOverlays();
      });
    });
    document.getElementById('btn-ritual-restart')?.addEventListener('click', () => {
      STATE.ritualState.showResults = false;
      renderRitualModal();
    });
    return;
  }

  body.innerHTML = `
    <p style="margin:0 0 6px;font-size:13px;font-weight:600">1. Choose Your Desired Aura</p>
    <div class="s-option-grid">
      <button type="button" class="s-option-btn ${r.vibe === 'sovereign' ? 'is-active' : ''}" data-rvibe="sovereign"><strong>Sovereign</strong><span>Smoked oud, saffron &amp; amber</span></button>
      <button type="button" class="s-option-btn ${r.vibe === 'radiant' ? 'is-active' : ''}" data-rvibe="radiant"><strong>Radiant</strong><span>Crisp citrus, pineapple &amp; woods</span></button>
      <button type="button" class="s-option-btn ${r.vibe === 'meditative' ? 'is-active' : ''}" data-rvibe="meditative"><strong>Meditative</strong><span>Blue lotus, frankincense &amp; petrichor</span></button>
      <button type="button" class="s-option-btn ${r.vibe === 'enigmatic' ? 'is-active' : ''}" data-rvibe="enigmatic"><strong>Enigmatic</strong><span>Taif rose, dark iris &amp; honeyed tobacco</span></button>
    </div>

    <p style="margin:0 0 6px;font-size:13px;font-weight:600">2. Primary Dhaka Occasion</p>
    <div class="s-option-grid">
      <button type="button" class="s-option-btn ${r.occasion === 'evening' ? 'is-active' : ''}" data-rocc="evening"><strong>Evening &amp; Galas</strong><span>Deep, enveloping trail</span></button>
      <button type="button" class="s-option-btn ${r.occasion === 'daily' ? 'is-active' : ''}" data-rocc="daily"><strong>Daily Signature</strong><span>Balanced for Dhaka warmth</span></button>
    </div>

    <p style="margin:0 0 6px;font-size:13px;font-weight:600">3. Preferred Vessel Format</p>
    <div class="s-option-grid">
      <button type="button" class="s-option-btn ${r.format === 'bottle' ? 'is-active' : ''}" data-rfmt="bottle"><strong>50ml Full Flacon</strong><span>Signature collector glass</span></button>
      <button type="button" class="s-option-btn ${r.format === 'decant' ? 'is-active' : ''}" data-rfmt="decant"><strong>10ml Travel Decant</strong><span>Explore before committing</span></button>
    </div>

    <button class="s-btn s-btn--ink" type="button" id="btn-ritual-reveal" style="width:100%">Reveal My Two Fragrances →</button>
  `;

  body.querySelectorAll('[data-rvibe]').forEach(b => b.addEventListener('click', () => { r.vibe = b.dataset.rvibe; renderRitualModal(); }));
  body.querySelectorAll('[data-rocc]').forEach(b => b.addEventListener('click', () => { r.occasion = b.dataset.rocc; renderRitualModal(); }));
  body.querySelectorAll('[data-rfmt]').forEach(b => b.addEventListener('click', () => { r.format = b.dataset.rfmt; renderRitualModal(); }));
  document.getElementById('btn-ritual-reveal')?.addEventListener('click', () => { r.showResults = true; renderRitualModal(); });
}

// ============================================================================
// PATRON AUTH (FIREBASE GOOGLE SIGN-IN + LOCAL FALLBACK), ORDERS & CONCIERGE
// ============================================================================
let firebaseCartUnsub = null;
let firebaseConciergeUnsub = null;
let panelConciergeUnsub = null;
let refreshConciergeWidget = null;

function stopFirebaseConciergeSubscription() {
  if (typeof firebaseConciergeUnsub === 'function') {
    firebaseConciergeUnsub();
    firebaseConciergeUnsub = null;
  }
}

function stopPanelConciergeSubscription() {
  if (typeof panelConciergeUnsub === 'function') {
    panelConciergeUnsub();
    panelConciergeUnsub = null;
  }
}

function updateAuthHeaderIndicator() {
  const navBtn = document.getElementById('nav-auth-btn');
  const explorePatronBtn = document.getElementById('nf-nav-patron');
  const user = STATE.currentUser;
  if (navBtn) {
    navBtn.setAttribute(
      'aria-label',
      user ? `Patron Account (${user.name})` : 'Patron Account & Concierge'
    );
    navBtn.classList.toggle('is-signed-in', Boolean(user));
  }
  if (explorePatronBtn) {
    const labelSpan = explorePatronBtn.querySelector('span:last-child');
    if (labelSpan) {
      labelSpan.textContent = user ? `${user.name.split(' ')[0]} · Account` : 'Patron Portal / Sign In';
    }
  }
}

function handleFirebaseAuthUpdate(patron) {
  if (typeof firebaseCartUnsub === 'function') {
    firebaseCartUnsub();
    firebaseCartUnsub = null;
  }
  stopFirebaseConciergeSubscription();
  patronOrdersInFlight = null;
  patronOrdersFetchKey = null;

  if (patron) {
    STATE.currentUser = {
      id: patron.uid,
      uid: patron.uid,
      name: patron.displayName || patron.name,
      email: patron.email,
      photoURL: patron.photoURL || '',
      phone: patron.phone || '',
      role: patron.role || 'customer',
      provider: 'firebase',
      addresses: {
        insideDhaka: { detail: patron.preferredAddress || '', city: patron.preferredCity || '' },
        outsideDhaka: { detail: patron.preferredAddress || '', city: patron.preferredCity || '' }
      }
    };
    if (window.NefertumFirebase?.subscribeCart) {
      let seededLocal = false;
      firebaseCartUnsub = window.NefertumFirebase.subscribeCart(cloudItems => {
        if (!seededLocal && cloudItems.length === 0 && STATE.cart.length > 0) {
          seededLocal = true;
          window.NefertumFirebase.syncCartToCloud(STATE.cart).catch(() => {});
          return;
        }
        seededLocal = true;
        isHydratingCloudCart = true;
        STATE.cart = cloudItems;
        try { localStorage.setItem('nefertum:cart', JSON.stringify(STATE.cart)); } catch (_) {}
        isHydratingCloudCart = false;
        updateBagHeaderCount();
        if (document.getElementById('cart-drawer')?.classList.contains('is-open')) {
          renderCartDrawer();
        }
      });
    }
  } else if (STATE.currentUser?.provider === 'firebase') {
    STATE.currentUser = null;
  }

  updateAuthHeaderIndicator();
  if (document.getElementById('modal-auth')?.classList.contains('is-open')) {
    renderAuthModal();
  }
  if (typeof refreshConciergeWidget === 'function') {
    refreshConciergeWidget();
  }
}

async function fetchCurrentUser() {
  const fbPatron = window.NefertumFirebase?.getCurrentPatron?.();
  if (fbPatron) {
    handleFirebaseAuthUpdate(fbPatron);
    return;
  }
  let hasLocalSession = false;
  try {
    hasLocalSession = localStorage.getItem('nefertum:has_session') === '1';
  } catch (_) {}
  if (!hasLocalSession) {
    if (STATE.currentUser?.provider !== 'firebase') {
      STATE.currentUser = null;
    }
    updateAuthHeaderIndicator();
    return;
  }
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = JSON.parse(await res.text());
      STATE.currentUser = data.user;
      try { localStorage.setItem('nefertum:has_session', '1'); } catch (_) {}
    } else {
      STATE.currentUser = null;
      try { localStorage.removeItem('nefertum:has_session'); } catch (_) {}
    }
  } catch (_) {
    STATE.currentUser = null;
  }
  updateAuthHeaderIndicator();
  if (typeof refreshConciergeWidget === 'function') {
    refreshConciergeWidget();
  }
}

let patronOrdersInFlight = null;
let patronOrdersFetchKey = null;
let authModalRenderSeq = 0;
const CONCIERGE_INITIAL_WINDOW = 50;
const CONCIERGE_WINDOW_STEP = 50;

function fetchPatronOrdersDeduped(userKey) {
  if (patronOrdersInFlight && patronOrdersFetchKey === userKey) {
    return patronOrdersInFlight;
  }
  patronOrdersFetchKey = userKey;
  const req = fetch('/api/orders?limit=10')
    .then(async res => {
      if (!res.ok) throw new Error('Could not load order history.');
      const data = JSON.parse(await res.text());
      return Array.isArray(data.orders) ? data.orders : [];
    })
    .finally(() => {
      if (patronOrdersInFlight === req) {
        patronOrdersInFlight = null;
        patronOrdersFetchKey = null;
      }
    });
  patronOrdersInFlight = req;
  return req;
}

async function renderAuthModal() {
  const body = document.getElementById('auth-modal-body');
  if (!body) return;
  const renderSeq = ++authModalRenderSeq;
  stopFirebaseConciergeSubscription();

  if (!STATE.currentUser) {
    const isReg = STATE.authTab === 'register';
    body.innerHTML = `
      <div style="margin-bottom:16px;padding:16px;border-radius:14px;background:var(--bg);border:1px solid var(--line)">
        <p style="margin:0 0 10px;font-size:13px;color:var(--muted);line-height:1.5">
          Sign in with Google to sync your Scent Bag, Olfactory Wishlist, Dhaka Atelier Orders, and Live Concierge across all devices.
        </p>
        <button type="button" class="s-btn s-btn--ink" id="btn-google-signin" style="width:100%;display:inline-flex;align-items:center;justify-content:center;gap:10px">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.38-1.45 4.04-5.27 4.04-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 3.88 14.69 3 12.17 3 7.1 3 3 7.1 3 12.27s4.1 9.27 9.17 9.27c5.29 0 8.8-3.72 8.8-8.95 0-.6-.06-1.06-.14-1.49Z"/></svg>
          <span>Continue with Google</span>
        </button>
        <div id="google-auth-feedback" style="margin-top:8px" aria-live="polite"></div>
      </div>

      <details style="border-top:1px solid var(--line);padding-top:14px">
        <summary style="cursor:pointer;font-size:12.5px;color:var(--muted);font-weight:600;list-style:none;display:flex;justify-content:space-between;align-items:center">
          <span>Atelier Local Patron Sign-In</span>
          <span aria-hidden="true">▾</span>
        </summary>
        <div style="margin-top:14px">
          <div class="s-tabs" style="margin-bottom:14px">
            <button type="button" class="s-tab ${!isReg ? 'is-active' : ''}" id="auth-tab-login">Sign In</button>
            <button type="button" class="s-tab ${isReg ? 'is-active' : ''}" id="auth-tab-reg">Create Account</button>
          </div>
          <form id="patron-auth-form" style="display:flex;flex-direction:column;gap:12px" novalidate>
            ${isReg ? `
              <div class="s-form-group">
                <label for="auth-name">Full Name</label>
                <input class="s-input" id="auth-name" type="text" required placeholder="Navid Chowdhury" />
              </div>
              <div class="s-form-group">
                <label for="auth-phone">Bangladesh Mobile</label>
                <input class="s-input s-mono" id="auth-phone" type="tel" placeholder="01712345678" />
              </div>
            ` : ''}
            <div class="s-form-group">
              <label for="auth-email">Email</label>
              <input class="s-input" id="auth-email" type="email" required placeholder="customer@nefertum.com.bd" />
            </div>
            <div class="s-form-group">
              <label for="auth-pass">Password</label>
              <input class="s-input" id="auth-pass" type="password" required placeholder="••••••••" />
            </div>
            <div id="auth-feedback" aria-live="polite"></div>
            <button class="s-btn s-btn--ghost" type="submit" style="width:100%">${isReg ? 'Create Patron Account' : 'Sign In'}</button>
          </form>
        </div>
      </details>

      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:10px;font-size:12.5px">
        <a href="/admin" style="color:var(--lapis);font-weight:600;text-decoration:none">Staff / Admin Login ↗</a>
      </div>
    `;

    document.getElementById('btn-google-signin')?.addEventListener('click', async e => {
      const btn = e.currentTarget;
      const fb = document.getElementById('google-auth-feedback');
      btn.disabled = true;
      btn.textContent = 'Opening Google Sign-In…';
      try {
        if (!window.NefertumFirebase?.signInWithGoogle && typeof window.__loadNefertumFirebase === 'function') {
          await window.__loadNefertumFirebase();
        }
        if (!window.NefertumFirebase?.signInWithGoogle) {
          if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Cloud sign-in is unavailable right now. Please try again in a moment.</div>';
          btn.disabled = false;
          btn.textContent = 'Continue with Google';
          return;
        }
        const patron = await window.NefertumFirebase.signInWithGoogle();
        handleFirebaseAuthUpdate(patron);
        showToast(`Welcome, ${patron.displayName}`);
        if (!document.getElementById('modal-auth')?.classList.contains('is-open')) {
          renderAuthModal();
        }
      } catch (err) {
        const msg = err?.code === 'auth/popup-closed-by-user'
          ? 'Sign-in popup closed before completion.'
          : (window.NefertumFirebase?.isQuotaExceededError?.(err)
            ? 'Daily cloud quota reached. Please try again tomorrow.'
            : (err?.message || 'Unable to sign in with Google.'));
        if (fb) fb.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(msg)}</div>`;
        btn.disabled = false;
        btn.textContent = 'Continue with Google';
      }
    });

    document.getElementById('auth-tab-login')?.addEventListener('click', () => { STATE.authTab = 'login'; renderAuthModal(); });
    document.getElementById('auth-tab-reg')?.addEventListener('click', () => { STATE.authTab = 'register'; renderAuthModal(); });

    document.getElementById('patron-auth-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      const fb = document.getElementById('auth-feedback');
      const email = document.getElementById('auth-email')?.value.trim();
      const password = document.getElementById('auth-pass')?.value;
      const endpoint = isReg ? '/api/auth/register' : '/api/auth/login';
      const payload = isReg
        ? { name: document.getElementById('auth-name')?.value.trim(), phone: document.getElementById('auth-phone')?.value.trim(), email, password }
        : { email, password };

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = JSON.parse(await res.text());
        if (!res.ok) {
          if (fb) fb.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(data.error || 'Authentication failed')}</div>`;
          return;
        }
        STATE.currentUser = data.user;
        try { localStorage.setItem('nefertum:has_session', '1'); } catch (_) {}
        updateAuthHeaderIndicator();
        if (typeof refreshConciergeWidget === 'function') refreshConciergeWidget();
        showToast(`Welcome, ${STATE.currentUser.name}`);
        renderAuthModal();
      } catch (_) {
        if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Network error signing in.</div>';
      }
    });
    return;
  }

  const isFirebaseUser = STATE.currentUser.provider === 'firebase';
  const avatarHtml = STATE.currentUser.photoURL
    ? `<img src="${escapeHtml(STATE.currentUser.photoURL)}" alt="${escapeHtml(STATE.currentUser.name)}" referrerpolicy="no-referrer" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1px solid var(--line);flex-shrink:0" />`
    : '';

  // Authenticated Patron Portal
  body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px">
      <div style="display:flex;align-items:center;gap:10px;min-width:0">
        ${avatarHtml}
        <div style="min-width:0">
          <strong style="font-size:16px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(STATE.currentUser.name)}</strong>
          <div style="font-size:12.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(STATE.currentUser.email)} · ${escapeHtml((STATE.currentUser.role || 'customer').toUpperCase())}</div>
        </div>
      </div>
      <button type="button" class="s-btn s-btn--ghost" id="btn-patron-logout" style="height:36px;padding:0 14px;font-size:12.5px;flex-shrink:0">Sign Out</button>
    </div>

    <div class="s-tabs" style="margin-bottom:16px">
      <button type="button" class="s-tab ${STATE.accountTab === 'orders' ? 'is-active' : ''}" id="acc-tab-orders">My Orders</button>
      <button type="button" class="s-tab ${STATE.accountTab === 'chat' ? 'is-active' : ''}" id="acc-tab-chat">Atelier Concierge</button>
    </div>

    <div id="account-portal-pane"><p style="color:var(--muted);font-size:13.5px">Loading…</p></div>
  `;

  document.getElementById('acc-tab-orders')?.addEventListener('click', () => {
    const paneEl = document.getElementById('account-portal-pane');
    if (STATE.accountTab === 'orders' && paneEl?.dataset.state !== 'error') return;
    STATE.accountTab = 'orders';
    renderAuthModal();
  });
  document.getElementById('acc-tab-chat')?.addEventListener('click', () => {
    const paneEl = document.getElementById('account-portal-pane');
    if (STATE.accountTab === 'chat' && paneEl?.dataset.state !== 'error') return;
    STATE.accountTab = 'chat';
    renderAuthModal();
  });
  document.getElementById('btn-patron-logout')?.addEventListener('click', async () => {
    stopFirebaseConciergeSubscription();
    patronOrdersInFlight = null;
    patronOrdersFetchKey = null;
    if (isFirebaseUser && window.NefertumFirebase?.signOutPatron) {
      await window.NefertumFirebase.signOutPatron().catch(() => {});
    } else {
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    STATE.currentUser = null;
    try { localStorage.removeItem('nefertum:has_session'); } catch (_) {}
    updateAuthHeaderIndicator();
    if (typeof refreshConciergeWidget === 'function') refreshConciergeWidget();
    showToast('Signed out of your patron account');
    renderAuthModal();
  });

  const pane = document.getElementById('account-portal-pane');
  if (STATE.accountTab === 'orders') {
    try {
      let orders = [];
      if (isFirebaseUser && window.NefertumFirebase?.listMyOrders) {
        orders = await window.NefertumFirebase.listMyOrders();
      } else {
        const userKey = String(STATE.currentUser.id || STATE.currentUser.email || 'local');
        orders = await fetchPatronOrdersDeduped(userKey);
      }
      if (renderSeq !== authModalRenderSeq || !pane.isConnected) return;
      pane.dataset.state = 'ready';
      if (!orders.length) {
        pane.innerHTML = '<p style="font-size:13.5px;color:var(--muted)">You have no orders recorded yet. Orders placed while signed in sync here automatically.</p>';
      } else {
        pane.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px">
          ${orders.slice(0, 10).map(o => `
            <div style="padding:12px 14px;border-radius:12px;background:var(--bg);border:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:12px">
              <div>
                <strong class="s-mono">${escapeHtml(o.orderId)}</strong>
                <div style="font-size:12px;color:var(--muted)">${escapeHtml((o.status || 'pending').toUpperCase())} · ${escapeHtml(o.city || 'Dhaka')}</div>
              </div>
              <div style="text-align:right">
                <div class="s-mono" style="font-weight:700">${formatBdt(o.finalTotal)}</div>
                <a href="/api/orders/${encodeURIComponent(o.orderId)}/invoice${o.phone ? `?phone=${encodeURIComponent(o.phone)}` : ''}" target="_blank" rel="noopener" style="font-size:12px;color:var(--gold-text)">Invoice ↗</a>
              </div>
            </div>
          `).join('')}
        </div>`;
      }
    } catch (err) {
      if (renderSeq !== authModalRenderSeq || !pane.isConnected) return;
      pane.dataset.state = 'error';
      const msg = window.NefertumFirebase?.isQuotaExceededError?.(err)
        ? 'Daily cloud read quota reached. Orders will refresh tomorrow.'
        : 'Could not load order history.';
      pane.innerHTML = `<p style="color:var(--danger);font-size:13px">${escapeHtml(msg)}</p>`;
    }
  } else {
    let conciergeAllMsgs = [];
    let conciergeVisibleCount = CONCIERGE_INITIAL_WINDOW;
    let conciergeRenderedStart = 0;

    const renderChatMessageHtml = m => `
      <div data-concierge-msg="1" style="align-self:${m.senderRole === 'customer' ? 'flex-end' : 'flex-start'};max-width:84%;padding:8px 12px;border-radius:12px;background:${m.senderRole === 'customer' ? 'var(--ink)' : 'var(--surface)'};color:${m.senderRole === 'customer' ? 'var(--surface)' : 'var(--ink)'};border:1px solid var(--line);font-size:13px">
        <div style="font-size:11px;opacity:0.7;margin-bottom:2px">${escapeHtml(m.senderName)}</div>
        <div>${escapeHtml(m.message)}</div>
      </div>
    `;

    const bindLoadEarlier = thread => {
      const btn = thread.querySelector('#concierge-load-earlier');
      if (!btn) return;
      btn.addEventListener('click', () => {
        if (conciergeRenderedStart <= 0) return;
        const prevScrollHeight = thread.scrollHeight;
        const prevScrollTop = thread.scrollTop;
        conciergeVisibleCount += CONCIERGE_WINDOW_STEP;
        const newStart = Math.max(0, conciergeAllMsgs.length - conciergeVisibleCount);
        const chunkHtml = conciergeAllMsgs.slice(newStart, conciergeRenderedStart).map(renderChatMessageHtml).join('');
        conciergeRenderedStart = newStart;
        btn.insertAdjacentHTML('afterend', chunkHtml);
        if (newStart === 0) {
          btn.remove();
        } else {
          btn.textContent = `Load earlier messages (${newStart} remaining)`;
        }
        thread.scrollTop = prevScrollTop + (thread.scrollHeight - prevScrollHeight);
      });
    };

    const renderChatShell = msgs => {
      const thread = document.getElementById('concierge-thread');
      if (!thread) return;
      conciergeAllMsgs = Array.isArray(msgs) ? msgs : [];
      const total = conciergeAllMsgs.length;
      if (!total) {
        conciergeRenderedStart = 0;
        thread.innerHTML = '<p style="margin:0;font-size:13px;color:var(--muted)">Ask our Dhaka fragrance specialists about scent longevity, decants, or custom batch engraving.</p>';
        return;
      }
      conciergeRenderedStart = Math.max(0, total - conciergeVisibleCount);
      const visible = conciergeAllMsgs.slice(conciergeRenderedStart);
      const loadEarlierHtml = conciergeRenderedStart > 0
        ? `<button type="button" class="s-btn s-btn--ghost" id="concierge-load-earlier" style="align-self:center;height:32px;padding:0 12px;font-size:12px;margin-bottom:4px;flex-shrink:0">Load earlier messages (${conciergeRenderedStart} remaining)</button>`
        : '';
      thread.innerHTML = loadEarlierHtml + visible.map(renderChatMessageHtml).join('');
      bindLoadEarlier(thread);
      thread.scrollTop = thread.scrollHeight;
    };

    pane.innerHTML = `
      <div id="concierge-thread" style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;background:var(--bg);border:1px solid var(--line);margin-bottom:12px">
        <p style="margin:0;font-size:13px;color:var(--muted)">Connecting to Dhaka Atelier Concierge…</p>
      </div>
      <form id="concierge-send-form" style="display:flex;gap:8px">
        <input class="s-input" id="concierge-msg-input" type="text" maxlength="1000" placeholder="Write to our Gulshan concierge…" aria-label="Write a message to our Gulshan concierge" required />
        <button class="s-btn s-btn--ink" type="submit" style="height:42px;padding:0 18px">Send</button>
      </form>
    `;

    if (isFirebaseUser && window.NefertumFirebase?.subscribeConciergeMessages) {
      firebaseConciergeUnsub = window.NefertumFirebase.subscribeConciergeMessages(msgs => {
        renderChatShell(msgs);
      });
      document.getElementById('concierge-send-form')?.addEventListener('submit', async ev => {
        ev.preventDefault();
        const input = document.getElementById('concierge-msg-input');
        const text = input?.value.trim();
        if (!text) return;
        input.value = '';
        try {
          await window.NefertumFirebase.sendConciergeMessage(text);
        } catch (_) {
          showToast('Unable to send message right now.');
        }
      });
    } else {
      try {
        const res = await fetch('/api/chat');
        const data = JSON.parse(await res.text());
        if (renderSeq !== authModalRenderSeq || !pane.isConnected) return;
        renderChatShell(data.messages || []);
        document.getElementById('concierge-send-form')?.addEventListener('submit', async ev => {
          ev.preventDefault();
          const input = document.getElementById('concierge-msg-input');
          const text = input?.value.trim();
          if (!text) return;
          const postRes = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text })
          });
          if (postRes.ok) {
            broadcastSync({ type: 'NEW_CHAT_MESSAGE', customerId: STATE.currentUser.id });
            renderAuthModal();
          }
        });
      } catch (_) {
        if (renderSeq !== authModalRenderSeq || !pane.isConnected) return;
        pane.dataset.state = 'error';
        pane.innerHTML = '<p style="color:var(--danger);font-size:13px">Could not load concierge messages.</p>';
      }
    }
  }
}

// ============================================================================
// SCROLL-LIT MANIFESTO, REVIEWS MARQUEE & INSTANT SEARCH
// ============================================================================
function initCraftManifestoScroll() {
  const el = document.getElementById('craft-manifesto');
  if (!el) return;

  // Wrap words while preserving <em> italics
  const wrapWords = node => {
    if (node.nodeType === Node.TEXT_NODE) {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const span = document.createElement('span');
          span.className = 's-craft__word';
          span.textContent = part;
          frag.appendChild(span);
        }
      });
      node.parentNode.replaceChild(frag, node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      Array.from(node.childNodes).forEach(wrapWords);
    }
  };
  wrapWords(el);

  const words = Array.from(el.querySelectorAll('.s-craft__word'));
  function updateLight() {
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    const progress = Math.min(1, Math.max(0.18, (vh * 0.82 - rect.top) / (vh * 0.62)));
    const litCount = Math.ceil(progress * words.length);
    words.forEach((w, idx) => {
      w.classList.toggle('is-lit', idx < litCount);
    });
  }
  updateLight();
  window.addEventListener('scroll', updateLight, { passive: true });
}

function initReviewsMarquee() {
  const track = document.getElementById('reviews-marquee-track');
  const viewport = document.getElementById('reviews-carousel') || track?.closest('.s-marquee');
  if (!track) return;
  track.innerHTML = DEFAULT_PATRON_REVIEWS.map(r => `
    <li class="s-review-card">
      <div>
        <div class="s-review-card__quote-mark" aria-hidden="true">“</div>
        <p class="s-review-card__text">${escapeHtml(r.text)}</p>
      </div>
      <div class="s-review-card__foot">
        <span class="s-review-card__author">${escapeHtml(r.author)}</span>
        <span class="s-review-card__role">${escapeHtml(r.role)}</span>
      </div>
    </li>
  `).join('');

  const prevBtn = document.getElementById('btn-reviews-prev');
  const nextBtn = document.getElementById('btn-reviews-next');
  if (viewport && prevBtn && nextBtn) {
    const step = 308;
    let syncButtonsRafId = 0;
    const syncButtons = () => {
      syncButtonsRafId = 0;
      const scrollLeft = viewport.scrollLeft;
      const prevDisabled = scrollLeft <= 2;
      const nextDisabled = scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2;
      if (prevBtn.disabled !== prevDisabled) prevBtn.disabled = prevDisabled;
      if (nextBtn.disabled !== nextDisabled) nextBtn.disabled = nextDisabled;
    };
    const scheduleSyncButtons = () => {
      if (!syncButtonsRafId) {
        syncButtonsRafId = requestAnimationFrame(syncButtons);
      }
    };
    prevBtn.addEventListener('click', () => {
      viewport.scrollBy({ left: -step, behavior: 'smooth' });
    });
    nextBtn.addEventListener('click', () => {
      viewport.scrollBy({ left: step, behavior: 'smooth' });
    });
    viewport.addEventListener('scroll', scheduleSyncButtons, { passive: true });
    window.addEventListener('resize', scheduleSyncButtons, { passive: true });
    scheduleSyncButtons();
  }
}

function initHeaderSearch() {
  const input = document.getElementById('header-search-input');
  const results = document.getElementById('header-search-results');
  if (!input || !results) return;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'header-search-results');
  input.setAttribute('aria-expanded', 'false');

  let activeIndex = -1;

  function closeResults() {
    results.classList.remove('is-open');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    activeIndex = -1;
  }

  function getOptionNodes() {
    return Array.from(results.querySelectorAll('[data-search-pick]'));
  }

  function setActiveIndex(nextIdx) {
    const opts = getOptionNodes();
    if (!opts.length) {
      activeIndex = -1;
      input.removeAttribute('aria-activedescendant');
      return;
    }
    activeIndex = ((nextIdx % opts.length) + opts.length) % opts.length;
    opts.forEach((node, idx) => {
      const isCurrent = idx === activeIndex;
      node.classList.toggle('is-active', isCurrent);
      node.setAttribute('aria-selected', String(isCurrent));
      if (isCurrent) {
        input.setAttribute('aria-activedescendant', node.id);
        node.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function activatePick(id) {
    if (!id) return;
    closeResults();
    input.value = '';
    openProductModal(id);
  }

  let searchSeq = 0;

  async function updateSearch() {
    const q = input.value.trim();
    if (!q) {
      searchSeq++;
      closeResults();
      results.innerHTML = '';
      return;
    }
    const seq = ++searchSeq;
    let matches = [];

    if (FULL_CATALOG_LOADED) {
      matches = searchLiveCatalog(LIVE_CATALOG, q, 8);
    } else {
      try {
        const res = await fetch(`/api/catalog?search=${encodeURIComponent(q)}&limit=8`);
        if (seq !== searchSeq || input.value.trim() !== q) return;
        if (res.ok) {
          const data = JSON.parse(await res.text());
          if (seq !== searchSeq || input.value.trim() !== q) return;
          if (data?.ok && Array.isArray(data.items)) {
            await loadBottleImagesMap();
            matches = data.items.map(normalizeLiveCatalogItem).filter(Boolean).map(enrichCatalogItemPhoto);
          }
        }
      } catch (_) {}
      if (seq !== searchSeq || input.value.trim() !== q) return;

      if (matches.length < 8) {
        if (!CATALOG_LOADED && !CATALOG_LOAD_ERROR) {
          await loadLiveCatalog();
          if (seq !== searchSeq || input.value.trim() !== q) return;
        }
        const seen = new Set(matches.map(m => m.id));
        const localMatches = searchLiveCatalog(LIVE_CATALOG, q, 8);
        for (const lm of localMatches) {
          if (!seen.has(lm.id)) {
            seen.add(lm.id);
            matches.push(lm);
            if (matches.length >= 8) break;
          }
        }
      }
    }

    activeIndex = -1;
    if (!matches.length) {
      results.innerHTML = '<div style="padding:12px;font-size:13px;color:var(--muted)">No fragrances or notes found for that query.</div>';
    } else {
      results.innerHTML = matches.map((m, idx) => {
        const displayPrice = m.startingPrice || m.prices?.bottle || 0;
        const subtitle = m.inspiredBy
          ? `Inspired by ${m.inspiredBy} · ${m.accord}`
          : `${m.brand} · ${m.accord}`;
        return `
          <a
            id="header-search-opt-${idx}"
            href="#/product/${encodeURIComponent(m.id)}"
            class="s-search-item"
            data-search-pick="${escapeHtml(m.id)}"
            role="option"
            aria-selected="false"
            tabindex="0"
          >
            ${renderCatalogMediaHtml(m.photo, m.fallbackPhoto, { alt: '', thumb: true })}
            <div class="s-search-item__info">
              <div class="s-search-item__title">${escapeHtml(m.name)}</div>
              <div class="s-search-item__sub">${escapeHtml(subtitle)}</div>
            </div>
            <span class="s-search-item__price">${formatBdt(displayPrice)}</span>
          </a>
        `;
      }).join('');
    }
    results.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
  }

  input.addEventListener('input', updateSearch);
  input.addEventListener('focus', () => {
    if (input.value.trim()) {
      updateSearch();
    }
  });

  input.addEventListener('keydown', e => {
    if (!results.classList.contains('is-open')) {
      if (e.key === 'ArrowDown' && input.value.trim()) {
        e.preventDefault();
        updateSearch();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(activeIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(activeIndex <= 0 ? getOptionNodes().length - 1 : activeIndex - 1);
    } else if (e.key === 'Enter') {
      const opts = getOptionNodes();
      if (opts.length) {
        e.preventDefault();
        const chosen = opts[activeIndex >= 0 ? activeIndex : 0];
        if (chosen) activatePick(chosen.dataset.searchPick);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeResults();
    }
  });

  results.addEventListener('click', e => {
    const pick = e.target.closest('[data-search-pick]');
    if (!pick) return;
    e.preventDefault();
    activatePick(pick.dataset.searchPick);
  });

  results.addEventListener('keydown', e => {
    const pick = e.target.closest('[data-search-pick]');
    if (!pick) return;
    const opts = getOptionNodes();
    const curIdx = opts.indexOf(pick);
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activatePick(pick.dataset.searchPick);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = opts[(curIdx + 1) % opts.length];
      next?.focus();
      setActiveIndex((curIdx + 1) % opts.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (curIdx <= 0) {
        input.focus();
      } else {
        opts[curIdx - 1]?.focus();
        setActiveIndex(curIdx - 1);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeResults();
      input.focus();
    }
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.s-search-wrap')) {
      closeResults();
    }
  });
}

function animateHeroCounter() {
  const el = document.getElementById('hero-stat-counter');
  if (!el) return;
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) {
    el.textContent = '30';
    return;
  }
  let start = null;
  const duration = 900;
  function tick(now) {
    if (start === null) start = now;
    const t = Math.min(1, (now - start) / duration);
    el.textContent = String(Math.round(t * 30));
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// ============================================================================
// LIVE CUSTOMER CONCIERGE WIDGET
// ============================================================================
function initConciergeWidget() {
  const launcher = document.getElementById('customer-concierge-launcher');
  const panel = document.getElementById('customer-concierge-panel');
  const closeBtn = document.getElementById('customer-concierge-close');
  const msgsEl = document.getElementById('customer-concierge-msgs');
  const footEl = document.getElementById('customer-concierge-foot');
  if (!launcher || !panel || !msgsEl || !footEl) return;

  const renderPanelMsgs = msgs => {
    if (!Array.isArray(msgs) || !msgs.length) {
      msgsEl.innerHTML = '<p style="margin:0;font-size:13px;color:var(--muted);line-height:1.5">Ask our Dhaka fragrance specialists about scent longevity, decants, or custom batch engraving.</p>';
      return;
    }
    msgsEl.innerHTML = msgs.map(m => `
      <div class="s-concierge-msg ${m.senderRole === 'customer' ? 's-concierge-msg--patron' : 's-concierge-msg--staff'}">
        <div class="s-concierge-msg__meta">${escapeHtml(m.senderName || (m.senderRole === 'customer' ? 'Patron' : 'Atelier'))}</div>
        <div>${escapeHtml(m.message)}</div>
      </div>
    `).join('');
    msgsEl.scrollTop = msgsEl.scrollHeight;
  };

  let conciergeRenderSeq = 0;
  const renderConciergeBody = async () => {
    const mySeq = ++conciergeRenderSeq;
    stopPanelConciergeSubscription();
    const user = STATE.currentUser;
    if (!user) {
      msgsEl.innerHTML = '<p style="margin:0;font-size:13px;color:var(--muted);line-height:1.5">Welcome to the NEFERTUM Gulshan Atelier. Sign in to message our fragrance specialists about Extrait longevity, travel decants, or custom batch commissions.</p>';
      footEl.innerHTML = '<button type="button" class="s-btn s-btn--ink" id="customer-concierge-signin" style="width:100%;height:40px">Sign In to Chat</button>';
      document.getElementById('customer-concierge-signin')?.addEventListener('click', async () => {
        panel.hidden = true;
        launcher.setAttribute('aria-expanded', 'false');
        STATE.accountTab = 'chat';
        await fetchCurrentUser();
        renderAuthModal();
        const pdpActive = document.getElementById('nf-pdp-overlay')?.classList.contains('is-active');
        const fallbackTrigger = pdpActive
          ? (document.querySelector('#nf-pdp-overlay .nf-back-btn') || launcher)
          : launcher;
        openOverlay(document.getElementById('modal-auth'), fallbackTrigger);
      });
      return;
    }

    footEl.innerHTML = `
      <form id="customer-concierge-form" class="s-concierge-panel__form">
        <input class="s-input" id="customer-concierge-input" type="text" maxlength="1000" placeholder="Write to our Gulshan concierge…" aria-label="Message Dhaka Atelier Concierge" required style="height:40px" />
        <button class="s-btn s-btn--ink" type="submit" style="height:40px;padding:0 16px">Send</button>
      </form>
    `;
    const formEl = document.getElementById('customer-concierge-form');

    const isFirebaseUser = user.provider === 'firebase';
    if (isFirebaseUser && window.NefertumFirebase?.subscribeConciergeMessages) {
      msgsEl.innerHTML = '<p style="margin:0;font-size:13px;color:var(--muted)">Connecting to Dhaka Atelier Concierge…</p>';
      panelConciergeUnsub = window.NefertumFirebase.subscribeConciergeMessages(msgs => {
        renderPanelMsgs(msgs);
      });
      formEl?.addEventListener('submit', async ev => {
        ev.preventDefault();
        if (formEl.dataset.submitting === '1') return;
        const input = document.getElementById('customer-concierge-input');
        const submitBtn = formEl.querySelector('button[type="submit"]');
        const text = input?.value.trim();
        if (!text) return;
        formEl.dataset.submitting = '1';
        if (submitBtn) submitBtn.disabled = true;
        try {
          await window.NefertumFirebase.sendConciergeMessage(text);
          input.value = '';
        } catch (_) {
          showToast('Unable to send message right now.');
        } finally {
          delete formEl.dataset.submitting;
          if (submitBtn) submitBtn.disabled = false;
        }
      });
      return;
    }

    const loadServerChat = async () => {
      try {
        const res = await fetch('/api/chat');
        const data = JSON.parse(await res.text());
        if (mySeq !== conciergeRenderSeq) return;
        if (res.ok) {
          renderPanelMsgs(data.messages || []);
        } else {
          msgsEl.innerHTML = '<p style="margin:0;font-size:13px;color:var(--danger)">Please sign in again to access concierge messages.</p>';
        }
      } catch (_) {
        if (mySeq !== conciergeRenderSeq) return;
        msgsEl.innerHTML = '<p style="margin:0;font-size:13px;color:var(--danger)">Could not load concierge messages.</p>';
      }
    };

    await loadServerChat();
    if (mySeq !== conciergeRenderSeq || !formEl?.isConnected) return;
    formEl.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (formEl.dataset.submitting === '1') return;
      const input = document.getElementById('customer-concierge-input');
      const submitBtn = formEl.querySelector('button[type="submit"]');
      const text = input?.value.trim();
      if (!text) return;

      formEl.dataset.submitting = '1';
      if (submitBtn) submitBtn.disabled = true;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      try {
        const postRes = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text }),
          signal: controller.signal
        });
        if (postRes.ok) {
          input.value = '';
          broadcastSync({ type: 'NEW_CHAT_MESSAGE', customerId: user.id });
          await loadServerChat();
        } else {
          showToast('Unable to send message right now.');
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          showToast('Request timed out. Your message was kept — please try again.');
        } else {
          showToast('Network error sending message.');
        }
      } finally {
        clearTimeout(timeoutId);
        delete formEl.dataset.submitting;
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  };

  refreshConciergeWidget = () => {
    if (!panel.hidden) {
      renderConciergeBody();
    }
  };

  const openPanel = async () => {
    panel.hidden = false;
    launcher.setAttribute('aria-expanded', 'true');
    await fetchCurrentUser();
    await renderConciergeBody();
    const target = document.getElementById('customer-concierge-input') || document.getElementById('customer-concierge-signin') || closeBtn;
    target?.focus?.();
  };

  const closePanel = ({ restoreFocus = true } = {}) => {
    stopPanelConciergeSubscription();
    panel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    if (restoreFocus) launcher.focus?.();
  };

  launcher.addEventListener('click', () => {
    if (panel.hidden) {
      openPanel();
    } else {
      closePanel({ restoreFocus: true });
    }
  });

  closeBtn?.addEventListener('click', () => {
    closePanel({ restoreFocus: true });
  });
}

// ============================================================================
// BOOTSTRAP & GLOBAL EVENT WIRING
// ============================================================================
let storefrontBootstrapped = false;

function bootstrapStorefront() {
  if (storefrontBootstrapped) return;
  storefrontBootstrapped = true;

  loadCart();
  updateBagHeaderCount();
  window.addEventListener('pagehide', flushCartStorage);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushCartStorage();
  });
  renderCatalog();
  initReviewsMarquee();
  initHeaderSearch();
  initEditorialMotion();
  initConciergeWidget();

  fetch('/api/config')
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (data?.ok) {
        if (data.merchants) {
          if (data.merchants.bkash) STATE.merchantNumbers.bkash = data.merchants.bkash;
          if (data.merchants.nagad) STATE.merchantNumbers.nagad = data.merchants.nagad;
        }
        const deliv = data.delivery || data;
        if (deliv) {
          const dhaka = Number(deliv.deliveryDhaka);
          const outside = Number(deliv.deliveryOutside);
          const threshold = Number(deliv.freeDeliveryThreshold);
          STATE.deliverySettings = {
            deliveryDhaka: Number.isFinite(dhaka) && dhaka >= 0 ? Math.round(dhaka) : 80,
            deliveryOutside: Number.isFinite(outside) && outside >= 0 ? Math.round(outside) : 150,
            freeDeliveryThreshold: Number.isFinite(threshold) && threshold >= 0 ? Math.round(threshold) : 5000
          };
          updateBagHeaderCount();
        }
        if (document.getElementById('cart-drawer')?.classList.contains('is-open')) {
          renderCartDrawer();
        }
      }
    })
    .catch(() => {});

  loadLiveCatalog().then(() => {
    renderCatalog();
  });

  window.addEventListener('nefertum:catalog-override', e => {
    const raw = e?.detail?.items;
    if (Array.isArray(raw) && raw.length) {
      LIVE_CATALOG = raw.map(normalizeLiveCatalogItem).filter(Boolean);
      LIVE_CATALOG_BY_ID = new Map(LIVE_CATALOG.map(item => [item.id, item]));
      CATALOG_TOTAL_COUNT = LIVE_CATALOG.length;
      CATALOG_LOADED = true;
      FULL_CATALOG_LOADED = true;
      CATALOG_LOAD_ERROR = false;
      renderCatalog();
    }
  });

  window.addEventListener('nefertum:firebase-auth', e => {
    handleFirebaseAuthUpdate(e.detail?.user || null);
  });
  if (window.NefertumFirebase?.getCurrentPatron?.()) {
    handleFirebaseAuthUpdate(window.NefertumFirebase.getCurrentPatron());
  }

  try {
    if (localStorage.getItem('nefertum:has_session') === '1') {
      fetchCurrentUser();
    }
  } catch (_) {}

  // Floating nav scroll contrast
  const siteNav = document.getElementById('site-nav');
  let lastScrolled = null;
  let scrollNavRafId = 0;
  const updateScrollNav = () => {
    scrollNavRafId = 0;
    if (!siteNav) return;
    const scrolled = window.scrollY > 40;
    if (scrolled !== lastScrolled) {
      lastScrolled = scrolled;
      siteNav.classList.toggle('is-scrolled', scrolled);
    }
  };
  const onScrollNav = () => {
    if (!scrollNavRafId) {
      scrollNavRafId = requestAnimationFrame(updateScrollNav);
    }
  };
  updateScrollNav();
  window.addEventListener('scroll', onScrollNav, { passive: true });

  // Product card delegation (swatches, PDP navigation, + Bag with flying bottle)
  const track = document.getElementById('products-track');
  track?.addEventListener('click', e => {
    const swatch = e.target.closest('[data-swatch-id]');
    if (swatch) {
      const id = swatch.dataset.swatchId;
      const fmt = swatch.dataset.swatchFmt;
      STATE.selectedFormatById[id] = fmt;

      const card = swatch.closest('.s-card');
      card?.querySelectorAll('.s-swatch').forEach(s => s.setAttribute('aria-checked', String(s === swatch)));
      const frag = LIVE_CATALOG_BY_ID.get(id);
      const swList = frag?.swatches || SWATCH_FORMATS;
      const swObj = swList.find(s => s.key === fmt);
      const lbl = card?.querySelector(`[data-swatch-label="${id}"]`);
      if (lbl && swObj) lbl.textContent = swObj.short;
      const priceEl = card?.querySelector(`[data-card-price="${id}"]`);
      if (priceEl && frag) priceEl.textContent = formatBdt(frag.prices?.[fmt] || swObj?.price || frag.startingPrice);
      return;
    }

    const addBtn = e.target.closest('[data-add-bag]');
    if (addBtn) {
      const id = addBtn.dataset.addBag;
      const card = addBtn.closest('.s-card');
      const img = card?.querySelector('.s-card__media img');
      addItemToBag(id, STATE.selectedFormatById[id], img);
      addBtn.classList.add('is-added');
      addBtn.textContent = '✓ Added';
      setTimeout(() => {
        addBtn.classList.remove('is-added');
        addBtn.textContent = '+ Bag';
      }, 900);
      return;
    }

    const pdpTrigger = e.target.closest('[data-open-pdp]');
    if (pdpTrigger) {
      openProductModal(pdpTrigger.dataset.openPdp);
    }
  });

  // Carousel scroll arrows & progress bar (rAF-throttled + cached dimensions)
  track?.addEventListener('scroll', scheduleCarouselProgress, { passive: true });
  window.addEventListener('resize', () => {
    invalidateCarouselMetrics();
    scheduleCarouselProgress();
  }, { passive: true });
  if (track && typeof ResizeObserver !== 'undefined') {
    const trackRo = new ResizeObserver(() => {
      invalidateCarouselMetrics();
      scheduleCarouselProgress();
    });
    trackRo.observe(track);
  }
  document.getElementById('btn-carousel-prev')?.addEventListener('click', () => {
    track?.scrollBy({ left: -Math.max(320, (carouselMetricsCache.clientWidth || track.clientWidth) * 0.72), behavior: 'smooth' });
  });
  document.getElementById('btn-carousel-next')?.addEventListener('click', () => {
    track?.scrollBy({ left: Math.max(320, (carouselMetricsCache.clientWidth || track.clientWidth) * 0.72), behavior: 'smooth' });
  });

  // Toggle Carousel vs Full Grid
  document.getElementById('btn-toggle-catalog-view')?.addEventListener('click', e => {
    STATE.isGridView = !STATE.isGridView;
    track?.classList.toggle('is-grid', STATE.isGridView);
    e.currentTarget.textContent = STATE.isGridView ? 'Switch to carousel →' : 'View all flacons →';
    invalidateCarouselMetrics();
    scheduleCarouselProgress();
  });

  // Range tabs & Family filter
  document.querySelectorAll('[data-range-filter]').forEach(tab => {
    tab.addEventListener('click', () => {
      window.NefertumStore.setRangeFilter(tab.dataset.rangeFilter);
    });
  });

  window.addEventListener('nefertum:range-select', event => {
    const nextRange = event?.detail?.range;
    if (typeof nextRange === 'string') {
      window.NefertumStore.setRangeFilter(nextRange, { source: 'rubber-segment' });
    }
  });

  document.getElementById('family-filter-select')?.addEventListener('change', e => {
    STATE.familyFilter = e.target.value;
    if (track) track.scrollLeft = 0;
    renderCatalog();
  });

  // Jump-to-range buttons (4 portrait cards + footer)
  document.querySelectorAll('[data-jump-range]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetRange = btn.dataset.jumpRange;
      window.NefertumStore.setRangeFilter(targetRange);
      document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // Gallery arrows
  const galleryTrack = document.getElementById('gallery-track');
  document.getElementById('btn-gallery-prev')?.addEventListener('click', () => {
    galleryTrack?.scrollBy({ left: -360, behavior: 'smooth' });
  });
  document.getElementById('btn-gallery-next')?.addEventListener('click', () => {
    galleryTrack?.scrollBy({ left: 360, behavior: 'smooth' });
  });

  // Bag drawer open
  document.getElementById('nav-bag-btn')?.addEventListener('click', e => {
    renderCartDrawer();
    openOverlay(document.getElementById('cart-drawer'), e.currentTarget);
  });

  // Auth modal open
  const openAuth = async () => {
    const modal = document.getElementById('modal-auth');
    const wasOpen = Boolean(modal?.classList.contains('is-open'));
    await fetchCurrentUser();
    if (!wasOpen || STATE.currentUser?.provider !== 'firebase') {
      renderAuthModal();
    }
    openOverlay(modal);
  };
  document.getElementById('nav-auth-btn')?.addEventListener('click', openAuth);
  document.getElementById('footer-open-auth')?.addEventListener('click', openAuth);

  // Ritual modal open
  const openRitual = () => {
    STATE.ritualState.showResults = false;
    renderRitualModal();
    openOverlay(document.getElementById('modal-ritual'));
  };
  document.getElementById('hero-open-ritual')?.addEventListener('click', openRitual);
  document.getElementById('btn-open-ritual')?.addEventListener('click', openRitual);
  document.getElementById('footer-open-ritual')?.addEventListener('click', openRitual);
  document.getElementById('mobile-open-ritual')?.addEventListener('click', () => { closeOverlays(); openRitual(); });

  // Atelier Custom Series modal open + submit (syncs to /admin!)
  const openAtelier = () => openOverlay(document.getElementById('modal-atelier'));
  document.getElementById('btn-open-atelier')?.addEventListener('click', openAtelier);
  document.getElementById('footer-open-atelier')?.addEventListener('click', openAtelier);

  document.getElementById('atelier-commission-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const fb = document.getElementById('atelier-form-feedback');
    const submitBtn = form.querySelector('button[type="submit"]');
    const name = document.getElementById('atelier-name')?.value.trim();
    const phone = document.getElementById('atelier-phone')?.value.trim();
    const email = document.getElementById('atelier-email')?.value.trim();
    const family = document.getElementById('atelier-family')?.value;
    const occasion = document.getElementById('atelier-occasion')?.value;
    const inscription = document.getElementById('atelier-inscription')?.value.trim();
    const notesPref = document.getElementById('atelier-notes')?.value.trim();

    if (!name || !phone || !isValidBangladeshPhone(phone)) {
      if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Please enter your name and a valid Bangladesh mobile number.</div>';
      return;
    }
    if (inscription && inscription.length > 18) {
      if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Flacon inscription must be 18 characters or fewer.</div>';
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await fetch('/api/commissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patronName: name,
          phone,
          email,
          accordFamily: family,
          occasion,
          inscription,
          notes: notesPref
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (fb) fb.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(data.error || 'Unable to submit commission brief.')}</div>`;
        return;
      }

      const commId = data.commission?.id || `ATELIER-${Date.now().toString().slice(-6)}`;
      const brief = {
        id: commId,
        name,
        phone,
        email,
        family,
        occasion,
        inscription,
        notesPref,
        submittedAt: data.commission?.createdAt || new Date().toISOString()
      };

      if (window.NefertumFirebase?.getCurrentPatron?.()) {
        window.NefertumFirebase.submitCloudCommission?.({
          patronName: name,
          phone,
          email,
          accordFamily: family,
          occasion,
          inscription,
          notes: notesPref
        })?.catch?.(() => {});
      }

      try {
        const briefs = JSON.parse(localStorage.getItem('nefertum:atelier_briefs') || '[]');
        briefs.unshift(brief);
        localStorage.setItem('nefertum:atelier_briefs', JSON.stringify(briefs.slice(0, 30)));
      } catch (_) {}
      broadcastSync({ type: 'NEW_ATELIER_BRIEF', id: commId });

      if (fb) {
        fb.innerHTML = `<div class="s-alert s-alert--ok">Commission brief <strong>${escapeHtml(commId)}</strong> received! Our Gulshan perfumer will contact you on ${escapeHtml(phone)}.</div>`;
      }
      form.reset();
      showToast('Atelier custom formulation request submitted!');
    } catch (_) {
      if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Network error submitting commission brief.</div>';
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // Public Order Tracker (/api/orders/track)
  const openTrack = () => openOverlay(document.getElementById('modal-track'));
  document.getElementById('btn-open-track')?.addEventListener('click', openTrack);
  document.getElementById('promise-open-track')?.addEventListener('click', openTrack);
  document.getElementById('footer-open-track')?.addEventListener('click', openTrack);
  document.getElementById('mobile-open-track')?.addEventListener('click', () => { closeOverlays(); openTrack(); });

  document.getElementById('track-order-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const out = document.getElementById('track-order-result');
    const orderId = document.getElementById('track-order-id')?.value.trim().toUpperCase();
    const phone = document.getElementById('track-order-phone')?.value.trim();
    if (!orderId || !phone) {
      if (out) out.innerHTML = '<div class="s-alert s-alert--error">Enter both Order Reference ID and Recipient Phone.</div>';
      return;
    }
    if (out) out.innerHTML = '<p style="font-size:13px;color:var(--muted)">Checking Dhaka atelier ledger…</p>';
    try {
      const res = await fetch(`/api/orders/track?orderId=${encodeURIComponent(orderId)}&phone=${encodeURIComponent(phone)}`);
      const data = JSON.parse(await res.text());
      if (!res.ok) {
        if (out) out.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(data.error || 'Order not found')}</div>`;
        return;
      }
      const ord = data.order || data.tracking;
      const stages = ['pending', 'paid', 'packed', 'shipped', 'delivered'];
      const normStatus = String(ord.status || 'pending').toLowerCase();
      const isCancelled = normStatus === 'cancelled' || Boolean(ord.cancelled);
      const curIdx = isCancelled ? -1 : Math.max(0, stages.indexOf(normStatus));
      const invoiceUrl = `/api/orders/${encodeURIComponent(ord.orderId)}/invoice?phone=${encodeURIComponent(phone)}`;
      if (out) {
        out.innerHTML = `
          <div class="s-alert ${isCancelled ? 's-alert--error' : 's-alert--ok'}">
            <strong>${escapeHtml(ord.orderId)}</strong> · Status: <strong>${escapeHtml(normStatus.toUpperCase())}</strong>
            ${ord.statusLabel ? `<div style="margin-top:4px;font-size:12.5px">${escapeHtml(ord.statusLabel)}</div>` : ''}
          </div>
          <div class="s-steps">
            <div class="s-step ${!isCancelled && curIdx >= 0 ? 'is-done' : ''}">Placed</div>
            <div class="s-step ${!isCancelled && curIdx >= 1 ? 'is-done' : ''}">Verified</div>
            <div class="s-step ${!isCancelled && curIdx >= 2 ? 'is-done' : ''}">Wax-Sealed</div>
            <div class="s-step ${!isCancelled && curIdx >= 3 ? 'is-done' : ''}">Dispatched</div>
            <div class="s-step ${!isCancelled && curIdx >= 4 ? 'is-done' : ''}">Delivered</div>
          </div>
          <div class="s-totals">
            <div class="s-totals__row"><span>Recipient</span><strong>${escapeHtml(ord.customerName)}</strong></div>
            <div class="s-totals__row"><span>Destination</span><span>${escapeHtml(ord.city)}</span></div>
            <div class="s-totals__row"><span>Total BDT</span><strong class="s-mono">${formatBdt(ord.finalTotal)}</strong></div>
          </div>
          <a class="s-btn s-btn--ink" href="${invoiceUrl}" target="_blank" rel="noopener" style="width:100%;margin-top:12px">Open Official Invoice ↗</a>
        `;
      }
    } catch (_) {
      if (out) out.innerHTML = '<div class="s-alert s-alert--error">Network error checking order status.</div>';
    }
  });

  // Newsletter Form
  document.getElementById('newsletter-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const input = document.getElementById('newsletter-email');
    const msg = document.getElementById('newsletter-msg');
    const submitBtn = form.querySelector('button[type="submit"]');
    const email = input?.value.trim() || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (msg) msg.textContent = 'Please enter a valid email address.';
      return;
    }
    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'footer', consent: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (msg) msg.textContent = data.error || 'Unable to subscribe right now.';
      } else {
        if (msg) {
          msg.textContent = data.alreadySubscribed
            ? 'You are already subscribed to our monthly Dhaka maceration dispatch.'
            : 'Subscribed — expect our monthly Dhaka maceration dispatch.';
        }
        if (input) input.value = '';
      }
    } catch (_) {
      if (msg) msg.textContent = 'Network error subscribing. Please try again.';
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // Mobile Nav Drawer
  document.getElementById('btn-open-mobile-nav')?.addEventListener('click', e => {
    e.currentTarget.setAttribute('aria-expanded', 'true');
    openOverlay(document.getElementById('mobile-nav-drawer'));
  });
  document.getElementById('btn-close-mobile-nav')?.addEventListener('click', closeOverlays);
  document.querySelectorAll('[data-mobile-link]').forEach(a => {
    a.addEventListener('click', closeOverlays);
  });

  // Close overlays on backdrop, close button, or Escape
  document.getElementById('global-backdrop')?.addEventListener('click', closeOverlays);
  document.querySelectorAll('[data-close-overlay]').forEach(btn => {
    btn.addEventListener('click', closeOverlays);
  });
  document.addEventListener('keydown', e => {
    if (e.key === '/') {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.getElementById('nf-explore-overlay')?.classList.contains('is-active')) return;
      if (document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')) return;
      if (activeOverlay || document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')) return;
      const conciergePanel = document.getElementById('customer-concierge-panel');
      if (conciergePanel && !conciergePanel.hidden) return;
      const headerSearch = document.getElementById('header-search-input');
      if (headerSearch) {
        e.preventDefault();
        headerSearch.focus();
        headerSearch.select?.();
      }
      return;
    }
    if (e.key !== 'Escape') return;
    if (activeOverlay || document.querySelector('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open')) {
      e.stopPropagation();
      closeOverlays();
      return;
    }
    const conciergePanel = document.getElementById('customer-concierge-panel');
    if (conciergePanel && !conciergePanel.hidden) {
      e.preventDefault();
      e.stopPropagation();
      stopPanelConciergeSubscription();
      conciergePanel.hidden = true;
      const launcher = document.getElementById('customer-concierge-launcher');
      launcher?.setAttribute('aria-expanded', 'false');
      launcher?.focus?.();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapStorefront, { once: true });
} else {
  bootstrapStorefront();
}
