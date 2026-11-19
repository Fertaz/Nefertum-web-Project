/**
 * NEFERTUM LUXURY COMMERCE — EXPLORE & PRODUCT DETAIL CONTROLLER
 * Modeled on Fitlo layout references & Fragrantica scent stats reference.
 * Hash router: #/explore, #/product/:id
 */

import { ACCORD_PALETTE } from '../src/data/fragranceStats.js';

let CATALOG_DATA = {
  atelier: [],
  expressions: [],
  curated: [],
  all: [],
  byId: new Map()
};

let EXPLORE_STATE = {
  range: 'all',
  gender: 'all',
  originTier: 'all',
  brand: 'all',
  accord: 'all',
  concentration: 'all',
  availability: 'all',
  searchQuery: '',
  sort: 'featured',
  minPrice: 0,
  maxPrice: 35000,
  page: 1,
  pageSize: 36,
  wishlist: new Set(),
  activeBlendOils: []
};

// Current PDP state
let PDP_STATE = {
  product: null,
  format: 'bottle', // 'decant' | 'bottle' | 'tester' | 'miniature' | 'custom_blend'
  size: '50ml',
  calculatedPrice: 0,
  regularPrice: null,
  activeImageIndex: 0
};

function formatBdt(n) {
  if (n === null || n === undefined || isNaN(n)) return 'Price on Request';
  return '৳ ' + Math.round(Number(n)).toLocaleString('en-IN');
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
// 1. DATA INITIALIZATION
// ============================================================================
async function initCatalogData() {
  try {
    // Attempt fetch from server API
    const res = await fetch('/api/catalog?limit=2500');
    if (res.ok) {
      const data = await res.json();
      if (data.ok && Array.isArray(data.items)) {
        populateCatalogs(data.items);
        return;
      }
    }
  } catch (_) {}

  // Fallback to static publicCatalog.json
  try {
    const res = await fetch('/assets/publicCatalog.json');
    if (res.ok) {
      const data = await res.json();
      const all = [
        ...(data.atelier || []),
        ...(data.expressions || []),
        ...(data.curated || [])
      ];
      populateCatalogs(all);
    }
  } catch (e) {
    console.error('Failed to load catalog data:', e);
  }
}

function populateCatalogs(items) {
  CATALOG_DATA.all = items;
  CATALOG_DATA.atelier = items.filter(i => i.range === 'atelier');
  CATALOG_DATA.expressions = items.filter(i => i.range === 'expressions');
  CATALOG_DATA.curated = items.filter(i => i.range === 'curated');

  CATALOG_DATA.byId.clear();
  for (const item of items) {
    CATALOG_DATA.byId.set(item.id, item);
  }

  // Update tab counts
  const countAll = document.getElementById('fitlo-count-all');
  const countExp = document.getElementById('fitlo-count-expressions');
  const countAt = document.getElementById('fitlo-count-atelier');
  const countCu = document.getElementById('fitlo-count-curated');
  if (countAll) countAll.textContent = `(${CATALOG_DATA.all.length})`;
  if (countExp) countExp.textContent = `(${CATALOG_DATA.expressions.length})`;
  if (countAt) countAt.textContent = `(${CATALOG_DATA.atelier.length})`;
  if (countCu) countCu.textContent = `(${CATALOG_DATA.curated.length})`;

  // Populate brand list in filter drawer
  renderBrandFilterOptions();
}

function loadWishlist() {
  try {
    const saved = JSON.parse(localStorage.getItem('nefertum:wishlist') || '[]');
    EXPLORE_STATE.wishlist = new Set(saved);
  } catch (_) {
    EXPLORE_STATE.wishlist = new Set();
  }
}

function toggleWishlist(id) {
  if (EXPLORE_STATE.wishlist.has(id)) {
    EXPLORE_STATE.wishlist.delete(id);
    if (window.NefertumStore?.showToast) window.NefertumStore.showToast('Removed from saved wishlist');
  } else {
    EXPLORE_STATE.wishlist.add(id);
    if (window.NefertumStore?.showToast) window.NefertumStore.showToast('Saved to your olfactory wishlist ♡');
  }
  try {
    localStorage.setItem('nefertum:wishlist', JSON.stringify(Array.from(EXPLORE_STATE.wishlist)));
  } catch (_) {}
  updateWishlistButtons();
}

function updateWishlistButtons() {
  document.querySelectorAll('[data-wish-id]').forEach(btn => {
    const id = btn.getAttribute('data-wish-id');
    const isWished = EXPLORE_STATE.wishlist.has(id);
    btn.classList.toggle('is-wished', isWished);
    btn.innerHTML = isWished ? '♥' : '♡';
  });
}

// ============================================================================
// 2. HASH ROUTER
// ============================================================================
function handleRoute() {
  const hash = window.location.hash || '';
  const exploreEl = document.getElementById('fitlo-explore-overlay');
  const pdpEl = document.getElementById('fitlo-pdp-overlay');

  if (hash.startsWith('#/product/')) {
    const id = hash.slice('#/product/'.length).split('?')[0];
    openPDP(id);
    if (exploreEl) exploreEl.classList.remove('is-active');
  } else if (hash.startsWith('#/explore')) {
    parseExploreParamsFromHash();
    if (pdpEl) pdpEl.classList.remove('is-active');
    if (exploreEl) {
      exploreEl.classList.add('is-active');
      document.body.style.overflow = 'hidden';
      renderExploreView();
    }
  } else {
    // Normal storefront
    if (exploreEl) exploreEl.classList.remove('is-active');
    if (pdpEl) pdpEl.classList.remove('is-active');
    document.body.style.overflow = '';
  }
}

function parseExploreParamsFromHash() {
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex !== -1) {
    const params = new URLSearchParams(hash.slice(qIndex));
    if (params.has('range')) EXPLORE_STATE.range = params.get('range');
    if (params.has('accord')) EXPLORE_STATE.accord = params.get('accord');
    if (params.has('search')) EXPLORE_STATE.searchQuery = params.get('search');
    if (params.has('sort')) EXPLORE_STATE.sort = params.get('sort');
    if (params.has('gender')) EXPLORE_STATE.gender = params.get('gender');
  }
}

