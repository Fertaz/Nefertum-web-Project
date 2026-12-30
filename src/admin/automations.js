// Nefertum Admin — Atelier Commissions & Replenishment Workflow (API-backed)
const api = () => window.__nefertumAdminApi;

const PAGE_SIZE = 24;

let root = null;
let boundRoot = null;
let commissions = [];
let statusFilter = 'all';
let pageIdx = 0;
let unsubs = [];
let onAuthBound = null;
let refs = null;
let lastLowStockSig = null;

const COMMISSION_STAGES = ['submitted', 'consulting', 'compounding', 'completed', 'cancelled'];
const STAGE_LABELS = {
  submitted: 'Submitted',
  consulting: 'Consulting',
  compounding: 'Compounding',
  completed: 'Completed',
  cancelled: 'Cancelled'
};
const STAGE_TONES = {
  submitted: 'amber',
  consulting: 'blue',
  compounding: 'sea',
  completed: 'mint',
  cancelled: 'coral'
};

const getStage = (c) => String(c.status || 'submitted').toLowerCase();

function getFilteredCommissions() {
  if (statusFilter === 'all') return commissions;
  return commissions.filter(c => getStage(c) === statusFilter);
}

async function fetchCommissions() {
  if (!window.__adminAuthenticated) return;
  try {
    const res = await fetch('/api/commissions');
    if (!res.ok) return;
    const data = await res.json();
    commissions = Array.isArray(data.commissions) ? data.commissions : [];
    render();
  } catch (_) {}
}

