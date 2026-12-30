const C=()=>window.__nefertumAdminApi,G=25,L=new Set(["store","profile","notifications","team"]);let s=null,i="store",m=null,f=[],c=0,_=null,h=null,S=!1,B=null;function H(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function O(t=!1){if(!H())return;const e=Number(window.__nefertumStoreSyncedAt||0),l=!t&&e>0&&Date.now()-e<5e3;if(!t&&window.__nefertumSyncPromise)try{await window.__nefertumSyncPromise}catch{}const o=C(),u=l&&o&&o.$.settings&&Object.keys(o.$.settings).length>0,a=l&&Array.isArray(window.__nefertumStaff)&&window.__nefertumStaff.length>0,w=l&&!!window.__nefertumAuthUser;if(u&&(m={...o.$.settings}),a&&(f=window.__nefertumStaff),w&&(_=window.__nefertumAuthUser),u&&a&&w){S&&A();return}if(h)try{h.abort()}catch{}const b=new AbortController;h=b;try{const r=[],y=[];u||(y.push("settings"),r.push(fetch("/api/admin/settings",{signal:b.signal}))),a||(y.push("staff"),r.push(fetch("/api/admin/staff",{signal:b.signal}))),w||(y.push("me"),r.push(fetch("/api/auth/me",{signal:b.signal})));const E=await Promise.allSettled(r);for(let v=0;v<E.length;v++){const $=E[v];if($.status!=="fulfilled"||!$.value.ok)continue;const k=y[v],g=await $.value.json();k==="settings"&&g.settings?(m=g.settings,o&&o.$&&(o.$.settings={...o.$.settings,...m},o.notifyStore("settings"))):k==="staff"?(f=Array.isArray(g.staff)?g.staff:[],window.__nefertumStaff=f):k==="me"&&(_=g.user||null,_&&(window.__nefertumAuthUser=_))}S&&A()}catch(r){r?.name}finally{h===b&&(h=null)}}function R(){s&&(s.querySelectorAll("[data-stab]").forEach(t=>{const e=String(t.dataset.stab===i);t.getAttribute("aria-selected")!==e&&t.setAttribute("aria-selected",e)}),s.querySelectorAll(".set-panel").forEach(t=>{const e=t.id!==`set-panel-${i}`;t.hidden!==e&&(t.hidden=e)}))}function z(t){const e=document.getElementById("admin-role-manager");e&&e.parentElement&&e.parentElement.removeChild(e),t();const l=document.getElementById("set-panel-team");e&&l&&!document.getElementById("admin-role-manager")&&l.appendChild(e)}function A(){if(!s||!S)return;const t=C();if(!t)return;const{escapeHtml:e,formatNum:l,iconSvg:o,toast:u}=t;if(window.__adminAuthenticated&&window.__adminRole==="worker"){s.innerHTML=`<div class="card"><div class="empty">${o("alert")}<b>Settings Restricted</b><span>Only Administrators can modify storefront settings or staff roles.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const a={...t.$.settings,...m||{}},w=a.storeName||"Nefertum Atelier",b=a.tagline||"The god of fragrance, reborn",r=a.currency||"BDT",y=a.timezone||"Asia/Dhaka",E=a.salonAddress||"Road 45, Gulshan 2, Dhaka 1212",v=a.contactEmail||"concierge@nefertum.com.bd",$=a.contactPhone||"+880 1712-345678",k=Number(a.deliveryDhaka??80),g=Number(a.deliveryOutside??150),F=Number(a.freeDeliveryThreshold??5e3),I=a.notifyNewOrder!==!1,M=a.notifyLowStock!==!1,U=a.notifyCommission!==!1,D=_?.name||a.name||"Nefertum Administrator",x=_?.email||v,j=String(D).trim().split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0].toUpperCase()).join("")||"NF",T=Math.max(1,Math.ceil(f.length/25));c>=T&&(c=Math.max(0,T-1));const N=c*25,q=f.slice(N,N+25);z(()=>{s.innerHTML=`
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
              <p class="card__sub">Active house profile: <strong>${e(w)}</strong> \xB7 ${e(r)} \xB7 ${e(y)}</p>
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
                <option value="BDT" ${r==="BDT"?"selected":""}>BDT (\u09F3) \u2014 Bangladeshi Taka</option>
              </select>
            </label>
            <label class="field">
              <span class="label">Timezone</span>
              <select class="select" id="set-store-tz" name="timezone">
                <option value="Asia/Dhaka" ${y==="Asia/Dhaka"?"selected":""}>Asia/Dhaka (UTC+6)</option>
              </select>
            </label>
            <label class="field set-grid__wide">
              <span class="label">Salon &amp; Atelier Address</span>
              <input class="input" id="set-store-address" name="salonAddress" value="${e(E)}" />
            </label>
            <label class="field">
              <span class="label">Concierge Email</span>
              <input class="input" id="set-store-email" name="contactEmail" type="email" value="${e(v)}" />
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
              <input class="input" id="set-deliv-outside" name="deliveryOutside" type="number" min="0" value="${g}" />
            </label>
            <label class="field set-grid__wide">
              <span class="label">Free Delivery Threshold (\u09F3)</span>
              <input class="input" id="set-deliv-free" name="freeDeliveryThreshold" type="number" min="0" value="${F}" />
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
              <span class="av av--lg" style="--h:42">${e(j)}</span>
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
                <input class="input" value="${e(String(_?.role||window.__adminRole||"admin").toUpperCase())}" readonly />
              </label>
              <label class="field">
                <span class="label">Work Email</span>
                <input class="input" value="${e(x)}" readonly />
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
              <label class="switch"><input type="checkbox" id="set-notify-orders" ${I?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Low stock alerts</b><small>Highlight SKUs when vault inventory reaches reorder threshold.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-stock" ${M?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
            <div class="set-row">
              <span><b>Atelier custom commissions</b><small>Notify master perfumers on new custom formulation requests.</small></span>
              <label class="switch"><input type="checkbox" id="set-notify-comm" ${U?"checked":""}><span class="switch__track"></span><span class="switch__knob"></span></label>
            </div>
          </div>
        </article>
      </section>

      <section class="set-panel" id="set-panel-team" ${i!=="team"?"hidden":""}>
        <article class="card set-sec">
          <header class="set-sec__head">
            <h2>Active Staff Directory</h2>
            <p class="card__sub">Synced with /api/admin/staff (${l(f.length)} active).</p>
          </header>
          <div class="set-team">
            ${q.length?q.map(n=>`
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
          ${f.length>25?`
            <div class="toolbar" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
              <span class="card__sub">Showing ${l(N+1)}\u2013${l(Math.min(f.length,N+q.length))} of ${l(f.length)} staff</span>
              <div style="display:flex;align-items:center;gap:8px">
                <button type="button" class="btn btn--sm" data-staff-prev ${c<=0?"disabled":""}>Prev</button>
                <span class="card__sub">Page ${c+1} / ${T}</span>
                <button type="button" class="btn btn--sm" data-staff-next ${c>=T-1?"disabled":""}>Next</button>
              </div>
            </div>`:""}
        </article>
      </section>
    `}),s.querySelector(".set-seg")?.addEventListener("click",n=>{const p=n.target.closest("[data-stab]");if(!p)return;const d=p.dataset.stab||"store";!L.has(d)||d===i||(i=d,R())}),s.querySelector("[data-staff-prev]")?.addEventListener("click",()=>{c>0&&(c-=1,A())}),s.querySelector("[data-staff-next]")?.addEventListener("click",()=>{c<T-1&&(c+=1,A())}),s.querySelector("#set-store-form")?.addEventListener("submit",async n=>{n.preventDefault();const p={storeName:s.querySelector("#set-store-name").value.trim(),tagline:s.querySelector("#set-store-tagline").value.trim(),currency:s.querySelector("#set-store-currency").value,timezone:s.querySelector("#set-store-tz").value,salonAddress:s.querySelector("#set-store-address").value.trim(),contactEmail:s.querySelector("#set-store-email").value.trim(),contactPhone:s.querySelector("#set-store-phone").value.trim(),deliveryDhaka:Number(s.querySelector("#set-deliv-dhaka").value||80),deliveryOutside:Number(s.querySelector("#set-deliv-outside").value||150),freeDeliveryThreshold:Number(s.querySelector("#set-deliv-free").value||5e3)},d=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(p)}),P=await d.json().catch(()=>({}));if(!d.ok){u(P.error||"Failed to save settings",{ico:"alert"});return}m=P.settings||p,t.$.settings={...t.$.settings,...m},t.notifyStore("settings"),u("Storefront settings saved.",{ico:"check"}),A()}),s.querySelector("#set-save-notify")?.addEventListener("click",async()=>{const n={notifyNewOrder:!!s.querySelector("#set-notify-orders")?.checked,notifyLowStock:!!s.querySelector("#set-notify-stock")?.checked,notifyCommission:!!s.querySelector("#set-notify-comm")?.checked},p=await fetch("/api/admin/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(n)}),d=await p.json().catch(()=>({}));if(!p.ok){u(d.error||"Failed to save notification settings",{ico:"alert"});return}m=d.settings||{...m,...n},u("Notification preferences saved.",{ico:"check"})})}const Z={title:"Settings",mount(t){s=t,B=()=>{S&&O(!1)},window.addEventListener("nefertum:admin-auth",B)},enter({params:t}){S=!0,t&&t[0]&&L.has(t[0])&&(i=t[0]),A(),O(!1)},leave(){if(S=!1,h){try{h.abort()}catch{}h=null}const t=document.getElementById("admin-role-manager");if(t){const e=t.querySelector("#admin-users-list");e&&(e.innerHTML=""),t.remove()}s&&(s.innerHTML="")}};export{Z as page};
