// Nefertum Admin — Orders Ledger (6 canonical statuses, API-backed, paginated, event-delegated)
const api = () => window.__nefertumAdminApi;

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 180;

let root = null;
let shellReady = false;
let els = {};
let statusFilter = 'all';
let query = '';
let pageIdx = 0;
let selectedIds = new Set();
let rawApiOrders = [];
let unsubs = [];
let onAuthBound = null;
let searchTimer = null;
let fetchAbort = null;
let isFetching = false;
let activeView = false;
let bulkBusy = false;
let renderCount = 0;


function mapApiOrder(ord, A) {
  const normStatus = A.normalizeOrderStatus(ord.status || 'pending');
  const orderRef = ord.orderId || ord.id;
  const customerName = ord.customerName || 'Atelier Patron';
  const phone = ord.phone || '';
  const city = ord.city || '';
  const paymentMethod = ord.paymentMethod || 'cod';
  const trxId = ord.paymentDetails?.trxId || '';
  return {
    id: orderRef,
    orderRef,
    customerName,
    phone,
    city,
    address: ord.address || '',
    zone: ord.zone || 'inside_dhaka',
    paymentMethod,
    trxId,
    senderPhone: ord.paymentDetails?.senderPhone || '',
    couponCode: ord.couponCode || null,
    discount: Number(ord.discount || ord.couponDiscount || 0),
    shipping: Number(ord.deliveryCost || 0),
    giftWrap: Boolean(ord.giftWrap),
    giftNote: ord.giftNote || '',
    total: Number(ord.finalTotal || 0),
    lines: Array.isArray(ord.items) ? ord.items : [],
    status: normStatus,
    placed: new Date(ord.placedAt || ord.createdAt || Date.now()).getTime() || Date.now(),
    _q: `${orderRef} ${customerName} ${phone} ${city} ${trxId} ${paymentMethod}`.toLowerCase()
  };
}

function getOrdersList() {
  const A = api();
  if (rawApiOrders.length > 0) return rawApiOrders;
  if (A && Array.isArray(window.__nefertumRawOrders) && window.__nefertumRawOrders.length > 0) {
    rawApiOrders = window.__nefertumRawOrders.map(o => mapApiOrder(o, A));
    return rawApiOrders;
  }
  if (!A || !Array.isArray(A.$.orders)) return [];
  return A.$.orders.map(o => ({
    id: o.orderRef || o.id,
    orderRef: o.orderRef || o.id,
    customerName: o.customerName || A.getCustomer(o.customerId)?.name || 'Atelier Patron',
    phone: o.phone || '',
    city: o.city || '',
    address: o.address || '',
    zone: o.zone || '',
    paymentMethod: o.paymentMethod || (String(o.payment || '').toLowerCase().includes('bkash') ? 'bkash' : String(o.payment || '').toLowerCase().includes('nagad') ? 'nagad' : 'cod'),
    trxId: o.trxId || '',
    senderPhone: o.senderPhone || '',
    couponCode: o.couponCode || null,
    discount: Number(o.discount || 0),
    shipping: Number(o.shipping || 0),
    giftWrap: Boolean(o.giftWrap),
    giftNote: o.giftNote || '',
    total: A.orderTotal(o),
    lines: Array.isArray(o.lines) ? o.lines : [],
    status: A.normalizeOrderStatus(o.status || 'pending'),
    placed: Number(o.placed) || Date.now()
  }));
}

function filterOrders(orders) {
  const q = query.trim().toLowerCase();
  if (statusFilter === 'all' && !q) return orders;
  return orders.filter(o => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (!q) return true;
    const hay = o._q || `${o.orderRef} ${o.customerName} ${o.phone} ${o.city} ${o.trxId} ${o.paymentMethod}`.toLowerCase();
    return hay.includes(q);
  });
}