// ============================================================================
// 3. EXPLORE FILTERING & RENDERING
// ============================================================================
function getFilteredProducts() {
  let list = CATALOG_DATA.all;

  // Range
  if (EXPLORE_STATE.range === 'expressions') list = CATALOG_DATA.expressions;
  else if (EXPLORE_STATE.range === 'atelier') list = CATALOG_DATA.atelier;
  else if (EXPLORE_STATE.range === 'curated') list = CATALOG_DATA.curated;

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
    list = list.filter(i => (i.brand || '').toLowerCase() === EXPLORE_STATE.brand.toLowerCase() || (i.inspiredBy || '').toLowerCase() === EXPLORE_STATE.brand.toLowerCase());
  }

  // Accord
  if (EXPLORE_STATE.accord !== 'all') {
    const acc = EXPLORE_STATE.accord.toLowerCase();
    list = list.filter(i => (i.stats?.accords || []).some(a => a.name.toLowerCase() === acc));
  }

  // Concentration
  if (EXPLORE_STATE.concentration !== 'all') {
    list = list.filter(i => (i.concentration || '').toLowerCase().includes(EXPLORE_STATE.concentration.toLowerCase()));
  }

  // Availability
  if (EXPLORE_STATE.availability === 'decant') {
    list = list.filter(i => i.decantPrices !== null && i.decantPrices !== undefined);
  } else if (EXPLORE_STATE.availability === 'tester') {
    list = list.filter(i => i.hasTester || /tester/i.test(i.edition || ''));
  }

  // Price
  if (EXPLORE_STATE.minPrice > 0 || EXPLORE_STATE.maxPrice < 35000) {
    list = list.filter(i => {
      const p = i.startingPrice || i.sellPriceBdt || 0;
      return p >= EXPLORE_STATE.minPrice && p <= EXPLORE_STATE.maxPrice;
    });
  }

  // Search
  if (EXPLORE_STATE.searchQuery.trim()) {
    const q = EXPLORE_STATE.searchQuery.trim().toLowerCase();
    list = list.filter(i => {
      const name = (i.name || '').toLowerCase();
      const rawName = (i.rawName || '').toLowerCase();
      const brand = (i.brand || '').toLowerCase();
      const inspired = (i.inspiredBy || '').toLowerCase();
      const accords = (i.stats?.accords || []).map(a => a.name.toLowerCase()).join(' ');
      return name.includes(q) || rawName.includes(q) || brand.includes(q) || inspired.includes(q) || accords.includes(q);
    });
  }

  // Sort
  list = [...list];
  if (EXPLORE_STATE.sort === 'price_asc' || EXPLORE_STATE.sort === 'price-low') {
    list.sort((a, b) => (a.startingPrice || 0) - (b.startingPrice || 0));
  } else if (EXPLORE_STATE.sort === 'price_desc' || EXPLORE_STATE.sort === 'price-high') {
    list.sort((a, b) => (b.startingPrice || 0) - (a.startingPrice || 0));
  } else if (EXPLORE_STATE.sort === 'rating') {
    list.sort((a, b) => ((b.stats?.metrics?.rating) || 4.2) - ((a.stats?.metrics?.rating) || 4.2));
  } else if (EXPLORE_STATE.sort === 'alpha' || EXPLORE_STATE.sort === 'a-z') {
    list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }

  return list;
}

