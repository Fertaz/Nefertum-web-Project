// Nefertum Admin — Newsletter & Patron Communications (Admin-only, API-backed, paginated)
const api = () => window.__nefertumAdminApi;

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 180;

let root = null;
let shellReady = false;
let els = {};
let subscribers = [];
let query = '';
let pageIdx = 0;
let onAuthBound = null;
let searchTimer = null;
let fetchAbort = null;
let isFetching = false;
let activeView = false;

function isAdmin() {
  return window.__adminAuthenticated && window.__adminRole === 'admin';
}

function getFilteredSubscribers() {
  const q = query.trim().toLowerCase();
  return subscribers.filter(s => {
    if (!q) return true;
    return `${s.email || ''} ${s.source || ''}`.toLowerCase().includes(q);
  });
}

async function fetchSubscribers(force = false) {
  if (!isAdmin()) return;
  if (isFetching && !force) return;
  if (fetchAbort) {
    try { fetchAbort.abort(); } catch (_) {}
  }
  const ac = new AbortController();
  fetchAbort = ac;
  isFetching = true;
  try {
    const res = await fetch('/api/admin/newsletter', { signal: ac.signal });
    if (!res.ok) return;
    const data = await res.json();
    subscribers = Array.isArray(data.subscribers) ? data.subscribers : [];
    const A = api();
    if (A && A.$) A.$.newsletterSubscribers = subscribers;
    if (activeView) updateList();
  } catch (err) {
    if (err?.name !== 'AbortError') {
      // keep existing subscribers on transient error
    }
  } finally {
    if (fetchAbort === ac) {
      fetchAbort = null;
      isFetching = false;
    }
  }
}

function ensureShell() {
  if (!root || shellReady) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, iconSvg, exportCsv, csvEscape } = A;

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Newsletter Ledger Restricted</b><span>Only Administrators can view patron email subscribers.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    shellReady = true;
    els = {};
    return;
  }

  root.innerHTML = `
    <div class="statbar em-stats">
      <article class="card">
        <div class="stat__label">Total Subscribers</div>
        <div class="stat__val" data-em-stat="total">0</div>
        <div class="stat__meta">Verified opt-in ledger</div>
      </article>
      <article class="card">
        <div class="stat__label">Filtered View</div>
        <div class="stat__val" data-em-stat="filtered">0</div>
        <div class="stat__meta">Matching current search</div>
      </article>
      <article class="card">
        <div class="stat__label">Primary Capture Source</div>
        <div class="stat__val" data-em-stat="source">footer</div>
        <div class="stat__meta">Storefront subscription origin</div>
      </article>
      <article class="card">
        <div class="stat__label">Latest Signup</div>
        <div class="stat__val" style="font-size:18px" data-em-stat="latest">—</div>
        <div class="stat__meta">Dhaka time (UTC+6)</div>
      </article>
    </div>

    <div class="toolbar em-toolbar">
      <div class="input-icon em-search">
        ${iconSvg('search')}
        <input class="input" type="search" value="${escapeHtml(query)}" placeholder="Search subscriber email or source…" data-em-q aria-label="Search subscribers" />
      </div>
      <div class="toolbar__end">
        <button class="btn btn--sm" type="button" data-em-export>${iconSvg('download')}Export CSV</button>
        <button class="btn btn--sm" type="button" data-em-refresh>Refresh</button>
      </div>
    </div>

    <div class="card em-list">
      <header class="card__head">
        <h2 class="card__title">Newsletter Subscribers</h2>
      </header>
      <div class="em-cols" data-em-cols hidden><span>Subscriber</span><span>Consent</span><span>Source</span><span>Subscribed At</span><span class="em-num">Type</span><span class="em-num">House</span><span class="em-num">State</span></div>
      <ul class="em-rows" data-em-rows></ul>
      <div data-em-empty hidden></div>
      <div class="toolbar" data-em-pager style="padding:12px 16px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span class="card__sub" data-em-pager-info>Showing 0 of 0</span>
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="btn btn--sm" data-em-prev disabled>Prev</button>
          <span class="card__sub" data-em-page-label>Page 1 / 1</span>
          <button type="button" class="btn btn--sm" data-em-next disabled>Next</button>
        </div>
      </div>
    </div>
  `;

  els = {
    statTotal: root.querySelector('[data-em-stat="total"]'),
    statFiltered: root.querySelector('[data-em-stat="filtered"]'),
    statSource: root.querySelector('[data-em-stat="source"]'),
    statLatest: root.querySelector('[data-em-stat="latest"]'),
    searchInput: root.querySelector('[data-em-q]'),
    cols: root.querySelector('[data-em-cols]'),
    rows: root.querySelector('[data-em-rows]'),
    emptyHost: root.querySelector('[data-em-empty]'),
    pager: root.querySelector('[data-em-pager]'),
    pagerInfo: root.querySelector('[data-em-pager-info]'),
    pageLabel: root.querySelector('[data-em-page-label]'),
    prevBtn: root.querySelector('[data-em-prev]'),
    nextBtn: root.querySelector('[data-em-next]')
  };

  els.searchInput?.addEventListener('input', () => {
    const nextVal = els.searchInput.value;
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchTimer = null;
      query = nextVal;
      pageIdx = 0;
      updateList();
    }, SEARCH_DEBOUNCE_MS);
  });

  root.querySelector('[data-em-refresh]')?.addEventListener('click', () => fetchSubscribers(true));

  root.querySelector('[data-em-export]')?.addEventListener('click', () => {
    const filtered = getFilteredSubscribers();
    const csvRows = [
      ['ID', 'Email', 'Source', 'ConsentedAt'],
      ...filtered.map(s => [s.id || '', s.email || '', s.source || 'footer', s.consentedAt || s.createdAt || ''])
    ];
    exportCsv(`nefertum-newsletter-${new Date().toISOString().slice(0, 10)}.csv`, csvEscape(csvRows));
  });

  els.prevBtn?.addEventListener('click', () => {
    if (pageIdx > 0) {
      pageIdx -= 1;
      updateList();
    }
  });

  els.nextBtn?.addEventListener('click', () => {
    const filtered = getFilteredSubscribers();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (pageIdx < totalPages - 1) {
      pageIdx += 1;
      updateList();
    }
  });

  shellReady = true;
}

