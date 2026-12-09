const w=()=>window.__nefertumAdminApi;let t=null,l="store",r=null,f=[],p=null,k=null;function L(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function S(){if(L())try{const[a,e,o]=await Promise.all([fetch("/api/admin/settings"),fetch("/api/admin/staff"),fetch("/api/auth/me")]);if(a.ok){const i=await a.json();if(i.settings){r=i.settings;const s=w();s&&s.$&&(s.$.settings={...s.$.settings,...r},s.notifyStore("settings"))}}if(e.ok){const i=await e.json();f=Array.isArray(i.staff)?i.staff:[]}o.ok&&(p=(await o.json()).user||null),u()}catch{}}function P(a){const e=document.getElementById("admin-role-manager");e&&e.parentElement&&e.parentElement.removeChild(e),a();const o=document.getElementById("set-panel-team");e&&o&&!document.getElementById("admin-role-manager")&&o.appendChild(e)}function u(){if(!t)return;const a=w();if(!a)return;const{escapeHtml:e,iconSvg:o,toast:i}=a;if(window.__adminAuthenticated&&window.__adminRole==="worker"){t.innerHTML=`<div class="card"><div class="empty">${o("alert")}<b>Settings Restricted</b><span>Only Administrators can modify storefront settings or staff roles.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const s={...a.$.settings,...r||{}},b=s.storeName||"Nefertum Atelier",$=s.tagline||"The god of fragrance, reborn",h=s.currency||"BDT",v=s.timezone||"Asia/Dhaka",A=s.salonAddress||"Road 45, Gulshan 2, Dhaka 1212",y=s.contactEmail||"concierge@nefertum.com.bd",D=s.contactPhone||"+880 1712-345678",N=Number(s.deliveryDhaka??80),T=Number(s.deliveryOutside??150),q=Number(s.freeDeliveryThreshold??5e3),C=s.notifyNewOrder!==!1,E=s.notifyLowStock!==!1,O=s.notifyCommission!==!1,m=p?.name||s.name||"Nefertum Administrator",g=p?.email||y,B=String(m).trim().split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0].toUpperCase()).join("")||"NF";P(()=>{t.innerHTML=`
      <div class="set-tabs">
        <div class="seg set-seg" role="tablist" aria-label="Settings sections">
          <button type="button" role="tab" data-stab="store" aria-selected="${l==="store"}">Storefront</button>
          <button type="button" role="tab" data-stab="profile" aria-selected="${l==="profile"}">Profile</button>
          <button type="button" role="tab" data-stab="notifications" aria-selected="${l==="notifications"}">Notifications</button>
          <button type="button" role="tab" data-stab="team" aria-selected="${l==="team"}">Team</button>
        </div>
      </div>

      <section class="set-panel" id="set-panel-store" ${l!=="store"?"hidden":""}>
        <form class="card set-sec" id="set-store-form">
          <header class="set-sec__head set-sec__head--row">
            <div>
              <h2>Storefront &amp; Operations Configuration</h2>
              <p class="card__sub">Active house profile: <strong>${e(b)}</strong> \xB7 ${e(h)} \xB7 ${e(v)}</p>
            </div>
            <button type="submit" class="btn btn--sm btn--primary" id="set-save-store">Save Changes</button>
          </header>

          <div class="set-grid">
            <label class="field">
              <span class="label">Store Name</span>
              <input class="input" id="set-store-name" name="storeName" value="${e(b)}" required />
            </label>
            <label class="field">
              <span class="label">House Tagline</span>
              <input class="input" id="set-store-tagline" name="tagline" value="${e($)}" />
            </label>
            <label class="field">
              <span class="label">Currency</span>
              <select class="select" id="set-store-currency" name="currency">
                <option value="BDT" ${h==="BDT"?"selected":""}>BDT (\u09F3) \u2014 Bangladeshi Taka</option>
              </select>
            </label>
            <label class="field">
              <span class="label">Timezone</span>
              <select class="select" id="set-store-tz" name="timezone">
                <option value="Asia/Dhaka" ${v==="Asia/Dhaka"?"selected":""}>Asia/Dhaka (UTC+6)</option>
              </select>
            </label>
            <label class="field set-grid__wide">
              <span class="label">Salon &amp; Atelier Address</span>
              <input class="input" id="set-store-address" name="salonAddress" value="${e(A)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Email</span>
              <input class="input" id="set-store-email" name="contactEmail" type="email" value="${e(y)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Phone</span>
              <input class="input" id="set-store-phone" name="contactPhone" value="${e(D)}" />
            </label>
            <label class="field">
              <span class="label">Inside Dhaka Delivery (\u09F3)</span>
              <input class="input" id="set-deliv-dhaka" name="deliveryDhaka" type="number" min="0" value="${N}" />
            </label>
            <label class="field">
              <span class="label">Outside Dhaka Delivery (\u09F3)</span>
              <input class="input" id="set-deliv-outside" name="deliveryOutside" type="number" min="0" value="${T}" />
            </label>
            <label class="field set-grid__wide">
              <span class="label">Free Delivery Threshold (\u09F3)</span>
              <input class="input" id="set-deliv-free" name="freeDeliveryThreshold" type="number" min="0" value="${q}" />
            </label>
          </div>
        </form>
      </section>

      <section class="set-panel" id="set-panel-profile" ${l!=="profile"?"hidden":""}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Administrator Profile</h2>
            <p class="card__sub">Authenticated staff session details.</p>
          </header>
          <div class="set-profile">
            <div class="set-avatar">
              <span class="av av--lg" style="--h:42">${e(B)}</span>
              <div class="set-avatar__txt">
                <b>${e(m)}</b>
                <small>${e(g)}</small>
              </div>
            </div>
            <div class="set-grid">
              <label class="field">
                <span class="label">Display Name</span>
                <input class="input" value="${e(m)}" readonly />
              </label>
              <label class="field">
                <span class="label">Role</span>
                <input class="input" value="${e(String(p?.role||window.__adminRole||"admin").toUpperCase())}" readonly />
              </label>
              <label class="field">
                <span class="label">Work Email</span>
                <input class="input" value="${e(g)}" readonly />
              </label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-notifications" ${l!=="notifications"?"hidden":""}>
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
              <label class="switch"><input type="checkbox" id="set-notify-orders" ${C?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Low stock alerts</b><small>Highlight SKUs when vault inventory reaches reorder threshold.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-stock" ${E?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Atelier custom commissions</b><small>Notify master perfumers on new custom formulation requests.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-comm" ${O?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-team" ${l!=="team"?"hidden":""}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Active Staff Directory</h2>
            <p class="card__sub">Synced with /api/admin/staff.</p>
          </header>
          <div class="set-team">
            ${f.length?f.map(n=>`
              <div class="set-mate">
                <span class="av" style="--h:${n.role==="admin"?42:215}">${e(n.initials||"ST")}</span>
                <div class="set-mate__who">
                  <b>${e(n.name)}</b>
                  <small>${e(n.email)}</small>
                </div>
                <span class="set-mate__role">${e(String(n.role||"worker").toUpperCase())}</span>
              </div>
            `).join(""):'<p class="card__sub">Loading staff directory\u2026</p>'}
          </div>
        </article>
      </section>
    `}),t.querySelectorAll("[data-stab]").forEach(n=>{n.addEventListener("click",()=>{l=n.dataset.stab||"store",u()})}),t.querySelector("#set-store-form")?.addEventListener("submit",async n=>{n.preventDefault();const c={storeName:t.querySelector("#set-store-name").value.trim(),tagline:t.querySelector("#set-store-tagline").value.trim(),currency:t.querySelector("#set-store-currency").value,timezone:t.querySelector("#set-store-tz").value,salonAddress:t.querySelector("#set-store-address").value.trim(),contactEmail:t.querySelector("#set-store-email").value.trim(),contactPhone:t.querySelector("#set-store-phone").value.trim(),deliveryDhaka:Number(t.querySelector("#set-deliv-dhaka").value||80),deliveryOutside:Number(t.querySelector("#set-deliv-outside").value||150),freeDeliveryThreshold:Number(t.querySelector("#set-deliv-free").value||5e3)},d=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(c)}),_=await d.json().catch(()=>({}));if(!d.ok){i(_.error||"Failed to save settings",{ico:"alert"});return}r=_.settings||c,a.$.settings={...a.$.settings,...r},a.notifyStore("settings"),i("Storefront settings saved.",{ico:"check"}),u()}),t.querySelector("#set-save-notify")?.addEventListener("click",async()=>{const n={notifyNewOrder:!!t.querySelector("#set-notify-orders")?.checked,notifyLowStock:!!t.querySelector("#set-notify-stock")?.checked,notifyCommission:!!t.querySelector("#set-notify-comm")?.checked},c=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(n)}),d=await c.json().catch(()=>({}));if(!c.ok){i(d.error||"Failed to save notification settings",{ico:"alert"});return}r=d.settings||{...r,...n},i("Notification preferences saved.",{ico:"check"})})}const R={title:"Settings",mount(a){t=a,k=()=>S(),window.addEventListener("nefertum:admin-auth",k)},enter({params:a}){a&&a[0]&&["store","profile","notifications","team"].includes(a[0])&&(l=a[0]),u(),S()},leave(){}};export{R as page};