async function fetchOrders(force = false) {
  if (!window.__adminAuthenticated) return;
  const A = api();
  if (!A) return;

  if (!force) {
    if (window.__nefertumSyncPromise) {
      try { await window.__nefertumSyncPromise; } catch (_) {}
    }
    const syncedAt = Number(window.__nefertumStoreSyncedAt || 0);
    if (Array.isArray(window.__nefertumRawOrders) && syncedAt > 0 && Date.now() - syncedAt < 5000) {
      rawApiOrders = window.__nefertumRawOrders.map(o => mapApiOrder(o, A));
      if (activeView) updateList();
      return;
    }
  }

  if (isFetching && !force) return;
  if (fetchAbort) {
    try { fetchAbort.abort(); } catch (_) {}
  }
  const ac = new AbortController();
  fetchAbort = ac;
  isFetching = true;
  try {
    const res = await fetch('/api/orders', { signal: ac.signal });
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data.orders) ? data.orders : [];
    window.__nefertumRawOrders = list;
    rawApiOrders = list.map(o => mapApiOrder(o, A));
    if (A.$) {
      A.$.orders = rawApiOrders.map(o => ({ ...o }));
      A.notifyStore('orders');
    }
    if (activeView) updateList();
  } catch (err) {
    if (err?.name !== 'AbortError') {
      // keep existing rows on transient failure
    }
  } finally {
    if (fetchAbort === ac) {
      fetchAbort = null;
      isFetching = false;
    }
  }
}

async function transitionOrder(orderId, nextStatus, { skipRefresh = false, silent = false } = {}) {

  const A = api();
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (!silent) {
        A?.toast(out.error || 'Failed to update order status', { ico: 'alert' });
      }
      return false;
    }
    const existing = rawApiOrders.find(o => o.orderRef === orderId || o.id === orderId);
    if (existing) existing.status = A?.normalizeOrderStatus ? A.normalizeOrderStatus(nextStatus) : nextStatus;
    if (!silent) {
      A?.toast(`Order ${orderId} marked ${nextStatus.toUpperCase()}.`, { ico: 'check' });
    }
    if (!skipRefresh) {
      await fetchOrders(true);
      window.loadLiveOrdersLedger?.(false);
    }
    return true;
  } catch (_) {
    if (!silent) {
      A?.toast('Network error updating order status', { ico: 'alert' });
    }
    return false;
  }
}

