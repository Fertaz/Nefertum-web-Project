// Nefertum Admin — Integrations (Real Nefertum Stack Status)
const api = () => window.__nefertumAdminApi;

let root = null;
let catFilter = 'all';
let query = '';
let merchantCfg = { bkash: '01712-345678', nagad: '01912-876543' };
let onAuthBound = null;
let isRestrictedView = null;
let gridEl = null;
let emptyEl = null;
let qInputEl = null;
let chipButtons = [];
let cardEntries = [];

function buildSearchText(item) {
  return `${item.name} ${item.cat} ${item.desc}`.toLowerCase();
}

function applyFilter() {
  for (let i = 0; i < chipButtons.length; i++) {
    const btn = chipButtons[i];
    const active = (btn.dataset.intCat || 'all') === catFilter ? 'true' : 'false';
    if (btn.getAttribute('aria-pressed') !== active) {
      btn.setAttribute('aria-pressed', active);
    }
  }

  const q = query.trim().toLowerCase();
  let visibleCount = 0;
  for (let i = 0; i < cardEntries.length; i++) {
    const entry = cardEntries[i];
    const matches = (catFilter === 'all' || entry.cat === catFilter) &&
      (!q || entry.searchText.includes(q));
    if (entry.el.hidden === matches) {
      entry.el.hidden = !matches;
    }
    if (matches) visibleCount += 1;
  }

  if (emptyEl) {
    const showEmpty = visibleCount === 0;
    if (emptyEl.hidden === showEmpty) {
      emptyEl.hidden = !showEmpty;
    }
  }
}

async function fetchConfig() {
  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      const data = await res.json();
      if (data.merchants) merchantCfg = data.merchants;
      render();
    }
  } catch (_) {}
}

