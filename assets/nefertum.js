// Nefertum — The god of fragrance, reborn.
// High-craft luxury interactive script for Nefertum Luxury Perfume House
// Dhaka, Bangladesh · Asia/Dhaka Timezone

import { FRAGRANCES, BRAND_DIRECTORY, FORMAT_OPTIONS, SEASON_PROFILES, generateArtSVG } from './art.js';

// Application State
export const STATE = {
  cart: [],
  wardrobe: new Set(),
  wardrobeFormats: {},
  deliveryZone: 'inside_dhaka', // 'inside_dhaka' (৳80) or 'outside_dhaka' (৳150)
  deliveryFee: 80,
  paymentMethod: 'cod', // 'cod', 'bkash', 'nagad'
  activeRangeTab: 'expressions', // 'expressions', 'atelier', 'curated', 'vault'
  activeFamilyFilter: 'all', // 'all', 'Woody', 'Oriental', 'Floral', 'Fresh', 'Amber', 'Gourmand'
  activeGenderFilter: 'all', // 'all', 'For Him', 'For Her', 'Unisex'
  activeSeasonFilter: 'all', // 'all', 'Summer', 'Monsoon', 'Autumn', 'Winter'
  activeHouseFilter: '',
  activeSort: 'featured', // 'featured', 'price-asc', 'price-desc', 'on-sale'
  noteSearchQuery: '',
  appliedCoupon: null,
  giftWrap: false,
  giftNote: '',
  senderPhone: '',
  trxId: '',
  isStudioPlaying: true,
  currentUser: null,
  activeChatOrderId: null
};

// -----------------------------------------------------------------------------
// Delivery Math & Phone Validation Helpers
// -----------------------------------------------------------------------------
export const DHAKA_METRO_AREAS = [
  'dhaka', 'gulshan', 'banani', 'baridhara', 'dhanmondi', 'uttara', 'mirpur',
  'mohammadpur', 'motijheel', 'tejgaon', 'badda', 'bashundhara', 'rampura',
  'khilgaon', 'shantinagar', 'malibagh', 'moghbazar', 'shahbagh', 'farmgate',
  'mohakhali', 'cantonment', 'lalbagh', 'puran dhaka', 'old dhaka', 'jatrabari',
  'wari', 'sutrapur', 'keraniganj', 'savar', 'dhamrai', 'ashulia', 'niketan',
  'bhatara', 'kuril', 'azimpur', 'pallabi', 'kafrul', 'khilkhet', 'aftabnagar'
];

export const OUTSIDE_DHAKA_DISTRICTS = [
  'chittagong', 'chattogram', 'sylhet', 'rajshahi', 'khulna', 'barisal', 'barishal',
  'rangpur', 'mymensingh', 'comilla', 'cumilla', "cox's bazar", 'coxs bazar',
  'bogra', 'bogura', 'jessore', 'jashore', 'dinajpur', 'kushtia', 'pabna',
  'tangail', 'faridpur', 'gazipur', 'narayanganj', 'narsingdi', 'brahmanbaria',
  'feni', 'noakhali', 'lakshmipur', 'chandpur', 'sunamganj', 'habiganj',
  'moulvibazar', 'maulvibazar', 'netrokona', 'kishoreganj', 'sherpur', 'jamalpur',
  'natore', 'naogaon', 'chapai', 'chapainawabganj', 'joypurhat', 'sirajganj',
  'bagerhat', 'satkhira', 'chuadanga', 'meherpur', 'jhenaidah', 'magura',
  'narail', 'patuakhali', 'bhola', 'pirojpur', 'barguna', 'jhalokati',
  'panchagarh', 'thakurgaon', 'nilphamari', 'lalmonirhat', 'kurigram',
  'gaibandha', 'munshiganj', 'manikganj', 'rajbari', 'gopalganj', 'madaripur',
  'shariatpur', 'bandarban', 'rangamati', 'khagrachhari'
];

export function predictDeliveryZone(cityInput) {
  if (!cityInput || typeof cityInput !== 'string') return null;
  const val = cityInput.toLowerCase().trim();
  if (!val) return null;

  for (const dist of OUTSIDE_DHAKA_DISTRICTS) {
    if (val.includes(dist)) return 'outside_dhaka';
  }

  for (const dhaka of DHAKA_METRO_AREAS) {
    if (val.includes(dhaka)) return 'inside_dhaka';
  }

  return null;
}

export function calculateDelivery(zone, subtotal) {
  if (subtotal >= 5000) return 0;
  return zone === 'outside_dhaka' ? 150 : 80;
}

export function isValidBangladeshPhone(phone) {
  const clean = String(phone || '').replace(/[\s\-\(\)]/g, '');
  return /^(?:\+?880|0)?1[3-9]\d{8}$/.test(clean);
}

// -----------------------------------------------------------------------------
// Accessible Focus Trap & Dialog Isolation (WCAG 2.4.3 / 2.4.7)
// -----------------------------------------------------------------------------
const dialogStack = [];

function onDialogKeyDown(e) {
  if (dialogStack.length === 0) return;
  const current = dialogStack[dialogStack.length - 1];
  const activeDialog = current.dialog;

  if (e.key === 'Tab') {
    const focusableSelectors = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = Array.from(activeDialog.querySelectorAll(focusableSelectors))
      .filter(el => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement);

    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey) {
      if (document.activeElement === first || !activeDialog.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last || !activeDialog.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  }
}

export function openDialog(container, trigger) {
  if (!container) return;
  const triggerEl = trigger || document.activeElement;
  const existingIdx = dialogStack.findIndex(entry => entry.dialog === container);
  if (existingIdx !== -1) {
    dialogStack.splice(existingIdx, 1);
  }
  dialogStack.push({ dialog: container, trigger: triggerEl });
  container.classList.add('is-open');

  document.removeEventListener('keydown', onDialogKeyDown);
  document.addEventListener('keydown', onDialogKeyDown);

  setTimeout(() => {
    const preferredInput = container.id === 'modal-search' ? container.querySelector('#global-search-input') : null;
    const closeBtn = preferredInput || container.querySelector('.modal-card__close, .drawer__close, [data-close-cart], [data-close-wardrobe], [data-close-nav]') || container.querySelector('button');
    if (closeBtn && typeof closeBtn.focus === 'function') {
      closeBtn.focus();
    }
  }, 40);
}

export function closeDialog(container) {
  if (!container) return;
  container.classList.remove('is-open');

  if (container.classList.contains('drawer')) {
    document.querySelector('.drawer-backdrop')?.classList.remove('is-open');
    if (!container.querySelector('.drawer__items')) {
      setTimeout(() => restoreDrawerMarkup(), 350);
    }
  } else if (container.id === 'wardrobe-drawer') {
    document.getElementById('wardrobe-backdrop')?.classList.remove('is-open');
  } else if (container.classList.contains('mobile-nav') || container.id === 'mobile-nav-drawer') {
    document.getElementById('mobile-nav-backdrop')?.classList.remove('is-open');
    document.querySelector('[data-toggle-nav]')?.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  let idx = -1;
  for (let i = dialogStack.length - 1; i >= 0; i--) {
    if (dialogStack[i].dialog === container) {
      idx = i;
      break;
    }
  }

  if (idx !== -1) {
    const entry = dialogStack.splice(idx, 1)[0];
    if (entry.trigger && typeof entry.trigger.focus === 'function') {
      try { entry.trigger.focus(); } catch (err) {}
    }
  }

  if (dialogStack.length === 0) {
    document.removeEventListener('keydown', onDialogKeyDown);
  }
}

// -----------------------------------------------------------------------------
// Initialize Application
// -----------------------------------------------------------------------------
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    initPromoRibbon();
    loadSavedWardrobe();
    initArtImages();
    initFanWall();
    initCascadeCards();
    initStudioCanvas();
    initVisionTabs();
    initCollectionRail();
    initGalleryFeature();
    initCartDrawer();
    initWardrobe();
    initGlobalSearch();
    initBrandDirectory();
    initOrderTracker();
    initNotesModal();
    initAtelierModal();
    initSmoothScroll();
    initMarqueeObservers();
    initGlobalKeyboard();
    initHashRouting();
    initDhakaClock();
    loadSavedCart();
    initAuthAndAccount();
    initComboOffers();
    initScentSizes();
    initMobileNav();
    initCustomerConciergeChat();
    initOlfactoryRitual();
  });
}

// -----------------------------------------------------------------------------
// 1. Art & Image Ingestion
// -----------------------------------------------------------------------------
function initArtImages() {
  const images = document.querySelectorAll('img[data-art]');
  images.forEach(img => {
    const artKey = img.dataset.art;
    if (!img.getAttribute('src')) {
      img.src = `assets/art/${artKey}.svg`;
    }
    img.loading = 'lazy';
    img.decoding = 'async';
  });
}

// -----------------------------------------------------------------------------
// 2. Hero Fan Wall Interaction
// -----------------------------------------------------------------------------
function initFanWall() {
  const fanCards = document.querySelectorAll('.fan__card');
  fanCards.forEach(card => {
    card.addEventListener('click', () => {
      const img = card.querySelector('img[data-art]');
      if (img && img.dataset.art) openNotesModal(img.dataset.art);
    });
  });
}

// -----------------------------------------------------------------------------
// 3. Cascade Stack Cards
// -----------------------------------------------------------------------------
function initCascadeCards() {
  const cascadeCards = document.querySelectorAll('.cascade__card');
  cascadeCards.forEach(card => {
    card.addEventListener('click', () => {
      const img = card.querySelector('img[data-art]');
      if (img && img.dataset.art) openNotesModal(img.dataset.art);
    });
  });
}

// -----------------------------------------------------------------------------
// 4. Studio Atelier Visual Simulation Canvas
// -----------------------------------------------------------------------------
function initStudioCanvas() {
  const canvas = document.querySelector('.studio__canvas');
  const toggleBtn = document.querySelector('.studio__toggle');
  if (!canvas || !toggleBtn) return;

  const ctx = canvas.getContext('2d');
  let animationId = null;

  function resize() {
    canvas.width = canvas.parentElement.clientWidth || 800;
    canvas.height = canvas.parentElement.clientHeight || 450;
  }
  resize();
  window.addEventListener('resize', resize);

  // Particles for blue lotus essence and incense swirls
  const particles = Array.from({ length: 48 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: Math.random() * 4 + 1.5,
    vx: (Math.random() - 0.5) * 0.7,
    vy: -Math.random() * 0.8 - 0.3,
    alpha: Math.random() * 0.6 + 0.2,
    hue: Math.random() > 0.6 ? 42 : 210 // Gold or Blue Lotus
  }));

  // Check prefers-reduced-motion
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    STATE.isStudioPlaying = false;
    toggleBtn.setAttribute('aria-pressed', 'true');
    const span = toggleBtn.querySelector('span');
    const use = toggleBtn.querySelector('use');
    if (span) span.textContent = 'Resume Atelier';
    if (use) use.setAttribute('href', '#i-play');
  }

  function render() {
    if (!STATE.isStudioPlaying) return;
    ctx.fillStyle = 'rgba(15, 23, 38, 0.22)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < 0) {
        p.y = canvas.height;
        p.x = Math.random() * canvas.width;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.hue === 42
        ? `rgba(212, 175, 55, ${p.alpha})`
        : `rgba(100, 160, 235, ${p.alpha})`;
      ctx.fill();
    });

    animationId = requestAnimationFrame(render);
  }

  if (STATE.isStudioPlaying) {
    render();
  }

  toggleBtn.addEventListener('click', () => {
    STATE.isStudioPlaying = !STATE.isStudioPlaying;
    toggleBtn.setAttribute('aria-pressed', String(!STATE.isStudioPlaying));
    const span = toggleBtn.querySelector('span');
    const use = toggleBtn.querySelector('use');
    if (span) span.textContent = STATE.isStudioPlaying ? 'Pause Atelier' : 'Resume Atelier';
    if (use) use.setAttribute('href', STATE.isStudioPlaying ? '#i-pause' : '#i-play');
    if (STATE.isStudioPlaying) render();
    else cancelAnimationFrame(animationId);
  });
}

// // -----------------------------------------------------------------------------
// 5. Vision Scent Notes Panel Tabs & Multi-Axis Discovery
// -----------------------------------------------------------------------------
export const RANGE_DATA = {
  expressions: [
    { id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', price: 2450, note: 'Blue Lotus & White Amber', range: 'Expressions', family: 'Floral' },
    { id: 'A2', name: 'Smoked Agarwood 1984', format: '50ml Flacon', price: 2850, note: 'Sylhet Oud & Damask Rose', range: 'Expressions', family: 'Woody' },
    { id: 'A3', name: 'Nile Iris & Cashmere', format: '50ml Flacon', price: 2350, note: 'Florentine Orris & Vanilla', range: 'Expressions', family: 'Gourmand' },
    { id: 'A4', name: 'Nefertum Sovereign', format: '50ml Flacon', price: 3200, note: 'Blood Orange & Saffron', range: 'Expressions', family: 'Amber' },
    { id: 'B4', name: 'Sylhet Agarwood Noir', format: '50ml Flacon', price: 2950, note: 'Dehn Al Oud & Leather', range: 'Expressions', family: 'Woody' },
    { id: 'B5', name: 'Royal Blue Lotus Extrait', format: '50ml Flacon', price: 2650, note: 'Nymphaea & Frankincense', range: 'Expressions', family: 'Floral' }
  ],
  atelier: [
    { id: 'A5', name: 'Rose of Thebes Custom Extrait', format: '50ml Custom Flacon', price: 4500, note: 'Taif Rose & Incense Smoke', range: 'Atelier (In-House Custom)', family: 'Floral' },
    { id: 'B2', name: 'Gulshan Private Formulation', format: '50ml In-House Extrait', price: 4800, note: 'In-House Small-Batch Formulation', range: 'Atelier (In-House Custom)', family: 'Woody' },
    { id: 'B6', name: 'Dhaka Monsoon Petrichor', format: '50ml Custom Flacon', price: 3800, note: 'Wet Earth & Bourbon Vetiver', range: 'Atelier (In-House Custom)', family: 'Fresh' },
    { id: 'C1', name: 'Atelier Blue Lotus Reserve', format: '50ml Reserve Extrait', price: 4200, note: 'Private 32% Extrait Blend', range: 'Atelier (In-House Custom)', family: 'Oriental' },
    { id: 'C2', name: 'Vintage 1984 Barrel Oud', format: '50ml Reserve', price: 5600, note: 'Aged Assam Resin Accord', range: 'Atelier (In-House Custom)', family: 'Woody' },
    { id: 'C3', name: 'Sovereign Royal Attar', format: '30ml Noble Oil', price: 5200, note: 'Pure Macerated Concentrate', range: 'Atelier (In-House Custom)', family: 'Amber' }
  ],
  curated: [
    { id: 'A6', name: 'Nishane Hacivat Extrait', format: '100ml Sealed', price: 18200, note: 'Pineapple & Oakmoss', range: 'Curated Authentic', family: 'Fresh' },
    { id: 'A7', name: 'MFK Baccarat Rouge 540', format: '70ml Sealed', price: 38500, note: 'Almond, Saffron & Ambergris', range: 'Curated Authentic', family: 'Amber' },
    { id: 'A8', name: 'Amouage Interlude Black Iris', format: '100ml Sealed', price: 26500, note: 'Smoked Iris & Omani Resin', range: 'Curated Authentic', family: 'Oriental' },
    { id: 'D1', name: 'Creed Aventus Sovereign', format: '100ml Sealed', price: 34000, note: 'Birch Smoke & Blackcurrant', range: 'Curated Authentic', family: 'Woody' },
    { id: 'B3', name: 'Xerjoff Naxos 1861', format: '100ml Sealed', price: 24500, note: 'Honey, Tobacco & Citrus', range: 'Curated Authentic', family: 'Gourmand' },
    { id: 'D2', name: 'Roja Parfums Elysium', format: '100ml Sealed', price: 36000, note: 'Vetiver, Ambergris & Musk', range: 'Curated Authentic', family: 'Fresh' }
  ],
  vault: [
    { id: 'V1', name: 'Lattafa Khamrah', format: '100ml Intact Flacon', price: 4200, note: 'Spiced Medjool Dates & Warm Praline', range: 'Curated Authentic', family: 'Gourmand' },
    { id: 'V2', name: 'Club de Nuit Intense Limited Edition', format: '105ml Coffret Flacon', price: 6800, note: 'Smoky Pineapple & Crisp Birch', range: 'Curated Authentic', family: 'Woody' },
    { id: 'V3', name: 'Rasasi Hawas Ice', format: '100ml Intact Flacon', price: 5600, note: 'Frosted Citrus, Plum & Driftwood', range: 'Curated Authentic', family: 'Fresh' },
    { id: 'V4', name: 'Afnan Turathi Blue', format: '90ml Intact Flacon', price: 4600, note: 'Sparkling Grapefruit & Amberwood', range: 'Curated Authentic', family: 'Fresh' },
    { id: 'V5', name: 'Dior Sauvage Elixir', format: '60ml Sealed Flacon', price: 24500, note: 'Spiced Lavender & Dark Licorice Woods', range: 'Curated Authentic', family: 'Oriental' },
    { id: 'V6', name: 'Bleu de Chanel Eau de Parfum', format: '100ml Sealed Flacon', price: 21500, note: 'Aromatic Citrus & New Caledonian Sandalwood', range: 'Curated Authentic', family: 'Woody' },
    { id: 'V7', name: 'YSL Libre Intense', format: '90ml Sealed Flacon', price: 17800, note: 'Molten Orange Blossom & Golden Vanilla', range: 'Curated Authentic', family: 'Floral' },
    { id: 'V8', name: 'Acqua di Giò Parfum', format: '100ml Sealed Flacon', price: 16900, note: 'Mediterranean Marine & Smoked Mineral Incense', range: 'Curated Authentic', family: 'Fresh' },
    { id: 'V9', name: 'Versace Eros Miniature Dab (5ml)', format: '5ml Collector Miniature Dab', price: 1850, note: 'Mint, Green Apple & Warm Tonka', range: 'Curated Authentic', family: 'Amber' },
    { id: 'V10', name: 'Atelier Brass Travel Atomizer', format: '3x 8ml Brass Atomizer Trio', price: 1650, note: 'Refillable Travel Hardware & Decant Vessel', range: 'Atelier (In-House Custom)', family: 'Woody' }
  ]
};

export function getAllCatalogItems() {
  const seen = new Set();
  const merged = [];
  for (const group of [RANGE_DATA.expressions, RANGE_DATA.atelier, RANGE_DATA.curated, RANGE_DATA.vault]) {
    for (const item of (group || [])) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
  }
  for (const frag of Object.values(FRAGRANCES)) {
    if (!seen.has(frag.id)) {
      seen.add(frag.id);
      merged.push({
        id: frag.id,
        name: frag.name,
        format: frag.volumes?.bottle || '50ml Flacon',
        price: frag.prices?.bottle || 2450,
        note: frag.accord || frag.family || 'Fine Fragrance',
        range: frag.range === 'custom' ? 'Atelier (In-House Custom)' : (frag.range === 'authentic' ? 'Curated Authentic' : 'Expressions'),
        family: frag.family || 'Floral'
      });
    }
  }
  return merged;
}

export function searchFragrancesByNote(query, rangeKey = 'expressions') {
  const baseItems = rangeKey === 'all'
    ? getAllCatalogItems()
    : (RANGE_DATA[rangeKey] || RANGE_DATA.expressions);
  const q = (query || '').trim().toLowerCase();
  if (!q) {
    return baseItems.map(item => ({ ...item, _matchedNote: null }));
  }

  const tokens = q.split(/\s+/).filter(Boolean);

  const results = [];
  for (const item of baseItems) {
    const frag = FRAGRANCES[item.id] || {};
    const notesPool = [
      ...(frag.top ? frag.top.split(',') : []),
      ...(frag.heart ? frag.heart.split(',') : []),
      ...(frag.base ? frag.base.split(',') : []),
      ...(frag.accord ? [frag.accord] : []),
      ...(frag.house ? [frag.house] : []),
      ...(item.note ? [item.note] : [])
    ].map(n => n.trim()).filter(Boolean);

    const fullSearchable = [
      item.name,
      item.note,
      frag.house,
      frag.gender,
      ...(frag.seasons || []),
      frag.accord,
      frag.top,
      frag.heart,
      frag.base,
      frag.family,
      frag.desc,
      frag.description
    ].filter(Boolean).join(' ').toLowerCase();

    const matchesAllTokens = tokens.every(token => fullSearchable.includes(token));
    if (matchesAllTokens) {
      let matchedSnippet = null;
      for (const note of notesPool) {
        const nLower = note.toLowerCase();
        if (tokens.some(t => nLower.includes(t))) {
          matchedSnippet = note;
          break;
        }
      }
      results.push({
        ...item,
        _matchedNote: matchedSnippet || tokens.join(' ')
      });
    }
  }
  return results;
}

function initVisionTabs() {
  const tabs = document.querySelectorAll('.tabs .tab');
  const grid = document.getElementById('panel-grid');
  const familyPills = document.querySelectorAll('#vision-family-filters .family-pill');
  const genderPills = document.querySelectorAll('#vision-gender-filters .discovery-pill');
  const seasonPills = document.querySelectorAll('#vision-season-filters .discovery-pill');
  const sortSelect = document.getElementById('vision-sort-select');
  const activeHouseChip = document.getElementById('active-house-chip');
  const activeHouseLabel = document.getElementById('active-house-label');
  const searchInput = document.getElementById('olfactory-search-input');
  const clearBtn = document.getElementById('btn-clear-note-search');
  const searchStatus = document.getElementById('olfactory-search-status');
  const accordChips = document.querySelectorAll('.accord-chip');

  if (!tabs.length || !grid) return;

  function syncHouseChipUI() {
    if (!activeHouseChip) return;
    if (STATE.activeHouseFilter) {
      activeHouseChip.style.display = 'inline-flex';
      if (activeHouseLabel) activeHouseLabel.textContent = STATE.activeHouseFilter;
    } else {
      activeHouseChip.style.display = 'none';
    }
  }

  function renderGrid(rangeKey) {
    STATE.activeRangeTab = rangeKey;
    syncHouseChipUI();

    const sourceKey = STATE.activeHouseFilter ? 'all' : rangeKey;
    const baseItems = searchFragrancesByNote(STATE.noteSearchQuery, sourceKey);

    let items = STATE.activeFamilyFilter === 'all'
      ? baseItems
      : baseItems.filter(item => item.family === STATE.activeFamilyFilter);

    if (STATE.activeGenderFilter !== 'all') {
      items = items.filter(item => (FRAGRANCES[item.id]?.gender || 'Unisex') === STATE.activeGenderFilter);
    }

    if (STATE.activeSeasonFilter !== 'all') {
      items = items.filter(item => (FRAGRANCES[item.id]?.seasons || []).includes(STATE.activeSeasonFilter));
    }

    if (STATE.activeHouseFilter) {
      items = items.filter(item => (FRAGRANCES[item.id]?.house || '') === STATE.activeHouseFilter);
    }

    if (STATE.activeSort === 'on-sale') {
      items = items.filter(item => {
        const cmp = FRAGRANCES[item.id]?.compareAtPrices?.bottle || 0;
        return cmp > item.price;
      });
    } else if (STATE.activeSort === 'price-asc') {
      items = [...items].sort((a, b) => a.price - b.price);
    } else if (STATE.activeSort === 'price-desc') {
      items = [...items].sort((a, b) => b.price - a.price);
    }

    grid.setAttribute('aria-labelledby', `tab-${rangeKey}`);

    // Screen reader announcement
    if (searchStatus) {
      const q = STATE.noteSearchQuery.trim();
      const count = items.length;
      if (q) {
        searchStatus.textContent = `Found ${count} fragrance${count === 1 ? '' : 's'} matching "${q}" in ${rangeKey}`;
      } else {
        searchStatus.textContent = `Showing ${count} fragrances in ${rangeKey}`;
      }
    }

    if (items.length === 0) {
      const isSearchActive = !!STATE.noteSearchQuery.trim();
      const activeDesc = STATE.activeHouseFilter || (STATE.activeFamilyFilter !== 'all' ? STATE.activeFamilyFilter : (STATE.activeGenderFilter !== 'all' ? STATE.activeGenderFilter : (STATE.activeSeasonFilter !== 'all' ? STATE.activeSeasonFilter : 'selected filters')));
      grid.innerHTML = `
        <div class="empty-family-state" style="grid-column:1/-1;text-align:center;padding:36px 16px;background:rgba(23,20,15,0.03);border-radius:12px;border:1px dashed var(--line-strong)">
          <svg style="width:36px;height:36px;color:var(--gold);margin-bottom:8px" aria-hidden="true"><use href="#g-lotus"/></svg>
          <p style="font-weight:600;font-size:13px;color:var(--ink)">
            ${isSearchActive ? `No fragrances match note "${escapeHtml(STATE.noteSearchQuery)}"` : `No fragrances in this range match "${escapeHtml(activeDesc)}"`}
          </p>
          <p style="font-size:12px;color:var(--muted);margin-top:4px">
            ${isSearchActive ? 'Try searching for oud, rose, bergamot, amber, or reset the olfactory filter.' : 'Select "All Families" to view the complete collection.'}
          </p>
          <button type="button" class="pill pill--gold" id="btn-reset-family-filter" style="margin-top:12px;cursor:pointer">
            ${isSearchActive ? 'Clear Note Search' : 'View All Families'}
          </button>
        </div>
      `;
      grid.querySelector('#btn-reset-family-filter')?.addEventListener('click', () => {
        if (isSearchActive) {
          STATE.noteSearchQuery = '';
          if (searchInput) searchInput.value = '';
          if (clearBtn) clearBtn.style.display = 'none';
          accordChips.forEach(c => c.classList.remove('is-active'));
        } else {
          STATE.activeFamilyFilter = 'all';
          STATE.activeGenderFilter = 'all';
          STATE.activeSeasonFilter = 'all';
          STATE.activeHouseFilter = '';
          if (STATE.activeSort === 'on-sale') {
            STATE.activeSort = 'featured';
            if (sortSelect) sortSelect.value = 'featured';
          }
          familyPills.forEach(p => p.classList.toggle('is-active', p.dataset.family === 'all'));
          genderPills.forEach(p => p.classList.toggle('is-active', p.dataset.gender === 'all'));
          seasonPills.forEach(p => p.classList.toggle('is-active', p.dataset.season === 'all'));
          syncHouseChipUI();
        }
        renderGrid(rangeKey);
      });
      return;
    }

    grid.innerHTML = items.map((item, idx) => {
      const frag = FRAGRANCES[item.id] || {};
      const compareBottle = frag.compareAtPrices?.bottle || 0;
      const hasSale = compareBottle > item.price;
      const salePct = hasSale ? Math.round(((compareBottle - item.price) / compareBottle) * 100) : 0;
      const isSaved = STATE.wardrobe.has(item.id);
      const sampleFrom = frag.prices?.sample || 180;
      const houseTag = frag.house && frag.house !== 'Nefertum House' ? ` · ${escapeHtml(frag.house)}` : '';

      return `
      <figure class="jcard frame" data-id="${item.id}" style="--z:${idx + 1}" title="Click to inspect scent notes">
        ${hasSale ? `<span class="badge-sale">-${salePct}%</span>` : ''}
        <button type="button" class="card-wardrobe-btn${isSaved ? ' is-saved' : ''}" data-wardrobe-id="${item.id}" aria-label="${isSaved ? 'Remove from Scent Wardrobe' : 'Save to Scent Wardrobe'}" aria-pressed="${isSaved}" title="Save to Scent Wardrobe">
          <svg aria-hidden="true"><use href="${isSaved ? '#i-heart' : '#i-heart-outline'}"/></svg>
        </button>
        <img src="${generateArtSVG(item.id)}" alt="${escapeHtml(item.name)}" loading="lazy" />
        <div class="jcard__meta">
          <div>
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;flex-wrap:wrap">
              <span class="jcard__title">${escapeHtml(item.name)}</span>
              <span class="pill pill--sm" style="font-size:12px;padding:2px 8px;opacity:0.9;border-color:rgba(197,155,39,0.4)">${item.family}</span>
              ${item._matchedNote ? `<span class="pill pill--gold" style="font-size:10.5px;padding:1px 7px;background:rgba(197,155,39,0.25)">Matched: ${escapeHtml(item._matchedNote)}</span>` : ''}
            </div>
            <div style="font-size:12px;opacity:0.85">${escapeHtml(item.note)}${houseTag}</div>
            <div style="font-size:10.5px;opacity:0.76;font-family:var(--font-mono);margin-top:2px">2ml Decant ৳${sampleFrom.toLocaleString()}</div>
          </div>
          <div style="text-align:right">
            <div class="jcard__price">${hasSale ? `<span class="price-compare">৳${compareBottle.toLocaleString()}</span>` : ''}৳${item.price.toLocaleString()}</div>
            <button class="pill pill--gold quick-add" data-id="${item.id}" data-name="${escapeHtml(item.name)}" data-price="${item.price}" data-format="${escapeHtml(item.format)}" style="font-size:12px;min-height:28px;padding:0 12px;margin-top:4px">+ Bag</button>
          </div>
        </div>
      </figure>
    `;
    }).join('');

    // Attach card inspection listeners
    grid.querySelectorAll('.jcard').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.quick-add') || e.target.closest('.card-wardrobe-btn')) return;
        openNotesModal(card.dataset.id);
      });
    });

    // Attach wardrobe heart listeners
    grid.querySelectorAll('.card-wardrobe-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleWardrobeItem(btn.dataset.wardrobeId);
      });
    });

    // Attach quick add listeners
    grid.querySelectorAll('.quick-add').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        addToCart({
          id: btn.dataset.id,
          name: btn.dataset.name,
          format: btn.dataset.format,
          price: parseInt(btn.dataset.price, 10),
          range: rangeKey
        });
      });
    });
  }

  window.__refreshVisionGrid = () => renderGrid(STATE.activeRangeTab || 'expressions');

  // Olfactory Search Input & Accord Chips Wiring
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      STATE.noteSearchQuery = e.target.value;
      if (clearBtn) clearBtn.style.display = STATE.noteSearchQuery ? 'block' : 'none';
      accordChips.forEach(chip => {
        const val = chip.dataset.accord || '';
        chip.classList.toggle('is-active', val.toLowerCase() === STATE.noteSearchQuery.trim().toLowerCase());
      });
      renderGrid(STATE.activeRangeTab);
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      STATE.noteSearchQuery = '';
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      clearBtn.style.display = 'none';
      accordChips.forEach(chip => chip.classList.remove('is-active'));
      renderGrid(STATE.activeRangeTab);
    });
  }

  accordChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const accord = chip.dataset.accord || '';
      if (STATE.noteSearchQuery.toLowerCase() === accord.toLowerCase()) {
        STATE.noteSearchQuery = '';
        if (searchInput) searchInput.value = '';
        if (clearBtn) clearBtn.style.display = 'none';
        chip.classList.remove('is-active');
      } else {
        STATE.noteSearchQuery = accord;
        if (searchInput) searchInput.value = accord;
        if (clearBtn) clearBtn.style.display = 'block';
        accordChips.forEach(c => c.classList.toggle('is-active', c === chip));
      }
      renderGrid(STATE.activeRangeTab);
    });
  });

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      // Switching explicit range tabs clears house-specific lock so the chosen range renders cleanly
      STATE.activeHouseFilter = '';
      tabs.forEach(t => {
        t.setAttribute('aria-selected', 'false');
        t.tabIndex = -1;
      });
      tab.setAttribute('aria-selected', 'true');
      tab.tabIndex = 0;
      renderGrid(tab.id.replace('tab-', ''));
    });

    tab.addEventListener('keydown', (e) => {
      let targetIndex = -1;
      if (e.key === 'ArrowRight') targetIndex = (index + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') targetIndex = (index - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') targetIndex = 0;
      else if (e.key === 'End') targetIndex = tabs.length - 1;
      if (targetIndex >= 0) {
        e.preventDefault();
        tabs[targetIndex].focus();
        tabs[targetIndex].click();
      }
    });
  });

  familyPills.forEach(pill => {
    pill.addEventListener('click', () => {
      familyPills.forEach(p => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      STATE.activeFamilyFilter = pill.dataset.family || 'all';
      renderGrid(STATE.activeRangeTab);
    });
  });

  genderPills.forEach(pill => {
    pill.addEventListener('click', () => {
      genderPills.forEach(p => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      STATE.activeGenderFilter = pill.dataset.gender || 'all';
      renderGrid(STATE.activeRangeTab);
    });
  });

  seasonPills.forEach(pill => {
    pill.addEventListener('click', () => {
      seasonPills.forEach(p => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      STATE.activeSeasonFilter = pill.dataset.season || 'all';
      renderGrid(STATE.activeRangeTab);
    });
  });

  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      STATE.activeSort = e.target.value || 'featured';
      renderGrid(STATE.activeRangeTab);
    });
  }

  activeHouseChip?.addEventListener('click', () => {
    STATE.activeHouseFilter = '';
    syncHouseChipUI();
    renderGrid(STATE.activeRangeTab);
  });

  // Initial render
  renderGrid('expressions');
}

