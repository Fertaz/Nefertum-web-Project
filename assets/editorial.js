// NEFERTUM — Editorial Storefront Interactive Controller
// Full live wiring to /api/* (Orders, Coupons, Reviews, Tracking, Auth, Concierge Chat)
// and real-time BroadcastChannel('nefertum-sync') bridge to the Operations Backend (/admin).

import { FRAGRANCES, FORMAT_OPTIONS } from './art.js';
import {
  SWATCH_FORMATS,
  formatBdt,
  predictDeliveryZone,
  isValidBangladeshPhone,
  buildStorefrontCatalog,
  filterCatalog,
  calculateBagTotals,
  computeFragranceMetrics,
  matchFragrances
} from './editorial-logic.js';
import { initEditorialMotion } from './editorial-motion.js';

const CATALOG = buildStorefrontCatalog(FRAGRANCES);

const DEFAULT_PATRON_REVIEWS = [
  {
    author: 'Navid Chowdhury',
    role: 'Verified Patron · Gulshan 2',
    text: 'Wore the 10ml Lotus Sacré decant across 34°C Dhaka meetings before committing to the 50ml flacon. Poised blue lotus and papyrus past midnight.'
  },
  {
    author: 'Farhan Kabir',
    role: 'Verified Patron · Banani',
    text: 'Smoked Agarwood 1984 carries true Sylhet resin depth without synthetic harshness. Two sprays lasted straight into the next afternoon.'
  },
  {
    author: 'Mehreen Alam',
    role: 'Atelier Commission · Dhanmondi',
    text: 'Ordered Rose of Thebes Custom Extrait for a winter wedding. Velvet Taif rose and incense smoke—every guest asked which house compounded it.'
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
  activeProductFormat: 'bottle'
};

let activeOverlay = null;
let lastFocusedElement = null;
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

function saveCart() {
  try {
    localStorage.setItem('nefertum:cart', JSON.stringify(STATE.cart));
  } catch (_) {}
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
    const fmt = item.formatKey || 'bottle';
    const formatLabel = item.format || `${item.sizeMl || 50}ml Flacon`;
    const existing = STATE.cart.find(c => c.id === item.id && c.formatKey === fmt && c.format === formatLabel);
    if (existing) {
      existing.qty = (existing.qty || 1) + (item.qty || 1);
    } else {
      STATE.cart.push({
        id: item.id,
        name: item.name,
        range: item.range || 'curated',
        formatKey: fmt,
        format: formatLabel,
        sizeMl: item.sizeMl || parseInt(item.format) || 50,
        concentration: item.concentration || (item.range === 'atelier' ? 'Pure Attar Oil' : 'Extrait de Parfum'),
        price: Number(item.price) || 0,
        photo: item.image || item.photo || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg',
        qty: item.qty || 1
      });
    }
    STATE.lastOrderReceipt = null;
    saveCart();
    updateBagHeaderCount();
    showToast(`Added ${item.name} (${formatLabel}) to your Scent Bag`);
  },
  openBag() {
    renderCartDrawer();
    openOverlay(document.getElementById('cart-drawer'));
  },
  showToast(msg) {
    showToast(msg);
  }
};

// ============================================================================
// OVERLAY & ACCESSIBILITY MANAGEMENT
// ============================================================================
function openOverlay(el) {
  if (!el) return;
  if (activeOverlay && activeOverlay !== el) {
    activeOverlay.classList.remove('is-open');
  }
  lastFocusedElement = document.activeElement;
  activeOverlay = el;
  el.classList.add('is-open');
  document.getElementById('global-backdrop')?.classList.add('is-open');
  document.body.style.overflow = 'hidden';

  setTimeout(() => {
    const firstFocus = el.querySelector('input, select, button, [href]');
    if (firstFocus && typeof firstFocus.focus === 'function') {
      firstFocus.focus();
    }
  }, 40);
}

function closeOverlays() {
  if (activeOverlay) {
    activeOverlay.classList.remove('is-open');
    activeOverlay = null;
  }
  document.querySelectorAll('.s-modal.is-open, .s-drawer.is-open, .s-mobile-drawer.is-open').forEach(node => {
    node.classList.remove('is-open');
  });
  document.getElementById('global-backdrop')?.classList.remove('is-open');
  document.getElementById('btn-open-mobile-nav')?.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    try { lastFocusedElement.focus(); } catch (_) {}
  }
}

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
  clone.src = imgSrc;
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
  const totals = calculateBagTotals(STATE.cart, { zone: STATE.deliveryZone, appliedCoupon: STATE.appliedCoupon });
  const countEl = document.getElementById('nav-bag-count');
  const bagBtn = document.getElementById('nav-bag-btn');
  if (countEl) countEl.textContent = String(totals.itemCount);
  if (bagBtn) bagBtn.setAttribute('aria-label', `Open shopping bag, ${totals.itemCount} items`);
  if (typeof window.updateNfBagBadge === 'function') {
    window.updateNfBagBadge();
  }
}

function addItemToBag(fragId, formatKey, triggerImgEl) {
  const frag = CATALOG.find(f => f.id === fragId) || FRAGRANCES[fragId];
  if (!frag) return;
  const fmt = formatKey || STATE.selectedFormatById[fragId] || 'bottle';
  const unitPrice = frag.prices?.[fmt] || frag.prices?.bottle || 2450;
  const formatLabel = frag.volumes?.[fmt] || (SWATCH_FORMATS.find(s => s.key === fmt)?.label || '50ml Flacon');

  const existing = STATE.cart.find(item => item.id === frag.id && item.formatKey === fmt);
  if (existing) {
    existing.qty += 1;
  } else {
    STATE.cart.push({
      id: frag.id,
      name: frag.name,
      formatKey: fmt,
      format: formatLabel,
      concentration: frag.concentration,
      price: unitPrice,
      photo: frag.photo || CATALOG.find(c => c.id === frag.id)?.photo || '/src/assets/images/nefertum_flacon_lotus_1795070135671.jpg',
      qty: 1
    });
  }

  STATE.lastOrderReceipt = null;
  saveCart();
  updateBagHeaderCount();
  animateBottleToBag(triggerImgEl, frag.photo);
  showToast(`Added ${frag.name} (${formatLabel}) to your Scent Bag`);
}

