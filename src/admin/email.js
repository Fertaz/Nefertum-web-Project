// Nefertum Admin — Newsletter & Patron Communications (Admin-only, API-backed via /api/admin/newsletter)
const api = () => window.__nefertumAdminApi;

let root = null;
let subscribers = [];
let query = '';
let onAuthBound = null;

function isAdmin() {
  return window.__adminAuthenticated && window.__adminRole === 'admin';
}

async function fetchSubscribers() {
  if (!isAdmin()) return;
  try {
    const res = await fetch('/api/admin/newsletter');
    if (!res.ok) return;
    const data = await res.json();
    subscribers = Array.isArray(data.subscribers) ? data.subscribers : [];
    const A = api();
    if (A && A.$) A.$.newsletterSubscribers = subscribers;
    render();
  } catch (_) {}
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, formatNum, formatDateTime, iconSvg, emptyState, exportCsv, csvEscape, pillHtml } = A;

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Newsletter Ledger Restricted</b><span>Only Administrators can view patron email subscribers.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    return;
  }

  const q = query.trim().toLowerCase();
  const filtered = subscribers.filter(s => {
    if (!q) return true;
    return `${s.email || ''} ${s.source || ''}`.toLowerCase().includes(q);
  });

  const latestTs = subscribers[0]?.createdAt ? formatDateTime(new Date(subscribers[0].createdAt).getTime()) : '—';
  const sourcesMap = new Map();
  for (const s of subscribers) {
    const src = s.source || 'footer';
    sourcesMap.set(src, (sourcesMap.get(src) || 0) + 1);
  }
  const topSource = Array.from(sourcesMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'footer';

  const rowsHtml = filtered.length
    ? `<ul class="em-rows">${filtered.map(s => {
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
      }).join('')}</ul>`
    : emptyState('No newsletter subscribers yet', q ? 'No matching email address or source.' : 'Subscribers opting in from the storefront footer appear here.', 'mail');

  root.innerHTML = `
    <div class="statbar em-stats">
      <article class="card">
        <div class="stat__label">Total Subscribers</div>
        <div class="stat__val">${formatNum(subscribers.length)}</div>
        <div class="stat__meta">Verified opt-in ledger</div>
      </article>
      <article class="card">
        <div class="stat__label">Filtered View</div>
        <div class="stat__val">${formatNum(filtered.length)}</div>
        <div class="stat__meta">Matching current search</div>
      </article>
      <article class="card">
        <div class="stat__label">Primary Capture Source</div>
        <div class="stat__val">${escapeHtml(topSource)}</div>
        <div class="stat__meta">Storefront subscription origin</div>
      </article>
      <article class="card">
        <div class="stat__label">Latest Signup</div>
        <div class="stat__val" style="font-size:18px">${escapeHtml(latestTs)}</div>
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
      ${filtered.length ? `<div class="em-cols"><span>Subscriber</span><span>Consent</span><span>Source</span><span>Subscribed At</span><span class="em-num">Type</span><span class="em-num">House</span><span class="em-num">State</span></div>` : ''}
      ${rowsHtml}
    </div>
  `;

  const qInput = root.querySelector('[data-em-q]');
  qInput?.addEventListener('input', () => {
    query = qInput.value;
    const pos = qInput.selectionStart;
    render();
    const nextQ = root.querySelector('[data-em-q]');
    if (nextQ) {
      nextQ.focus();
      if (pos != null) nextQ.setSelectionRange(pos, pos);
    }
  });

  root.querySelector('[data-em-refresh]')?.addEventListener('click', fetchSubscribers);

  root.querySelector('[data-em-export]')?.addEventListener('click', () => {
    const csvRows = [
      ['ID', 'Email', 'Source', 'ConsentedAt'],
      ...filtered.map(s => [s.id || '', s.email || '', s.source || 'footer', s.consentedAt || s.createdAt || ''])
    ];
    exportCsv(`nefertum-newsletter-${new Date().toISOString().slice(0, 10)}.csv`, csvEscape(csvRows));
  });
}

export const page = {
  title: 'Email & Newsletter',
  mount(el) {
    root = el;
    onAuthBound = () => fetchSubscribers();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    render();
    fetchSubscribers();
  },
  leave() {}
};