// -----------------------------------------------------------------------------
// -----------------------------------------------------------------------------
// Sillage Projection & Longevity Profile Engine (Olfactory Concentration Metrics)
// -----------------------------------------------------------------------------
export function computeFragranceMetrics(fragrance = {}) {
  const concStr = fragrance.concentration || '';
  const match = concStr.match(/(\d+)%/);
  let oilPercent = match ? parseInt(match[1], 10) : null;

  if (!oilPercent) {
    const lower = concStr.toLowerCase();
    if (lower.includes('pure extrait') || lower.includes('attar')) {
      oilPercent = 35;
    } else if (lower.includes('extrait') || lower.includes('reserve') || lower.includes('custom')) {
      oilPercent = 30;
    } else if (lower.includes('eau de parfum') || lower.includes('edp')) {
      oilPercent = 22;
    } else if (lower.includes('cologne') || lower.includes('toilette') || lower.includes('edt')) {
      oilPercent = 18;
    } else {
      oilPercent = 25;
    }
  }

  // Parse longevity hours
  const longStr = fragrance.longevity || '';
  const longMatch = longStr.match(/(\d+)/);
  const hours = longMatch ? parseInt(longMatch[1], 10) : Math.round(oilPercent * 0.5);

  let longevityScore = Math.min(98, Math.max(45, Math.round((hours / 24) * 60 + 38)));
  if (hours >= 24) longevityScore = 98;
  else if (hours >= 18) longevityScore = 92;
  else if (hours >= 16) longevityScore = 88;
  else if (hours >= 14) longevityScore = 82;
  else if (hours >= 12) longevityScore = 74;
  else if (hours >= 8) longevityScore = 60;

  // Sillage scoring based on concentration and explicit sillage
  const sillageStr = (fragrance.sillage || '').toLowerCase();
  let sillageScore = 75;
  let sillageRadius = '4–6 ft';
  let sillageRating = 'Pronounced';

  if (sillageStr.includes('trailing') || sillageStr.includes('cloud') || sillageStr.includes('enormous')) {
    sillageScore = 98;
    sillageRadius = '8–10+ ft';
    sillageRating = 'Trailing Cloud';
  } else if (sillageStr.includes('commanding') || sillageStr.includes('majestic')) {
    sillageScore = 92;
    sillageRadius = '6–8 ft';
    sillageRating = 'Commanding';
  } else if (sillageStr.includes('enveloping')) {
    sillageScore = 88;
    sillageRadius = '6–8 ft';
    sillageRating = 'Enveloping';
  } else if (sillageStr.includes('potent') || sillageStr.includes('radiant')) {
    sillageScore = 86;
    sillageRadius = '5–7 ft';
    sillageRating = 'Potent';
  } else if (sillageStr.includes('magnetic') || sillageStr.includes('opulent')) {
    sillageScore = 80;
    sillageRadius = '4–6 ft';
    sillageRating = 'Magnetic';
  } else if (sillageStr.includes('luminous') || sillageStr.includes('atmospheric') || sillageStr.includes('sparkling')) {
    sillageScore = 74;
    sillageRadius = '3–5 ft';
    sillageRating = 'Luminous';
  } else if (sillageStr.includes('subtle') || sillageStr.includes('intimate')) {
    sillageScore = 70;
    sillageRadius = '2–3 ft';
    sillageRating = 'Intimate Aura';
  } else {
    if (oilPercent >= 32) {
      sillageScore = 92;
      sillageRadius = '6–8 ft';
      sillageRating = 'Enveloping';
    } else if (oilPercent >= 28) {
      sillageScore = 85;
      sillageRadius = '5–7 ft';
      sillageRating = 'Pronounced';
    } else if (oilPercent >= 22) {
      sillageScore = 78;
      sillageRadius = '4–6 ft';
      sillageRating = 'Moderate-Pronounced';
    } else {
      sillageScore = 65;
      sillageRadius = '2–4 ft';
      sillageRating = 'Moderate';
    }
  }

  // Concentration category badge
  let concBadge = 'Extrait';
  const cLower = concStr.toLowerCase();
  if (cLower.includes('pure extrait')) concBadge = 'Pure Extrait';
  else if (cLower.includes('custom')) concBadge = 'Atelier Custom';
  else if (cLower.includes('eau de parfum') || cLower.includes('edp')) concBadge = 'Eau de Parfum';
  else if (cLower.includes('cologne') || cLower.includes('edt')) concBadge = 'Cologne';
  else if (oilPercent >= 30) concBadge = 'Atelier Extrait';

  return {
    oilPercent,
    concentration: concStr || `Extrait (${oilPercent}%)`,
    concBadge,
    sillage: {
      score: sillageScore,
      rating: sillageRating,
      radius: sillageRadius,
      display: `${sillageRating} · ${sillageScore}%`
    },
    longevity: {
      score: longevityScore,
      hours: `${hours}+ Hours`,
      display: `${hours}+ Hours · ${longevityScore}%`
    }
  };
}

export function createFragranceProfileHTML(fragranceId, fragrance) {
  const f = fragrance || FRAGRANCES[fragranceId] || {};
  const metrics = computeFragranceMetrics(f);
  const name = f.name || 'Nefertum Fragrance';

  return `
    <div class="work__profile" data-fragrance-id="${fragranceId}" aria-label="${name} Olfactory Metrics">
      <div class="work__profile-header">
        <span class="work__profile-conc">${metrics.concentration}</span>
        <span class="work__profile-badge">${metrics.concBadge}</span>
      </div>
      <div class="work__meters">
        <!-- Sillage Projection Bar -->
        <div class="work__meter" data-metric="sillage" title="Sillage Projection: ${metrics.sillage.rating} (${metrics.sillage.radius} radius aura)">
          <div class="work__meter-top">
            <span class="work__meter-label">
              <svg class="work__meter-icon" aria-hidden="true"><use href="#i-atomizer"/></svg>
              Sillage
            </span>
            <span class="work__meter-value">${metrics.sillage.display}</span>
          </div>
          <div class="work__meter-track" role="progressbar" aria-valuenow="${metrics.sillage.score}" aria-valuemin="0" aria-valuemax="100" aria-label="Sillage Projection: ${metrics.sillage.rating} ${metrics.sillage.score}%">
            <div class="work__meter-fill is-animated" style="--meter-fill-width:${metrics.sillage.score}%; width:${metrics.sillage.score}%;" data-percent="${metrics.sillage.score}"></div>
          </div>
        </div>

        <!-- Longevity Profile Bar -->
        <div class="work__meter" data-metric="longevity" title="Longevity Profile: ${metrics.longevity.hours} wear on skin">
          <div class="work__meter-top">
            <span class="work__meter-label">
              <svg class="work__meter-icon" aria-hidden="true"><use href="#i-scale"/></svg>
              Longevity
            </span>
            <span class="work__meter-value">${metrics.longevity.display}</span>
          </div>
          <div class="work__meter-track" role="progressbar" aria-valuenow="${metrics.longevity.score}" aria-valuemin="0" aria-valuemax="100" aria-label="Longevity Profile: ${metrics.longevity.hours} ${metrics.longevity.score}%">
            <div class="work__meter-fill is-animated" style="--meter-fill-width:${metrics.longevity.score}%; width:${metrics.longevity.score}%;" data-percent="${metrics.longevity.score}"></div>
          </div>
        </div>
      </div>
    </div>
  `.trim();
}

// -----------------------------------------------------------------------------
// 6. Collection Rail Carousel
// -----------------------------------------------------------------------------
function initCollectionRail() {
  const rail = document.querySelector('.rail');
  const fill = document.querySelector('.rail__fill');
  const prevBtn = document.querySelector('[data-rail="-1"]');
  const nextBtn = document.querySelector('[data-rail="1"]');
  if (!rail) return;

  function updateScrollProgress() {
    const max = rail.scrollWidth - rail.clientWidth;
    const progress = max > 0 ? rail.scrollLeft / max : 0;
    if (fill) fill.style.transform = `scaleX(${0.25 + progress * 0.75})`;
  }

  rail.addEventListener('scroll', updateScrollProgress, { passive: true });
  updateScrollProgress();

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const step = (rail.querySelector('.work')?.offsetWidth || 260) + 16;
      rail.scrollBy({ left: -step, behavior: 'smooth' });
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const step = (rail.querySelector('.work')?.offsetWidth || 260) + 16;
      rail.scrollBy({ left: step, behavior: 'smooth' });
    });
  }

  // Ensure all work cards have .work__profile and animate visual progress bars
  document.querySelectorAll('.rail .work').forEach(work => {
    const artId = work.querySelector('img[data-art]')?.dataset.art || work.querySelector('.btn-work-add')?.dataset.id;
    if (!work.querySelector('.work__profile') && artId) {
      const actionsEl = work.querySelector('.work__actions');
      const tempWrapper = document.createElement('div');
      tempWrapper.innerHTML = createFragranceProfileHTML(artId, FRAGRANCES[artId]);
      const profileEl = tempWrapper.firstElementChild;
      if (actionsEl) {
        work.insertBefore(profileEl, actionsEl);
      } else {
        work.appendChild(profileEl);
      }
    }
  });

  // Dynamic progress bar intersection animation
  const meterFills = rail.querySelectorAll('.work__meter-fill');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.querySelectorAll('.work__meter-fill').forEach((bar, idx) => {
            const targetWidth = bar.dataset.percent ? `${bar.dataset.percent}%` : bar.style.width;
            bar.style.width = '0%';
            setTimeout(() => {
              bar.classList.add('is-animated');
              bar.style.width = targetWidth;
            }, 50 * idx);
          });
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });

    observer.observe(rail);
  } else {
    meterFills.forEach(bar => bar.classList.add('is-animated'));
  }

  // Work card click listeners: open notes modal
  document.querySelectorAll('.work').forEach(work => {
    work.addEventListener('click', (e) => {
      if (e.target.closest('.btn-work-add')) return;
      const art = work.querySelector('img[data-art]')?.dataset.art;
      if (art) openNotesModal(art);
    });
  });

  // Direct add button in work card
  document.querySelectorAll('.btn-work-add').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      const f = FRAGRANCES[id] || {};
      addToCart({
        id,
        name: f.name || 'Nefertum Perfume',
        format: f.volumes?.bottle || '50ml Flacon',
        price: f.prices?.bottle || f.priceNum || 2450,
        range: f.range || 'Expressions'
      });
    });
  });
}

// -----------------------------------------------------------------------------
// 7. Gallery Centerpiece & Scent Wardrobe Heart
// -----------------------------------------------------------------------------
function initGalleryFeature() {
  const likeBtn = document.querySelector('.feature__like');
  const featureMedia = document.querySelector('.feature__media');

  if (likeBtn) {
    const isSaved = STATE.wardrobe.has('A1');
    likeBtn.classList.toggle('is-active', isSaved);
    likeBtn.style.color = isSaved ? '#e5532f' : '';

    likeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleWardrobeItem('A1');
    });
  }

  // Clicking the flagship centerpiece opens its notes modal
  if (featureMedia) {
    featureMedia.addEventListener('click', (e) => {
      if (e.target.closest('.feature__like')) return;
      openNotesModal('A1');
    });
  }

  // Gallery tiles click to inspect
  document.querySelectorAll('.wall__tile').forEach(tile => {
    tile.addEventListener('click', () => {
      const art = tile.querySelector('img[data-art]')?.dataset.art;
      if (art) openNotesModal(art);
    });
  });
}

// -----------------------------------------------------------------------------
// 8. Slide-out Cart & Bangladesh Checkout Drawer
// -----------------------------------------------------------------------------
export function openCartDrawer(trigger) {
  const drawer = document.querySelector('.drawer');
  const backdrop = document.querySelector('.drawer-backdrop');
  if (drawer && !drawer.querySelector('.drawer__items')) {
    restoreDrawerMarkup();
  }
  backdrop?.classList.add('is-open');
  openDialog(drawer, trigger);
  prefillCheckoutFields();
  renderCart();
}

export function closeCartDrawer() {
  const drawer = document.querySelector('.drawer');
  const backdrop = document.querySelector('.drawer-backdrop');
  backdrop?.classList.remove('is-open');
  closeDialog(drawer);
}

function initCartDrawer() {
  const openBtns = document.querySelectorAll('[data-open-cart]');
  const closeBtn = document.querySelector('.drawer [data-close-cart]');
  const backdrop = document.querySelector('.drawer-backdrop');

  openBtns.forEach(b => {
    if (!b.dataset.cartBound) {
      b.dataset.cartBound = '1';
      b.addEventListener('click', (e) => openCartDrawer(e.currentTarget));
    }
  });
  closeBtn?.addEventListener('click', closeCartDrawer);
  if (backdrop && !backdrop.dataset.cartBound) {
    backdrop.dataset.cartBound = '1';
    backdrop.addEventListener('click', closeCartDrawer);
  }

  // Delivery Zone Radio Buttons
  const deliveryRadios = document.querySelectorAll('input[name="delivery_zone"]');
  deliveryRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      STATE.deliveryZone = e.target.value;
      STATE.deliveryFee = STATE.deliveryZone === 'inside_dhaka' ? 80 : 150;
      prefillCheckoutFields();
      renderCart();
    });
  });

  // Predictive Delivery Zone Auto-Detection based on City Input
  const cityInput = document.getElementById('cust-city');
  if (cityInput) {
    const handleCityInput = () => {
      const predicted = predictDeliveryZone(cityInput.value);
      if (predicted && predicted !== STATE.deliveryZone) {
        STATE.deliveryZone = predicted;
        STATE.deliveryFee = predicted === 'inside_dhaka' ? 80 : 150;
        const matchingRadio = document.querySelector(`input[name="delivery_zone"][value="${predicted}"]`);
        if (matchingRadio) matchingRadio.checked = true;
        renderCart();
      }
    };
    cityInput.addEventListener('input', handleCityInput);
    cityInput.addEventListener('change', handleCityInput);
  }

  // Payment Method Radios + Wallet TrxID Inputs
  const paymentRadios = document.querySelectorAll('input[name="payment_method"]');
  paymentRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      STATE.paymentMethod = e.target.value;
      updatePaymentInstructions();
    });
  });

  const senderPhoneInput = document.getElementById('payment-sender-phone');
  const trxIdInput = document.getElementById('payment-trx-id');
  if (senderPhoneInput) {
    if (STATE.senderPhone && !senderPhoneInput.value) senderPhoneInput.value = STATE.senderPhone;
    senderPhoneInput.addEventListener('input', () => {
      STATE.senderPhone = senderPhoneInput.value.trim();
      senderPhoneInput.style.border = '';
    });
  }
  if (trxIdInput) {
    if (STATE.trxId && !trxIdInput.value) trxIdInput.value = STATE.trxId;
    trxIdInput.addEventListener('input', () => {
      STATE.trxId = trxIdInput.value.trim();
      trxIdInput.style.border = '';
    });
  }
  updatePaymentInstructions();

  // Promo Coupon Controls
  const couponInput = document.getElementById('coupon-code-input');
  const applyCouponBtn = document.getElementById('btn-apply-coupon');
  const removeCouponBtn = document.getElementById('btn-remove-coupon');
  const couponFeedback = document.getElementById('coupon-feedback');

  async function applyCouponCode() {
    const code = (couponInput?.value || '').trim().toUpperCase();
    if (!code) {
      if (couponFeedback) {
        couponFeedback.style.color = 'var(--ember)';
        couponFeedback.textContent = 'Enter a promotional code (e.g. DECANT8).';
      }
      return;
    }
    const rawSub = STATE.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const comboDisc = STATE.cart.reduce((sum, item) => sum + (item.discount || 0) * item.qty, 0);
    const subAfterCombo = Math.max(0, rawSub - comboDisc);

    try {
      const res = await fetch(`/api/coupons/${encodeURIComponent(code)}?subtotal=${subAfterCombo}`);
      const data = await res.json();
      if (!data.ok || !data.coupon) {
        STATE.appliedCoupon = null;
        if (couponFeedback) {
          couponFeedback.style.color = 'var(--ember)';
          couponFeedback.textContent = data.error || 'Invalid promotional code.';
        }
        renderCart();
        return;
      }
      STATE.appliedCoupon = data.coupon;
      if (couponFeedback) {
        couponFeedback.style.color = 'var(--moss)';
        couponFeedback.textContent = `${data.coupon.code} applied — saved ৳${Number(data.coupon.discountAmount || 0).toLocaleString()}`;
      }
      renderCart();
    } catch (err) {
      if (couponFeedback) {
        couponFeedback.style.color = 'var(--ember)';
        couponFeedback.textContent = 'Unable to verify code right now.';
      }
    }
  }

  applyCouponBtn?.addEventListener('click', applyCouponCode);
  couponInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyCouponCode();
    }
  });
  removeCouponBtn?.addEventListener('click', () => {
    STATE.appliedCoupon = null;
    if (couponInput) couponInput.value = '';
    if (couponFeedback) couponFeedback.textContent = '';
    renderCart();
  });

  // Complimentary Gift Wrap Toggle & Note
  const giftCheckbox = document.getElementById('cust-gift-wrap');
  const giftNoteWrap = document.getElementById('gift-note-wrap');
  const giftNoteInput = document.getElementById('cust-gift-note');
  if (giftCheckbox) {
    giftCheckbox.checked = !!STATE.giftWrap;
    if (giftNoteWrap) giftNoteWrap.style.display = STATE.giftWrap ? 'block' : 'none';
    giftCheckbox.addEventListener('change', (e) => {
      STATE.giftWrap = !!e.target.checked;
      if (giftNoteWrap) giftNoteWrap.style.display = STATE.giftWrap ? 'block' : 'none';
      renderCart();
    });
  }
  if (giftNoteInput) {
    if (STATE.giftNote && !giftNoteInput.value) giftNoteInput.value = STATE.giftNote;
    giftNoteInput.addEventListener('input', () => {
      STATE.giftNote = giftNoteInput.value;
    });
  }

  // Checkout Form Submission
  const checkoutForm = document.getElementById('checkout-form');
  checkoutForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    handleCheckoutSubmission();
  });
}