function renderCatalog() {
  const track = document.getElementById('products-track');
  const countLabel = document.getElementById('catalog-count-label');
  if (!track) return;

  const filtered = filterCatalog(CATALOG, {
    range: STATE.rangeFilter,
    family: STATE.familyFilter
  });

  if (countLabel) {
    countLabel.textContent = `${filtered.length} ${filtered.length === 1 ? 'creation' : 'creations'}`;
  }

  if (!filtered.length) {
    track.innerHTML = `
      <div class="s-empty-state">
        <p style="margin:0 0 12px;font-size:16px;font-weight:600">No fragrances match this filter combination.</p>
        <button class="s-btn s-btn--ink" type="button" id="btn-reset-filters">Reset Filters</button>
      </div>
    `;
    document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
      STATE.rangeFilter = 'all';
      STATE.familyFilter = 'all';
      document.querySelectorAll('[data-range-filter]').forEach(b => {
        const active = b.dataset.rangeFilter === 'all';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      const sel = document.getElementById('family-filter-select');
      if (sel) sel.value = 'all';
      renderCatalog();
    });
    return;
  }

  track.innerHTML = filtered.map(frag => {
    const activeFmt = STATE.selectedFormatById[frag.id] || 'bottle';
    const currentPrice = frag.prices?.[activeFmt] || frag.prices?.bottle || 2450;
    const activeSwatchObj = SWATCH_FORMATS.find(s => s.key === activeFmt) || SWATCH_FORMATS[0];
    const fallbackSvg = `assets/art/${frag.id}.svg`;

    const swatchesHtml = SWATCH_FORMATS.map(sw => {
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

    return `
      <article class="s-card" role="listitem" data-card-id="${escapeHtml(frag.id)}">
        <button type="button" class="s-card__media" data-open-pdp="${escapeHtml(frag.id)}" aria-label="View scent pyramid for ${escapeHtml(frag.name)}">
          <span class="s-card__tag">${escapeHtml(frag.badge)}</span>
          <img
            src="${escapeHtml(frag.photo)}"
            alt="${escapeHtml(frag.name)} — ${escapeHtml(frag.accord)}"
            loading="lazy"
            referrerpolicy="no-referrer"
            onerror="this.onerror=null;this.src='${escapeHtml(fallbackSvg)}';"
          />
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
            <span class="s-card__prov-pill s-card__prov-pill--gold">Gulshan Maceration</span>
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

  updateCarouselProgress();
}

function updateCarouselProgress() {
  const track = document.getElementById('products-track');
  const bar = document.getElementById('carousel-progress-bar');
  const prevBtn = document.getElementById('btn-carousel-prev');
  const nextBtn = document.getElementById('btn-carousel-next');
  if (!track || !bar) return;

  if (STATE.isGridView) {
    bar.style.width = '100%';
    bar.style.transform = 'translateX(0)';
    return;
  }

  const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
  const ratio = Math.min(1, Math.max(0, track.scrollLeft / maxScroll));
  const thumbPct = Math.max(18, Math.min(100, (track.clientWidth / Math.max(track.clientWidth, track.scrollWidth)) * 100));
  bar.style.width = `${thumbPct}%`;
  bar.style.transform = `translateX(${ratio * ((100 - thumbPct) / thumbPct) * 100}%)`;

  if (prevBtn) prevBtn.disabled = track.scrollLeft <= 8;
  if (nextBtn) nextBtn.disabled = track.scrollLeft >= maxScroll - 8;
}

// ============================================================================
// CART & BANGLADESH CHECKOUT DRAWER
// ============================================================================
function renderCartDrawer() {
  const body = document.getElementById('cart-drawer-body');
  if (!body) return;

  if (STATE.lastOrderReceipt) {
    const ord = STATE.lastOrderReceipt;
    const invoiceUrl = `/api/orders/${encodeURIComponent(ord.orderId)}/invoice?phone=${encodeURIComponent(ord.phone)}`;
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
    document.getElementById('btn-receipt-track')?.addEventListener('click', () => {
      const idIn = document.getElementById('track-order-id');
      const phIn = document.getElementById('track-order-phone');
      if (idIn) idIn.value = ord.orderId;
      if (phIn) phIn.value = ord.phone;
      openOverlay(document.getElementById('modal-track'));
      document.getElementById('track-order-form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    });
    document.getElementById('btn-receipt-continue')?.addEventListener('click', () => {
      STATE.lastOrderReceipt = null;
      closeOverlays();
    });
    return;
  }

  if (!STATE.cart.length) {
    body.innerHTML = `
      <div style="padding:36px 16px;text-align:center">
        <p style="font-family:var(--serif);font-style:italic;font-size:26px;margin:0 0 8px">Your Scent Bag is empty</p>
        <p style="font-size:14px;color:var(--muted);margin:0 0 22px">Explore our 30% Extraits, In-House Dhaka Atelier custom blends, or 2ml–10ml travel decants.</p>
        <button class="s-btn s-btn--ink" type="button" id="btn-empty-browse">Browse Fragrances</button>
      </div>
    `;
    document.getElementById('btn-empty-browse')?.addEventListener('click', () => {
      closeOverlays();
      document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
    });
    return;
  }

  const totals = calculateBagTotals(STATE.cart, { zone: STATE.deliveryZone, appliedCoupon: STATE.appliedCoupon });
  const savedName = STATE.currentUser?.name || '';
  const savedPhone = STATE.currentUser?.phone || '';
  const savedAddr = STATE.deliveryZone === 'outside_dhaka'
    ? (STATE.currentUser?.addresses?.outsideDhaka?.detail || '')
    : (STATE.currentUser?.addresses?.insideDhaka?.detail || '');
  const savedCity = STATE.deliveryZone === 'outside_dhaka'
    ? (STATE.currentUser?.addresses?.outsideDhaka?.city || '')
    : (STATE.currentUser?.addresses?.insideDhaka?.city || '');

  const itemsHtml = STATE.cart.map((item, idx) => `
    <div class="s-bag-item">
      <img src="${escapeHtml(item.photo)}" alt="${escapeHtml(item.name)}" referrerpolicy="no-referrer" />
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
      ${totals.freeShippingRemaining === 0
        ? '<strong style="color:var(--moss)">Complimentary Nationwide Shipping Unlocked (৳0)</strong>'
        : `Add <strong class="s-mono">${formatBdt(totals.freeShippingRemaining)}</strong> more for complimentary delivery anywhere in Bangladesh.`}
      <div class="s-shipping-bar__track"><div class="s-shipping-bar__fill" style="width:${totals.freeShippingPct}%"></div></div>
    </div>

    <div class="s-bag-list">${itemsHtml}</div>

    <div class="s-form-group">
      <label for="bag-promo-input">Atelier Promo Code (try DECANT8 for 8% off ৳3,499+)</label>
      <div class="s-promo-row">
        <input class="s-input s-mono" id="bag-promo-input" type="text" placeholder="DECANT8" value="${escapeHtml(STATE.appliedCoupon?.code || '')}" />
        <button class="s-btn s-btn--ghost" type="button" id="btn-apply-promo" style="height:42px;padding:0 18px">Apply</button>
      </div>
      ${STATE.couponMessage ? `<div style="font-size:12px;color:${STATE.appliedCoupon ? 'var(--moss)' : 'var(--danger)'}">${escapeHtml(STATE.couponMessage)}</div>` : ''}
    </div>

    <label style="display:flex;align-items:center;gap:10px;font-size:13.5px;cursor:pointer">
      <input type="checkbox" id="bag-gift-wrap" ${STATE.giftWrap ? 'checked' : ''} style="accent-color:var(--ink)" />
      <span>Complimentary Atelier Wax-Sealed Gift Wrap (৳0)</span>
    </label>
    ${STATE.giftWrap ? `
      <div class="s-form-group">
        <label for="bag-gift-note">Handwritten Card Note (optional)</label>
        <input class="s-input" id="bag-gift-note" type="text" maxlength="200" placeholder="For an unforgettable evening…" value="${escapeHtml(STATE.giftNote)}" />
      </div>
    ` : ''}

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
          <span>Inside Dhaka (<span class="s-mono">৳80</span>)</span>
        </label>
        <label class="s-radio-card">
          <input type="radio" name="zone" value="outside_dhaka" ${STATE.deliveryZone === 'outside_dhaka' ? 'checked' : ''} />
          <span>Outside Dhaka (<span class="s-mono">৳150</span>)</span>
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

      ${STATE.paymentMethod !== 'cod' ? `
        <div class="s-merchant-card" style="margin-top:10px;padding:12px;background:var(--sand,#e8e3d7);border:1px solid var(--line-strong,#c9c1b0);border-radius:8px;font-size:12.5px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <span style="font-weight:700;color:var(--ink,#17140f)">
              ${STATE.paymentMethod === 'bkash' ? 'bKash Merchant Gateway' : 'Nagad Merchant Gateway'}
            </span>
            <span class="s-mono" style="font-size:11px;padding:2px 6px;border-radius:4px;background:var(--paper,#f4f1ea);color:var(--gold-text,#785904);font-weight:700;border:1px solid var(--line,#e2dccf)">
              Official Merchant
            </span>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;background:var(--paper,#f4f1ea);padding:8px 10px;border-radius:6px;border:1px solid var(--line,#e2dccf);margin-bottom:8px">
            <div>
              <div style="font-size:11px;color:var(--muted,#665f54);text-transform:uppercase;letter-spacing:0.04em">Merchant Recipient Number</div>
              <strong class="s-mono" id="merchant-wallet-num" style="font-size:14px;color:var(--ink,#17140f)">
                ${STATE.paymentMethod === 'bkash' ? '01711-000000' : '01811-000000'}
              </strong>
            </div>
            <button type="button" class="s-btn s-btn--outline" id="btn-copy-merchant-num" style="padding:4px 10px;font-size:11.5px;height:auto" onclick="window.copyMerchantNumber('${STATE.paymentMethod === 'bkash' ? '01711000000' : '01811000000'}')">
              Copy Number
            </button>
          </div>

          <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px">
            <div style="width:52px;height:52px;background:#fff;border:1px solid var(--line-strong,#c9c1b0);border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;flex-shrink:0" title="Scan to pay in app">
              <svg style="width:26px;height:26px;opacity:0.85"><use href="#i-mark"/></svg>
              <span style="font-size:8px;font-weight:700;letter-spacing:0.02em;color:var(--muted,#665f54)">PAY QR</span>
            </div>
            <ol style="margin:0;padding-left:16px;font-size:11.5px;color:var(--ink-soft,#3a342c);line-height:1.4">
              <li>Open ${STATE.paymentMethod === 'bkash' ? 'bKash' : 'Nagad'} app &amp; select <strong>Make Payment</strong></li>
              <li>Recipient: <strong>${STATE.paymentMethod === 'bkash' ? '01711-000000' : '01811-000000'}</strong> · Amt: <strong>${formatBdt(totals.finalTotal)}</strong></li>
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
            <input class="s-input s-mono" id="chk-sender" type="tel" placeholder="01712345678" />
          </div>
          <div class="s-form-group">
            <label for="chk-trx">Transaction ID (TrxID)</label>
            <input class="s-input s-mono" id="chk-trx" type="text" placeholder="BK92A84X1" />
          </div>
        </div>
      ` : ''}

      <div class="s-totals">
        <div class="s-totals__row"><span>Items Subtotal</span><span class="s-mono">${formatBdt(totals.rawSubtotal)}</span></div>
        ${totals.couponDiscount > 0 ? `<div class="s-totals__row" style="color:var(--moss)"><span>Promo (${escapeHtml(STATE.appliedCoupon.code)})</span><span class="s-mono">−${formatBdt(totals.couponDiscount)}</span></div>` : ''}
        <div class="s-totals__row"><span>Courier Dispatch</span><span class="s-mono">${totals.deliveryCost === 0 ? '৳0 (Free)' : formatBdt(totals.deliveryCost)}</span></div>
        <div class="s-totals__row s-totals__grand"><span>Total BDT</span><span class="s-mono">${formatBdt(totals.finalTotal)}</span></div>
      </div>

      <div id="checkout-error-box" aria-live="polite"></div>
      <button class="s-btn s-btn--ink" type="submit" id="btn-place-order" style="width:100%">
        Confirm Order · ${formatBdt(totals.finalTotal)}
      </button>
    </form>
  `;

  // Wire cart controls
  body.querySelectorAll('[data-qty-inc]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.qtyInc);
      if (STATE.cart[i]) {
        STATE.cart[i].qty += 1;
        saveCart();
        updateBagHeaderCount();
        renderCartDrawer();
      }
    });
  });

  body.querySelectorAll('[data-qty-dec]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.qtyDec);
      if (STATE.cart[i]) {
        STATE.cart[i].qty -= 1;
        if (STATE.cart[i].qty <= 0) STATE.cart.splice(i, 1);
        saveCart();
        updateBagHeaderCount();
        renderCartDrawer();
      }
    });
  });

  body.querySelectorAll('[data-remove-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.removeItem);
      STATE.cart.splice(i, 1);
      saveCart();
      updateBagHeaderCount();
      renderCartDrawer();
    });
  });

  document.getElementById('btn-apply-promo')?.addEventListener('click', async () => {
    const code = document.getElementById('bag-promo-input')?.value.trim().toUpperCase();
    if (!code) {
      STATE.appliedCoupon = null;
      STATE.couponMessage = '';
      renderCartDrawer();
      return;
    }
    const rawSub = STATE.cart.reduce((s, i) => s + i.price * i.qty, 0);
    try {
      const res = await fetch(`/api/coupons/${encodeURIComponent(code)}?subtotal=${rawSub}`);
      const data = await res.json();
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
    renderCartDrawer();
  });

  document.getElementById('bag-gift-wrap')?.addEventListener('change', e => {
    STATE.giftWrap = e.target.checked;
    renderCartDrawer();
  });

  document.getElementById('bag-gift-note')?.addEventListener('input', e => {
    STATE.giftNote = e.target.value;
  });

  body.querySelectorAll('input[name="zone"]').forEach(r => {
    r.addEventListener('change', e => {
      STATE.deliveryZone = e.target.value;
      renderCartDrawer();
    });
  });

  body.querySelectorAll('input[name="pay"]').forEach(r => {
    r.addEventListener('change', e => {
      STATE.paymentMethod = e.target.value;
      renderCartDrawer();
    });
  });

  document.getElementById('chk-city')?.addEventListener('blur', e => {
    const predicted = predictDeliveryZone(e.target.value);
    if (predicted && predicted !== STATE.deliveryZone) {
      STATE.deliveryZone = predicted;
      renderCartDrawer();
    }
  });

  document.getElementById('bag-checkout-form')?.addEventListener('submit', async e => {
    e.preventDefault();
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

    const submitBtn = document.getElementById('btn-place-order');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Confirming order…';
    }

    const senderPhone = document.getElementById('chk-sender')?.value.trim() || '';
    const trxId = document.getElementById('chk-trx')?.value.trim().toUpperCase() || '';

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
            qty: i.qty
          }))
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (errBox) errBox.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(data.error || 'Could not place order')}</div>`;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = `Confirm Order · ${formatBdt(totals.finalTotal)}`;
        }
        return;
      }

      const placedOrder = data.order;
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
      STATE.lastOrderReceipt = placedOrder;
      saveCart();
      updateBagHeaderCount();
      renderCartDrawer();
      showToast(`Order ${placedOrder.orderId} confirmed!`);
    } catch (_) {
      if (errBox) errBox.innerHTML = '<div class="s-alert s-alert--error">Network error placing order. Please try again.</div>';
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = `Confirm Order · ${formatBdt(totals.finalTotal)}`;
      }
    }
  });
}