async function updateCommission(id, status, selectEl) {
  const A = api();
  const prev = commissions.find(c => c.id === id);
  const prevStatus = prev ? getStage(prev) : null;
  if (selectEl) selectEl.disabled = true;
  try {
    const res = await fetch(`/api/admin/commissions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (selectEl && prevStatus) selectEl.value = prevStatus;
      A?.toast(out.error || 'Failed to update commission status', { ico: 'alert' });
      return;
    }
    A?.toast(`Commission ${id} marked ${status.toUpperCase()}.`, { ico: 'check' });
    await fetchCommissions();
    window.syncNefertumStore?.();
  } catch (_) {
    if (selectEl && prevStatus) selectEl.value = prevStatus;
    A?.toast('Network error updating commission', { ico: 'alert' });
  } finally {
    if (selectEl && selectEl.isConnected) selectEl.disabled = false;
  }
}

function ensureShell(A) {
  if (refs && refs.shell && root.contains(refs.shell)) return true;
  lastLowStockSig = null;
  root.innerHTML = `
    <div class="au-list" data-cm-shell>
      <div class="statbar">
        <article class="card au-stat">
          <div class="stat__label">Total Commissions</div>
          <div class="stat__val" data-cm-stat="total">0</div>
          <div class="stat__meta"><span>Persisted in /api/commissions</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">In Progress</div>
          <div class="stat__val" data-cm-stat="active">0</div>
          <div class="stat__meta"><span>Submitted, consulting, compounding</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Completed Formulations</div>
          <div class="stat__val" data-cm-stat="completed">0</div>
          <div class="stat__meta"><span>Ready for patron delivery</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Low-Stock Triggers</div>
          <div class="stat__val" data-cm-stat="low">0</div>
          <div class="stat__meta"><span>SKUs at or below threshold</span></div>
        </article>
      </div>

      <div class="toolbar" data-cm-toolbar>
        <div class="seg" role="tablist" aria-label="Commission stage filter">
          <button type="button" data-cm-filter="all" aria-selected="${statusFilter === 'all'}">All</button>
          ${COMMISSION_STAGES.map(st => `<button type="button" data-cm-filter="${st}" aria-selected="${statusFilter === st}">${STAGE_LABELS[st]}</button>`).join('')}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cm-refresh>Refresh</button>
        </div>
      </div>

      <div data-cm-body></div>
      <div data-cm-lowstock></div>
    </div>
  `;
  refs = {
    shell: root.querySelector('[data-cm-shell]'),
    toolbar: root.querySelector('[data-cm-toolbar]'),
    statTotal: root.querySelector('[data-cm-stat="total"]'),
    statActive: root.querySelector('[data-cm-stat="active"]'),
    statCompleted: root.querySelector('[data-cm-stat="completed"]'),
    statLow: root.querySelector('[data-cm-stat="low"]'),
    filterButtons: Array.from(root.querySelectorAll('[data-cm-filter]')),
    body: root.querySelector('[data-cm-body]'),
    lowStock: root.querySelector('[data-cm-lowstock]')
  };
  return Boolean(A);
}

function renderCardHtml(c, A) {
  const { escapeHtml, formatDateTime, iconSvg, pillHtml } = A;
  const st = getStage(c);
  const ts = new Date(c.createdAt || Date.now()).getTime();
  return `<article class="card au-card ${st === 'cancelled' ? 'is-off' : ''}">
    <div class="au-card__top">
      <div class="au-kind">${iconSvg('spark')}</div>
      <div class="au-card__name">
        <h3>${escapeHtml(c.patronName || 'Atelier Patron')}</h3>
        <p>${escapeHtml(c.accordFamily || 'Signature Accord')} · ${escapeHtml(c.occasion || 'Custom Series')}</p>
      </div>
      ${pillHtml(STAGE_LABELS[st] || st, STAGE_TONES[st] || 'gray')}
    </div>
    <dl class="au-card__stats">
      <div><dt>Phone</dt><dd>${escapeHtml(c.phone || '—')}</dd></div>
      <div><dt>Inscription</dt><dd>${escapeHtml(c.inscription || 'None')}</dd></div>
      <div><dt>Submitted</dt><dd>${escapeHtml(formatDateTime(ts))}</dd></div>
    </dl>
    ${c.notes ? `<p class="card__sub">${escapeHtml(c.notes)}</p>` : ''}
    <div class="au-card__foot">
      <span class="card__sub">${escapeHtml(c.id)}</span>
      <select class="select" style="width:auto;height:32px;font-size:12px" data-comm-id="${escapeHtml(c.id)}" aria-label="Commission stage for ${escapeHtml(c.patronName || c.id)}">
        ${COMMISSION_STAGES.map(s => `<option value="${s}" ${st === s ? 'selected' : ''}>${STAGE_LABELS[s]}</option>`).join('')}
      </select>
    </div>
  </article>`;
}

function renderCommissionsSection(scrollToToolbar = false) {
  if (!root) return;
  const A = api();
  if (!A) return;
  ensureShell(A);

  for (const btn of refs.filterButtons) {
    const active = (btn.dataset.cmFilter || 'all') === statusFilter;
    btn.setAttribute('aria-selected', String(active));
  }

  const { formatNum, emptyState } = A;
  const filtered = getFilteredCommissions();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (pageIdx >= totalPages) pageIdx = totalPages - 1;
  if (pageIdx < 0) pageIdx = 0;

  if (!filtered.length) {
    refs.body.innerHTML = emptyState('No atelier commissions yet', 'Custom series fragrance briefs from the storefront appear here.', 'spark');
    return;
  }

  const start = pageIdx * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, filtered.length);
  const pageItems = filtered.slice(start, end);

  const pagerHtml = totalPages > 1
    ? `<nav class="toolbar" data-cm-pager aria-label="Commission pagination" style="margin-top:12px">
        <span class="card__sub" data-cm-page-info>Showing ${formatNum(start + 1)}–${formatNum(end)} of ${formatNum(filtered.length)} · Page ${pageIdx + 1} of ${totalPages}</span>
        <div class="toolbar__end" style="gap:6px">
          <button type="button" class="btn btn--sm" data-cm-prev ${pageIdx <= 0 ? 'disabled' : ''}>Prev</button>
          <button type="button" class="btn btn--sm" data-cm-next ${pageIdx >= totalPages - 1 ? 'disabled' : ''}>Next</button>
        </div>
      </nav>`
    : '';

  refs.body.innerHTML = `<div class="au-grid">${pageItems.map(c => renderCardHtml(c, A)).join('')}</div>${pagerHtml}`;

  if (scrollToToolbar && refs.toolbar) {
    const rect = refs.toolbar.getBoundingClientRect();
    if (rect.top < 0) refs.toolbar.scrollIntoView({ behavior: 'auto', block: 'start' });
  }
}

function renderLowStock(lowStock, A) {
  const { escapeHtml, formatNum, iconSvg, pillHtml } = A;
  const top = lowStock.slice(0, 8);
  const sig = top.map(p => `${p.id}|${p.name}|${p.sku}|${p.stock}|${p.reorderAt ?? 5}`).join(';;');
  if (sig === lastLowStockSig) return;
  lastLowStockSig = sig;
  refs.lowStock.innerHTML = top.length
    ? `<div class="card"><header class="card__head"><h2 class="card__title">Low-Stock Replenishment Alerts</h2><a class="link-btn" href="#/products">Manage Inventory</a></header>
        <ul class="au-runs">${top.map(p => `
          <li>
            <span class="au-kind">${iconSvg('alert')}</span>
            <div class="au-runs__who"><b>${escapeHtml(p.name)}</b><small class="mono">${escapeHtml(p.sku)} · Reorder at ${formatNum(p.reorderAt ?? 5)}</small></div>
            ${pillHtml(`${formatNum(p.stock)} left`, Number(p.stock || 0) <= 0 ? 'coral' : 'amber')}
          </li>`).join('')}
        </ul></div>`
    : '';
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  ensureShell(A);

  const products = Array.isArray(A.$.products) ? A.$.products : [];
  const lowStock = products.filter(p => Number(p.stock || 0) <= Number(p.reorderAt ?? 5));
  let activeCount = 0;
  let completedCount = 0;
  for (const c of commissions) {
    const st = getStage(c);
    if (st === 'completed') completedCount += 1;
    else if (st !== 'cancelled') activeCount += 1;
  }

  const { formatNum } = A;
  const setStat = (el, val) => {
    const txt = formatNum(val);
    if (el && el.textContent !== txt) el.textContent = txt;
  };
  setStat(refs.statTotal, commissions.length);
  setStat(refs.statActive, activeCount);
  setStat(refs.statCompleted, completedCount);
  setStat(refs.statLow, lowStock.length);

  renderCommissionsSection(false);
  renderLowStock(lowStock, A);
}

function onRootClick(e) {
  const filterBtn = e.target.closest?.('[data-cm-filter]');
  if (filterBtn && root?.contains(filterBtn)) {
    const nextFilter = filterBtn.dataset.cmFilter || 'all';
    if (nextFilter !== statusFilter || pageIdx !== 0) {
      statusFilter = nextFilter;
      pageIdx = 0;
      renderCommissionsSection(false);
    }
    return;
  }
  if (e.target.closest?.('[data-cm-refresh]')) {
    fetchCommissions();
    return;
  }
  if (e.target.closest?.('[data-cm-prev]')) {
    if (pageIdx > 0) {
      pageIdx -= 1;
      renderCommissionsSection(true);
    }
    return;
  }
  if (e.target.closest?.('[data-cm-next]')) {
    const total = getFilteredCommissions().length;
    const maxPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
    if (pageIdx < maxPage) {
      pageIdx += 1;
      renderCommissionsSection(true);
    }
  }
}

function onRootChange(e) {
  const sel = e.target.closest?.('select[data-comm-id]');
  if (sel && root?.contains(sel)) {
    updateCommission(sel.dataset.commId, sel.value, sel);
  }
}

export const page = {
  title: 'Automations & Atelier Workflow',
  mount(el) {
    if (boundRoot && boundRoot !== el) {
      boundRoot.removeEventListener('click', onRootClick);
      boundRoot.removeEventListener('change', onRootChange);
      boundRoot = null;
    }
    root = el;
    refs = null;
    lastLowStockSig = null;
    if (boundRoot !== el) {
      el.addEventListener('click', onRootClick);
      el.addEventListener('change', onRootChange);
      boundRoot = el;
    }
    const A = api();
    if (A) {
      const onStore = () => { if (root && !root.hidden) render(); };
      unsubs.push(A.subscribeStore('products', onStore));
      unsubs.push(A.subscribeStore('boards', onStore));
    }
    onAuthBound = () => fetchCommissions();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    render();
    fetchCommissions();
  },
  leave() {}
};