function renderExploreView() {
  const filtered = getFilteredProducts();
  const total = filtered.length;
  const countEl = document.getElementById('fitlo-results-count');
  if (countEl) {
    const shown = Math.min(EXPLORE_STATE.page * EXPLORE_STATE.pageSize, total);
    countEl.textContent = `Showing 1–${shown} of ${total.toLocaleString('en-IN')} Fragrances`;
  }

  // Range pills update
  document.querySelectorAll('.fitlo-range-tab').forEach(tab => {
    const r = tab.getAttribute('data-range');
    tab.classList.toggle('is-active', r === EXPLORE_STATE.range);
  });

  // Active tags in toolbar
  renderActiveFilterTags();

  // Grid chunking
  const displayed = filtered.slice(0, EXPLORE_STATE.page * EXPLORE_STATE.pageSize);
  const gridEl = document.getElementById('fitlo-grid');
  if (gridEl) {
    gridEl.innerHTML = displayed.map(renderProductCardHtml).join('');
    updateWishlistButtons();
  }

  // Load more button
  const loadBtn = document.getElementById('fitlo-load-btn');
  if (loadBtn) {
    const remaining = total - displayed.length;
    if (remaining > 0) {
      loadBtn.style.display = 'inline-flex';
      loadBtn.textContent = `Load More Fragrances (${remaining.toLocaleString('en-IN')} remaining)`;
    } else {
      loadBtn.style.display = 'none';
    }
  }
}

function renderProductCardHtml(item) {
  const isWished = EXPLORE_STATE.wishlist.has(item.id);
  const topAccords = (item.stats?.accords || []).slice(0, 3);
  const imgUrl = getFlaconImage(item);

  let tagLabel = 'Authentic';
  if (item.range === 'expressions') tagLabel = 'Inspired';
  else if (item.range === 'atelier') tagLabel = 'Custom Atelier';
  else if (item.decantPrices) tagLabel = 'Decants Available';

  let priceHtml = '';
  if (item.priceOnRequest) {
    priceHtml = '<span class="fitlo-card__price-badge">Price on Request</span>';
  } else if (item.range === 'expressions' || item.range === 'atelier') {
    const startP = item.sellPrices?.['6ml'] || item.startingPrice;
    priceHtml = `<span class="fitlo-card__price-badge">From ${formatBdt(startP)}</span>`;
  } else {
    const startP = item.startingPrice || item.sellPriceBdt;
    const regP = item.regularPriceBdt ? `<span class="fitlo-card__regular-price">${formatBdt(item.regularPriceBdt)}</span>` : '';
    priceHtml = `<span class="fitlo-card__price-badge">${item.decantPrices ? 'From ' : ''}${formatBdt(startP)}</span>${regP}`;
  }

  const brandLine = item.range === 'expressions'
    ? `Inspired by <strong>${escapeHtml(item.inspiredBy || item.brand)}</strong>`
    : escapeHtml(item.brand || 'Nefertum Atelier');

  return `
    <article class="fitlo-card" data-card-id="${escapeHtml(item.id)}" onclick="window.location.hash='#/product/${encodeURIComponent(item.id)}'">
      <div class="fitlo-card__visual">
        <span class="fitlo-card__tag">${tagLabel}</span>
        <button class="fitlo-card__wish-btn ${isWished ? 'is-wished' : ''}" type="button" data-wish-id="${escapeHtml(item.id)}" onclick="event.stopPropagation(); window.toggleFitloWish('${escapeHtml(item.id)}')" aria-label="Save to wishlist">
          ${isWished ? '♥' : '♡'}
        </button>
        <img class="fitlo-card__img" src="${imgUrl}" alt="${escapeHtml(item.name)}" loading="lazy" />
      </div>

      <div class="fitlo-card__info">
        <div class="fitlo-card__brand">${brandLine}</div>
        <h3 class="fitlo-card__name">${escapeHtml(item.name)}</h3>
        
        <div class="fitlo-card__accords">
          ${topAccords.map(a => `<span class="fitlo-card__accord-pill" style="background:${a.color};color:${a.textColor}">${escapeHtml(a.name)}</span>`).join('')}
        </div>
      </div>

      <div class="fitlo-card__footer">
        <div class="fitlo-card__price-block">
          ${priceHtml}
        </div>
        <button class="fitlo-card__action-btn" type="button">Details →</button>
      </div>
    </article>
  `;
}

function getFlaconImage(item) {
  if (item.range === 'atelier') return '/src/assets/images/nefertum_flacon_oud_1795070134997.jpg';
  if (item.range === 'expressions') return '/src/assets/images/nefertum_flacon_lotus_1795070135671.jpg';
  if (/rose|flower|bloom/i.test(item.name)) return '/src/assets/images/nefertum_flacon_rose_1795070135027.jpg';
  return '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
}

function renderActiveFilterTags() {
  const container = document.getElementById('fitlo-active-tags');
  if (!container) return;

  const tags = [];
  if (EXPLORE_STATE.accord !== 'all') tags.push({ label: `Accord: ${EXPLORE_STATE.accord}`, clear: () => { EXPLORE_STATE.accord = 'all'; } });
  if (EXPLORE_STATE.brand !== 'all') tags.push({ label: `Brand: ${EXPLORE_STATE.brand}`, clear: () => { EXPLORE_STATE.brand = 'all'; } });
  if (EXPLORE_STATE.originTier !== 'all') tags.push({ label: `Origin: ${EXPLORE_STATE.originTier}`, clear: () => { EXPLORE_STATE.originTier = 'all'; } });
  if (EXPLORE_STATE.gender !== 'all') tags.push({ label: `Gender: ${EXPLORE_STATE.gender}`, clear: () => { EXPLORE_STATE.gender = 'all'; } });
  if (EXPLORE_STATE.searchQuery) tags.push({ label: `Search: "${EXPLORE_STATE.searchQuery}"`, clear: () => { EXPLORE_STATE.searchQuery = ''; document.getElementById('fitlo-search-input').value = ''; } });

  container.innerHTML = tags.map((t, idx) => `
    <span class="fitlo-active-tag">
      ${escapeHtml(t.label)}
      <button type="button" onclick="window.clearFitloFilterTag(${idx})">×</button>
    </span>
  `).join('');

  window._activeTags = tags;
}

