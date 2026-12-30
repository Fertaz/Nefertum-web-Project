// Nefertum Admin — Patron Feedback & Review Moderation (API-backed, paginated, event-delegated)
const api = () => window.__nefertumAdminApi;

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 180;

let root = null;
let shellReady = false;
let els = {};
let reviews = [];
let starFilter = 'all';
let query = '';
let pageIdx = 0;
let onAuthBound = null;
let searchTimer = null;
let fetchAbort = null;
let isFetching = false;
let activeView = false;

function getFilteredReviews() {
  const q = query.trim().toLowerCase();
  return reviews.filter(r => {
    const rating = Math.round(Number(r.rating) || 5);
    if (starFilter === '5' && rating !== 5) return false;
    if (starFilter === '4' && rating !== 4) return false;
    if (starFilter === '3' && rating !== 3) return false;
    if (starFilter === 'low' && rating > 2) return false;
    if (!q) return true;
    return `${r.productId || ''} ${r.customerName || r.authorName || ''} ${r.title || ''} ${r.comment || r.body || ''} ${r.city || ''}`.toLowerCase().includes(q);
  });
}

async function fetchReviews(force = false) {
  if (!window.__adminAuthenticated) return;
  if (isFetching && !force) return;
  if (fetchAbort) {
    try { fetchAbort.abort(); } catch (_) {}
  }
  const ac = new AbortController();
  fetchAbort = ac;
  isFetching = true;
  try {
    const res = await fetch('/api/admin/reviews', { signal: ac.signal });
    if (!res.ok) return;
    const data = await res.json();
    reviews = Array.isArray(data.reviews) ? data.reviews : [];
    if (activeView) updateList();
  } catch (err) {
    if (err?.name !== 'AbortError') {
      // keep last known reviews
    }
  } finally {
    if (fetchAbort === ac) {
      fetchAbort = null;
      isFetching = false;
    }
  }
}

async function deleteReview(reviewId, btnEl) {
  const A = api();
  if (window.__adminRole !== 'admin') return;
  if (btnEl) btnEl.disabled = true;
  try {
    const res = await fetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      A?.toast(out.error || 'Failed to delete review', { ico: 'alert' });
      return;
    }
    A?.toast('Review removed.', { ico: 'check' });
    await fetchReviews(true);
  } catch (_) {
    A?.toast('Network error removing review', { ico: 'alert' });
  } finally {
    if (btnEl && btnEl.isConnected) btnEl.disabled = false;
  }
}