function updateList() {
  if (!root || !activeView) return;
  const A = api();
  if (!A) return;
  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    ensureShell();
    return;
  }
  ensureShell();
  const { escapeHtml, formatNum, formatDateTime, iconSvg, emptyState, pillHtml } = A;

  const filtered = getFilteredSubscribers();
  const latestTs = subscribers[0]?.createdAt ? formatDateTime(new Date(subscribers[0].createdAt).getTime()) : '—';
  const sourcesMap = new Map();
  for (const s of subscribers) {
    const src = s.source || 'footer';
    sourcesMap.set(src, (sourcesMap.get(src) || 0) + 1);
  }
  const topSource = Array.from(sourcesMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'footer';

  if (els.statTotal) els.statTotal.textContent = formatNum(subscribers.length);
  if (els.statFiltered) els.statFiltered.textContent = formatNum(filtered.length);
  if (els.statSource) els.statSource.textContent = topSource;
  if (els.statLatest) els.statLatest.textContent = latestTs;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (pageIdx >= totalPages) pageIdx = Math.max(0, totalPages - 1);
  const startIdx = pageIdx * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  if (!filtered.length) {
    if (els.cols) els.cols.hidden = true;
    if (els.rows) {
      els.rows.hidden = true;
      els.rows.innerHTML = '';
    }
    if (els.emptyHost) {
      els.emptyHost.hidden = false;
      els.emptyHost.innerHTML = emptyState('No newsletter subscribers yet', query.trim() ? 'No matching email address or source.' : 'Subscribers opting in from the storefront footer appear here.', 'mail');
    }
    if (els.pager) els.pager.hidden = true;
  } else {
    if (els.cols) els.cols.hidden = false;
    if (els.emptyHost) {
      els.emptyHost.hidden = true;
      els.emptyHost.innerHTML = '';
    }
    if (els.rows) {
      els.rows.hidden = false;
      els.rows.innerHTML = pageItems.map(s => {
        const ts = new Date(s.consentedAt || s.createdAt || Date.now()).getTime();
        return `<li class="em-row">
          <div class="em-row__name">
            <span class="em-mail__from-av">${iconSvg('mail')}</span>
            <div><b>${escapeHtml(s.email)}</b><small>ID: ${escapeHtml(s.id || 'sub')}</small></div>
          </div>
          <div class="em-row__status">${pillHtml('Consented', 'mint')}</div>
          <div class="em-row__aud"><span>${escapeHtml(s.source || 'footer')}</span></div>
          <div class="em-row__date"><span>${escapeHtml(formatDateTime(ts))}</span></div>
          <div class="em-num"><span>Opt-In</span></div>
          <div class="em-num"><span>BDT Ledger</span></div>
          <div class="em-row__rev em-num"><span>Active</span></div>
        </li>`;
      }).join('');
    }
    if (els.pager) {
      els.pager.hidden = false;
      const from = startIdx + 1;
      const to = Math.min(filtered.length, startIdx + pageItems.length);
      if (els.pagerInfo) els.pagerInfo.textContent = `Showing ${formatNum(from)}–${formatNum(to)} of ${formatNum(filtered.length)} subscribers`;
      if (els.pageLabel) els.pageLabel.textContent = `Page ${pageIdx + 1} / ${totalPages}`;
      if (els.prevBtn) els.prevBtn.disabled = pageIdx <= 0;
      if (els.nextBtn) els.nextBtn.disabled = pageIdx >= totalPages - 1;
    }
  }
}

export const page = {
  title: 'Email & Newsletter',
  mount(el) {
    root = el;
    onAuthBound = () => {
      if (activeView) fetchSubscribers(false);
    };
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    activeView = true;
    ensureShell();
    updateList();
    fetchSubscribers(false);
  },
  leave() {
    activeView = false;
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
    if (fetchAbort) {
      try { fetchAbort.abort(); } catch (_) {}
      fetchAbort = null;
      isFetching = false;
    }
    shellReady = false;
    els = {};
    if (root) root.innerHTML = '';
  }
};
