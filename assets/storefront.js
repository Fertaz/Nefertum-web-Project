// Nefertum — Connected Luxury Perfume Customer Storefront
// Connects with shared in-memory data store window.$ or imported models
// shortcut: client-side cart & checkout state; upgrade to persistent session/auth API on backend integration

(function () {
  'use strict';

  // Cart state
  const cart = [];
  let activeRangeFilter = 'all';
  let activeFamilyFilter = 'all';

  function getSharedState() {
    return window.$ || null;
  }

  function formatBDT(amount) {
    return '৳' + new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(Math.round(amount));
  }

  // Inject storefront HTML into #storefront-app
  function renderStorefront() {
    const root = document.getElementById('storefront-app');
    if (!root) return;

    root.innerHTML = `
      <!-- Storefront Navigation -->
      <header class="st-header">
        <div class="st-header__inner">
          <a class="st-brand" href="#/store" id="st-home-link">
            <span class="st-brand__logo">
              <svg style="width:20px;height:20px" viewBox="0 0 24 24">
                <path d="M12 3.5c1.4 2.8 3.8 5.6 3.8 8.5 0 2.8-1.8 4.6-3.8 5.5-2-.9-3.8-2.7-3.8-5.5 0-2.9 2.4-5.7 3.8-8.5z" fill="none" stroke="currentColor" stroke-width="1.8"/>
                <path d="M12 17.5c2.8-.8 5.5-3.6 6-7.2.4 2.7-.4 5.4-2.8 7.2-1.3 1-3.2.9-3.2.9z" fill="none" stroke="currentColor" stroke-width="1.4"/>
                <path d="M12 17.5c-2.8-.8-5.5-3.6-6-7.2-.4 2.7.4 5.4 2.8 7.2 1.3 1 3.2.9 3.2.9z" fill="none" stroke="currentColor" stroke-width="1.4"/>
              </svg>
            </span>
            <div>
              <span class="st-brand__title">NEFERTUM</span>
              <span class="st-brand__tagline">The god of fragrance, reborn</span>
            </div>
          </a>

          <nav class="st-nav">
            <a class="st-nav__link active" href="#st-catalog" data-st-range="all">All Fragrances</a>
            <a class="st-nav__link" href="#st-catalog" data-st-range="Inspired">Expressions (Inspired)</a>
            <a class="st-nav__link" href="#st-catalog" data-st-range="Custom">Atelier (Custom)</a>
            <a class="st-nav__link" href="#st-catalog" data-st-range="Authentic">Curated (Authentic)</a>
            <a class="st-nav__link" href="#st-atelier">Atelier Consultation</a>
          </nav>

          <div class="st-header__actions">
            <button class="st-cart-btn" type="button" id="st-cart-trigger" aria-label="Shopping Cart">
              <svg class="ico" style="width:16px;height:16px"><use href="#i-cart"/></svg>
              <span>Cart</span>
              <span class="st-cart-badge" id="st-cart-badge">0</span>
            </button>
            <button class="st-admin-switch" type="button" id="st-to-admin" aria-label="Go to Admin Operations">
              <span>Admin Dashboard</span> ↗
            </button>
          </div>
        </div>
      </header>

      <!-- Hero Section -->
      <section class="st-hero">
        <span class="st-hero__pre">Dhaka Fragrance House & Atelier</span>
        <h1 class="st-hero__title">The God of Fragrance, Reborn.</h1>
        <p class="st-hero__sub">
          Atmospheric luxury perfumes crafted for the discerning nose in Bangladesh. Explore our three distinctive ranges or commission a bespoke flacon formulated to your private scent brief.
        </p>
        <div style="display:flex;gap:14px;justify-content:center;flex-wrap:wrap">
          <a class="st-checkout-btn" style="width:auto;padding:12px 28px;text-decoration:none;display:inline-block" href="#st-catalog">Explore Collections</a>
          <a class="st-filter-btn" style="padding:12px 24px;text-decoration:none;display:inline-block;border-color:var(--accent-gold);color:var(--text)" href="#st-atelier">Commission Custom Scent</a>
        </div>
        <div class="st-hero__pillars">
          <span>Ritual</span>
          <span>Awakening</span>
          <span>Craft</span>
          <span>Heritage</span>
          <span>Emotional Renewal</span>
        </div>
      </section>

      <!-- Three Ranges Showcase -->
      <section class="st-ranges">
        <div class="st-ranges__grid">
          <div class="st-range-card">
            <div>
              <span class="st-range-card__tag badge-inspired">Inspired Range</span>
              <h2 class="st-range-card__title">Nefertum Expressions</h2>
              <div class="st-range-card__label">Inspired Perfumes</div>
              <p class="st-range-card__desc">
                Transparently presented Nefertum-branded formulations inspired by timeless classic accords. Formulated at 25-30% Extrait de Parfum concentration for profound depth and long-lasting sillage.
              </p>
            </div>
            <button class="st-range-card__cta" type="button" data-select-range="Inspired">
              Browse Expressions (Inspired) →
            </button>
          </div>

          <div class="st-range-card" style="border-color:var(--accent-gold)">
            <div>
              <span class="st-range-card__tag badge-custom">Custom Range</span>
              <h2 class="st-range-card__title">Nefertum Atelier</h2>
              <div class="st-range-card__label">Custom & Bespoke Perfumes</div>
              <p class="st-range-card__desc">
                Preference-led private consultations and personalised bespoke creations. 1-on-1 sessions with our perfumer in Dhaka, custom scent briefs, noble oil accords, and dedicated batch numbers.
              </p>
            </div>
            <a class="st-range-card__cta" href="#st-atelier">
              Book Atelier Consultation →
            </a>
          </div>

          <div class="st-range-card">
            <div>
              <span class="st-range-card__tag badge-authentic">Authentic Range</span>
              <h2 class="st-range-card__title">Nefertum Curated</h2>
              <div class="st-range-card__label">Authentic Niche Perfumes</div>
              <p class="st-range-card__desc">
                Genuine third-party designer and niche collector flacons imported directly from their respective fragrance houses (Creed, MFK, Amouage, Nishane, Xerjoff). Factory-sealed bottles and verified decants.
              </p>
            </div>
            <button class="st-range-card__cta" type="button" data-select-range="Authentic">
              Browse Curated (Authentic) →
            </button>
          </div>
        </div>
      </section>

      <!-- Fragrance Catalog -->
      <section class="st-catalog" id="st-catalog">
        <div class="st-catalog__header">
          <div>
            <h2 class="st-catalog__title">Fragrance Collection</h2>
            <div style="font-size:13px;color:var(--muted);margin-top:4px">
              Delivering inside Dhaka (৳80) and all districts across Bangladesh (৳150)
            </div>
          </div>
          <div class="st-filters">
            <button class="st-filter-btn active" type="button" data-filter-range="all">All Ranges</button>
            <button class="st-filter-btn" type="button" data-filter-range="Inspired">Expressions (Inspired)</button>
            <button class="st-filter-btn" type="button" data-filter-range="Custom">Atelier (Custom)</button>
            <button class="st-filter-btn" type="button" data-filter-range="Authentic">Curated (Authentic)</button>
          </div>
        </div>

        <!-- Olfactory Family Filters -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:24px" id="st-family-filters">
          <button class="st-filter-btn active" style="font-size:11.5px;padding:4px 12px" type="button" data-filter-family="all">All Families</button>
          <button class="st-filter-btn" style="font-size:11.5px;padding:4px 12px" type="button" data-filter-family="Woody">🪵 Woody</button>
          <button class="st-filter-btn" style="font-size:11.5px;padding:4px 12px" type="button" data-filter-family="Oriental">✨ Oriental</button>
          <button class="st-filter-btn" style="font-size:11.5px;padding:4px 12px" type="button" data-filter-family="Floral">🌸 Floral</button>
          <button class="st-filter-btn" style="font-size:11.5px;padding:4px 12px" type="button" data-filter-family="Fresh">🌊 Fresh</button>
          <button class="st-filter-btn" style="font-size:11.5px;padding:4px 12px" type="button" data-filter-family="Amber">🔥 Amber</button>
        </div>

        <!-- Products Grid -->
        <div class="st-products-grid" id="st-products-grid">
          <!-- Populated by JavaScript -->
        </div>
      </section>

      <!-- Atelier Consultation Booking -->
      <section class="st-atelier-section" id="st-atelier">
        <div class="st-atelier-section__inner">
          <div style="text-align:center">
            <span class="st-hero__pre">Personal Scent Architecture</span>
            <h2 class="st-hero__title" style="font-size:32px">Nefertum Atelier Consultation</h2>
            <p class="st-hero__sub">
              Commission a fragrance tailored to your personality, wedding, or signature collection. Complete our olfactory brief below, and our perfumer in Dhaka will prepare your consultation kit.
            </p>
          </div>

          <form class="st-atelier-form" id="st-atelier-form">
            <div class="st-form-group">
              <label class="st-form-label">1. Preferred Scent Families (Select all that resonate)</label>
              <div class="st-form-options">
                <label class="st-form-pill selected"><input type="checkbox" name="family" value="Woody" checked> 🪵 Noble Woods</label>
                <label class="st-form-pill selected"><input type="checkbox" name="family" value="Amber" checked> 🔥 Warm Amber & Resin</label>
                <label class="st-form-pill"><input type="checkbox" name="family" value="Lotus"> 🪷 Egyptian Blue Lotus</label>
                <label class="st-form-pill"><input type="checkbox" name="family" value="Floral"> 🌸 Damascena Rose & Jasmine</label>
                <label class="st-form-pill"><input type="checkbox" name="family" value="Fresh"> 🌊 Crisp Citrus & Aquatic</label>
                <label class="st-form-pill"><input type="checkbox" name="family" value="Gourmand"> ☕ Vanilla Bean & Dark Cacao</label>
              </div>
            </div>

            <div class="st-form-group">
              <label class="st-form-label">2. Fragrance Intention & Occasion</label>
              <select class="st-select" name="occasion">
                <option value="Signature Daily">Signature Daily Elegance</option>
                <option value="Bridal / Wedding">Bridal / Wedding Celebration (Dhaka Event)</option>
                <option value="Evening Black Tie">Evening Black Tie / Gala Sillage</option>
                <option value="Seasonal Exclusive">Seasonal Winter / Autumn Reserve</option>
              </select>
            </div>

            <div class="st-form-group">
              <label class="st-form-label">3. Notes you adore or want to avoid</label>
              <input class="st-input" type="text" name="notes_pref" placeholder="e.g. Adore: Cambodian oud, iris, bergamot. Avoid: sharp synthetic musk." required />
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
              <div class="st-form-group">
                <label class="st-form-label">Your Full Name</label>
                <input class="st-input" type="text" name="client_name" placeholder="e.g. Zarin Tasnim" required />
              </div>
              <div class="st-form-group">
                <label class="st-form-label">Contact Phone (Bangladesh)</label>
                <input class="st-input" type="tel" name="client_phone" placeholder="+880 1712-000000" required />
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
              <div class="st-form-group">
                <label class="st-form-label">Email Address</label>
                <input class="st-input" type="email" name="client_email" placeholder="name@domain.com" required />
              </div>
              <div class="st-form-group">
                <label class="st-form-label">Area / City in Bangladesh</label>
                <input class="st-input" type="text" name="client_city" placeholder="e.g. Gulshan-2, Dhaka" required />
              </div>
            </div>

            <button class="st-checkout-btn" type="submit" style="margin-top:8px">
              Submit Atelier Consultation Brief →
            </button>
            <div style="font-size:11.5px;color:var(--muted);text-align:center;margin-top:10px">
              Directly routes into Nefertum's active Atelier Kanban pipeline for our Dhaka perfumer.
            </div>
          </form>
        </div>
      </section>

      <!-- Storefront Footer -->
      <footer class="st-footer">
        <div class="st-footer__inner">
          <div class="st-footer__brand">
            <h3>NEFERTUM</h3>
            <div class="st-footer__tagline">The god of fragrance, reborn.</div>
            <p class="st-footer__desc">
              Dhaka, Bangladesh · Luxury artisanal perfume house, bespoke atelier consultations, and genuine niche curation.
            </p>
          </div>
          <div>
            <h4 style="font-size:14px;margin-bottom:12px;font-family:var(--font-serif)">Collections</h4>
            <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;color:var(--muted)">
              <span>Nefertum Expressions — Inspired Range</span>
              <span>Nefertum Atelier — Bespoke Perfumes</span>
              <span>Nefertum Curated — Authentic Imports</span>
            </div>
          </div>
          <div>
            <h4 style="font-size:14px;margin-bottom:12px;font-family:var(--font-serif)">Operating Details</h4>
            <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;color:var(--muted)">
              <span>Timezone: Asia/Dhaka (GMT+6)</span>
              <span>Primary Currency: Bangladeshi Taka (৳)</span>
              <span>Inside Dhaka Courier: ৳80</span>
              <span>Outside Dhaka Courier: ৳150</span>
            </div>
          </div>
        </div>
        <div class="st-footer__bottom">
          <span>© 2026 Nefertum Fragrance House. All rights reserved.</span>
          <span>Transparently crafted in Bangladesh. Licensed, authentic, and bespoke.</span>
        </div>
      </footer>

      <!-- Slide-Out Cart Drawer -->
      <div class="st-cart-backdrop" id="st-cart-backdrop"></div>
      <aside class="st-cart-drawer" id="st-cart-drawer">
        <div class="st-cart-head">
          <h2>Your Fragrance Cart</h2>
          <button class="st-cart-close" id="st-cart-close" aria-label="Close cart">&times;</button>
        </div>
        <div class="st-cart-body" id="st-cart-items">
          <!-- Cart items rendered here -->
        </div>
        <div class="st-cart-foot" id="st-cart-footer">
          <div class="st-cart-row">
            <span>Subtotal</span>
            <span id="st-subtotal">৳0</span>
          </div>
          <div class="st-cart-row">
            <span>Delivery Zone</span>
            <select class="st-select" id="st-delivery-zone" style="width:auto;padding:4px 8px;font-size:12px">
              <option value="inside" data-charge="80">Inside Dhaka (৳80)</option>
              <option value="outside" data-charge="150">Outside Dhaka (৳150)</option>
            </select>
          </div>
          <div class="st-cart-row">
            <span>Delivery Fee</span>
            <span id="st-delivery-fee">৳80</span>
          </div>
          <div class="st-cart-row st-cart-total">
            <span>Total (BDT)</span>
            <span id="st-grand-total">৳0</span>
          </div>

          <div style="margin-top:14px">
            <label class="st-form-label" style="font-size:12px">Payment Method</label>
            <select class="st-select" id="st-payment-method" style="font-size:12.5px;padding:6px 10px">
              <option value="COD">Cash on Delivery (COD) — Dhaka & Districts</option>
              <option value="bKash">bKash Mobile Wallet (Test / Demo Mode)</option>
              <option value="Nagad">Nagad Mobile Wallet (Test / Demo Mode)</option>
              <option value="Card">Visa / Mastercard / Amex (Test Mode)</option>
            </select>
          </div>

          <div style="margin-top:10px">
            <label class="st-form-label" style="font-size:12px">Recipient Name & Bangladesh Address</label>
            <input class="st-input" id="st-order-name" type="text" placeholder="Full Name" style="font-size:12px;margin-bottom:6px" />
            <input class="st-input" id="st-order-phone" type="tel" placeholder="Phone (+880 1...)" style="font-size:12px;margin-bottom:6px" />
            <input class="st-input" id="st-order-address" type="text" placeholder="House, Road, Area, Dhaka" style="font-size:12px" />
          </div>

          <button class="st-checkout-btn" id="st-btn-place-order" type="button">
            Confirm & Place Order (৳)
          </button>
        </div>
      </aside>

      <!-- Product Detail Modal -->
      <div class="st-modal-backdrop" id="st-modal-backdrop">
        <div class="st-modal" id="st-modal-content">
          <button class="st-modal-close" id="st-modal-close">&times;</button>
          <div id="st-modal-body"></div>
        </div>
      </div>
    `;

    bindStorefrontEvents();
    renderProductCards();
  }

  // Populate product cards from $
  function renderProductCards() {
    const grid = document.getElementById('st-products-grid');
    if (!grid) return;

    const state = getSharedState();
    if (!state || !state.products) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px">Loading Nefertum collection…</div>';
      return;
    }

    const filtered = state.products.filter(p => {
      if (p.status === 'draft') return false;
      const matchRange = activeRangeFilter === 'all' || p.range === activeRangeFilter || (activeRangeFilter === 'Inspired' && p.category === 'Expressions') || (activeRangeFilter === 'Custom' && p.category === 'Atelier') || (activeRangeFilter === 'Authentic' && p.category === 'Curated');
      const matchFamily = activeFamilyFilter === 'all' || p.family === activeFamilyFilter;
      return matchRange && matchFamily;
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:48px;background:var(--surface);border-radius:12px;border:1px dashed var(--line-2)">
          <div style="font-size:32px;margin-bottom:12px">🪷</div>
          <h3 style="font-family:var(--font-serif);margin-bottom:6px">No fragrances match this filter</h3>
          <p style="font-size:13px;color:var(--muted)">Select another range or olfactory family above to explore Nefertum's catalogue.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(p => {
      const badgeClass = p.range === 'Custom' ? 'badge-custom' : p.range === 'Authentic' ? 'badge-authentic' : 'badge-inspired';
      const rangeLabel = p.range === 'Custom' ? 'Nefertum Atelier — Custom' : p.range === 'Authentic' ? 'Nefertum Curated — Authentic' : 'Nefertum Expressions — Inspired';
      const notesSummary = p.notes ? `Top: ${p.notes.top} · Base: ${p.notes.base}` : p.desc;

      return `
        <article class="st-product-card" data-product-id="${p.id}">
          <div class="st-product-card__thumb">
            <span class="st-product-card__tag ${badgeClass}">${p.range || 'Perfume'}</span>
            <div class="st-product-card__flacon">🪷</div>
            <div style="font-size:11px;color:var(--faint);letter-spacing:0.04em">${p.format || '50ml Flacon'}</div>
          </div>
          <div class="st-product-card__family">${p.family || 'Fragrance Accord'}</div>
          <h3 class="st-product-card__name">${p.name}</h3>
          <div style="font-size:11px;color:var(--accent-gold);margin-bottom:8px">${rangeLabel}</div>
          <div class="st-product-card__notes">${notesSummary}</div>
          <div class="st-product-card__meta">
            <span class="st-product-card__price">${formatBDT(p.price)}</span>
            <span class="st-product-card__stock">${p.stock > 0 ? `${p.stock} in stock` : 'Atelier reserve'}</span>
          </div>
          <div class="st-product-card__actions">
            <button class="st-btn-add" type="button" data-add-id="${p.id}">Add to Cart</button>
            <button class="st-btn-view" type="button" data-view-id="${p.id}">Details</button>
          </div>
        </article>
      `;
    }).join('');
  }

  // Open Product Details Modal
  function showProductModal(productId) {
    const state = getSharedState();
    if (!state) return;
    const p = state.products.find(x => x.id === productId);
    if (!p) return;

    const modalBody = document.getElementById('st-modal-body');
    const backdrop = document.getElementById('st-modal-backdrop');
    if (!modalBody || !backdrop) return;

    const badgeClass = p.range === 'Custom' ? 'badge-custom' : p.range === 'Authentic' ? 'badge-authentic' : 'badge-inspired';
    const rangeDescription = p.range === 'Inspired'
      ? 'Transparently presented Nefertum-branded formulation inspired by legendary accords. Formulated at 25-30% Extrait de Parfum concentration.'
      : p.range === 'Authentic'
      ? 'Genuine authentic third-party designer/niche flacon retaining authentic original fragrance house provenance.'
      : 'Preference-led bespoke consultation and personalised formulation crafted in Dhaka.';

    modalBody.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <span class="st-range-card__tag ${badgeClass}">${p.range}</span>
        <span style="font-size:12px;color:var(--accent-gold);text-transform:uppercase;letter-spacing:0.08em">${p.family || 'Fine Fragrance'}</span>
      </div>
      <h2 style="font-family:var(--font-serif);font-size:24px;margin:0 0 8px">${p.name}</h2>
      <div style="font-size:18px;font-weight:700;color:var(--text);margin-bottom:16px">${formatBDT(p.price)}</div>
      
      <p style="font-size:13.5px;color:var(--muted);line-height:1.6;margin-bottom:20px">${p.desc}</p>
      
      <div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:20px">
        <h4 style="font-family:var(--font-serif);font-size:13px;letter-spacing:0.08em;text-transform:uppercase;margin:0 0 10px;color:var(--accent-gold)">Scent Pyramid & Notes</h4>
        <div style="display:grid;gap:8px;font-size:12.5px">
          <div><b>🌸 Top Notes:</b> ${p.notes?.top || 'Citrus, Spices, Blossom'}</div>
          <div><b>🌿 Heart Notes:</b> ${p.notes?.heart || 'Lotus, Sambac Jasmine, Precious Woods'}</div>
          <div><b>🪵 Base Notes:</b> ${p.notes?.base || 'Aged Amber, Sandalwood, Bourbon Vanilla'}</div>
        </div>
      </div>

      <div style="font-size:12px;color:var(--faint);line-height:1.5;margin-bottom:24px;padding:10px 14px;background:rgba(176,141,87,0.08);border-radius:8px">
        <b>Authenticity & Disclosure:</b> ${rangeDescription}
      </div>

      <button class="st-checkout-btn" type="button" id="st-modal-add" data-id="${p.id}">
        Add to Cart · ${formatBDT(p.price)}
      </button>
    `;

    backdrop.classList.add('open');

    document.getElementById('st-modal-add')?.addEventListener('click', () => {
      addToCart(p.id);
      backdrop.classList.remove('open');
    });
  }

  // Cart operations
  function addToCart(productId) {
    const state = getSharedState();
    if (!state) return;
    const p = state.products.find(x => x.id === productId);
    if (!p) return;

    const existing = cart.find(item => item.id === p.id);
    if (existing) {
      existing.qty++;
    } else {
      cart.push({
        id: p.id,
        name: p.name,
        price: p.price,
        format: p.format || '50ml Flacon',
        range: p.range || 'Perfume',
        qty: 1
      });
    }

    updateCartUI();
    showToast(`Added ${p.name} to cart`);
    openCart();
  }

  function updateCartUI() {
    const badge = document.getElementById('st-cart-badge');
    const itemsContainer = document.getElementById('st-cart-items');
    const subtotalEl = document.getElementById('st-subtotal');
    const feeEl = document.getElementById('st-delivery-fee');
    const grandTotalEl = document.getElementById('st-grand-total');
    const zoneSelect = document.getElementById('st-delivery-zone');

    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    if (badge) badge.textContent = totalQty;

    if (!itemsContainer) return;

    if (cart.length === 0) {
      itemsContainer.innerHTML = `
        <div style="text-align:center;padding:48px 16px;color:var(--muted)">
          <div style="font-size:36px;margin-bottom:12px">🪷</div>
          <p style="font-weight:600">Your fragrance cart is empty</p>
          <p style="font-size:12.5px">Select from our Inspired, Custom or Authentic ranges to begin.</p>
        </div>
      `;
      if (subtotalEl) subtotalEl.textContent = '৳0';
      if (grandTotalEl) grandTotalEl.textContent = '৳0';
      return;
    }

    const subtotal = cart.reduce((sum, item) => sum + item.qty * item.price, 0);
    const isInsideDhaka = !zoneSelect || zoneSelect.value === 'inside';
    // Free delivery over ৳5,000!
    const deliveryFee = subtotal >= 5000 ? 0 : isInsideDhaka ? 80 : 150;
    const grandTotal = subtotal + deliveryFee;

    itemsContainer.innerHTML = cart.map((item, idx) => `
      <div class="st-cart-item">
        <div style="width:48px;height:48px;border-radius:8px;background:var(--surface-2);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:22px">🪷</div>
        <div class="st-cart-item__info">
          <h4 class="st-cart-item__title">${item.name}</h4>
          <div class="st-cart-item__range">${item.range} · ${item.format}</div>
          <div class="st-cart-item__price">${formatBDT(item.price)}</div>
          <div class="st-cart-item__qty">
            <button class="st-qty-btn" type="button" data-dec="${idx}">-</button>
            <span style="font-size:13px;font-weight:600;min-width:18px;text-align:center">${item.qty}</span>
            <button class="st-qty-btn" type="button" data-inc="${idx}">+</button>
            <button class="st-qty-btn" style="margin-left:auto;color:var(--faint)" type="button" data-del="${idx}" aria-label="Remove item">🗑</button>
          </div>
        </div>
      </div>
    `).join('');

    if (subtotalEl) subtotalEl.textContent = formatBDT(subtotal);
    if (feeEl) feeEl.textContent = deliveryFee === 0 ? 'FREE (Over ৳5,000)' : formatBDT(deliveryFee);
    if (grandTotalEl) grandTotalEl.textContent = formatBDT(grandTotal);

    // Bind quantity adjustment buttons
    itemsContainer.querySelectorAll('[data-dec]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.dec, 10);
        if (cart[idx].qty > 1) {
          cart[idx].qty--;
        } else {
          cart.splice(idx, 1);
        }
        updateCartUI();
      });
    });

    itemsContainer.querySelectorAll('[data-inc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.inc, 10);
        cart[idx].qty++;
        updateCartUI();
      });
    });

    itemsContainer.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.del, 10);
        cart.splice(idx, 1);
        updateCartUI();
      });
    });
  }

  function openCart() {
    document.getElementById('st-cart-drawer')?.classList.add('open');
    document.getElementById('st-cart-backdrop')?.classList.add('open');
  }

  function closeCart() {
    document.getElementById('st-cart-drawer')?.classList.remove('open');
    document.getElementById('st-cart-backdrop')?.classList.remove('open');
  }

  function showToast(msg) {
    const toasts = document.getElementById('toasts');
    if (!toasts) return;
    const t = document.createElement('div');
    t.className = 'toast';
    t.style.cssText = 'background:var(--n-midnight-nile);color:var(--n-papyrus-ivory);border:1px solid var(--accent-gold);padding:10px 18px;border-radius:999px;font-size:13px;margin-bottom:8px;box-shadow:0 6px 20px rgba(0,0,0,0.3);';
    t.textContent = msg;
    toasts.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 300);
    }, 2800);
  }

  // Handle Checkout & Order Placement
  function placeStorefrontOrder() {
    if (cart.length === 0) {
      alert('Your cart is empty. Select a fragrance before checking out.');
      return;
    }

    const nameInput = document.getElementById('st-order-name');
    const phoneInput = document.getElementById('st-order-phone');
    const addrInput = document.getElementById('st-order-address');
    const zoneSelect = document.getElementById('st-delivery-zone');
    const paySelect = document.getElementById('st-payment-method');

    const customerName = nameInput?.value.trim() || 'Valued Nefertum Patron';
    const customerPhone = phoneInput?.value.trim() || '+880 1712-345678';
    const address = addrInput?.value.trim() || 'Gulshan-2, Dhaka, Bangladesh';
    const zone = zoneSelect?.value || 'inside';
    const payment = paySelect?.value || 'COD';

    const subtotal = cart.reduce((sum, item) => sum + item.qty * item.price, 0);
    const deliveryFee = subtotal >= 5000 ? 0 : zone === 'inside' ? 80 : 150;
    const grandTotal = subtotal + deliveryFee;

    const state = getSharedState();
    let orderId = '#10483';

    if (state && state.orders) {
      const topNum = state.orders.reduce((max, o) => {
        const n = parseInt(o.id.replace('#', ''), 10);
        return isNaN(n) ? max : Math.max(max, n);
      }, 10482);
      orderId = `#${topNum + 1}`;

      const newOrder = {
        id: orderId,
        customerId: 'c1',
        lines: cart.map(item => ({ productId: item.id, qty: item.qty, price: item.price })),
        shipping: deliveryFee,
        status: payment === 'COD' ? 'pending' : 'paid',
        channel: 'online',
        payment: payment === 'COD' ? 'Cash on Delivery (COD)' : `${payment} (Test Mode)`,
        placed: Date.now(),
        address: `${address} (Phone: ${customerPhone}, Recipient: ${customerName})`,
        customerName: customerName
      };

      state.orders.unshift(newOrder);

      // Add notification to admin notices
      if (state.notices) {
        state.notices.unshift({
          id: `n${Date.now()}`,
          ico: 'cart',
          text: `New order ${orderId} (${formatBDT(grandTotal)}) from ${customerName}`,
          at: Date.now(),
          unread: true,
          href: `#/orders/${orderId.slice(1)}`
        });
      }
    }

    closeCart();
    cart.length = 0;
    updateCartUI();

    // Show Confirmation Modal
    const modalBody = document.getElementById('st-modal-body');
    const backdrop = document.getElementById('st-modal-backdrop');
    if (modalBody && backdrop) {
      modalBody.innerHTML = `
        <div style="text-align:center;padding:20px 0">
          <div style="font-size:48px;margin-bottom:12px">🪷</div>
          <span class="st-hero__pre">Order Confirmed</span>
          <h2 style="font-family:var(--font-serif);font-size:26px;margin:0 0 8px">Thank you, ${customerName}</h2>
          <div style="font-size:14px;color:var(--accent-gold);margin-bottom:18px">Order Reference: <b>${orderId}</b></div>
          <p style="font-size:13.5px;color:var(--muted);line-height:1.6;max-width:440px;margin:0 auto 20px">
            Your Nefertum fragrance selection has been received and registered. Total: <b>${formatBDT(grandTotal)}</b> via <b>${payment === 'COD' ? 'Cash on Delivery' : payment}</b>.
            Our Dhaka concierge will dispatch via express courier to <i>${address}</i>.
          </p>
          <div style="display:flex;gap:12px;justify-content:center">
            <button class="st-checkout-btn" style="width:auto;padding:10px 24px" type="button" id="st-order-done">Return to Store</button>
            <button class="st-filter-btn" style="padding:10px 20px;border-color:var(--accent-gold)" type="button" id="st-order-view-admin">View in Admin Orders ↗</button>
          </div>
        </div>
      `;
      backdrop.classList.add('open');

      document.getElementById('st-order-done')?.addEventListener('click', () => {
        backdrop.classList.remove('open');
      });

      document.getElementById('st-order-view-admin')?.addEventListener('click', () => {
        backdrop.classList.remove('open');
        switchToAdmin('#/orders');
      });
    }
  }

  // Handle Atelier Consultation Form Submission
  function handleAtelierSubmission(e) {
    e.preventDefault();
    const form = e.target;
    const clientName = form.client_name.value.trim();
    const clientPhone = form.client_phone.value.trim();
    const clientEmail = form.client_email.value.trim();
    const clientCity = form.client_city.value.trim();
    const occasion = form.occasion.value;
    const notesPref = form.notes_pref.value.trim();

    const checkedFamilies = Array.from(form.querySelectorAll('input[name="family"]:checked')).map(cb => cb.value).join(', ');

    const state = getSharedState();
    if (state && state.boards && state.boards[0]) {
      // Add card to Atelier Workflow board's Enquiry column!
      const atelierBoard = state.boards[0];
      const enquiryCol = atelierBoard.cols[0];
      if (enquiryCol) {
        enquiryCol.cards.unshift({
          id: `k-at-${Date.now()}`,
          title: `Bespoke Consultation: ${clientName} (${occasion})`,
          tag: 'Atelier',
          av: 'NF',
          days: 14,
          files: 1,
          tasks: 4,
          done: 0,
          desc: `Client: ${clientName} (${clientCity}). Phone: ${clientPhone}, Email: ${clientEmail}. Preferred families: ${checkedFamilies}. Notes preference: ${notesPref}.`
        });
      }

      if (state.notices) {
        state.notices.unshift({
          id: `n-at-${Date.now()}`,
          ico: 'spark',
          text: `New Atelier brief received from ${clientName} (${occasion})`,
          at: Date.now(),
          unread: true,
          href: '#/workspace'
        });
      }
    }

    form.reset();
    showToast(`Atelier consultation brief received for ${clientName}!`);

    // Show Confirmation Modal
    const modalBody = document.getElementById('st-modal-body');
    const backdrop = document.getElementById('st-modal-backdrop');
    if (modalBody && backdrop) {
      modalBody.innerHTML = `
        <div style="text-align:center;padding:20px 0">
          <div style="font-size:48px;margin-bottom:12px">🪷</div>
          <span class="st-hero__pre">Brief Registered in Atelier Pipeline</span>
          <h2 style="font-family:var(--font-serif);font-size:24px;margin:0 0 8px">Consultation Booked: ${clientName}</h2>
          <p style="font-size:13.5px;color:var(--muted);line-height:1.6;max-width:440px;margin:0 auto 20px">
            Your scent brief has been dispatched to our Dhaka perfumer and entered into our active <b>Atelier Custom Perfume Workflow</b> board. Our concierge will contact you at <b>${clientPhone}</b> to schedule your iteration trial.
          </p>
          <button class="st-checkout-btn" style="width:auto;padding:10px 24px" type="button" id="st-atelier-done">Close</button>
        </div>
      `;
      backdrop.classList.add('open');
      document.getElementById('st-atelier-done')?.addEventListener('click', () => {
        backdrop.classList.remove('open');
      });
    }
  }

  // Switch between Storefront and Admin views
  function switchToStorefront() {
    const adminApp = document.querySelector('.app');
    const storefrontApp = document.getElementById('storefront-app');
    if (adminApp) adminApp.hidden = true;
    if (storefrontApp) storefrontApp.hidden = false;
    window.location.hash = '#/store';
    renderProductCards();
  }

  function switchToAdmin(targetHash = '#/dashboard') {
    const adminApp = document.querySelector('.app');
    const storefrontApp = document.getElementById('storefront-app');
    if (storefrontApp) storefrontApp.hidden = true;
    if (adminApp) adminApp.hidden = false;
    window.location.hash = targetHash;
  }

  function bindStorefrontEvents() {
    // Admin <-> Storefront Switchers
    document.getElementById('st-to-admin')?.addEventListener('click', () => switchToAdmin('#/dashboard'));
    document.getElementById('btn-visit-store')?.addEventListener('click', () => switchToStorefront());

    // Cart Drawer triggers
    document.getElementById('st-cart-trigger')?.addEventListener('click', openCart);
    document.getElementById('st-cart-close')?.addEventListener('click', closeCart);
    document.getElementById('st-cart-backdrop')?.addEventListener('click', closeCart);

    // Modal Close
    document.getElementById('st-modal-close')?.addEventListener('click', () => {
      document.getElementById('st-modal-backdrop')?.classList.remove('open');
    });

    // Delivery zone change
    document.getElementById('st-delivery-zone')?.addEventListener('change', updateCartUI);

    // Place order
    document.getElementById('st-btn-place-order')?.addEventListener('click', placeStorefrontOrder);

    // Atelier Form
    document.getElementById('st-atelier-form')?.addEventListener('submit', handleAtelierSubmission);

    // Interactive pills in Atelier form
    document.querySelectorAll('.st-form-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const cb = pill.querySelector('input');
        if (cb) {
          cb.checked = !cb.checked;
          pill.classList.toggle('selected', cb.checked);
        }
      });
    });

    // Range Filter Buttons in Catalog
    document.querySelectorAll('[data-filter-range]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-filter-range]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeRangeFilter = btn.dataset.filterRange;
        renderProductCards();
      });
    });

    // Range select buttons in Range cards
    document.querySelectorAll('[data-select-range]').forEach(btn => {
      btn.addEventListener('click', () => {
        const range = btn.dataset.selectRange;
        activeRangeFilter = range;
        document.querySelectorAll('[data-filter-range]').forEach(b => {
          b.classList.toggle('active', b.dataset.filterRange === range);
        });
        renderProductCards();
        document.getElementById('st-catalog')?.scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Family Filter Buttons
    document.querySelectorAll('[data-filter-family]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-filter-family]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeFamilyFilter = btn.dataset.filterFamily;
        renderProductCards();
      });
    });

    // Nav links
    document.querySelectorAll('[data-st-range]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const r = link.dataset.stRange;
        activeRangeFilter = r;
        document.querySelectorAll('[data-filter-range]').forEach(b => {
          b.classList.toggle('active', b.dataset.filterRange === r);
        });
        renderProductCards();
        document.getElementById('st-catalog')?.scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Delegated add-to-cart and view-details from product grid
    document.getElementById('st-products-grid')?.addEventListener('click', (e) => {
      const addBtn = e.target.closest('[data-add-id]');
      if (addBtn) {
        addToCart(addBtn.dataset.addId);
        return;
      }
      const viewBtn = e.target.closest('[data-view-id]');
      if (viewBtn) {
        showProductModal(viewBtn.dataset.viewId);
        return;
      }
    });
  }

  // Handle Hash routing for Storefront
  function handleHashChange() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#/store')) {
      switchToStorefront();
    } else {
      const adminApp = document.querySelector('.app');
      const storefrontApp = document.getElementById('storefront-app');
      if (storefrontApp && !storefrontApp.hidden && hash.startsWith('#/')) {
        storefrontApp.hidden = true;
        if (adminApp) adminApp.hidden = false;
      }
    }
  }

  window.addEventListener('hashchange', handleHashChange);

  // Initialize once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      renderStorefront();
      handleHashChange();
    });
  } else {
    renderStorefront();
    handleHashChange();
  }

  // Export helper for external callers
  window.nefertumStorefront = {
    renderStorefront,
    switchToStorefront,
    switchToAdmin,
    addToCart,
    openCart,
    closeCart
  };
})();