window.clearFitloFilterTag = function(idx) {
  if (window._activeTags && window._activeTags[idx]) {
    window._activeTags[idx].clear();
    EXPLORE_STATE.page = 1;
    renderExploreView();
  }
};

function renderBrandFilterOptions() {
  const container = document.getElementById('fitlo-brand-list-scroll');
  if (!container) return;

  const brands = new Set();
  for (const item of CATALOG_DATA.all) {
    if (item.brand) brands.add(item.brand);
    if (item.inspiredBy) brands.add(item.inspiredBy);
  }
  const sorted = Array.from(brands).sort();

  container.innerHTML = sorted.map(b => `
    <label class="fitlo-brand-item">
      <input type="radio" name="brand_filter" value="${escapeHtml(b)}" ${EXPLORE_STATE.brand === b ? 'checked' : ''} onchange="window.selectFitloBrand('${escapeHtml(b)}')">
      <span>${escapeHtml(b)}</span>
    </label>
  `).join('');
}

window.selectFitloBrand = function(brand) {
  EXPLORE_STATE.brand = brand;
  EXPLORE_STATE.page = 1;
  renderExploreView();
};

// ============================================================================
// 4. PRODUCT DETAIL PAGE (PDP) LOGIC
// ============================================================================
function openPDP(id) {
  let product = CATALOG_DATA.byId.get(id);
  if (!product) {
    // If not in catalog yet, search in all
    product = CATALOG_DATA.all.find(i => i.id === id);
  }
  if (!product) return;

  PDP_STATE.product = product;
  PDP_STATE.activeImageIndex = 0;

  // Determine initial format & size
  if (product.range === 'curated') {
    if (product.decantPrices) {
      PDP_STATE.format = 'decant';
      PDP_STATE.size = '10ml';
      PDP_STATE.calculatedPrice = product.decantPrices['10ml'];
    } else {
      PDP_STATE.format = 'bottle';
      PDP_STATE.size = product.size || '100ML';
      PDP_STATE.calculatedPrice = product.sellPriceBdt;
    }
  } else {
    PDP_STATE.format = 'bottle';
    PDP_STATE.size = '50ml';
    PDP_STATE.calculatedPrice = product.sellPrices?.['50ml'] || product.startingPrice;
  }
  PDP_STATE.regularPrice = product.regularPriceBdt || null;

  renderPDP();

  const pdpEl = document.getElementById('fitlo-pdp-overlay');
  if (pdpEl) {
    pdpEl.classList.add('is-active');
    document.body.style.overflow = 'hidden';
    pdpEl.scrollTop = 0;
  }
}

function renderPDP() {
  const p = PDP_STATE.product;
  if (!p) return;

  // Breadcrumb
  const bc = document.getElementById('fitlo-pdp-breadcrumb');
  if (bc) {
    const rangeName = p.rangeLabel || (p.range === 'expressions' ? 'Expressions (Inspired)' : p.range === 'atelier' ? 'Atelier (Custom)' : 'Curated (Authentic)');
    bc.innerHTML = `
      <a href="#/explore">Explore</a>
      <span>/</span>
      <a href="#/explore?range=${encodeURIComponent(p.range)}">${escapeHtml(rangeName)}</a>
      <span>/</span>
      <a href="#/explore?brand=${encodeURIComponent(p.brand)}">${escapeHtml(p.brand)}</a>
      <span>/</span>
      <strong>${escapeHtml(p.name)}</strong>
    `;
  }

  // Corner Badge & Main Image
  const badgeEl = document.getElementById('fitlo-pdp-badge');
  const mainImgEl = document.getElementById('fitlo-pdp-main-img');
  if (badgeEl) {
    badgeEl.textContent = p.range === 'curated' ? '100% Authentic Sealed' : p.range === 'atelier' ? 'Atelier Signature Oil' : '30% Extrait Expression';
  }
  const flaconImg = getFlaconImage(p);
  if (mainImgEl) mainImgEl.src = flaconImg;

  // Metadata & Titles
  const metaEl = document.getElementById('fitlo-pdp-meta-tag');
  const titleEl = document.getElementById('fitlo-pdp-title');
  const subEl = document.getElementById('fitlo-pdp-subtitle');
  const descEl = document.getElementById('fitlo-pdp-desc');

  if (metaEl) {
    metaEl.textContent = p.range === 'expressions'
      ? `Expressions · Inspired by ${p.inspiredBy || p.brand}`
      : `${p.rangeLabel} · ${p.originTier || p.brand} · ${p.concentration}`;
  }
  if (titleEl) titleEl.textContent = p.name;
  if (subEl) {
    subEl.innerHTML = p.range === 'expressions'
      ? `Artisanal High-Concentration Extrait · Inspired by <strong>${escapeHtml(p.inspiredBy || p.brand)}</strong>`
      : escapeHtml(p.brand);
  }
  if (descEl) descEl.textContent = p.description || 'Masterfully blended luxury fragrance compounded with precious oils.';

  // Price Display
  updatePDPPriceDisplay();

  // Ratings
  const starsEl = document.getElementById('fitlo-pdp-stars');
  const reviewsCountEl = document.getElementById('fitlo-pdp-reviews-count');
  const ratingVal = p.stats?.metrics?.rating || 4.5;
  const countVal = p.stats?.metrics?.reviewsCount || 1240;
  if (starsEl) starsEl.textContent = '★'.repeat(Math.round(ratingVal)) + '☆'.repeat(5 - Math.round(ratingVal));
  if (reviewsCountEl) reviewsCountEl.textContent = `${ratingVal} (${countVal.toLocaleString()} verified reviews)`;

  // Render Format & Size Pickers
  renderPDPSelectors();

  // Render Fragrantica Stats & Accord Widget
  renderFragranticaStats(p);

  // Render Accordion contents
  renderPDPAccordions(p);
}