function prefillCheckoutFields() {
  if (!STATE.currentUser) return;
  const nameEl = document.getElementById('cust-name');
  const phoneEl = document.getElementById('cust-phone');
  const cityEl = document.getElementById('cust-city');
  const addrEl = document.getElementById('cust-address');
  const senderEl = document.getElementById('payment-sender-phone');

  if (nameEl && !nameEl.value) nameEl.value = STATE.currentUser.name || '';
  if (phoneEl && !phoneEl.value) phoneEl.value = STATE.currentUser.phone || '';
  if (senderEl && !senderEl.value && STATE.currentUser.phone) {
    senderEl.value = STATE.currentUser.phone;
    STATE.senderPhone = STATE.currentUser.phone;
  }

  const zone = STATE.deliveryZone;
  const addrs = STATE.currentUser.addresses;
  if (addrs) {
    const targetAddr = zone === 'inside_dhaka' ? addrs.insideDhaka : addrs.outsideDhaka;
    if (targetAddr) {
      if (cityEl && (!cityEl.value || cityEl.value === 'Gulshan, Dhaka')) cityEl.value = targetAddr.city || '';
      if (addrEl && !addrEl.value) addrEl.value = targetAddr.detail || '';
    }
  }
}

export function addToCart(item) {
  const addQty = Math.max(1, parseInt(item.qty, 10) || 1);
  const existing = STATE.cart.find(i => i.id === item.id && i.format === item.format && !i.isCombo);
  if (existing) {
    existing.qty += addQty;
  } else {
    STATE.cart.push({
      id: item.id,
      name: item.name,
      format: item.format || '50ml Flacon',
      price: item.price,
      discount: item.discount || 0,
      range: item.range || 'Expressions',
      qty: addQty,
      isCombo: !!item.isCombo,
      ...(Array.isArray(item.comboIds) ? { comboIds: item.comboIds } : {}),
      ...(item.comboType ? { comboType: item.comboType } : {})
    });
  }
  saveCart();
  updateCartBadge();
  renderCart();
  showToast(`Added ${item.name} (${item.format}) to your bag`);
}

function updateCartBadge() {
  const count = STATE.cart.reduce((sum, item) => sum + item.qty, 0);
  const total = STATE.cart.reduce((sum, item) => sum + (item.price - (item.discount || 0)) * item.qty, 0);
  document.querySelectorAll('.nav__cart-count').forEach(badge => {
    badge.textContent = count;
  });
  document.querySelectorAll('.nav__cart-total').forEach(el => {
    el.textContent = `৳${Math.max(0, total).toLocaleString()}`;
  });
}

function formatRangeLabel(range) {
  if (range === 'inspired' || range === 'expressions') return 'Expressions';
  if (range === 'custom' || range === 'atelier') return 'Atelier (In-House Custom)';
  if (range === 'authentic' || range === 'curated') return 'Curated Authentic';
  return range || 'Expressions';
}

function renderCart() {
  const itemsContainer = document.querySelector('.drawer__items');
  const checkoutSection = document.querySelector('.drawer__checkout');
  const subtotalEl = document.getElementById('cart-subtotal');
  const deliveryEl = document.getElementById('cart-delivery');
  const totalEl = document.getElementById('cart-total');
  const couponChip = document.getElementById('coupon-applied-chip');
  const couponChipCode = document.getElementById('coupon-chip-code');
  const couponFeedback = document.getElementById('coupon-feedback');
  const couponRowEl = document.getElementById('cart-coupon-row');
  const couponCodeEl = document.getElementById('cart-coupon-code');
  const couponDiscEl = document.getElementById('cart-coupon-discount');
  const giftRowEl = document.getElementById('cart-gift-row');
  if (!itemsContainer) return;

  if (STATE.cart.length === 0) {
    itemsContainer.innerHTML = `
      <div class="cart-empty-state" style="text-align:center;padding:48px 16px;color:var(--muted)">
        <svg style="width:40px;height:40px;color:var(--gold);margin-bottom:12px" aria-hidden="true"><use href="#g-lotus"/></svg>
        <p style="font-weight:600;font-size:var(--fs-body);color:var(--ink)">Your Scent Bag is Empty</p>
        <p style="font-size:var(--fs-xs);margin-top:6px">Explore our ranges, decant vault, or request an in-house custom atelier formulation.</p>
        <a href="#collection" class="btn btn--gold btn-browse-collection" style="margin-top:20px">Browse Collection</a>
      </div>
    `;
    itemsContainer.querySelector('.btn-browse-collection')?.addEventListener('click', () => {
      closeCartDrawer();
    });
    if (checkoutSection) checkoutSection.style.display = 'none';
    if (subtotalEl) subtotalEl.textContent = '৳0';
    const discRow = document.getElementById('cart-discount-row');
    if (discRow) discRow.style.display = 'none';
    if (couponRowEl) couponRowEl.style.display = 'none';
    if (giftRowEl) giftRowEl.style.display = 'none';
    if (deliveryEl) deliveryEl.textContent = '৳0';
    if (totalEl) totalEl.textContent = '৳0';
    return;
  }

  if (checkoutSection) checkoutSection.style.display = 'flex';

  const rawSubtotal = STATE.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalDiscount = STATE.cart.reduce((sum, item) => sum + (item.discount || 0) * item.qty, 0);
  const subtotal = Math.max(0, rawSubtotal - totalDiscount);

  let couponDiscount = 0;
  if (STATE.appliedCoupon) {
    const minReq = Number(STATE.appliedCoupon.minOrder) || 0;
    if (subtotal < minReq) {
      const removedCode = STATE.appliedCoupon.code;
      STATE.appliedCoupon = null;
      if (couponFeedback) {
        couponFeedback.style.color = 'var(--ember)';
        couponFeedback.textContent = `Code ${removedCode} requires minimum order of ৳${minReq.toLocaleString()}.`;
      }
    } else {
      if (STATE.appliedCoupon.type === 'percent') {
        couponDiscount = Math.round(subtotal * (Number(STATE.appliedCoupon.value || 0) / 100));
      } else {
        couponDiscount = Math.round(Number(STATE.appliedCoupon.value || 0));
      }
      const maxCap = Number(STATE.appliedCoupon.maxDiscount) || 0;
      if (maxCap > 0) {
        couponDiscount = Math.min(couponDiscount, Math.round(maxCap));
      }
      couponDiscount = Math.min(couponDiscount, subtotal);
      STATE.appliedCoupon.discountAmount = couponDiscount;
    }
  }

  if (couponChip) {
    if (STATE.appliedCoupon && couponDiscount > 0) {
      couponChip.style.display = 'flex';
      if (couponChipCode) couponChipCode.textContent = STATE.appliedCoupon.code;
    } else {
      couponChip.style.display = 'none';
    }
  }

  if (couponRowEl) {
    if (STATE.appliedCoupon && couponDiscount > 0) {
      couponRowEl.style.display = 'flex';
      if (couponCodeEl) couponCodeEl.textContent = STATE.appliedCoupon.code;
      if (couponDiscEl) couponDiscEl.textContent = `-৳${couponDiscount.toLocaleString()}`;
    } else {
      couponRowEl.style.display = 'none';
    }
  }

  if (giftRowEl) {
    giftRowEl.style.display = STATE.giftWrap ? 'flex' : 'none';
  }

  const netSubtotal = Math.max(0, subtotal - couponDiscount);
  const isFreeDelivery = netSubtotal >= 5000;
  const deliveryCost = calculateDelivery(STATE.deliveryZone, netSubtotal);
  const finalTotal = netSubtotal + deliveryCost;

  const discountRowEl = document.getElementById('cart-discount-row');
  const discountValEl = document.getElementById('cart-discounts');
  if (discountRowEl) {
    if (totalDiscount > 0) {
      discountRowEl.style.display = 'flex';
      if (discountValEl) discountValEl.textContent = `-৳${totalDiscount.toLocaleString()}`;
    } else {
      discountRowEl.style.display = 'none';
    }
  }

  itemsContainer.innerHTML = STATE.cart.map((item, index) => {
    const itemTotal = (item.price - (item.discount || 0)) * item.qty;
    const origTotal = item.price * item.qty;
    return `
    <div class="cart-item">
      <div class="cart-item__thumb frame">
        <img src="${generateArtSVG(item.id, 140, 140)}" alt="${escapeHtml(item.name)}" />
      </div>
      <div class="cart-item__details">
        <div style="display:flex;align-items:center;gap:6px">
          <h4>${escapeHtml(item.name)}</h4>
          ${item.isCombo ? `<span class="pill pill--gold" style="font-size:12px;padding:2px 8px">${escapeHtml(item.format?.includes('3x') ? 'Discovery Triptych' : "The Collector's Duet")}</span>` : ''}
        </div>
        <p>${escapeHtml(item.format)} · ${formatRangeLabel(item.range)}</p>
        <div class="cart-item__qty">
          <button type="button" class="btn-qty-minus" data-idx="${index}" aria-label="Decrease quantity">−</button>
          <span style="font-family:var(--font-mono);font-size:12px;font-weight:600">${item.qty}</span>
          <button type="button" class="btn-qty-plus" data-idx="${index}" aria-label="Increase quantity">+</button>
          <button type="button" class="btn-item-remove" data-idx="${index}" style="font-size:12px;color:var(--ember);margin-left:8px;border:none">Remove</button>
        </div>
      </div>
      <div class="cart-item__price" style="text-align:right">
        ${item.discount > 0 ? `<div style="text-decoration:line-through;font-size:12px;color:var(--muted)">৳${origTotal.toLocaleString()}</div>` : ''}
        <div style="font-weight:700">৳${itemTotal.toLocaleString()}</div>
      </div>
    </div>
  `;
  }).join('');

  if (subtotalEl) subtotalEl.textContent = `৳${rawSubtotal.toLocaleString()}`;
  if (deliveryEl) {
    deliveryEl.textContent = isFreeDelivery
      ? 'FREE (Orders ৳5,000+)'
      : `৳${STATE.deliveryFee} (${STATE.deliveryZone === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})`;
  }
  if (totalEl) totalEl.textContent = `৳${finalTotal.toLocaleString()}`;

  // Attach Quantity Adjusters
  itemsContainer.querySelectorAll('.btn-qty-plus').forEach(b => {
    b.addEventListener('click', () => {
      const idx = parseInt(b.dataset.idx, 10);
      if (STATE.cart[idx]) {
        STATE.cart[idx].qty += 1;
        saveCart();
        updateCartBadge();
        renderCart();
      }
    });
  });

  itemsContainer.querySelectorAll('.btn-qty-minus').forEach(b => {
    b.addEventListener('click', () => {
      const idx = parseInt(b.dataset.idx, 10);
      if (STATE.cart[idx]) {
        if (STATE.cart[idx].qty > 1) {
          STATE.cart[idx].qty -= 1;
        } else {
          STATE.cart.splice(idx, 1);
        }
        saveCart();
        updateCartBadge();
        renderCart();
      }
    });
  });

  itemsContainer.querySelectorAll('.btn-item-remove').forEach(b => {
    b.addEventListener('click', () => {
      const idx = parseInt(b.dataset.idx, 10);
      if (STATE.cart[idx]) {
        STATE.cart.splice(idx, 1);
        saveCart();
        updateCartBadge();
        renderCart();
      }
    });
  });
}

function updatePaymentInstructions() {
  const guideEl = document.getElementById('payment-guide');
  const trxBox = document.getElementById('wallet-trx-fields');
  const isWallet = STATE.paymentMethod === 'bkash' || STATE.paymentMethod === 'nagad';
  if (trxBox) {
    trxBox.style.display = isWallet ? 'block' : 'none';
  }
  if (!guideEl) return;
  if (STATE.paymentMethod === 'cod') {
    guideEl.innerHTML = `<strong>Cash on Delivery:</strong> Pay safely in cash to our courier upon doorstep delivery in Dhaka or across Bangladesh.`;
  } else if (STATE.paymentMethod === 'bkash') {
    guideEl.innerHTML = `<strong>bKash Merchant Payment:</strong> Pay to Merchant Account <code>01711-000001</code> using Reference: <code>ORDER</code> and enter your sender wallet &amp; TrxID below.`;
  } else if (STATE.paymentMethod === 'nagad') {
    guideEl.innerHTML = `<strong>Nagad Merchant Payment:</strong> Pay to Merchant Account <code>01711-000001</code> and enter your sender wallet &amp; TrxID below.`;
  }
}

let pendingAuthCallback = null;

function handleCheckoutSubmission() {
  if (!STATE.cart || STATE.cart.length === 0) {
    showToast('Your Scent Bag is empty. Please select a fragrance first.');
    return;
  }

  const nameInput = document.getElementById('cust-name');
  const phoneInput = document.getElementById('cust-phone');
  const cityInput = document.getElementById('cust-city');
  const addressInput = document.getElementById('cust-address');
  const senderPhoneInput = document.getElementById('payment-sender-phone');
  const trxIdInput = document.getElementById('payment-trx-id');
  const giftCheckbox = document.getElementById('cust-gift-wrap');
  const giftNoteInput = document.getElementById('cust-gift-note');

  const name = nameInput?.value.trim() || '';
  const phone = phoneInput?.value.trim() || '';
  const city = cityInput?.value.trim() || '';
  const address = addressInput?.value.trim() || '';
  const notes = document.getElementById('cust-notes')?.value.trim() || '';
  const senderPhone = (senderPhoneInput?.value.trim() || STATE.senderPhone || phone).trim();
  const trxId = (trxIdInput?.value.trim() || STATE.trxId || '').trim();
  const giftWrap = giftCheckbox ? !!giftCheckbox.checked : !!STATE.giftWrap;
  const giftNote = giftWrap ? (giftNoteInput?.value.trim() || STATE.giftNote || '') : '';

  // Reset borders
  [nameInput, phoneInput, cityInput, addressInput, senderPhoneInput, trxIdInput].forEach(inp => {
    if (inp) inp.style.border = '';
  });

  const missingInputs = [];
  if (!name && nameInput) missingInputs.push(nameInput);
  if (!phone && phoneInput) missingInputs.push(phoneInput);
  if (!city && cityInput) missingInputs.push(cityInput);
  if (!address && addressInput) missingInputs.push(addressInput);

  if (missingInputs.length > 0) {
    missingInputs.forEach(inp => {
      inp.style.border = '1px solid var(--ember)';
      inp.addEventListener('input', () => { inp.style.border = ''; }, { once: true });
    });
    missingInputs[0].focus();
    showToast('Please fill out all recipient details (Name, Phone, City, Address) for Bangladesh dispatch.');
    return;
  }

  if (!isValidBangladeshPhone(phone)) {
    if (phoneInput) {
      phoneInput.style.border = '1px solid var(--ember)';
      phoneInput.focus();
      phoneInput.addEventListener('input', () => { phoneInput.style.border = ''; }, { once: true });
    }
    showToast('Please enter a valid Bangladesh mobile number (e.g. 01712-345678).');
    return;
  }

  if (STATE.paymentMethod === 'bkash' || STATE.paymentMethod === 'nagad') {
    const label = STATE.paymentMethod === 'bkash' ? 'bKash' : 'Nagad';
    if (!isValidBangladeshPhone(senderPhone)) {
      if (senderPhoneInput) {
        senderPhoneInput.style.border = '1px solid var(--ember)';
        senderPhoneInput.focus();
      }
      showToast(`Please enter the valid Bangladesh ${label} sender number.`);
      return;
    }
    if (!/^[A-Za-z0-9-]{5,24}$/.test(trxId)) {
      if (trxIdInput) {
        trxIdInput.style.border = '1px solid var(--ember)';
        trxIdInput.focus();
      }
      showToast(`Please enter your ${label} Transaction ID (TrxID, 5–24 alphanumeric characters).`);
      return;
    }
  }

  // Submit Button Loading Lock
  const submitBtn = document.querySelector('#checkout-form button[type="submit"]');
  const originalBtnText = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Dispatching Flacon...';
  }

  function unlockSubmitButton() {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
    }
  }

  const rawSubtotal = STATE.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const comboDiscount = STATE.cart.reduce((sum, item) => sum + (item.discount || 0) * item.qty, 0);
  const subtotal = Math.max(0, rawSubtotal - comboDiscount);
  const couponCode = STATE.appliedCoupon ? STATE.appliedCoupon.code : '';
  const couponDiscount = STATE.appliedCoupon ? (Number(STATE.appliedCoupon.discountAmount) || 0) : 0;
  const netSubtotal = Math.max(0, subtotal - couponDiscount);
  const deliveryCost = calculateDelivery(STATE.deliveryZone, netSubtotal);
  const finalTotal = netSubtotal + deliveryCost;
  const etaHours = STATE.deliveryZone === 'inside_dhaka' ? '24–48 Hours' : '48–72 Hours';

  const orderPayload = {
    customerName: name,
    phone,
    address,
    city,
    zone: STATE.deliveryZone,
    deliveryCost,
    subtotal: netSubtotal,
    discount: comboDiscount + couponDiscount,
    couponCode,
    giftWrap,
    giftNote,
    paymentDetails: (STATE.paymentMethod === 'bkash' || STATE.paymentMethod === 'nagad')
      ? { senderPhone, trxId }
      : null,
    notes,
    finalTotal,
    paymentMethod: STATE.paymentMethod,
    items: STATE.cart.map(i => ({
      id: i.id,
      name: i.name,
      format: i.format,
      price: i.price,
      discount: i.discount || 0,
      qty: i.qty,
      range: i.range,
      isCombo: !!i.isCombo,
      ...(Array.isArray(i.comboIds) ? { comboIds: i.comboIds } : {}),
      ...(i.comboType ? { comboType: i.comboType } : {})
    }))
  };

  fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderPayload)
  })
  .then(res => res.json())
  .then(data => {
    if (!data.ok && data.error) {
      unlockSubmitButton();
      const errText = String(data.error || '');
      if (STATE.appliedCoupon && /(coupon|promotional|promo|minimum order|must be at least)/i.test(errText)) {
        STATE.appliedCoupon = null;
        const couponFeedback = document.getElementById('coupon-feedback');
        if (couponFeedback) {
          couponFeedback.style.color = 'var(--ember)';
          couponFeedback.textContent = errText;
        }
        renderCart();
      }
      showToast('Order failed: ' + errText);
      return;
    }
    const realOrder = data.order || {
      id: `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}`,
      subtotal,
      comboDiscount,
      couponCode,
      couponDiscount,
      giftWrap,
      giftNote,
      paymentDetails: orderPayload.paymentDetails,
      finalTotal
    };
    displayOrderReceipt(realOrder, name, phone, address, city, etaHours, realOrder.finalTotal ?? finalTotal, notes, comboDiscount, subtotal);
  })
  .catch(() => {
    const offlineOrder = {
      id: `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}`,
      subtotal,
      comboDiscount,
      couponCode,
      couponDiscount,
      giftWrap,
      giftNote,
      paymentDetails: orderPayload.paymentDetails,
      finalTotal
    };
    displayOrderReceipt(offlineOrder, name, phone, address, city, etaHours, finalTotal, notes, comboDiscount, subtotal);
  });
}

