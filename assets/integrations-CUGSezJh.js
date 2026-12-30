const x=()=>window.__nefertumAdminApi;let o=null,p="all",m="",_={bkash:"01712-345678",nagad:"01912-876543"},S=null,$=null,r=null,b=null,u=null,f=[],h=[];function w(n){return`${n.name} ${n.cat} ${n.desc}`.toLowerCase()}function y(){for(let a=0;a<f.length;a++){const c=f[a],l=(c.dataset.intCat||"all")===p?"true":"false";c.getAttribute("aria-pressed")!==l&&c.setAttribute("aria-pressed",l)}const n=m.trim().toLowerCase();let e=0;for(let a=0;a<h.length;a++){const c=h[a],l=(p==="all"||c.cat===p)&&(!n||c.searchText.includes(n));c.el.hidden===l&&(c.el.hidden=!l),l&&(e+=1)}if(b){const a=e===0;b.hidden===a&&(b.hidden=!a)}}async function C(){try{const n=await fetch("/api/config");if(n.ok){const e=await n.json();e.merchants&&(_=e.merchants),k()}}catch{}}function q(n){const e=n?.$?.settings||{};return[{id:"storefront-api",name:"Nefertum Storefront API",cat:"Commerce",abbr:"NS",hue:42,connected:!0,desc:"Live 2,078+ SKU catalog, BDT pricing validation, inventory stock deduction, and order checkout pipeline.",detail:"Endpoints active: /api/catalog, /api/orders, /api/products"},{id:"bkash-nagad",name:"bKash & Nagad Ledger",cat:"Payments",abbr:"BN",hue:340,connected:!0,desc:`Verified mobile wallet checkout with TrxID & sender phone capture (bKash ${_.bkash||"01712-345678"}, Nagad ${_.nagad||"01912-876543"}).`,detail:"Merchant config loaded from /api/config"},{id:"firebase-auth",name:"Firebase Auth & Firestore",cat:"Cloud Sync",abbr:"FB",hue:30,connected:!0,desc:"Patron Google OAuth sign-in and Firestore order/profile cloud synchronization.",detail:"Strict Firestore rules & client sync active"},{id:"google-sheets",name:"Google Sheets Catalog Sync",cat:"Inventory",abbr:"GS",hue:150,connected:!0,desc:"Bidirectional spreadsheet import and live catalog override bridge via Sheets Manager.",detail:"Synchronized with nefertum:catalog-override"},{id:"dhaka-courier",name:"Dhaka Express Courier",cat:"Shipping",abbr:"DE",hue:215,connected:!0,desc:`Inside Dhaka (\u09F3${Number(e.deliveryDhaka??80)}) & Nationwide (\u09F3${Number(e.deliveryOutside??150)}) dispatch with printable HTML invoices.`,detail:`Free delivery over \u09F3${Number(e.freeDeliveryThreshold??5e3).toLocaleString("en-BD")}`}]}function k(){if(!o)return;const n=x();if(!n)return;const{escapeHtml:e,iconSvg:a,openModal:c,emptyState:l}=n;if(window.__adminAuthenticated&&window.__adminRole==="worker"){$=!0,r=null,b=null,u=null,f=[],h=[],o.innerHTML=`<div class="card"><div class="empty">${a("alert")}<b>Integrations Restricted</b><span>Only Administrators can inspect platform integrations.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const d=q(n);if(!$&&r&&o.contains(r)&&h.length===d.length&&h.every((t,i)=>t.id===d[i].id)){for(let t=0;t<d.length;t++){const i=d[t],s=h[t];s.item=i,s.cat=i.cat,s.searchText=w(i),s.descEl&&s.descEl.textContent!==i.desc&&(s.descEl.textContent=i.desc)}u&&document.activeElement!==u&&u.value!==m&&(u.value=m),y();return}$=!1,o.innerHTML=`
    <article class="card int-head">
      <div class="int-head__main">
        <div class="int-head__ico">${a("plug")}</div>
        <div class="int-head__txt">
          <h2>Connected Platform Stack \xB7 <b>${d.length} / ${d.length}</b> Active</h2>
          <p class="card__sub">Core commerce, mobile wallet, cloud sync, and courier modules.</p>
        </div>
      </div>
      <div class="int-head__meter">
        <div class="meter int-meter"><div class="meter__fill" style="width:100%"></div></div>
      </div>
    </article>

    <div class="toolbar int-bar">
      <div class="chips">
        ${["all","Commerce","Payments","Cloud Sync","Inventory","Shipping"].map(t=>`<button type="button" class="chip" data-int-cat="${t}" aria-pressed="${p===t}">${t==="all"?"All":t}</button>`).join("")}
      </div>
      <div class="toolbar__end">
        <div class="input-icon int-search">
          ${a("search")}
          <input class="input" type="search" value="${e(m)}" placeholder="Search integrations\u2026" data-int-q aria-label="Search integrations" />
        </div>
      </div>
    </div>

    <div class="int-grid">
      ${d.map(t=>`
        <article class="card int-card" data-int-card="${e(t.id)}">
          <div class="int-card__top">
            <span class="int-logo" style="--h:${t.hue}">${e(t.abbr)}</span>
            <div class="int-card__name">
              <h3>${e(t.name)}</h3>
              <small>${e(t.cat)}</small>
            </div>
          </div>
          <p class="int-card__desc">${e(t.desc)}</p>
          <div class="int-card__foot">
            <span class="int-status is-on">${a("check")}<span>Connected</span></span>
            <button type="button" class="btn btn--sm" data-int-inspect="${e(t.id)}">Inspect</button>
          </div>
        </article>
      `).join("")}
      <div class="int-empty" hidden>${l("No integrations match","Clear filters to view all Nefertum integrations.","plug")}</div>
    </div>
  `;const g=o.querySelector(".int-bar .chips");f=g?Array.from(g.querySelectorAll("[data-int-cat]")):[],u=o.querySelector("[data-int-q]"),r=o.querySelector(".int-grid"),b=r?r.querySelector(".int-empty"):null;const E=r?r.querySelectorAll("[data-int-card]"):[];h=d.map((t,i)=>{const s=E[i];return{id:t.id,cat:t.cat,item:t,el:s,descEl:s?s.querySelector(".int-card__desc"):null,searchText:w(t)}}),y(),g?.addEventListener("click",t=>{const i=t.target.closest("[data-int-cat]");if(!i||!g.contains(i))return;const s=i.dataset.intCat||"all";s!==p&&(p=s,y())}),u?.addEventListener("input",()=>{m=u.value,y()}),r?.addEventListener("click",t=>{const i=t.target.closest("[data-int-inspect]");if(!i||!r.contains(i))return;const v=h.find(A=>A.id===i.dataset.intInspect)?.item;v&&c({title:v.name,body:`
        <div class="int-cx">
          <p class="int-cx__lead">${e(v.desc)}</p>
          <div class="int-cx__perms">
            <b>Active Runtime Status</b>
            <ul>
              <li><span class="int-tick">${a("check")}</span><span>${e(v.detail)}</span></li>
              <li><span class="int-tick">${a("check")}</span><span>Category: ${e(v.cat)}</span></li>
            </ul>
          </div>
        </div>
      `,foot:'<button class="btn btn--primary" type="button" data-dismiss>Done</button>'})})}const I={title:"Integrations",mount(n){o=n,S=()=>C(),window.addEventListener("nefertum:admin-auth",S)},enter(){k(),C()},leave(){}};export{I as page};
