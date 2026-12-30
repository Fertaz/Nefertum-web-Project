// Nefertum Admin — Dashboard Overview (API-backed, zero PRNG, deduped commissions)
const api = () => window.__nefertumAdminApi;

let root = null;
let range = '30D';
let analyticsData = null;
let commissions = [];
let loading = false;
let fetchAbort = null;
let activeView = false;
let unsubs = [];
let onAuthBound = null;

function isAdmin() {
  return window.__adminAuthenticated && window.__adminRole === 'admin';
}

async function fetchDashboardData(force = false) {
  if (!isAdmin()) return;
  if (loading && !force) return;

  // Reuse boot-synced commissions on initial non-forced load to avoid duplicate /api/commissions
  let reuseCommissions = false;
  if (!force) {
    if (window.__nefertumSyncPromise) {
      try { await window.__nefertumSyncPromise; } catch (_) {}
    }
    const syncedAt = Number(window.__nefertumStoreSyncedAt || 0);
    if (Array.isArray(window.__nefertumCommissions) && syncedAt > 0 && Date.now() - syncedAt < 5000) {
      commissions = window.__nefertumCommissions;
      reuseCommissions = true;
    }
  }

  if (fetchAbort) {
    try { fetchAbort.abort(); } catch (_) {}
  }
  const ac = new AbortController();
  fetchAbort = ac;
  loading = true;
  try {
    const requests = [fetch(`/api/analytics?range=${encodeURIComponent(range)}&channel=all`, { signal: ac.signal })];
    if (!reuseCommissions) {
      requests.push(fetch('/api/commissions', { signal: ac.signal }));
    }
    const [anRes, cmRes] = await Promise.all(requests);
    if (anRes && anRes.ok) {
      analyticsData = await anRes.json();
    }
    if (cmRes && cmRes.ok) {
      const cmJson = await cmRes.json();
      commissions = Array.isArray(cmJson.commissions) ? cmJson.commissions : [];
      window.__nefertumCommissions = commissions;
    }
  } catch (err) {
    if (err?.name !== 'AbortError') {
      // Keep last known store values on transient error
    }
  } finally {
    if (fetchAbort === ac) {
      fetchAbort = null;
      loading = false;
    }
    if (activeView) render();
  }
}