window.copyMerchantNumber = function(num) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(num).catch(() => {});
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
async function openProductModal(fragId) {
  if (!fragId) return;
  if (window.openNfPDP) {
    window.openNfPDP(fragId);
    return;
  }
  window.location.hash = `#/product/${encodeURIComponent(fragId)}`;
}

function updateProductModalReviews(reviewData) {
  const reviews = reviewData?.reviews || [];
  const avg = reviewData?.averageRating || '4.9';
  const totalReviews = reviewData?.totalReviews ?? reviews.length;

  const headerSpan = document.querySelector('.s-pdp-reviews .s-mono');
  if (headerSpan) {
    headerSpan.innerHTML = `★ ${escapeHtml(avg)} / 5 (${totalReviews} review${totalReviews === 1 ? '' : 's'})`;
  }

  const listEl = document.querySelector('.s-pdp-reviews .s-review-list');
  if (!listEl) return;

  if (!reviews.length) {
    listEl.innerHTML = '<p style="font-size:13.5px;color:var(--muted);margin:0">Be the first patron to record your scent impression for this flacon.</p>';
    return;
  }

  listEl.innerHTML = reviews.slice(0, 6).map(r => `
    <div class="s-review-row">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
        <strong>${escapeHtml(r.authorName || r.customerName || 'Atelier Patron')}</strong>
        <span class="s-mono" style="color:var(--gold-text);font-size:12px">${'★'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)))} ${r.rating}/5</span>
      </div>
      ${r.title ? `<div style="font-weight:600;margin-bottom:2px">${escapeHtml(r.title)}</div>` : ''}
      <p style="margin:0;color:var(--ink-soft)">${escapeHtml(r.comment || r.body || '')}</p>
    </div>
  `).join('');
}

