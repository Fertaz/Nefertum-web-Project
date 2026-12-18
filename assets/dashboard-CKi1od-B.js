const x=()=>window.__nefertumAdminApi;let i=null,h="30D",d=null,D=[],f=!1,O=[],R=null;function I(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function m(){if(!(!I()||f)){f=!0;try{const[a,t]=await Promise.all([fetch(`/api/analytics?range=${encodeURIComponent(h)}&channel=all`),fetch("/api/commissions")]);if(a.ok&&(d=await a.json()),t.ok){const l=await t.json();D=Array.isArray(l.commissions)?l.commissions:[]}}catch{}finally{f=!1,u()}}}function u(){if(!i)return;const a=x();if(!a)return;const{escapeHtml:t,formatBDT:l,formatCompactBDT:M,formatNum:r,formatDateTime:N,iconSvg:p,statusPill:T}=a,_=i.contains(document.activeElement)&&document.activeElement.closest?.("tr[data-href]")?.dataset?.href||"";if(window.__adminAuthenticated&&window.__adminRole==="worker"){i.innerHTML=`<div class="card"><div class="empty">${p("alert")}<b>Operations Dashboard Restricted</b><span>Staff accounts operate in Orders, Products, and Messages.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const c=Array.isArray(a.$.orders)?a.$.orders:[],g=Array.isArray(a.$.products)?a.$.products:[],b=Number(d?.totalRevenue??c.filter(e=>a.normalizeOrderStatus(e.status)!=="cancelled").reduce((e,s)=>e+a.orderTotal(s),0))||0,n=Number(d?.totalOrders??c.filter(e=>a.normalizeOrderStatus(e.status)!=="cancelled").length)||0,C=n>0?Math.round(Number(d?.aov??b/n)||0):0,L=Number(d?.cancelledOrders??c.filter(e=>a.normalizeOrderStatus(e.status)==="cancelled").length)||0,E=g.filter(e=>Number(e.stock||0)<=Number(e.reorderAt??5)).length,y=c.filter(e=>!["delivered","cancelled"].includes(a.normalizeOrderStatus(e.status))).length,$=c.filter(e=>a.normalizeOrderStatus(e.status)==="delivered").length,k=n>0?Math.round($/n*100):0,o=Array.isArray(d?.series)?d.series:[],H=Math.max(1,...o.map(e=>Number(e.revenue)||0)),w=Array.isArray(d?.channels)?d.channels:[],A=Array.isArray(d?.weekdayHistogram)&&d.weekdayHistogram.length===7?d.weekdayHistogram:[0,0,0,0,0,0,0],S=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],P=Math.max(1,...A),j=D.filter(e=>!["completed","cancelled"].includes(String(e.status||"").toLowerCase())).length,B=Math.max(0,Math.min(100,k)),z=o.length?o.slice(-12).map(e=>{const s=Number(e.revenue)||0,v=Math.max(6,Math.round(s/H*100));return`
          <div class="db-col is-on" title="${t(e.date)}: ${l(s)} (${r(e.orders)} orders)">
            <div class="db-col__track">
              <div class="db-col__fill" style="top:${100-v}%"></div>
            </div>
            <span class="db-col__x">${t(String(e.date||"").slice(-5))}</span>
          </div>`}).join(""):`<div class="empty" style="grid-column:1/-1;padding:36px 12px">${p("chart")}<b>No orders recorded in ${t(h)}</b><span>Storefront revenue in BDT (\u09F3) appears here as orders arrive.</span></div>`,U=c.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Patron</th><th>Status</th><th class="num">Total (\u09F3)</th></tr></thead><tbody>${c.slice(0,6).map(e=>`
        <tr data-href="#/orders/${encodeURIComponent(e.orderRef||String(e.id).replace(/^#/,""))}" role="button" tabindex="0" aria-label="Open order ${t(e.orderRef||e.id)}">
          <td class="ord-id"><b>${t(e.orderRef||e.id)}</b></td>
          <td>${t(e.customerName||"Atelier Patron")}</td>
          <td>${T(e.status)}</td>
          <td class="num"><b>${l(a.orderTotal(e))}</b></td>
        </tr>`).join("")}</tbody></table></div>`:`<div class="empty">${p("cart")}<b>No orders yet</b><span>Completed checkouts from the storefront will appear here.</span></div>`,q=w.length?`<div class="db-legend">${w.map((e,s)=>`
        <button type="button" data-ch="${t(e.channel)}">
          <i style="--c:var(--c${s%5+1})"></i>
          <span class="db-legend__l">${t(String(e.channel||"cod").toUpperCase())} (${r(e.orders)})</span>
          <span class="db-legend__v">${l(e.revenue)}</span>
        </button>`).join("")}</div>`:'<p class="card__sub">No payment channel activity recorded yet for this window.</p>';i.innerHTML=`
    <div class="toolbar db-bar">
      <div class="db-asof">${p("clock")}<span>Dhaka Atelier \xB7 Updated ${t(N(Date.now()))}</span></div>
      <div class="seg" role="tablist" aria-label="Time window" data-db-range>
        ${["7D","30D","90D","12M"].map(e=>`<button type="button" data-value="${e}" aria-selected="${e===h}">${e}</button>`).join("")}
      </div>
      <div class="toolbar__end">
        <button class="btn btn--sm" type="button" data-db-refresh>Refresh</button>
        <a class="btn btn--sm btn--primary" href="#/orders">Manage Orders</a>
      </div>
    </div>

    <div class="db">
      <div class="db-kpis">
        <article class="card db-kpi tile--sky">
          <div class="stat__label">Net Revenue (${t(h)})</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${l(b)}</div>
              <div class="stat__meta"><span>${r(n)} active orders</span></div>
            </div>
          </div>
          <a class="more-link" href="#/analytics">Open Analytics \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Average Order Value</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${l(C)}</div>
              <div class="stat__meta"><span>${r(L)} cancelled</span></div>
            </div>
          </div>
          <a class="more-link" href="#/orders">View Order Ledger \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Active Dispatch Queue</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${r(y)}</div>
              <div class="stat__meta"><span>${r(j)} atelier commissions</span></div>
            </div>
          </div>
          <a class="more-link" href="#/automations">Commission Workflow \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Catalog &amp; Stock Alerts</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${r(g.length)}</div>
              <div class="stat__meta"><span>${r(E)} low stock SKUs</span></div>
            </div>
          </div>
          <a class="more-link" href="#/products">Inspect Inventory \u2192</a>
        </article>
      </div>

      <article class="card db-perf">
        <header class="card__head">
          <h2 class="card__title">Fulfillment Rate</h2>
          <span class="pill pill--blue">${r($)} / ${r(n)} delivered</span>
        </header>
        <div class="db-gauge">
          <svg viewBox="0 0 220 124" aria-hidden="true">
            <defs>
              <linearGradient id="db-gauge-g" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="var(--primary-2)"/>
                <stop offset="100%" stop-color="var(--primary)"/>
              </linearGradient>
            </defs>
            <path class="db-g-track" d="M 24 106 A 86 86 0 0 1 196 106" pathLength="100"/>
            <path class="db-g-arc" d="M 24 106 A 86 86 0 0 1 196 106" pathLength="100" style="stroke-dasharray:${B} 100"/>
          </svg>
          <div class="db-gauge__c">
            <b>${k}%</b>
            <small>Delivered share</small>
          </div>
        </div>
        <div class="db-note">
          <h3>${n>0?"Dhaka Atelier Operations Active":"Ready for Storefront Orders"}</h3>
          <p>${n>0?`${r(y)} active orders are progressing through verification, packing, and courier dispatch.`:"No orders placed yet. Storefront orders sync here in real time."}</p>
        </div>
      </article>

      <article class="card db-an">
        <header class="card__head">
          <h2 class="card__title">Revenue Trend (BDT)</h2>
          <span class="db-an__sum">${M(b)} across ${r(o.length)} period${o.length===1?"":"s"}</span>
        </header>
        <div class="db-chart">
          <div class="db-plot">
            <div class="db-cols" style="grid-template-columns:repeat(${Math.max(1,Math.min(12,o.length))},minmax(0,1fr))">
              ${z}
            </div>
          </div>
        </div>
      </article>

      <article class="card db-heatc">
        <header class="card__head">
          <h2 class="card__title">Recent Storefront Orders</h2>
          <div class="card__actions"><a class="link-btn" href="#/orders">All orders</a></div>
        </header>
        ${U}
      </article>

      <article class="card db-vis">
        <header class="card__head">
          <h2 class="card__title">Payment Channels &amp; Weekly Pace</h2>
        </header>
        ${q}
        <div style="margin-top:16px">
          <div class="stat__label" style="margin-bottom:8px">Orders by Day (Dhaka Time)</div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-items:end;height:72px">
            ${A.map((e,s)=>`<div style="display:grid;gap:4px;justify-items:center;height:100%;align-content:end">
                <div style="width:100%;height:${e>0?Math.max(14,Math.round(e/P*100)):6}%;background:${e>0?"var(--primary)":"var(--well)"};border-radius:6px" title="${S[s]}: ${e} orders"></div>
                <small style="font-size:11px;color:var(--faint)">${S[s]}</small>
              </div>`).join("")}
          </div>
        </div>
      </article>
    </div>
  `,i.querySelectorAll("[data-db-range] button").forEach(e=>{e.addEventListener("click",()=>{const s=e.dataset.value||"30D";s!==h&&(h=s,m())})}),i.querySelector("[data-db-refresh]")?.addEventListener("click",()=>{window.syncNefertumStore?.(),m()}),i.querySelectorAll("tr[data-href]").forEach(e=>{const s=()=>{location.hash=e.dataset.href};e.addEventListener("click",s),e.addEventListener("keydown",v=>{(v.key==="Enter"||v.key===" ")&&(v.preventDefault(),s())})}),_&&Array.from(i.querySelectorAll("tr[data-href]")).find(s=>s.dataset.href===_)?.focus?.()}const F={title:"Dashboard",mount(a){i=a;const t=x();t&&(O.push(t.subscribeStore("orders",u)),O.push(t.subscribeStore("products",u))),R=()=>m(),window.addEventListener("nefertum:admin-auth",R)},enter(){u(),m()},leave(){}};export{F as page};
