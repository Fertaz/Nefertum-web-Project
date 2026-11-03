// Nefertum — The god of fragrance, reborn.
// High-craft luxury interactive script for Nefertum Luxury Perfume House
// Dhaka, Bangladesh · Asia/Dhaka Timezone

import { FRAGRANCES, generateArtSVG } from './art.js';

// Application State
export const STATE = {
  cart: [],
  wardrobe: new Set(),
  deliveryZone: 'inside_dhaka', // 'inside_dhaka' (৳80) or 'outside_dhaka' (৳150)
  deliveryFee: 80,
  paymentMethod: 'cod', // 'cod', 'bkash', 'nagad'
  activeRangeTab: 'expressions', // 'expressions', 'atelier', 'curated'
  activeFamilyFilter: 'all', // 'all', 'Woody', 'Oriental', 'Floral', 'Fresh', 'Amber', 'Gourmand'
  noteSearchQuery: '',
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
    const closeBtn = container.querySelector('.modal-card__close, .drawer__close, [data-close-cart], [data-close-nav]') || container.querySelector('button');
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
    initArtImages();
    initFanWall();
    initCascadeCards();
    initStudioCanvas();
    initVisionTabs();
    initCollectionRail();
    initGalleryFeature();
    initCartDrawer();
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

// -----------------------------------------------------------------------------
// 5. Vision Scent Notes Panel Tabs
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
  ]
};