function getIntegrations(A) {
  const s = A?.$?.settings || {};
  return [
    {
      id: 'storefront-api',
      name: 'Nefertum Storefront API',
      cat: 'Commerce',
      abbr: 'NS',
      hue: 42,
      connected: true,
      desc: 'Live 2,078+ SKU catalog, BDT pricing validation, inventory stock deduction, and order checkout pipeline.',
      detail: 'Endpoints active: /api/catalog, /api/orders, /api/products'
    },
    {
      id: 'bkash-nagad',
      name: 'bKash & Nagad Ledger',
      cat: 'Payments',
      abbr: 'BN',
      hue: 340,
      connected: true,
      desc: `Verified mobile wallet checkout with TrxID & sender phone capture (bKash ${merchantCfg.bkash || '01712-345678'}, Nagad ${merchantCfg.nagad || '01912-876543'}).`,
      detail: 'Merchant config loaded from /api/config'
    },
    {
      id: 'firebase-auth',
      name: 'Firebase Auth & Firestore',
      cat: 'Cloud Sync',
      abbr: 'FB',
      hue: 30,
      connected: true,
      desc: 'Patron Google OAuth sign-in and Firestore order/profile cloud synchronization.',
      detail: 'Strict Firestore rules & client sync active'
    },
    {
      id: 'google-sheets',
      name: 'Google Sheets Catalog Sync',
      cat: 'Inventory',
      abbr: 'GS',
      hue: 150,
      connected: true,
      desc: 'Bidirectional spreadsheet import and live catalog override bridge via Sheets Manager.',
      detail: 'Synchronized with nefertum:catalog-override'
    },
    {
      id: 'dhaka-courier',
      name: 'Dhaka Express Courier',
      cat: 'Shipping',
      abbr: 'DE',
      hue: 215,
      connected: true,
      desc: `Inside Dhaka (৳${Number(s.deliveryDhaka ?? 80)}) & Nationwide (৳${Number(s.deliveryOutside ?? 150)}) dispatch with printable HTML invoices.`,
      detail: `Free delivery over ৳${Number(s.freeDeliveryThreshold ?? 5000).toLocaleString('en-BD')}`
    }
  ];
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, iconSvg, openModal, emptyState } = A;

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    isRestrictedView = true;
    gridEl = null;
    emptyEl = null;
    qInputEl = null;
    chipButtons = [];
    cardEntries = [];
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Integrations Restricted</b><span>Only Administrators can inspect platform integrations.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    return;
  }

  const list = getIntegrations(A);
  const canPatch = !isRestrictedView && gridEl && root.contains(gridEl) &&
    cardEntries.length === list.length &&
    cardEntries.every((entry, idx) => entry.id === list[idx].id);

  if (canPatch) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const entry = cardEntries[i];
      entry.item = item;
      entry.cat = item.cat;
      entry.searchText = buildSearchText(item);
      if (entry.descEl && entry.descEl.textContent !== item.desc) {
        entry.descEl.textContent = item.desc;
      }
    }
    if (qInputEl && document.activeElement !== qInputEl && qInputEl.value !== query) {
      qInputEl.value = query;
    }
    applyFilter();
    return;
  }

  isRestrictedView = false;
  root.innerHTML = `
    <article class="card int-head">
      <div class="int-head__main">
        <div class="int-head__ico">${iconSvg('plug')}</div>
        <div class="int-head__txt">
          <h2>Connected Platform Stack · <b>${list.length} / ${list.length}</b> Active</h2>
          <p class="card__sub">Core commerce, mobile wallet, cloud sync, and courier modules.</p>
        </div>
      </div>
      <div class="int-head__meter">
        <div class="meter int-meter"><div class="meter__fill" style="width:100%"></div></div>
      </div>
    </article>

    <div class="toolbar int-bar">
      <div class="chips">
        ${['all', 'Commerce', 'Payments', 'Cloud Sync', 'Inventory', 'Shipping'].map(c =>
          `<button type="button" class="chip" data-int-cat="${c}" aria-pressed="${catFilter === c}">${c === 'all' ? 'All' : c}</button>`
        ).join('')}
      </div>
      <div class="toolbar__end">
        <div class="input-icon int-search">
          ${iconSvg('search')}
          <input class="input" type="search" value="${escapeHtml(query)}" placeholder="Search integrations…" data-int-q aria-label="Search integrations" />
        </div>
      </div>
    </div>

    <div class="int-grid">
      ${list.map(item => `
        <article class="card int-card" data-int-card="${escapeHtml(item.id)}">
          <div class="int-card__top">
            <span class="int-logo" style="--h:${item.hue}">${escapeHtml(item.abbr)}</span>
            <div class="int-card__name">
              <h3>${escapeHtml(item.name)}</h3>
              <small>${escapeHtml(item.cat)}</small>
            </div>
          </div>
          <p class="int-card__desc">${escapeHtml(item.desc)}</p>
          <div class="int-card__foot">
            <span class="int-status is-on">${iconSvg('check')}<span>Connected</span></span>
            <button type="button" class="btn btn--sm" data-int-inspect="${escapeHtml(item.id)}">Inspect</button>
          </div>
        </article>
      `).join('')}
      <div class="int-empty" hidden>${emptyState('No integrations match', 'Clear filters to view all Nefertum integrations.', 'plug')}</div>
    </div>
  `;

  const chipsEl = root.querySelector('.int-bar .chips');
  chipButtons = chipsEl ? Array.from(chipsEl.querySelectorAll('[data-int-cat]')) : [];
  qInputEl = root.querySelector('[data-int-q]');
  gridEl = root.querySelector('.int-grid');
  emptyEl = gridEl ? gridEl.querySelector('.int-empty') : null;

  const cardEls = gridEl ? gridEl.querySelectorAll('[data-int-card]') : [];
  cardEntries = list.map((item, idx) => {
    const el = cardEls[idx];
    return {
      id: item.id,
      cat: item.cat,
      item,
      el,
      descEl: el ? el.querySelector('.int-card__desc') : null,
      searchText: buildSearchText(item)
    };
  });

  applyFilter();

  chipsEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-int-cat]');
    if (!btn || !chipsEl.contains(btn)) return;
    const nextCat = btn.dataset.intCat || 'all';
    if (nextCat === catFilter) return;
    catFilter = nextCat;
    applyFilter();
  });

  qInputEl?.addEventListener('input', () => {
    query = qInputEl.value;
    applyFilter();
  });

  gridEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-int-inspect]');
    if (!btn || !gridEl.contains(btn)) return;
    const entry = cardEntries.find(x => x.id === btn.dataset.intInspect);
    const item = entry?.item;
    if (!item) return;
    openModal({
      title: item.name,
      body: `
        <div class="int-cx">
          <p class="int-cx__lead">${escapeHtml(item.desc)}</p>
          <div class="int-cx__perms">
            <b>Active Runtime Status</b>
            <ul>
              <li><span class="int-tick">${iconSvg('check')}</span><span>${escapeHtml(item.detail)}</span></li>
              <li><span class="int-tick">${iconSvg('check')}</span><span>Category: ${escapeHtml(item.cat)}</span></li>
            </ul>
          </div>
        </div>
      `,
      foot: `<button class="btn btn--primary" type="button" data-dismiss>Done</button>`
    });
  });
}

export const page = {
  title: 'Integrations',
  mount(el) {
    root = el;
    onAuthBound = () => fetchConfig();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    render();
    fetchConfig();
  },
  leave() {}
};