function displayOrderReceipt(order, name, phone, address, city, etaHours, finalTotal, notes = '', comboDiscount = 0, fallbackSubtotal = 0) {
  const orderId = order.id || `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}`;
  const isGuest = !STATE.currentUser;
  const resolvedSubtotal = Number(order.subtotal ?? fallbackSubtotal) || 0;
  const resolvedComboDiscount = Number(order.comboDiscount ?? comboDiscount) || 0;
  const resolvedCouponCode = order.couponCode || '';
  const resolvedCouponDiscount = Number(order.couponDiscount) || 0;
  const resolvedGiftWrap = !!order.giftWrap;
  const resolvedGiftNote = order.giftNote || '';
  const resolvedTrxId = order.paymentDetails?.trxId || '';
  const invoiceHref = `/api/orders/${encodeURIComponent(orderId)}/invoice?phone=${encodeURIComponent(phone)}`;

  const drawerContent = document.querySelector('.drawer');
  if (drawerContent) {
    drawerContent.innerHTML = `
      <div class="drawer__head">
        <h3 class="drawer__title">Order Confirmed</h3>
        <button class="icon-btn" type="button" data-close-cart aria-label="Close Bag">
          <svg aria-hidden="true"><use href="#i-x"/></svg>
        </button>
      </div>
      <div style="padding:20px;text-align:center">
        <svg style="width:48px;height:48px;color:var(--gold);margin-bottom:14px" aria-hidden="true"><use href="#g-sun"/></svg>
        <div class="pill pill--gold" style="margin-bottom:12px">ORDER CONFIRMED · DHAKA ATELIER</div>
        <h2 style="font-size:var(--fs-h3);margin-bottom:8px">The ritual has begun.</h2>
        <p style="font-size:var(--fs-sm);color:var(--muted)">Order Reference: <strong id="receipt-order-id" style="color:var(--gold-text);font-family:var(--font-mono)">${escapeHtml(orderId)}</strong></p>

        <div style="background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:18px;margin-block:20px;text-align:left">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Customer:</span>
            <strong>${escapeHtml(name)} (${escapeHtml(phone)})</strong>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Destination:</span>
            <strong>${escapeHtml(address)}, ${escapeHtml(city)}</strong>
          </div>
          ${notes ? `
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Order Notes:</span>
            <span style="font-style:italic;max-width:60%;text-align:right">${escapeHtml(notes)}</span>
          </div>` : ''}
          ${resolvedGiftWrap ? `
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs);color:var(--gold-text)">
            <span style="font-weight:600">Wax-Sealed Gift Wrap:</span>
            <strong>Complimentary (৳0)${resolvedGiftNote ? ` · "${escapeHtml(resolvedGiftNote)}"` : ''}</strong>
          </div>` : ''}
          ${resolvedComboDiscount > 0 ? `
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs);color:var(--moss)">
            <span style="font-weight:600">Bundle Savings:</span>
            <strong style="font-family:var(--font-mono)">-৳${resolvedComboDiscount.toLocaleString()}</strong>
          </div>` : ''}
          ${resolvedCouponDiscount > 0 ? `
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs);color:var(--gold-text)">
            <span style="font-weight:600">Promo Courtesy (${escapeHtml(resolvedCouponCode)}):</span>
            <strong style="font-family:var(--font-mono)">-৳${resolvedCouponDiscount.toLocaleString()}</strong>
          </div>` : ''}
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Estimated Arrival:</span>
            <strong>${etaHours}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Payment:</span>
            <strong style="text-transform:uppercase">${escapeHtml(STATE.paymentMethod)}${resolvedTrxId ? ` · TrxID: ${escapeHtml(resolvedTrxId)}` : ''}</strong>
          </div>
          <hr style="border:none;border-top:1px solid var(--line);margin-block:10px" />
          <div style="display:flex;justify-content:space-between;font-size:var(--fs-sm);font-weight:700">
            <span>Total Payable:</span>
            <span style="color:var(--gold-text);font-family:var(--font-mono)">৳${finalTotal.toLocaleString()}</span>
          </div>
        </div>

        <p style="font-size:var(--fs-xs);color:var(--muted);line-height:1.5">
          Our Dhaka concierge is preparing your flacons with protective wax sealing and batch certificates. You will receive an SMS dispatch update on ${escapeHtml(phone)}.
        </p>

        ${isGuest ? `
        <div style="background:var(--paper-warm);border:1px dashed var(--gold);border-radius:12px;padding:14px;margin-top:18px;text-align:center">
          <p style="font-size:12px;font-weight:600;color:var(--ink);margin-bottom:4px">Track your order anytime</p>
          <p style="font-size:11px;color:var(--muted);margin-bottom:10px">Save Order ID <strong class="mono">${escapeHtml(orderId)}</strong> or set a password for concierge chat.</p>
          <button type="button" id="btn-guest-set-password" class="btn btn--gold" style="font-size:12px;padding:8px 18px;min-height:38px;margin:0 auto;justify-content:center">
            Set password to track your order
          </button>
        </div>
        ` : ''}

        <div style="display:flex;flex-direction:column;gap:8px;margin-top:18px">
          <a href="${invoiceHref}" target="_blank" rel="noopener" id="btn-print-order-invoice" class="btn" style="width:100%;justify-content:center;border:1px solid var(--line-strong);background:var(--paper)">
            <svg aria-hidden="true" style="width:15px;height:15px"><use href="#i-printer"/></svg>
            <span>Print Official Invoice</span>
          </a>
          ${!isGuest ? `
          <button type="button" id="btn-view-portal-order" class="btn btn--gold" style="width:100%;justify-content:center">
            View Order &amp; Chat with Concierge
          </button>
          ` : ''}
          <button type="button" id="btn-continue-shopping" class="pill" style="width:100%;justify-content:center;padding:10px">
            Continue Exploring Nefertum
          </button>
        </div>
      </div>
    `;

    drawerContent.querySelector('[data-close-cart]')?.addEventListener('click', () => {
      closeCartDrawer();
    });

    document.getElementById('btn-guest-set-password')?.addEventListener('click', (e) => {
      const regName = document.getElementById('store-reg-name');
      const regPhone = document.getElementById('store-reg-phone');
      if (regName) regName.value = name;
      if (regPhone) regPhone.value = phone;
      switchAuthTab('register');
      closeCartDrawer();
      setTimeout(() => {
        openAuthModal(null, e?.currentTarget);
      }, 350);
    });

    document.getElementById('btn-view-portal-order')?.addEventListener('click', () => {
      closeCartDrawer();
      setTimeout(() => restoreDrawerMarkup(), 400);
      openAccountPortal('orders');
    });

    document.getElementById('btn-continue-shopping')?.addEventListener('click', () => {
      closeCartDrawer();
    });
  }

  // Persist order to local storage for operational record & sync
  try {
    const orderRecord = {
      orderId,
      customerName: name,
      phone,
      address,
      city,
      zone: STATE.deliveryZone,
      deliveryCost: calculateDelivery(STATE.deliveryZone, resolvedSubtotal),
      subtotal: resolvedSubtotal,
      discount: resolvedComboDiscount + resolvedCouponDiscount,
      couponCode: resolvedCouponCode,
      couponDiscount: resolvedCouponDiscount,
      giftWrap: resolvedGiftWrap,
      giftNote: resolvedGiftNote,
      paymentDetails: order.paymentDetails || null,
      notes,
      finalTotal,
      paymentMethod: STATE.paymentMethod,
      items: [...STATE.cart],
      placedAt: new Date().toISOString()
    };
    const stored = JSON.parse(localStorage.getItem('nefertum:orders') || '[]');
    stored.unshift(orderRecord);
    localStorage.setItem('nefertum:orders', JSON.stringify(stored));

    if (typeof window !== 'undefined' && window.$ && window.$.orders) {
      window.$.orders.unshift({
        id: `#${orderId.replace(/[^0-9]/g, '').slice(-5) || '10483'}`,
        customerId: STATE.currentUser ? STATE.currentUser.id : 'c1',
        lines: STATE.cart.map(i => ({ productId: i.id, qty: i.qty, price: i.price })),
        shipping: orderRecord.deliveryCost,
        status: STATE.paymentMethod === 'cod' ? 'pending' : 'paid',
        channel: 'online',
        payment: STATE.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : `${STATE.paymentMethod.toUpperCase()} (${resolvedTrxId || 'Merchant'})`,
        placed: Date.now(),
        address: `${address}, ${city} (Phone: ${phone})`,
        customerName: name
      });
      if (window.$.notices) {
        window.$.notices.unshift({
          id: `n-${Date.now()}`,
          ico: 'cart',
          text: `New order ${orderId} (৳${finalTotal.toLocaleString()}) from ${name}`,
          at: Date.now(),
          unread: true,
          href: '#/orders'
        });
      }
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel('nefertum-sync');
        bc.postMessage({ type: 'ORDER_PLACED', order: orderRecord });
        bc.close();
      } catch (e) {}
    }
  } catch (e) {}

  // Clear cart & transient checkout courtesies
  STATE.cart = [];
  STATE.appliedCoupon = null;
  STATE.giftWrap = false;
  STATE.giftNote = '';
  STATE.trxId = '';
  saveCart();
  updateCartBadge();
  showToast(`Order ${orderId} placed successfully!`);
}

function restoreDrawerMarkup() {
  const drawer = document.querySelector('.drawer');
  if (!drawer) return;
  drawer.innerHTML = `
    <div class="drawer__head">
      <h3 class="drawer__title">Your Scent Bag</h3>
      <button class="icon-btn" type="button" data-close-cart aria-label="Close Bag">
        <svg aria-hidden="true"><use href="#i-x"/></svg>
      </button>
    </div>
    <div class="drawer__items"></div>
    <div class="drawer__checkout">
      <div>
        <label style="font-size:var(--fs-xs);font-weight:600;display:block;margin-bottom:6px">Delivery Destination (Bangladesh):</label>
        <div class="delivery-options">
          <label class="radio-choice">
            <div>
              <input type="radio" name="delivery_zone" value="inside_dhaka" ${STATE.deliveryZone === 'inside_dhaka' ? 'checked' : ''} />
              <strong style="margin-left:6px">Inside Dhaka (৳80)</strong>
              <div style="color:var(--muted);font-size:12px;margin-left:22px">24–48 Hours Express Delivery</div>
            </div>
            <span style="font-family:var(--font-mono);font-weight:600">৳80</span>
          </label>
          <label class="radio-choice">
            <div>
              <input type="radio" name="delivery_zone" value="outside_dhaka" ${STATE.deliveryZone === 'outside_dhaka' ? 'checked' : ''} />
              <strong style="margin-left:6px">Outside Dhaka (৳150)</strong>
              <div style="color:var(--muted);font-size:12px;margin-left:22px">48–72 Hours (Chittagong, Sylhet, etc.)</div>
            </div>
            <span style="font-family:var(--font-mono);font-weight:600">৳150</span>
          </label>
        </div>
      </div>
      <div style="margin-top:6px">
        <label style="font-size:var(--fs-xs);font-weight:600;display:block;margin-bottom:6px">Payment Method:</label>
        <div class="payment-options">
          <label class="radio-choice">
            <div>
              <input type="radio" name="payment_method" value="cod" ${STATE.paymentMethod === 'cod' ? 'checked' : ''} />
              <strong style="margin-left:6px">Cash on Delivery (COD)</strong>
            </div>
            <span style="font-size:12px;color:var(--muted)">Pay upon arrival</span>
          </label>
          <label class="radio-choice">
            <div>
              <input type="radio" name="payment_method" value="bkash" ${STATE.paymentMethod === 'bkash' ? 'checked' : ''} />
              <strong style="margin-left:6px">bKash Payment</strong>
            </div>
            <span class="merchant-badge merchant-badge--bkash">Merchant</span>
          </label>
          <label class="radio-choice">
            <div>
              <input type="radio" name="payment_method" value="nagad" ${STATE.paymentMethod === 'nagad' ? 'checked' : ''} />
              <strong style="margin-left:6px">Nagad Payment</strong>
            </div>
            <span class="merchant-badge merchant-badge--nagad">Merchant</span>
          </label>
        </div>
        <div id="payment-guide" style="font-size:12px;color:var(--muted);margin-top:6px;line-height:1.4">
          <strong>Cash on Delivery:</strong> Pay safely in cash to our courier upon doorstep delivery in Dhaka or across Bangladesh.
        </div>
        <div id="wallet-trx-fields" class="wallet-trx-box" style="display:none">
          <p class="wallet-trx-box__hint">Merchant Settlement: Send payment to <strong class="mono">01711-000001</strong> and enter your sender wallet number &amp; TrxID below.</p>
          <div class="checkout-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label for="payment-sender-phone" class="sr-only">Wallet Sender Number</label>
              <input type="tel" id="payment-sender-phone" placeholder="Sender Wallet (017...)" autocomplete="tel" />
            </div>
            <div>
              <label for="payment-trx-id" class="sr-only">Wallet Transaction ID (TrxID)</label>
              <input type="text" id="payment-trx-id" placeholder="TrxID (e.g. BKS94827X)" maxlength="24" class="mono" />
            </div>
          </div>
        </div>
      </div>
      <form id="checkout-form" style="margin-top:8px" novalidate>
        <div class="checkout-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
          <div><label for="cust-name" class="sr-only">Full Name</label><input type="text" id="cust-name" placeholder="Full Name" required style="padding:8px 12px;border:1px solid var(--line-strong);border-radius:8px;font-size:12px;background:var(--paper)" /></div>
          <div><label for="cust-phone" class="sr-only">Phone (017...)</label><input type="tel" id="cust-phone" placeholder="Phone (017...)" required style="padding:8px 12px;border:1px solid var(--line-strong);border-radius:8px;font-size:12px;background:var(--paper)" /></div>
        </div>
        <div class="checkout-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
          <div>
            <label for="cust-city" class="sr-only">City / Area (e.g. Gulshan, Dhaka)</label>
            <input type="text" id="cust-city" placeholder="City / Area (e.g. Gulshan, Dhaka)" required list="bd-cities-list" style="padding:8px 12px;border:1px solid var(--line-strong);border-radius:8px;font-size:12px;background:var(--paper)" />
            <datalist id="bd-cities-list">
              <option value="Gulshan, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Banani, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Dhanmondi, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Uttara, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Mirpur, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Mohammadpur, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Bashundhara R/A, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Baridhara, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Motijheel, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Old Dhaka, Dhaka">Inside Dhaka (৳80)</option>
              <option value="Chittagong">Outside Dhaka (৳150)</option>
              <option value="Sylhet">Outside Dhaka (৳150)</option>
              <option value="Rajshahi">Outside Dhaka (৳150)</option>
              <option value="Khulna">Outside Dhaka (৳150)</option>
              <option value="Barishal">Outside Dhaka (৳150)</option>
              <option value="Rangpur">Outside Dhaka (৳150)</option>
              <option value="Mymensingh">Outside Dhaka (৳150)</option>
              <option value="Comilla">Outside Dhaka (৳150)</option>
              <option value="Cox's Bazar">Outside Dhaka (৳150)</option>
              <option value="Gazipur">Outside Dhaka (৳150)</option>
              <option value="Narayanganj">Outside Dhaka (৳150)</option>
            </datalist>
          </div>
          <div><label for="cust-address" class="sr-only">Road, House, Flat Address</label><input type="text" id="cust-address" placeholder="Road, House, Flat Address" required style="padding:8px 12px;border:1px solid var(--line-strong);border-radius:8px;font-size:12px;background:var(--paper)" /></div>
        </div>
        <div style="margin-bottom:8px">
          <label for="cust-notes" class="sr-only">Delivery Instructions or Notes</label><textarea id="cust-notes" placeholder="Special delivery instructions or custom formulation notes (optional)" rows="2" style="width:100%;padding:8px 12px;border:1px solid var(--line-strong);border-radius:8px;font-size:12px;background:var(--paper);resize:vertical"></textarea>
        </div>

        <div class="checkout-coupon-box">
          <div class="checkout-coupon-row">
            <label for="coupon-code-input" class="sr-only">Promotional Code</label>
            <input type="text" id="coupon-code-input" placeholder="Promo code (e.g. DECANT8)" maxlength="24" autocomplete="off" />
            <button type="button" id="btn-apply-coupon" class="btn-coupon-apply">Apply</button>
          </div>
          <div id="coupon-applied-chip" class="coupon-applied-chip" style="display:none">
            <span><svg aria-hidden="true"><use href="#i-tag"/></svg> <strong id="coupon-chip-code">DECANT8</strong> applied</span>
            <button type="button" id="btn-remove-coupon" aria-label="Remove promotional code">Remove</button>
          </div>
          <div id="coupon-feedback" class="coupon-feedback" aria-live="polite"></div>
        </div>

        <div class="checkout-gift-box">
          <label class="checkout-gift-toggle" for="cust-gift-wrap">
            <input type="checkbox" id="cust-gift-wrap" />
            <svg aria-hidden="true"><use href="#i-gift"/></svg>
            <span>Atelier Wax-Sealed Gift Wrap — <strong>Complimentary (৳0)</strong></span>
          </label>
          <div id="gift-note-wrap" style="display:none;margin-top:6px">
            <label for="cust-gift-note" class="sr-only">Handwritten Gift Card Note</label>
            <input type="text" id="cust-gift-note" maxlength="240" placeholder="Optional handwritten linen gift card note (max 240 chars)" />
          </div>
        </div>

        <div style="margin-block:12px;border-top:1px solid var(--line);padding-top:10px">
          <div style="display:flex;justify-content:space-between;font-size:var(--fs-xs);margin-bottom:4px">
            <span class="muted">Subtotal:</span>
            <span id="cart-subtotal" style="font-family:var(--font-mono)">৳0</span>
          </div>
          <div id="cart-discount-row" style="display:none;justify-content:space-between;font-size:var(--fs-xs);margin-bottom:4px">
            <span style="color:var(--moss);font-weight:600">Atelier Duet Courtesy:</span>
            <span id="cart-discounts" style="color:var(--moss);font-family:var(--font-mono);font-weight:700">-৳0</span>
          </div>
          <div id="cart-coupon-row" style="display:none;justify-content:space-between;font-size:var(--fs-xs);margin-bottom:4px">
            <span class="muted" style="color:var(--gold-text)">Promo Courtesy (<span id="cart-coupon-code">DECANT8</span>):</span>
            <span id="cart-coupon-discount" style="color:var(--gold-text);font-family:var(--font-mono);font-weight:700">-৳0</span>
          </div>
          <div id="cart-gift-row" style="display:none;justify-content:space-between;font-size:var(--fs-xs);margin-bottom:4px">
            <span class="muted">Wax-Sealed Gift Wrap:</span>
            <span style="color:var(--gold-text);font-family:var(--font-mono)">৳0</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:var(--fs-xs);margin-bottom:8px">
            <span class="muted">Delivery Fee:</span>
            <span id="cart-delivery" style="font-family:var(--font-mono)">৳80</span>
          </div>
          <div class="drawer__total-row">
            <span>Total:</span>
            <span class="total-amount" id="cart-total">৳0</span>
          </div>
        </div>
        <button type="submit" class="btn btn--gold" style="width:100%;justify-content:center;margin-top:8px">
          Place Order &amp; Dispatch Flacon
        </button>
      </form>
    </div>
  `;
  initCartDrawer();
  renderCart();
}

function saveCart() {
  try {
    localStorage.setItem('nefertum:cart', JSON.stringify(STATE.cart));
  } catch (e) {}
}

function loadSavedCart() {
  try {
    const saved = localStorage.getItem('nefertum:cart');
    if (saved) {
      STATE.cart = JSON.parse(saved);
      updateCartBadge();
    }
  } catch (e) {}
}

// -----------------------------------------------------------------------------
// 9. Scent Notes Architecture Explorer Modal (7-Step Decant Ladder + Live Reviews)
// -----------------------------------------------------------------------------
function initNotesModal() {
  const modal = document.getElementById('notes-modal');
  const closeBtn = modal?.querySelector('.modal-card__close');
  closeBtn?.addEventListener('click', () => closeDialog(modal));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeDialog(modal);
  });
}

function renderStarsSvg(rating) {
  const rounded = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<svg aria-hidden="true" style="opacity:${i <= rounded ? 1 : 0.25}"><use href="#i-star"/></svg>`;
  }
  return html;
}

async function loadAndRenderProductReviews(productId, modalContentEl) {
  const sectionEl = modalContentEl?.querySelector('#modal-reviews-section');
  const summaryBadgeEl = modalContentEl?.querySelector('#modal-rating-summary');
  if (!sectionEl) return;

  try {
    const res = await fetch(`/api/reviews/${encodeURIComponent(productId)}`);
    const data = await res.json();
    const reviews = data.reviews || [];
    const totalCount = Number(data.totalCount ?? reviews.length);
    const avg = totalCount > 0 ? Number(data.averageRating || 5).toFixed(1) : '5.0';
    const dist = data.distribution || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

    if (summaryBadgeEl) {
      summaryBadgeEl.innerHTML = totalCount > 0
        ? `<svg aria-hidden="true" style="width:12px;height:12px;vertical-align:-1px;margin-right:3px"><use href="#i-star"/></svg>${avg}/5 (${totalCount} patron ${totalCount === 1 ? 'review' : 'reviews'})`
        : `<svg aria-hidden="true" style="width:12px;height:12px;vertical-align:-1px;margin-right:3px"><use href="#i-star"/></svg>5.0/5 (Atelier Compounded)`;
    }

    const histRows = [5, 4, 3, 2, 1].map(star => {
      const count = Number(dist[star] || 0);
      const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : (star === 5 ? 100 : 0);
      return `
        <div class="hist-row">
          <span style="display:inline-flex;align-items:center;gap:2px">${star}<svg aria-hidden="true" style="width:10px;height:10px;color:var(--gold-text)"><use href="#i-star"/></svg></span>
          <div class="hist-bar-track"><div class="hist-bar-fill" style="width:${pct}%"></div></div>
          <span style="text-align:right">${count}</span>
        </div>
      `;
    }).join('');

    const reviewsListHtml = reviews.length > 0
      ? reviews.map(rev => {
          const dateLabel = rev.createdAt
            ? new Date(rev.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
            : 'Dhaka Patron';
          const revStars = Math.max(1, Math.min(5, Number(rev.rating) || 5));
          return `
            <article class="review-card">
              <div class="review-card__head">
                <div>
                  <strong>${escapeHtml(rev.authorName || 'Patron')}</strong>
                  ${rev.verifiedPurchase ? '<span class="review-verified-pill">Verified Patron</span>' : ''}
                  ${rev.format ? `<span style="font-size:11px;color:var(--muted);margin-left:6px">· ${escapeHtml(rev.format)}</span>` : ''}
                </div>
                <span class="mono" style="font-size:11px;color:var(--gold-text);display:inline-flex;align-items:center;gap:4px"><span style="display:inline-flex;gap:1px;color:var(--gold-text)">${renderStarsSvg(revStars)}</span> · ${escapeHtml(dateLabel)}</span>
              </div>
              ${rev.title ? `<div style="font-weight:600;font-size:12.5px;margin-top:5px;color:var(--ink)">${escapeHtml(rev.title)}</div>` : ''}
              <p style="font-size:12px;color:var(--muted);margin-top:4px;line-height:1.45">${escapeHtml(rev.body || '')}</p>
            </article>
          `;
        }).join('')
      : `<div style="padding:14px;text-align:center;font-size:12px;color:var(--muted);border:1px dashed var(--line-strong);border-radius:10px">Be the first patron in Bangladesh to share your sillage &amp; decant impression on this flacon.</div>`;

    const prefillName = STATE.currentUser?.name ? escapeHtml(STATE.currentUser.name) : '';
    const prefillPhone = STATE.currentUser?.phone ? escapeHtml(STATE.currentUser.phone) : '';

    sectionEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px">
        <h4 style="font-size:var(--fs-sm);font-weight:600;margin:0">Patron Sillage &amp; Decant Impressions</h4>
        <span class="mono" style="font-size:11.5px;color:var(--muted)">${totalCount} recorded</span>
      </div>
      <div class="reviews-summary-grid">
        <div class="reviews-score-big">
          <div class="reviews-score-big__num" id="reviews-avg-num">${avg}</div>
          <div class="reviews-score-big__stars">${renderStarsSvg(avg)}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:4px">${totalCount} ${totalCount === 1 ? 'review' : 'reviews'}</div>
        </div>
        <div class="reviews-histogram">${histRows}</div>
      </div>
      <div class="reviews-list" id="modal-reviews-list">${reviewsListHtml}</div>
      <form class="review-form" id="product-review-form" novalidate>
        <div style="font-size:12px;font-weight:600;color:var(--ink)">Leave a Patron Impression</div>
        <div class="review-form__row">
          <div>
            <label for="review-author-name" class="sr-only">Your Name</label>
            <input type="text" id="review-author-name" placeholder="Your Name" value="${prefillName}" required />
          </div>
          <div>
            <label for="review-author-phone" class="sr-only">Phone (for Verified Patron badge)</label>
            <input type="tel" id="review-author-phone" placeholder="Phone (optional, verifies order)" value="${prefillPhone}" />
          </div>
          <div>
            <label for="review-rating-select" class="sr-only">Rating</label>
            <select id="review-rating-select" aria-label="Star Rating">
              <option value="5">5 / 5 — Sublime</option>
              <option value="4">4 / 5 — Noble</option>
              <option value="3">3 / 5 — Balanced</option>
              <option value="2">2 / 5 — Faint</option>
              <option value="1">1 / 5 — Unsuited</option>
            </select>
          </div>
        </div>
        <div class="review-form__row review-form__row--headline">
          <div>
            <label for="review-title-input" class="sr-only">Headline</label>
            <input type="text" id="review-title-input" placeholder="Short headline (e.g. Remarkable 12h Dhaka longevity)" maxlength="100" />
          </div>
          <div>
            <label for="review-format-select" class="sr-only">Format Worn</label>
            <select id="review-format-select" aria-label="Format worn">
              <option value="10ml Travel Decant">10ml Decant</option>
              <option value="8ml Travel Atomizer">8ml Atomizer</option>
              <option value="5ml Pocket Decant">5ml Decant</option>
              <option value="2ml Discovery Sample">2ml Sample</option>
              <option value="30ml Flacon">30ml Flacon</option>
              <option value="50ml Flacon">Full Flacon</option>
            </select>
          </div>
        </div>
        <div>
          <label for="review-body-input" class="sr-only">Your Review</label>
          <textarea id="review-body-input" rows="2" placeholder="Describe projection, opening notes, and dry-down in Bangladesh weather..." required></textarea>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span id="review-form-feedback" style="font-size:11.5px;color:var(--muted)"></span>
          <button type="submit" id="btn-submit-review" class="pill pill--gold" style="padding:7px 16px;font-size:12px;cursor:pointer">Publish Review</button>
        </div>
      </form>
    `;

    const reviewForm = sectionEl.querySelector('#product-review-form');
    reviewForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const authorName = sectionEl.querySelector('#review-author-name')?.value.trim() || '';
      const phone = sectionEl.querySelector('#review-author-phone')?.value.trim() || '';
      const rating = parseInt(sectionEl.querySelector('#review-rating-select')?.value || '5', 10);
      const title = sectionEl.querySelector('#review-title-input')?.value.trim() || '';
      const format = sectionEl.querySelector('#review-format-select')?.value || '';
      const body = sectionEl.querySelector('#review-body-input')?.value.trim() || '';
      const fb = sectionEl.querySelector('#review-form-feedback');

      if (!authorName || body.length < 4) {
        if (fb) {
          fb.style.color = 'var(--ember)';
          fb.textContent = 'Please enter your name and at least a brief impression.';
        }
        return;
      }

      try {
        const postRes = await fetch('/api/reviews', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId, authorName, phone, rating, title, format, body })
        });
        const postData = await postRes.json();
        if (!postData.ok) {
          if (fb) {
            fb.style.color = 'var(--ember)';
            fb.textContent = postData.error || 'Could not submit review.';
          }
          return;
        }
        showToast('Thank you — your patron impression has been published');
        loadAndRenderProductReviews(productId, modalContentEl);
      } catch (err) {
        if (fb) {
          fb.style.color = 'var(--ember)';
          fb.textContent = 'Network error submitting review.';
        }
      }
    });
  } catch (err) {
    sectionEl.innerHTML = '';
  }
}

