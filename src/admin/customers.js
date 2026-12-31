// Nefertum Admin — Customers Directory (Admin-only, API-backed, BDT ৳, paginated, event-delegated)
const api = () => window.__nefertumAdminApi;

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 180;

let root = null;
let shellReady = false;
let els = {};
let customers = [];
let segFilter = 'all';
let query = '';
let sortBy = 'recent';
let pageIdx = 0;
let unsubs = [];
let onAuthBound = null;
let searchTimer = null;
let fetchAbort = null;
let isFetching = false;
let activeView = false;

function isAdmin() {
  return window.__adminAuthenticated && window.__adminRole === 'admin';
}

function prepareCustomers(list) {
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c && !c._q) {
      c._q = `${c.name || ''} ${c.email || ''} ${c.phone || ''} ${c.city || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
    }
  }
  return list;
}

function getFilteredCustomers() {
  const q = query.trim().toLowerCase();
  let filtered = customers.filter(c => {
    if (segFilter === 'repeat' && Number(c.ordersCount || 0) < 2) return false;
    if (segFilter === 'subscribed' && !c.subscribed) return false;
    if (segFilter === 'vip' && !(c.tags || []).some(t => t.toLowerCase() === 'vip')) return false;
    if (segFilter === 'registered' && c.source !== 'registered') return false;
    if (!q) return true;
    return (c._q || `${c.name} ${c.email} ${c.phone} ${c.city} ${(c.tags || []).join(' ')}`.toLowerCase()).includes(q);
  });

  if (sortBy === 'spend') filtered = [...filtered].sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0));
  else if (sortBy === 'orders') filtered = [...filtered].sort((a, b) => (b.ordersCount || 0) - (a.ordersCount || 0));
  else if (sortBy === 'name') filtered = [...filtered].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  return filtered;
}

async function fetchCustomers(force = false) {
  if (!isAdmin()) return;
  const A = api();

  if (!force) {
    if (window.__nefertumSyncPromise) {
      try { await window.__nefertumSyncPromise; } catch (_) {}
    }
    const syncedAt = Number(window.__nefertumCustomersSyncedAt || 0);
    if (A && Array.isArray(A.$.customers) && syncedAt > 0 && Date.now() - syncedAt < 5000) {
      customers = prepareCustomers(A.$.customers);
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
    const res = await fetch('/api/customers', { signal: ac.signal });
    if (!res.ok) return;
    const data = await res.json();
    customers = prepareCustomers(Array.isArray(data.customers) ? data.customers : []);
    if (A && A.$) {
      A.$.customers = customers;
      window.__nefertumCustomersSyncedAt = Date.now();
      A.notifyStore('customers');
    }
    if (activeView) updateList();
  } catch (err) {
    if (err?.name !== 'AbortError') {
      // keep existing customers on transient failure
    }
  } finally {
    if (fetchAbort === ac) {
      fetchAbort = null;
      isFetching = false;
    }
  }
}

function openCreateCustomerModal() {
  const A = api();
  if (!A || !isAdmin()) return;
  const { openModal, toast } = A;
  const modal = openModal({
    title: 'Add Patron Record',
    body: `
      <form class="cus-form" id="cus-add-form">
        <label class="field"><span class="label">Full Name</span><input class="input" id="cus-new-name" required placeholder="Nusrat Jahan" autofocus /></label>
        <div class="cus-form__two">
          <label class="field"><span class="label">Email</span><input class="input" id="cus-new-email" type="email" placeholder="patron@example.com" /></label>
          <label class="field"><span class="label">Phone</span><input class="input" id="cus-new-phone" placeholder="01712345678" /></label>
        </div>
        <label class="field"><span class="label">City / Area</span><input class="input" id="cus-new-city" placeholder="Gulshan, Dhaka" /></label>
        <label class="field"><span class="label">Tags (comma-separated)</span><input class="input" id="cus-new-tags" placeholder="vip, atelier" /></label>
        <label class="field"><span class="label">Concierge Notes</span><textarea class="textarea" id="cus-new-notes" rows="3" placeholder="Scent preferences and consultation notes…"></textarea></label>
        <p class="cus-form__err" id="cus-new-err"></p>
      </form>
    `,
    foot: `<button class="btn" type="button" data-dismiss>Cancel</button><button class="btn btn--primary" type="submit" form="cus-add-form">Save Patron</button>`
  });

  modal.el.querySelector('#cus-add-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = modal.el.querySelector('#cus-new-err');
    const tags = modal.el.querySelector('#cus-new-tags').value.split(',').map(t => t.trim()).filter(Boolean);
    const payload = {
      name: modal.el.querySelector('#cus-new-name').value.trim(),
      email: modal.el.querySelector('#cus-new-email').value.trim(),
      phone: modal.el.querySelector('#cus-new-phone').value.trim(),
      city: modal.el.querySelector('#cus-new-city').value.trim(),
      notes: modal.el.querySelector('#cus-new-notes').value.trim(),
      tags
    };
    const res = await fetch('/api/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = out.error || 'Failed to add customer.';
      return;
    }
    toast('Patron saved.', { ico: 'check' });
    modal.close();
    await fetchCustomers(true);
  });
}

function openCustomerSheet(cust) {
  const A = api();
  if (!A || !cust) return;
  const { escapeHtml, formatBDT, formatNum, formatDate, openSheet, toast, avatar } = A;

  const sheet = openSheet({
    title: cust.name || 'Atelier Patron',
    wide: true,
    body: `
      <div class="cus-prof">
        <div class="card cus-hero">
          <div class="cus-hero__id">
            ${avatar(cust.name || 'AP', 45, 'lg')}
            <div class="cus-hero__txt">
              <b class="cus-hero__name">${escapeHtml(cust.name || 'Atelier Patron')}</b>
              <ul class="cus-hero__contact">
                ${cust.email ? `<li>${escapeHtml(cust.email)}</li>` : ''}
                ${cust.phone ? `<li>${escapeHtml(cust.phone)}</li>` : ''}
                ${cust.city ? `<li>${escapeHtml(cust.city)}</li>` : ''}
              </ul>
            </div>
          </div>
          <div class="cus-hero__ltv">
            <span class="label">Lifetime Spend</span>
            <b class="cus-hero__val">${formatBDT(cust.totalSpent || 0)}</b>
          </div>
        </div>

        <div class="card">
          <dl class="cus-facts">
            <div><dt>Orders</dt><dd>${formatNum(cust.ordersCount || 0)}</dd></div>
            <div><dt>Newsletter</dt><dd>${cust.subscribed ? 'Subscribed' : 'Not subscribed'}</dd></div>
            <div><dt>Last Order</dt><dd>${cust.lastOrderAt ? escapeHtml(formatDate(new Date(cust.lastOrderAt).getTime(), true)) : '—'}</dd></div>
            <div><dt>Source</dt><dd>${escapeHtml(cust.source || 'patron')}</dd></div>
          </dl>
        </div>

        <form class="card cus-form" id="cus-edit-form">
          <label class="field"><span class="label">Tags (comma-separated)</span><input class="input" id="cus-edit-tags" value="${escapeHtml((cust.tags || []).join(', '))}" /></label>
          <label class="field"><span class="label">Concierge Notes</span><textarea class="textarea cus-note" id="cus-edit-notes" rows="4">${escapeHtml(cust.notes || '')}</textarea></label>
          <div class="cus-note__foot">
            <span class="card__sub">Persisted via /api/customers</span>
            <button type="submit" class="btn btn--sm btn--primary">Update Patron</button>
          </div>
        </form>
      </div>
    `
  });

  sheet.el.querySelector('#cus-edit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tags = sheet.el.querySelector('#cus-edit-tags').value.split(',').map(t => t.trim()).filter(Boolean);
    const notes = sheet.el.querySelector('#cus-edit-notes').value.trim();
    const res = await fetch(`/api/customers/${encodeURIComponent(cust.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags, notes })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(out.error || 'Failed to update customer', { ico: 'alert' });
      return;
    }
    toast('Patron updated.', { ico: 'check' });
    sheet.close();
    await fetchCustomers(true);
  });
}

