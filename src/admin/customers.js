// Nefertum Admin — Customers Directory (Admin-only, API-backed, BDT ৳)
const api = () => window.__nefertumAdminApi;

let root = null;
let customers = [];
let segFilter = 'all';
let query = '';
let sortBy = 'recent';
let onAuthBound = null;

function isAdmin() {
  return window.__adminAuthenticated && window.__adminRole === 'admin';
}

async function fetchCustomers() {
  if (!isAdmin()) return;
  try {
    const res = await fetch('/api/customers');
    if (!res.ok) return;
    const data = await res.json();
    customers = Array.isArray(data.customers) ? data.customers : [];
    const A = api();
    if (A && A.$) {
      A.$.customers = customers;
      A.notifyStore('customers');
    }
    render();
  } catch (_) {}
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
    await fetchCustomers();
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
    await fetchCustomers();
  });
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, formatBDT, formatNum, formatDate, iconSvg, emptyState, avatar, exportCsv, csvEscape } = A;

  const prevFocusCid = root.contains(document.activeElement)
    ? document.activeElement.closest?.('tbody tr[data-cid]')?.dataset?.cid || ''
    : '';

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Customer Directory Restricted</b><span>Only Administrators can view patron CRM records.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    return;
  }

  const repeatCount = customers.filter(c => Number(c.ordersCount || 0) >= 2).length;
  const subCount = customers.filter(c => c.subscribed).length;
  const totalLtv = customers.reduce((s, c) => s + (Number(c.totalSpent) || 0), 0);

  const q = query.trim().toLowerCase();
  let filtered = customers.filter(c => {
    if (segFilter === 'repeat' && Number(c.ordersCount || 0) < 2) return false;
    if (segFilter === 'subscribed' && !c.subscribed) return false;
    if (segFilter === 'vip' && !(c.tags || []).some(t => t.toLowerCase() === 'vip')) return false;
    if (segFilter === 'registered' && c.source !== 'registered') return false;
    if (!q) return true;
    return `${c.name} ${c.email} ${c.phone} ${c.city} ${(c.tags || []).join(' ')}`.toLowerCase().includes(q);
  });

  if (sortBy === 'spend') filtered = [...filtered].sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0));
  else if (sortBy === 'orders') filtered = [...filtered].sort((a, b) => (b.ordersCount || 0) - (a.ordersCount || 0));
  else if (sortBy === 'name') filtered = [...filtered].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

  const tableHtml = filtered.length
    ? `<div class="table-wrap"><table class="table cus-table">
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
        <tbody>
          ${filtered.map(c => `<tr data-cid="${escapeHtml(c.id)}" role="button" tabindex="0" aria-label="View patron ${escapeHtml(c.name || 'Atelier Patron')}">
            <td><div class="cell-main">${avatar(c.name || 'AP', 42)}<div class="cus-who"><b>${escapeHtml(c.name || 'Atelier Patron')}</b><small>${escapeHtml(c.email || '—')}</small></div></div></td>
            <td>${escapeHtml(c.phone || '—')}</td>
            <td>${escapeHtml(c.city || '—')}</td>
            <td class="num">${formatNum(c.ordersCount || 0)}</td>
            <td class="num cus-spend">${formatBDT(c.totalSpent || 0)}</td>
            <td><div class="cus-tags">${(c.tags || []).slice(0, 3).map(t => `<span class="cus-tag">${escapeHtml(t)}</span>`).join('')}${c.subscribed ? '<span class="cus-tag">Newsletter</span>' : ''}</div></td>
            <td>${c.lastOrderAt ? escapeHtml(formatDate(new Date(c.lastOrderAt).getTime(), true)) : '<span class="cus-none">—</span>'}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>`
    : emptyState('No patrons found', q ? 'Try another name, email, or phone number.' : 'Registered patrons, guest buyers, and newsletter subscribers appear here.', 'users');

  root.innerHTML = `
    <div class="cus-list">
      <div class="statbar cus-tiles">
        <article class="card">
          <div class="stat__label">Total Patrons</div>
          <div class="stat__val">${formatNum(customers.length)}</div>
          <div class="stat__meta">Deduplicated CRM records</div>
        </article>
        <article class="card">
          <div class="stat__label">Repeat Buyers</div>
          <div class="stat__val">${formatNum(repeatCount)}</div>
          <div class="stat__meta">2+ storefront orders</div>
        </article>
        <article class="card">
          <div class="stat__label">Newsletter Opt-Ins</div>
          <div class="stat__val">${formatNum(subCount)}</div>
          <div class="stat__meta">Consented subscribers</div>
        </article>
        <article class="card">
          <div class="stat__label">Cumulative Spend</div>
          <div class="stat__val">${formatBDT(totalLtv)}</div>
          <div class="stat__meta">Non-cancelled orders</div>
        </article>
      </div>

      <div class="toolbar cus-bar">
        <div class="chips cus-segs">
          ${[
            ['all', 'All', customers.length],
            ['repeat', 'Repeat', repeatCount],
            ['subscribed', 'Subscribers', subCount],
            ['vip', 'VIP', customers.filter(c => (c.tags || []).some(t => t.toLowerCase() === 'vip')).length],
            ['registered', 'Registered', customers.filter(c => c.source === 'registered').length]
          ].map(([k, lbl, n]) => `<button type="button" class="chip" data-seg="${k}" aria-pressed="${segFilter === k}">${lbl}<span class="cus-chip-n">${n}</span></button>`).join('')}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cus-export>${iconSvg('download')}Export CSV</button>
          <button class="btn btn--sm btn--primary" type="button" data-cus-add>${iconSvg('plus')}Add Patron</button>
        </div>
      </div>

      <div class="card cus-tablecard">
        <header class="card__head cus-tablehead">
          <h2 class="card__title">Patron Directory <span class="cus-showing">${formatNum(filtered.length)}</span></h2>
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
        ${tableHtml}
      </div>
    </div>
  `;

  root.querySelectorAll('[data-seg]').forEach(btn => {
    btn.addEventListener('click', () => {
      segFilter = btn.dataset.seg || 'all';
      render();
    });
  });

  const qInput = root.querySelector('[data-cus-q]');
  qInput?.addEventListener('input', () => {
    query = qInput.value;
    const pos = qInput.selectionStart;
    render();
    const nextQ = root.querySelector('[data-cus-q]');
    if (nextQ) {
      nextQ.focus();
      if (pos != null) nextQ.setSelectionRange(pos, pos);
    }
  });

  root.querySelector('[data-cus-sort]')?.addEventListener('change', (e) => {
    sortBy = e.target.value;
    render();
  });

  root.querySelector('[data-cus-add]')?.addEventListener('click', openCreateCustomerModal);

  root.querySelector('[data-cus-export]')?.addEventListener('click', () => {
    const csvRows = [
      ['ID', 'Name', 'Email', 'Phone', 'City', 'Orders', 'TotalSpent_BDT', 'Subscribed', 'Tags'],
      ...filtered.map(c => [c.id, c.name, c.email, c.phone, c.city, c.ordersCount, c.totalSpent, c.subscribed ? 'Yes' : 'No', (c.tags || []).join('; ')])
    ];
    exportCsv(`nefertum-customers-${new Date().toISOString().slice(0, 10)}.csv`, csvEscape(csvRows));
  });

  root.querySelectorAll('tbody tr[data-cid]').forEach(tr => {
    const openPatron = () => {
      const c = customers.find(x => x.id === tr.dataset.cid);
      if (c) openCustomerSheet(c);
    };
    tr.addEventListener('click', openPatron);
    tr.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPatron();
      }
    });
  });

  if (prevFocusCid) {
    const matchRow = Array.from(root.querySelectorAll('tbody tr[data-cid]')).find(node => node.dataset.cid === prevFocusCid);
    matchRow?.focus?.();
  }
}

export const page = {
  title: 'Customers',
  mount(el) {
    root = el;
    onAuthBound = () => fetchCustomers();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter({ params }) {
    render();
    fetchCustomers().then(() => {
      if (params && params[0]) {
        const target = customers.find(c => c.id === params[0]);
        if (target) openCustomerSheet(target);
      }
    });
  },
  leave() {}
};
