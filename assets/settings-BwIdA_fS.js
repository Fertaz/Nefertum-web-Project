const C=()=>window.__nefertumAdminApi,z=25;let t=null,r="store",p=null,d=[],c=0,g=null,m=null,S=!1,L=null;function j(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function O(s=!1){if(!j())return;const e=Number(window.__nefertumStoreSyncedAt||0),i=!s&&e>0&&Date.now()-e<5e3;if(!s&&window.__nefertumSyncPromise)try{await window.__nefertumSyncPromise}catch{}const l=C(),f=i&&l&&l.$.settings&&Object.keys(l.$.settings).length>0,a=i&&Array.isArray(window.__nefertumStaff)&&window.__nefertumStaff.length>0,w=i&&!!window.__nefertumAuthUser;if(f&&(p={...l.$.settings}),a&&(d=window.__nefertumStaff),w&&(g=window.__nefertumAuthUser),f&&a&&w){S&&_();return}if(m)try{m.abort()}catch{}const b=new AbortController;m=b;try{const o=[],h=[];f||(h.push("settings"),o.push(fetch("/api/admin/settings",{signal:b.signal}))),a||(h.push("staff"),o.push(fetch("/api/admin/staff",{signal:b.signal}))),w||(h.push("me"),o.push(fetch("/api/auth/me",{signal:b.signal})));const T=await Promise.allSettled(o);for(let y=0;y<T.length;y++){const $=T[y];if($.status!=="fulfilled"||!$.value.ok)continue;const k=h[y],v=await $.value.json();k==="settings"&&v.settings?(p=v.settings,l&&l.$&&(l.$.settings={...l.$.settings,...p},l.notifyStore("settings"))):k==="staff"?(d=Array.isArray(v.staff)?v.staff:[],window.__nefertumStaff=d):k==="me"&&(g=v.user||null,g&&(window.__nefertumAuthUser=g))}S&&_()}catch(o){o?.name}finally{m===b&&(m=null)}}function R(s){const e=document.getElementById("admin-role-manager");e&&e.parentElement&&e.parentElement.removeChild(e),s();const i=document.getElementById("set-panel-team");e&&i&&!document.getElementById("admin-role-manager")&&i.appendChild(e)}function _(){if(!t||!S)return;const s=C();if(!s)return;const{escapeHtml:e,formatNum:i,iconSvg:l,toast:f}=s;if(window.__adminAuthenticated&&window.__adminRole==="worker"){t.innerHTML=`<div class="card"><div class="empty">${l("alert")}<b>Settings Restricted</b><span>Only Administrators can modify storefront settings or staff roles.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const a={...s.$.settings,...p||{}},w=a.storeName||"Nefertum Atelier",b=a.tagline||"The god of fragrance, reborn",o=a.currency||"BDT",h=a.timezone||"Asia/Dhaka",T=a.salonAddress||"Road 45, Gulshan 2, Dhaka 1212",y=a.contactEmail||"concierge@nefertum.com.bd",$=a.contactPhone||"+880 1712-345678",k=Number(a.deliveryDhaka??80),v=Number(a.deliveryOutside??150),B=Number(a.freeDeliveryThreshold??5e3),F=a.notifyNewOrder!==!1,I=a.notifyLowStock!==!1,M=a.notifyCommission!==!1,D=g?.name||a.name||"Nefertum Administrator",x=g?.email||y,U=String(D).trim().split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0].toUpperCase()).join("")||"NF",A=Math.max(1,Math.ceil(d.length/25));c>=A&&(c=Math.max(0,A-1));const E=c*25,P=d.slice(E,E+25);R(()=>{t.innerHTML=`
      <div class="set-tabs">
        <div class="seg set-seg" role="tablist" aria-label="Settings sections">
          <button type="button" role="tab" data-stab="store" aria-selected="${r==="store"}">Storefront</button>
          <button type="button" role="tab" data-stab="profile" aria-selected="${r==="profile"}">Profile</button>
          <button type="button" role="tab" data-stab="notifications" aria-selected="${r==="notifications"}">Notifications</button>
          <button type="button" role="tab" data-stab="team" aria-selected="${r==="team"}">Team</button>
        </div>
      </div>

      <section class="set-panel" id="set-panel-store" ${r!=="store"?"hidden":""}>
        <form class="card set-sec" id="set-store-form">
          <header class="set-sec__head set-sec__head--row">
            <div>
              <h2>Storefront &amp; Operations Configuration</h2>
              <p class="card__sub">Active house profile: <strong>${e(w)}</strong> \xB7 ${e(o)} \xB7 ${e(h)}</p>
            </div>
            <button type="submit" class="btn btn--sm btn--primary" id="set-save-store">Save Changes</button>
          </header>

          <div class="set-grid">
            <label class="field">
              <span class="label">Store Name</span>
              <input class="input" id="set-store-name" name="storeName" value="${e(w)}" required />
            </label>
            <label class="field">
              <span class="label">House Tagline</span>
              <input class="input" id="set-store-tagline" name="tagline" value="${e(b)}" />
            </label>
            <label class="field">
              <span class="label">Currency</span>
              <select class="select" id="set-store-currency" name="currency">
                <option value="BDT" ${o==="BDT"?"selected":""}>BDT (\u09F3) \u2014 Bangladeshi Taka</option>
              </select>
            </label>
            <label class="field">
              <span class="label">Timezone</span>
              <select class="select" id="set-store-tz" name="timezone">
                <option value="Asia/Dhaka" ${h==="Asia/Dhaka"?"selected":""}>Asia/Dhaka (UTC+6)</option>
              </select>
            </label>
            <label class="field set-grid__wide">
              <span class="label">Salon &amp; Atelier Address</span>
              <input class="input" id="set-store-address" name="salonAddress" value="${e(T)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Email</span>
              <input class="input" id="set-store-email" name="contactEmail" type="email" value="${e(y)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Phone</span>
              <input class="input" id="set-store-phone" name="contactPhone" value="${e($)}" />
            </label>
            <label class="field">
              <span class="label">Inside Dhaka Delivery (\u09F3)</span>
              <input class="input" id="set-deliv-dhaka" name="deliveryDhaka" type="number" min="0" value="${k}" />
            </label>
            <label class="field">
              <span class="label">Outside Dhaka Delivery (\u09F3)</span>
              <input class="input" id="set-deliv-outside" name="deliveryOutside" type="number" min="0" value="${v}" />
            </label>
            <label class="field set-grid__wide">
              <span class="label">Free Delivery Threshold (\u09F3)</span>
              <input class="input" id="set-deliv-free" name="freeDeliveryThreshold" type="number" min="0" value="${B}" />
            </label>
          </div>
        </form>
      </section>

      <section class="set-panel" id="set-panel-profile" ${r!=="profile"?"hidden":""}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Administrator Profile</h2>
            <p class="card__sub">Authenticated staff session details.</p>
          </header>
          <div class="set-profile">
            <div class="set-avatar">
              <span class="av av--lg" style="--h:42">${e(U)}</span>
              <div class="set-avatar__txt">
                <b>${e(D)}</b>
                <small>${e(x)}</small>
              </div>
            </div>
            <div class="set-grid">
              <label class="field">
                <span class="label">Display Name</span>
                <input class="input" value="${e(D)}" readonly />
              </label>
              <label class="field">
                <span class="label">Role</span>
                <input class="input" value="${e(String(g?.role||window.__adminRole||"admin").toUpperCase())}" readonly />
              </label>
              <label class="field">
                <span class="label">Work Email</span>
                <input class="input" value="${e(x)}" readonly />
              </label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-notifications" ${r!=="notifications"?"hidden":""}>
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
              <label class="switch"><input type="checkbox" id="set-notify-orders" ${F?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Low stock alerts</b><small>Highlight SKUs when vault inventory reaches reorder threshold.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-stock" ${I?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Atelier custom commissions</b><small>Notify master perfumers on new custom formulation requests.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-comm" ${M?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-team" ${r!=="team"?"hidden":""}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Active Staff Directory</h2>
            <p class="card__sub">Synced with /api/admin/staff (${i(d.length)} active).</p>
          </header>
          <div class="set-team">
            ${P.length?P.map(n=>`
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
          ${d.length>25?`
            <div class="toolbar" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
              <span class="card__sub">Showing ${i(E+1)}\u2013${i(Math.min(d.length,E+P.length))} of ${i(d.length)} staff</span>
              <div style="display:flex;align-items:center;gap:8px">
                <button type="button" class="btn btn--sm" data-staff-prev ${c<=0?"disabled":""}>Prev</button>
                <span class="card__sub">Page ${c+1} / ${A}</span>
                <button type="button" class="btn btn--sm" data-staff-next ${c>=A-1?"disabled":""}>Next</button>
              </div>
            </div>`:""}
        </article>
      </section>
    `}),t.querySelector(".set-seg")?.addEventListener("click",n=>{const u=n.target.closest("[data-stab]");u&&(r=u.dataset.stab||"store",_())}),t.querySelector("[data-staff-prev]")?.addEventListener("click",()=>{c>0&&(c-=1,_())}),t.querySelector("[data-staff-next]")?.addEventListener("click",()=>{c<A-1&&(c+=1,_())}),t.querySelector("#set-store-form")?.addEventListener("submit",async n=>{n.preventDefault();const u={storeName:t.querySelector("#set-store-name").value.trim(),tagline:t.querySelector("#set-store-tagline").value.trim(),currency:t.querySelector("#set-store-currency").value,timezone:t.querySelector("#set-store-tz").value,salonAddress:t.querySelector("#set-store-address").value.trim(),contactEmail:t.querySelector("#set-store-email").value.trim(),contactPhone:t.querySelector("#set-store-phone").value.trim(),deliveryDhaka:Number(t.querySelector("#set-deliv-dhaka").value||80),deliveryOutside:Number(t.querySelector("#set-deliv-outside").value||150),freeDeliveryThreshold:Number(t.querySelector("#set-deliv-free").value||5e3)},N=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(u)}),q=await N.json().catch(()=>({}));if(!N.ok){f(q.error||"Failed to save settings",{ico:"alert"});return}p=q.settings||u,s.$.settings={...s.$.settings,...p},s.notifyStore("settings"),f("Storefront settings saved.",{ico:"check"}),_()}),t.querySelector("#set-save-notify")?.addEventListener("click",async()=>{const n={notifyNewOrder:!!t.querySelector("#set-notify-orders")?.checked,notifyLowStock:!!t.querySelector("#set-notify-stock")?.checked,notifyCommission:!!t.querySelector("#set-notify-comm")?.checked},u=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(n)}),N=await u.json().catch(()=>({}));if(!u.ok){f(N.error||"Failed to save notification settings",{ico:"alert"});return}p=N.settings||{...p,...n},f("Notification preferences saved.",{ico:"check"})})}const G={title:"Settings",mount(s){t=s,L=()=>{S&&O(!1)},window.addEventListener("nefertum:admin-auth",L)},enter({params:s}){S=!0,s&&s[0]&&["store","profile","notifications","team"].includes(s[0])&&(r=s[0]),_(),O(!1)},leave(){if(S=!1,m){try{m.abort()}catch{}m=null}const s=document.getElementById("admin-role-manager");if(s){const e=s.querySelector("#admin-users-list");e&&(e.innerHTML=""),s.remove()}t&&(t.innerHTML="")}};export{G as page};