export function searchFragrancesByNote(query, rangeKey = 'expressions') {
  const baseItems = RANGE_DATA[rangeKey] || RANGE_DATA.expressions;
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
      ...(item.note ? [item.note] : [])
    ].map(n => n.trim()).filter(Boolean);

    const fullSearchable = [
      item.name,
      item.note,
      frag.accord,
      frag.top,
      frag.heart,
      frag.base,
      frag.family,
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
  const searchInput = document.getElementById('olfactory-search-input');
  const clearBtn = document.getElementById('btn-clear-note-search');
  const searchStatus = document.getElementById('olfactory-search-status');
  const accordChips = document.querySelectorAll('.accord-chip');

  if (!tabs.length || !grid) return;

  function renderGrid(rangeKey) {
    STATE.activeRangeTab = rangeKey;
    const baseItems = searchFragrancesByNote(STATE.noteSearchQuery, rangeKey);
    const items = STATE.activeFamilyFilter === 'all'
      ? baseItems
      : baseItems.filter(item => item.family === STATE.activeFamilyFilter);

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
      grid.innerHTML = `
        <div class="empty-family-state" style="grid-column:1/-1;text-align:center;padding:36px 16px;background:rgba(23,20,15,0.03);border-radius:12px;border:1px dashed var(--line-strong)">
          <svg style="width:36px;height:36px;color:var(--gold);margin-bottom:8px" aria-hidden="true"><use href="#g-lotus"/></svg>
          <p style="font-weight:600;font-size:13px;color:var(--ink)">
            ${isSearchActive ? `No fragrances match note "${escapeHtml(STATE.noteSearchQuery)}"` : `No fragrances in this range match "${STATE.activeFamilyFilter}"`}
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
          familyPills.forEach(p => p.classList.toggle('is-active', p.dataset.family === 'all'));
        }
        renderGrid(rangeKey);
      });
      return;
    }

    grid.innerHTML = items.map((item, idx) => `
      <figure class="jcard frame" data-id="${item.id}" style="--z:${idx + 1}" title="Click to inspect scent notes">
        <img src="${generateArtSVG(item.id)}" alt="${escapeHtml(item.name)}" loading="lazy" />
        <div class="jcard__meta">
          <div>
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;flex-wrap:wrap">
              <span class="jcard__title">${escapeHtml(item.name)}</span>
              <span class="pill pill--sm" style="font-size:12px;padding:2px 8px;opacity:0.9;border-color:rgba(197,155,39,0.4)">${item.family}</span>
              ${item._matchedNote ? `<span class="pill pill--gold" style="font-size:10.5px;padding:1px 7px;background:rgba(197,155,39,0.25)">Matched: ${escapeHtml(item._matchedNote)}</span>` : ''}
            </div>
            <div style="font-size:12px;opacity:0.85">${escapeHtml(item.note)}</div>
          </div>
          <div style="text-align:right">
            <div class="jcard__price">৳${item.price.toLocaleString()}</div>
            <button class="pill pill--gold quick-add" data-id="${item.id}" data-name="${escapeHtml(item.name)}" data-price="${item.price}" data-format="${escapeHtml(item.format)}" style="font-size:12px;min-height:28px;padding:0 12px;margin-top:4px">+ Bag</button>
          </div>
        </div>
      </figure>
    `).join('');

    // Attach card inspection listeners
    grid.querySelectorAll('.jcard').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.quick-add')) return;
        openNotesModal(card.dataset.id);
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
    likeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isLiked = likeBtn.classList.toggle('is-active');
      if (isLiked) {
        STATE.wardrobe.add('Nefertum No. 1 — Blue Lotus Extrait');
        likeBtn.style.color = '#e5532f';
        showToast('Saved to your Nefertum Scent Wardrobe ✨');
      } else {
        STATE.wardrobe.delete('Nefertum No. 1 — Blue Lotus Extrait');
        likeBtn.style.color = '';
        showToast('Removed from Scent Wardrobe');
      }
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
  const closeBtn = document.querySelector('[data-close-cart]');
  const backdrop = document.querySelector('.drawer-backdrop');

  openBtns.forEach(b => b.addEventListener('click', (e) => openCartDrawer(e.currentTarget)));
  closeBtn?.addEventListener('click', closeCartDrawer);
  backdrop?.addEventListener('click', closeCartDrawer);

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

  // Payment Method Radios
  const paymentRadios = document.querySelectorAll('input[name="payment_method"]');
  paymentRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      STATE.paymentMethod = e.target.value;
      updatePaymentInstructions();
    });
  });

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

  if (nameEl && !nameEl.value) nameEl.value = STATE.currentUser.name || '';
  if (phoneEl && !phoneEl.value) phoneEl.value = STATE.currentUser.phone || '';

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
      isCombo: !!item.isCombo
    });
  }
  saveCart();
  updateCartBadge();
  renderCart();
  showToast(`Added ${item.name} (${item.format}) to your bag 🪷`);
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
  if (!itemsContainer) return;

  if (STATE.cart.length === 0) {
    itemsContainer.innerHTML = `
      <div class="cart-empty-state" style="text-align:center;padding:48px 16px;color:var(--muted)">
        <svg style="width:40px;height:40px;color:var(--gold);margin-bottom:12px" aria-hidden="true"><use href="#g-lotus"/></svg>
        <p style="font-weight:600;font-size:var(--fs-body);color:var(--ink)">Your Scent Bag is Empty</p>
        <p style="font-size:var(--fs-xs);margin-top:6px">Explore our three ranges or request an in-house custom atelier formulation.</p>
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
    if (deliveryEl) deliveryEl.textContent = '৳0';
    if (totalEl) totalEl.textContent = '৳0';
    return;
  }

  if (checkoutSection) checkoutSection.style.display = 'flex';

  const rawSubtotal = STATE.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalDiscount = STATE.cart.reduce((sum, item) => sum + (item.discount || 0) * item.qty, 0);
  const subtotal = Math.max(0, rawSubtotal - totalDiscount);
  const isFreeDelivery = subtotal >= 5000;
  const deliveryCost = calculateDelivery(STATE.deliveryZone, subtotal);
  const finalTotal = subtotal + deliveryCost;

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
  if (!guideEl) return;
  if (STATE.paymentMethod === 'cod') {
    guideEl.innerHTML = `<strong>Cash on Delivery:</strong> Pay safely in cash to our courier upon doorstep delivery in Dhaka or across Bangladesh.`;
  } else if (STATE.paymentMethod === 'bkash') {
    guideEl.innerHTML = `<strong>bKash Merchant Payment:</strong> Pay to Merchant Account <code>01712-NEFERTUM (01712-345678)</code> using Reference: <code>ORDER</code>. Verification via SMS confirmation.`;
  } else if (STATE.paymentMethod === 'nagad') {
    guideEl.innerHTML = `<strong>Nagad Merchant Payment:</strong> Pay to Merchant Account <code>01912-NEFERTUM (01912-876543)</code>. Instant invoice clearance.`;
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

  const name = nameInput?.value.trim() || '';
  const phone = phoneInput?.value.trim() || '';
  const city = cityInput?.value.trim() || '';
  const address = addressInput?.value.trim() || '';
  const notes = document.getElementById('cust-notes')?.value.trim() || '';

  // Reset borders
  [nameInput, phoneInput, cityInput, addressInput].forEach(inp => {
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
  const totalDiscount = STATE.cart.reduce((sum, item) => sum + (item.discount || 0) * item.qty, 0);
  const subtotal = Math.max(0, rawSubtotal - totalDiscount);
  const deliveryCost = calculateDelivery(STATE.deliveryZone, subtotal);
  const finalTotal = subtotal + deliveryCost;
  const etaHours = STATE.deliveryZone === 'inside_dhaka' ? '24–48 Hours' : '48–72 Hours';

  const orderPayload = {
    customerName: name,
    phone,
    address,
    city,
    zone: STATE.deliveryZone,
    deliveryCost,
    subtotal,
    discount: totalDiscount,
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
      isCombo: !!i.isCombo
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
      showToast('Order failed: ' + data.error);
      return;
    }
    const realOrder = data.order || { id: `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}` };
    displayOrderReceipt(realOrder, name, phone, address, city, etaHours, finalTotal, notes, totalDiscount);
  })
  .catch(() => {
    const offlineOrder = { id: `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}` };
    displayOrderReceipt(offlineOrder, name, phone, address, city, etaHours, finalTotal, notes, totalDiscount);
  });
}

function displayOrderReceipt(order, name, phone, address, city, etaHours, finalTotal, notes = '', totalDiscount = 0) {
  const orderId = order.id || `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}`;
  const isGuest = !STATE.currentUser;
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
        <p style="font-size:var(--fs-sm);color:var(--muted)">Order Reference: <strong style="color:var(--gold);font-family:var(--font-mono)">${orderId}</strong></p>

        <div style="background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:18px;margin-block:24px;text-align:left">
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
          ${totalDiscount > 0 ? `
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs);color:var(--moss)">
            <span style="font-weight:600">Bundle Savings:</span>
            <strong style="font-family:var(--font-mono)">-৳${totalDiscount.toLocaleString()}</strong>
          </div>` : ''}
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Operations Hub:</span>
            <strong>Dhaka, Bangladesh (Asia/Dhaka)</strong>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Estimated Arrival:</span>
            <strong>${etaHours}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:var(--fs-xs)">
            <span class="muted">Payment:</span>
            <strong style="text-transform:uppercase">${STATE.paymentMethod}</strong>
          </div>
          <hr style="border:none;border-top:1px solid var(--line);margin-block:10px" />
          <div style="display:flex;justify-content:space-between;font-size:var(--fs-sm);font-weight:700">
            <span>Total Payable:</span>
            <span style="color:var(--gold);font-family:var(--font-mono)">৳${finalTotal.toLocaleString()}</span>
          </div>
        </div>

        <p style="font-size:var(--fs-xs);color:var(--muted);line-height:1.5">
          Our Dhaka concierge is preparing your flacons with protective wax sealing and batch certificates. You will receive an SMS dispatch update on ${escapeHtml(phone)}.
        </p>

        ${isGuest ? `
        <div style="background:var(--paper-warm);border:1px dashed var(--gold);border-radius:12px;padding:14px;margin-top:18px;text-align:center">
          <p style="font-size:12px;font-weight:600;color:var(--ink);margin-bottom:4px">Track your order anytime</p>
          <p style="font-size:11px;color:var(--muted);margin-bottom:10px">Set a password to create your customer account and access private concierge chat.</p>
          <button type="button" id="btn-guest-set-password" class="btn btn--gold" style="font-size:12px;padding:8px 18px;min-height:38px;margin:0 auto;justify-content:center">
            Set password to track your order
          </button>
        </div>
        ` : ''}

        <div style="display:flex;flex-direction:column;gap:8px;margin-top:20px">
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
      deliveryCost: calculateDelivery(STATE.deliveryZone, subtotal),
      subtotal,
      discount: totalDiscount,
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
        payment: STATE.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : `${STATE.paymentMethod.toUpperCase()} (Test Mode)`,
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

  // Clear cart
  STATE.cart = [];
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
          <label class="radio-card">
            <div>
              <input type="radio" name="delivery_zone" value="inside_dhaka" ${STATE.deliveryZone === 'inside_dhaka' ? 'checked' : ''} />
              <strong style="margin-left:6px">Inside Dhaka (৳80)</strong>
              <div style="color:var(--muted);font-size:12px;margin-left:22px">24–48 Hours Express Delivery</div>
            </div>
            <span style="font-family:var(--font-mono);font-weight:600">৳80</span>
          </label>
          <label class="radio-card">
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
          <label class="radio-card">
            <div>
              <input type="radio" name="payment_method" value="cod" ${STATE.paymentMethod === 'cod' ? 'checked' : ''} />
              <strong style="margin-left:6px">Cash on Delivery (COD)</strong>
            </div>
            <span style="font-size:12px;color:var(--muted)">Pay upon arrival</span>
          </label>
          <label class="radio-card">
            <div>
              <input type="radio" name="payment_method" value="bkash" ${STATE.paymentMethod === 'bkash' ? 'checked' : ''} />
              <strong style="margin-left:6px">bKash Payment</strong>
            </div>
            <span class="merchant-badge merchant-badge--bkash">Merchant</span>
          </label>
          <label class="radio-card">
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
        <div style="margin-block:12px;border-top:1px solid var(--line);padding-top:10px">
          <div style="display:flex;justify-content:space-between;font-size:var(--fs-xs);margin-bottom:4px">
            <span class="muted">Subtotal:</span>
            <span id="cart-subtotal" style="font-family:var(--font-mono)">৳0</span>
          </div>
          <div id="cart-discount-row" style="display:none;justify-content:space-between;font-size:var(--fs-xs);margin-bottom:4px">
            <span style="color:var(--moss);font-weight:600">Atelier Duet Courtesy:</span>
            <span id="cart-discounts" style="color:var(--moss);font-family:var(--font-mono);font-weight:700">-৳0</span>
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
// 9. Scent Notes Architecture Explorer Modal
// -----------------------------------------------------------------------------
function initNotesModal() {
  const modal = document.getElementById('notes-modal');
  const closeBtn = modal?.querySelector('.modal-card__close');
  closeBtn?.addEventListener('click', () => closeDialog(modal));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeDialog(modal);
  });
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
  const sampleVolume = item.volumes?.sample || '2ml Discovery Sample';

  const bottlePrice = item.prices?.flacon50 || item.prices?.bottle || 2450;
  const decantPrice = item.prices?.decant || 480;
  const flacon30Price = item.prices?.flacon30 || 1450;
  const flacon15Price = item.prices?.flacon15 || 750;
  const samplePrice = item.prices?.sample || 180;

  content.innerHTML = `
    <div class="modal-header-grid">
      <div class="frame modal-header-artwork">
        <img src="${generateArtSVG(item.id, 280, 280)}" alt="${item.name}" />
      </div>
      <div>
        <div class="modal-header-pills">
          <span class="pill pill--gold" style="font-size:12px;padding:4px 12px;white-space:nowrap">${item.rangeLabel || 'Nefertum Expressions'}</span>
          <span class="pill pill--sm modal-family-badge" style="font-size:12px;padding:2px 8px;border-color:var(--gold-text);color:var(--gold-text);font-weight:600">${item.family || 'Fine Fragrance'}</span>
          <button type="button" class="icon-btn modal-wardrobe-btn" style="width:30px;height:30px;margin-left:auto" aria-label="Toggle Scent Wardrobe" title="Save to Scent Wardrobe">
            <svg style="width:14px;height:14px;color:var(--ember)"><use href="#i-heart"/></svg>
          </button>
        </div>
        <h3 style="font-size:var(--fs-h3);margin-top:6px;font-weight:600">${item.name}</h3>
        <p style="font-family:var(--font-mono);font-size:var(--fs-xs);color:var(--gold-text);font-weight:600;margin-top:4px">${item.concentration} · ${item.accord}</p>
        <p style="font-size:var(--fs-xs);color:var(--muted);margin-top:6px">${item.season || 'Dhaka Signature'}</p>
        <div style="display:flex;align-items:center;gap:12px;margin-top:6px;font-size:12px">
          <span id="modal-stock-status" style="color:var(--moss);font-weight:600;display:inline-flex;align-items:center;gap:6px">
            <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--status-up)"></span> In Stock · Dhaka Atelier Reserve (Ready for 24h express dispatch)
          </span>
          <span style="color:var(--gold-text);font-weight:600">★ 4.9/5 (48 verified patron reviews)</span>
        </div>
      </div>
    </div>

    <p style="font-size:var(--fs-sm);line-height:1.55;color:var(--muted)">${item.desc || 'Handcrafted luxury fragrance formulated for deep sillage in Bangladesh.'}</p>

    <!-- Scent Pyramid -->
    <div class="pyramid">
      <div class="pyramid-tier pyramid-tier--top">
        <div class="pyramid-tier__title">
          <span>Top Notes (0 — 15 mins)</span>
          <span style="color:var(--gold-text);font-weight:600">Initial Awakening</span>
        </div>
        <div class="pyramid-tier__notes">${item.top || 'Calabrian Bergamot, Pink Peppercorn'}</div>
      </div>
      <div class="pyramid-tier pyramid-tier--heart">
        <div class="pyramid-tier__title">
          <span>Heart Notes (15 mins — 4 hours)</span>
          <span style="color:var(--moss)">Sacred Ritual Core</span>
        </div>
        <div class="pyramid-tier__notes">${item.heart || 'Egyptian Jasmine Sambac, Orris Butter, Frankincense'}</div>
      </div>
      <div class="pyramid-tier pyramid-tier--base">
        <div class="pyramid-tier__title">
          <span>Base Notes (4 — 24+ hours)</span>
          <span style="color:var(--cobalt)">Noble Longevity</span>
        </div>
        <div class="pyramid-tier__notes">${item.base || 'Rare Ambergris, Mysore Sandalwood, Papyrus Reed'}</div>
      </div>
    </div>

    <!-- Format and Concentration Selection -->
    <div style="margin-top:24px;border-top:1px solid var(--line);padding-top:20px">
      <h4 style="font-size:var(--fs-sm);font-weight:600;margin-bottom:12px">Select Concentration & Format:</h4>
      <div class="modal-format-grid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:10px">
        <button type="button" class="radio-card modal-format-opt is-active" data-format="${bottleVolume}" data-price="${bottlePrice}">
          <div>
            <strong>${bottleVolume}</strong>
            <div style="color:var(--muted);font-size:12px">Grand Extrait</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${bottlePrice.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${decantVolume}" data-price="${decantPrice}">
          <div>
            <strong>${decantVolume}</strong>
            <div style="color:var(--muted);font-size:12px">Travel Flacon</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${decantPrice.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${flacon30Volume}" data-price="${flacon30Price}">
          <div>
            <strong>${flacon30Volume}</strong>
            <div style="color:var(--gold-text);font-size:12px;font-weight:600">Signature · Popular</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${flacon30Price.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${flacon15Volume}" data-price="${flacon15Price}">
          <div>
            <strong>${flacon15Volume}</strong>
            <div style="color:var(--muted);font-size:12px">Pocket Discovery</div>
          </div>
          <div style="font-family:var(--font-mono);font-weight:600;color:var(--gold-text)">৳${flacon15Price.toLocaleString()}</div>
        </button>
        <button type="button" class="radio-card modal-format-opt" data-format="${sampleVolume}" data-price="${samplePrice}">
          <div>
            <strong>${sampleVolume}</strong>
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
          Add ${bottleVolume} to Bag · ৳${bottlePrice.toLocaleString()}
        </button>
        <button type="button" id="modal-buy-now" class="btn btn--gold" style="justify-content:center">
          Buy Now
        </button>
      </div>
    </div>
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
    if (f.includes('decant') || f.includes('10ml')) {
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

  content.querySelector('.modal-wardrobe-btn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const isSaved = STATE.wardrobe.has(item.name);
    if (isSaved) {
      STATE.wardrobe.delete(item.name);
      btn.style.color = '';
      showToast(`Removed ${item.name} from Scent Wardrobe`);
    } else {
      STATE.wardrobe.add(item.name);
      btn.style.color = '#e5532f';
      showToast(`Saved ${item.name} to your Scent Wardrobe ✨`);
    }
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
    if (e.key === 'Escape') {
      if (dialogStack.length > 0) {
        closeDialog(dialogStack[dialogStack.length - 1].dialog);
        return;
      }
      const openModal = document.querySelector('.modal-overlay.is-open, .drawer.is-open, .mobile-nav.is-open');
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
          pending: '#f59e0b',
          confirmed: '#3b82f6',
          dispatched: '#8b5cf6',
          delivered: '#10b981',
          cancelled: '#ef4444'
        };
        const statusColor = statusColors[ord.status] || 'var(--gold)';
        const dateStr = new Date(ord.createdAt || ord.placedAt || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        const itemsList = (ord.items || []).map(i => `${i.qty}x ${escapeHtml(i.name)} (${i.format})`).join(', ');

        return `
          <div class="portal-order-card" style="background:var(--paper-warm);border:1px solid var(--line);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <strong class="order-card-id" style="font-family:var(--font-mono);font-size:13px;color:var(--gold)">${ord.id}</strong>
                <span style="font-size:12px;color:var(--muted);margin-left:8px">${dateStr}</span>
              </div>
              <span class="pill" style="font-size:12px;padding:2px 8px;text-transform:uppercase;color:${statusColor};border-color:${statusColor}">${ord.status || 'pending'}</span>
            </div>
            <div style="font-size:12px;color:var(--ink);line-height:1.4">
              ${itemsList || 'Fragrance Flacon'}
            </div>
            ${ord.notes ? `<div style="font-size:12px;color:var(--muted);font-style:italic">Order Notes: "${escapeHtml(ord.notes)}"</div>` : ''}
            ${ord.discount ? `<div style="font-size:12px;color:var(--moss);font-weight:600">Bundle Savings: -৳${Number(ord.discount).toLocaleString()}</div>` : ''}
            <div style="font-size:12px;color:var(--muted)">Deliver to: ${escapeHtml(ord.address || '')}, ${escapeHtml(ord.city || '')}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted);border-top:1px solid var(--line);padding-top:8px">
              <span>Total: <strong style="font-family:var(--font-mono);color:var(--ink)">৳${(ord.finalTotal || ord.total || 0).toLocaleString()}</strong> (${ord.paymentMethod?.toUpperCase() || 'COD'})</span>
              <button type="button" class="btn btn--gold btn-open-order-chat" data-order-id="${ord.id}" style="font-size:12px;padding:6px 14px">
                Chat with Concierge
              </button>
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
      updateNavAuthUI();
      closeAuthModal();
      showToast(`Welcome back, ${data.user.name} ✨`);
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
      updateNavAuthUI();
      closeAuthModal();
      showToast(`Welcome to Nefertum, ${data.user.name} 🪷`);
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
        isCombo: true
      };
    } else {
      const opt3 = select3?.selectedOptions[0];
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
        isCombo: true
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
}
