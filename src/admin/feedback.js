// Nefertum Admin — Patron Feedback & Review Moderation (API-backed via /api/admin/reviews)
const api = () => window.__nefertumAdminApi;

let root = null;
let reviews = [];
let starFilter = 'all';
let query = '';
let onAuthBound = null;

async function fetchReviews() {
  if (!window.__adminAuthenticated) return;
  try {
    const res = await fetch('/api/admin/reviews');
    if (!res.ok) return;
    const data = await res.json();
    reviews = Array.isArray(data.reviews) ? data.reviews : [];
    render();
  } catch (_) {}
}

async function deleteReview(reviewId) {
  const A = api();
  if (window.__adminRole !== 'admin') return;
  try {
    const res = await fetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      A?.toast(out.error || 'Failed to delete review', { ico: 'alert' });
      return;
    }
    A?.toast('Review removed.', { ico: 'check' });
    await fetchReviews();
  } catch (_) {
    A?.toast('Network error removing review', { ico: 'alert' });
  }
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, formatNum, formatDateTime, iconSvg, pillHtml, emptyState } = A;
  const isAdmin = window.__adminRole === 'admin';

  const total = reviews.length;
  const sumRating = reviews.reduce((s, r) => s + (Number(r.rating) || 0), 0);
  const avgRating = total > 0 ? (sumRating / total).toFixed(1) : '0.0';
  const verifiedCount = reviews.filter(r => r.verifiedPurchase).length;
  const fiveStarCount = reviews.filter(r => Math.round(Number(r.rating) || 0) === 5).length;
  const fiveStarPct = total > 0 ? Math.round((fiveStarCount / total) * 100) : 0;

  const q = query.trim().toLowerCase();
  const filtered = reviews.filter(r => {
    const rating = Math.round(Number(r.rating) || 5);
    if (starFilter === '5' && rating !== 5) return false;
    if (starFilter === '4' && rating !== 4) return false;
    if (starFilter === '3' && rating !== 3) return false;
    if (starFilter === 'low' && rating > 2) return false;
    if (!q) return true;
    return `${r.productId || ''} ${r.customerName || r.authorName || ''} ${r.title || ''} ${r.comment || r.body || ''} ${r.city || ''}`.toLowerCase().includes(q);
  });

  const breakdown = [5, 4, 3, 2, 1].map(star => {
    const cnt = reviews.filter(r => Math.round(Number(r.rating) || 0) === star).length;
    const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
    return `<div style="display:grid;grid-template-columns:44px 1fr 48px;align-items:center;gap:10px;padding:6px 0">
      <span class="mono">${star} ★</span>
      <div class="meter"><div class="meter__fill" style="width:${pct}%"></div></div>
      <span class="num card__sub">${formatNum(cnt)}</span>
    </div>`;
  }).join('');

  const listHtml = filtered.length
    ? `<ul class="fb-list">${filtered.map(r => {
        const rating = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5)));
        const ts = new Date(r.createdAt || Date.now()).getTime();
        return `<li class="fb-item" data-review-id="${escapeHtml(r.id)}">
          <span class="fb-item__ico ${rating >= 4 ? 'fb-item__ico--praise' : rating === 3 ? 'fb-item__ico--idea' : 'fb-item__ico--problem'}">${iconSvg('star')}</span>
          <div class="fb-item__txt">
            <b>${escapeHtml(r.productId)} · ${rating}★ ${r.title ? `— ${escapeHtml(r.title)}` : ''}</b>
            <small>${escapeHtml(r.customerName || r.authorName || 'Patron')} (${escapeHtml(r.city || 'Dhaka')})${r.verifiedPurchase ? ' · Verified Patron' : ''} · ${escapeHtml(formatDateTime(ts))}</small>
            <p style="margin-top:4px;font-size:13px">${escapeHtml(r.comment || r.body || '')}</p>
          </div>
          ${isAdmin ? `<button type="button" class="btn btn--sm btn--danger btn-delete-review" data-del-review="${escapeHtml(r.id)}">Remove</button>` : ''}
        </li>`;
      }).join('')}</ul>`
    : emptyState('No patron reviews match', total === 0 ? 'Patron reviews from product pages appear here.' : 'Clear filters to see all reviews.', 'feedback');

  root.innerHTML = `
    <div style="display:grid;gap:16px">
      <div class="statbar">
        <article class="card">
          <div class="stat__label">Total Reviews</div>
          <div class="stat__val">${formatNum(total)}</div>
          <div class="stat__meta">Across catalog SKUs</div>
        </article>
        <article class="card">
          <div class="stat__label">Average Rating</div>
          <div class="stat__val">${escapeHtml(avgRating)} ★</div>
          <div class="stat__meta">Out of 5.0</div>
        </article>
        <article class="card">
          <div class="stat__label">Verified Patrons</div>
          <div class="stat__val">${formatNum(verifiedCount)}</div>
          <div class="stat__meta">Matched to orders</div>
        </article>
        <article class="card">
          <div class="stat__label">5-Star Share</div>
          <div class="stat__val">${fiveStarPct}%</div>
          <div class="stat__meta">${formatNum(fiveStarCount)} five-star reviews</div>
        </article>
      </div>

      <div class="view fb">
        <article class="card fb-card">
          <header class="card__head fb-card__head">
            <span class="fb-card__ico">${iconSvg('feedback')}</span>
            <div>
              <h2 class="card__title">Patron Fragrance Reviews</h2>
              <p class="card__sub">Moderated live against /api/admin/reviews</p>
            </div>
            <div class="card__actions">
              <button class="btn btn--sm" type="button" data-fb-refresh>Refresh</button>
            </div>
          </header>

          <div class="toolbar" style="margin-bottom:14px">
            <div class="chips">
              ${[
                ['all', 'All'],
                ['5', '5★'],
                ['4', '4★'],
                ['3', '3★'],
                ['low', '1–2★']
              ].map(([k, lbl]) => `<button type="button" class="chip" data-fb-star="${k}" aria-pressed="${starFilter === k}">${lbl}</button>`).join('')}
            </div>
            <div class="toolbar__end">
              <div class="input-icon">
                ${iconSvg('search')}
                <input class="input" type="search" value="${escapeHtml(query)}" placeholder="Search SKU, patron, comment…" data-fb-q aria-label="Search reviews" />
              </div>
            </div>
          </div>

          ${listHtml}
        </article>

        <div class="fb-side">
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Rating Distribution</h2></header>
            ${breakdown}
          </article>
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Moderation Policy</h2></header>
            <p class="card__sub">${isAdmin ? 'Administrator session: you may remove abusive or spam reviews.' : 'Staff session: review listing is read-only; only Administrators can remove reviews.'}</p>
            <div style="margin-top:10px">${pillHtml(isAdmin ? 'Admin Moderation Enabled' : 'Read-Only Staff View', isAdmin ? 'mint' : 'blue')}</div>
          </article>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-fb-star]').forEach(btn => {
    btn.addEventListener('click', () => {
      starFilter = btn.dataset.fbStar || 'all';
      render();
    });
  });

  const qInput = root.querySelector('[data-fb-q]');
  qInput?.addEventListener('input', () => {
    query = qInput.value;
    const pos = qInput.selectionStart;
    render();
    const nextQ = root.querySelector('[data-fb-q]');
    if (nextQ) {
      nextQ.focus();
      if (pos != null) nextQ.setSelectionRange(pos, pos);
    }
  });

  root.querySelector('[data-fb-refresh]')?.addEventListener('click', fetchReviews);

  if (isAdmin) {
    root.querySelectorAll('[data-del-review]').forEach(btn => {
      btn.addEventListener('click', () => deleteReview(btn.dataset.delReview));
    });
  }
}

export const page = {
  title: 'Feedback & Reviews',
  mount(el) {
    root = el;
    onAuthBound = () => fetchReviews();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    render();
    fetchReviews();
  },
  leave() {}
};