function updatePDPPriceDisplay() {
  const p = PDP_STATE.product;
  const priceEl = document.getElementById('fitlo-pdp-price');
  const regEl = document.getElementById('fitlo-pdp-regular-price');
  const ctaBtn = document.getElementById('fitlo-pdp-add-btn');

  if (p.priceOnRequest && PDP_STATE.format !== 'decant') {
    if (priceEl) priceEl.textContent = 'Price on Request';
    if (regEl) regEl.style.display = 'none';
    if (ctaBtn) {
      ctaBtn.textContent = 'Inquire / Notify Me';
      ctaBtn.onclick = () => window.location.href = 'https://wa.me/8801711000001?text=Inquiry%20for%20' + encodeURIComponent(p.name);
    }
    return;
  }

  const priceFormatted = formatBdt(PDP_STATE.calculatedPrice);
  if (priceEl) priceEl.textContent = priceFormatted;

  if (regEl) {
    if (PDP_STATE.regularPrice && PDP_STATE.regularPrice > PDP_STATE.calculatedPrice) {
      regEl.textContent = formatBdt(PDP_STATE.regularPrice);
      regEl.style.display = 'inline-block';
    } else {
      regEl.style.display = 'none';
    }
  }

  if (ctaBtn) {
    ctaBtn.innerHTML = `Add to Bag — ${priceFormatted}`;
    ctaBtn.onclick = handlePDPAddToBag;
  }
}

