// Nefertum Admin — Atelier Commissions & Replenishment Workflow (API-backed)
const api = () => window.__nefertumAdminApi;

let root = null;
let commissions = [];
let statusFilter = 'all';
let unsubs = [];
let onAuthBound = null;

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

async function updateCommission(id, status) {
  const A = api();
  try {
    const res = await fetch(`/api/admin/commissions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      A?.toast(out.error || 'Failed to update commission status', { ico: 'alert' });
      return;
    }
    A?.toast(`Commission ${id} marked ${status.toUpperCase()}.`, { ico: 'check' });
    await fetchCommissions();
    window.syncNefertumStore?.();
  } catch (_) {
    A?.toast('Network error updating commission', { ico: 'alert' });
  }
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, formatNum, formatDateTime, iconSvg, pillHtml, emptyState } = A;

  const products = Array.isArray(A.$.products) ? A.$.products : [];
  const lowStock = products.filter(p => Number(p.stock || 0) <= Number(p.reorderAt ?? 5));
  const activeComm = commissions.filter(c => !['completed', 'cancelled'].includes(String(c.status || '').toLowerCase()));
  const completedComm = commissions.filter(c => String(c.status || '').toLowerCase() === 'completed');

  const filtered = commissions.filter(c => {
    if (statusFilter === 'all') return true;
    return String(c.status || 'submitted').toLowerCase() === statusFilter;
  });

  const cardsHtml = filtered.length
    ? `<div class="au-grid">${filtered.map(c => {
        const st = String(c.status || 'submitted').toLowerCase();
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
      }).join('')}</div>`
    : emptyState('No atelier commissions yet', 'Custom series fragrance briefs from the storefront appear here.', 'spark');

  const lowStockHtml = lowStock.length
    ? `<div class="card"><header class="card__head"><h2 class="card__title">Low-Stock Replenishment Alerts</h2><a class="link-btn" href="#/products">Manage Inventory</a></header>
        <ul class="au-runs">${lowStock.slice(0, 8).map(p => `
          <li>
            <span class="au-kind">${iconSvg('alert')}</span>
            <div class="au-runs__who"><b>${escapeHtml(p.name)}</b><small class="mono">${escapeHtml(p.sku)} · Reorder at ${formatNum(p.reorderAt ?? 5)}</small></div>
            ${pillHtml(`${formatNum(p.stock)} left`, Number(p.stock || 0) <= 0 ? 'coral' : 'amber')}
          </li>`).join('')}
        </ul></div>`
    : '';

  root.innerHTML = `
    <div class="au-list">
      <div class="statbar">
        <article class="card au-stat">
          <div class="stat__label">Total Commissions</div>
          <div class="stat__val">${formatNum(commissions.length)}</div>
          <div class="stat__meta"><span>Persisted in /api/commissions</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">In Progress</div>
          <div class="stat__val">${formatNum(activeComm.length)}</div>
          <div class="stat__meta"><span>Submitted, consulting, compounding</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Completed Formulations</div>
          <div class="stat__val">${formatNum(completedComm.length)}</div>
          <div class="stat__meta"><span>Ready for patron delivery</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Low-Stock Triggers</div>
          <div class="stat__val">${formatNum(lowStock.length)}</div>
          <div class="stat__meta"><span>SKUs at or below threshold</span></div>
        </article>
      </div>

      <div class="toolbar">
        <div class="seg" role="tablist" aria-label="Commission stage filter">
          <button type="button" data-cm-filter="all" aria-selected="${statusFilter === 'all'}">All</button>
          ${COMMISSION_STAGES.map(st => `<button type="button" data-cm-filter="${st}" aria-selected="${statusFilter === st}">${STAGE_LABELS[st]}</button>`).join('')}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cm-refresh>Refresh</button>
        </div>
      </div>

      ${cardsHtml}
      ${lowStockHtml}
    </div>
  `;

  root.querySelectorAll('[data-cm-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      statusFilter = btn.dataset.cmFilter || 'all';
      render();
    });
  });

  root.querySelector('[data-cm-refresh]')?.addEventListener('click', fetchCommissions);

  root.querySelectorAll('[data-comm-id]').forEach(sel => {
    sel.addEventListener('change', (e) => {
      updateCommission(e.target.dataset.commId, e.target.value);
    });
  });
}

export const page = {
  title: 'Automations & Atelier Workflow',
  mount(el) {
    root = el;
    const A = api();
    if (A) {
      unsubs.push(A.subscribeStore('products', render));
      unsubs.push(A.subscribeStore('boards', render));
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
