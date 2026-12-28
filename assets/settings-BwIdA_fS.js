const w=()=>window.__nefertumAdminApi,k=new Set(["store","profile","notifications","team"]);let s=null,i="store",c=null,m=[],u=null,S=null;function P(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function $(){if(P())try{const[t,e,r]=await Promise.all([fetch("/api/admin/settings"),fetch("/api/admin/staff"),fetch("/api/auth/me")]);if(t.ok){const l=await t.json();if(l.settings){c=l.settings;const a=w();a&&a.$&&(a.$.settings={...a.$.settings,...c},a.notifyStore("settings"))}}if(e.ok){const l=await e.json();m=Array.isArray(l.staff)?l.staff:[]}r.ok&&(u=(await r.json()).user||null),f()}catch{}}function R(){s&&(s.querySelectorAll("[data-stab]").forEach(t=>{const e=String(t.dataset.stab===i);t.getAttribute("aria-selected")!==e&&t.setAttribute("aria-selected",e)}),s.querySelectorAll(".set-panel").forEach(t=>{const e=t.id!==`set-panel-${i}`;t.hidden!==e&&(t.hidden=e)}))}function j(t){const e=document.getElementById("admin-role-manager");e&&e.parentElement&&e.parentElement.removeChild(e),t();const r=document.getElementById("set-panel-team");e&&r&&!document.getElementById("admin-role-manager")&&r.appendChild(e)}function f(){if(!s)return;const t=w();if(!t)return;const{escapeHtml:e,iconSvg:r,toast:l}=t;if(window.__adminAuthenticated&&window.__adminRole==="worker"){s.innerHTML=`<div class="card"><div class="empty">${r("alert")}<b>Settings Restricted</b><span>Only Administrators can modify storefront settings or staff roles.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const a={...t.$.settings,...c||{}},b=a.storeName||"Nefertum Atelier",A=a.tagline||"The god of fragrance, reborn",h=a.currency||"BDT",v=a.timezone||"Asia/Dhaka",D=a.salonAddress||"Road 45, Gulshan 2, Dhaka 1212",y=a.contactEmail||"concierge@nefertum.com.bd",N=a.contactPhone||"+880 1712-345678",T=Number(a.deliveryDhaka??80),q=Number(a.deliveryOutside??150),E=Number(a.freeDeliveryThreshold??5e3),C=a.notifyNewOrder!==!1,O=a.notifyLowStock!==!1,B=a.notifyCommission!==!1,p=u?.name||a.name||"Nefertum Administrator",g=u?.email||y,L=String(p).trim().split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0].toUpperCase()).join("")||"NF";j(()=>{s.innerHTML=`
      <div class="set-tabs">
        <div class="seg set-seg" role="tablist" aria-label="Settings sections">
          <button type="button" role="tab" data-stab="store" aria-selected="${i==="store"}">Storefront</button>
          <button type="button" role="tab" data-stab="profile" aria-selected="${i==="profile"}">Profile</button>
          <button type="button" role="tab" data-stab="notifications" aria-selected="${i==="notifications"}">Notifications</button>
          <button type="button" role="tab" data-stab="team" aria-selected="${i==="team"}">Team</button>
        </div>
      </div>

      <section class="set-panel" id="set-panel-store" ${i!=="store"?"hidden":""}>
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
              <input class="input" id="set-store-tagline" name="tagline" value="${e(A)}" />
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
              <input class="input" id="set-store-address" name="salonAddress" value="${e(D)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Email</span>
              <input class="input" id="set-store-email" name="contactEmail" type="email" value="${e(y)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Phone</span>
              <input class="input" id="set-store-phone" name="contactPhone" value="${e(N)}" />
            </label>
            <label class="field">
              <span class="label">Inside Dhaka Delivery (\u09F3)</span>
              <input class="input" id="set-deliv-dhaka" name="deliveryDhaka" type="number" min="0" value="${T}" />
            </label>
            <label class="field">
              <span class="label">Outside Dhaka Delivery (\u09F3)</span>
              <input class="input" id="set-deliv-outside" name="deliveryOutside" type="number" min="0" value="${q}" />
            </label>
            <label class="field set-grid__wide">
              <span class="label">Free Delivery Threshold (\u09F3)</span>
              <input class="input" id="set-deliv-free" name="freeDeliveryThreshold" type="number" min="0" value="${E}" />
            </label>
          </div>
        </form>
      </section>

      <section class="set-panel" id="set-panel-profile" ${i!=="profile"?"hidden":""}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Administrator Profile</h2>
            <p class="card__sub">Authenticated staff session details.</p>
          </header>
          <div class="set-profile">
            <div class="set-avatar">
              <span class="av av--lg" style="--h:42">${e(L)}</span>
              <div class="set-avatar__txt">
                <b>${e(p)}</b>
                <small>${e(g)}</small>
              </div>
            </div>
            <div class="set-grid">
              <label class="field">
                <span class="label">Display Name</span>
                <input class="input" value="${e(p)}" readonly />
              </label>
              <label class="field">
                <span class="label">Role</span>
                <input class="input" value="${e(String(u?.role||window.__adminRole||"admin").toUpperCase())}" readonly />
              </label>
              <label class="field">
                <span class="label">Work Email</span>
                <input class="input" value="${e(g)}" readonly />
              </label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-notifications" ${i!=="notifications"?"hidden":""}>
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
              <label class="switch"><input type="checkbox" id="set-notify-stock" ${O?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Atelier custom commissions</b><small>Notify master perfumers on new custom formulation requests.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-comm" ${B?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-team" ${i!=="team"?"hidden":""}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Active Staff Directory</h2>
            <p class="card__sub">Synced with /api/admin/staff.</p>
          </header>
          <div class="set-team">
            ${m.length?m.map(n=>`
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
    `}),s.querySelectorAll("[data-stab]").forEach(n=>{n.addEventListener("click",()=>{const o=n.dataset.stab||"store";!k.has(o)||o===i||(i=o,R())})}),s.querySelector("#set-store-form")?.addEventListener("submit",async n=>{n.preventDefault();const o={storeName:s.querySelector("#set-store-name").value.trim(),tagline:s.querySelector("#set-store-tagline").value.trim(),currency:s.querySelector("#set-store-currency").value,timezone:s.querySelector("#set-store-tz").value,salonAddress:s.querySelector("#set-store-address").value.trim(),contactEmail:s.querySelector("#set-store-email").value.trim(),contactPhone:s.querySelector("#set-store-phone").value.trim(),deliveryDhaka:Number(s.querySelector("#set-deliv-dhaka").value||80),deliveryOutside:Number(s.querySelector("#set-deliv-outside").value||150),freeDeliveryThreshold:Number(s.querySelector("#set-deliv-free").value||5e3)},d=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(o)}),_=await d.json().catch(()=>({}));if(!d.ok){l(_.error||"Failed to save settings",{ico:"alert"});return}c=_.settings||o,t.$.settings={...t.$.settings,...c},t.notifyStore("settings"),l("Storefront settings saved.",{ico:"check"}),f()}),s.querySelector("#set-save-notify")?.addEventListener("click",async()=>{const n={notifyNewOrder:!!s.querySelector("#set-notify-orders")?.checked,notifyLowStock:!!s.querySelector("#set-notify-stock")?.checked,notifyCommission:!!s.querySelector("#set-notify-comm")?.checked},o=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(n)}),d=await o.json().catch(()=>({}));if(!o.ok){l(d.error||"Failed to save notification settings",{ico:"alert"});return}c=d.settings||{...c,...n},l("Notification preferences saved.",{ico:"check"})})}const x={title:"Settings",mount(t){s=t,S=()=>$(),window.addEventListener("nefertum:admin-auth",S)},enter({params:t}){t&&t[0]&&k.has(t[0])&&(i=t[0]),f(),$()},leave(){}};export{x as page};