function openOrderSheet(order, triggerEl = null) {
  const A = api();
  if (!A || !order) return;
  const { escapeHtml, formatBDT, formatDateTime, statusPill, iconSvg, CANONICAL_STATUSES, STATUS_META, openSheet } = A;
  const returnFocusEl = triggerEl || document.activeElement;
  const isWorker = window.__adminRole === 'worker';
  const isTerminal = order.status === 'delivered' || order.status === 'cancelled';
  const stageKeys = ['pending', 'paid', 'packed', 'shipped', 'delivered'];
  const stageIdx = order.status === 'cancelled' ? -1 : Math.max(0, stageKeys.indexOf(order.status));
  const fillPct = order.status === 'cancelled' ? 0 : Math.round((stageIdx / (stageKeys.length - 1)) * 100);

  const linesHtml = order.lines.length
    ? order.lines.map(it => {
        const qty = Math.max(1, Number(it.qty) || 1);
        const unit = Number(it.price) || 0;
        return `<li>
          <div class="ord-lines__name">
            <b>${escapeHtml(it.name || it.id || 'Fragrance')}</b>
            <small>${escapeHtml(it.format || it.size || 'Extrait')} · Qty ${qty}</small>
          </div>
          <b>${formatBDT(unit * qty)}</b>
        </li>`;
      }).join('')
    : '<li><span class="ops-muted">No line items recorded</span></li>';

  const statusOptions = CANONICAL_STATUSES.map(st =>
    `<option value="${st}" ${order.status === st ? 'selected' : ''}>${escapeHtml(STATUS_META[st]?.label || st)}</option>`
  ).join('');

  const sheet = openSheet({
    title: `Order ${order.orderRef}`,
    wide: true,
    body: `
      <div class="ord-sh">
        <div class="ord-sh__meta">
          <span data-o="pill">${statusPill(order.status)}</span>
          <span>Placed ${escapeHtml(formatDateTime(order.placed))}</span>
          <span>${escapeHtml(String(order.paymentMethod || 'cod').toUpperCase())}${order.trxId ? ` · TrxID: ${escapeHtml(order.trxId)}` : ''}</span>
        </div>

        <div data-o="banner">${order.status === 'cancelled'
          ? `<div class="ord-banner ord-banner--cancel">${iconSvg('alert')}<div><b>Order Cancelled</b><div>Stock for this order has been restored to the Atelier inventory.</div></div></div>`
          : ''}</div>

        <div class="ord-steps ${order.status === 'cancelled' ? 'is-closed' : ''}">
          <div class="ord-steps__track"><span class="ord-steps__fill" style="width:${fillPct}%"></span></div>
          <ol>
            ${stageKeys.map((st, idx) => {
              const done = order.status !== 'cancelled' && idx < stageIdx;
              const cur = order.status !== 'cancelled' && idx === stageIdx;
              return `<li class="ord-step ${done ? 'is-done' : ''} ${cur ? 'is-current' : ''}">
                <span class="ord-step__dot">${iconSvg('check')}<i>${idx + 1}</i></span>
                <b>${escapeHtml(STATUS_META[st]?.label || st)}</b>
              </li>`;
            }).join('')}
          </ol>
        </div>

        <section class="ord-sec">
          <h3>Items <span>${order.lines.length}</span></h3>
          <ul class="ord-lines">${linesHtml}</ul>
          <dl class="ord-sum">
            <div><dt>Delivery</dt><dd>${formatBDT(order.shipping)}</dd></div>
            ${order.discount > 0 ? `<div><dt>Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</dt><dd>-${formatBDT(order.discount)}</dd></div>` : ''}
            ${order.giftWrap ? `<div><dt>Gift Wrap</dt><dd>${escapeHtml(order.giftNote || 'Included (৳0)')}</dd></div>` : ''}
            <div class="ord-sum__total"><dt>Total</dt><dd>${formatBDT(order.total)}</dd></div>
          </dl>
        </section>

        <div class="ord-two">
          <div class="ord-box">
            <h3>Patron &amp; Dispatch</h3>
            <p><b>${escapeHtml(order.customerName)}</b><br/>${escapeHtml(order.phone || 'N/A')}<br/>${escapeHtml(order.address || '')} ${escapeHtml(order.city || '')}</p>
          </div>
          <div class="ord-box">
            <h3>Payment Details</h3>
            <p data-o="pay">${escapeHtml(String(order.paymentMethod || 'cod').toUpperCase())}${order.trxId ? `<br/>TrxID: ${escapeHtml(order.trxId)}` : ''}${order.senderPhone ? `<br/>Sender: ${escapeHtml(order.senderPhone)}` : ''}</p>
          </div>
        </div>
      </div>
    `,
    foot: `
      <div class="ord-foot">
        <select class="select" id="ord-sheet-status" style="width:auto;min-width:160px" ${isWorker && isTerminal ? 'disabled title="Terminal orders can only be modified by an Admin"' : ''}>
          ${statusOptions}
        </select>
        <div class="ord-foot__end">
          <a class="btn btn--sm" href="/api/orders/${encodeURIComponent(order.orderRef)}/invoice" target="_blank" rel="noopener">Invoice ↗</a>
          <button class="btn btn--sm btn--primary" type="button" id="ord-sheet-save" ${isWorker && isTerminal ? 'disabled' : ''}>Update Status</button>
        </div>
      </div>
    `,
    onClose() {
      if (returnFocusEl && document.contains(returnFocusEl) && typeof returnFocusEl.focus === 'function') {
        try { returnFocusEl.focus(); } catch (_) {}
      } else if (els.tbody && order?.orderRef) {
        const matchRow = Array.from(els.tbody.querySelectorAll('tr[data-order-id]')).find(node => node.dataset.orderId === order.orderRef);
        try { matchRow?.focus?.(); } catch (_) {}
      }
    }
  });

  sheet.el.querySelector('#ord-sheet-save')?.addEventListener('click', async () => {
    const sel = sheet.el.querySelector('#ord-sheet-status');
    const nextStatus = sel?.value;
    if (!nextStatus) return;
    const ok = await transitionOrder(order.orderRef, nextStatus);
    if (ok) sheet.close();
  });
}