export function openNotesModal(fragranceId, preferredSize, trigger) {
  const item = FRAGRANCES[fragranceId] || FRAGRANCES.A1;
  const modal = document.getElementById('notes-modal');
  const content = document.getElementById('notes-modal-content');
  if (!modal || !content) return;

  const bottleVolume = item.volumes?.flacon50 || item.volumes?.bottle || '50ml Flacon';
  const decantVolume = item.volumes?.decant || '10ml Travel Decant';
  const flacon30Volume = item.volumes?.flacon30 || '30ml Flacon';
  const flacon15Volume = item.volumes?.flacon15 || '15ml Flacon';
  const decant8Volume = item.volumes?.decant8 || '8ml Travel Atomizer';
  const decant5Volume = item.volumes?.decant5 || '5ml Pocket Decant';
  const sampleVolume = item.volumes?.sample || '2ml Discovery Sample';

  const bottlePrice = item.prices?.flacon50 || item.prices?.bottle || 2450;
  const decantPrice = item.prices?.decant || 480;
  const flacon30Price = item.prices?.flacon30 || 1450;
  const flacon15Price = item.prices?.flacon15 || 750;
  const decant8Price = item.prices?.decant8 || 390;
  const decant5Price = item.prices?.decant5 || 270;
  const samplePrice = item.prices?.sample || 180;

  const cmpBottle = item.compareAtPrices?.bottle || 0;
  const cmpDecant = item.compareAtPrices?.decant || 0;
  const isSaved = STATE.wardrobe.has(item.id);
  const houseMeta = [item.house, item.gender, (item.seasons || []).join(' / ')].filter(Boolean).join(' · ');

  content.innerHTML = `
    <div class="modal-header-grid">
      <div class="frame modal-header-artwork">
        <img src="${generateArtSVG(item.id, 280, 280)}" alt="${escapeHtml(item.name)}" />
      </div>
      <div>
        <div class="modal-header-pills">
          <span class="pill pill--gold" style="font-size:12px;padding:4px 12px;white-space:nowrap">${escapeHtml(item.rangeLabel || 'Nefertum Expressions')}</span>
          <span class="pill pill--sm modal-family-badge" style="font-size:12px;padding:2px 8px;border-color:var(--gold-text);color:var(--gold-text);font-weight:600">${escapeHtml(item.family || 'Fine Fragrance')}</span>
          <button type="button" class="icon-btn modal-wardrobe-btn${isSaved ? ' is-saved' : ''}" data-wardrobe-id="${item.id}" style="width:32px;height:32px;margin-left:auto;color:${isSaved ? 'var(--ember)' : 'var(--ink)'}" aria-label="Toggle Scent Wardrobe" aria-pressed="${isSaved}" title="Save to Scent Wardrobe">
            <svg style="width:15px;height:15px"><use href="${isSaved ? '#i-heart' : '#i-heart-outline'}"/></svg>
          </button>
        </div>
        <h3 style="font-size:var(--fs-h3);margin-top:6px;font-weight:600">${escapeHtml(item.name)}</h3>
        <p style="font-family:var(--font-mono);font-size:var(--fs-xs);color:var(--gold-text);font-weight:600;margin-top:4px">${escapeHtml(item.concentration)} · ${escapeHtml(item.accord)}</p>
        ${houseMeta ? `<p style="font-size:11.5px;color:var(--muted);margin-top:4px;font-family:var(--font-mono)">${escapeHtml(houseMeta)}</p>` : ''}
        <p style="font-size:var(--fs-xs);color:var(--muted);margin-top:4px">${escapeHtml(item.season || 'Dhaka Signature')}</p>
        <div style="display:flex;align-items:center;gap:12px;margin-top:6px;font-size:12px;flex-wrap:wrap">
          <span id="modal-stock-status" style="color:var(--moss);font-weight:600;display:inline-flex;align-items:center;gap:6px">
            <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--status-up)"></span> In Stock · Dhaka Atelier Reserve (Ready for 24h express dispatch)
          </span>
          <span id="modal-rating-summary" style="color:var(--gold-text);font-weight:600"><svg aria-hidden="true" style="width:12px;height:12px;vertical-align:-1px;margin-right:3px"><use href="#i-star"/></svg>4.9/5 (Verified Patron Reviews)</span>
        </div>
      </div>
    </div>

    <p style="font-size:var(--fs-sm);line-height:1.55;color:var(--muted)">${escapeHtml(item.desc || 'Handcrafted luxury fragrance formulated for deep sillage in Bangladesh.')}</p>

    <!-- Scent Pyramid -->
    <div class="pyramid">
      <div class="pyramid-tier pyramid-tier--top">
        <div class="pyramid-tier__title">
          <span>Top Notes (0 — 15 mins)</span>
          <span style="color:var(--gold-text);font-weight:600">Initial Awakening</span>
        </div>
        <div class="pyramid-tier__notes">${escapeHtml(item.top || 'Calabrian Bergamot, Pink Peppercorn')}</div>
      </div>
      <div class="pyramid-tier pyramid-tier--heart">
        <div class="pyramid-tier__title">
          <span>Heart Notes (15 mins — 4 hours)</span>
          <span style="color:var(--moss)">Sacred Ritual Core</span>
        </div>
        <div class="pyramid-tier__notes">${escapeHtml(item.heart || 'Egyptian Jasmine Sambac, Orris Butter, Frankincense')}</div>
      </div>
      <div class="pyramid-tier pyramid-tier--base">
        <div class="pyramid-tier__title">
          <span>Base Notes (4 — 24+ hours)</span>
          <span style="color:var(--cobalt)">Noble Longevity</span>
        </div>
        <div class="pyramid-tier__notes">${escapeHtml(item.base || 'Rare Ambergris, Mysore Sandalwood, Papyrus Reed')}</div>
      </div>
    </div>

    <!-- 7-Step Decant & Flacon Selection Ladder -->
    <div style="margin-top:24px;border-top:1px solid var(--line);padding-top:20px">
      <h4 style="font-size:var(--fs-sm);font-weight:600;margin-bottom:12px">Select Decant or Full Flacon Format (2ml – 50ml+):</h4>
      <div class="modal-format-grid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(135px, 1fr));gap:10px">
        <button type="button" class="radio-card modal-format-opt is-active" data-format="${escapeHtml(bottleVolume)}" data-price="${bottlePrice}">
          <div>
            <strong>${escapeHtml(bottleVolume)}</strong>
            <div style="color:var(--muted);font-size:12px">Grand Flacon</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">${cmpBottle > bottlePrice ? `<span class="price-compare">৳${cmpBottle.toLocaleString()}</span>` : ''}৳${bottlePrice.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${escapeHtml(decantVolume)}" data-price="${decantPrice}">
          <div>
            <strong>${escapeHtml(decantVolume)}</strong>
            <div style="color:var(--muted);font-size:12px">Travel Flacon</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">${cmpDecant > decantPrice ? `<span class="price-compare">৳${cmpDecant.toLocaleString()}</span>` : ''}৳${decantPrice.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${escapeHtml(flacon30Volume)}" data-price="${flacon30Price}">
          <div>
            <strong>${escapeHtml(flacon30Volume)}</strong>
            <div style="color:var(--gold-text);font-size:12px;font-weight:600">Signature · Popular</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${flacon30Price.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${escapeHtml(flacon15Volume)}" data-price="${flacon15Price}">
          <div>
            <strong>${escapeHtml(flacon15Volume)}</strong>
            <div style="color:var(--muted);font-size:12px">Pocket Flacon</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${flacon15Price.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${escapeHtml(decant8Volume)}" data-price="${decant8Price}">
          <div>
            <strong>${escapeHtml(decant8Volume)}</strong>
            <div style="color:var(--muted);font-size:12px">Fine-Mist Sprayer</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${decant8Price.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${escapeHtml(decant5Volume)}" data-price="${decant5Price}">
          <div>
            <strong>${escapeHtml(decant5Volume)}</strong>
            <div style="color:var(--muted);font-size:12px">Weekender Decant</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${decant5Price.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${escapeHtml(sampleVolume)}" data-price="${samplePrice}">
          <div>
            <strong>${escapeHtml(sampleVolume)}</strong>
            <div style="color:var(--muted);font-size:12px">Discovery Vial</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${samplePrice.toLocaleString()}</div>
        </button>
      </div>

      <!-- Quantity Selector -->
      <div style="margin-top:16px;display:flex;align-items:center;justify-content:space-between">
        <span style="font-size:var(--fs-xs);font-weight:600">Select Quantity:</span>
        <div class="modal-qty-control" style="display:inline-flex;align-items:center;border:1px solid var(--line-strong);border-radius:8px;overflow:hidden">
          <button type="button" id="modal-qty-minus" aria-label="Decrease quantity" style="padding:6px 14px;background:var(--paper-warm);border:none;cursor:pointer;font-size:14px;font-weight:700">−</button>
          <span id="modal-qty-val" style="padding:4px 14px;font-family:var(--font-mono);font-size:13px;font-weight:700">1</span>
          <button type="button" id="modal-qty-plus" aria-label="Increase quantity" style="padding:6px 14px;background:var(--paper-warm);border:none;cursor:pointer;font-size:14px;font-weight:700">+</button>
        </div>
      </div>

      <div class="modal-action-grid">
        <button type="button" id="modal-add-bag" class="btn" style="border:1px solid var(--gold);background:var(--paper);color:var(--ink);justify-content:center">
          Add ${escapeHtml(bottleVolume)} to Bag · ৳${bottlePrice.toLocaleString()}
        </button>
        <button type="button" id="modal-buy-now" class="btn btn--gold" style="justify-content:center">
          Buy Now
        </button>
      </div>
    </div>

    <div class="reviews-section" id="modal-reviews-section"></div>
  `;

  let selectedFormat = bottleVolume;
  let selectedPrice = bottlePrice;
  let selectedQty = 1;

  const addBagBtn = content.querySelector('#modal-add-bag');
  const buyNowBtn = content.querySelector('#modal-buy-now');
  const stockStatusEl = content.querySelector('#modal-stock-status');
  const qtyValEl = content.querySelector('#modal-qty-val');

  function getStockLabel(format) {
    const f = (format || '').toLowerCase();
    if (f.includes('miniature')) {
      return 'In Stock · Authentic Boxed Collector Miniature (Dhaka Vault)';
    }
    if (f.includes('decant') || f.includes('10ml') || f.includes('8ml') || f.includes('5ml')) {
      return 'In Stock · Hand-Decanted Fresh in Gulshan Salon (Ready in 24h)';
    }
    if (f.includes('sample') || f.includes('2ml') || f.includes('discovery') || f.includes('vial')) {
      return 'In Stock · Complimentary Discovery Kit with orders ৳5,000+';
    }
    if (f.includes('30ml')) {
      return 'In Stock · House Signature Flacon (Dhaka Atelier Reserve)';
    }
    if (f.includes('15ml')) {
      return 'In Stock · Pocket Flacon Compounded in Gulshan Studio';
    }
    return 'In Stock · Dhaka Atelier Reserve (Ready for 24h express dispatch)';
  }

  function updateActionButtons() {
    const totalItemPrice = selectedPrice * selectedQty;
    if (addBagBtn) {
      const qtyPrefix = selectedQty > 1 ? `${selectedQty}x ` : '';
      addBagBtn.textContent = `Add ${qtyPrefix}${selectedFormat} to Bag · ৳${totalItemPrice.toLocaleString()}`;
    }
  }

  content.querySelectorAll('.modal-format-opt').forEach(opt => {
    opt.addEventListener('click', () => {
      content.querySelectorAll('.modal-format-opt').forEach(o => o.classList.remove('is-active'));
      opt.classList.add('is-active');
      selectedFormat = opt.dataset.format;
      selectedPrice = parseInt(opt.dataset.price, 10);
      if (stockStatusEl) {
        stockStatusEl.innerHTML = `<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--status-up)"></span> ${getStockLabel(selectedFormat)}`;
      }
      updateActionButtons();
    });
  });

  if (preferredSize) {
    const s = preferredSize.toLowerCase();
    const opts = Array.from(content.querySelectorAll('.modal-format-opt'));
    const matched = opts.find(opt => {
      const fmt = (opt.dataset.format || '').toLowerCase();
      if (s === '15ml') return fmt.includes('15ml');
      if (s === '30ml') return fmt.includes('30ml');
      if (s === '8ml') return fmt.includes('8ml');
      if (s === '5ml') return /(?:^|\D)5ml\b/.test(fmt);
      if (s === '2ml') return fmt.includes('2ml');
      if (s === '50ml') return fmt.includes('50ml') || fmt.includes('flacon') || fmt.includes('bottle');
      return fmt.includes(s);
    });
    if (matched) matched.click();
  }

  content.querySelector('#modal-qty-plus')?.addEventListener('click', () => {
    selectedQty += 1;
    if (qtyValEl) qtyValEl.textContent = selectedQty;
    updateActionButtons();
  });

  content.querySelector('#modal-qty-minus')?.addEventListener('click', () => {
    if (selectedQty > 1) {
      selectedQty -= 1;
      if (qtyValEl) qtyValEl.textContent = selectedQty;
      updateActionButtons();
    }
  });

  content.querySelector('.modal-wardrobe-btn')?.addEventListener('click', () => {
    toggleWardrobeItem(item.id);
  });

  addBagBtn?.addEventListener('click', () => {
    addToCart({
      id: item.id,
      name: item.name,
      format: selectedFormat,
      price: selectedPrice,
      qty: selectedQty,
      range: item.range || 'Expressions'
    });
    closeDialog(modal);
  });

  buyNowBtn?.addEventListener('click', () => {
    addToCart({
      id: item.id,
      name: item.name,
      format: selectedFormat,
      price: selectedPrice,
      qty: selectedQty,
      range: item.range || 'Expressions'
    });
    closeDialog(modal);
    openCartDrawer();
  });

  loadAndRenderProductReviews(item.id, content);
  openDialog(modal, trigger);
}

// -----------------------------------------------------------------------------
// 10. Atelier In-House Custom Series Formulation Modal
// -----------------------------------------------------------------------------
function initAtelierModal() {
  const modal = document.getElementById('atelier-modal');
  const openBtns = document.querySelectorAll('[data-open-atelier]');
  const closeBtn = modal?.querySelector('.modal-card__close');

  openBtns.forEach(b => b.addEventListener('click', (e) => openDialog(modal, e.currentTarget)));
  closeBtn?.addEventListener('click', () => closeDialog(modal));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeDialog(modal);
  });

  const form = document.getElementById('atelier-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('atelier-name')?.value.trim();
    const phone = document.getElementById('atelier-phone')?.value.trim();
    const family = document.getElementById('atelier-family')?.value;
    const occasion = document.getElementById('atelier-occasion')?.value || 'Signature Daily';
    const notesPref = document.getElementById('atelier-notes-pref')?.value.trim() || 'Custom formulation request';
    const email = document.getElementById('atelier-email')?.value.trim() || '';
    const inscription = document.getElementById('atelier-inscription')?.value.trim() || '';
    const loc = form.querySelector('input[name="consult_loc"]:checked')?.value || 'gulshan';

    if (!name || !phone) {
      showToast('Please provide your name and phone number.');
      return;
    }

    if (!isValidBangladeshPhone(phone)) {
      showToast('Please enter a valid Bangladesh phone number (e.g. 01712-345678).');
      document.getElementById('atelier-phone')?.focus();
      return;
    }

    try {
      const brief = {
        id: `AT-DHAKA-${Date.now()}`,
        name,
        phone,
        email,
        family,
        occasion,
        notesPref,
        inscription,
        consultationType: loc,
        status: 'Enquiry',
        timestamp: new Date().toISOString()
      };
      const stored = JSON.parse(localStorage.getItem('nefertum:atelier_briefs') || '[]');
      stored.unshift(brief);
      localStorage.setItem('nefertum:atelier_briefs', JSON.stringify(stored));

      // Push to Atelier Kanban workflow if active
      if (typeof window !== 'undefined' && window.$ && window.$.boards && window.$.boards[0]) {
        const board = window.$.boards[0];
        if (board.cols && board.cols[0]) {
          board.cols[0].cards.unshift({
            id: `k-at-${Date.now()}`,
            title: `In-House Custom Formulation: ${name} (${occasion})`,
            tag: 'Atelier',
            who: 'NF',
            av: 'NF',
            due: Date.now() + 14 * 86400000,
            days: 14,
            files: 1,
            tasks: 4,
            total: 4,
            done: 0,
            comments: 1,
            desc: `Client: ${name}. Phone: ${phone}. Email: ${email}. Accord: ${family}. Inscription: ${inscription}. Preference: ${notesPref}. Series: In-House Dhaka Atelier Compounding.`
          });
        }
      }

      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel('nefertum-sync');
          bc.postMessage({ type: 'ATELIER_BRIEF', brief });
          bc.close();
        } catch (e) {}
      }
    } catch (err) {}

    showToast(`In-house custom formulation reserved for ${name}. Nefertum Dhaka atelier perfumer will contact you on ${phone}.`);
    closeDialog(modal);
    form.reset();
  });
}

// -----------------------------------------------------------------------------
// 11. Smooth Navigation & Anchors
// -----------------------------------------------------------------------------
function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', (e) => {
      const targetId = link.getAttribute('href');
      if (targetId === '#' || targetId === '#top') {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const target = document.querySelector(targetId);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
}

// -----------------------------------------------------------------------------
// 12. Marquee Interactivity & Offscreen Pause
// -----------------------------------------------------------------------------
function initMarqueeObservers() {
  const marquees = document.querySelectorAll('.marquee, .band__marquee');
  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      entry.target.classList.toggle('is-off', !entry.isIntersecting);
    });
  }, { threshold: 0.1 });

  marquees.forEach(m => observer.observe(m));
}

// -----------------------------------------------------------------------------
// 13. Global Keyboard Shortcuts (Escape to Close Modals)
// -----------------------------------------------------------------------------
function initGlobalKeyboard() {
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalSearchModal();
      return;
    }
    if (e.key === 'Escape') {
      if (dialogStack.length > 0) {
        closeDialog(dialogStack[dialogStack.length - 1].dialog);
        return;
      }
      const openModal = document.querySelector('.modal-overlay.is-open, .drawer.is-open, .wardrobe-drawer.is-open, .mobile-nav.is-open');
      if (openModal) {
        closeDialog(openModal);
      }
    }
  });
}

// -----------------------------------------------------------------------------
// 14. Deep Anchor Routing for Range Tabs
// -----------------------------------------------------------------------------
function initHashRouting() {
  function handleHash() {
    const hash = window.location.hash.toLowerCase();
    if (hash === '#atelier') {
      const tab = document.getElementById('tab-atelier');
      if (tab) tab.click();
    } else if (hash === '#curated') {
      const tab = document.getElementById('tab-curated');
      if (tab) tab.click();
    } else if (hash === '#expressions') {
      const tab = document.getElementById('tab-expressions');
      if (tab) tab.click();
    } else if (hash === '#vault') {
      const tab = document.getElementById('tab-vault');
      if (tab) tab.click();
    }
  }

  window.addEventListener('hashchange', handleHash);
  if (window.location.hash) {
    handleHash();
  }
}

// -----------------------------------------------------------------------------
// 15. Dhaka Atelier Live Clock (Asia/Dhaka)
// -----------------------------------------------------------------------------
function initDhakaClock() {
  const clockEl = document.querySelector('.nav__city span:last-child');
  if (!clockEl) return;

  function updateClock() {
    try {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
      clockEl.textContent = `Dhaka · ৳ BDT · ${timeStr}`;
    } catch (e) {
      clockEl.textContent = 'Dhaka · ৳ BDT';
    }
  }

  updateClock();
  setInterval(updateClock, 30000);
}

// -----------------------------------------------------------------------------
// 16. Storefront Auth, Patron Account Portal & Order Concierge Chat
// -----------------------------------------------------------------------------
export function openAuthModal(callback, trigger) {
  pendingAuthCallback = typeof callback === 'function' ? callback : null;
  const modal = document.getElementById('auth-modal');
  const alertEl = document.getElementById('auth-alert');
  if (alertEl) { alertEl.style.display = 'none'; alertEl.textContent = ''; }
  openDialog(modal, trigger);
}

export function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  closeDialog(modal);
}

export function switchAuthTab(tab) {
  const loginTab = document.getElementById('tab-auth-login');
  const regTab = document.getElementById('tab-auth-register');
  const loginForm = document.getElementById('store-login-form');
  const regForm = document.getElementById('store-register-form');
  const title = document.getElementById('auth-modal-title');
  const alertEl = document.getElementById('auth-alert');
  if (alertEl) alertEl.style.display = 'none';

  if (tab === 'login') {
    loginTab?.classList.add('is-active');
    loginTab?.style.setProperty('border-bottom', '2px solid var(--gold)');
    loginTab?.style.setProperty('color', 'var(--ink)');
    regTab?.classList.remove('is-active');
    regTab?.style.setProperty('border-bottom', 'none');
    regTab?.style.setProperty('color', 'var(--muted)');
    if (loginForm) loginForm.style.display = 'block';
    if (regForm) regForm.style.display = 'none';
    if (title) title.textContent = 'Enter the Sanctuary';
  } else {
    regTab?.classList.add('is-active');
    regTab?.style.setProperty('border-bottom', '2px solid var(--gold)');
    regTab?.style.setProperty('color', 'var(--ink)');
    loginTab?.classList.remove('is-active');
    loginTab?.style.setProperty('border-bottom', 'none');
    loginTab?.style.setProperty('color', 'var(--muted)');
    if (loginForm) loginForm.style.display = 'none';
    if (regForm) regForm.style.display = 'block';
    if (title) title.textContent = 'Join the Scent Circle';
  }
}

export function openAccountPortal(defaultTab = 'orders', trigger) {
  if (!STATE.currentUser) {
    openAuthModal(() => openAccountPortal(defaultTab, trigger), trigger);
    return;
  }
  const modal = document.getElementById('account-portal-modal');
  const nameEl = document.getElementById('portal-user-name');
  const emailEl = document.getElementById('portal-user-email');
  if (nameEl) nameEl.textContent = STATE.currentUser.name || 'Patron Sanctuary';
  if (emailEl) emailEl.textContent = `${STATE.currentUser.email} · Role: ${STATE.currentUser.role.toUpperCase()}`;

  populateAddressForm();
  populateProfileForm();
  switchPortalTab(defaultTab);
  openDialog(modal, trigger);
}

export function closeAccountPortal() {
  const modal = document.getElementById('account-portal-modal');
  closeDialog(modal);
}

export function switchPortalTab(targetView) {
  const tabs = document.querySelectorAll('.portal-nav-btn');
  const views = document.querySelectorAll('.portal-view');

  tabs.forEach(tab => {
    const isTarget = tab.dataset.target === `portal-view-${targetView}` || tab.id === `portal-tab-${targetView}`;
    tab.classList.toggle('pill--gold', isTarget);
  });

  views.forEach(v => {
    v.style.display = (v.id === `portal-view-${targetView}`) ? 'block' : 'none';
  });

  if (targetView === 'orders') {
    loadCustomerOrders();
  }
}

function loadCustomerOrders() {
  const container = document.getElementById('portal-orders-list');
  if (!container) return;
  container.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted)">Retrieving your order records...</div>';

  fetch('/api/orders')
    .then(r => r.json())
    .then(data => {
      const orders = data.orders || [];
      if (orders.length === 0) {
        container.innerHTML = `
          <div style="text-align:center;padding:32px 16px;color:var(--muted)">
            <svg style="width:36px;height:36px;color:var(--gold);margin-bottom:8px" aria-hidden="true"><use href="#g-lotus"/></svg>
            <p style="font-weight:600;color:var(--ink)">No orders placed yet.</p>
            <p style="font-size:12px;margin-top:4px">Your custom series bottles and fine extraits will appear here.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = orders.map(ord => {
        const statusColors = {
          pending: 'var(--gold-text)',
          paid: 'var(--cobalt)',
          packed: 'var(--gold-text)',
          shipped: 'var(--moss)',
          confirmed: 'var(--cobalt)',
          dispatched: 'var(--moss)',
          delivered: 'var(--moss)',
          cancelled: 'var(--ember)'
        };
        const statusColor = statusColors[ord.status] || 'var(--gold)';
        const dateStr = new Date(ord.createdAt || ord.placedAt || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        const itemsList = (ord.items || []).map(i => `${i.qty}x ${escapeHtml(i.name)} (${escapeHtml(i.format)})`).join(', ');
        const trxTag = ord.paymentDetails?.trxId ? ` · TrxID: ${escapeHtml(ord.paymentDetails.trxId)}` : '';

        return `
          <div class="portal-order-card" style="background:var(--paper-warm);border:1px solid var(--line);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <strong class="order-card-id" style="font-family:var(--font-mono);font-size:13px;color:var(--gold-text)">${escapeHtml(ord.id)}</strong>
                <span style="font-size:12px;color:var(--muted);margin-left:8px">${dateStr}</span>
              </div>
              <span class="pill" style="font-size:12px;padding:2px 8px;text-transform:uppercase;color:${statusColor};border-color:${statusColor}">${escapeHtml(ord.status || 'pending')}</span>
            </div>
            <div style="font-size:12px;color:var(--ink);line-height:1.4">
              ${itemsList || 'Fragrance Flacon'}
            </div>
            ${ord.notes ? `<div style="font-size:12px;color:var(--muted);font-style:italic">Order Notes: "${escapeHtml(ord.notes)}"</div>` : ''}
            ${ord.giftWrap ? `<div style="font-size:12px;color:var(--gold-text);font-weight:600">Wax-Sealed Gift Wrap: Complimentary (৳0)${ord.giftNote ? ` · "${escapeHtml(ord.giftNote)}"` : ''}</div>` : ''}
            ${ord.couponCode ? `<div style="font-size:12px;color:var(--gold-text);font-weight:600">Promo Courtesy (${escapeHtml(ord.couponCode)}): -৳${Number(ord.couponDiscount || 0).toLocaleString()}</div>` : ''}
            ${ord.discount ? `<div style="font-size:12px;color:var(--moss);font-weight:600">Total Savings: -৳${Number(ord.discount).toLocaleString()}</div>` : ''}
            <div style="font-size:12px;color:var(--muted)">Deliver to: ${escapeHtml(ord.address || '')}, ${escapeHtml(ord.city || '')}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--muted);border-top:1px solid var(--line);padding-top:8px">
              <span>Total: <strong style="font-family:var(--font-mono);color:var(--ink)">৳${(ord.finalTotal || ord.total || 0).toLocaleString()}</strong> (${escapeHtml(ord.paymentMethod?.toUpperCase() || 'COD')}${trxTag})</span>
              <div style="display:flex;gap:6px;align-items:center">
                <a href="/api/orders/${encodeURIComponent(ord.id)}/invoice" target="_blank" rel="noopener" class="pill" style="font-size:11.5px;padding:5px 11px">
                  <svg aria-hidden="true" style="width:12px;height:12px"><use href="#i-printer"/></svg>
                  <span>Invoice</span>
                </a>
                <button type="button" class="btn btn--gold btn-open-order-chat" data-order-id="${escapeHtml(ord.id)}" style="font-size:12px;padding:6px 14px">
                  Chat with Concierge
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('');

      container.querySelectorAll('.btn-open-order-chat').forEach(btn => {
        btn.addEventListener('click', (e) => {
          openOrderChat(btn.dataset.orderId, e.currentTarget);
        });
      });
    })
    .catch(() => {
      container.innerHTML = '<div style="padding:20px;text-align:center;color:var(--ember)">Failed to load orders. Please try again.</div>';
    });
}