function renderProductModalBody(frag, reviewData) {
  const container = document.getElementById('pdp-content');
  if (!container) return;

  const metrics = computeFragranceMetrics(frag);
  const activeFmt = STATE.activeProductFormat;
  const activePrice = frag.prices?.[activeFmt] || frag.prices?.bottle || 2450;
  const fallbackSvg = `assets/art/${frag.id}.svg`;

  const formatButtons = FORMAT_OPTIONS.map(opt => {
    const price = frag.prices?.[opt.id];
    if (!price) return '';
    return `
      <button type="button" class="s-format-btn ${opt.id === activeFmt ? 'is-active' : ''}" data-pdp-format="${opt.id}">
        <span class="s-format-btn__size">${escapeHtml(opt.size)}</span>
        <span class="s-format-btn__price">${formatBdt(price)}</span>
      </button>
    `;
  }).join('');

  const reviews = reviewData?.reviews || [];
  const avg = reviewData?.averageRating || '4.9';
  const totalReviews = reviewData?.totalReviews ?? reviews.length;

  const reviewsHtml = reviews.length
    ? reviews.slice(0, 6).map(r => `
        <div class="s-review-row">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
            <strong>${escapeHtml(r.authorName || r.customerName || 'Atelier Patron')}</strong>
            <span class="s-mono" style="color:var(--gold-text);font-size:12px">${'★'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)))} ${r.rating}/5</span>
          </div>
          ${r.title ? `<div style="font-weight:600;margin-bottom:2px">${escapeHtml(r.title)}</div>` : ''}
          <p style="margin:0;color:var(--ink-soft)">${escapeHtml(r.comment || r.body || '')}</p>
        </div>
      `).join('')
    : '<p style="font-size:13.5px;color:var(--muted);margin:0">Be the first patron to record your scent impression for this flacon.</p>';

  container.innerHTML = `
    <div class="s-pdp-grid">
      <div class="s-pdp-photo">
        <img id="pdp-img" src="${escapeHtml(frag.photo)}" alt="${escapeHtml(frag.name)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${escapeHtml(fallbackSvg)}';" />
      </div>

      <div>
        <p style="margin:0 0 10px;font-size:13px;color:var(--muted)">
          ${escapeHtml(frag.concentration)} · ${escapeHtml(frag.family)} · ${escapeHtml(frag.gender || 'Unisex')} · In Stock (Dhaka Reserve)
        </p>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:var(--ink-soft)">${escapeHtml(frag.desc)}</p>

        <div class="s-pyramid" aria-label="Scent pyramid">
          <div class="s-pyramid__tier s-pyramid__tier--top">
            <span class="s-pyramid__label">Top Notes · 0–15m Initial Awakening</span>
            <p class="s-pyramid__notes">${escapeHtml(frag.top)}</p>
          </div>
          <div class="s-pyramid__tier s-pyramid__tier--heart">
            <span class="s-pyramid__label">Heart Notes · 15m–4h Sacred Core</span>
            <p class="s-pyramid__notes">${escapeHtml(frag.heart)}</p>
          </div>
          <div class="s-pyramid__tier s-pyramid__tier--base">
            <span class="s-pyramid__label">Base Notes · 4–24h+ Noble Longevity</span>
            <p class="s-pyramid__notes">${escapeHtml(frag.base)}</p>
          </div>
        </div>

        <div class="s-meters">
          <div>
            <div class="s-meter-label"><span>Sillage Projection</span><span class="s-mono">${escapeHtml(metrics.sillageLabel)}</span></div>
            <div class="s-meter-track"><div class="s-meter-fill" style="width:${metrics.sillageScore}%"></div></div>
          </div>
          <div>
            <div class="s-meter-label"><span>Longevity Profile</span><span class="s-mono">${escapeHtml(metrics.longevityLabel)}</span></div>
            <div class="s-meter-track"><div class="s-meter-fill" style="width:${metrics.longevityScore}%"></div></div>
          </div>
        </div>

        <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:var(--muted)">Select Vessel Format (2ml – 50ml)</p>
        <div class="s-format-grid">${formatButtons}</div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px">
          <div>
            <div style="font-size:12px;color:var(--muted)">Selected Format</div>
            <div class="s-mono" style="font-size:22px;font-weight:700">${formatBdt(activePrice)}</div>
          </div>
          <button class="s-btn s-btn--ink" type="button" id="pdp-add-bag-btn">Add to Bag · ${formatBdt(activePrice)}</button>
        </div>
      </div>
    </div>

    <div class="s-pdp-reviews">
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px">
        <h3 style="margin:0;font-family:var(--display);font-size:18px">Patron Impressions</h3>
        <span class="s-mono" style="font-size:13px;color:var(--gold-text)">★ ${escapeHtml(avg)} / 5 (${totalReviews} reviews)</span>
      </div>
      <div class="s-review-list">${reviewsHtml}</div>

      <form id="pdp-review-form" style="display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:12px;background:var(--bg);border:1px solid var(--line)" novalidate>
        <strong style="font-size:14px">Share Your Impression</strong>
        <div class="s-grid-2">
          <div class="s-form-group">
            <label for="rev-author">Your Name</label>
            <input class="s-input" id="rev-author" type="text" required placeholder="Tasnim Rahman" value="${escapeHtml(STATE.currentUser?.name || '')}" />
          </div>
          <div class="s-form-group">
            <label for="rev-rating">Rating</label>
            <select class="s-input" id="rev-rating">
              <option value="5">5 / 5 — Exceptional</option>
              <option value="4">4 / 5 — Refined</option>
              <option value="3">3 / 5 — Balanced</option>
              <option value="2">2 / 5 — Subtle</option>
              <option value="1">1 / 5 — Not for me</option>
            </select>
          </div>
        </div>
        <div class="s-form-group">
          <label for="rev-title">Headline</label>
          <input class="s-input" id="rev-title" type="text" required placeholder="Effortless in Dhaka evening heat" />
        </div>
        <div class="s-form-group">
          <label for="rev-comment">Scent Notes &amp; Wear Experience</label>
          <textarea class="s-textarea" id="rev-comment" required placeholder="Describe the opening, drydown, and longevity…"></textarea>
        </div>
        <div id="rev-feedback" aria-live="polite"></div>
        <button class="s-btn s-btn--ink" type="submit" style="align-self:flex-start;height:40px;padding:0 20px">Submit Review</button>
      </form>
    </div>
  `;

  container.querySelectorAll('[data-pdp-format]').forEach(btn => {
    btn.addEventListener('click', () => {
      STATE.activeProductFormat = btn.dataset.pdpFormat;
      STATE.selectedFormatById[frag.id] = STATE.activeProductFormat;
      renderProductModalBody(frag, reviewData);
    });
  });

  document.getElementById('pdp-add-bag-btn')?.addEventListener('click', () => {
    addItemToBag(frag.id, STATE.activeProductFormat, document.getElementById('pdp-img'));
    closeOverlays();
  });

  document.getElementById('pdp-review-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fb = document.getElementById('rev-feedback');
    const authorName = document.getElementById('rev-author')?.value.trim();
    const rating = Number(document.getElementById('rev-rating')?.value || 5);
    const title = document.getElementById('rev-title')?.value.trim();
    const comment = document.getElementById('rev-comment')?.value.trim();

    if (!authorName || !comment) {
      if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Please enter your name and review comment.</div>';
      return;
    }

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: frag.id,
          authorName,
          rating,
          title,
          comment,
          format: frag.volumes?.[STATE.activeProductFormat] || '50ml Flacon'
        })
      });
      const out = await res.json();
      if (!res.ok) {
        if (fb) fb.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(out.error || 'Unable to submit review')}</div>`;
        return;
      }
      showToast('Thank you — your impression has been recorded.');
      renderProductModalBody(frag, out.summary);
    } catch (_) {
      if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Network error submitting review.</div>';
    }
  });
}

// ============================================================================
// 3-QUESTION SCENT RITUAL MATCHER
// ============================================================================
function renderRitualModal() {
  const body = document.getElementById('ritual-body');
  if (!body) return;
  const r = STATE.ritualState;

  if (r.showResults) {
    const matches = matchFragrances(CATALOG, r);
    body.innerHTML = `
      <p style="margin:0 0 14px;font-size:14px;color:var(--muted)">Curated for your olfactory profile (${escapeHtml(r.vibe)} · ${escapeHtml(r.occasion)}):</p>
      <div style="display:flex;flex-direction:column;gap:14px">
        ${matches.map(m => `
          <div style="display:grid;grid-template-columns:86px 1fr;gap:14px;padding:14px;border-radius:14px;background:var(--bg);border:1px solid var(--line);align-items:center">
            <img src="${escapeHtml(m.fragrance.photo)}" alt="${escapeHtml(m.fragrance.name)}" style="width:86px;height:106px;object-fit:cover;border-radius:10px" referrerpolicy="no-referrer" />
            <div>
              <div style="font-size:12px;color:var(--gold-text);font-family:var(--mono)">${escapeHtml(m.fragrance.badge)}</div>
              <strong style="font-size:16px;display:block;margin:2px 0 4px">${escapeHtml(m.fragrance.name)}</strong>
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
// PATRON AUTH, ORDERS & LIVE CONCIERGE CHAT
// ============================================================================
async function fetchCurrentUser() {
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      STATE.currentUser = data.user;
      try { localStorage.setItem('nefertum:has_session', '1'); } catch (_) {}
    } else {
      STATE.currentUser = null;
      try { localStorage.removeItem('nefertum:has_session'); } catch (_) {}
    }
  } catch (_) {
    STATE.currentUser = null;
  }
}

async function renderAuthModal() {
  const body = document.getElementById('auth-modal-body');
  if (!body) return;

  if (!STATE.currentUser) {
    const isReg = STATE.authTab === 'register';
    body.innerHTML = `
      <div class="s-tabs" style="margin-bottom:16px">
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
        <button class="s-btn s-btn--ink" type="submit" style="width:100%">${isReg ? 'Create Patron Account' : 'Sign In'}</button>
      </form>
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px">
        <button type="button" class="s-head-link" id="btn-demo-patron">Fill Demo Patron</button>
        <a href="/admin" style="color:var(--lapis);font-weight:600;text-decoration:none">Staff / Admin Login ↗</a>
      </div>
    `;

    document.getElementById('auth-tab-login')?.addEventListener('click', () => { STATE.authTab = 'login'; renderAuthModal(); });
    document.getElementById('auth-tab-reg')?.addEventListener('click', () => { STATE.authTab = 'register'; renderAuthModal(); });
    document.getElementById('btn-demo-patron')?.addEventListener('click', () => {
      STATE.authTab = 'login';
      renderAuthModal();
      const em = document.getElementById('auth-email');
      const pw = document.getElementById('auth-pass');
      if (em) em.value = 'customer@nefertum.com.bd';
      if (pw) pw.value = 'Customer@2026';
    });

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
        const data = await res.json();
        if (!res.ok) {
          if (fb) fb.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(data.error || 'Authentication failed')}</div>`;
          return;
        }
        STATE.currentUser = data.user;
        try { localStorage.setItem('nefertum:has_session', '1'); } catch (_) {}
        showToast(`Welcome, ${STATE.currentUser.name}`);
        renderAuthModal();
      } catch (_) {
        if (fb) fb.innerHTML = '<div class="s-alert s-alert--error">Network error signing in.</div>';
      }
    });
    return;
  }

  // Authenticated Patron Portal
  body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px">
      <div>
        <strong style="font-size:16px">${escapeHtml(STATE.currentUser.name)}</strong>
        <div style="font-size:12.5px;color:var(--muted)">${escapeHtml(STATE.currentUser.email)} · ${escapeHtml((STATE.currentUser.role || 'customer').toUpperCase())}</div>
      </div>
      <button type="button" class="s-btn s-btn--ghost" id="btn-patron-logout" style="height:36px;padding:0 14px;font-size:12.5px">Sign Out</button>
    </div>

    <div class="s-tabs" style="margin-bottom:16px">
      <button type="button" class="s-tab ${STATE.accountTab === 'orders' ? 'is-active' : ''}" id="acc-tab-orders">My Orders</button>
      <button type="button" class="s-tab ${STATE.accountTab === 'chat' ? 'is-active' : ''}" id="acc-tab-chat">Atelier Concierge</button>
    </div>

    <div id="account-portal-pane"><p style="color:var(--muted);font-size:13.5px">Loading…</p></div>
  `;

  document.getElementById('acc-tab-orders')?.addEventListener('click', () => { STATE.accountTab = 'orders'; renderAuthModal(); });
  document.getElementById('acc-tab-chat')?.addEventListener('click', () => { STATE.accountTab = 'chat'; renderAuthModal(); });
  document.getElementById('btn-patron-logout')?.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    STATE.currentUser = null;
    showToast('Signed out of your patron account');
    renderAuthModal();
  });

  const pane = document.getElementById('account-portal-pane');
  if (STATE.accountTab === 'orders') {
    try {
      const res = await fetch('/api/orders');
      const data = await res.json();
      const orders = data.orders || [];
      if (!orders.length) {
        pane.innerHTML = '<p style="font-size:13.5px;color:var(--muted)">You have no orders recorded yet.</p>';
      } else {
        pane.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px">
          ${orders.slice(0, 8).map(o => `
            <div style="padding:12px 14px;border-radius:12px;background:var(--bg);border:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:12px">
              <div>
                <strong class="s-mono">${escapeHtml(o.orderId)}</strong>
                <div style="font-size:12px;color:var(--muted)">${escapeHtml((o.status || 'pending').toUpperCase())} · ${escapeHtml(o.city)}</div>
              </div>
              <div style="text-align:right">
                <div class="s-mono" style="font-weight:700">${formatBdt(o.finalTotal)}</div>
                <a href="/api/orders/${encodeURIComponent(o.orderId)}/invoice" target="_blank" rel="noopener" style="font-size:12px;color:var(--gold-text)">Invoice ↗</a>
              </div>
            </div>
          `).join('')}
        </div>`;
      }
    } catch (_) {
      pane.innerHTML = '<p style="color:var(--danger);font-size:13px">Could not load order history.</p>';
    }
  } else {
    // Live Concierge Chat wired to /api/chat (syncs with /admin Messages view)
    try {
      const res = await fetch('/api/chat');
      const data = await res.json();
      const msgs = data.messages || [];
      pane.innerHTML = `
        <div id="concierge-thread" style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;background:var(--bg);border:1px solid var(--line);margin-bottom:12px">
          ${msgs.length ? msgs.map(m => `
            <div style="align-self:${m.senderRole === 'customer' ? 'flex-end' : 'flex-start'};max-width:84%;padding:8px 12px;border-radius:12px;background:${m.senderRole === 'customer' ? 'var(--ink)' : 'var(--surface)'};color:${m.senderRole === 'customer' ? 'var(--surface)' : 'var(--ink)'};border:1px solid var(--line);font-size:13px">
              <div style="font-size:11px;opacity:0.7;margin-bottom:2px">${escapeHtml(m.senderName)}</div>
              <div>${escapeHtml(m.message)}</div>
            </div>
          `).join('') : '<p style="margin:0;font-size:13px;color:var(--muted)">Ask our Dhaka fragrance specialists about scent longevity, decants, or custom batch engraving.</p>'}
        </div>
        <form id="concierge-send-form" style="display:flex;gap:8px">
          <input class="s-input" id="concierge-msg-input" type="text" placeholder="Write to our Gulshan concierge…" required />
          <button class="s-btn s-btn--ink" type="submit" style="height:42px;padding:0 18px">Send</button>
        </form>
      `;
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
      pane.innerHTML = '<p style="color:var(--danger);font-size:13px">Could not load concierge messages.</p>';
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
  if (!track) return;
  const doubled = [...DEFAULT_PATRON_REVIEWS, ...DEFAULT_PATRON_REVIEWS];
  track.innerHTML = doubled.map((r, i) => `
    <li class="s-review-card" ${i >= DEFAULT_PATRON_REVIEWS.length ? 'aria-hidden="true"' : ''}>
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
}

let UNIFIED_CATALOG = [];
let UNIFIED_CATALOG_PROMISE = null;

async function loadUnifiedCatalog() {
  if (UNIFIED_CATALOG.length) return UNIFIED_CATALOG;
  if (UNIFIED_CATALOG_PROMISE) return UNIFIED_CATALOG_PROMISE;

  UNIFIED_CATALOG_PROMISE = (async () => {
    try {
      const res = await fetch('/api/catalog?limit=3000');
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.items) && data.items.length) {
          UNIFIED_CATALOG = data.items;
          return UNIFIED_CATALOG;
        }
      }
    } catch (_) {}

    try {
      const res = await fetch('./assets/publicCatalog.json');
      if (res.ok) {
        const data = await res.json();
        UNIFIED_CATALOG = [
          ...(data.atelier || []),
          ...(data.expressions || []),
          ...(data.curated || [])
        ];
        return UNIFIED_CATALOG;
      }
    } catch (_) {}

    return UNIFIED_CATALOG;
  })();

  return UNIFIED_CATALOG_PROMISE;
}

function initHeaderSearch() {
  const input = document.getElementById('header-search-input');
  const results = document.getElementById('header-search-results');
  if (!input || !results) return;

  // Preload unified catalog in background so search is instant
  loadUnifiedCatalog();

  function updateSearch() {
    const q = input.value.trim();
    if (!q) {
      results.classList.remove('is-open');
      results.innerHTML = '';
      return;
    }

    const term = q.toLowerCase();
    const spotlightMatches = filterCatalog(CATALOG, { query: q }).slice(0, 6);
    const matchedIds = new Set(spotlightMatches.map(m => m.id));

    const catalogMatches = [];
    if (UNIFIED_CATALOG.length) {
      for (const item of UNIFIED_CATALOG) {
        if (matchedIds.has(item.id)) continue;
        const nameMatch = (item.name || '').toLowerCase().includes(term);
        const brandMatch = (item.brand || '').toLowerCase().includes(term);
        const familyMatch = (item.family || '').toLowerCase().includes(term);
        const accordMatch = (item.stats?.accords || []).some(a => (a.name || '').toLowerCase().includes(term));
        const inspiredMatch = (item.inspiredBy || '').toLowerCase().includes(term);

        if (nameMatch || brandMatch || familyMatch || accordMatch || inspiredMatch) {
          catalogMatches.push(item);
          if (spotlightMatches.length + catalogMatches.length >= 8) break;
        }
      }
    }

    if (!spotlightMatches.length && !catalogMatches.length) {
      results.innerHTML = `
        <div style="padding:14px;font-size:13px;color:var(--muted);text-align:center">
          No flacons found for "${escapeHtml(q)}".
          <div style="margin-top:8px">
            <a href="#/explore?search=${encodeURIComponent(q)}" style="color:var(--gold-text);font-weight:600;text-decoration:none">
              Search all 2,078 flacons in Explore Catalog →
            </a>
          </div>
        </div>
      `;
    } else {
      const spotlightHtml = spotlightMatches.map(m => `
        <button type="button" class="s-search-item" data-search-pick="${escapeHtml(m.id)}" role="option">
          <img src="${escapeHtml(m.photo)}" alt="" referrerpolicy="no-referrer" />
          <div class="s-search-item__info">
            <div class="s-search-item__title">${escapeHtml(m.name)}</div>
            <div class="s-search-item__sub">${escapeHtml(m.family)} · ${escapeHtml(m.accord)}</div>
          </div>
          <span class="s-search-item__price">${formatBdt(m.prices.bottle)}</span>
        </button>
      `).join('');

      const catalogHtml = catalogMatches.map(c => {
        const photo = c.range === 'atelier'
          ? '/src/assets/images/nefertum_flacon_rose_1795070135027.jpg'
          : (c.range === 'expressions'
            ? '/src/assets/images/nefertum_flacon_lotus_1795070135671.jpg'
            : '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg');
        const familyText = c.family || (c.stats?.accords?.[0]?.name ? c.stats.accords[0].name.replace(/(?:^|\s)\b\w/g, ch=>ch.toUpperCase()) : 'Extrait');
        const price = c.sellPriceBdt || c.startingPrice || 1200;
        return `
          <button type="button" class="s-search-item" data-search-catalog="${escapeHtml(c.id)}" role="option">
            <img src="${escapeHtml(photo)}" alt="" referrerpolicy="no-referrer" />
            <div class="s-search-item__info">
              <div class="s-search-item__title">${escapeHtml(c.name)}</div>
              <div class="s-search-item__sub">${escapeHtml(c.brand || 'Nefertum')} · ${escapeHtml(familyText)}</div>
            </div>
            <span class="s-search-item__price">${formatBdt(price)}</span>
          </button>
        `;
      }).join('');

      const footerHtml = `
        <div style="padding:8px 10px;margin-top:4px;border-top:1px dashed var(--line);text-align:center;font-size:11.5px;background:var(--surface)">
          <a href="#/explore?search=${encodeURIComponent(q)}" style="color:var(--gold-text);font-weight:600;text-decoration:none;display:block">
            View all matching flacons in Explore Catalog (2,000+) →
          </a>
        </div>
      `;

      results.innerHTML = spotlightHtml + catalogHtml + footerHtml;
    }
    results.classList.add('is-open');
  }

  input.addEventListener('input', updateSearch);
  input.addEventListener('focus', () => {
    if (input.value.trim()) results.classList.add('is-open');
  });

  results.addEventListener('click', e => {
    const spotlightBtn = e.target.closest('[data-search-pick]');
    if (spotlightBtn) {
      results.classList.remove('is-open');
      input.value = '';
      openProductModal(spotlightBtn.dataset.searchPick);
      return;
    }
    const catalogBtn = e.target.closest('[data-search-catalog]');
    if (catalogBtn) {
      results.classList.remove('is-open');
      input.value = '';
      window.location.hash = '#/product/' + encodeURIComponent(catalogBtn.dataset.searchCatalog);
      return;
    }
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.s-search-wrap')) {
      results.classList.remove('is-open');
    }
  });
}

function initGlobalSearchModal() {
  const globalInput = document.getElementById('global-search-input');
  const globalResults = document.getElementById('global-search-results');
  if (!globalInput || !globalResults) return;

  loadUnifiedCatalog();

  function doGlobalSearch(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      globalResults.innerHTML = '';
      return;
    }
    const matches = [];
    if (UNIFIED_CATALOG.length) {
      for (const item of UNIFIED_CATALOG) {
        if ((item.name || '').toLowerCase().includes(q)
            || (item.brand || '').toLowerCase().includes(q)
            || (item.family || '').toLowerCase().includes(q)
            || (item.stats?.accords || []).some(a => (a.name || '').toLowerCase().includes(q))) {
          matches.push(item);
          if (matches.length >= 12) break;
        }
      }
    }
    if (!matches.length) {
      globalResults.innerHTML = `<p style="padding:16px;color:var(--muted);text-align:center">No fragrances match "${escapeHtml(query)}". <a href="#/explore?search=${encodeURIComponent(query)}" style="color:var(--gold-text);font-weight:600">Open Explore Catalog →</a></p>`;
      return;
    }
    globalResults.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;padding:12px 0">
        ${matches.map(m => `
          <div style="border:1px solid var(--line);border-radius:var(--r-md);padding:10px;background:var(--surface);display:flex;flex-direction:column;gap:6px">
            <div style="font-weight:600;font-size:13.5px">${escapeHtml(m.name)}</div>
            <div style="font-size:11.5px;color:var(--muted)">${escapeHtml(m.brand || 'Nefertum')} · ${escapeHtml(m.range || '')}</div>
            <div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;padding-top:6px">
              <span style="font-weight:700;font-size:13px">${formatBdt(m.sellPriceBdt || m.startingPrice || 1200)}</span>
              <a href="#/product/${encodeURIComponent(m.id)}" style="font-size:11.5px;color:var(--gold-text);font-weight:600;text-decoration:none">View →</a>
            </div>
          </div>
        `).join('')}
      </div>
      <div style="text-align:center;padding:8px 0">
        <a href="#/explore?search=${encodeURIComponent(query)}" style="font-size:12px;color:var(--gold-text);font-weight:600">Explore all matching flacons in full directory →</a>
      </div>
    `;
  }

  globalInput.addEventListener('input', e => doGlobalSearch(e.target.value));

  document.querySelectorAll('[data-quick-search]').forEach(btn => {
    btn.addEventListener('click', e => {
      const val = e.currentTarget.getAttribute('data-quick-search');
      if (val && globalInput) {
        globalInput.value = val;
        doGlobalSearch(val);
      }
    });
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
  const start = performance.now();
  const duration = 900;
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    el.textContent = String(Math.round(t * 30));
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// ============================================================================
// BOOTSTRAP & GLOBAL EVENT WIRING
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
  loadCart();
  updateBagHeaderCount();
  renderCatalog();
  initReviewsMarquee();
  initHeaderSearch();
  initGlobalSearchModal();
  initEditorialMotion();
  try {
    if (localStorage.getItem('nefertum:has_session') === '1') {
      fetchCurrentUser();
    }
  } catch (_) {}

  // Floating nav scroll contrast
  const siteNav = document.getElementById('site-nav');
  const onScrollNav = () => {
    if (siteNav) siteNav.classList.toggle('is-scrolled', window.scrollY > 40);
  };
  onScrollNav();
  window.addEventListener('scroll', onScrollNav, { passive: true });

  // Product card delegation (swatches, quick-view modal, + Bag with flying bottle)
  const track = document.getElementById('products-track');
  track?.addEventListener('click', e => {
    const swatch = e.target.closest('[data-swatch-id]');
    if (swatch) {
      const id = swatch.dataset.swatchId;
      const fmt = swatch.dataset.swatchFmt;
      STATE.selectedFormatById[id] = fmt;

      const card = swatch.closest('.s-card');
      card?.querySelectorAll('.s-swatch').forEach(s => s.setAttribute('aria-checked', String(s === swatch)));
      const swObj = SWATCH_FORMATS.find(s => s.key === fmt);
      const lbl = card?.querySelector(`[data-swatch-label="${id}"]`);
      if (lbl && swObj) lbl.textContent = swObj.short;
      const frag = CATALOG.find(f => f.id === id);
      const priceEl = card?.querySelector(`[data-card-price="${id}"]`);
      if (priceEl && frag) priceEl.textContent = formatBdt(frag.prices?.[fmt] || frag.prices?.bottle);
      return;
    }

    const addBtn = e.target.closest('[data-add-bag]');
    if (addBtn) {
      const id = addBtn.dataset.addBag;
      const card = addBtn.closest('.s-card');
      const img = card?.querySelector('.s-card__media img');
      addItemToBag(id, STATE.selectedFormatById[id] || 'bottle', img);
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

  // Carousel scroll arrows & progress bar
  track?.addEventListener('scroll', updateCarouselProgress, { passive: true });
  document.getElementById('btn-carousel-prev')?.addEventListener('click', () => {
    track?.scrollBy({ left: -Math.max(320, track.clientWidth * 0.72), behavior: 'smooth' });
  });
  document.getElementById('btn-carousel-next')?.addEventListener('click', () => {
    track?.scrollBy({ left: Math.max(320, track.clientWidth * 0.72), behavior: 'smooth' });
  });

  // Toggle Carousel vs Full Grid
  document.getElementById('btn-toggle-catalog-view')?.addEventListener('click', e => {
    STATE.isGridView = !STATE.isGridView;
    track?.classList.toggle('is-grid', STATE.isGridView);
    e.currentTarget.textContent = STATE.isGridView ? 'Switch to carousel →' : 'View all flacons →';
    updateCarouselProgress();
  });

  // Range tabs & Family filter
  document.querySelectorAll('[data-range-filter]').forEach(tab => {
    tab.addEventListener('click', () => {
      STATE.rangeFilter = tab.dataset.rangeFilter;
      document.querySelectorAll('[data-range-filter]').forEach(t => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      if (track) track.scrollLeft = 0;
      renderCatalog();
    });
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
      STATE.rangeFilter = targetRange;
      document.querySelectorAll('[data-range-filter]').forEach(t => {
        const active = t.dataset.rangeFilter === targetRange;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderCatalog();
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
  document.getElementById('nav-bag-btn')?.addEventListener('click', () => {
    renderCartDrawer();
    openOverlay(document.getElementById('cart-drawer'));
  });

  // Auth modal open
  const openAuth = async () => {
    await fetchCurrentUser();
    renderAuthModal();
    openOverlay(document.getElementById('modal-auth'));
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

  document.getElementById('atelier-commission-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const fb = document.getElementById('atelier-form-feedback');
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

    const brief = {
      id: `ATELIER-${Date.now().toString().slice(-6)}`,
      name,
      phone,
      email,
      family,
      occasion,
      inscription,
      notesPref,
      submittedAt: new Date().toISOString()
    };

    try {
      const briefs = JSON.parse(localStorage.getItem('nefertum:atelier_briefs') || '[]');
      briefs.unshift(brief);
      localStorage.setItem('nefertum:atelier_briefs', JSON.stringify(briefs.slice(0, 30)));
    } catch (_) {}
    broadcastSync({ type: 'NEW_ATELIER_BRIEF', id: brief.id });

    if (fb) {
      fb.innerHTML = `<div class="s-alert s-alert--ok">Commission brief <strong>${escapeHtml(brief.id)}</strong> received! Our Gulshan perfumer will contact you on ${escapeHtml(phone)}.</div>`;
    }
    e.currentTarget.reset();
    showToast('Atelier custom formulation request submitted!');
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
      const data = await res.json();
      if (!res.ok) {
        if (out) out.innerHTML = `<div class="s-alert s-alert--error">${escapeHtml(data.error || 'Order not found')}</div>`;
        return;
      }
      const ord = data.order || data.tracking;
      const stages = ['pending', 'paid', 'packed', 'shipped'];
      const curIdx = Math.max(0, stages.indexOf(ord.status || 'pending'));
      const invoiceUrl = `/api/orders/${encodeURIComponent(ord.orderId)}/invoice?phone=${encodeURIComponent(phone)}`;
      if (out) {
        out.innerHTML = `
          <div class="s-alert s-alert--ok">
            <strong>${escapeHtml(ord.orderId)}</strong> · Status: <strong>${escapeHtml((ord.status || 'pending').toUpperCase())}</strong>
          </div>
          <div class="s-steps">
            <div class="s-step ${curIdx >= 0 ? 'is-done' : ''}">Placed</div>
            <div class="s-step ${curIdx >= 1 ? 'is-done' : ''}">Verified</div>
            <div class="s-step ${curIdx >= 2 ? 'is-done' : ''}">Wax-Sealed</div>
            <div class="s-step ${curIdx >= 3 ? 'is-done' : ''}">Dispatched</div>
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
  document.getElementById('newsletter-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const input = document.getElementById('newsletter-email');
    const msg = document.getElementById('newsletter-msg');
    const email = input?.value.trim() || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (msg) msg.textContent = 'Please enter a valid email address.';
      return;
    }
    if (msg) msg.textContent = 'Subscribed — expect our monthly Dhaka maceration dispatch.';
    if (input) input.value = '';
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
    if (e.key === 'Escape' && activeOverlay) {
      closeOverlays();
    }
  });
});