function ensureShell() {
  if (!root || shellReady) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, iconSvg, exportCsv, csvEscape } = A;

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Customer Directory Restricted</b><span>Only Administrators can view patron CRM records.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    shellReady = true;
    els = {};
    return;
  }

  root.innerHTML = `
    <div class="cus-list">
      <div class="statbar cus-tiles">
        <article class="card">
          <div class="stat__label">Total Patrons</div>
          <div class="stat__val" data-cus-stat="total">0</div>
          <div class="stat__meta">Deduplicated CRM records</div>
        </article>
        <article class="card">
          <div class="stat__label">Repeat Buyers</div>
          <div class="stat__val" data-cus-stat="repeat">0</div>
          <div class="stat__meta">2+ storefront orders</div>
        </article>
        <article class="card">
          <div class="stat__label">Newsletter Opt-Ins</div>
          <div class="stat__val" data-cus-stat="subscribed">0</div>
          <div class="stat__meta">Consented subscribers</div>
        </article>
        <article class="card">
          <div class="stat__label">Cumulative Spend</div>
          <div class="stat__val" data-cus-stat="ltv">৳0</div>
          <div class="stat__meta">Non-cancelled orders</div>
        </article>
      </div>

      <div class="toolbar cus-bar">
        <div class="chips cus-segs">
          ${[
            ['all', 'All'],
            ['repeat', 'Repeat'],
            ['subscribed', 'Subscribers'],
            ['vip', 'VIP'],
            ['registered', 'Registered']
          ].map(([k, lbl]) => `<button type="button" class="chip" data-seg="${k}" aria-pressed="${segFilter === k}">${lbl}<span class="cus-chip-n" data-seg-n="${k}">0</span></button>`).join('')}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cus-export>${iconSvg('download')}Export CSV</button>
          <button class="btn btn--sm btn--primary" type="button" data-cus-add>${iconSvg('plus')}Add Patron</button>
        </div>
      </div>

      <div class="card cus-tablecard">
        <header class="card__head cus-tablehead">
          <h2 class="card__title">Patron Directory <span class="cus-showing" data-cus-showing>0</span></h2>
          <div class="card__actions">
            <div class="input-icon cus-search">
              ${iconSvg('search')}
              <input class="input" type="search" value="${escapeHtml(query)}" placeholder="Search patrons…" data-cus-q aria-label="Search customers" />
            </div>
            <div class="cus-sort">
              <select class="select" data-cus-sort aria-label="Sort patrons">
                <option value="recent" ${sortBy === 'recent' ? 'selected' : ''}>Most recent</option>
                <option value="spend" ${sortBy === 'spend' ? 'selected' : ''}>Highest spend</option>
                <option value="orders" ${sortBy === 'orders' ? 'selected' : ''}>Most orders</option>
                <option value="name" ${sortBy === 'name' ? 'selected' : ''}>Name A–Z</option>
              </select>
            </div>
          </div>
        </header>
        <div class="table-wrap" data-cus-tablewrap>
          <table class="table cus-table">
            <thead>
              <tr>
                <th>Patron</th>
                <th>Phone</th>
                <th>City</th>
                <th class="num">Orders</th>
                <th class="num">Spend (৳)</th>
                <th>Tags</th>
                <th>Last Order</th>
              </tr>
            </thead>
            <tbody data-cus-tbody></tbody>
          </table>
        </div>
        <div data-cus-empty hidden></div>
        <div class="toolbar" data-cus-pager style="padding:12px 16px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <span class="card__sub" data-cus-pager-info>Showing 0 of 0</span>
          <div style="display:flex;align-items:center;gap:8px">
            <button type="button" class="btn btn--sm" data-cus-prev disabled>Prev</button>
            <span class="card__sub" data-cus-page-label>Page 1 / 1</span>
            <button type="button" class="btn btn--sm" data-cus-next disabled>Next</button>
          </div>
        </div>
      </div>
    </div>
  `;

  els = {
    statTotal: root.querySelector('[data-cus-stat="total"]'),
    statRepeat: root.querySelector('[data-cus-stat="repeat"]'),
    statSubscribed: root.querySelector('[data-cus-stat="subscribed"]'),
    statLtv: root.querySelector('[data-cus-stat="ltv"]'),
    segs: root.querySelector('.cus-segs'),
    showing: root.querySelector('[data-cus-showing]'),
    searchInput: root.querySelector('[data-cus-q]'),
    sortSelect: root.querySelector('[data-cus-sort]'),
    tableWrap: root.querySelector('[data-cus-tablewrap]'),
    tbody: root.querySelector('[data-cus-tbody]'),
    emptyHost: root.querySelector('[data-cus-empty]'),
    pager: root.querySelector('[data-cus-pager]'),
    pagerInfo: root.querySelector('[data-cus-pager-info]'),
    pageLabel: root.querySelector('[data-cus-page-label]'),
    prevBtn: root.querySelector('[data-cus-prev]'),
    nextBtn: root.querySelector('[data-cus-next]')
  };

  els.segs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-seg]');
    if (!btn) return;
    segFilter = btn.dataset.seg || 'all';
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

  els.sortSelect?.addEventListener('change', (e) => {
    sortBy = e.target.value;
    pageIdx = 0;
    updateList();
  });

  root.querySelector('[data-cus-add]')?.addEventListener('click', openCreateCustomerModal);

  root.querySelector('[data-cus-export]')?.addEventListener('click', () => {
    const filtered = getFilteredCustomers();
    const csvRows = [
      ['ID', 'Name', 'Email', 'Phone', 'City', 'Orders', 'TotalSpent_BDT', 'Subscribed', 'Tags'],
      ...filtered.map(c => [c.id, c.name, c.email, c.phone, c.city, c.ordersCount, c.totalSpent, c.subscribed ? 'Yes' : 'No', (c.tags || []).join('; ')])
    ];
    exportCsv(`nefertum-customers-${new Date().toISOString().slice(0, 10)}.csv`, csvEscape(csvRows));
  });

  els.tbody?.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-cid]');
    if (!tr) return;
    const c = customers.find(x => x.id === tr.dataset.cid);
    if (c) openCustomerSheet(c);
  });

  els.tbody?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const tr = e.target.closest('tr[data-cid]');
    if (!tr) return;
    e.preventDefault();
    const c = customers.find(x => x.id === tr.dataset.cid);
    if (c) openCustomerSheet(c);
  });

  els.prevBtn?.addEventListener('click', () => {
    if (pageIdx > 0) {
      pageIdx -= 1;
      updateList();
    }
  });

  els.nextBtn?.addEventListener('click', () => {
    const filtered = getFilteredCustomers();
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
  const { escapeHtml, formatBDT, formatNum, formatDate, emptyState, avatar } = A;

  let repeatCount = 0;
  let subCount = 0;
  let vipCount = 0;
  let registeredCount = 0;
  let totalLtv = 0;
  for (const c of customers) {
    if (Number(c.ordersCount || 0) >= 2) repeatCount += 1;
    if (c.subscribed) subCount += 1;
    if ((c.tags || []).some(t => t.toLowerCase() === 'vip')) vipCount += 1;
    if (c.source === 'registered') registeredCount += 1;
    totalLtv += Number(c.totalSpent) || 0;
  }

  if (els.statTotal) els.statTotal.textContent = formatNum(customers.length);
  if (els.statRepeat) els.statRepeat.textContent = formatNum(repeatCount);
  if (els.statSubscribed) els.statSubscribed.textContent = formatNum(subCount);
  if (els.statLtv) els.statLtv.textContent = formatBDT(totalLtv);

  const segCounts = { all: customers.length, repeat: repeatCount, subscribed: subCount, vip: vipCount, registered: registeredCount };
  if (els.segs) {
    els.segs.querySelectorAll('[data-seg]').forEach(btn => {
      const k = btn.dataset.seg;
      btn.setAttribute('aria-pressed', String(segFilter === k));
      const nEl = btn.querySelector('[data-seg-n]');
      if (nEl) nEl.textContent = String(segCounts[k] || 0);
    });
  }

  const filtered = getFilteredCustomers();
  if (els.showing) els.showing.textContent = formatNum(filtered.length);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (pageIdx >= totalPages) pageIdx = Math.max(0, totalPages - 1);
  const startIdx = pageIdx * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  const prevFocusCid = els.tbody && els.tbody.contains(document.activeElement)
    ? document.activeElement.closest?.('tr[data-cid]')?.dataset?.cid || ''
    : '';

  if (!filtered.length) {
    if (els.tableWrap) els.tableWrap.hidden = true;
    if (els.emptyHost) {
      els.emptyHost.hidden = false;
      els.emptyHost.innerHTML = emptyState('No patrons found', query.trim() ? 'Try another name, email, or phone number.' : 'Registered patrons, guest buyers, and newsletter subscribers appear here.', 'users');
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
      els.tbody.innerHTML = pageItems.map(c => `<tr data-cid="${escapeHtml(c.id)}" role="button" tabindex="0" aria-label="View patron ${escapeHtml(c.name || 'Atelier Patron')}">
        <td><div class="cell-main">${avatar(c.name || 'AP', 42)}<div class="cus-who"><b>${escapeHtml(c.name || 'Atelier Patron')}</b><small>${escapeHtml(c.email || '—')}</small></div></div></td>
        <td>${escapeHtml(c.phone || '—')}</td>
        <td>${escapeHtml(c.city || '—')}</td>
        <td class="num">${formatNum(c.ordersCount || 0)}</td>
        <td class="num cus-spend">${formatBDT(c.totalSpent || 0)}</td>
        <td><div class="cus-tags">${(c.tags || []).slice(0, 3).map(t => `<span class="cus-tag">${escapeHtml(t)}</span>`).join('')}${c.subscribed ? '<span class="cus-tag">Newsletter</span>' : ''}</div></td>
        <td>${c.lastOrderAt ? escapeHtml(formatDate(new Date(c.lastOrderAt).getTime(), true)) : '<span class="cus-none">—</span>'}</td>
      </tr>`).join('');
    }
    if (els.pager) {
      els.pager.hidden = false;
      const from = startIdx + 1;
      const to = Math.min(filtered.length, startIdx + pageItems.length);
      if (els.pagerInfo) els.pagerInfo.textContent = `Showing ${formatNum(from)}–${formatNum(to)} of ${formatNum(filtered.length)} patrons`;
      if (els.pageLabel) els.pageLabel.textContent = `Page ${pageIdx + 1} / ${totalPages}`;
      if (els.prevBtn) els.prevBtn.disabled = pageIdx <= 0;
      if (els.nextBtn) els.nextBtn.disabled = pageIdx >= totalPages - 1;
    }
  }

  if (prevFocusCid && els.tbody) {
    const matchRow = Array.from(els.tbody.querySelectorAll('tr[data-cid]')).find(node => node.dataset.cid === prevFocusCid);
    matchRow?.focus?.();
  }
}

export const page = {
  title: 'Customers',
  mount(el) {
    root = el;
    const A = api();
    if (A) {
      unsubs.push(A.subscribeStore('customers', () => {
        if (Array.isArray(A.$.customers)) {
          customers = prepareCustomers(A.$.customers);
        }
        if (activeView) updateList();
      }));
    }
    onAuthBound = () => {
      if (activeView) fetchCustomers(false);
    };
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter({ params }) {
    activeView = true;
    const A = api();
    if (!customers.length && A && Array.isArray(A.$.customers) && A.$.customers.length) {
      customers = prepareCustomers(A.$.customers);
    }
    ensureShell();
    updateList();
    fetchCustomers(false).then(() => {
      if (activeView && params && params[0]) {
        const target = customers.find(c => c.id === params[0]);
        if (target) openCustomerSheet(target);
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
