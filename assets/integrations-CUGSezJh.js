const y=()=>window.__nefertumAdminApi;let i=null,c="all",l="",u={bkash:"01712-345678",nagad:"01912-876543"},v=null;async function m(){try{const a=await fetch("/api/config");if(a.ok){const t=await a.json();t.merchants&&(u=t.merchants),d()}}catch{}}function _(a){const t=a?.$?.settings||{};return[{id:"storefront-api",name:"Nefertum Storefront API",cat:"Commerce",abbr:"NS",hue:42,connected:!0,desc:"Live 2,078+ SKU catalog, BDT pricing validation, inventory stock deduction, and order checkout pipeline.",detail:"Endpoints active: /api/catalog, /api/orders, /api/products"},{id:"bkash-nagad",name:"bKash & Nagad Ledger",cat:"Payments",abbr:"BN",hue:340,connected:!0,desc:`Verified mobile wallet checkout with TrxID & sender phone capture (bKash ${u.bkash||"01712-345678"}, Nagad ${u.nagad||"01912-876543"}).`,detail:"Merchant config loaded from /api/config"},{id:"firebase-auth",name:"Firebase Auth & Firestore",cat:"Cloud Sync",abbr:"FB",hue:30,connected:!0,desc:"Patron Google OAuth sign-in and Firestore order/profile cloud synchronization.",detail:"Strict Firestore rules & client sync active"},{id:"google-sheets",name:"Google Sheets Catalog Sync",cat:"Inventory",abbr:"GS",hue:150,connected:!0,desc:"Bidirectional spreadsheet import and live catalog override bridge via Sheets Manager.",detail:"Synchronized with nefertum:catalog-override"},{id:"dhaka-courier",name:"Dhaka Express Courier",cat:"Shipping",abbr:"DE",hue:215,connected:!0,desc:`Inside Dhaka (\u09F3${Number(t.deliveryDhaka??80)}) & Nationwide (\u09F3${Number(t.deliveryOutside??150)}) dispatch with printable HTML invoices.`,detail:`Free delivery over \u09F3${Number(t.freeDeliveryThreshold??5e3).toLocaleString("en-BD")}`}]}function d(){if(!i)return;const a=y();if(!a)return;const{escapeHtml:t,iconSvg:s,openModal:b,emptyState:g}=a;if(window.__adminAuthenticated&&window.__adminRole==="worker"){i.innerHTML=`<div class="card"><div class="empty">${s("alert")}<b>Integrations Restricted</b><span>Only Administrators can inspect platform integrations.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const r=_(a),p=l.trim().toLowerCase(),h=r.filter(e=>c!=="all"&&e.cat!==c?!1:p?`${e.name} ${e.cat} ${e.desc}`.toLowerCase().includes(p):!0);i.innerHTML=`
    <article class="card int-head">
      <div class="int-head__main">
        <div class="int-head__ico">${s("plug")}</div>
        <div class="int-head__txt">
          <h2>Connected Platform Stack \xB7 <b>${r.length} / ${r.length}</b> Active</h2>
          <p class="card__sub">Core commerce, mobile wallet, cloud sync, and courier modules.</p>
        </div>
      </div>
      <div class="int-head__meter">
        <div class="meter int-meter"><div class="meter__fill" style="width:100%"></div></div>
      </div>
    </article>

    <div class="toolbar int-bar">
      <div class="chips">
        ${["all","Commerce","Payments","Cloud Sync","Inventory","Shipping"].map(e=>`<button type="button" class="chip" data-int-cat="${e}" aria-pressed="${c===e}">${e==="all"?"All":e}</button>`).join("")}
      </div>
      <div class="toolbar__end">
        <div class="input-icon int-search">
          ${s("search")}
          <input class="input" type="search" value="${t(l)}" placeholder="Search integrations\u2026" data-int-q aria-label="Search integrations" />
        </div>
      </div>
    </div>

    <div class="int-grid">
      ${h.length?h.map(e=>`
        <article class="card int-card">
          <div class="int-card__top">
            <span class="int-logo" style="--h:${e.hue}">${t(e.abbr)}</span>
            <div class="int-card__name">
              <h3>${t(e.name)}</h3>
              <small>${t(e.cat)}</small>
            </div>
          </div>
          <p class="int-card__desc">${t(e.desc)}</p>
          <div class="int-card__foot">
            <span class="int-status is-on">${s("check")}<span>Connected</span></span>
            <button type="button" class="btn btn--sm" data-int-inspect="${t(e.id)}">Inspect</button>
          </div>
        </article>
      `).join(""):`<div class="int-empty">${g("No integrations match","Clear filters to view all Nefertum integrations.","plug")}</div>`}
    </div>
  `,i.querySelectorAll("[data-int-cat]").forEach(e=>{e.addEventListener("click",()=>{c=e.dataset.intCat||"all",d()})});const o=i.querySelector("[data-int-q]");o?.addEventListener("input",()=>{l=o.value;const e=o.selectionStart;d();const n=i.querySelector("[data-int-q]");n&&(n.focus(),e!=null&&n.setSelectionRange(e,e))}),i.querySelectorAll("[data-int-inspect]").forEach(e=>{e.addEventListener("click",()=>{const n=r.find(f=>f.id===e.dataset.intInspect);n&&b({title:n.name,body:`
          <div class="int-cx">
            <p class="int-cx__lead">${t(n.desc)}</p>
            <div class="int-cx__perms">
              <b>Active Runtime Status</b>
              <ul>
                <li><span class="int-tick">${s("check")}</span><span>${t(n.detail)}</span></li>
                <li><span class="int-tick">${s("check")}</span><span>Category: ${t(n.cat)}</span></li>
              </ul>
            </div>
          </div>
        `,foot:'<button class="btn btn--primary" type="button" data-dismiss>Done</button>'})})})}const $={title:"Integrations",mount(a){i=a,v=()=>m(),window.addEventListener("nefertum:admin-auth",v)},enter(){d(),m()},leave(){}};export{$ as page};