function renderPDPSelectors() {
  const container = document.getElementById('fitlo-pdp-selectors');
  if (!container) return;

  const p = PDP_STATE.product;

  if (p.range === 'curated') {
    // Curated: Format Toggle (Decant, Full Bottle, Tester, Miniature) + Sizes
    let formatPillsHtml = '';
    const hasDecants = p.decantPrices !== null && p.decantPrices !== undefined;
    const hasTester = p.hasTester;

    formatPillsHtml += `<button class="fitlo-choice-pill ${PDP_STATE.format === 'bottle' ? 'is-active' : ''}" type="button" onclick="window.selectFitloFormat('bottle')">Full Bottle</button>`;
    if (hasDecants) {
      formatPillsHtml += `<button class="fitlo-choice-pill ${PDP_STATE.format === 'decant' ? 'is-active' : ''}" type="button" onclick="window.selectFitloFormat('decant')">Decant Atomizer</button>`;
    }
    if (hasTester) {
      formatPillsHtml += `<button class="fitlo-choice-pill ${PDP_STATE.format === 'tester' ? 'is-active' : ''}" type="button" onclick="window.selectFitloFormat('tester')">Tester Bottle</button>`;
    }

    let sizePillsHtml = '';
    if (PDP_STATE.format === 'decant') {
      sizePillsHtml = `
        <button class="fitlo-choice-pill ${PDP_STATE.size === '5ml' ? 'is-active' : ''}" type="button" onclick="window.selectFitloSize('5ml', ${p.decantPrices?.['5ml']})">5ml Glass Vial · ${formatBdt(p.decantPrices?.['5ml'])}</button>
        <button class="fitlo-choice-pill ${PDP_STATE.size === '10ml' ? 'is-active' : ''}" type="button" onclick="window.selectFitloSize('10ml', ${p.decantPrices?.['10ml']})">10ml Pocket Spray · ${formatBdt(p.decantPrices?.['10ml'])}</button>
      `;
    } else {
      sizePillsHtml = `
        <button class="fitlo-choice-pill is-active" type="button">${escapeHtml(p.size || '100ML')} Sealed Box · ${formatBdt(p.sellPriceBdt)}</button>
      `;
    }

    container.innerHTML = `
      <div class="fitlo-selector-block">
        <label class="fitlo-selector-label">Format Selection</label>
        <div class="fitlo-pills-row">${formatPillsHtml}</div>
      </div>
      <div class="fitlo-selector-block">
        <label class="fitlo-selector-label">Dispenser / Bottle Volume</label>
        <div class="fitlo-pills-row">${sizePillsHtml}</div>
      </div>
    `;
  } else if (p.range === 'expressions') {
    // Expressions: 6ml, 30ml, 50ml, 100ml + Wholesale Inquiry
    const sizes = ['6ml', '30ml', '50ml', '100ml'];
    const sizePillsHtml = sizes.map(s => {
      const price = p.sellPrices?.[s] || 0;
      return `<button class="fitlo-choice-pill ${PDP_STATE.size === s ? 'is-active' : ''}" type="button" onclick="window.selectFitloSize('${s}', ${price})">${s} · ${formatBdt(price)}</button>`;
    }).join('');

    container.innerHTML = `
      <div class="fitlo-selector-block">
        <label class="fitlo-selector-label">Concentration Size (30% Pure Oil Extrait)</label>
        <div class="fitlo-pills-row">${sizePillsHtml}</div>
      </div>
      <button class="fitlo-search-accords-btn" type="button" style="margin-top:4px" onclick="window.openWholesaleModal()">
        📦 Bulk / 1kg Wholesale Quote Inquiry
      </button>
    `;
  } else if (p.range === 'atelier') {
    // Atelier: 6ml, 30ml, 50ml, 100ml + Custom Blending Module
    const sizes = ['6ml', '30ml', '50ml', '100ml'];
    const sizePillsHtml = sizes.map(s => {
      const price = p.sellPrices?.[s] || 0;
      return `<button class="fitlo-choice-pill ${PDP_STATE.size === s ? 'is-active' : ''}" type="button" onclick="window.selectFitloSize('${s}', ${price})">${s} · ${formatBdt(price)}</button>`;
    }).join('');

    // Custom blend options (select up to 3 atelier notes)
    const blendNotes = CATALOG_DATA.atelier.slice(0, 16);
    const blendNotesHtml = blendNotes.map(n => {
      const isSel = EXPLORE_STATE.activeBlendOils.some(o => o.id === n.id);
      return `<button class="fitlo-blend-chip ${isSel ? 'is-selected' : ''}" type="button" onclick="window.toggleBlendOil('${n.id}')">+ ${escapeHtml(n.name)}</button>`;
    }).join('');

    container.innerHTML = `
      <div class="fitlo-selector-block">
        <label class="fitlo-selector-label">Artisanal Flacon Size (Cold Macerated Oil)</label>
        <div class="fitlo-pills-row">${sizePillsHtml}</div>
      </div>

      <div class="fitlo-blend-box">
        <h4 class="fitlo-blend-title">Bespoke Custom Formulation</h4>
        <p style="font-size:12px;margin:0;opacity:0.85">Combine this note with 1–2 other signature Atelier extracts for a personalized Dhaka-blended flacon (+৳ 250 laboratory fee):</p>
        <div class="fitlo-blend-notes">${blendNotesHtml}</div>
        <div id="fitlo-blend-status" style="font-size:12px;font-weight:600">
          ${EXPLORE_STATE.activeBlendOils.length > 0 ? `Selected: ${p.name} + ${EXPLORE_STATE.activeBlendOils.map(o => o.name).join(' + ')}` : 'Select 1–2 complementary notes above'}
        </div>
      </div>
    `;
  }
}

window.selectFitloFormat = function(fmt) {
  PDP_STATE.format = fmt;
  const p = PDP_STATE.product;
  if (fmt === 'decant') {
    PDP_STATE.size = '10ml';
    PDP_STATE.calculatedPrice = p.decantPrices?.['10ml'] || 0;
  } else {
    PDP_STATE.size = p.size || '100ML';
    PDP_STATE.calculatedPrice = p.sellPriceBdt;
  }
  renderPDPSelectors();
  updatePDPPriceDisplay();
};

window.selectFitloSize = function(size, price) {
  PDP_STATE.size = size;
  PDP_STATE.calculatedPrice = price;
  renderPDPSelectors();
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
  const oils = [p, ...EXPLORE_STATE.activeBlendOils];
  const size = PDP_STATE.size || '50ml';
  const totalCost = oils.reduce((sum, o) => sum + (o.sellPrices?.[size] || o.startingPrice || 1000), 0);
  const avgSell = Math.round(totalCost / oils.length);
  PDP_STATE.calculatedPrice = Math.round((avgSell + 250) / 50) * 50; // + ৳250 bespoke formulation fee, rounded to nearest ৳ 50

  renderPDPSelectors();
  updatePDPPriceDisplay();
};

window.openWholesaleModal = function() {
  const p = PDP_STATE.product;
  if (!p) return;
  const wholesaleQuote = Math.round(((p.costs?.['1kg'] || 8000) * 1.25) / 50) * 50;
  alert(`Nefertum B2B Wholesale Quote:\n\n${p.name} (1 Kilogram Pure Bulk Oil)\nWholesale Trade Price: ৳ ${wholesaleQuote.toLocaleString('en-IN')}\n\nOur Gulshan atelier team has logged your inquiry. WhatsApp us directly at +8801711000001 for dispatch.`);
};

