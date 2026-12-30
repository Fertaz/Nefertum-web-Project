// Nefertum Admin — Orders Ledger (6 canonical statuses, API-backed)
const api = () => window.__nefertumAdminApi;

let root = null;
let statusFilter = 'all';
let query = '';
let selectedIds = new Set();
let rawApiOrders = [];
let unsubs = [];
let onAuthBound = null;
let bulkBusy = false;
let renderCount = 0;

function mapApiOrder(ord, A) {
  const normStatus = A.normalizeOrderStatus(ord.status || 'pending');
  return {
    id: ord.orderId || ord.id,
    orderRef: ord.orderId || ord.id,
    customerName: ord.customerName || 'Atelier Patron',
    phone: ord.phone || '',
    city: ord.city || '',
    address: ord.address || '',
    zone: ord.zone || 'inside_dhaka',
    paymentMethod: ord.paymentMethod || 'cod',
    trxId: ord.paymentDetails?.trxId || '',
    senderPhone: ord.paymentDetails?.senderPhone || '',
    couponCode: ord.couponCode || null,
    discount: Number(ord.discount || ord.couponDiscount || 0),
    shipping: Number(ord.deliveryCost || 0),
    giftWrap: Boolean(ord.giftWrap),
    giftNote: ord.giftNote || '',
    total: Number(ord.finalTotal || 0),
    lines: Array.isArray(ord.items) ? ord.items : [],
    status: normStatus,
    placed: new Date(ord.placedAt || ord.createdAt || Date.now()).getTime() || Date.now()
  };
}

async function fetchOrders() {
  if (!window.__adminAuthenticated) return;
  const A = api();
  if (!A) return;
  try {
    const res = await fetch('/api/orders');
    if (!res.ok) return;
    const data = await res.json();
    rawApiOrders = Array.isArray(data.orders) ? data.orders.map(o => mapApiOrder(o, A)) : [];
    render();
  } catch (_) {}
}

