// Nefertum Admin — Products & Live Stock (API-backed, BDT ৳, zero PRNG)
const api = () => window.__nefertumAdminApi;

let root = null;
let query = '';
let rangeFilter = 'all';
let sortBy = 'default';
let viewMode = 'table';
let pageIdx = 0;
const PAGE_SIZE = 24;
let apiProducts = [];
let unsubs = [];
let onAuthBound = null;

function mapProduct(p) {
  return {
    id: p.id,
    sku: p.sku || p.id,
    name: p.name || p.rawName || p.id,
    brand: p.brand || 'Nefertum Atelier',
    range: p.range || 'curated',
    category: p.category || (p.range === 'atelier' ? 'Atelier' : p.range === 'expressions' ? 'Expressions' : 'Curated'),
    price: Number(p.sellPriceBdt ?? p.price ?? p.startingPrice ?? 0),
    startingPrice: Number(p.startingPrice ?? p.sellPriceBdt ?? p.price ?? 0),
    stock: Number(p.stock ?? 0),
    reorderAt: Number(p.reorderAt ?? 5),
    sold30: Number(p.sold30 ?? 0),
    reviews: Number(p.reviews ?? 0),
    rating: Number(p.rating ?? 0),
    concentration: p.concentration || 'Extrait de Parfum',
    size: p.size || (p.bottleSizeMl ? `${p.bottleSizeMl}ml` : '50ML'),
    description: p.description || p.desc || '',
    status: p.status || 'active',
    hue: p.range === 'atelier' ? 45 : (p.range === 'expressions' ? 215 : 165)
  };
}

async function fetchProducts() {
  if (!window.__adminAuthenticated) return;
  try {
    const res = await fetch('/api/products?slim=1');
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.products)) {
      apiProducts = data.products.map(mapProduct);
      const A = api();
      if (A && A.$) {
        A.$.products = apiProducts;
        A.notifyStore('products');
      }
      render();
    }
  } catch (_) {}
}

function getProductsList() {
  if (apiProducts.length > 0) return apiProducts;
  const A = api();
  return (A && Array.isArray(A.$.products)) ? A.$.products.map(mapProduct) : [];
}

function openAddProductModal() {
  const A = api();
  if (!A || window.__adminRole !== 'admin') return;
  const { openModal, toast } = A;

  const modal = openModal({
    title: 'Add New Fragrance SKU',
    body: `
      <form class="prd-form" id="prd-add-form">
        <label class="field">
          <span class="label">SKU / Product ID</span>
          <input class="input" id="prd-new-id" required pattern="[A-Za-z0-9_-]{2,64}" placeholder="NF-AT-099" autofocus />
        </label>
        <label class="field">
          <span class="label">Range</span>
          <select class="select" id="prd-new-range">
            <option value="curated">Curated</option>
            <option value="expressions">Expressions</option>
            <option value="atelier">Atelier</option>
          </select>
        </label>
        <label class="field prd-form__wide">
          <span class="label">Fragrance Name</span>
          <input class="input" id="prd-new-name" required placeholder="Gulshan Lotus Extrait" />
        </label>
        <label class="field">
          <span class="label">Brand / House</span>
          <input class="input" id="prd-new-brand" value="Nefertum Atelier" />
        </label>
        <label class="field">
          <span class="label">Sell Price (BDT)</span>
          <div class="prd-cur"><span aria-hidden="true">৳</span><input class="input" id="prd-new-price" type="number" min="1" required placeholder="2450" /></div>
        </label>
        <label class="field">
          <span class="label">Initial Stock</span>
          <input class="input" id="prd-new-stock" type="number" min="0" value="20" required />
        </label>
        <label class="field">
          <span class="label">Reorder Threshold</span>
          <input class="input" id="prd-new-reorder" type="number" min="0" value="5" />
        </label>
        <p class="prd-err prd-form__wide" id="prd-new-err" hidden></p>
      </form>
    `,
    foot: `
      <button class="btn" type="button" data-dismiss>Cancel</button>
      <button class="btn btn--primary" type="submit" form="prd-add-form">Create SKU</button>
    `
  });

  modal.el.querySelector('#prd-add-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = modal.el.querySelector('#prd-new-err');
    const payload = {
      id: modal.el.querySelector('#prd-new-id').value.trim(),
      range: modal.el.querySelector('#prd-new-range').value,
      name: modal.el.querySelector('#prd-new-name').value.trim(),
      brand: modal.el.querySelector('#prd-new-brand').value.trim() || 'Nefertum Atelier',
      sellPriceBdt: Number(modal.el.querySelector('#prd-new-price').value),
      stock: Number(modal.el.querySelector('#prd-new-stock').value || 0),
      reorderAt: Number(modal.el.querySelector('#prd-new-reorder').value || 5)
    };
    if (!Number.isFinite(payload.sellPriceBdt) || Math.round(payload.sellPriceBdt) < 1) {
      errEl.textContent = 'Enter a sell price of at least ৳1.';
      errEl.hidden = false;
      return;
    }
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        errEl.textContent = out.error || 'Unable to create product.';
        errEl.hidden = false;
        return;
      }
      toast(`Created SKU ${payload.id}.`, { ico: 'check' });
      modal.close();
      await fetchProducts();
    } catch (_) {
      errEl.textContent = 'Network error creating SKU.';
      errEl.hidden = false;
    }
  });
}