function populateAddressForm() {
  if (!STATE.currentUser) return;
  const inside = STATE.currentUser.addresses?.insideDhaka || {};
  const outside = STATE.currentUser.addresses?.outsideDhaka || {};

  const inCity = document.getElementById('addr-inside-city');
  const inDetail = document.getElementById('addr-inside-detail');
  const outCity = document.getElementById('addr-outside-city');
  const outDetail = document.getElementById('addr-outside-detail');

  if (inCity) inCity.value = inside.city || '';
  if (inDetail) inDetail.value = inside.detail || '';
  if (outCity) outCity.value = outside.city || '';
  if (outDetail) outDetail.value = outside.detail || '';
}

function populateProfileForm() {
  if (!STATE.currentUser) return;
  const nameEl = document.getElementById('portal-prof-name');
  const phoneEl = document.getElementById('portal-prof-phone');
  if (nameEl) nameEl.value = STATE.currentUser.name || '';
  if (phoneEl) phoneEl.value = STATE.currentUser.phone || '';
}

export function openOrderChat(orderId, trigger) {
  STATE.activeChatOrderId = orderId;
  const modal = document.getElementById('order-chat-modal');
  const title = document.getElementById('chat-order-title');
  if (title) title.textContent = `Order Concierge · ${orderId}`;
  openDialog(modal, trigger);
  loadOrderChatMessages(orderId);
}

export function closeOrderChat() {
  const modal = document.getElementById('order-chat-modal');
  closeDialog(modal);
  STATE.activeChatOrderId = null;
}

function loadOrderChatMessages(orderId) {
  const container = document.getElementById('order-chat-messages');
  if (!container) return;
  container.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:12px;padding:20px">Connecting to concierge channel...</div>';

  fetch(`/api/chat/${orderId}`)
    .then(r => r.json())
    .then(data => {
      const messages = data.messages || [];
      if (messages.length === 0) {
        container.innerHTML = `
          <div style="text-align:center;color:var(--muted);font-size:12px;padding:24px">
            <p style="font-weight:600;color:var(--ink);margin-bottom:4px">Olfactory Concierge Channel</p>
            <p>Direct staff communication for Order ${orderId}. Inquire about dispatch, custom maceration, or batch seals.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = messages.map(m => {
        const isSelf = STATE.currentUser && (m.senderId === STATE.currentUser.id || m.senderRole === 'customer');
        const bubbleBg = isSelf ? 'rgba(197,155,39,0.18)' : 'var(--paper-warm)';
        const align = isSelf ? 'flex-end' : 'flex-start';
        const senderName = isSelf ? 'You' : `${m.senderName || 'Atelier Concierge'} (${(m.senderRole || 'staff').toUpperCase()})`;
        const timeStr = new Date(m.createdAt || Date.now()).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        return `
          <div class="chat-message-bubble" style="align-self:${align};max-width:80%;background:${bubbleBg};border:1px solid var(--line);border-radius:12px;padding:8px 12px;font-size:12px">
            <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;color:var(--muted);margin-bottom:4px">
              <span style="font-weight:600;color:var(--ink)">${escapeHtml(senderName)}</span>
              <span>${timeStr}</span>
            </div>
            <div style="color:var(--ink);line-height:1.4">${escapeHtml(m.text || m.message || '')}</div>
          </div>
        `;
      }).join('');
      container.scrollTop = container.scrollHeight;
    })
    .catch(() => {
      container.innerHTML = '<div style="color:var(--ember);font-size:12px;text-align:center;padding:20px">Failed to load chat messages.</div>';
    });
}

function updateNavAuthUI() {
  const label = document.getElementById('nav-auth-label');
  if (label) {
    if (STATE.currentUser) {
      const firstName = STATE.currentUser.name ? STATE.currentUser.name.split(' ')[0] : 'Account';
      label.textContent = firstName;
    } else {
      label.textContent = 'Sign In';
    }
  }
  if (window.__updateConciergeChatUI) {
    window.__updateConciergeChatUI();
  }
}

function initAuthAndAccount() {
  // Check active session on server
  fetch('/api/auth/me')
    .then(r => r.json())
    .then(data => {
      if (data.ok && data.user) {
        STATE.currentUser = data.user;
        mergeUserWardrobe(data.user);
        updateNavAuthUI();
      }
    })
    .catch(() => {});

  // Nav auth button
  document.getElementById('nav-auth-btn')?.addEventListener('click', (e) => {
    if (STATE.currentUser) {
      openAccountPortal('orders', e.currentTarget);
    } else {
      openAuthModal(null, e.currentTarget);
    }
  });

  // Modal dismiss buttons
  document.querySelector('#auth-modal .modal-card__close')?.addEventListener('click', closeAuthModal);
  document.querySelector('#account-portal-modal .modal-card__close')?.addEventListener('click', closeAccountPortal);
  document.querySelector('#order-chat-modal .modal-card__close')?.addEventListener('click', closeOrderChat);

  // Modal backdrop click dismiss
  document.getElementById('auth-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'auth-modal') closeAuthModal();
  });
  document.getElementById('account-portal-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'account-portal-modal') closeAccountPortal();
  });
  document.getElementById('order-chat-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'order-chat-modal') closeOrderChat();
  });

  // Tab switching inside auth modal
  document.getElementById('tab-auth-login')?.addEventListener('click', () => switchAuthTab('login'));
  document.getElementById('tab-auth-register')?.addEventListener('click', () => switchAuthTab('register'));

  // Quick fill customer button for instant demo
  document.getElementById('quick-fill-customer')?.addEventListener('click', () => {
    const emailEl = document.getElementById('store-login-email');
    const passEl = document.getElementById('store-login-pass');
    if (emailEl) emailEl.value = 'customer@nefertum.com.bd';
    if (passEl) passEl.value = 'Customer@2026';
  });

  // Store login form submission
  document.getElementById('store-login-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('store-login-email')?.value.trim();
    const password = document.getElementById('store-login-pass')?.value;
    const alertEl = document.getElementById('auth-alert');

    fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    })
    .then(r => r.json())
    .then(data => {
      if (!data.ok) {
        if (alertEl) {
          alertEl.style.display = 'block';
          alertEl.style.background = '#fef2f2';
          alertEl.style.color = '#b91c1c';
          alertEl.textContent = data.error || 'Invalid credentials';
        }
        return;
      }
      STATE.currentUser = data.user;
      mergeUserWardrobe(data.user);
      updateNavAuthUI();
      closeAuthModal();
      showToast(`Welcome back, ${data.user.name}`);
      if (pendingAuthCallback) {
        const cb = pendingAuthCallback;
        pendingAuthCallback = null;
        cb();
      }
    })
    .catch(() => {
      if (alertEl) {
        alertEl.style.display = 'block';
        alertEl.style.background = '#fef2f2';
        alertEl.style.color = '#b91c1c';
        alertEl.textContent = 'Connection error. Please try again.';
      }
    });
  });

  // Store register form submission
  document.getElementById('store-register-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('store-reg-name')?.value.trim();
    const email = document.getElementById('store-reg-email')?.value.trim();
    const phone = document.getElementById('store-reg-phone')?.value.trim();
    const password = document.getElementById('store-reg-pass')?.value;
    const alertEl = document.getElementById('auth-alert');

    if (!isValidBangladeshPhone(phone)) {
      if (alertEl) {
        alertEl.style.display = 'block';
        alertEl.style.background = '#fef2f2';
        alertEl.style.color = '#b91c1c';
        alertEl.textContent = 'Please enter a valid Bangladesh mobile number (e.g. 01712-345678).';
      }
      return;
    }

    fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, phone, password })
    })
    .then(r => r.json())
    .then(data => {
      if (!data.ok) {
        if (alertEl) {
          alertEl.style.display = 'block';
          alertEl.style.background = '#fef2f2';
          alertEl.style.color = '#b91c1c';
          alertEl.textContent = data.error || 'Registration failed';
        }
        return;
      }
      STATE.currentUser = data.user;
      mergeUserWardrobe(data.user);
      updateNavAuthUI();
      closeAuthModal();
      showToast(`Welcome to Nefertum, ${data.user.name}`);
      if (pendingAuthCallback) {
        const cb = pendingAuthCallback;
        pendingAuthCallback = null;
        cb();
      }
    })
    .catch(() => {
      if (alertEl) {
        alertEl.style.display = 'block';
        alertEl.style.background = '#fef2f2';
        alertEl.style.color = '#b91c1c';
        alertEl.textContent = 'Connection error during registration.';
      }
    });
  });

  // Account Portal Tab Navigation
  document.querySelectorAll('.portal-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target?.replace('portal-view-', '');
      if (target) switchPortalTab(target);
    });
  });

  // Account Portal Sign Out
  document.getElementById('btn-portal-signout')?.addEventListener('click', () => {
    fetch('/api/auth/logout', { method: 'POST' })
      .finally(() => {
        STATE.currentUser = null;
        updateNavAuthUI();
        closeAccountPortal();
        showToast('Signed out of Nefertum account');
      });
  });

  // Saved Delivery Addresses Form Submission
  document.getElementById('portal-addresses-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inCity = document.getElementById('addr-inside-city')?.value.trim();
    const inDetail = document.getElementById('addr-inside-detail')?.value.trim();
    const outCity = document.getElementById('addr-outside-city')?.value.trim();
    const outDetail = document.getElementById('addr-outside-detail')?.value.trim();

    fetch('/api/customer/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        addresses: {
          insideDhaka: { city: inCity, detail: inDetail },
          outsideDhaka: { city: outCity, detail: outDetail }
        }
      })
    })
    .then(r => r.json())
    .then(data => {
      if (data.ok && data.user) {
        STATE.currentUser = data.user;
        showToast('Delivery addresses saved successfully ✨');
      } else {
        showToast(data.error || 'Failed to save addresses');
      }
    });
  });

  // Profile Form Submission
  document.getElementById('portal-profile-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('portal-prof-name')?.value.trim();
    const phone = document.getElementById('portal-prof-phone')?.value.trim();

    fetch('/api/customer/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, phone })
    })
    .then(r => r.json())
    .then(data => {
      if (data.ok && data.user) {
        STATE.currentUser = data.user;
        updateNavAuthUI();
        const nameEl = document.getElementById('portal-user-name');
        if (nameEl) nameEl.textContent = data.user.name;
        showToast('Profile updated successfully');
      } else {
        showToast(data.error || 'Failed to update profile');
      }
    });
  });

  // Order Chat Form Submission
  document.getElementById('order-chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('order-chat-input');
    const msg = input?.value.trim();
    if (!msg || !STATE.activeChatOrderId) return;

    fetch(`/api/chat/${STATE.activeChatOrderId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg })
    })
    .then(r => r.json())
    .then(data => {
      if (data.ok) {
        if (input) input.value = '';
        loadOrderChatMessages(STATE.activeChatOrderId);
      } else {
        showToast(data.error || 'Could not send message');
      }
    });
  });

  // Real-time Chat Sync BroadcastChannel Listener
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('nefertum-sync');
      bc.onmessage = (evt) => {
        if (evt.data && evt.data.type === 'NEW_CHAT_MESSAGE') {
          if (STATE.activeChatOrderId && evt.data.orderId === STATE.activeChatOrderId) {
            loadOrderChatMessages(STATE.activeChatOrderId);
          }
        }
      };
    } catch (e) {}
  }
}

// -----------------------------------------------------------------------------
// 17. Atelier Combo Offers Builder
// -----------------------------------------------------------------------------
export function initComboOffers() {
  const modal = document.getElementById('combo-modal');
  const openBtns = document.querySelectorAll('.btn-open-combo');
  const closeBtn = modal?.querySelector('.modal-card__close');
  if (!modal) return;

  closeBtn?.addEventListener('click', () => closeDialog(modal));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeDialog(modal);
  });

  const select1 = document.getElementById('combo-frag-1');
  const select2 = document.getElementById('combo-frag-2');
  const select3 = document.getElementById('combo-frag-3');
  const select3Wrap = document.getElementById('combo-frag-3-wrap');
  const titleEl = document.getElementById('combo-modal-title');
  const descEl = document.getElementById('combo-modal-desc');
  const standardPriceEl = document.getElementById('combo-standard-price');
  const savingsTextEl = document.getElementById('combo-savings-text');
  const finalPriceEl = document.getElementById('combo-final-price');
  const addBagBtn = document.getElementById('btn-add-combo-bag');
  const buyNowBtn = document.getElementById('btn-buy-now-combo');
  const visualPreviewWrap = document.getElementById('combo-visual-preview');
  const previewImg1 = document.getElementById('combo-preview-img-1');
  const previewName1 = document.getElementById('combo-preview-name-1');
  const previewImg2 = document.getElementById('combo-preview-img-2');
  const previewName2 = document.getElementById('combo-preview-name-2');
  const harmonyTextEl = document.getElementById('combo-harmony-text');

  let currentComboType = 'duo';

  function populateOptions(type) {
    const frags = RANGE_DATA.expressions || [];
    const optionsHtml = frags.map(f => {
      const price = type === 'duo' ? f.price : (FRAGRANCES[f.id]?.prices?.decant || 480);
      return `<option value="${f.id}" data-price="${price}" data-name="${escapeHtml(f.name)}">${escapeHtml(f.name)} (৳${price.toLocaleString()})</option>`;
    }).join('');

    if (select1) select1.innerHTML = optionsHtml;
    if (select2) {
      select2.innerHTML = optionsHtml;
      if (select2.options.length > 1) select2.selectedIndex = 1;
    }
    if (select3) {
      select3.innerHTML = optionsHtml;
      if (select3.options.length > 2) select3.selectedIndex = 2;
    }
  }

  function recalculateCombo() {
    const opt1 = select1?.selectedOptions[0];
    const opt2 = select2?.selectedOptions[0];
    const id1 = select1?.value || 'A1';
    const id2 = select2?.value || 'A2';
    const name1 = opt1?.dataset.name || 'Lotus Sacré';
    const name2 = opt2?.dataset.name || 'Smoked Agarwood 1984';
    const p1 = parseInt(opt1?.dataset.price || '0', 10);
    const p2 = parseInt(opt2?.dataset.price || '0', 10);

    let rawPrice = p1 + p2;
    let savings = 0;
    let finalPrice = rawPrice;

    if (currentComboType === 'duo') {
      savings = 400; // Flat ৳400 off for duo flacons
      finalPrice = Math.max(0, rawPrice - savings);
      if (visualPreviewWrap) visualPreviewWrap.style.display = 'flex';
      if (previewImg1) previewImg1.src = generateArtSVG(id1, 180, 180);
      if (previewName1) previewName1.textContent = name1;
      if (previewImg2) previewImg2.src = generateArtSVG(id2, 180, 180);
      if (previewName2) previewName2.textContent = name2;
      if (harmonyTextEl) {
        const frag1 = FRAGRANCES[id1] || {};
        const frag2 = FRAGRANCES[id2] || {};
        harmonyTextEl.textContent = `Harmonious Layering Diptych: ${frag1.accord || name1} & ${frag2.accord || name2}`;
        harmonyTextEl.style.display = 'block';
      }
    } else {
      const opt3 = select3?.selectedOptions[0];
      const p3 = parseInt(opt3?.dataset.price || '0', 10);
      rawPrice = p1 + p2 + p3;
      finalPrice = 1250; // Fixed bundle price ৳1,250 for Decant Trio
      savings = Math.max(0, rawPrice - finalPrice);
      if (visualPreviewWrap) visualPreviewWrap.style.display = 'none';
      if (harmonyTextEl) {
        harmonyTextEl.textContent = 'Discovery Coffret: Three 10ml Hand-Decanted Travel Vials';
        harmonyTextEl.style.display = 'block';
      }
    }

    if (standardPriceEl) standardPriceEl.textContent = `৳${rawPrice.toLocaleString()}`;
    if (savingsTextEl) savingsTextEl.textContent = `-৳${savings.toLocaleString()}`;
    if (finalPriceEl) finalPriceEl.textContent = `৳${finalPrice.toLocaleString()}`;
  }

  select1?.addEventListener('change', recalculateCombo);
  select2?.addEventListener('change', recalculateCombo);
  select3?.addEventListener('change', recalculateCombo);

  openBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const type = btn.dataset.comboType || 'duo';
      currentComboType = type;
      if (type === 'duo') {
        if (titleEl) titleEl.textContent = "The Collector's Duet (Save ৳400)";
        if (descEl) descEl.textContent = 'Harmonize two signature flacons into an evocative olfactory layering diptych, accompanied by Atelier Duet Courtesy (-৳400) and presentation coffret.';
        if (select3Wrap) select3Wrap.style.display = 'none';
      } else {
        if (titleEl) titleEl.textContent = 'Curate Discovery Triptych (৳1,250)';
        if (descEl) descEl.textContent = 'Select any three 10ml travel decants from our artisanal collection for a curated discovery coffret at ৳1,250.';
        if (select3Wrap) select3Wrap.style.display = 'block';
      }
      populateOptions(type);
      recalculateCombo();
      openDialog(modal, e.currentTarget);
    });
  });

  function getSelectedComboData() {
    const opt1 = select1?.selectedOptions[0];
    const opt2 = select2?.selectedOptions[0];
    const id1 = opt1?.value || 'A1';
    const id2 = opt2?.value || 'A2';
    const name1 = opt1?.dataset.name || 'Lotus Sacré';
    const name2 = opt2?.dataset.name || 'Smoked Agarwood 1984';
    const p1 = parseInt(opt1?.dataset.price || '0', 10);
    const p2 = parseInt(opt2?.dataset.price || '0', 10);

    if (currentComboType === 'duo') {
      const raw = p1 + p2;
      return {
        id: `COMBO-DUO-${Date.now()}`,
        name: `The Collector's Duet (${name1} + ${name2})`,
        format: '2x 50ml Flacons',
        price: raw,
        discount: 400,
        range: 'Expressions',
        qty: 1,
        isCombo: true,
        comboType: 'duo',
        comboIds: [id1, id2]
      };
    } else {
      const opt3 = select3?.selectedOptions[0];
      const id3 = opt3?.value || 'A3';
      const name3 = opt3?.dataset.name || 'Nile Iris & Cashmere';
      const p3 = parseInt(opt3?.dataset.price || '0', 10);
      const raw = p1 + p2 + p3;
      return {
        id: `COMBO-TRIO-${Date.now()}`,
        name: `The Discovery Triptych (${name1} + ${name2} + ${name3})`,
        format: '3x 10ml Travel Decants',
        price: raw,
        discount: Math.max(0, raw - 1250),
        range: 'Expressions',
        qty: 1,
        isCombo: true,
        comboType: 'trio',
        comboIds: [id1, id2, id3]
      };
    }
  }

  addBagBtn?.addEventListener('click', () => {
    const comboItem = getSelectedComboData();
    addToCart(comboItem);
    closeDialog(modal);
  });

  buyNowBtn?.addEventListener('click', () => {
    const comboItem = getSelectedComboData();
    addToCart(comboItem);
    closeDialog(modal);
    openCartDrawer();
  });
}

// -----------------------------------------------------------------------------
// Toast Notifications
// -----------------------------------------------------------------------------
export function showToast(message) {
  let shelf = document.querySelector('.toast-shelf');
  if (!shelf) {
    shelf = document.createElement('div');
    shelf.className = 'toast-shelf';
    document.body.appendChild(shelf);
  }
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  shelf.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

// -----------------------------------------------------------------------------
// Scent Sizes Interactive Selector
// -----------------------------------------------------------------------------

// -----------------------------------------------------------------------------
// Mobile Navigation Drawer Controller
// -----------------------------------------------------------------------------
export function initMobileNav() {
  const toggleBtn = document.querySelector('[data-toggle-nav]');
  const closeBtn = document.querySelector('[data-close-nav]');
  const drawer = document.getElementById('mobile-nav-drawer');
  const backdrop = document.getElementById('mobile-nav-backdrop');

  if (!toggleBtn || !drawer || !backdrop) return;

  const openDrawer = (e) => {
    backdrop.classList.add('is-open');
    toggleBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    openDialog(drawer, e?.currentTarget || toggleBtn);
  };

  const closeDrawer = () => {
    backdrop.classList.remove('is-open');
    toggleBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    closeDialog(drawer);
  };

  toggleBtn.addEventListener('click', openDrawer);
  closeBtn?.addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);

  drawer.querySelectorAll('.mobile-nav__link, .mobile-nav__admin-link').forEach(link => {
    link.addEventListener('click', () => {
      closeDrawer();
    });
  });
}

export function initScentSizes() {
  const sizeCards = document.querySelectorAll('.membership .plan, .btn-select-size');
  sizeCards.forEach(el => {
    const handleSelect = (e) => {
      const size = el.dataset.size || el.closest('.plan')?.dataset.size || '30ml';
      const label = size === '15ml' ? '15ml Travel / Discovery' : (size === '30ml' ? '30ml Signature' : '50ml Grand Extrait');
      const itemKey = size === '15ml' ? 'A3' : (size === '30ml' ? 'C3' : 'A1');

      const coll = document.getElementById('collection') || document.getElementById('works');
      if (coll) coll.scrollIntoView({ behavior: 'smooth' });

      showToast(`Selected ${label} Flacon · Compounded in Dhaka Atelier`);
      openNotesModal(itemKey, size, el);
    };

    el.addEventListener('click', handleSelect);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleSelect(e);
      }
    });
  });
}