function ensureShell() {
  if (!root || shellReady) return;
  const A = api();
  if (!A) return;
  renderCount += 1;
  const { escapeHtml, iconSvg, CANONICAL_STATUSES, STATUS_META, exportCsv, csvEscape } = A;


  root.innerHTML = `
    <div class="statbar">
      <article class="card ord-stat">
        <div class="stat__label">Total Orders</div>
        <div class="stat__val" data-ord-stat="total">0</div>
        <div class="stat__meta">Across all 6 canonical stages</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Gross Active Revenue</div>
        <div class="stat__val" data-ord-stat="revenue">৳0</div>
        <div class="stat__meta">Excludes cancelled orders</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">In Fulfillment</div>
        <div class="stat__val" data-ord-stat="pending">0</div>
        <div class="stat__meta">Pending, paid &amp; packed</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Delivered / Cancelled</div>
        <div class="stat__val" data-ord-stat="terminal">0 / 0</div>
        <div class="stat__meta">Completed &amp; restored</div>
      </article>
    </div>

    <div class="ord-bar">
      <div class="ord-tabs-scroll">
        <div class="seg ord-tabs" role="tablist" aria-label="Filter orders by status">
          <button type="button" data-status="all" aria-selected="${statusFilter === 'all'}">All <span class="ord-tabs__n" data-tab-n="all">0</span></button>
          ${CANONICAL_STATUSES.map(st => `<button type="button" data-status="${st}" aria-selected="${statusFilter === st}">${escapeHtml(STATUS_META[st]?.label || st)} <span class="ord-tabs__n" data-tab-n="${st}">0</span></button>`).join('')}
        </div>
      </div>
      <div class="toolbar">
        <div class="input-icon ord-search">
          ${iconSvg('search')}
          <input class="input" type="search" value="${escapeHtml(query)}" placeholder="Search order ID, patron, phone, TrxID…" data-ord-q aria-label="Search orders" />
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-export>${iconSvg('download')}<span class="ord-export__t">Export CSV</span></button>
          <button class="btn btn--sm" type="button" data-ord-refresh>Refresh</button>
        </div>
      </div>
    </div>

    <div class="card ord-card">
      <div class="table-wrap" data-ord-tablewrap>
        <table class="table ord-table">
          <thead>
            <tr>
              <th class="ord-cbox"><label class="ord-check"><input type="checkbox" id="ord-check-all" aria-label="Select all orders on this page"/></label></th>
              <th>Order</th>
              <th>Patron</th>
              <th>Placed</th>
              <th class="ord-col-pay">Payment</th>
              <th>Items</th>
              <th class="num">Total (৳)</th>
              <th>Invoice</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody data-ord-tbody></tbody>
        </table>
      </div>
      <div data-ord-empty hidden></div>
      <div class="toolbar" data-ord-pager style="padding:12px 16px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span class="card__sub" data-ord-pager-info>Showing 0 of 0</span>
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="btn btn--sm" data-ord-prev disabled>Prev</button>
          <span class="card__sub" data-ord-page-label>Page 1 / 1</span>
          <button type="button" class="btn btn--sm" data-ord-next disabled>Next</button>
        </div>
      </div>
    </div>
    <div data-ord-bulk-host></div>
  `;

  els = {
    statTotal: root.querySelector('[data-ord-stat="total"]'),
    statRevenue: root.querySelector('[data-ord-stat="revenue"]'),
    statPending: root.querySelector('[data-ord-stat="pending"]'),
    statTerminal: root.querySelector('[data-ord-stat="terminal"]'),
    tabs: root.querySelector('.ord-tabs'),
    searchInput: root.querySelector('[data-ord-q]'),
    tableWrap: root.querySelector('[data-ord-tablewrap]'),
    checkAll: root.querySelector('#ord-check-all'),
    tbody: root.querySelector('[data-ord-tbody]'),
    emptyHost: root.querySelector('[data-ord-empty]'),
    pager: root.querySelector('[data-ord-pager]'),
    pagerInfo: root.querySelector('[data-ord-pager-info]'),
    pageLabel: root.querySelector('[data-ord-page-label]'),
    prevBtn: root.querySelector('[data-ord-prev]'),
    nextBtn: root.querySelector('[data-ord-next]'),
    bulkHost: root.querySelector('[data-ord-bulk-host]')
  };

  els.tabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-status]');
    if (!btn) return;
    statusFilter = btn.dataset.status || 'all';
    pageIdx = 0;
    updateList();
  });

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

  root.querySelector('[data-ord-refresh]')?.addEventListener('click', () => {
    fetchOrders(true);

  });

  root.querySelector('[data-export]')?.addEventListener('click', () => {
    const filtered = filterOrders(getOrdersList());
    const csvRows = [
      ['OrderID', 'Patron', 'Phone', 'City', 'Payment', 'TrxID', 'Status', 'Total_BDT', 'Placed'],
      ...filtered.map(o => [o.orderRef, o.customerName, o.phone, o.city, o.paymentMethod, o.trxId, o.status, o.total, new Date(o.placed).toISOString()])
    ];
    exportCsv(`nefertum-orders-${new Date().toISOString().slice(0, 10)}.csv`, csvEscape(csvRows));
  });

  els.checkAll?.addEventListener('change', (e) => {
    const filtered = filterOrders(getOrdersList());
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(pageIdx, totalPages - 1);
    const pageItems = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
    if (e.target.checked) pageItems.forEach(o => selectedIds.add(o.orderRef));
    else pageItems.forEach(o => selectedIds.delete(o.orderRef));
    updateList();
  });

  els.tbody?.addEventListener('click', (e) => {
    if (e.target.closest('.ord-row-check')) {
      e.stopPropagation();
      return;
    }
    const openBtn = e.target.closest('[data-open-order]');
    if (openBtn) {
      e.stopPropagation();
      const ord = getOrdersList().find(o => o.orderRef === openBtn.dataset.openOrder);
      if (ord) openOrderSheet(ord, openBtn);
      return;
    }
    if (e.target.closest('a, input, label, button')) return;
    const tr = e.target.closest('tr[data-order-id]');
    if (!tr) return;
    const ord = getOrdersList().find(o => o.orderRef === tr.dataset.orderId);
    if (ord) openOrderSheet(ord, tr);
  });

  els.tbody?.addEventListener('change', (e) => {
    const cb = e.target.closest('.ord-row-check');
    if (!cb) return;
    const oid = cb.dataset.oid;
    if (cb.checked) selectedIds.add(oid);
    else selectedIds.delete(oid);
    updateList();
  });

  els.tbody?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('a, input, label, button')) return;
    const tr = e.target.closest('tr[data-order-id]');
    if (!tr) return;
    e.preventDefault();
    const ord = getOrdersList().find(o => o.orderRef === tr.dataset.orderId);
    if (ord) openOrderSheet(ord, tr);
  });

  els.prevBtn?.addEventListener('click', () => {
    if (pageIdx > 0) {
      pageIdx -= 1;
      updateList();
    }
  });

  els.nextBtn?.addEventListener('click', () => {
    const filtered = filterOrders(getOrdersList());
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (pageIdx < totalPages - 1) {
      pageIdx += 1;
      updateList();
    }
  });

  els.bulkHost?.addEventListener('click', async (e) => {
    if (e.target.closest('[data-bulk-clear]')) {
      if (bulkBusy) return;
      selectedIds.clear();
      updateList();
      return;
    }
    const statusBtn = e.target.closest('[data-bulk-status]');
    if (!statusBtn || bulkBusy || selectedIds.size === 0) return;
    const nextStatus = statusBtn.dataset.bulkStatus;
    const ids = Array.from(selectedIds);
    const A = api();
    bulkBusy = true;
    els.bulkHost.querySelectorAll('[data-bulk-status], [data-bulk-clear]').forEach(el => { el.disabled = true; });
    let okCount = 0;
    let failCount = 0;
    try {
      for (const oid of ids) {
        const ok = await transitionOrder(oid, nextStatus, { skipRefresh: true, silent: true });
        if (ok) okCount += 1;
        else failCount += 1;
      }
    } finally {
      bulkBusy = false;
      selectedIds.clear();
      if (okCount > 0) {
        await fetchOrders(true);
        window.loadLiveOrdersLedger?.(false);
      } else {
        updateList();
      }
      if (failCount === 0) {
        A?.toast(`Updated ${okCount} order${okCount === 1 ? '' : 's'} to ${nextStatus.toUpperCase()}.`, { ico: 'check' });
      } else if (okCount > 0) {
        A?.toast(`Updated ${okCount}/${ids.length} orders to ${nextStatus.toUpperCase()}; ${failCount} failed.`, { ico: 'alert' });
      } else {
        A?.toast(`Failed to update ${failCount} order${failCount === 1 ? '' : 's'}.`, { ico: 'alert' });
      }
    }
  });

  shellReady = true;
}