function openProductSheet(prod) {
  const A = api();
  if (!A || !prod) return;
  const { escapeHtml, formatBDT, formatNum, openSheet, confirmDialog, toast, thumb, iconSvg } = A;
  const isAdmin = window.__adminRole === 'admin';

  const sheet = openSheet({
    title: prod.name,
    wide: true,
    body: `
      <div class="prd-sh">
        <div class="prd-sh__hero">
          ${thumb(prod.name, prod.hue, 56)}
          <div class="prd-sh__id">
            <span class="mono">${escapeHtml(prod.sku)} · ${escapeHtml(prod.category)}</span>
            <div class="prd-sh__meta">
              <span>${escapeHtml(prod.brand)}</span>
              <span>${escapeHtml(prod.concentration)}</span>
              <span>${escapeHtml(prod.size)}</span>
            </div>
          </div>
        </div>

        <div class="prd-sh__money">
          <div class="prd-tile">
            <span class="label">Selling Price</span>
            <div class="prd-tile__v">${formatBDT(prod.price)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">30d Units Sold</span>
            <div class="prd-tile__v">${formatNum(prod.sold30)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">Patron Reviews</span>
            <div class="prd-tile__v">${formatNum(prod.reviews)} (${prod.rating ? prod.rating.toFixed(1) : '—'}★)</div>
          </div>
        </div>

        <div class="prd-sh__block">
          <div class="prd-sh__bhead">
            <h3>Inventory Stock</h3>
            <span class="prd-sh__total">Reorder at <b>${formatNum(prod.reorderAt)}</b></span>
          </div>
          <div class="prd-sh__stock">
            <div>
              <b class="prd-sh__big" id="prd-sh-stock-val">${formatNum(prod.stock)}</b>
              <span class="prd-sh__unit">units in vault</span>
            </div>
            <div class="prd-step">
              <button type="button" class="icon-btn" id="prd-stock-dec" aria-label="Decrease stock">−</button>
              <input class="input prd-step__n" id="prd-stock-input" type="number" min="0" value="${prod.stock}" style="width:76px;height:32px;text-align:center" />
              <button type="button" class="icon-btn" id="prd-stock-inc" aria-label="Increase stock">+</button>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button type="button" class="btn btn--sm btn--primary" id="prd-save-stock">Save Stock</button>
          </div>
        </div>

        ${isAdmin ? `
        <form class="prd-sh__block prd-form" id="prd-edit-form">
          <div class="prd-sh__bhead prd-form__wide">
            <h3>Catalog Details (Admin)</h3>
          </div>
          <label class="field prd-form__wide">
            <span class="label">Display Name</span>
            <input class="input" id="prd-edit-name" value="${escapeHtml(prod.name)}" required />
          </label>
          <label class="field">
            <span class="label">Sell Price (BDT)</span>
            <div class="prd-cur"><span aria-hidden="true">৳</span><input class="input" id="prd-edit-price" type="number" min="1" value="${prod.price}" required /></div>
          </label>
          <label class="field">
            <span class="label">Reorder Threshold</span>
            <input class="input" id="prd-edit-reorder" type="number" min="0" value="${prod.reorderAt}" />
          </label>
          <div class="prd-form__wide" style="display:flex;justify-content:space-between;gap:8px;margin-top:6px">
            <button type="button" class="btn btn--sm btn--danger" id="prd-archive-btn">Archive SKU</button>
            <button type="submit" class="btn btn--sm btn--primary">Save Details</button>
          </div>
        </form>` : ''}
      </div>
    `
  });

  const stockInput = sheet.el.querySelector('#prd-stock-input');
  sheet.el.querySelector('#prd-stock-dec')?.addEventListener('click', () => {
    stockInput.value = String(Math.max(0, Number(stockInput.value || 0) - 1));
  });
  sheet.el.querySelector('#prd-stock-inc')?.addEventListener('click', () => {
    stockInput.value = String(Math.max(0, Number(stockInput.value || 0) + 1));
  });

  sheet.el.querySelector('#prd-save-stock')?.addEventListener('click', async () => {
    const qty = Number(stockInput.value);
    if (!Number.isFinite(qty) || qty < 0) {
      toast('Enter a non-negative stock quantity.', { ico: 'alert' });
      return;
    }
    const res = await fetch(`/api/products/${encodeURIComponent(prod.id)}/stock`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stock: Math.round(qty) })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(out.error || 'Failed to update stock', { ico: 'alert' });
      return;
    }
    sheet.el.querySelector('#prd-sh-stock-val').textContent = formatNum(out.stock);
    toast(`Stock for ${prod.sku} set to ${out.stock}.`, { ico: 'check' });
    await fetchProducts();
  });

  sheet.el.querySelector('#prd-edit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: sheet.el.querySelector('#prd-edit-name').value.trim(),
      sellPriceBdt: Number(sheet.el.querySelector('#prd-edit-price').value),
      reorderAt: Number(sheet.el.querySelector('#prd-edit-reorder').value || 5)
    };
    if (!Number.isFinite(payload.sellPriceBdt) || Math.round(payload.sellPriceBdt) < 1) {
      toast('Enter a sell price of at least ৳1.', { ico: 'alert' });
      return;
    }
    const res = await fetch(`/api/products/${encodeURIComponent(prod.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(out.error || 'Failed to save product', { ico: 'alert' });
      return;
    }
    toast(`Updated ${prod.sku}.`, { ico: 'check' });
    sheet.close();
    await fetchProducts();
  });

  sheet.el.querySelector('#prd-archive-btn')?.addEventListener('click', async () => {
    const confirmed = await confirmDialog('Archive SKU?', `Archive ${prod.name} (${prod.sku})? It will no longer appear in active catalog or checkout.`, 'Archive', true);
    if (!confirmed) return;
    const res = await fetch(`/api/products/${encodeURIComponent(prod.id)}`, { method: 'DELETE' });
    if (res.ok) {
      toast(`Archived ${prod.sku}.`, { ico: 'check' });
      sheet.close();
      await fetchProducts();
    } else {
      const out = await res.json().catch(() => ({}));
      toast(out.error || 'Failed to archive product', { ico: 'alert' });
    }
  });
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, formatBDT, formatNum, iconSvg, pillHtml, emptyState, getStockState, thumb } = A;

  const prevFocusPid = root.contains(document.activeElement)
    ? document.activeElement.closest?.('[data-pid]')?.dataset?.pid || ''
    : '';
  const prevWasGridCard = Boolean(root.contains(document.activeElement) && document.activeElement.classList?.contains('prd-card__in'));
  const products = getProductsList();
  const isAdmin = window.__adminRole === 'admin';
  const lowCount = products.filter(p => p.stock > 0 && p.stock <= p.reorderAt).length;
  const outCount = products.filter(p => p.stock <= 0).length;
  const totalUnits = products.reduce((s, p) => s + Math.max(0, Number(p.stock) || 0), 0);

  const q = query.trim().toLowerCase();
  let filtered = products.filter(p => {
    if (rangeFilter === 'low' && !(p.stock > 0 && p.stock <= p.reorderAt)) return false;
    else if (rangeFilter === 'out' && p.stock > 0) return false;
    else if (['curated', 'expressions', 'atelier'].includes(rangeFilter) && p.range !== rangeFilter) return false;
    if (!q) return true;
    return `${p.id} ${p.sku} ${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q);
  });

  if (sortBy === 'stock-asc') filtered = [...filtered].sort((a, b) => a.stock - b.stock);
  else if (sortBy === 'price-asc') filtered = [...filtered].sort((a, b) => a.price - b.price);
  else if (sortBy === 'price-desc') filtered = [...filtered].sort((a, b) => b.price - a.price);
  else if (sortBy === 'name') filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (pageIdx >= totalPages) pageIdx = 0;
  const pageItems = filtered.slice(pageIdx * PAGE_SIZE, (pageIdx + 1) * PAGE_SIZE);

  const bodyHtml = !pageItems.length
    ? emptyState('No matching fragrances', 'Try clearing filters or searching another SKU.', 'box')
    : viewMode === 'grid'
      ? `<div class="prd-grid">${pageItems.map(p => {
          const st = getStockState(p);
          const pill = st === 'out' ? pillHtml('Out of stock', 'coral') : st === 'low' ? pillHtml('Low stock', 'amber') : pillHtml('In stock', 'mint');
          const pct = Math.min(100, Math.round((p.stock / Math.max(1, p.reorderAt * 4)) * 100));
          return `<article class="prd-card" data-pid="${escapeHtml(p.id)}">
            <div class="prd-card__in" role="button" tabindex="0" aria-label="Edit ${escapeHtml(p.name)} (${escapeHtml(p.sku)})">
              <div class="prd-card__top">
                ${thumb(p.name, p.hue, 44)}
                <div class="prd-card__pills">${pill}</div>
              </div>
              <div class="prd-card__name">
                <b>${escapeHtml(p.name)}</b>
                <span class="mono">${escapeHtml(p.sku)} · ${escapeHtml(p.category)}</span>
              </div>
              <div class="prd-card__price">
                <b>${formatBDT(p.price)}</b>
                <span>${escapeHtml(p.size)}</span>
              </div>
              <div class="prd-card__stock">
                <div class="prd-card__stockrow"><span>Stock</span><b>${formatNum(p.stock)}</b></div>
                <div class="meter prd-meter" data-state="${st}"><div class="meter__fill" style="width:${pct}%"></div></div>
              </div>
              <div class="prd-card__foot">
                <span>30d sold: <b>${formatNum(p.sold30)}</b></span>
                <span class="prd-rating">${iconSvg('star')}<b>${p.rating ? p.rating.toFixed(1) : '—'}</b> <small>(${formatNum(p.reviews)})</small></span>
              </div>
            </div>
          </article>`;
        }).join('')}</div>`
      : `<div class="card prd-tablecard"><div class="table-wrap"><table class="table prd-table">
          <thead>
            <tr>
              <th>Fragrance &amp; SKU</th>
              <th>Range</th>
              <th class="num">Price (৳)</th>
              <th class="num">Stock</th>
              <th class="num">30d Sold</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${pageItems.map(p => {
              const st = getStockState(p);
              const pill = st === 'out' ? pillHtml('Out', 'coral') : st === 'low' ? pillHtml('Low', 'amber') : pillHtml('In stock', 'mint');
              const pct = Math.min(100, Math.round((p.stock / Math.max(1, p.reorderAt * 4)) * 100));
              return `<tr data-pid="${escapeHtml(p.id)}" role="button" tabindex="0" aria-label="Edit ${escapeHtml(p.name)} (${escapeHtml(p.sku)})">
                <td><div class="cell-main">${thumb(p.name, p.hue, 36)}<div><b>${escapeHtml(p.name)}</b><small class="mono">${escapeHtml(p.sku)} · ${escapeHtml(p.brand)}</small></div></div></td>
                <td>${escapeHtml(p.category)}</td>
                <td class="num"><b>${formatBDT(p.price)}</b></td>
                <td class="num"><div class="prd-tstock"><b>${formatNum(p.stock)}</b><div class="meter prd-meter prd-meter--sm" data-state="${st}"><div class="meter__fill" style="width:${pct}%"></div></div></div></td>
                <td class="num">${formatNum(p.sold30)}</td>
                <td><div class="prd-tpills">${pill}</div></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div></div>`;

  root.innerHTML = `
    <div class="statbar">
      <article class="card prd-stat">
        <div class="stat__label">Active SKUs</div>
        <div class="stat__val">${formatNum(products.length)}</div>
        <div class="stat__meta">Synced with /api/products</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Total Stock Units</div>
        <div class="stat__val">${formatNum(totalUnits)}</div>
        <div class="stat__meta">Persistent vault inventory</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Low Stock</div>
        <div class="stat__val">${formatNum(lowCount)}</div>
        <div class="stat__meta">At or below reorder threshold</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Out of Stock</div>
        <div class="stat__val">${formatNum(outCount)}</div>
        <div class="stat__meta">Requires replenishment</div>
      </article>
    </div>

    <div class="prd-bar">
      <div class="toolbar">
        <div class="input-icon prd-search">
          ${iconSvg('search')}
          <input class="input" type="search" value="${escapeHtml(query)}" placeholder="Search fragrance, SKU, brand…" data-q aria-label="Search products" />
        </div>
        <span class="prd-count card__sub">${formatNum(filtered.length)} of ${formatNum(products.length)} SKUs</span>
        <div class="toolbar__end">
          <div class="prd-sort">
            <select class="select" data-prd-sort aria-label="Sort products">
              <option value="default" ${sortBy === 'default' ? 'selected' : ''}>Default order</option>
              <option value="stock-asc" ${sortBy === 'stock-asc' ? 'selected' : ''}>Stock: Low to High</option>
              <option value="price-asc" ${sortBy === 'price-asc' ? 'selected' : ''}>Price: Low to High</option>
              <option value="price-desc" ${sortBy === 'price-desc' ? 'selected' : ''}>Price: High to Low</option>
              <option value="name" ${sortBy === 'name' ? 'selected' : ''}>Name A–Z</option>
            </select>
          </div>
          <div class="seg prd-view" role="group" aria-label="Layout">
            <button type="button" data-view-mode="table" aria-pressed="${viewMode === 'table'}">Table</button>
            <button type="button" data-view-mode="grid" aria-pressed="${viewMode === 'grid'}">Grid</button>
          </div>
          ${isAdmin ? `<button class="btn btn--sm btn--primary" type="button" data-prd-add>${iconSvg('plus')}Add Product</button>` : ''}
        </div>
      </div>

      <div class="toolbar prd-filters">
        <div class="chips">
          ${[
            ['all', 'All'],
            ['curated', 'Curated'],
            ['expressions', 'Expressions'],
            ['atelier', 'Atelier'],
            ['low', 'Low stock'],
            ['out', 'Out of stock']
          ].map(([k, lbl]) => `<button type="button" class="chip" data-rf="${k}" aria-pressed="${rangeFilter === k}">${lbl}</button>`).join('')}
        </div>
        <div class="toolbar__end" style="gap:6px">
          <button type="button" class="btn btn--sm" data-page-prev ${pageIdx <= 0 ? 'disabled' : ''}>Prev</button>
          <span class="card__sub">Page ${pageIdx + 1} / ${totalPages}</span>
          <button type="button" class="btn btn--sm" data-page-next ${pageIdx >= totalPages - 1 ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    </div>

    ${bodyHtml}
  `;

  const qInput = root.querySelector('[data-q]');
  qInput?.addEventListener('input', () => {
    query = qInput.value;
    pageIdx = 0;
    const pos = qInput.selectionStart;
    render();
    const nextQ = root.querySelector('[data-q]');
    if (nextQ) {
      nextQ.focus();
      if (pos != null) nextQ.setSelectionRange(pos, pos);
    }
  });

  root.querySelector('[data-prd-sort]')?.addEventListener('change', (e) => {
    sortBy = e.target.value;
    pageIdx = 0;
    render();
  });

  root.querySelectorAll('[data-view-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      viewMode = btn.dataset.viewMode || 'table';
      render();
    });
  });

  root.querySelectorAll('[data-rf]').forEach(btn => {
    btn.addEventListener('click', () => {
      rangeFilter = btn.dataset.rf || 'all';
      pageIdx = 0;
      render();
    });
  });

  root.querySelector('[data-page-prev]')?.addEventListener('click', () => {
    if (pageIdx > 0) {
      pageIdx -= 1;
      render();
    }
  });
  root.querySelector('[data-page-next]')?.addEventListener('click', () => {
    if (pageIdx < totalPages - 1) {
      pageIdx += 1;
      render();
    }
  });

  root.querySelector('[data-prd-add]')?.addEventListener('click', openAddProductModal);

  root.querySelectorAll('[data-pid]').forEach(el => {
    const openProd = () => {
      const prod = products.find(p => p.id === el.dataset.pid);
      if (prod) openProductSheet(prod);
    };
    el.addEventListener('click', openProd);
    const keyTarget = el.querySelector('.prd-card__in') || el;
    keyTarget.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openProd();
      }
    });
  });

  if (prevFocusPid) {
    const matchEl = Array.from(root.querySelectorAll('[data-pid]')).find(node => node.dataset.pid === prevFocusPid);
    const focusNode = prevWasGridCard ? matchEl?.querySelector('.prd-card__in') : matchEl;
    focusNode?.focus?.();
  }
}

export const page = {
  title: 'Products',
  mount(el) {
    root = el;
    const A = api();
    if (A) {
      unsubs.push(A.subscribeStore('products', () => {
        if (Array.isArray(A.$.products) && A.$.products.length) {
          apiProducts = A.$.products.map(mapProduct);
        }
        render();
      }));
    }
    onAuthBound = () => fetchProducts();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter({ params }) {
    render();
    fetchProducts().then(() => {
      if (params && params[0]) {
        const prod = getProductsList().find(p => p.id === params[0] || p.sku === params[0]);
        if (prod) openProductSheet(prod);
      }
    });
  },
  leave() {}
};