function getOrdersList() {
  const A = api();
  if (rawApiOrders.length > 0) return rawApiOrders;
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
      if (window.syncNefertumStore) await window.syncNefertumStore();
      else await fetchOrders();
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
      } else if (root && order?.orderRef) {
        const matchRow = Array.from(root.querySelectorAll('tbody tr[data-order-id]')).find(node => node.dataset.orderId === order.orderRef);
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

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  renderCount += 1;
  const { escapeHtml, formatBDT, formatNum, formatDateTime, iconSvg, statusPill, emptyState, CANONICAL_STATUSES, STATUS_META, exportCsv, csvEscape } = A;

  const prevFocusOid = root.contains(document.activeElement)
    ? document.activeElement.closest?.('tbody tr[data-order-id]')?.dataset?.orderId || ''
    : '';
  const prevFocusOpenBtn = Boolean(root.contains(document.activeElement) && document.activeElement.matches?.('[data-open-order]'));

  const orders = getOrdersList();
  const counts = { all: orders.length };
  for (const st of CANONICAL_STATUSES) counts[st] = 0;
  for (const o of orders) {
    counts[o.status] = (counts[o.status] || 0) + 1;
  }

  const activeRevenue = orders.filter(o => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0);
  const pendingCount = (counts.pending || 0) + (counts.paid || 0) + (counts.packed || 0);
  const q = query.trim().toLowerCase();

  const filtered = orders.filter(o => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (!q) return true;
    const hay = `${o.orderRef} ${o.customerName} ${o.phone} ${o.city} ${o.trxId} ${o.paymentMethod}`.toLowerCase();
    return hay.includes(q);
  });

  const rowsHtml = filtered.length
    ? `<div class="table-wrap"><table class="table ord-table">
        <thead>
          <tr>
            <th class="ord-cbox"><label class="ord-check"><input type="checkbox" id="ord-check-all" aria-label="Select all orders" ${filtered.length && filtered.every(o => selectedIds.has(o.orderRef)) ? 'checked' : ''}/></label></th>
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
        <tbody>
          ${filtered.map(o => {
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
          }).join('')}
        </tbody>
      </table></div>`
    : emptyState('No orders found', q ? 'Try a different order ID, phone number, or patron name.' : 'No orders recorded in this status yet.', 'cart');

  const bulkHtml = selectedIds.size > 0
    ? `<div class="ord-bulk">
        <span class="ord-bulk__n">${selectedIds.size} selected</span>
        ${['paid', 'packed', 'shipped', 'delivered', 'cancelled'].map(st =>
          `<button type="button" class="btn btn--sm ord-bulk__btn" data-bulk-status="${st}">${escapeHtml(STATUS_META[st]?.label || st)}</button>`
        ).join('')}
        <button type="button" class="btn btn--sm ord-bulk__clear" data-bulk-clear><span>Clear</span></button>
      </div>`
    : '';

  root.innerHTML = `
    <div class="statbar">
      <article class="card ord-stat">
        <div class="stat__label">Total Orders</div>
        <div class="stat__val">${formatNum(orders.length)}</div>
        <div class="stat__meta">Across all 6 canonical stages</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Gross Active Revenue</div>
        <div class="stat__val">${formatBDT(activeRevenue)}</div>
        <div class="stat__meta">Excludes cancelled orders</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">In Fulfillment</div>
        <div class="stat__val">${formatNum(pendingCount)}</div>
        <div class="stat__meta">Pending, paid &amp; packed</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Delivered / Cancelled</div>
        <div class="stat__val">${formatNum(counts.delivered || 0)} / ${formatNum(counts.cancelled || 0)}</div>
        <div class="stat__meta">Completed &amp; restored</div>
      </article>
    </div>

    <div class="ord-bar">
      <div class="ord-tabs-scroll">
        <div class="seg ord-tabs" role="tablist" aria-label="Filter orders by status">
          <button type="button" data-status="all" aria-selected="${statusFilter === 'all'}">All <span class="ord-tabs__n">${counts.all}</span></button>
          ${CANONICAL_STATUSES.map(st => `<button type="button" data-status="${st}" aria-selected="${statusFilter === st}">${escapeHtml(STATUS_META[st]?.label || st)} <span class="ord-tabs__n">${counts[st] || 0}</span></button>`).join('')}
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

    <div class="card ord-card">${rowsHtml}</div>
    ${bulkHtml}
  `;

  root.querySelectorAll('.ord-tabs button[data-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      statusFilter = btn.dataset.status || 'all';
      render();
    });
  });

  const searchInput = root.querySelector('[data-ord-q]');
  searchInput?.addEventListener('input', () => {
    query = searchInput.value;
    const pos = searchInput.selectionStart;
    render();
    const nextInput = root.querySelector('[data-ord-q]');
    if (nextInput) {
      nextInput.focus();
      if (pos != null) nextInput.setSelectionRange(pos, pos);
    }
  });

  root.querySelector('[data-ord-refresh]')?.addEventListener('click', () => {
    if (window.syncNefertumStore) window.syncNefertumStore();
    else fetchOrders();
  });

  root.querySelector('[data-export]')?.addEventListener('click', () => {
    const csvRows = [
      ['OrderID', 'Patron', 'Phone', 'City', 'Payment', 'TrxID', 'Status', 'Total_BDT', 'Placed'],
      ...filtered.map(o => [o.orderRef, o.customerName, o.phone, o.city, o.paymentMethod, o.trxId, o.status, o.total, new Date(o.placed).toISOString()])
    ];
    exportCsv(`nefertum-orders-${new Date().toISOString().slice(0, 10)}.csv`, csvEscape(csvRows));
  });

  root.querySelector('#ord-check-all')?.addEventListener('change', (e) => {
    if (e.target.checked) filtered.forEach(o => selectedIds.add(o.orderRef));
    else filtered.forEach(o => selectedIds.delete(o.orderRef));
    render();
  });

  root.querySelectorAll('.ord-row-check').forEach(cb => {
    cb.addEventListener('click', e => e.stopPropagation());
    cb.addEventListener('change', (e) => {
      const oid = e.target.dataset.oid;
      if (e.target.checked) selectedIds.add(oid);
      else selectedIds.delete(oid);
      render();
    });
  });

  root.querySelectorAll('[data-open-order]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const ord = orders.find(o => o.orderRef === btn.dataset.openOrder);
      if (ord) openOrderSheet(ord, btn);
    });
  });

  root.querySelectorAll('tbody tr[data-order-id]').forEach(tr => {
    const activateRow = (e) => {
      if (e.target.closest('a, input, label, button')) return;
      const ord = orders.find(o => o.orderRef === tr.dataset.orderId);
      if (ord) openOrderSheet(ord, tr);
    };
    tr.addEventListener('click', activateRow);
    tr.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.target.closest('a, input, label, button')) return;
        e.preventDefault();
        activateRow(e);
      }
    });
  });

  if (prevFocusOid && !document.querySelector('dialog.sheet[open]')) {
    const matchRow = Array.from(root.querySelectorAll('tbody tr[data-order-id]')).find(node => node.dataset.orderId === prevFocusOid);
    const focusNode = prevFocusOpenBtn ? matchRow?.querySelector('[data-open-order]') : matchRow;
    focusNode?.focus?.();
  }

  root.querySelector('[data-bulk-clear]')?.addEventListener('click', () => {
    selectedIds.clear();
    render();
  });

  root.querySelectorAll('[data-bulk-status]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (bulkBusy || selectedIds.size === 0) return;
      const nextStatus = btn.dataset.bulkStatus;
      const ids = Array.from(selectedIds);
      const A = api();
      bulkBusy = true;
      root.querySelectorAll('[data-bulk-status], [data-bulk-clear]').forEach(el => { el.disabled = true; });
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
        let refreshed = false;
        if (okCount > 0) {
          const prevRender = renderCount;
          if (window.syncNefertumStore) {
            await window.syncNefertumStore();
            refreshed = renderCount > prevRender;
          } else {
            await fetchOrders();
            refreshed = true;
          }
        }
        if (!refreshed) render();
        if (failCount === 0) {
          A?.toast(`Updated ${okCount} order${okCount === 1 ? '' : 's'} to ${nextStatus.toUpperCase()}.`, { ico: 'check' });
        } else if (okCount > 0) {
          A?.toast(`Updated ${okCount}/${ids.length} orders to ${nextStatus.toUpperCase()}; ${failCount} failed.`, { ico: 'alert' });
        } else {
          A?.toast(`Failed to update ${failCount} order${failCount === 1 ? '' : 's'}.`, { ico: 'alert' });
        }
      }
    });
  });
}

export const page = {
  title: 'Orders',
  mount(el) {
    root = el;
    const A = api();
    if (A) {
      unsubs.push(A.subscribeStore('orders', () => {
        rawApiOrders = [];
        render();
      }));
    }
    onAuthBound = () => fetchOrders();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter({ params }) {
    render();
    fetchOrders().then(() => {
      if (params && params[0]) {
        const target = getOrdersList().find(o => o.orderRef === params[0] || o.id === `#${params[0]}`);
        if (target) openOrderSheet(target);
      }
    });
  },
  leave() {}
};