function updateList() {
  if (!root || !activeView) return;
  const A = api();
  if (!A) return;
  ensureShell();
  const { escapeHtml, formatBDT, formatNum, formatDateTime, statusPill, emptyState, CANONICAL_STATUSES, STATUS_META } = A;

  const orders = getOrdersList();
  const counts = { all: orders.length };
  for (const st of CANONICAL_STATUSES) counts[st] = 0;
  let activeRevenue = 0;
  for (const o of orders) {
    counts[o.status] = (counts[o.status] || 0) + 1;
    if (o.status !== 'cancelled') activeRevenue += o.total;
  }
  const pendingCount = (counts.pending || 0) + (counts.paid || 0) + (counts.packed || 0);

  if (els.statTotal) els.statTotal.textContent = formatNum(orders.length);
  if (els.statRevenue) els.statRevenue.textContent = formatBDT(activeRevenue);
  if (els.statPending) els.statPending.textContent = formatNum(pendingCount);
  if (els.statTerminal) els.statTerminal.textContent = `${formatNum(counts.delivered || 0)} / ${formatNum(counts.cancelled || 0)}`;

  if (els.tabs) {
    els.tabs.querySelectorAll('button[data-status]').forEach(btn => {
      const st = btn.dataset.status || 'all';
      btn.setAttribute('aria-selected', String(st === statusFilter));
      const nEl = btn.querySelector('[data-tab-n]');
      if (nEl) nEl.textContent = String(counts[st] || 0);
    });
  }

  const filtered = filterOrders(orders);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (pageIdx >= totalPages) pageIdx = Math.max(0, totalPages - 1);
  const startIdx = pageIdx * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  if (els.checkAll) {
    els.checkAll.checked = pageItems.length > 0 && pageItems.every(o => selectedIds.has(o.orderRef));
  }

  const prevFocusOid = els.tbody && els.tbody.contains(document.activeElement)
    ? document.activeElement.closest?.('tr[data-order-id]')?.dataset?.orderId || ''
    : '';
  const prevFocusOpenBtn = Boolean(els.tbody && els.tbody.contains(document.activeElement) && document.activeElement.matches?.('[data-open-order]'));

  if (!filtered.length) {
    if (els.tableWrap) els.tableWrap.hidden = true;
    if (els.emptyHost) {
      els.emptyHost.hidden = false;
      els.emptyHost.innerHTML = emptyState('No orders found', query.trim() ? 'Try a different order ID, phone number, or patron name.' : 'No orders recorded in this status yet.', 'cart');
    }
    if (els.tbody) els.tbody.innerHTML = '';
    if (els.pager) els.pager.hidden = true;
  } else {
    if (els.tableWrap) els.tableWrap.hidden = false;
    if (els.emptyHost) {
      els.emptyHost.hidden = true;
      els.emptyHost.innerHTML = '';
    }
    if (els.tbody) {
      els.tbody.innerHTML = pageItems.map(o => {
        const isSel = selectedIds.has(o.orderRef);
        const itemCount = o.lines.reduce((s, l) => s + (Number(l.qty) || 1), 0);
        return `<tr data-order-id="${escapeHtml(o.orderRef)}" class="${isSel ? 'is-selected' : ''}" role="button" tabindex="0" aria-label="Inspect order ${escapeHtml(o.orderRef)} for ${escapeHtml(o.customerName)}">
          <td class="ord-cbox"><label class="ord-check"><input type="checkbox" class="ord-row-check" data-oid="${escapeHtml(o.orderRef)}" ${isSel ? 'checked' : ''} aria-label="Select ${escapeHtml(o.orderRef)}"/></label></td>
          <td><button type="button" class="ord-id" data-open-order="${escapeHtml(o.orderRef)}"><b>${escapeHtml(o.orderRef)}</b></button></td>
          <td><div class="cell-main"><div><b>${escapeHtml(o.customerName)}</b><small>${escapeHtml(o.phone || '')} · ${escapeHtml(o.city || 'Dhaka')}</small></div></div></td>
          <td>${escapeHtml(formatDateTime(o.placed))}</td>
          <td class="ord-col-pay"><span class="ord-ch">${escapeHtml(String(o.paymentMethod || 'cod').toUpperCase())}${o.trxId ? ` · ${escapeHtml(o.trxId)}` : ''}</span></td>
          <td>${formatNum(itemCount)} item${itemCount === 1 ? '' : 's'}</td>
          <td class="num ord-total">${formatBDT(o.total)}</td>
          <td><a class="link-btn" href="/api/orders/${encodeURIComponent(o.orderRef)}/invoice" target="_blank" rel="noopener">Invoice ↗</a></td>
          <td>${statusPill(o.status)}</td>
        </tr>`;
      }).join('');
    }
    if (els.pager) {
      els.pager.hidden = false;
      const from = startIdx + 1;
      const to = Math.min(filtered.length, startIdx + pageItems.length);
      if (els.pagerInfo) els.pagerInfo.textContent = `Showing ${formatNum(from)}–${formatNum(to)} of ${formatNum(filtered.length)} orders`;
      if (els.pageLabel) els.pageLabel.textContent = `Page ${pageIdx + 1} / ${totalPages}`;
      if (els.prevBtn) els.prevBtn.disabled = pageIdx <= 0;
      if (els.nextBtn) els.nextBtn.disabled = pageIdx >= totalPages - 1;
    }
  }

  if (els.bulkHost) {
    els.bulkHost.innerHTML = selectedIds.size > 0
      ? `<div class="ord-bulk">
          <span class="ord-bulk__n">${selectedIds.size} selected</span>
          ${['paid', 'packed', 'shipped', 'delivered', 'cancelled'].map(st =>
            `<button type="button" class="btn btn--sm ord-bulk__btn" data-bulk-status="${st}">${escapeHtml(STATUS_META[st]?.label || st)}</button>`
          ).join('')}
          <button type="button" class="btn btn--sm ord-bulk__clear" data-bulk-clear><span>Clear</span></button>
        </div>`
      : '';
  }

  if (prevFocusOid && els.tbody && !document.querySelector('dialog.sheet[open]')) {
    const matchRow = Array.from(els.tbody.querySelectorAll('tr[data-order-id]')).find(node => node.dataset.orderId === prevFocusOid);
    const focusNode = prevFocusOpenBtn ? matchRow?.querySelector('[data-open-order]') : matchRow;
    focusNode?.focus?.();
  }
}

export const page = {
  title: 'Orders',
  mount(el) {
    root = el;
    const A = api();
    if (A) {
      unsubs.push(A.subscribeStore('orders', () => {
        if (Array.isArray(window.__nefertumRawOrders)) {
          rawApiOrders = window.__nefertumRawOrders.map(o => mapApiOrder(o, A));
        } else {
          rawApiOrders = [];
        }
        if (activeView) updateList();
      }));
    }
    onAuthBound = () => {
      if (activeView) fetchOrders(false);
    };
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter({ params }) {
    activeView = true;
    ensureShell();
    updateList();
    fetchOrders(false).then(() => {
      if (activeView && params && params[0]) {
        const target = getOrdersList().find(o => o.orderRef === params[0] || o.id === `#${params[0]}`);
        if (target) openOrderSheet(target);
      }
    });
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