function handlePDPAddToBag() {
  const p = PDP_STATE.product;
  if (!p) return;

  const isBlend = EXPLORE_STATE.activeBlendOils.length > 0;
  const blendTitle = isBlend
    ? `${p.name} Custom Blend (${[p.name, ...EXPLORE_STATE.activeBlendOils.map(o => o.name)].join(' · ')})`
    : p.name;

  const itemToAdd = {
    id: isBlend ? `${p.id}-blend` : p.id,
    name: blendTitle,
    range: p.range,
    formatKey: PDP_STATE.format,
    format: `${PDP_STATE.format === 'decant' ? 'Decant Atomizer' : 'Flacon'} (${PDP_STATE.size})`,
    sizeMl: parseInt(PDP_STATE.size) || 50,
    price: PDP_STATE.calculatedPrice,
    image: getFlaconImage(p)
  };

  if (window.NefertumStore?.addToBag) {
    window.NefertumStore.addToBag(itemToAdd);
  } else {
    alert(`Added ${itemToAdd.name} (${itemToAdd.format}) to your bag — ${formatBdt(itemToAdd.price)}`);
  }
}

// ============================================================================
// 5. FRAGRANTICA-STYLE SCENT STATS WIDGET
// ============================================================================
function renderFragranticaStats(product) {
  const stats = product.stats;
  if (!stats) return;

  // House badge
  const houseNameEl = document.getElementById('fitlo-house-name');
  const houseCrestEl = document.getElementById('fitlo-house-crest');
  if (houseNameEl) houseNameEl.textContent = product.range === 'expressions' ? product.inspiredBy : product.brand;
  if (houseCrestEl) houseCrestEl.textContent = (product.brand || 'N').charAt(0).toUpperCase();

  // Accord Bars
  const accordsStackEl = document.getElementById('fitlo-accords-stack');
  if (accordsStackEl && Array.isArray(stats.accords)) {
    accordsStackEl.innerHTML = stats.accords.map(a => `
      <div class="fitlo-accord-bar" style="width:${a.weight}%;background:${a.color};color:${a.textColor}" onclick="window.filterByAccord('${escapeHtml(a.name)}')">
        <span class="fitlo-accord-bar__label">${escapeHtml(a.name)}</span>
      </div>
    `).join('');
  }

  // Scent Metrics
  const m = stats.metrics || {};
  const longScoreEl = document.getElementById('fitlo-metric-long-fill');
  const longTextEl = document.getElementById('fitlo-metric-long-text');
  const sillScoreEl = document.getElementById('fitlo-metric-sill-fill');
  const sillTextEl = document.getElementById('fitlo-metric-sill-text');

  if (longScoreEl) longScoreEl.style.width = `${m.longevity?.score || 85}%`;
  if (longTextEl) longTextEl.textContent = m.longevity?.rating || 'Long Lasting (10–12 Hours)';
  if (sillScoreEl) sillScoreEl.style.width = `${m.sillage?.score || 82}%`;
  if (sillTextEl) sillTextEl.textContent = m.sillage?.rating || 'Strong Enveloping Aura';

  // Pyramid
  const topEl = document.getElementById('fitlo-pyr-top');
  const heartEl = document.getElementById('fitlo-pyr-heart');
  const baseEl = document.getElementById('fitlo-pyr-base');
  if (topEl) topEl.textContent = stats.pyramid?.top || 'Calabrian Bergamot, Pink Pepper';
  if (heartEl) heartEl.textContent = stats.pyramid?.heart || 'Sacred Floral Core, Warm Resins';
  if (baseEl) baseEl.textContent = stats.pyramid?.base || 'Aged Woods, Noble Ambergris, Enduring Musks';
}

window.filterByAccord = function(accordName) {
  window.location.hash = `#/explore?accord=${encodeURIComponent(accordName)}`;
};

function renderPDPAccordions(product) {
  const notesContent = document.getElementById('fitlo-acc-notes-content');
  const perfContent = document.getElementById('fitlo-acc-perf-content');
  const authContent = document.getElementById('fitlo-acc-auth-content');

  if (notesContent) {
    notesContent.innerHTML = `
      <p><strong>Top Notes:</strong> ${escapeHtml(product.stats?.pyramid?.top || 'Citrus sparkle, fresh spices')}</p>
      <p><strong>Heart Notes:</strong> ${escapeHtml(product.stats?.pyramid?.heart || 'Precious resins, botanical oils')}</p>
      <p><strong>Base Notes:</strong> ${escapeHtml(product.stats?.pyramid?.base || 'Aged woods, enduring musks')}</p>
    `;
  }

  if (perfContent) {
    perfContent.innerHTML = `
      <p><strong>Longevity:</strong> ${escapeHtml(product.stats?.metrics?.longevity?.rating || '12+ Hours on Skin')}</p>
      <p><strong>Sillage:</strong> ${escapeHtml(product.stats?.metrics?.sillage?.rating || 'Room Filling Trailing Cloud')}</p>
      <p><strong>Best Season & Occasion:</strong> ${escapeHtml(product.stats?.metrics?.season || 'Subtropical Resilient / Versatile')}</p>
    `;
  }

  if (authContent) {
    authContent.innerHTML = `
      <p>Every bottle is batch-coded, verified, and shipped inside our signature wax-sealed presentation box.</p>
      <p><strong>Dhaka Metro Dispatch:</strong> ৳80 flat delivery inside 24–48 hours.</p>
      <p><strong>Nationwide Bangladesh:</strong> ৳150 flat delivery inside 48–72 hours.</p>
      <p><strong>Complimentary Delivery:</strong> Orders ৳ 5,000+ enjoy zero delivery charge.</p>
    `;
  }
}

