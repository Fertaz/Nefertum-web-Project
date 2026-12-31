import { lt as $, W as notifyStore } from './index-CPU6Hf-a.js';
    window.$ = $;
    window.notifyStore = notifyStore;

    function normalizeStatusLocal(status) {
      if (window.__nefertumAdminApi?.normalizeOrderStatus) {
        return window.__nefertumAdminApi.normalizeOrderStatus(status);
      }
      const k = String(status || 'pending').trim().toLowerCase();
      if (k === 'confirmed' || k === 'macerating') return 'paid';
      if (k === 'dispatched') return 'shipped';
      if (k === 'refunded' || k === 'closed' || k === 'canceled') return 'cancelled';
      return ['pending', 'paid', 'packed', 'shipped', 'delivered', 'cancelled'].includes(k) ? k : 'pending';
    }

    function mapApiOrdersForStore(apiOrders) {
      return apiOrders.map(ord => {
        const pd = ord.paymentDetails || {};
        const status = normalizeStatusLocal(ord.status || 'pending');
        return {
          id: ord.orderId || ord.id,
          orderRef: ord.orderId || ord.id,
          customerId: ord.userId && ord.userId !== 'guest' ? ord.userId : (ord.phone || 'guest'),
          lines: (ord.items || []).map(i => ({ productId: i.id, name: i.name || i.id, qty: Number(i.qty || 1), price: Number(i.price || 0) })),
          shipping: Number(ord.deliveryCost || 0),
          discount: Number(ord.discount || ord.couponDiscount || 0),
          total: Number(ord.finalTotal || 0),
          status,
          channel: ord.channel || 'online',
          paymentMethod: ord.paymentMethod || 'cod',
          trxId: pd.trxId || '',
          senderPhone: pd.senderPhone || '',
          couponCode: ord.couponCode || null,
          giftWrap: Boolean(ord.giftWrap),
          giftNote: ord.giftNote || '',
          payment: ord.paymentMethod === 'cod'
            ? 'Cash on Delivery (COD)'
            : `${String(ord.paymentMethod || '').toUpperCase()}${pd.trxId ? ` · TrxID: ${pd.trxId}` : ''}`,
          placed: new Date(ord.placedAt || ord.createdAt || Date.now()).getTime() || Date.now(),
          address: `${ord.address || ''}${ord.city ? ', ' + ord.city : ''}`,
          city: ord.city || '',
          phone: ord.phone || '',
          customerName: ord.customerName || 'Atelier Patron'
        };
      });
    }

    function applyProductsToStore(prodData) {
      if (prodData?.ok && Array.isArray(prodData.products)) {
        window.$.products = prodData.products.map(item => ({
          id: item.id,
          sku: item.sku || item.id,
          name: item.name || item.rawName || item.id,
          brand: item.brand || 'Nefertum Atelier',
          range: item.range || 'curated',
          category: item.category || (item.range === 'expressions' ? 'Expressions' : item.range === 'atelier' ? 'Atelier' : 'Curated'),
          price: Number(item.sellPriceBdt ?? item.price ?? item.startingPrice ?? 0),
          cost: Number(item.costStorePriceBdt ?? item.costPrice100mlBdt ?? 0),
          stock: Number(item.stock ?? 0),
          reorderAt: Number(item.reorderAt ?? 5),
          sold30: Number(item.sold30 ?? 0),
          rating: Number(item.rating ?? 0),
          reviews: Number(item.reviews ?? 0),
          hue: item.range === 'atelier' ? 45 : (item.range === 'expressions' ? 215 : 165),
          status: item.status || 'active',
          desc: item.description || (item.brand ? `${item.brand} · ${item.concentration || 'Extrait de Parfum'}` : 'Handcrafted formulation'),
          format: item.size || (item.bottleSizeMl ? `${item.bottleSizeMl}ml Flacon` : '50ml Extrait'),
          family: item.family || 'Woody'
        }));
        window.notifyStore?.('products');
      }
    }

    function applyOrdersToStore(ordData) {
      const apiOrders = Array.isArray(ordData?.orders) ? ordData.orders : [];
      window.__nefertumRawOrders = apiOrders;
      window.$.orders = mapApiOrdersForStore(apiOrders);
      window.notifyStore?.('orders');
    }

    function applyCommissionsToStore(cmData) {
      const comms = Array.isArray(cmData?.commissions) ? cmData.commissions : [];
      window.__nefertumCommissions = comms;
      const cols = [
        { id: 'submitted', name: 'Submitted', cards: [] },
        { id: 'consulting', name: 'Consulting', cards: [] },
        { id: 'compounding', name: 'Compounding', cards: [] },
        { id: 'completed', name: 'Completed', cards: [] },
        { id: 'cancelled', name: 'Cancelled', cards: [] }
      ];
      const colMap = new Map(cols.map(c => [c.id, c]));
      for (const c of comms) {
        const st = String(c.status || 'submitted').toLowerCase();
        const target = colMap.get(st) || cols[0];
        target.cards.push({
          id: c.id,
          title: `${c.patronName || 'Patron'} — ${c.accordFamily || 'Signature Accord'}`,
          tag: c.occasion || 'Atelier',
          status: st,
          phone: c.phone || '',
          desc: c.notes || '',
          createdAt: c.createdAt
        });
      }
      window.$.boards = [{
        id: 'atelier-workflow',
        name: 'Atelier Custom Commissions',
        cols
      }];
      window.notifyStore?.('boards');
    }

    async function refreshProductsOnly() {
      if (!window.$ || !window.__adminAuthenticated) return;
      try {
        const prodRes = await fetch('/api/products');
        if (prodRes.ok) applyProductsToStore(await prodRes.json());
      } catch (_) {}
    }

    let ordersRefreshSeq = 0;

    async function refreshOrdersOnly() {
      if (!window.$ || !window.__adminAuthenticated) return;
      const seq = ++ordersRefreshSeq;
      try {
        const ordRes = await fetch('/api/orders');
        if (!ordRes.ok) return;
        const ordData = await ordRes.json();
        if (seq === ordersRefreshSeq && window.__adminAuthenticated) {
          applyOrdersToStore(ordData);
          window.loadLiveOrdersLedger?.(false);
        }
      } catch (_) {}
    }

    async function refreshCommissionsOnly() {
      if (!window.$ || !window.__adminAuthenticated) return;
      try {
        const cmRes = await fetch('/api/commissions');
        if (cmRes.ok && window.__adminAuthenticated) applyCommissionsToStore(await cmRes.json());
      } catch (_) {}
    }

    async function syncNefertumStore() {
  window.syncNefertumStore = syncNefertumStore;
  if (!window.$ || !window.__adminAuthenticated) return;
  if (window.__nefertumSyncPromise) {
    window.__nefertumSyncPending = true;
    return window.__nefertumSyncPromise;
  }
  const role = window.__adminRole || 'worker';
  const run = (async () => {
  try {
    do {
      window.__nefertumSyncPending = false;
      const changedKeys = [];
      const tasks = [
      // 1. Hydrate products from real /api/products (worker + admin)
      (async () => {
        try {
          const prodRes = await fetch('/api/products?slim=1');
          if (prodRes.ok) {
            const prodData = await prodRes.json();
            if (prodData.ok && Array.isArray(prodData.products)) {
              window.$.products = prodData.products.map(item => ({
                id: item.id,
                sku: item.sku || item.id,
                name: item.name || item.rawName || item.id,
                brand: item.brand || 'Nefertum Atelier',
                range: item.range || 'curated',
                category: item.category || (item.range === 'expressions' ? 'Expressions' : item.range === 'atelier' ? 'Atelier' : 'Curated'),
                price: Number(item.sellPriceBdt ?? item.price ?? item.startingPrice ?? 0),
                cost: Number(item.costStorePriceBdt ?? item.costPrice100mlBdt ?? 0),
                stock: Number(item.stock ?? 0),
                reorderAt: Number(item.reorderAt ?? 5),
                sold30: Number(item.sold30 ?? 0),
                rating: Number(item.rating ?? 0),
                reviews: Number(item.reviews ?? 0),
                hue: item.range === 'atelier' ? 45 : (item.range === 'expressions' ? 215 : 165),
                status: item.status || 'active',
                desc: item.description || (item.brand ? `${item.brand} · ${item.concentration || 'Extrait de Parfum'}` : 'Handcrafted formulation'),
                format: item.size || (item.bottleSizeMl ? `${item.bottleSizeMl}ml Flacon` : '50ml Extrait'),
                family: item.family || 'Woody'
              }));
              changedKeys.push('products');
            }
          }
        } catch (_) {}
      })(),
      // 2. Hydrate orders strictly from /api/orders (worker + admin)
      (async () => {
        try {
          const ordRes = await fetch('/api/orders');
          if (ordRes.ok) {
            const ordData = await ordRes.json();
            const apiOrders = Array.isArray(ordData.orders) ? ordData.orders : [];
            window.__nefertumRawOrders = apiOrders;
            window.$.orders = apiOrders.map(ord => {
              const pd = ord.paymentDetails || {};
              const status = normalizeStatusLocal(ord.status || 'pending');
              return {
                id: ord.orderId || ord.id,
                orderRef: ord.orderId || ord.id,
                customerId: ord.userId && ord.userId !== 'guest' ? ord.userId : (ord.phone || 'guest'),
                lines: (ord.items || []).map(i => ({ productId: i.id, name: i.name || i.id, qty: Number(i.qty || 1), price: Number(i.price || 0) })),
                shipping: Number(ord.deliveryCost || 0),
                discount: Number(ord.discount || ord.couponDiscount || 0),
                total: Number(ord.finalTotal || 0),
                status,
                channel: ord.channel || 'online',
                paymentMethod: ord.paymentMethod || 'cod',
                trxId: pd.trxId || '',
                senderPhone: pd.senderPhone || '',
                couponCode: ord.couponCode || null,
                giftWrap: Boolean(ord.giftWrap),
                giftNote: ord.giftNote || '',
                payment: ord.paymentMethod === 'cod'
                  ? 'Cash on Delivery (COD)'
                  : `${String(ord.paymentMethod || '').toUpperCase()}${pd.trxId ? ` · TrxID: ${pd.trxId}` : ''}`,
                placed: new Date(ord.placedAt || ord.createdAt || Date.now()).getTime() || Date.now(),
                address: `${ord.address || ''}${ord.city ? ', ' + ord.city : ''}`,
                city: ord.city || '',
                phone: ord.phone || '',
                customerName: ord.customerName || 'Atelier Patron'
              };
            });
            changedKeys.push('orders');
          }
        } catch (_) {}
      })(),
      // 3. Hydrate Atelier Commissions Kanban from /api/commissions (worker + admin)
      (async () => {
        try {
          const cmRes = await fetch('/api/commissions');
          if (cmRes.ok) {
            const cmData = await cmRes.json();
            const comms = Array.isArray(cmData.commissions) ? cmData.commissions : [];
            window.__nefertumCommissions = comms;
            window.__nefertumRawCommissions = comms;
            const cols = [
              { id: 'submitted', name: 'Submitted', cards: [] },
              { id: 'consulting', name: 'Consulting', cards: [] },
              { id: 'compounding', name: 'Compounding', cards: [] },
              { id: 'completed', name: 'Completed', cards: [] },
              { id: 'cancelled', name: 'Cancelled', cards: [] }
            ];
            const colMap = new Map(cols.map(c => [c.id, c]));
            for (const c of comms) {
              const st = String(c.status || 'submitted').toLowerCase();
              const target = colMap.get(st) || cols[0];
              target.cards.push({
                id: c.id,
                title: `${c.patronName || 'Patron'} — ${c.accordFamily || 'Signature Accord'}`,
                tag: c.occasion || 'Atelier',
                status: st,
                phone: c.phone || '',
                desc: c.notes || '',
                createdAt: c.createdAt
              });
            }
            window.$.boards = [{
              id: 'atelier-workflow',
              name: 'Atelier Custom Commissions',
              cols
            }];
            changedKeys.push('boards');
          }
        } catch (_) {}
      })()
    ];

    // 4. Admin-only datasets (strictly role-gated to avoid 403 for workers)
    if (role === 'admin') {
      const activeAdminRoute = (window.location.hash || '#/dashboard').replace(/^#/, '');
      if (activeAdminRoute.startsWith('/customers')) {
        tasks.push(
          (async () => {
            try {
              const cusRes = await fetch('/api/customers');
              if (cusRes.ok) {
                const cusData = await cusRes.json();
                if (Array.isArray(cusData.customers)) {
                  window.$.customers = cusData.customers;
                  window.__nefertumCustomersSyncedAt = Date.now();
                  changedKeys.push('customers');
                }
              }
            } catch (_) {}
          })()
        );
      }
      tasks.push(
        (async () => {
          try {
            const setRes = await fetch('/api/admin/settings');
            if (setRes.ok) {
              const setData = await setRes.json();
              if (setData.settings) {
                window.$.settings = { ...window.$.settings, ...setData.settings };
                changedKeys.push('settings');
              }
            }
          } catch (_) {}
        })()
      );
    }

      if (!window.__adminAuthenticated) break;
      await Promise.all(tasks);
      if (!window.__adminAuthenticated) break;
      window.__nefertumStoreSyncedAt = Date.now();
      // Emit all dirty keys in one synchronous tick so notifyStore() coalesces them into a single microtask flush
      for (const key of changedKeys) {
        window.notifyStore?.(key);
      }
    } while (window.__nefertumSyncPending && window.__adminAuthenticated);
  } catch (e) {
    console.warn('Nefertum sync error:', e);
  } finally {
    window.__nefertumSyncPending = false;
    window.__nefertumSyncPromise = null;
  }
  })();
  window.__nefertumSyncPromise = run;
  return run;
}

// Expose for post-authentication sync (called by applyRolePermissions)
window.syncNefertumStore = syncNefertumStore;
if (window.__adminAuthenticated) syncNefertumStore();

(function () {
      let currentUser = null;
      let bcClosed = false;
      const bcTimers = { sync: null, orders: null, threads: null, reviews: null, commissions: null, products: null };

      function clearBcTimers() {
        for (const k of Object.keys(bcTimers)) {
          if (bcTimers[k]) {
            clearTimeout(bcTimers[k]);
            bcTimers[k] = null;
          }
        }
      }

      function scheduleBcTask(key, fn, delayMs = 80) {
        if (bcTimers[key]) clearTimeout(bcTimers[key]);
        bcTimers[key] = setTimeout(() => {
          bcTimers[key] = null;
          if (!window.__adminAuthenticated || !currentUser || currentUser.role === 'customer') return;
          fn();
        }, delayMs);
      }

      function closeSyncChannel() {
        bcClosed = true;
        clearBcTimers();
        window.__nefertumSyncPending = false;
        if (window.__nefertumBroadcastChannel) {
          try { window.__nefertumBroadcastChannel.close(); } catch (_) {}
          window.__nefertumBroadcastChannel = null;
        }
      }

      function ensureSyncChannel() {
        if (typeof BroadcastChannel === 'undefined') return null;
        if (!window.__adminAuthenticated || !currentUser || currentUser.role === 'customer') return null;
        if (window.__nefertumBroadcastChannel && !bcClosed) return window.__nefertumBroadcastChannel;
        try {
          const bc = new BroadcastChannel('nefertum-sync');
          bcClosed = false;
          bc.onmessage = (evt) => {
            if (!window.__adminAuthenticated || !currentUser || currentUser.role === 'customer' || !evt?.data) return;
            switch (evt.data.type) {
              case 'NEW_CHAT_MESSAGE':
              case 'CHAT_MESSAGE':
                scheduleBcTask('threads', () => loadDashboardThreads(true));
                break;
              case 'NEW_ORDER':
                showAdminToast(`New storefront order received: ${evt.data.orderId || ''}`.trim());
                scheduleBcTask('orders', () => window.__nefertumRefreshOrdersOnly?.());
                break;
              case 'ORDER_UPDATED':
                scheduleBcTask('orders', () => window.__nefertumRefreshOrdersOnly?.());
                break;
              case 'NEW_REVIEW':
                scheduleBcTask('reviews', () => loadAdminReviews(currentUser));
                break;
              case 'NEW_ATELIER_BRIEF':
                scheduleBcTask('commissions', () => window.__nefertumRefreshCommissionsOnly?.());
                break;
              case 'PRODUCT_UPDATED':
              case 'STOCK_UPDATED':
                scheduleBcTask('products', () => window.__nefertumRefreshProductsOnly?.());
                break;
              case 'SYNC_ALL':
                scheduleBcTask('sync', () => window.syncNefertumStore?.());
                break;
              default:
                break;
            }
          };
          window.__nefertumBroadcastChannel = bc;
          return bc;
        } catch (_) {
          window.__nefertumBroadcastChannel = null;
          return null;
        }
      }

      if (!window.__nefertumBcLifecycleBound) {
        window.__nefertumBcLifecycleBound = true;
        window.addEventListener('pagehide', closeSyncChannel);
        window.addEventListener('beforeunload', closeSyncChannel);
        window.addEventListener('pageshow', (e) => {
          if (e.persisted && window.__adminAuthenticated && currentUser && currentUser.role !== 'customer') {
            bcClosed = false;
            ensureSyncChannel();
          }
        });
      }

      async function checkAuth() {
        try {
          const res = await fetch('/api/auth/me');
          if (res.ok) {
            const data = await res.json();
            currentUser = data.user;
            currentUser.role = data.role || data.user.role;
            window.__nefertumAuthUser = currentUser;
            applyRolePermissions(currentUser);
          } else {
            promptLogin();
          }
        } catch (e) {
          promptLogin();
        }
      }

      function escapeHtml(str) {
        if (str == null) return '';
        return String(str).replace(/[&<>"']/g, m => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        }[m]));
      }

      function showAdminToast(message, isError = false) {
        const host = document.getElementById('toasts');
        if (!host) return;
        const el = document.createElement('div');
        el.className = 'toast';
        el.style.cssText = isError
          ? 'background:#b1412a;color:#fbfaf6;padding:10px 16px;border-radius:999px;font-size:13px;font-weight:600;box-shadow:0 10px 28px rgba(13,27,42,0.26)'
          : 'background:#17140f;color:#f4f1ea;border:1px solid #c59b27;padding:10px 16px;border-radius:999px;font-size:13px;font-weight:600;box-shadow:0 10px 28px rgba(13,27,42,0.26)';
        el.textContent = message;
        host.appendChild(el);
        setTimeout(() => {
          el.style.opacity = '0';
          el.style.transition = 'opacity 0.25s ease';
          setTimeout(() => el.remove(), 260);
        }, 3200);
      }

      function promptLogin(msg) {
        const overlay = document.getElementById('admin-auth-overlay');
        const desc = document.getElementById('admin-auth-desc');
        if (overlay) {
          overlay.style.display = 'flex';
          if (msg) desc.textContent = msg;
        }
      }

      function applyRolePermissions(user) {
        const overlay = document.getElementById('admin-auth-overlay');
        if (overlay) overlay.style.display = 'none';

        const statusBar = document.getElementById('auth-status-bar');
        if (statusBar) {
          const roleClass = user.role === 'admin' ? 'role-badge--admin' : (user.role === 'worker' ? 'role-badge--worker' : 'role-badge--cust');
          const roleLabel = user.role === 'admin' ? 'Admin' : (user.role === 'worker' ? 'Worker' : 'Patron');
          statusBar.innerHTML = `
            <span class="role-badge ${roleClass}" title="${escapeHtml(user.name)}">${roleLabel}</span>
            <button id="admin-signout-btn" style="background:var(--surface);border:1px solid var(--line-2);padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;color:var(--text);white-space:nowrap">Sign Out</button>
          `;
          document.getElementById('admin-signout-btn')?.addEventListener('click', async () => {
            window.__adminAuthenticated = false;
            window.__adminRole = null;
            closeSyncChannel();
            hasLoadedThreadsOnce = false;
            lastThreadsSig = '';
            lastThreadsMetaEtag = '';
            await fetch('/api/auth/logout', { method: 'POST' });
            location.href = '/';
          });
        }

        if (user.role === 'customer') {
          // Strictly barred from admin views
          window.__adminAuthenticated = false;
          window.__adminRole = 'customer';
          closeSyncChannel();
          promptLogin('Access Restricted: You are signed in as a Customer. The Operations Dashboard requires Worker or Admin credentials.');
          return;
        }

        window.__adminAuthenticated = true;
        window.__adminRole = user.role;
        if (window.syncNefertumStore) window.syncNefertumStore();
        window.dispatchEvent(new CustomEvent('nefertum:admin-auth', { detail: { role: user.role } }));
        loadAdminStaffHeader(user);

        if (user.role === 'worker') {
          // Restrict to: Orders, Products (Stock), Messages (Customer chat)
          // Barred from: Settings, User management, Analytics, Automations, Dashboard
          const restrictedRoutes = ['dashboard', 'analytics', 'automations', 'customers', 'settings', 'email', 'integrations'];

          restrictedRoutes.forEach(route => {
            const tab = document.querySelector(`.tab[data-route="${route}"]`);
            if (tab) tab.style.display = 'none';
          });

          // Hide settings in dock and profile avatar
          const settingsDock = document.querySelector('.dock__btn[data-route="settings"]');
          if (settingsDock) settingsDock.style.display = 'none';
          const meLink = document.querySelector('.me');
          if (meLink) meLink.style.display = 'none';

          // Route worker to orders if on restricted page
          const currentHash = location.hash.replace(/^#\/?/, '').split('/')[0] || 'dashboard';
          if (restrictedRoutes.includes(currentHash) || currentHash === 'dashboard') {
            location.hash = '#/orders';
          }

          window.addEventListener('hashchange', () => {
            const h = location.hash.replace(/^#\/?/, '').split('/')[0];
            if (restrictedRoutes.includes(h)) {
              showAdminToast('Worker Access Restricted: Authorized for Orders, Stock, and Messages only.', true);
              location.hash = '#/orders';
            }
          });
        } else if (user.role === 'admin') {
          // Admin has full control of remaining dashboard
          // Inject user/worker management into Settings
          injectAdminUserManagement();
        }

        // Initialize Big Native Messages Sync for Worker and Admin
        initAtelierOperationsDock(user);
        loadDashboardThreads();
        initBigMessagesSync();
      }

      async function loadAdminStaffHeader(user) {
        const teamEl = document.getElementById('admin-team-stack');
        const meAv = document.querySelector('.me .av');
        if (meAv && user?.name) {
          const parts = String(user.name).trim().split(/\s+/).filter(Boolean);
          meAv.textContent = parts.length >= 2
            ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
            : String(parts[0] || 'NF').slice(0, 2).toUpperCase();
        }
        if (!teamEl) return;
        try {
          const res = await fetch('/api/admin/staff');
          if (!res.ok) return;
          const data = await res.json();
          const staff = Array.isArray(data.staff) ? data.staff : [];
          window.__nefertumStaff = staff;
          if (!staff.length) {
            teamEl.innerHTML = '';
            return;
          }
          const shown = staff.slice(0, 3);
          const extra = staff.length - shown.length;
          teamEl.setAttribute('aria-label', `Active staff: ${staff.length}`);
          teamEl.innerHTML = shown.map((m, idx) => {
            const hue = m.role === 'admin' ? 42 : (idx === 1 ? 215 : 165);
            return `<span class="av av--sm" style="--h:${hue}" title="${escapeHtml(m.name)} (${escapeHtml(m.role)})">${escapeHtml(m.initials || 'ST')}</span>`;
          }).join('') + (extra > 0 ? `<span class="av av--sm av--more">+${extra}</span>` : '');
        } catch (_) {}
      }

      let hasLoadedThreadsOnce = false;
      let lastThreadsSig = '';
      let lastThreadsMetaEtag = '';
      function resetThreadsPollState() {
        hasLoadedThreadsOnce = false;
        lastThreadsSig = '';
        lastThreadsMetaEtag = '';
      }
      let threadsInFlight = false;
      let threadsAbort = null;
      let pollBackoffMs = 15000;
      const POLL_BASE_MS = 15000;
      const POLL_MAX_MS = 120000;
      let pollTimeoutId = null;
      let scheduleNextPoll = () => {};


      const threadTsCache = new Map();

      async function loadDashboardThreads(force = false) {
        window.loadDashboardThreads = loadDashboardThreads;
        if (!currentUser || currentUser.role === 'customer') return false;
        if (!window.$) {
          setTimeout(() => loadDashboardThreads(force), 150);
          return false;
        }
        // In-flight guard: never stack overlapping /api/chat/threads requests on Slow 3G
        if (threadsInFlight) {
          if (!force) return false;
          try { threadsAbort?.abort(); } catch (_) {}
        }
        const ac = new AbortController();
        threadsAbort = ac;
        threadsInFlight = true;
        const timeoutId = setTimeout(() => {
          try { ac.abort(); } catch (_) {}
        }, 10000);
        try {
          let pendingMetaSig = null;
          let pendingMetaEtag = '';

          // Background polls check lightweight metadata with ETag/If-None-Match first
          if (!force && hasLoadedThreadsOnce) {
            const metaHeaders = lastThreadsMetaEtag ? { 'If-None-Match': lastThreadsMetaEtag } : undefined;
            const metaRes = await fetch('/api/chat/threads?metaOnly=1', {
              cache: 'no-store',
              headers: metaHeaders,
              signal: ac.signal
            });
            if (metaRes.status === 304) {
              pollBackoffMs = POLL_BASE_MS;
              return true;
            }
            if (metaRes.status === 401 || metaRes.status === 403) {
              resetThreadsPollState();
              return false;
            }
            if (!metaRes.ok) {
              pollBackoffMs = Math.min(POLL_MAX_MS, pollBackoffMs * 2);
              return false;
            }
            const metaData = await metaRes.json();
            const metaThreads = metaData.threads || [];
            const metaSig = metaThreads.map(t => `${t.customerId}:${t.latestTimestamp}:${t.unreadCount}:${t.messageCount}`).join('|');
            const metaEtag = metaRes.headers.get('ETag') || '';
            if (metaSig === lastThreadsSig) {
              if (metaEtag) lastThreadsMetaEtag = metaEtag;
              pollBackoffMs = POLL_BASE_MS;
              return true;
            }
            pendingMetaSig = metaSig;
            pendingMetaEtag = metaEtag;
          }

          const res = await fetch('/api/chat/threads', { signal: ac.signal });
          if (res.status === 401 || res.status === 403) {
            resetThreadsPollState();
            return false;
          }
          if (!res.ok) {
            pollBackoffMs = Math.min(POLL_MAX_MS, pollBackoffMs * 2);
            return false;
          }
          const data = await res.json();
          const threads = data.threads || [];
          pollBackoffMs = POLL_BASE_MS;

          // Compare signature to prevent unnecessary DOM re-renders and draft wiping
          let currentSig = '';
          for (let i = 0; i < threads.length; i++) {
            const t = threads[i];
            const mLen = t.messages ? t.messages.length : 0;
            if (i > 0) currentSig += '|';
            currentSig += `${t.customerId}:${t.latestTimestamp}:${t.unreadCount}:${mLen}`;
          }
          hasLoadedThreadsOnce = true;
          if (pendingMetaEtag && currentSig === pendingMetaSig) {
            lastThreadsMetaEtag = pendingMetaEtag;
          } else {
            lastThreadsMetaEtag = '';
          }
          if (!force && currentSig === lastThreadsSig) {
            return true;
          }
          lastThreadsSig = currentSig;

          const now = Date.now();
          const defaultJoined = now - 30 * 86400000;
          if (threadTsCache.size > 20000) threadTsCache.clear();
          const parseTs = (ts) => {
            if (typeof ts === 'number') return ts;
            if (!ts) return now;
            let parsed = threadTsCache.get(ts);
            if (parsed === undefined) {
              parsed = Date.parse(ts);
              if (Number.isNaN(parsed)) parsed = now;
              threadTsCache.set(ts, parsed);
            }
            return parsed;
          };

          const customers = window.$.customers;
          let customersById = null;
          let customersByEmail = null;
          if (customers) {
            customersById = new Map();
            customersByEmail = new Map();
            for (let i = 0; i < customers.length; i++) {
              const c = customers[i];
              if (!c) continue;
              if (c.id != null) customersById.set(c.id, c);
              if (c.email) customersByEmail.set(String(c.email).trim().toLowerCase(), c);
            }
          }

          const existingThreads = window.$.threads;
          let threadsById = null;
          let threadsByCustId = null;
          if (existingThreads) {
            threadsById = new Map();
            threadsByCustId = new Map();
            for (let i = 0; i < existingThreads.length; i++) {
              const t = existingThreads[i];
              if (!t) continue;
              if (t.id != null && !threadsById.has(t.id)) threadsById.set(t.id, t);
              if (t.customerId != null && !threadsByCustId.has(t.customerId)) threadsByCustId.set(t.customerId, t);
            }
          }

          // Build incoming threads in exact API order (most recent first), then append untouched existing threads.
          // Matches prior reverse().forEach(splice + unshift) order in O(threads + msgs + customers).
          const frontThreads = [];
          const movedSet = existingThreads ? new Set() : null;
          const seenIncoming = existingThreads ? new Set() : null;

          for (let i = 0; i < threads.length; i++) {
            const th = threads[i];
            const custId = th.customerId;

            if (customers) {
              if (!customersById.has(custId)) {
                const emailKey = th.customerEmail ? String(th.customerEmail).trim().toLowerCase() : '';
                const byEmail = emailKey && emailKey !== 'customer@nefertum.com.bd' ? customersByEmail.get(emailKey) : null;
                const cust = {
                  id: custId,
                  name: th.customerName || byEmail?.name || 'Valued Patron',
                  city: th.customerCity || byEmail?.city || 'Dhaka',
                  tags: ['vip'],
                  hue: 45,
                  channel: 'online',
                  note: 'Customer via Atelier Concierge',
                  email: th.customerEmail || byEmail?.email || 'customer@nefertum.com.bd',
                  phone: th.customerPhone || byEmail?.phone || '+880 1712-345678',
                  joined: defaultJoined
                };
                customers.push(cust);
                customersById.set(custId, cust);
                if (emailKey && !customersByEmail.has(emailKey)) customersByEmail.set(emailKey, cust);
              }
            }

            if (!existingThreads) continue;

            const threadId = 'th-' + custId;
            const srcMsgs = th.messages || [];
            const mappedMsgs = new Array(srcMsgs.length);
            let orderId = null;
            for (let j = 0; j < srcMsgs.length; j++) {
              const m = srcMsgs[j];
              if (orderId === null && m.orderId) orderId = m.orderId;
              mappedMsgs[j] = {
                id: m.id || `m-${j}`,
                from: m.senderRole === 'customer' ? 'them' : 'me',
                text: m.message,
                at: parseTs(m.timestamp),
                by: m.senderName || (m.senderRole === 'customer' ? th.customerName : 'Staff')
              };
            }

            const existing = threadsById.get(threadId) || threadsByCustId.get(custId);
            if (existing) {
              if (seenIncoming.has(existing)) continue;
              seenIncoming.add(existing);
              existing.msgs = mappedMsgs;
              existing.unread = th.unreadCount > 0;
              existing.subject = 'Order & Fragrance Concierge';
              existing._searchText = undefined;
              movedSet.add(existing);
              frontThreads.push(existing);
            } else {
              const created = {
                id: threadId,
                customerId: custId,
                channel: 'chat',
                subject: 'Order & Fragrance Concierge',
                unread: th.unreadCount > 0,
                done: false,
                starred: false,
                orderId,
                msgs: mappedMsgs
              };
              threadsById.set(threadId, created);
              if (custId != null) threadsByCustId.set(custId, created);
              seenIncoming.add(created);
              frontThreads.push(created);
            }
          }

          if (existingThreads) {
            const remaining = [];
            for (let i = 0; i < existingThreads.length; i++) {
              const t = existingThreads[i];
              if (!movedSet.has(t)) remaining.push(t);
            }
            window.$.threads = frontThreads.length ? frontThreads.concat(remaining) : remaining;
          }

          if (window.__refreshMessages) {
            window.__refreshMessages();
          }
          return true;
        } catch (e) {
          if (e?.name !== 'AbortError') {
            pollBackoffMs = Math.min(POLL_MAX_MS, pollBackoffMs * 2);
            console.warn('Failed to load dashboard threads:', e);
          } else if (threadsAbort === ac) {
            pollBackoffMs = Math.min(POLL_MAX_MS, pollBackoffMs * 2);
          }
          return false;
        } finally {
          clearTimeout(timeoutId);
          if (threadsAbort === ac) {
            threadsAbort = null;
            threadsInFlight = false;
          }
        }
      }

      function initBigMessagesSync() {
        // Staff reply callback triggered from native big Messages view composer
        window.__onStaffChatMessage = async (thread, text) => {
          if (!thread || !text || !currentUser) return;
          const custId = thread.customerId;
          try {
            const res = await fetch('/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                customerId: custId,
                message: text
              })
            });
            if (res.ok) {
              try {
                ensureSyncChannel()?.postMessage({ type: 'NEW_CHAT_MESSAGE', customerId: custId });
              } catch (e) {}
              loadDashboardThreads(true);
            }
          } catch (err) {
            console.warn('Network error dispatching staff reply:', err);
          }
        };

        // Single guarded BroadcastChannel('nefertum-sync') listener routed strictly by event type
        bcClosed = false;
        ensureSyncChannel();

        // Visibility-aware, backoff-guarded background sync polling + online recovery
        if (!window.__nefertumPollTimerInitialized) {
          window.__nefertumPollTimerInitialized = true;
          const stopPolling = () => {
            if (pollTimeoutId) {
              clearTimeout(pollTimeoutId);
              pollTimeoutId = null;
            }
          };
          scheduleNextPoll = () => {
            stopPolling();
            if (document.hidden || document.visibilityState !== 'visible' || !currentUser || currentUser.role === 'customer') return;
            pollTimeoutId = setTimeout(async () => {
              pollTimeoutId = null;
              if (!document.hidden && document.visibilityState === 'visible' && currentUser && currentUser.role !== 'customer') {
                await loadDashboardThreads(false);
                scheduleNextPoll();
              }
            }, pollBackoffMs);
          };
          document.addEventListener('visibilitychange', () => {
            if (!document.hidden && document.visibilityState === 'visible') {
              pollBackoffMs = POLL_BASE_MS;
              scheduleNextPoll();
            } else {
              stopPolling();
            }
          });
          window.addEventListener('online', () => {
            if (!document.hidden && document.visibilityState === 'visible' && currentUser && currentUser.role !== 'customer') {
              pollBackoffMs = POLL_BASE_MS;
              loadDashboardThreads(false).finally(() => scheduleNextPoll());
            }
          });
          scheduleNextPoll();
        }
      }

      function injectAdminUserManagement() {
        const tryMount = () => {
          const teamPanel = document.getElementById('set-panel-team');
          if (teamPanel && !document.getElementById('admin-role-manager')) {
            const managerDiv = document.createElement('section');
            managerDiv.id = 'admin-role-manager';
            managerDiv.className = 'card set-sec';
            managerDiv.style.marginTop = '24px';
            managerDiv.innerHTML = `
              <header class="set-sec__head set-sec__head--row">
                <div>
                  <h2>Worker & Customer Role Assignment</h2>
                  <p class="card__sub">Assign or revoke Worker access to the operations panel.</p>
                </div>
                <button class="btn btn--sm" id="btn-refresh-users" type="button">↻ Refresh Users</button>
              </header>
              <div id="admin-users-list" style="margin-top:12px">Loading accounts...</div>
            `;
            teamPanel.appendChild(managerDiv);

            document.getElementById('btn-refresh-users')?.addEventListener('click', loadAdminUsers);
            loadAdminUsers();
            return true;
          }
          return false;
        };
        if (!tryMount()) {
          window.addEventListener('hashchange', () => {
            if (location.hash.startsWith('#/settings')) {
              setTimeout(tryMount, 120);
              setTimeout(tryMount, 450);
            }
          });
        }
      }

      const USERS_PAGE_SIZE = 25;
      let cachedAdminUsers = [];
      let adminUsersPage = 0;

      function renderAdminUsersPage() {
        const listEl = document.getElementById('admin-users-list');
        if (!listEl) return;
        if (!cachedAdminUsers.length) {
          listEl.innerHTML = '<p class="ops-muted" style="margin:0;font-size:13px">No user accounts found.</p>';
          return;
        }
        const totalPages = Math.max(1, Math.ceil(cachedAdminUsers.length / USERS_PAGE_SIZE));
        if (adminUsersPage >= totalPages) adminUsersPage = Math.max(0, totalPages - 1);
        const start = adminUsersPage * USERS_PAGE_SIZE;
        const pageUsers = cachedAdminUsers.slice(start, start + USERS_PAGE_SIZE);

        let html = '<div style="display:flex;flex-direction:column;gap:8px">';
        pageUsers.forEach(u => {
          const isAdmin = u.role === 'admin';
          html += `
            <div class="admin-user-row">
              <div>
                <strong>${escapeHtml(u.name)}</strong> <span class="ops-muted" style="font-size:12px">(${escapeHtml(u.email)})</span>
                <div style="font-size:12px;margin-top:2px">Phone: ${escapeHtml(u.phone || 'N/A')} · Current Role: <b>${escapeHtml(u.role ? u.role.toUpperCase() : '')}</b></div>
              </div>
              <div>
                ${isAdmin ? '<span class="role-badge role-badge--admin">Admin</span>' : `
                  <select data-user-id="${escapeHtml(u.id)}" class="role-select">
                    <option value="customer" ${u.role === 'customer' ? 'selected' : ''}>Customer</option>
                    <option value="worker" ${u.role === 'worker' ? 'selected' : ''}>Worker</option>
                  </select>
                `}
              </div>
            </div>
          `;
        });
        html += '</div>';
        if (cachedAdminUsers.length > USERS_PAGE_SIZE) {
          html += `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);flex-wrap:wrap">
              <span class="ops-muted" style="font-size:12px">Showing ${start + 1}–${Math.min(cachedAdminUsers.length, start + pageUsers.length)} of ${cachedAdminUsers.length} accounts</span>
              <div style="display:flex;align-items:center;gap:8px">
                <button type="button" class="ops-btn ops-btn--ghost" data-users-prev ${adminUsersPage <= 0 ? 'disabled' : ''}>Prev</button>
                <span class="ops-muted" style="font-size:12px">Page ${adminUsersPage + 1} / ${totalPages}</span>
                <button type="button" class="ops-btn ops-btn--ghost" data-users-next ${adminUsersPage >= totalPages - 1 ? 'disabled' : ''}>Next</button>
              </div>
            </div>
          `;
        }
        listEl.innerHTML = html;

        if (!listEl.dataset.delegated) {
          listEl.dataset.delegated = '1';
          listEl.addEventListener('click', (e) => {
            if (e.target.closest('[data-users-prev]') && adminUsersPage > 0) {
              adminUsersPage -= 1;
              renderAdminUsersPage();
            } else if (e.target.closest('[data-users-next]')) {
              const tp = Math.max(1, Math.ceil(cachedAdminUsers.length / USERS_PAGE_SIZE));
              if (adminUsersPage < tp - 1) {
                adminUsersPage += 1;
                renderAdminUsersPage();
              }
            }
          });
          listEl.addEventListener('change', async (e) => {
            const sel = e.target.closest('.role-select');
            if (!sel) return;
            const uid = sel.dataset.userId;
            const newRole = sel.value;
            sel.disabled = true;
            try {
              const r = await fetch(`/api/admin/users/${uid}/role`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: newRole })
              });
              if (r.ok) {
                showAdminToast(`Role updated to ${newRole.toUpperCase()}`);
                await loadAdminUsers();
              } else {
                const errData = await r.json().catch(() => ({}));
                showAdminToast(`Error: ${errData.error || 'Failed to update role'}`, true);
                await loadAdminUsers();
              }
            } catch (err) {
              showAdminToast('Network error updating role', true);
            } finally {
              if (sel.isConnected) sel.disabled = false;
            }
          });
        }
      }

      async function loadAdminUsers() {
        const listEl = document.getElementById('admin-users-list');
        if (!listEl) return;
        try {
          const res = await fetch('/api/admin/users');
          if (!res.ok) throw new Error('Failed to fetch user directory');
          const data = await res.json();
          cachedAdminUsers = Array.isArray(data.users) ? data.users : [];
          renderAdminUsersPage();
        } catch (err) {
          listEl.innerHTML = `<span class="ops-error">Error loading users: ${escapeHtml(err.message)}</span>`;
        }
      }

      let opsBound = false;
      function updateOpsDockVisibility(initialInit = false) {
        const dock = document.getElementById('atelier-ops-dock');
        if (!dock || !currentUser || currentUser.role === 'customer') {
          if (dock) dock.hidden = true;
          return false;
        }
        const route = location.hash.replace(/^#\/?/, '').split('/')[0] || 'dashboard';
        const show = ['dashboard', 'orders', 'settings'].includes(route);
        const wasHidden = dock.hidden;
        dock.hidden = !show;
        if (!show) {
          const oList = document.getElementById('admin-live-orders-list');
          const cList = document.getElementById('admin-coupons-list');
          const rList = document.getElementById('admin-reviews-list');
          if (oList) oList.innerHTML = '';
          if (cList) cList.innerHTML = '';
          if (rList) rList.innerHTML = '';
          return false;
        }
        if (wasHidden && !initialInit) {
          loadLiveOrdersLedger(false);
          if (currentUser.role === 'admin') loadAdminCoupons();
          loadAdminReviews(currentUser);
          return true;
        }
        return false;
      }

      function initAtelierOperationsDock(user) {
        const dock = document.getElementById('atelier-ops-dock');
        const couponCard = document.getElementById('admin-coupon-manager');
        if (!dock) return;

        if (couponCard) {
          couponCard.hidden = user.role !== 'admin';
        }
        updateOpsDockVisibility(true);

        if (!opsBound) {
          opsBound = true;
          window.addEventListener('hashchange', () => updateOpsDockVisibility(false));
          document.getElementById('btn-refresh-live-orders')?.addEventListener('click', () => loadLiveOrdersLedger(true));
          document.getElementById('btn-refresh-coupons')?.addEventListener('click', () => loadAdminCoupons());
          document.getElementById('btn-refresh-reviews')?.addEventListener('click', () => loadAdminReviews(currentUser));

          document.getElementById('admin-coupon-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const code = document.getElementById('coupon-form-code').value.trim().toUpperCase();
            const type = document.getElementById('coupon-form-type').value;
            const value = Number(document.getElementById('coupon-form-value').value);
            const minSubtotal = Number(document.getElementById('coupon-form-min').value || 0);
            const maxRaw = document.getElementById('coupon-form-max').value.trim();
            const maxDiscount = maxRaw ? Number(maxRaw) : null;
            const label = document.getElementById('coupon-form-label').value.trim();

            const fb = document.getElementById('admin-coupon-feedback');
            try {
              const res = await fetch('/api/admin/coupons', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, type, value, minSubtotal, maxDiscount, label, active: true })
              });
              const data = await res.json();
              if (!res.ok) {
                const msg = data.error || 'Failed to save coupon';
                if (fb) {
                  fb.style.color = 'var(--down)';
                  fb.textContent = msg;
                }
                showAdminToast(msg, true);
                return;
              }
              if (fb) fb.textContent = '';
              document.getElementById('admin-coupon-form').reset();
              document.getElementById('coupon-form-min').value = '3499';
              showAdminToast(`Coupon ${code} saved.`);
              loadAdminCoupons({ focusCode: code });
            } catch (err) {
              if (fb) {
                fb.style.color = 'var(--down)';
                fb.textContent = 'Network error saving coupon';
              }
              showAdminToast('Network error saving coupon', true);
            }
          });
        }

        loadLiveOrdersLedger(false);
        if (user.role === 'admin') {
          loadAdminCoupons();
        }
        loadAdminReviews(user);
      }

      async function loadLiveOrdersLedger(force = false) {
        window.loadLiveOrdersLedger = loadLiveOrdersLedger;
        const listEl = document.getElementById('admin-live-orders-list');
        if (!listEl) return;
        try {
          let orders = null;
          if (!force) {
            if (window.__nefertumSyncPromise) {
              try { await window.__nefertumSyncPromise; } catch (_) {}
            }
            if (Array.isArray(window.__nefertumRawOrders)) {
              orders = window.__nefertumRawOrders;
            }
          }
          if (!orders) {
            const res = await fetch('/api/orders?limit=25');
            if (!res.ok) throw new Error('Unable to load orders');
            const data = await res.json();
            orders = Array.isArray(data.orders) ? data.orders : [];
          }
          if (!orders.length) {
            listEl.innerHTML = '<p class="ops-muted" style="margin:0;font-size:13px">No storefront orders recorded yet. New patron orders appear here immediately with printable invoices.</p>';
            return;
          }
          let html = '<div style="overflow-x:auto"><table class="table"><thead><tr><th>Order Ref</th><th>Patron &amp; Dispatch</th><th>Payment &amp; TrxID</th><th>Promotions &amp; Gift</th><th>Status</th><th class="num">Total (৳)</th><th>Invoice</th></tr></thead><tbody>';
          orders.slice(0, 25).forEach(ord => {
            const pd = ord.paymentDetails || {};
            const payBadge = ord.paymentMethod === 'cod'
              ? '<span class="ops-pill">COD</span>'
              : `<span class="ops-pill ops-pill--navy">${escapeHtml((ord.paymentMethod || '').toUpperCase())}${pd.trxId ? ' · ' + escapeHtml(pd.trxId) : ' · PENDING TRX'}</span>`;
            const promoAmt = Number(ord.couponDiscount ?? ord.discountAmount ?? 0);
            const promoHtml = ord.couponCode
              ? `<span class="ops-pill ops-pill--gold">${escapeHtml(ord.couponCode)} (-৳${promoAmt.toLocaleString('en-BD')})</span>`
              : '<span class="ops-muted" style="font-size:12px">—</span>';
            const giftHtml = ord.giftWrap
              ? `<div class="ops-accent" style="margin-top:4px;font-size:11px;font-weight:600">Gift Wrap (৳0)${ord.giftNote ? ': “' + escapeHtml(ord.giftNote) + '”' : ''}</div>`
              : '';
            const invoiceUrl = `/api/orders/${encodeURIComponent(ord.orderId)}/invoice`;
            const statusVal = window.__nefertumAdminApi?.normalizeOrderStatus
              ? window.__nefertumAdminApi.normalizeOrderStatus(ord.status || 'pending')
              : (ord.status || 'pending');
            html += `
              <tr data-order-row="${escapeHtml(ord.orderId)}">
                <td><strong class="tabular">${escapeHtml(ord.orderId)}</strong><div class="ops-muted" style="font-size:11px">${escapeHtml(statusVal.toUpperCase())}</div></td>
                <td><strong>${escapeHtml(ord.customerName)}</strong><div class="ops-muted" style="font-size:12px">${escapeHtml(ord.phone)} · ${escapeHtml(ord.city)}</div></td>
                <td>${payBadge}${pd.senderPhone ? `<div class="ops-muted" style="font-size:11px;margin-top:2px">Sender: ${escapeHtml(pd.senderPhone)}</div>` : ''}</td>
                <td>${promoHtml}${giftHtml}</td>
                <td>
                  <select class="ops-status-select" data-order-id="${escapeHtml(ord.orderId)}" aria-label="Order status for ${escapeHtml(ord.orderId)}">
                    <option value="pending" ${statusVal === 'pending' ? 'selected' : ''}>Pending</option>
                    <option value="paid" ${statusVal === 'paid' ? 'selected' : ''}>Paid</option>
                    <option value="packed" ${statusVal === 'packed' ? 'selected' : ''}>Packed</option>
                    <option value="shipped" ${statusVal === 'shipped' ? 'selected' : ''}>Shipped</option>
                    <option value="delivered" ${statusVal === 'delivered' ? 'selected' : ''}>Delivered</option>
                    <option value="cancelled" ${statusVal === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                  </select>
                </td>
                <td class="num"><strong>৳${Number(ord.finalTotal || 0).toLocaleString('en-BD')}</strong></td>
                <td><a class="ops-invoice-link" href="${invoiceUrl}" target="_blank" rel="noopener">Invoice ↗</a></td>
              </tr>
            `;
          });
          html += '</tbody></table></div>';
          listEl.innerHTML = html;

          if (!listEl.dataset.delegated) {
            listEl.dataset.delegated = '1';
            listEl.addEventListener('change', async (e) => {
              const sel = e.target.closest('.ops-status-select');
              if (!sel) return;
              const oid = sel.dataset.orderId;
              const nextStatus = sel.value;
              sel.disabled = true;
              try {
                const resp = await fetch(`/api/orders/${encodeURIComponent(oid)}/status`, {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ status: nextStatus })
                });
                const out = await resp.json().catch(() => ({}));
                if (resp.ok) {
                  showAdminToast(`Order ${oid} marked ${nextStatus.toUpperCase()}.`);
                  await window.__nefertumRefreshOrdersOnly?.();
                } else {
                  showAdminToast(out.error || 'Failed to update status', true);
                  await loadLiveOrdersLedger(true);
                }
              } catch (err) {
                showAdminToast('Network error updating order status', true);
              } finally {
                if (sel.isConnected) sel.disabled = false;
              }
            });
          }
        } catch (err) {
          listEl.innerHTML = `<span class="ops-error">Error loading storefront orders: ${escapeHtml(err.message)}</span>`;
        }
      }

      const COUPONS_PAGE_SIZE = 25;
      let cachedAdminCoupons = [];
      let adminCouponsPage = 0;

      function renderAdminCouponsPage() {
        const listEl = document.getElementById('admin-coupons-list');
        if (!listEl) return;
        if (!cachedAdminCoupons.length) {
          listEl.innerHTML = '<p class="ops-muted" style="margin:0;font-size:13px">No coupons configured.</p>';
          return;
        }
        const totalPages = Math.max(1, Math.ceil(cachedAdminCoupons.length / COUPONS_PAGE_SIZE));
        if (adminCouponsPage >= totalPages) adminCouponsPage = Math.max(0, totalPages - 1);
        if (adminCouponsPage < 0) adminCouponsPage = 0;
        const start = adminCouponsPage * COUPONS_PAGE_SIZE;
        const pageCoupons = cachedAdminCoupons.slice(start, start + COUPONS_PAGE_SIZE);

        let html = '<div style="overflow-x:auto"><table class="table"><thead><tr><th>Code</th><th>Privilege</th><th class="num">Min Order</th><th>Status</th><th>Actions</th></tr></thead><tbody>';
        pageCoupons.forEach(c => {
          const valLabel = c.type === 'percent' ? `${c.value}% OFF` : `৳${Number(c.value).toLocaleString('en-BD')} OFF`;
          const capLabel = c.maxDiscount ? ` (cap ৳${Number(c.maxDiscount).toLocaleString('en-BD')})` : '';
          html += `
            <tr data-coupon-row="${escapeHtml(c.code)}">
              <td><span class="ops-pill ops-pill--gold">${escapeHtml(c.code)}</span></td>
              <td><strong>${escapeHtml(valLabel)}${escapeHtml(capLabel)}</strong><div class="ops-muted" style="font-size:12px">${escapeHtml(c.label || '')}</div></td>
              <td class="num">৳${Number(c.minSubtotal || 0).toLocaleString('en-BD')}</td>
              <td><span class="ops-pill">${c.active ? 'ACTIVE' : 'PAUSED'}</span></td>
              <td style="display:flex;gap:6px">
                <button type="button" class="ops-btn ops-btn--ghost btn-toggle-coupon" data-code="${escapeHtml(c.code)}" data-next-active="${c.active ? 'false' : 'true'}" data-type="${escapeHtml(c.type)}" data-value="${escapeHtml(c.value)}" data-min="${escapeHtml(c.minSubtotal || 0)}" data-max="${escapeHtml(c.maxDiscount || '')}" data-label="${escapeHtml(c.label || '')}">${c.active ? 'Pause' : 'Activate'}</button>
                <button type="button" class="ops-btn ops-btn--danger btn-delete-coupon" data-code="${escapeHtml(c.code)}">Delete</button>
              </td>
            </tr>
          `;
        });
        html += '</tbody></table></div>';
        if (cachedAdminCoupons.length > COUPONS_PAGE_SIZE) {
          html += `
            <div data-coupons-pager role="navigation" aria-label="Coupons pagination" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);flex-wrap:wrap">
              <span class="ops-muted" style="font-size:12px">Showing ${start + 1}–${Math.min(cachedAdminCoupons.length, start + pageCoupons.length)} of ${cachedAdminCoupons.length} coupons</span>
              <div style="display:flex;align-items:center;gap:8px">
                <button type="button" class="ops-btn ops-btn--ghost" data-coupons-prev ${adminCouponsPage <= 0 ? 'disabled' : ''}>Prev</button>
                <span class="ops-muted" style="font-size:12px">Page ${adminCouponsPage + 1} / ${totalPages}</span>
                <button type="button" class="ops-btn ops-btn--ghost" data-coupons-next ${adminCouponsPage >= totalPages - 1 ? 'disabled' : ''}>Next</button>
              </div>
            </div>
          `;
        }
        listEl.innerHTML = html;

        if (!listEl.dataset.delegated) {
          listEl.dataset.delegated = '1';
          listEl.addEventListener('click', async (e) => {
            if (e.target.closest('[data-coupons-prev]')) {
              if (adminCouponsPage > 0) {
                adminCouponsPage -= 1;
                renderAdminCouponsPage();
              }
              return;
            }
            if (e.target.closest('[data-coupons-next]')) {
              const tp = Math.max(1, Math.ceil(cachedAdminCoupons.length / COUPONS_PAGE_SIZE));
              if (adminCouponsPage < tp - 1) {
                adminCouponsPage += 1;
                renderAdminCouponsPage();
              }
              return;
            }

            const toggleBtn = e.target.closest('.btn-toggle-coupon');
            if (toggleBtn) {
              const maxStr = toggleBtn.dataset.max;
              const fb = document.getElementById('admin-coupon-feedback');
              toggleBtn.disabled = true;
              try {
                const resp = await fetch('/api/admin/coupons', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    code: toggleBtn.dataset.code,
                    type: toggleBtn.dataset.type,
                    value: Number(toggleBtn.dataset.value),
                    minSubtotal: Number(toggleBtn.dataset.min || 0),
                    maxDiscount: maxStr ? Number(maxStr) : null,
                    label: toggleBtn.dataset.label,
                    active: toggleBtn.dataset.nextActive === 'true'
                  })
                });
                const out = await resp.json().catch(() => ({}));
                if (!resp.ok) {
                  const msg = out.error || 'Failed to update coupon status.';
                  if (fb) {
                    fb.style.color = 'var(--down)';
                    fb.textContent = msg;
                  }
                  showAdminToast(msg, true);
                } else if (fb) {
                  fb.textContent = '';
                }
                await loadAdminCoupons();
              } catch (_) {
                const msg = 'Network error updating coupon status.';
                if (fb) {
                  fb.style.color = 'var(--down)';
                  fb.textContent = msg;
                }
                showAdminToast(msg, true);
              } finally {
                if (toggleBtn.isConnected) toggleBtn.disabled = false;
              }
              return;
            }

            const delBtn = e.target.closest('.btn-delete-coupon');
            if (delBtn) {
              const fb = document.getElementById('admin-coupon-feedback');
              delBtn.disabled = true;
              try {
                const resp = await fetch(`/api/admin/coupons/${encodeURIComponent(delBtn.dataset.code)}`, { method: 'DELETE' });
                const out = await resp.json().catch(() => ({}));
                if (!resp.ok) {
                  const msg = out.error || 'Failed to delete coupon.';
                  if (fb) {
                    fb.style.color = 'var(--down)';
                    fb.textContent = msg;
                  }
                  showAdminToast(msg, true);
                } else if (fb) {
                  fb.textContent = '';
                }
                await loadAdminCoupons();
              } catch (_) {
                const msg = 'Network error deleting coupon.';
                if (fb) {
                  fb.style.color = 'var(--down)';
                  fb.textContent = msg;
                }
                showAdminToast(msg, true);
              } finally {
                if (delBtn.isConnected) delBtn.disabled = false;
              }
            }
          });
        }
      }

      async function loadAdminCoupons(opts) {
        const listEl = document.getElementById('admin-coupons-list');
        if (!listEl) return;
        try {
          const res = await fetch('/api/admin/coupons');
          if (!res.ok) throw new Error('Unable to load coupons');
          const data = await res.json();
          cachedAdminCoupons = Array.isArray(data.coupons) ? data.coupons : [];
          const focusCode = opts && typeof opts.focusCode === 'string' ? opts.focusCode.trim().toUpperCase() : '';
          if (focusCode) {
            const idx = cachedAdminCoupons.findIndex(c => String(c.code || '').toUpperCase() === focusCode);
            if (idx >= 0) adminCouponsPage = Math.floor(idx / COUPONS_PAGE_SIZE);
          }
          renderAdminCouponsPage();
        } catch (err) {
          listEl.innerHTML = `<span class="ops-error">Error loading coupons: ${escapeHtml(err.message)}</span>`;
        }
      }

      async function loadAdminReviews(user) {
        const listEl = document.getElementById('admin-reviews-list');
        if (!listEl) return;
        try {
          const res = await fetch('/api/admin/reviews?limit=20');
          if (!res.ok) throw new Error('Unable to load reviews');
          const data = await res.json();
          const reviews = data.reviews || [];
          if (!reviews.length) {
            listEl.innerHTML = '<p class="ops-muted" style="margin:0;font-size:13px">No patron reviews submitted yet.</p>';
            return;
          }
          const isAdmin = user && user.role === 'admin';
          const starSvg = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="vertical-align:-1px"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z"/></svg>';
          let html = '<div style="overflow-x:auto"><table class="table"><thead><tr><th>SKU</th><th>Patron</th><th>Rating</th><th>Impression</th>' + (isAdmin ? '<th>Action</th>' : '') + '</tr></thead><tbody>';
          reviews.slice(0, 20).forEach(rv => {
            const ratingNum = Math.max(1, Math.min(5, Number(rv.rating) || 5));
            const stars = starSvg.repeat(ratingNum);
            html += `
              <tr data-review-row="${escapeHtml(rv.id)}">
                <td><span class="ops-pill">${escapeHtml(rv.productId)}</span><div class="ops-muted" style="font-size:11px;margin-top:2px">${escapeHtml(rv.formatPurchased || '')}</div></td>
                <td><strong>${escapeHtml(rv.customerName)}</strong> · <span class="ops-muted" style="font-size:12px">${escapeHtml(rv.city || 'Dhaka')}</span>${rv.verifiedPurchase ? '<div class="ops-accent" style="font-size:11px;font-weight:600">Verified Patron</div>' : ''}</td>
                <td class="ops-accent" style="font-weight:700;white-space:nowrap" aria-label="${ratingNum} out of 5 stars">${stars} <span class="tabular" style="font-size:11px">${ratingNum}/5</span></td>
                <td>${rv.title ? `<strong>${escapeHtml(rv.title)}</strong> — ` : ''}${escapeHtml(rv.comment)}</td>
                ${isAdmin ? `<td><button type="button" class="ops-btn ops-btn--danger btn-delete-review" data-id="${escapeHtml(rv.id)}">Remove</button></td>` : ''}
              </tr>
            `;
          });
          html += '</tbody></table></div>';
          listEl.innerHTML = html;

          if (!listEl.dataset.delegated) {
            listEl.dataset.delegated = '1';
            listEl.addEventListener('click', async (e) => {
              const btn = e.target.closest('.btn-delete-review');
              if (!btn || !currentUser || currentUser.role !== 'admin') return;
              btn.disabled = true;
              try {
                const resp = await fetch(`/api/admin/reviews/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
                if (resp.ok) {
                  showAdminToast('Review removed.');
                  await loadAdminReviews(currentUser);
                } else {
                  const out = await resp.json().catch(() => ({}));
                  showAdminToast(out.error || 'Failed to remove review.', true);
                }
              } catch (_) {
                showAdminToast('Network error removing review.', true);
              } finally {
                if (btn.isConnected) btn.disabled = false;
              }
            });
          }
        } catch (err) {
          listEl.innerHTML = `<span class="ops-error">Error loading reviews: ${escapeHtml(err.message)}</span>`;
        }
      }

      // Login form handler
      document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('admin-login-email').value.trim();
        const password = document.getElementById('admin-login-pass').value;
        const errEl = document.getElementById('admin-auth-error');

        try {
          const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (res.ok) {
            currentUser = data.user;
            currentUser.role = data.user.role;
            if (currentUser.role === 'customer') {
              errEl.textContent = 'Access Restricted: You are signed in as a Customer. The Operations Dashboard requires Worker or Admin credentials.';
              errEl.style.display = 'block';
              return;
            }
            errEl.style.display = 'none';
            resetThreadsPollState();
            applyRolePermissions(currentUser);
          } else {
            errEl.textContent = data.error || 'Invalid credentials';
            errEl.style.display = 'block';
          }
        } catch (err) {
          errEl.textContent = 'Server connection error';
          errEl.style.display = 'block';
        }
      });

      // Responsive pill nav overflow cues + vertical wheel -> horizontal scroll (zero idle CPU)
      (function initTabsOverflowCues() {
        const tabs = document.querySelector('.tabs');
        if (!tabs) return;
        const updateCues = () => {
          const maxScroll = Math.max(0, tabs.scrollWidth - tabs.clientWidth);
          const hasOverflow = maxScroll > 2;
          tabs.classList.toggle('has-overflow-left', hasOverflow && tabs.scrollLeft > 2);
          tabs.classList.toggle('has-overflow-right', hasOverflow && tabs.scrollLeft < maxScroll - 2);
        };
        const onWheel = (e) => {
          if (tabs.scrollWidth <= tabs.clientWidth + 2) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            tabs.scrollLeft += e.deltaY;
          }
        };
        tabs.addEventListener('scroll', updateCues, { passive: true });
        tabs.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('resize', updateCues, { passive: true });
        window.addEventListener('nefertum:admin-auth', () => setTimeout(updateCues, 60));
        window.addEventListener('pagehide', () => {
          tabs.removeEventListener('scroll', updateCues);
          tabs.removeEventListener('wheel', onWheel);
          window.removeEventListener('resize', updateCues);
        }, { once: true });
        requestAnimationFrame(updateCues);
      })();

      // Initialize
      checkAuth();
    })();
