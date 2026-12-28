// Nefertum Admin — Settings (Admin-only, API-backed via /api/admin/settings & /api/admin/staff)
// Preserves #set-panel-profile, #set-panel-store, #set-panel-notifications, #set-panel-team.
const api = () => window.__nefertumAdminApi;

const VALID_TABS = new Set(['store', 'profile', 'notifications', 'team']);
let root = null;
let activeTab = 'store';
let serverSettings = null;
let staffList = [];
let currentAuthUser = null;
let onAuthBound = null;

function isAdmin() {
  return window.__adminAuthenticated && window.__adminRole === 'admin';
}

async function fetchSettingsData() {
  if (!isAdmin()) return;
  try {
    const [setRes, staffRes, meRes] = await Promise.all([
      fetch('/api/admin/settings'),
      fetch('/api/admin/staff'),
      fetch('/api/auth/me')
    ]);
    if (setRes.ok) {
      const sData = await setRes.json();
      if (sData.settings) {
        serverSettings = sData.settings;
        const A = api();
        if (A && A.$) {
          A.$.settings = { ...A.$.settings, ...serverSettings };
          A.notifyStore('settings');
        }
      }
    }
    if (staffRes.ok) {
      const stData = await staffRes.json();
      staffList = Array.isArray(stData.staff) ? stData.staff : [];
    }
    if (meRes.ok) {
      const meData = await meRes.json();
      currentAuthUser = meData.user || null;
    }
    render();
  } catch (_) {}
}

function syncActiveTab() {
  if (!root) return;
  root.querySelectorAll('[data-stab]').forEach(btn => {
    const selected = String(btn.dataset.stab === activeTab);
    if (btn.getAttribute('aria-selected') !== selected) {
      btn.setAttribute('aria-selected', selected);
    }
  });
  root.querySelectorAll('.set-panel').forEach(panel => {
    const shouldHide = panel.id !== `set-panel-${activeTab}`;
    if (panel.hidden !== shouldHide) {
      panel.hidden = shouldHide;
    }
  });
}