// -----------------------------------------------------------------------------
// Storefront Customer Atelier Concierge Chat
// -----------------------------------------------------------------------------
export function initCustomerConciergeChat() {
  const launcher = document.getElementById('customer-concierge-launcher');
  const badge = document.getElementById('customer-concierge-badge');
  const panel = document.getElementById('customer-concierge-panel');
  const closeBtn = document.getElementById('customer-concierge-close');
  const form = document.getElementById('customer-concierge-form');
  const input = document.getElementById('customer-concierge-input');
  const msgsContainer = document.getElementById('customer-concierge-msgs');
  const chipsContainer = document.getElementById('customer-concierge-chips');
  let pollInterval = null;
  let lastMsgsSig = '';

  if (!launcher || !panel) return;

  function updateConciergeChatUI() {
    if (STATE.currentUser) {
      launcher.style.display = 'flex';
      loadConciergeChat(false);
    } else {
      launcher.style.display = 'none';
      panel.style.display = 'none';
      if (badge) badge.style.display = 'none';
      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
      }
    }
  }

  updateConciergeChatUI();
  window.__updateConciergeChatUI = updateConciergeChatUI;

  async function loadConciergeChat(isUserViewing = null) {
    if (!STATE.currentUser) return;
    const isPanelOpen = isUserViewing !== null ? isUserViewing : (panel.style.display === 'flex');
    try {
      const res = await fetch('/api/chat');
      if (!res.ok) return;
      const data = await res.json();
      const msgs = data.messages || [];

      // Check signature to avoid redundant re-renders
      const currentSig = msgs.map(m => `${m.id}:${m.timestamp}`).join('|');
      const hasChanged = currentSig !== lastMsgsSig;
      lastMsgsSig = currentSig;

      // Handle unread staff replies badge
      const lastRead = localStorage.getItem(`nefertum:chat_read_${STATE.currentUser.id}`) || '';
      if (isPanelOpen) {
        if (msgs.length > 0) {
          localStorage.setItem(`nefertum:chat_read_${STATE.currentUser.id}`, msgs[msgs.length - 1].timestamp || new Date().toISOString());
        }
        if (badge) badge.style.display = 'none';
      } else {
        const unreadStaffMsgs = msgs.filter(m => {
          if (m.senderRole === 'customer') return false;
          if (!lastRead) return true;
          return new Date(m.timestamp) > new Date(lastRead);
        }).length;

        if (badge) {
          if (unreadStaffMsgs > 0) {
            badge.textContent = unreadStaffMsgs;
            badge.style.display = 'inline-block';
          } else {
            badge.style.display = 'none';
          }
        }
      }

      if (!isPanelOpen || !hasChanged) return;

      if (msgs.length === 0) {
        msgsContainer.innerHTML = `
          <div style="text-align:center;color:var(--muted,#6f685e);font-size:12px;padding:24px 12px;line-height:1.5">
            Welcome to the Nefertum Atelier Concierge. Our master perfumers and specialists in Gulshan, Dhaka are here to assist with custom compounding, fragrance consultations, and order inquiries.
          </div>
        `;
        return;
      }

      msgsContainer.innerHTML = msgs.map(m => {
        const isSelf = m.senderRole === 'customer';
        const roleBadge = m.senderRole === 'admin' 
          ? '<span style="background:#2b5944;color:#fbfaf6;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700">Admin</span>'
          : (m.senderRole === 'worker'
            ? '<span style="background:#b08d57;color:#0d1b2a;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700">Atelier Specialist</span>'
            : '<span style="background:#FFF3D6;color:#8C6A1E;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700">You</span>');
        const timeStr = new Date(m.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        return `
          <div class="concierge-msg" style="display:flex;flex-direction:column;align-self:${isSelf ? 'flex-end' : 'flex-start'};max-width:85%">
            <div style="font-size:11px;color:var(--muted,#6f685e);margin-bottom:3px;display:flex;align-items:center;gap:5px;${isSelf ? 'justify-content:flex-end' : ''}">
              <strong>${isSelf ? 'You' : escapeHtml(m.senderName || 'Staff')}</strong> ${roleBadge} <span style="font-family:'IBM Plex Mono',monospace;font-size:10px">${timeStr}</span>
            </div>
            <div style="padding:10px 14px;border-radius:14px;font-size:12px;line-height:1.45;background:${isSelf ? '#1B3157' : '#F4EBDD'};color:${isSelf ? '#F4EBDD' : '#0D1B2A'};border:1px solid ${isSelf ? '#B08D57' : '#e2dccf'};box-shadow:0 3px 10px rgba(13,27,42,0.06)">
              ${escapeHtml(m.message || '')}
            </div>
          </div>
        `;
      }).join('');
      msgsContainer.scrollTop = msgsContainer.scrollHeight;
    } catch (e) {
      console.warn('Error loading concierge chat:', e);
    }
  }

  function openConciergeDrawer() {
    panel.style.display = 'flex';
    if (badge) badge.style.display = 'none';
    lastMsgsSig = '';
    loadConciergeChat(true);
    input?.focus();
    if (!pollInterval) {
      pollInterval = setInterval(() => loadConciergeChat(true), 3000);
    }
  }

  function closeConciergeDrawer() {
    panel.style.display = 'none';
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
  }

  launcher.addEventListener('click', () => {
    const isOpen = panel.style.display === 'flex';
    if (isOpen) {
      closeConciergeDrawer();
    } else {
      openConciergeDrawer();
    }
  });

  closeBtn?.addEventListener('click', closeConciergeDrawer);

  chipsContainer?.querySelectorAll('.concierge-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      if (input) {
        input.value = chip.dataset.chip || chip.textContent.trim();
        input.focus();
      }
    });
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!STATE.currentUser) {
      openAuthModal();
      return;
    }
    const text = input?.value.trim();
    if (!text) return;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      if (res.ok) {
        input.value = '';
        lastMsgsSig = '';
        await loadConciergeChat(true);
        if (typeof BroadcastChannel !== 'undefined') {
          try {
            const bc = new BroadcastChannel('nefertum-sync');
            bc.postMessage({ type: 'NEW_CHAT_MESSAGE', customerId: STATE.currentUser.id });
            bc.close();
          } catch (err) {}
        }
      } else {
        const errData = await res.json();
        showToast(errData.error || 'Failed to send message');
      }
    } catch (err) {
      showToast('Network error sending message');
    }
  });

  // Global Escape key dismisses concierge drawer
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.style.display === 'flex') {
      closeConciergeDrawer();
      launcher.focus();
    }
  });

  // Dismiss drawer when clicking outside
  document.addEventListener('click', (e) => {
    if (panel.style.display === 'flex' && !panel.contains(e.target) && !launcher.contains(e.target)) {
      closeConciergeDrawer();
    }
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('nefertum-sync');
      bc.onmessage = (evt) => {
        if (evt.data && evt.data.type === 'NEW_CHAT_MESSAGE') {
          loadConciergeChat();
        }
      };
    } catch (e) {}
  }

  window.openCustomerConciergeChat = openConciergeDrawer;
  window.closeCustomerConciergeChat = closeConciergeDrawer;
  window.loadCustomerConciergeChat = loadConciergeChat;
}

// -----------------------------------------------------------------------------
// 23. The 3-Question Olfactory Ritual & Tag-Intersection Matcher
// -----------------------------------------------------------------------------
export const RITUAL_VIBE_KEYWORDS = {
  sovereign: ['oud', 'agarwood', 'amber', 'ambergris', 'resin', 'frankincense', 'smoke', 'woody', 'oriental', 'leather', 'sandalwood'],
  radiant: ['citrus', 'bergamot', 'papyrus', 'fresh', 'neroli', 'mandarin', 'vetiver', 'aquatic', 'pink pepper', 'lemon', 'cedar'],
  meditative: ['lotus', 'water lily', 'rose', 'jasmine', 'floral', 'orris', 'kyphi', 'incense', 'iris', 'lily', 'neroli', 'musk'],
  enigmatic: ['leather', 'vanilla', 'bourbon', 'gourmand', 'tobacco', 'dark', 'benzoin', 'spicy', 'cardamom', 'tonka', 'cacao']
};

export function matchFragrances(answers) {
  const { vibe = 'sovereign', occasion = 'evening', format = 'bottle' } = answers || {};
  const vibeKeywords = RITUAL_VIBE_KEYWORDS[vibe] || RITUAL_VIBE_KEYWORDS.sovereign;

  const catalog = Object.values(FRAGRANCES);
  if (!catalog.length) return [];

  const scored = catalog.map(f => {
    let score = 0;
    const textCorpus = [
      f.name || '',
      f.family || '',
      f.accord || '',
      f.top || '',
      f.heart || '',
      f.base || '',
      f.desc || '',
      f.season || ''
    ].join(' ').toLowerCase();

    // 1. Tag & keyword intersections
    for (const kw of vibeKeywords) {
      if (textCorpus.includes(kw)) {
        score += 3;
      }
    }

    // 2. Occasion alignment
    if (occasion === 'evening') {
      if (/evening|night|festive|winter|autumn|16\+|commanding/.test(textCorpus)) score += 4;
      if (f.family === 'Woody' || f.family === 'Oriental' || f.family === 'Amber') score += 3;
    } else if (occasion === 'daily') {
      if (/year-round|daily|signature|spring|summer|radiant|enveloping/.test(textCorpus)) score += 4;
      if (f.family === 'Fresh' || f.family === 'Floral' || f.family === 'Gourmand') score += 3;
    }

    // 3. Format alignment bonus
    if (format === 'decant') {
      if (f.prices && f.prices.decant) score += 1;
    } else {
      if (f.prices && f.prices.bottle) score += 1;
    }

    return { fragrance: f, score };
  });

  // Sort descending by score, tiebreak by price
  scored.sort((a, b) => b.score - a.score || (b.fragrance.prices?.bottle || 0) - (a.fragrance.prices?.bottle || 0));

  const topTwo = scored.slice(0, 2);
  const selectedFormatKey = format === 'decant' ? 'decant' : 'bottle';

  return topTwo.map(({ fragrance, score }) => {
    let rationale = '';
    if (vibe === 'sovereign') rationale = 'Resonant with Sylhet oud, noble resins & evening sillage';
    else if (vibe === 'radiant') rationale = 'Harmonized with sunlit bergamot, crisp papyrus & fresh aura';
    else if (vibe === 'meditative') rationale = 'Rooted in sacred blue water lily, floral dew & temple incense';
    else if (vibe === 'enigmatic') rationale = 'Enriched with dark smoked leather, bourbon vanilla & spice';

    const formatLabel = fragrance.volumes?.[selectedFormatKey] || (format === 'decant' ? '10ml Travel Decant' : '50ml Flacon');
    const price = fragrance.prices?.[selectedFormatKey] || (format === 'decant' ? 480 : 2450);

    return {
      fragrance,
      score,
      rationale,
      formatKey: selectedFormatKey,
      formatLabel,
      price
    };
  });
}

export function openRitualModal(trigger) {
  const modal = document.getElementById('modal-ritual');
  if (!modal) return;
  openDialog(modal, trigger);
}

export function closeRitualModal() {
  const modal = document.getElementById('modal-ritual');
  if (!modal) return;
  closeDialog(modal);
}

export function initOlfactoryRitual() {
  const modal = document.getElementById('modal-ritual');
  if (!modal) return;

  const triggerBtns = document.querySelectorAll('[data-open-ritual]');
  const closeBtn = document.getElementById('btn-close-ritual');
  const restartBtn = document.getElementById('btn-restart-ritual');
  const browseBtn = document.getElementById('btn-ritual-browse');

  const ritualState = {
    vibe: null,
    occasion: null,
    format: null
  };

  function setStep(stepNum) {
    const pane1 = document.getElementById('ritual-pane-1');
    const pane2 = document.getElementById('ritual-pane-2');
    const pane3 = document.getElementById('ritual-pane-3');
    const paneRes = document.getElementById('ritual-pane-results');
    const indicators = document.querySelectorAll('[data-step-indicator]');

    if (pane1) pane1.style.display = stepNum === 1 ? 'block' : 'none';
    if (pane2) pane2.style.display = stepNum === 2 ? 'block' : 'none';
    if (pane3) pane3.style.display = stepNum === 3 ? 'block' : 'none';
    if (paneRes) paneRes.style.display = stepNum === 4 ? 'block' : 'none';

    indicators.forEach(ind => {
      const stepVal = parseInt(ind.dataset.stepIndicator, 10);
      ind.classList.toggle('is-active', stepVal === stepNum);
      ind.classList.toggle('is-completed', stepVal < stepNum);
    });

    if (stepNum === 4) {
      renderRitualResults();
    }
  }

  function resetRitual() {
    ritualState.vibe = null;
    ritualState.occasion = null;
    ritualState.format = null;
    document.querySelectorAll('.ritual-card').forEach(c => c.classList.remove('is-selected'));
    setStep(1);
  }

  function renderRitualResults() {
    const resultsGrid = document.getElementById('ritual-results-grid');
    const summaryText = document.getElementById('ritual-results-summary');
    if (!resultsGrid) return;

    const matches = matchFragrances(ritualState);
    if (summaryText) {
      const vibeMap = {
        sovereign: 'Sovereign Oud & Resins',
        radiant: 'Radiant Citrus & Papyrus',
        meditative: 'Meditative Lotus & Flora',
        enigmatic: 'Enigmatic Leather & Gourmand'
      };
      const occMap = {
        evening: 'Grand Evening Assemblies',
        daily: 'Daily Signature Aura'
      };
      summaryText.textContent = `Matched for ${vibeMap[ritualState.vibe] || 'Sovereign'} · ${occMap[ritualState.occasion] || 'Evening'}`;
    }

    resultsGrid.innerHTML = matches.map(item => `
      <div class="ritual-result-card" data-id="${item.fragrance.id}">
        <div class="ritual-result-card__media">
          <img src="${generateArtSVG(item.fragrance.id)}" alt="${escapeHtml(item.fragrance.name)}" loading="lazy" />
        </div>
        <div class="ritual-result-card__info">
          <div class="ritual-result-card__eyebrow">${escapeHtml(item.fragrance.rangeLabel || 'Nefertum Expressions')}</div>
          <h4 class="ritual-result-card__name">${escapeHtml(item.fragrance.name)}</h4>
          <div class="ritual-result-card__accord">${escapeHtml(item.fragrance.accord || item.fragrance.family)}</div>
          <p class="ritual-result-card__rationale">${escapeHtml(item.rationale)}</p>
          <div class="ritual-result-card__pricing">
            <span class="ritual-result-card__format">${escapeHtml(item.formatLabel)}</span>
            <span class="ritual-result-card__price">৳${item.price.toLocaleString()}</span>
          </div>
          <div class="ritual-result-card__actions" style="margin-top:10px">
            <button type="button" class="btn btn--gold btn-ritual-add" data-id="${item.fragrance.id}" data-name="${escapeHtml(item.fragrance.name)}" data-format="${escapeHtml(item.formatLabel)}" data-price="${item.price}" data-range="${item.fragrance.range || 'Expressions'}" style="width:100%;justify-content:center;font-size:12px;padding:8px 12px">
              Add ${item.formatKey === 'decant' ? '10ml Decant' : 'Flacon'} (৳${item.price.toLocaleString()})
            </button>
            <div style="display:flex;gap:6px;margin-top:6px">
              <button type="button" class="pill btn-ritual-concierge" data-name="${escapeHtml(item.fragrance.name)}" style="flex:1;justify-content:center;font-size:11px;padding:6px 8px;cursor:pointer">
                💬 Ask Concierge
              </button>
              <button type="button" class="pill btn-ritual-inspect" data-id="${item.fragrance.id}" style="font-size:11px;padding:6px 10px;cursor:pointer">
                Inspect Notes
              </button>
            </div>
          </div>
        </div>
      </div>
    `).join('');

    // Attach button listeners
    resultsGrid.querySelectorAll('.btn-ritual-add').forEach(btn => {
      btn.addEventListener('click', () => {
        addToCart({
          id: btn.dataset.id,
          name: btn.dataset.name,
          format: btn.dataset.format,
          price: parseInt(btn.dataset.price, 10),
          range: btn.dataset.range
        });
        closeRitualModal();
        openCartDrawer();
      });
    });

    resultsGrid.querySelectorAll('.btn-ritual-concierge').forEach(btn => {
      btn.addEventListener('click', () => {
        const fragName = btn.dataset.name || 'Nefertum Fragrance';
        closeRitualModal();
        if (typeof window.openCustomerConciergeChat === 'function') {
          window.openCustomerConciergeChat();
          const chatInput = document.getElementById('customer-concierge-input');
          if (chatInput) {
            chatInput.value = `Assalamu Alaikum. I was matched with ${fragName} during the Olfactory Ritual and would love to consult before ordering.`;
            chatInput.focus();
          }
        }
      });
    });

    resultsGrid.querySelectorAll('.btn-ritual-inspect').forEach(btn => {
      btn.addEventListener('click', () => {
        const fragId = btn.dataset.id;
        closeRitualModal();
        openNotesModal(fragId);
      });
    });
  }

  // Open triggers
  triggerBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      openRitualModal(e.currentTarget);
      if (!ritualState.vibe) {
        resetRitual();
      }
    });
  });

  // Close triggers
  closeBtn?.addEventListener('click', closeRitualModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeRitualModal();
  });

  // Step 1: Vibe clicks
  modal.querySelectorAll('#ritual-pane-1 .ritual-card').forEach(card => {
    card.addEventListener('click', () => {
      ritualState.vibe = card.dataset.vibe;
      modal.querySelectorAll('#ritual-pane-1 .ritual-card').forEach(c => c.classList.remove('is-selected'));
      card.classList.add('is-selected');
      setTimeout(() => setStep(2), 160);
    });
  });

  // Step 2: Occasion clicks
  modal.querySelectorAll('#ritual-pane-2 .ritual-card').forEach(card => {
    card.addEventListener('click', () => {
      ritualState.occasion = card.dataset.occasion;
      modal.querySelectorAll('#ritual-pane-2 .ritual-card').forEach(c => c.classList.remove('is-selected'));
      card.classList.add('is-selected');
      setTimeout(() => setStep(3), 160);
    });
  });

  // Step 3: Format clicks
  modal.querySelectorAll('#ritual-pane-3 .ritual-card').forEach(card => {
    card.addEventListener('click', () => {
      ritualState.format = card.dataset.format;
      modal.querySelectorAll('#ritual-pane-3 .ritual-card').forEach(c => c.classList.remove('is-selected'));
      card.classList.add('is-selected');
      setTimeout(() => setStep(4), 160);
    });
  });

  // Back buttons
  modal.querySelectorAll('[data-ritual-back]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetStep = parseInt(btn.dataset.ritualBack, 10);
      setStep(targetStep);
    });
  });

  // Restart button
  restartBtn?.addEventListener('click', resetRitual);

  // Browse all button
  browseBtn?.addEventListener('click', () => {
    closeRitualModal();
    const collectionEl = document.getElementById('collection');
    if (collectionEl) {
      collectionEl.scrollIntoView({ behavior: 'smooth' });
    }
  });
}

// -----------------------------------------------------------------------------
// 24. Atelier Promotional Courtesy Ribbon
// -----------------------------------------------------------------------------
export function initPromoRibbon() {
  const copyBtn = document.getElementById('btn-copy-promo');
  const dismissBtn = document.getElementById('btn-dismiss-promo');

  try {
    if (sessionStorage.getItem('nefertum_promo_dismissed') === '1') {
      document.body.classList.add('is-promo-dismissed');
    }
  } catch (e) {}

  copyBtn?.addEventListener('click', async () => {
    const code = copyBtn.dataset.promoCode || 'DECANT8';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = code;
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        tmp.remove();
      }
    } catch (e) {}

    const couponInput = document.getElementById('coupon-code-input');
    if (couponInput) couponInput.value = code;

    const span = copyBtn.querySelector('span');
    const use = copyBtn.querySelector('use');
    if (span) span.textContent = `COPIED: ${code}`;
    if (use) use.setAttribute('href', '#i-check');
    showToast(`Copied code ${code} — Flat 8% off orders over ৳3,499`);

    setTimeout(() => {
      if (span) span.textContent = `CODE: ${code}`;
      if (use) use.setAttribute('href', '#i-copy');
    }, 2000);
  });

  dismissBtn?.addEventListener('click', () => {
    document.body.classList.add('is-promo-dismissed');
    try {
      sessionStorage.setItem('nefertum_promo_dismissed', '1');
    } catch (e) {}
  });
}

// -----------------------------------------------------------------------------
// 25. Persistent Scent Wardrobe (localStorage + Slide-Out Drawer)
// -----------------------------------------------------------------------------
const WARDROBE_STORAGE_KEY = 'nefertum_wardrobe_v1';

function closeMobileNavIfOpen() {
  const mNav = document.getElementById('mobile-nav-drawer');
  if (mNav && mNav.classList.contains('is-open')) {
    closeDialog(mNav);
  }
}

export function loadSavedWardrobe() {
  try {
    const raw = localStorage.getItem(WARDROBE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        STATE.wardrobe = new Set(parsed.filter(id => !!FRAGRANCES[id]));
      } else if (parsed && typeof parsed === 'object') {
        const items = Array.isArray(parsed.items) ? parsed.items : [];
        STATE.wardrobe = new Set(items.filter(id => !!FRAGRANCES[id]));
        if (parsed.formats && typeof parsed.formats === 'object') {
          Object.entries(parsed.formats).forEach(([id, fmt]) => {
            if (FRAGRANCES[id] && typeof fmt === 'string') {
              STATE.wardrobeFormats[id] = fmt;
            }
          });
        }
      }
    }
  } catch (e) {}
}

function syncWardrobeToServer() {
  if (!STATE.currentUser) return;
  const items = Array.from(STATE.wardrobe).filter(id => !!FRAGRANCES[id]);
  const formats = {};
  items.forEach(id => {
    if (STATE.wardrobeFormats[id]) formats[id] = STATE.wardrobeFormats[id];
  });
  fetch('/api/customer/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wardrobe: items, wardrobeFormats: formats })
  }).catch(() => {});
}

function saveWardrobe(skipRemoteSync = false) {
  try {
    const items = Array.from(STATE.wardrobe).filter(id => !!FRAGRANCES[id]);
    const formats = {};
    items.forEach(id => {
      formats[id] = STATE.wardrobeFormats[id] || 'decant';
    });
    localStorage.setItem(WARDROBE_STORAGE_KEY, JSON.stringify({ items, formats }));
  } catch (e) {}
  if (!skipRemoteSync) {
    syncWardrobeToServer();
  }
}

function mergeUserWardrobe(user) {
  if (!user) return;
  const localBefore = STATE.wardrobe.size;
  const serverItems = Array.isArray(user.wardrobe) ? user.wardrobe.filter(id => !!FRAGRANCES[id]) : [];
  const serverFormats = (user.wardrobeFormats && typeof user.wardrobeFormats === 'object') ? user.wardrobeFormats : {};
  serverItems.forEach(id => {
    STATE.wardrobe.add(id);
    if (!STATE.wardrobeFormats[id] && serverFormats[id]) {
      STATE.wardrobeFormats[id] = serverFormats[id];
    }
  });
  Object.entries(serverFormats).forEach(([id, fmt]) => {
    if (STATE.wardrobe.has(id) && !STATE.wardrobeFormats[id]) {
      STATE.wardrobeFormats[id] = fmt;
    }
  });
  const mergedCount = STATE.wardrobe.size;
  saveWardrobe(mergedCount === serverItems.length && localBefore === 0);
  syncWardrobeUI();
}

export function syncWardrobeUI() {
  const count = STATE.wardrobe.size;
  const countEl = document.getElementById('nav-wardrobe-count');
  const navBtn = document.getElementById('nav-wardrobe-btn');
  if (countEl) countEl.textContent = String(count);
  if (navBtn) {
    navBtn.classList.toggle('has-items', count > 0);
    const useEl = navBtn.querySelector('use');
    if (useEl) useEl.setAttribute('href', count > 0 ? '#i-heart' : '#i-heart-outline');
  }

  document.querySelectorAll('.card-wardrobe-btn[data-wardrobe-id]').forEach(btn => {
    const id = btn.dataset.wardrobeId;
    const saved = STATE.wardrobe.has(id);
    btn.classList.toggle('is-saved', saved);
    btn.setAttribute('aria-pressed', String(saved));
    btn.setAttribute('aria-label', saved ? 'Remove from Scent Wardrobe' : 'Save to Scent Wardrobe');
    const useEl = btn.querySelector('use');
    if (useEl) useEl.setAttribute('href', saved ? '#i-heart' : '#i-heart-outline');
  });

  document.querySelectorAll('.modal-wardrobe-btn[data-wardrobe-id]').forEach(btn => {
    const id = btn.dataset.wardrobeId;
    const saved = STATE.wardrobe.has(id);
    btn.classList.toggle('is-saved', saved);
    btn.setAttribute('aria-pressed', String(saved));
    btn.style.color = saved ? 'var(--ember)' : 'var(--ink)';
    const useEl = btn.querySelector('use');
    if (useEl) useEl.setAttribute('href', saved ? '#i-heart' : '#i-heart-outline');
  });

  const likeBtn = document.querySelector('.feature__like');
  if (likeBtn) {
    const savedA1 = STATE.wardrobe.has('A1');
    likeBtn.classList.toggle('is-active', savedA1);
    likeBtn.style.color = savedA1 ? '#e5532f' : '';
  }

  renderWardrobeDrawer();
}

export function toggleWardrobeItem(fragId) {
  if (!fragId || !FRAGRANCES[fragId]) return;
  const frag = FRAGRANCES[fragId];
  if (STATE.wardrobe.has(fragId)) {
    STATE.wardrobe.delete(fragId);
    showToast(`Removed ${frag.name} from Scent Wardrobe`);
  } else {
    STATE.wardrobe.add(fragId);
    if (!STATE.wardrobeFormats[fragId]) {
      STATE.wardrobeFormats[fragId] = 'decant';
    }
    showToast(`Saved ${frag.name} to your Scent Wardrobe`);
  }
  saveWardrobe();
  syncWardrobeUI();
}