// ============================================================================
// 6. EVENT LISTENERS & FILTER DRAWER
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
  initCatalogData();
  loadWishlist();

  // Route listener
  window.addEventListener('hashchange', handleRoute);
  handleRoute();

  // Search input listeners
  const searchInput = document.getElementById('fitlo-search-input');
  const clearBtn = document.getElementById('fitlo-search-clear');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      EXPLORE_STATE.searchQuery = e.target.value;
      EXPLORE_STATE.page = 1;
      if (clearBtn) clearBtn.classList.toggle('is-visible', !!e.target.value);
      renderExploreView();
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      EXPLORE_STATE.searchQuery = '';
      clearBtn.classList.remove('is-visible');
      EXPLORE_STATE.page = 1;
      renderExploreView();
    });
  }

  // Gender pills
  document.querySelectorAll('.fitlo-gender-pill').forEach(btn => {
    btn.addEventListener('click', e => {
      document.querySelectorAll('.fitlo-gender-pill').forEach(b => b.classList.remove('is-active'));
      e.currentTarget.classList.add('is-active');
      EXPLORE_STATE.gender = e.currentTarget.getAttribute('data-gender') || 'all';
      EXPLORE_STATE.page = 1;
      renderExploreView();
    });
  });

  // Range pills
  document.querySelectorAll('.fitlo-range-tab').forEach(btn => {
    btn.addEventListener('click', e => {
      EXPLORE_STATE.range = e.currentTarget.getAttribute('data-range') || 'all';
      EXPLORE_STATE.page = 1;
      renderExploreView();
    });
  });

  // Sort dropdown
  const sortSelect = document.getElementById('fitlo-sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', e => {
      EXPLORE_STATE.sort = e.target.value;
      EXPLORE_STATE.page = 1;
      renderExploreView();
    });
  }

  // Load more button
  const loadBtn = document.getElementById('fitlo-load-btn');
  if (loadBtn) {
    loadBtn.addEventListener('click', () => {
      EXPLORE_STATE.page++;
      renderExploreView();
    });
  }

  // Filter drawer toggle
  const filterOpenBtn = document.getElementById('fitlo-btn-open-filter');
  const filterCloseBtn = document.getElementById('fitlo-filter-close');
  const filterDrawer = document.getElementById('fitlo-filter-drawer');
  const filterBackdrop = document.getElementById('fitlo-filter-backdrop');

  function openFilterDrawer() {
    if (filterDrawer) filterDrawer.classList.add('is-open');
    if (filterBackdrop) filterBackdrop.style.display = 'block';
  }
  function closeFilterDrawer() {
    if (filterDrawer) filterDrawer.classList.remove('is-open');
    if (filterBackdrop) filterBackdrop.style.display = 'none';
  }

  if (filterOpenBtn) filterOpenBtn.addEventListener('click', openFilterDrawer);
  if (filterCloseBtn) filterCloseBtn.addEventListener('click', closeFilterDrawer);
  if (filterBackdrop) filterBackdrop.addEventListener('click', closeFilterDrawer);

  // Filter apply & reset
  document.getElementById('fitlo-filter-apply')?.addEventListener('click', () => {
    closeFilterDrawer();
    EXPLORE_STATE.page = 1;
    renderExploreView();
  });

  document.getElementById('fitlo-filter-reset')?.addEventListener('click', () => {
    EXPLORE_STATE.range = 'all';
    EXPLORE_STATE.gender = 'all';
    EXPLORE_STATE.originTier = 'all';
    EXPLORE_STATE.brand = 'all';
    EXPLORE_STATE.accord = 'all';
    EXPLORE_STATE.concentration = 'all';
    EXPLORE_STATE.availability = 'all';
    EXPLORE_STATE.searchQuery = '';
    EXPLORE_STATE.sort = 'featured';
    EXPLORE_STATE.page = 1;
    if (searchInput) searchInput.value = '';
    closeFilterDrawer();
    renderExploreView();
  });

  // Accordion triggers
  document.querySelectorAll('.fitlo-accordion-trigger').forEach(btn => {
    btn.addEventListener('click', e => {
      const item = e.currentTarget.closest('.fitlo-accordion-item');
      item.classList.toggle('is-open');
    });
  });

  // Theme toggle
  document.getElementById('fitlo-theme-toggle')?.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('nefertum:theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('nefertum:theme', 'dark');
    }
  });

  // Initial theme check
  if (localStorage.getItem('nefertum:theme') === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
});

window.toggleFitloWish = toggleWishlist;