function preserveRoleManager(action) {
  const existingMgr = document.getElementById('admin-role-manager');
  if (existingMgr && existingMgr.parentElement) {
    existingMgr.parentElement.removeChild(existingMgr);
  }
  action();
  const nextTeamPanel = document.getElementById('set-panel-team');
  if (existingMgr && nextTeamPanel && !document.getElementById('admin-role-manager')) {
    nextTeamPanel.appendChild(existingMgr);
  }
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, iconSvg, toast } = A;

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Settings Restricted</b><span>Only Administrators can modify storefront settings or staff roles.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    return;
  }

  const s = { ...A.$.settings, ...(serverSettings || {}) };
  const storeName = s.storeName || 'Nefertum Atelier';
  const tagline = s.tagline || 'The god of fragrance, reborn';
  const currency = s.currency || 'BDT';
  const timezone = s.timezone || 'Asia/Dhaka';
  const salonAddress = s.salonAddress || 'Road 45, Gulshan 2, Dhaka 1212';
  const contactEmail = s.contactEmail || 'concierge@nefertum.com.bd';
  const contactPhone = s.contactPhone || '+880 1712-345678';
  const deliveryDhaka = Number(s.deliveryDhaka ?? 80);
  const deliveryOutside = Number(s.deliveryOutside ?? 150);
  const freeThreshold = Number(s.freeDeliveryThreshold ?? 5000);
  const notifyNewOrder = s.notifyNewOrder !== false;
  const notifyLowStock = s.notifyLowStock !== false;
  const notifyCommission = s.notifyCommission !== false;

  const meName = currentAuthUser?.name || s.name || 'Nefertum Administrator';
  const meEmail = currentAuthUser?.email || contactEmail;
  const meInitials = String(meName).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'NF';

  preserveRoleManager(() => {
    root.innerHTML = `
      <div class="set-tabs">
        <div class="seg set-seg" role="tablist" aria-label="Settings sections">
          <button type="button" role="tab" data-stab="store" aria-selected="${activeTab === 'store'}">Storefront</button>
          <button type="button" role="tab" data-stab="profile" aria-selected="${activeTab === 'profile'}">Profile</button>
          <button type="button" role="tab" data-stab="notifications" aria-selected="${activeTab === 'notifications'}">Notifications</button>
          <button type="button" role="tab" data-stab="team" aria-selected="${activeTab === 'team'}">Team</button>
        </div>
      </div>

      <section class="set-panel" id="set-panel-store" ${activeTab !== 'store' ? 'hidden' : ''}>
        <form class="card set-sec" id="set-store-form">
          <header class="set-sec__head set-sec__head--row">
            <div>
              <h2>Storefront &amp; Operations Configuration</h2>
              <p class="card__sub">Active house profile: <strong>${escapeHtml(storeName)}</strong> · ${escapeHtml(currency)} · ${escapeHtml(timezone)}</p>
            </div>
            <button type="submit" class="btn btn--sm btn--primary" id="set-save-store">Save Changes</button>
          </header>

          <div class="set-grid">
            <label class="field">
              <span class="label">Store Name</span>
              <input class="input" id="set-store-name" name="storeName" value="${escapeHtml(storeName)}" required />
            </label>
            <label class="field">
              <span class="label">House Tagline</span>
              <input class="input" id="set-store-tagline" name="tagline" value="${escapeHtml(tagline)}" />
            </label>
            <label class="field">
              <span class="label">Currency</span>
              <select class="select" id="set-store-currency" name="currency">
                <option value="BDT" ${currency === 'BDT' ? 'selected' : ''}>BDT (৳) — Bangladeshi Taka</option>
              </select>
            </label>
            <label class="field">
              <span class="label">Timezone</span>
              <select class="select" id="set-store-tz" name="timezone">
                <option value="Asia/Dhaka" ${timezone === 'Asia/Dhaka' ? 'selected' : ''}>Asia/Dhaka (UTC+6)</option>
              </select>
            </label>
            <label class="field set-grid__wide">
              <span class="label">Salon &amp; Atelier Address</span>
              <input class="input" id="set-store-address" name="salonAddress" value="${escapeHtml(salonAddress)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Email</span>
              <input class="input" id="set-store-email" name="contactEmail" type="email" value="${escapeHtml(contactEmail)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Phone</span>
              <input class="input" id="set-store-phone" name="contactPhone" value="${escapeHtml(contactPhone)}" />
            </label>
            <label class="field">
              <span class="label">Inside Dhaka Delivery (৳)</span>
              <input class="input" id="set-deliv-dhaka" name="deliveryDhaka" type="number" min="0" value="${deliveryDhaka}" />
            </label>
            <label class="field">
              <span class="label">Outside Dhaka Delivery (৳)</span>
              <input class="input" id="set-deliv-outside" name="deliveryOutside" type="number" min="0" value="${deliveryOutside}" />
            </label>
            <label class="field set-grid__wide">
              <span class="label">Free Delivery Threshold (৳)</span>
              <input class="input" id="set-deliv-free" name="freeDeliveryThreshold" type="number" min="0" value="${freeThreshold}" />
            </label>
          </div>
        </form>
      </section>

      <section class="set-panel" id="set-panel-profile" ${activeTab !== 'profile' ? 'hidden' : ''}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Administrator Profile</h2>
            <p class="card__sub">Authenticated staff session details.</p>
          </header>
          <div class="set-profile">
            <div class="set-avatar">
              <span class="av av--lg" style="--h:42">${escapeHtml(meInitials)}</span>
              <div class="set-avatar__txt">
                <b>${escapeHtml(meName)}</b>
                <small>${escapeHtml(meEmail)}</small>
              </div>
            </div>
            <div class="set-grid">
              <label class="field">
                <span class="label">Display Name</span>
                <input class="input" value="${escapeHtml(meName)}" readonly />
              </label>
              <label class="field">
                <span class="label">Role</span>
                <input class="input" value="${escapeHtml(String(currentAuthUser?.role || window.__adminRole || 'admin').toUpperCase())}" readonly />
              </label>
              <label class="field">
                <span class="label">Work Email</span>
                <input class="input" value="${escapeHtml(meEmail)}" readonly />
              </label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-notifications" ${activeTab !== 'notifications' ? 'hidden' : ''}>
        <article class="card set-sec">
          <header class="set-sec__head set-sec__head--row">
            <div>
              <h2>Operational Notifications</h2>
              <p class="card__sub">Control alerts for storefront orders, low stock, and bespoke commissions.</p>
            </div>
            <button type="button" class="btn btn--sm btn--primary" id="set-save-notify">Save Preferences</button>
          </header>
          <div class="set-list">
            <div class="set-row">
              <span><b>New storefront orders</b><small>Notify staff when COD, bKash, or Nagad orders arrive.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-orders" ${notifyNewOrder ? 'checked' : ''}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Low stock alerts</b><small>Highlight SKUs when vault inventory reaches reorder threshold.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-stock" ${notifyLowStock ? 'checked' : ''}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Atelier custom commissions</b><small>Notify master perfumers on new custom formulation requests.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-comm" ${notifyCommission ? 'checked' : ''}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-team" ${activeTab !== 'team' ? 'hidden' : ''}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Active Staff Directory</h2>
            <p class="card__sub">Synced with /api/admin/staff.</p>
          </header>
          <div class="set-team">
            ${staffList.length ? staffList.map(m => `
              <div class="set-mate">
                <span class="av" style="--h:${m.role === 'admin' ? 42 : 215}">${escapeHtml(m.initials || 'ST')}</span>
                <div class="set-mate__who">
                  <b>${escapeHtml(m.name)}</b>
                  <small>${escapeHtml(m.email)}</small>
                </div>
                <span class="set-mate__role">${escapeHtml(String(m.role || 'worker').toUpperCase())}</span>
              </div>
            `).join('') : '<p class="card__sub">Loading staff directory…</p>'}
          </div>
        </article>
      </section>
    `;
  });

  root.querySelectorAll('[data-stab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.stab || 'store';
      if (!VALID_TABS.has(nextTab) || nextTab === activeTab) return;
      activeTab = nextTab;
      syncActiveTab();
    });
  });

  root.querySelector('#set-store-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      storeName: root.querySelector('#set-store-name').value.trim(),
      tagline: root.querySelector('#set-store-tagline').value.trim(),
      currency: root.querySelector('#set-store-currency').value,
      timezone: root.querySelector('#set-store-tz').value,
      salonAddress: root.querySelector('#set-store-address').value.trim(),
      contactEmail: root.querySelector('#set-store-email').value.trim(),
      contactPhone: root.querySelector('#set-store-phone').value.trim(),
      deliveryDhaka: Number(root.querySelector('#set-deliv-dhaka').value || 80),
      deliveryOutside: Number(root.querySelector('#set-deliv-outside').value || 150),
      freeDeliveryThreshold: Number(root.querySelector('#set-deliv-free').value || 5000)
    };
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(out.error || 'Failed to save settings', { ico: 'alert' });
      return;
    }
    serverSettings = out.settings || payload;
    A.$.settings = { ...A.$.settings, ...serverSettings };
    A.notifyStore('settings');
    toast('Storefront settings saved.', { ico: 'check' });
    render();
  });

  root.querySelector('#set-save-notify')?.addEventListener('click', async () => {
    const payload = {
      notifyNewOrder: Boolean(root.querySelector('#set-notify-orders')?.checked),
      notifyLowStock: Boolean(root.querySelector('#set-notify-stock')?.checked),
      notifyCommission: Boolean(root.querySelector('#set-notify-comm')?.checked)
    };
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(out.error || 'Failed to save notification settings', { ico: 'alert' });
      return;
    }
    serverSettings = out.settings || { ...serverSettings, ...payload };
    toast('Notification preferences saved.', { ico: 'check' });
  });
}

export const page = {
  title: 'Settings',
  mount(el) {
    root = el;
    onAuthBound = () => fetchSettingsData();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter({ params }) {
    if (params && params[0] && VALID_TABS.has(params[0])) {
      activeTab = params[0];
    }
    render();
    fetchSettingsData();
  },
  leave() {}
};