function getFormatEntry(frag, formatKey) {
  const key = formatKey || 'decant';
  const formatLabel = frag.volumes?.[key] || (FORMAT_OPTIONS.find(f => f.id === key)?.label || '10ml Travel Decant');
  const price = frag.prices?.[key] || frag.prices?.decant || 480;
  return { key, formatLabel, price };
}

function renderWardrobeDrawer() {
  const container = document.getElementById('wardrobe-items');
  const footer = document.getElementById('wardrobe-footer');
  if (!container) return;

  const ids = Array.from(STATE.wardrobe).filter(id => !!FRAGRANCES[id]);
  if (ids.length === 0) {
    if (footer) footer.style.display = 'none';
    container.innerHTML = `
      <div style="text-align:center;padding:44px 16px;color:var(--muted)">
        <svg style="width:36px;height:36px;color:var(--gold);margin-bottom:10px" aria-hidden="true"><use href="#g-lotus"/></svg>
        <p style="font-weight:600;color:var(--ink)">Your Scent Wardrobe is Empty</p>
        <p style="font-size:12px;margin-top:6px;line-height:1.5">Tap the heart icon on any flacon to save your shortlist and compare 2ml–50ml decants before ordering.</p>
      </div>
    `;
    return;
  }

  if (footer) footer.style.display = 'block';
  container.innerHTML = ids.map(id => {
    const frag = FRAGRANCES[id];
    const chosenKey = STATE.wardrobeFormats[id] || 'decant';
    const optionsHtml = FORMAT_OPTIONS.map(opt => {
      const lbl = frag.volumes?.[opt.id] || opt.label;
      const prc = frag.prices?.[opt.id] || frag.prices?.bottle || 2450;
      return `<option value="${opt.id}" ${opt.id === chosenKey ? 'selected' : ''}>${escapeHtml(lbl)} — ৳${prc.toLocaleString()}</option>`;
    }).join('');

    return `
      <div class="wardrobe-item" data-id="${escapeHtml(id)}">
        <div class="wardrobe-item__head">
          <div class="wardrobe-item__thumb frame" data-inspect-id="${escapeHtml(id)}" style="cursor:pointer">
            <img src="${generateArtSVG(id, 120, 120)}" alt="${escapeHtml(frag.name)}" />
          </div>
          <div>
            <div style="font-weight:600;font-size:13.5px;color:var(--ink);cursor:pointer" data-inspect-id="${escapeHtml(id)}">${escapeHtml(frag.name)}</div>
            <div style="font-size:11.5px;color:var(--muted);margin-top:2px">${escapeHtml(frag.house || 'Nefertum House')} · ${escapeHtml(frag.family || 'Fine Fragrance')}</div>
          </div>
          <button type="button" class="icon-btn btn-wardrobe-remove" data-id="${escapeHtml(id)}" aria-label="Remove ${escapeHtml(frag.name)} from wardrobe" title="Remove">
            <svg aria-hidden="true" style="width:14px;height:14px"><use href="#i-x"/></svg>
          </button>
        </div>
        <div class="wardrobe-item__controls">
          <label for="wardrobe-fmt-${escapeHtml(id)}" class="sr-only">Choose format for ${escapeHtml(frag.name)}</label>
          <select id="wardrobe-fmt-${escapeHtml(id)}" class="wardrobe-format-select" data-id="${escapeHtml(id)}">
            ${optionsHtml}
          </select>
          <button type="button" class="pill pill--gold btn-wardrobe-add-one" data-id="${escapeHtml(id)}" style="padding:7px 12px;font-size:11.5px;cursor:pointer;white-space:nowrap">
            + Scent Bag
          </button>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.wardrobe-format-select').forEach(sel => {
    sel.addEventListener('change', () => {
      STATE.wardrobeFormats[sel.dataset.id] = sel.value;
      saveWardrobe();
    });
  });

  container.querySelectorAll('.btn-wardrobe-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      toggleWardrobeItem(btn.dataset.id);
    });
  });

  container.querySelectorAll('.btn-wardrobe-add-one').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const frag = FRAGRANCES[id];
      if (!frag) return;
      const { formatLabel, price } = getFormatEntry(frag, STATE.wardrobeFormats[id] || 'decant');
      addToCart({
        id: frag.id,
        name: frag.name,
        format: formatLabel,
        price,
        range: frag.range || 'Expressions'
      });
    });
  });

  container.querySelectorAll('[data-inspect-id]').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.dataset.inspectId;
      closeWardrobeDrawer();
      openNotesModal(id);
    });
  });
}

export function openWardrobeDrawer(trigger) {
  closeMobileNavIfOpen();
  const drawer = document.getElementById('wardrobe-drawer');
  const backdrop = document.getElementById('wardrobe-backdrop');
  if (!drawer) return;
  renderWardrobeDrawer();
  backdrop?.classList.add('is-open');
  openDialog(drawer, trigger);
}

export function closeWardrobeDrawer() {
  const drawer = document.getElementById('wardrobe-drawer');
  const backdrop = document.getElementById('wardrobe-backdrop');
  backdrop?.classList.remove('is-open');
  closeDialog(drawer);
}

export function initWardrobe() {
  syncWardrobeUI();
  document.querySelectorAll('[data-open-wardrobe]').forEach(btn => {
    btn.addEventListener('click', (e) => openWardrobeDrawer(e.currentTarget));
  });
  document.querySelectorAll('[data-close-wardrobe]').forEach(btn => {
    btn.addEventListener('click', closeWardrobeDrawer);
  });
  document.getElementById('wardrobe-backdrop')?.addEventListener('click', closeWardrobeDrawer);

  document.getElementById('btn-wardrobe-move-all')?.addEventListener('click', () => {
    const ids = Array.from(STATE.wardrobe).filter(id => !!FRAGRANCES[id]);
    if (!ids.length) return;
    ids.forEach(id => {
      const frag = FRAGRANCES[id];
      const { formatLabel, price } = getFormatEntry(frag, STATE.wardrobeFormats[id] || 'decant');
      addToCart({
        id: frag.id,
        name: frag.name,
        format: formatLabel,
        price,
        range: frag.range || 'Expressions'
      });
    });
    closeWardrobeDrawer();
    openCartDrawer();
  });
}

// -----------------------------------------------------------------------------
// 26. Instant Olfactory & Catalog Search Modal (Ctrl+K / Cmd+K)
// -----------------------------------------------------------------------------
export function openGlobalSearchModal(trigger) {
  closeMobileNavIfOpen();
  const modal = document.getElementById('modal-search');
  if (!modal) return;
  openDialog(modal, trigger);
  const input = document.getElementById('global-search-input');
  if (input) {
    renderGlobalSearchResults(input.value);
    setTimeout(() => input.focus(), 50);
  }
}

export function closeGlobalSearchModal() {
  const modal = document.getElementById('modal-search');
  if (modal) closeDialog(modal);
}

function renderGlobalSearchResults(rawQuery) {
  const resultsEl = document.getElementById('global-search-results');
  if (!resultsEl) return;

  const q = String(rawQuery || '').trim().toLowerCase();
  const allFrags = Object.values(FRAGRANCES);

  let matched = [];
  if (!q) {
    const featuredIds = ['A1', 'V1', 'V5', 'A7', 'D1', 'V10'];
    matched = featuredIds.map(id => FRAGRANCES[id]).filter(Boolean);
  } else {
    const tokens = q.split(/\s+/).filter(Boolean);
    matched = allFrags.filter(frag => {
      const haystack = [
        frag.id,
        frag.name,
        frag.sub,
        frag.house,
        frag.family,
        frag.gender,
        ...(frag.seasons || []),
        frag.accord,
        frag.top,
        frag.heart,
        frag.base,
        frag.desc
      ].filter(Boolean).join(' ').toLowerCase();
      return tokens.every(t => haystack.includes(t));
    }).slice(0, 14);
  }

  if (matched.length === 0) {
    resultsEl.innerHTML = `
      <div style="padding:24px 16px;text-align:center;color:var(--muted);font-size:12.5px;border:1px dashed var(--line-strong);border-radius:12px">
        No flacons or houses matched "<strong>${escapeHtml(rawQuery)}</strong>". Try searching for <em>Lotus</em>, <em>Oud</em>, <em>Lattafa</em>, <em>Dior</em>, or <em>Summer</em>.
      </div>
    `;
    return;
  }

  resultsEl.innerHTML = matched.map(frag => {
    const decantLbl = frag.volumes?.decant || '10ml Travel Decant';
    const decantPrc = frag.prices?.decant || 480;
    const bottlePrc = frag.prices?.bottle || 2450;
    const seasonsText = (frag.seasons || []).slice(0, 2).join('/');

    return `
      <div class="search-hit" data-id="${escapeHtml(frag.id)}">
        <div class="search-hit__thumb frame" data-search-inspect="${escapeHtml(frag.id)}" style="cursor:pointer">
          <img src="${generateArtSVG(frag.id, 110, 110)}" alt="${escapeHtml(frag.name)}" />
        </div>
        <div data-search-inspect="${escapeHtml(frag.id)}" style="cursor:pointer">
          <div class="search-hit__title">${escapeHtml(frag.name)} <span style="font-weight:400;font-size:11.5px;color:var(--muted)">· ${escapeHtml(frag.house || 'Nefertum House')}</span></div>
          <div class="search-hit__meta">${escapeHtml(frag.family || 'Fine Fragrance')} · ${escapeHtml(frag.gender || 'Unisex')}${seasonsText ? ` · ${escapeHtml(seasonsText)}` : ''} — <span class="mono" style="color:var(--gold-text);font-weight:600">10ml ৳${decantPrc.toLocaleString()}</span> / <span class="mono">Flacon ৳${bottlePrc.toLocaleString()}</span></div>
        </div>
        <div class="search-hit__actions">
          <button type="button" class="pill pill--gold btn-search-add-decant" data-id="${escapeHtml(frag.id)}" data-name="${escapeHtml(frag.name)}" data-format="${escapeHtml(decantLbl)}" data-price="${decantPrc}" data-range="${escapeHtml(frag.range || 'Expressions')}" style="font-size:11.5px;padding:6px 10px;cursor:pointer;white-space:nowrap">
            + 10ml
          </button>
          <button type="button" class="pill btn-search-inspect" data-search-inspect="${escapeHtml(frag.id)}" style="font-size:11.5px;padding:6px 10px;cursor:pointer">
            Inspect
          </button>
        </div>
      </div>
    `;
  }).join('');

  resultsEl.querySelectorAll('[data-search-inspect]').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.dataset.searchInspect;
      closeGlobalSearchModal();
      openNotesModal(id);
    });
  });

  resultsEl.querySelectorAll('.btn-search-add-decant').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      addToCart({
        id: btn.dataset.id,
        name: btn.dataset.name,
        format: btn.dataset.format,
        price: parseInt(btn.dataset.price, 10),
        range: btn.dataset.range
      });
    });
  });
}

export function initGlobalSearch() {
  const modal = document.getElementById('modal-search');
  if (!modal) return;

  document.querySelectorAll('[data-open-search]').forEach(btn => {
    btn.addEventListener('click', (e) => openGlobalSearchModal(e.currentTarget));
  });
  modal.querySelector('.modal-card__close')?.addEventListener('click', closeGlobalSearchModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeGlobalSearchModal();
  });

  const input = document.getElementById('global-search-input');
  input?.addEventListener('input', () => {
    renderGlobalSearchResults(input.value);
  });

  modal.querySelectorAll('[data-quick-search]').forEach(chip => {
    chip.addEventListener('click', () => {
      const val = chip.dataset.quickSearch || '';
      if (input) {
        input.value = val;
        input.focus();
      }
      renderGlobalSearchResults(val);
    });
  });
}

// -----------------------------------------------------------------------------
// 27. A–Z Fragrance Houses & Maisons Directory Modal
// -----------------------------------------------------------------------------
export function openBrandDirectoryModal(trigger) {
  closeMobileNavIfOpen();
  const modal = document.getElementById('modal-brands');
  if (!modal) return;
  openDialog(modal, trigger);
}

export function closeBrandDirectoryModal() {
  const modal = document.getElementById('modal-brands');
  if (modal) closeDialog(modal);
}

export function initBrandDirectory() {
  const modal = document.getElementById('modal-brands');
  const grid = document.getElementById('brand-directory-grid');
  if (!modal || !grid) return;

  let activeTier = 'all';
  let searchFilter = '';

  const houseCounts = {};
  Object.values(FRAGRANCES).forEach(f => {
    const h = f.house || 'Nefertum House';
    houseCounts[h] = (houseCounts[h] || 0) + 1;
  });

  function renderBrands() {
    const q = searchFilter.trim().toLowerCase();
    const sections = BRAND_DIRECTORY
      .filter(sec => activeTier === 'all' || sec.tier === activeTier)
      .map(sec => {
        const houses = (sec.houses || []).filter(h => {
          if (!q) return true;
          return h.name.toLowerCase().includes(q) || h.origin.toLowerCase().includes(q) || h.note.toLowerCase().includes(q);
        });
        return { ...sec, houses };
      })
      .filter(sec => sec.houses.length > 0);

    if (sections.length === 0) {
      grid.innerHTML = `<div style="padding:24px;text-align:center;color:var(--muted);font-size:12.5px">No fragrance houses matched "${escapeHtml(searchFilter)}".</div>`;
      return;
    }

    grid.innerHTML = sections.map(sec => `
      <section class="brand-tier-section">
        <div class="brand-tier-section__head">
          <h4 class="brand-tier-section__title">${escapeHtml(sec.title)}</h4>
          <span class="brand-tier-section__sub">${escapeHtml(sec.subtitle)}</span>
        </div>
        <div class="brand-house-cards">
          ${sec.houses.map(h => {
            const count = houseCounts[h.name] || 0;
            return `
              <button type="button" class="brand-house-card" data-house-name="${escapeHtml(h.name)}" data-house-tier="${escapeHtml(sec.tier)}">
                <div class="brand-house-card__top">
                  <span class="brand-house-card__name">${escapeHtml(h.name)}</span>
                  <span class="brand-house-card__count">${count} ${count === 1 ? 'SKU' : 'SKUs'}</span>
                </div>
                <div class="brand-house-card__origin">${escapeHtml(h.origin)}</div>
                <div class="brand-house-card__note">${escapeHtml(h.note)}</div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `).join('');

    grid.querySelectorAll('.brand-house-card').forEach(card => {
      card.addEventListener('click', () => {
        const houseName = card.dataset.houseName || '';
        const tier = card.dataset.houseTier || 'all';
        STATE.activeFamilyFilter = 'all';
        STATE.activeGenderFilter = 'all';
        STATE.activeSeasonFilter = 'all';
        document.querySelectorAll('#vision-family-filters .family-pill').forEach(p => p.classList.toggle('is-active', p.dataset.family === 'all'));
        document.querySelectorAll('#vision-gender-filters .discovery-pill').forEach(p => p.classList.toggle('is-active', p.dataset.gender === 'all'));
        document.querySelectorAll('#vision-season-filters .discovery-pill').forEach(p => p.classList.toggle('is-active', p.dataset.season === 'all'));

        // Highlight most relevant range tab visually before applying house filter
        const targetTabId = (tier === 'designer' || tier === 'arabian') ? 'tab-vault' : (tier === 'niche' ? 'tab-curated' : 'tab-expressions');
        const targetTab = document.getElementById(targetTabId);
        if (targetTab) {
          document.querySelectorAll('.tabs .tab').forEach(t => {
            t.setAttribute('aria-selected', String(t === targetTab));
            t.tabIndex = t === targetTab ? 0 : -1;
          });
          STATE.activeRangeTab = targetTabId.replace('tab-', '');
        }

        STATE.activeHouseFilter = houseName;
        if (typeof window.__refreshVisionGrid === 'function') {
          window.__refreshVisionGrid();
        }
        closeBrandDirectoryModal();
        document.getElementById('notes')?.scrollIntoView({ behavior: 'smooth' });
      });
    });
  }

  document.querySelectorAll('[data-open-brands]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      renderBrands();
      openBrandDirectoryModal(e.currentTarget);
    });
  });

  modal.querySelector('.modal-card__close')?.addEventListener('click', closeBrandDirectoryModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeBrandDirectoryModal();
  });

  document.querySelectorAll('#brand-tier-tabs .discovery-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#brand-tier-tabs .discovery-pill').forEach(p => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      activeTier = pill.dataset.brandTier || 'all';
      renderBrands();
    });
  });

  document.getElementById('brand-dir-search')?.addEventListener('input', (e) => {
    searchFilter = e.target.value || '';
    renderBrands();
  });

  renderBrands();
}

// -----------------------------------------------------------------------------
// 28. Public Guest & Patron Order Tracker Modal
// -----------------------------------------------------------------------------
export function openOrderTrackModal(prefillOrderId, prefillPhone, trigger) {
  closeMobileNavIfOpen();
  const modal = document.getElementById('modal-order-track');
  if (!modal) return;
  const idInput = document.getElementById('track-order-id');
  const phoneInput = document.getElementById('track-order-phone');

  if (idInput && prefillOrderId) idInput.value = prefillOrderId;
  if (phoneInput) {
    if (prefillPhone) {
      phoneInput.value = prefillPhone;
    } else if (!phoneInput.value && STATE.currentUser?.phone) {
      phoneInput.value = STATE.currentUser.phone;
    }
  }
  openDialog(modal, trigger);
}

export function closeOrderTrackModal() {
  const modal = document.getElementById('modal-order-track');
  if (modal) closeDialog(modal);
}

export function initOrderTracker() {
  const modal = document.getElementById('modal-order-track');
  const form = document.getElementById('order-track-form');
  const alertEl = document.getElementById('track-order-alert');
  const resultEl = document.getElementById('track-order-result');
  if (!modal || !form) return;

  document.querySelectorAll('[data-open-track]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openOrderTrackModal('', '', e.currentTarget);
    });
  });

  modal.querySelector('.modal-card__close')?.addEventListener('click', closeOrderTrackModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeOrderTrackModal();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const orderId = document.getElementById('track-order-id')?.value.trim() || '';
    const phone = document.getElementById('track-order-phone')?.value.trim() || '';

    if (alertEl) alertEl.style.display = 'none';
    if (resultEl) resultEl.style.display = 'none';

    if (!orderId || !phone) {
      if (alertEl) {
        alertEl.textContent = 'Please enter both your Order ID and recipient phone number.';
        alertEl.style.display = 'block';
      }
      return;
    }

    try {
      const res = await fetch(`/api/orders/track?orderId=${encodeURIComponent(orderId)}&phone=${encodeURIComponent(phone)}`);
      const data = await res.json();
      if (!data.ok || !data.order) {
        if (alertEl) {
          alertEl.textContent = data.error || 'No matching order found for that Order ID and phone number.';
          alertEl.style.display = 'block';
        }
        return;
      }

      const ord = data.order;
      const stages = ['pending', 'paid', 'packed', 'shipped'];
      const currentIdx = typeof ord.stageIndex === 'number'
        ? ord.stageIndex
        : stages.indexOf((ord.status || 'pending').toLowerCase());
      const isCancelled = (ord.status || '').toLowerCase() === 'cancelled';
      const resolvedStages = Array.isArray(ord.stages) && ord.stages.length === 4
        ? ord.stages
        : [
            { key: 'pending', label: 'Order Placed', done: (currentIdx === -1 ? 0 : currentIdx) >= 0 },
            { key: 'paid', label: 'Verified & Compounding', done: currentIdx >= 1 },
            { key: 'packed', label: 'Atelier Packed', done: currentIdx >= 2 },
            { key: 'shipped', label: 'Dispatched', done: currentIdx >= 3 }
          ];
      const stagesHtml = isCancelled
        ? `<div style="padding:10px;border-radius:8px;border:1px solid var(--ember);color:var(--ember);text-align:center;font-size:12px;font-weight:600;margin-block:12px">Order Status: Cancelled</div>`
        : `<div class="track-stages">${resolvedStages.map((st, idx) => `<div class="track-stage${(st.done ?? (idx <= (currentIdx === -1 ? 0 : currentIdx))) ? ' is-done' : ''}">${escapeHtml(st.label)}</div>`).join('')}</div>`;

      const itemsHtml = (ord.items || []).map(it => `
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding-block:3px">
          <span>${Number(it.qty) || 1}x ${escapeHtml(it.name)} <span style="color:var(--muted)">(${escapeHtml(it.format || 'Flacon')})</span></span>
          <span class="mono">৳${((Number(it.price || 0) - Number(it.discount || 0)) * (Number(it.qty) || 1)).toLocaleString()}</span>
        </div>
      `).join('');

      const invoiceUrl = `/api/orders/${encodeURIComponent(ord.id)}/invoice?phone=${encodeURIComponent(phone)}`;

      if (resultEl) {
        resultEl.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap">
            <strong class="mono" style="font-size:13.5px;color:var(--gold-text)">${escapeHtml(ord.id)}</strong>
            <span style="font-size:11.5px;color:var(--muted)">${escapeHtml(ord.city || 'Bangladesh')} · ${escapeHtml((ord.paymentMethod || 'cod').toUpperCase())}${ord.trxId ? ` (${escapeHtml(ord.trxId)})` : ''}</span>
          </div>
          ${ord.statusLabel ? `<div class="mono" style="font-size:11px;color:var(--ink);margin-top:4px">${escapeHtml(ord.statusLabel)}</div>` : ''}
          ${stagesHtml}
          <div style="border-top:1px solid var(--line);padding-top:8px">${itemsHtml}</div>
          ${Number(ord.comboDiscount || 0) > 0 ? `<div style="font-size:11.5px;color:var(--moss);margin-top:6px">Bundle Courtesy: -৳${Number(ord.comboDiscount).toLocaleString()}</div>` : ''}
          ${ord.giftWrap ? `<div style="font-size:11.5px;color:var(--gold-text);margin-top:6px">Wax-Sealed Gift Wrap: Complimentary (৳0)${ord.giftNote ? ` · "${escapeHtml(ord.giftNote)}"` : ''}</div>` : ''}
          ${ord.couponCode ? `<div style="font-size:11.5px;color:var(--gold-text);margin-top:4px">Promo (${escapeHtml(ord.couponCode)}): -৳${Number(ord.couponDiscount || 0).toLocaleString()}</div>` : ''}
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid var(--line);margin-top:10px;padding-top:10px">
            <div>
              <span style="font-size:11.5px;color:var(--muted)">Total Payable:</span>
              <strong class="mono" style="font-size:14px;color:var(--ink);margin-left:6px">৳${Number(ord.finalTotal || 0).toLocaleString()}</strong>
            </div>
            <a href="${invoiceUrl}" target="_blank" rel="noopener" id="btn-track-print-invoice" class="pill pill--gold" style="font-size:11.5px;padding:6px 12px">
              <svg aria-hidden="true" style="width:13px;height:13px"><use href="#i-printer"/></svg>
              <span>Print Official Invoice</span>
            </a>
          </div>
        `;
        resultEl.style.display = 'block';
      }
    } catch (err) {
      if (alertEl) {
        alertEl.textContent = 'Connection error looking up dispatch status.';
        alertEl.style.display = 'block';
      }
    }
  });
}

// Global window exposure for tests and event hooks
if (typeof window !== 'undefined') {
  window.openNotesModal = openNotesModal;
  window.addToCart = addToCart;
  window.STATE = STATE;
  window.calculateDelivery = calculateDelivery;
  window.isValidBangladeshPhone = isValidBangladeshPhone;
  window.openAuthModal = openAuthModal;
  window.closeAuthModal = closeAuthModal;
  window.openAccountPortal = openAccountPortal;
  window.closeAccountPortal = closeAccountPortal;
  window.openOrderChat = openOrderChat;
  window.closeOrderChat = closeOrderChat;
  window.openCartDrawer = openCartDrawer;
  window.closeCartDrawer = closeCartDrawer;
  window.initComboOffers = initComboOffers;
  window.initScentSizes = initScentSizes;
  window.initCustomerConciergeChat = initCustomerConciergeChat;
  window.openRitualModal = openRitualModal;
  window.closeRitualModal = closeRitualModal;
  window.matchFragrances = matchFragrances;
  window.initOlfactoryRitual = initOlfactoryRitual;
  window.computeFragranceMetrics = computeFragranceMetrics;
  window.createFragranceProfileHTML = createFragranceProfileHTML;
  window.toggleWardrobeItem = toggleWardrobeItem;
  window.openWardrobeDrawer = openWardrobeDrawer;
  window.closeWardrobeDrawer = closeWardrobeDrawer;
  window.openGlobalSearchModal = openGlobalSearchModal;
  window.closeGlobalSearchModal = closeGlobalSearchModal;
  window.openBrandDirectoryModal = openBrandDirectoryModal;
  window.closeBrandDirectoryModal = closeBrandDirectoryModal;
  window.openOrderTrackModal = openOrderTrackModal;
  window.closeOrderTrackModal = closeOrderTrackModal;
}