function render() {
  if (!root || !activeView) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, formatBDT, formatCompactBDT, formatNum, formatDateTime, iconSvg, statusPill } = A;

  const prevFocusHref = root.contains(document.activeElement)
    ? document.activeElement.closest?.('tr[data-href]')?.dataset?.href || ''
    : '';

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Operations Dashboard Restricted</b><span>Staff accounts operate in Orders, Products, and Messages.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    return;
  }

  const orders = Array.isArray(A.$.orders) ? A.$.orders : [];
  const products = Array.isArray(A.$.products) ? A.$.products : [];

  const totalRevenue = Number(analyticsData?.totalRevenue ?? orders.filter(o => A.normalizeOrderStatus(o.status) !== 'cancelled').reduce((s, o) => s + A.orderTotal(o), 0)) || 0;
  const totalOrders = Number(analyticsData?.totalOrders ?? orders.filter(o => A.normalizeOrderStatus(o.status) !== 'cancelled').length) || 0;
  const aov = totalOrders > 0 ? Math.round(Number(analyticsData?.aov ?? (totalRevenue / totalOrders)) || 0) : 0;
  const cancelledOrders = Number(analyticsData?.cancelledOrders ?? orders.filter(o => A.normalizeOrderStatus(o.status) === 'cancelled').length) || 0;

  const lowStockCount = products.filter(p => Number(p.stock || 0) <= Number(p.reorderAt ?? 5)).length;
  const activeOrdersCount = orders.filter(o => !['delivered', 'cancelled'].includes(A.normalizeOrderStatus(o.status))).length;
  const deliveredCount = orders.filter(o => A.normalizeOrderStatus(o.status) === 'delivered').length;
  const fulfillmentRate = totalOrders > 0 ? Math.round((deliveredCount / totalOrders) * 100) : 0;

  const series = Array.isArray(analyticsData?.series) ? analyticsData.series : [];
  const maxRev = Math.max(1, ...series.map(s => Number(s.revenue) || 0));
  const channels = Array.isArray(analyticsData?.channels) ? analyticsData.channels : [];
  const weekdayHist = Array.isArray(analyticsData?.weekdayHistogram) && analyticsData.weekdayHistogram.length === 7
    ? analyticsData.weekdayHistogram
    : [0, 0, 0, 0, 0, 0, 0];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const maxDay = Math.max(1, ...weekdayHist);
  const activeCommissions = commissions.filter(c => !['completed', 'cancelled'].includes(String(c.status || '').toLowerCase())).length;

  const gaugeDash = Math.max(0, Math.min(100, fulfillmentRate));
  const seriesBars = series.length
    ? series.slice(-12).map(pt => {
        const rev = Number(pt.revenue) || 0;
        const pct = Math.max(6, Math.round((rev / maxRev) * 100));
        return `
          <div class="db-col is-on" title="${escapeHtml(pt.date)}: ${formatBDT(rev)} (${formatNum(pt.orders)} orders)">
            <div class="db-col__track">
              <div class="db-col__fill" style="top:${100 - pct}%"></div>
            </div>
            <span class="db-col__x">${escapeHtml(String(pt.date || '').slice(-5))}</span>
          </div>`;
      }).join('')
    : `<div class="empty" style="grid-column:1/-1;padding:36px 12px">${iconSvg('chart')}<b>No orders recorded in ${escapeHtml(range)}</b><span>Storefront revenue in BDT (৳) appears here as orders arrive.</span></div>`;

  const recentOrdersHtml = orders.length
    ? `<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Patron</th><th>Status</th><th class="num">Total (৳)</th></tr></thead><tbody>${orders.slice(0, 6).map(o => `
        <tr data-href="#/orders/${encodeURIComponent(o.orderRef || String(o.id).replace(/^#/, ''))}" role="button" tabindex="0" aria-label="Open order ${escapeHtml(o.orderRef || o.id)}">
          <td class="ord-id"><b>${escapeHtml(o.orderRef || o.id)}</b></td>
          <td>${escapeHtml(o.customerName || 'Atelier Patron')}</td>
          <td>${statusPill(o.status)}</td>
          <td class="num"><b>${formatBDT(A.orderTotal(o))}</b></td>
        </tr>`).join('')}</tbody></table></div>`
    : `<div class="empty">${iconSvg('cart')}<b>No orders yet</b><span>Completed checkouts from the storefront will appear here.</span></div>`;

  const channelHtml = channels.length
    ? `<div class="db-legend">${channels.map((ch, idx) => `
        <button type="button" data-ch="${escapeHtml(ch.channel)}">
          <i style="--c:var(--c${(idx % 5) + 1})"></i>
          <span class="db-legend__l">${escapeHtml(String(ch.channel || 'cod').toUpperCase())} (${formatNum(ch.orders)})</span>
          <span class="db-legend__v">${formatBDT(ch.revenue)}</span>
        </button>`).join('')}</div>`
    : `<p class="card__sub">No payment channel activity recorded yet for this window.</p>`;

  root.innerHTML = `
    <div class="toolbar db-bar">
      <div class="db-asof">${iconSvg('clock')}<span>Dhaka Atelier · Updated ${escapeHtml(formatDateTime(Date.now()))}</span></div>
      <div class="seg" role="tablist" aria-label="Time window" data-db-range>
        ${['7D', '30D', '90D', '12M'].map(r => `<button type="button" data-value="${r}" aria-selected="${r === range}">${r}</button>`).join('')}
      </div>
      <div class="toolbar__end">
        <button class="btn btn--sm" type="button" data-db-refresh>Refresh</button>
        <a class="btn btn--sm btn--primary" href="#/orders">Manage Orders</a>
      </div>
    </div>

    <div class="db">
      <div class="db-kpis">
        <article class="card db-kpi tile--sky">
          <div class="stat__label">Net Revenue (${escapeHtml(range)})</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${formatBDT(totalRevenue)}</div>
              <div class="stat__meta"><span>${formatNum(totalOrders)} active orders</span></div>
            </div>
          </div>
          <a class="more-link" href="#/analytics">Open Analytics →</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Average Order Value</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${formatBDT(aov)}</div>
              <div class="stat__meta"><span>${formatNum(cancelledOrders)} cancelled</span></div>
            </div>
          </div>
          <a class="more-link" href="#/orders">View Order Ledger →</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Active Dispatch Queue</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${formatNum(activeOrdersCount)}</div>
              <div class="stat__meta"><span>${formatNum(activeCommissions)} atelier commissions</span></div>
            </div>
          </div>
          <a class="more-link" href="#/automations">Commission Workflow →</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Catalog &amp; Stock Alerts</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${formatNum(products.length)}</div>
              <div class="stat__meta"><span>${formatNum(lowStockCount)} low stock SKUs</span></div>
            </div>
          </div>
          <a class="more-link" href="#/products">Inspect Inventory →</a>
        </article>
      </div>

      <article class="card db-perf">
        <header class="card__head">
          <h2 class="card__title">Fulfillment Rate</h2>
          <span class="pill pill--blue">${formatNum(deliveredCount)} / ${formatNum(totalOrders)} delivered</span>
        </header>
        <div class="db-gauge">
          <svg viewBox="0 0 220 124" aria-hidden="true">
            <defs>
              <linearGradient id="db-gauge-g" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="var(--primary-2)"/>
                <stop offset="100%" stop-color="var(--primary)"/>
              </linearGradient>
            </defs>
            <path class="db-g-track" d="M 24 106 A 86 86 0 0 1 196 106" pathLength="100"/>
            <path class="db-g-arc" d="M 24 106 A 86 86 0 0 1 196 106" pathLength="100" style="stroke-dasharray:${gaugeDash} 100"/>
          </svg>
          <div class="db-gauge__c">
            <b>${fulfillmentRate}%</b>
            <small>Delivered share</small>
          </div>
        </div>
        <div class="db-note">
          <h3>${totalOrders > 0 ? 'Dhaka Atelier Operations Active' : 'Ready for Storefront Orders'}</h3>
          <p>${totalOrders > 0 ? `${formatNum(activeOrdersCount)} active orders are progressing through verification, packing, and courier dispatch.` : 'No orders placed yet. Storefront orders sync here in real time.'}</p>
        </div>
      </article>

      <article class="card db-an">
        <header class="card__head">
          <h2 class="card__title">Revenue Trend (BDT)</h2>
          <span class="db-an__sum">${formatCompactBDT(totalRevenue)} across ${formatNum(series.length)} period${series.length === 1 ? '' : 's'}</span>
        </header>
        <div class="db-chart">
          <div class="db-plot">
            <div class="db-cols" style="grid-template-columns:repeat(${Math.max(1, Math.min(12, series.length))},minmax(0,1fr))">
              ${seriesBars}
            </div>
          </div>
        </div>
      </article>

      <article class="card db-heatc">
        <header class="card__head">
          <h2 class="card__title">Recent Storefront Orders</h2>
          <div class="card__actions"><a class="link-btn" href="#/orders">All orders</a></div>
        </header>
        ${recentOrdersHtml}
      </article>

      <article class="card db-vis">
        <header class="card__head">
          <h2 class="card__title">Payment Channels &amp; Weekly Pace</h2>
        </header>
        ${channelHtml}
        <div style="margin-top:16px">
          <div class="stat__label" style="margin-bottom:8px">Orders by Day (Dhaka Time)</div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-items:end;height:72px">
            ${weekdayHist.map((cnt, i) => {
              const hPct = cnt > 0 ? Math.max(14, Math.round((cnt / maxDay) * 100)) : 6;
              return `<div style="display:grid;gap:4px;justify-items:center;height:100%;align-content:end">
                <div style="width:100%;height:${hPct}%;background:${cnt > 0 ? 'var(--primary)' : 'var(--well)'};border-radius:6px" title="${dayNames[i]}: ${cnt} orders"></div>
                <small style="font-size:11px;color:var(--faint)">${dayNames[i]}</small>
              </div>`;
            }).join('')}
          </div>
        </div>
      </article>
    </div>
  `;

  root.querySelectorAll('[data-db-range] button').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.value || '30D';
      if (next !== range) {
        range = next;
        fetchDashboardData(true);
      }
    });
  });

  root.querySelector('[data-db-refresh]')?.addEventListener('click', () => {
    window.syncNefertumStore?.();
    fetchDashboardData(true);
  });

  const tbody = root.querySelector('.db-heatc tbody');
  tbody?.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr) location.hash = tr.dataset.href;
  });
  tbody?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const tr = e.target.closest('tr[data-href]');
    if (!tr) return;
    e.preventDefault();
    location.hash = tr.dataset.href;
  });

  if (prevFocusHref && tbody) {
    const matchRow = Array.from(tbody.querySelectorAll('tr[data-href]')).find(node => node.dataset.href === prevFocusHref);
    matchRow?.focus?.();
  }
}

export const page = {
  title: 'Dashboard',
  mount(el) {
    root = el;
    const A = api();
    if (A) {
      unsubs.push(A.subscribeStore('orders', () => {
        if (activeView) render();
      }));
      unsubs.push(A.subscribeStore('products', () => {
        if (activeView) render();
      }));
      unsubs.push(A.subscribeStore('boards', () => {
        if (Array.isArray(window.__nefertumCommissions)) commissions = window.__nefertumCommissions;
        if (activeView) render();
      }));
    }
    onAuthBound = () => {
      if (activeView) fetchDashboardData(false);
    };
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    activeView = true;
    render();
    fetchDashboardData(false);
  },
  leave() {
    activeView = false;
    if (fetchAbort) {
      try { fetchAbort.abort(); } catch (_) {}
      fetchAbort = null;
      loading = false;
    }
    if (root) root.innerHTML = '';
  }
};