function ensureShell() {
  if (!root || shellReady) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, iconSvg, pillHtml } = A;
  const isAdmin = window.__adminRole === 'admin';

  root.innerHTML = `
    <div style="display:grid;gap:16px">
      <div class="statbar">
        <article class="card">
          <div class="stat__label">Total Reviews</div>
          <div class="stat__val" data-fb-stat="total">0</div>
          <div class="stat__meta">Across catalog SKUs</div>
        </article>
        <article class="card">
          <div class="stat__label">Average Rating</div>
          <div class="stat__val" data-fb-stat="avg">0.0 ★</div>
          <div class="stat__meta">Out of 5.0</div>
        </article>
        <article class="card">
          <div class="stat__label">Verified Patrons</div>
          <div class="stat__val" data-fb-stat="verified">0</div>
          <div class="stat__meta">Matched to orders</div>
        </article>
        <article class="card">
          <div class="stat__label">5-Star Share</div>
          <div class="stat__val" data-fb-stat="fivePct">0%</div>
          <div class="stat__meta" data-fb-stat="fiveMeta">0 five-star reviews</div>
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
            <div class="chips" data-fb-chips>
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

          <ul class="fb-list" data-fb-list></ul>
          <div data-fb-empty hidden></div>
          <div class="toolbar" data-fb-pager style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <span class="card__sub" data-fb-pager-info>Showing 0 of 0</span>
            <div style="display:flex;align-items:center;gap:8px">
              <button type="button" class="btn btn--sm" data-fb-prev disabled>Prev</button>
              <span class="card__sub" data-fb-page-label>Page 1 / 1</span>
              <button type="button" class="btn btn--sm" data-fb-next disabled>Next</button>
            </div>
          </div>
        </article>

        <div class="fb-side">
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Rating Distribution</h2></header>
            <div data-fb-breakdown></div>
          </article>
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Moderation Policy</h2></header>
            <p class="card__sub" data-fb-policy>${isAdmin ? 'Administrator session: you may remove abusive or spam reviews.' : 'Staff session: review listing is read-only; only Administrators can remove reviews.'}</p>
            <div style="margin-top:10px" data-fb-badge>${pillHtml(isAdmin ? 'Admin Moderation Enabled' : 'Read-Only Staff View', isAdmin ? 'mint' : 'blue')}</div>
          </article>
        </div>
      </div>
    </div>
  `;

  els = {
    statTotal: root.querySelector('[data-fb-stat="total"]'),
    statAvg: root.querySelector('[data-fb-stat="avg"]'),
    statVerified: root.querySelector('[data-fb-stat="verified"]'),
    statFivePct: root.querySelector('[data-fb-stat="fivePct"]'),
    statFiveMeta: root.querySelector('[data-fb-stat="fiveMeta"]'),
    chips: root.querySelector('[data-fb-chips]'),
    searchInput: root.querySelector('[data-fb-q]'),
    list: root.querySelector('[data-fb-list]'),
    emptyHost: root.querySelector('[data-fb-empty]'),
    pager: root.querySelector('[data-fb-pager]'),
    pagerInfo: root.querySelector('[data-fb-pager-info]'),
    pageLabel: root.querySelector('[data-fb-page-label]'),
    prevBtn: root.querySelector('[data-fb-prev]'),
    nextBtn: root.querySelector('[data-fb-next]'),
    breakdown: root.querySelector('[data-fb-breakdown]'),
    policy: root.querySelector('[data-fb-policy]'),
    badge: root.querySelector('[data-fb-badge]')
  };

  els.chips?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fb-star]');
    if (!btn) return;
    starFilter = btn.dataset.fbStar || 'all';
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

  root.querySelector('[data-fb-refresh]')?.addEventListener('click', () => fetchReviews(true));

  els.list?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del-review]');
    if (!btn) return;
    deleteReview(btn.dataset.delReview, btn);
  });

  els.prevBtn?.addEventListener('click', () => {
    if (pageIdx > 0) {
      pageIdx -= 1;
      updateList();
    }
  });

  els.nextBtn?.addEventListener('click', () => {
    const filtered = getFilteredReviews();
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
  ensureShell();
  const { escapeHtml, formatNum, formatDateTime, iconSvg, pillHtml, emptyState } = A;
  const isAdmin = window.__adminRole === 'admin';

  const total = reviews.length;
  let sumRating = 0;
  let verifiedCount = 0;
  const starBuckets = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of reviews) {
    const num = Number(r.rating) || 0;
    sumRating += num;
    if (r.verifiedPurchase) verifiedCount += 1;
    const rounded = Math.max(1, Math.min(5, Math.round(num || 5)));
    starBuckets[rounded] = (starBuckets[rounded] || 0) + 1;
  }
  const fiveStarCount = starBuckets[5] || 0;
  const avgRating = total > 0 ? (sumRating / total).toFixed(1) : '0.0';
  const fiveStarPct = total > 0 ? Math.round((fiveStarCount / total) * 100) : 0;

  if (els.statTotal) els.statTotal.textContent = formatNum(total);
  if (els.statAvg) els.statAvg.textContent = `${avgRating} ★`;
  if (els.statVerified) els.statVerified.textContent = formatNum(verifiedCount);
  if (els.statFivePct) els.statFivePct.textContent = `${fiveStarPct}%`;
  if (els.statFiveMeta) els.statFiveMeta.textContent = `${formatNum(fiveStarCount)} five-star reviews`;

  if (els.chips) {
    els.chips.querySelectorAll('[data-fb-star]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.fbStar === starFilter));
    });
  }

  if (els.breakdown) {
    els.breakdown.innerHTML = [5, 4, 3, 2, 1].map(star => {
      const cnt = starBuckets[star] || 0;
      const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
      return `<div style="display:grid;grid-template-columns:44px 1fr 48px;align-items:center;gap:10px;padding:6px 0">
        <span class="mono">${star} ★</span>
        <div class="meter"><div class="meter__fill" style="width:${pct}%"></div></div>
        <span class="num card__sub">${formatNum(cnt)}</span>
      </div>`;
    }).join('');
  }

  if (els.policy) {
    els.policy.textContent = isAdmin
      ? 'Administrator session: you may remove abusive or spam reviews.'
      : 'Staff session: review listing is read-only; only Administrators can remove reviews.';
  }
  if (els.badge) {
    els.badge.innerHTML = pillHtml(isAdmin ? 'Admin Moderation Enabled' : 'Read-Only Staff View', isAdmin ? 'mint' : 'blue');
  }

  const filtered = getFilteredReviews();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (pageIdx >= totalPages) pageIdx = Math.max(0, totalPages - 1);
  const startIdx = pageIdx * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  if (!filtered.length) {
    if (els.list) {
      els.list.hidden = true;
      els.list.innerHTML = '';
    }
    if (els.emptyHost) {
      els.emptyHost.hidden = false;
      els.emptyHost.innerHTML = emptyState('No patron reviews match', total === 0 ? 'Patron reviews from product pages appear here.' : 'Clear filters to see all reviews.', 'feedback');
    }
    if (els.pager) els.pager.hidden = true;
  } else {
    if (els.emptyHost) {
      els.emptyHost.hidden = true;
      els.emptyHost.innerHTML = '';
    }
    if (els.list) {
      els.list.hidden = false;
      els.list.innerHTML = pageItems.map(r => {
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
      }).join('');
    }
    if (els.pager) {
      els.pager.hidden = false;
      const from = startIdx + 1;
      const to = Math.min(filtered.length, startIdx + pageItems.length);
      if (els.pagerInfo) els.pagerInfo.textContent = `Showing ${formatNum(from)}–${formatNum(to)} of ${formatNum(filtered.length)} reviews`;
      if (els.pageLabel) els.pageLabel.textContent = `Page ${pageIdx + 1} / ${totalPages}`;
      if (els.prevBtn) els.prevBtn.disabled = pageIdx <= 0;
      if (els.nextBtn) els.nextBtn.disabled = pageIdx >= totalPages - 1;
    }
  }
}

export const page = {
  title: 'Feedback & Reviews',
  mount(el) {
    root = el;
    onAuthBound = () => {
      if (activeView) fetchReviews(false);
    };
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    activeView = true;
    ensureShell();
    updateList();
    fetchReviews(false);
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
