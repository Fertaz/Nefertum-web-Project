const S=()=>window.__nefertumAdminApi;let c=null,v="30D",d=null,x=[],b=!1,D=[],O=null;function I(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function p(){if(!(!I()||b)){b=!0;try{const[a,t]=await Promise.all([fetch(`/api/analytics?range=${encodeURIComponent(v)}&channel=all`),fetch("/api/commissions")]);if(a.ok&&(d=await a.json()),t.ok){const i=await t.json();x=Array.isArray(i.commissions)?i.commissions:[]}}catch{}finally{b=!1,m()}}}function m(){if(!c)return;const a=S();if(!a)return;const{escapeHtml:t,formatBDT:i,formatCompactBDT:M,formatNum:s,formatDateTime:R,iconSvg:h,statusPill:N}=a;if(window.__adminAuthenticated&&window.__adminRole==="worker"){c.innerHTML=`<div class="card"><div class="empty">${h("alert")}<b>Operations Dashboard Restricted</b><span>Staff accounts operate in Orders, Products, and Messages.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const n=Array.isArray(a.$.orders)?a.$.orders:[],_=Array.isArray(a.$.products)?a.$.products:[],u=Number(d?.totalRevenue??n.filter(e=>a.normalizeOrderStatus(e.status)!=="cancelled").reduce((e,r)=>e+a.orderTotal(r),0))||0,l=Number(d?.totalOrders??n.filter(e=>a.normalizeOrderStatus(e.status)!=="cancelled").length)||0,T=l>0?Math.round(Number(d?.aov??u/l)||0):0,C=Number(d?.cancelledOrders??n.filter(e=>a.normalizeOrderStatus(e.status)==="cancelled").length)||0,L=_.filter(e=>Number(e.stock||0)<=Number(e.reorderAt??5)).length,f=n.filter(e=>!["delivered","cancelled"].includes(a.normalizeOrderStatus(e.status))).length,g=n.filter(e=>a.normalizeOrderStatus(e.status)==="delivered").length,y=l>0?Math.round(g/l*100):0,o=Array.isArray(d?.series)?d.series:[],H=Math.max(1,...o.map(e=>Number(e.revenue)||0)),$=Array.isArray(d?.channels)?d.channels:[],k=Array.isArray(d?.weekdayHistogram)&&d.weekdayHistogram.length===7?d.weekdayHistogram:[0,0,0,0,0,0,0],w=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],P=Math.max(1,...k),j=x.filter(e=>!["completed","cancelled"].includes(String(e.status||"").toLowerCase())).length,B=Math.max(0,Math.min(100,y)),z=o.length?o.slice(-12).map(e=>{const r=Number(e.revenue)||0,A=Math.max(6,Math.round(r/H*100));return`
          <div class="db-col is-on" title="${t(e.date)}: ${i(r)} (${s(e.orders)} orders)">
            <div class="db-col__track">
              <div class="db-col__fill" style="top:${100-A}%"></div>
            </div>
            <span class="db-col__x">${t(String(e.date||"").slice(-5))}</span>
          </div>`}).join(""):`<div class="empty" style="grid-column:1/-1;padding:36px 12px">${h("chart")}<b>No orders recorded in ${t(v)}</b><span>Storefront revenue in BDT (\u09F3) appears here as orders arrive.</span></div>`,E=n.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Patron</th><th>Status</th><th class="num">Total (\u09F3)</th></tr></thead><tbody>${n.slice(0,6).map(e=>`
        <tr data-href="#/orders/${encodeURIComponent(e.orderRef||String(e.id).replace(/^#/,""))}">
          <td class="ord-id"><b>${t(e.orderRef||e.id)}</b></td>
          <td>${t(e.customerName||"Atelier Patron")}</td>
          <td>${N(e.status)}</td>
          <td class="num"><b>${i(a.orderTotal(e))}</b></td>
        </tr>`).join("")}</tbody></table></div>`:`<div class="empty">${h("cart")}<b>No orders yet</b><span>Completed checkouts from the storefront will appear here.</span></div>`,U=$.length?`<div class="db-legend">${$.map((e,r)=>`
        <button type="button" data-ch="${t(e.channel)}">
          <i style="--c:var(--c${r%5+1})"></i>
          <span class="db-legend__l">${t(String(e.channel||"cod").toUpperCase())} (${s(e.orders)})</span>
          <span class="db-legend__v">${i(e.revenue)}</span>
        </button>`).join("")}</div>`:'<p class="card__sub">No payment channel activity recorded yet for this window.</p>';c.innerHTML=`
    <div class="toolbar db-bar">
      <div class="db-asof">${h("clock")}<span>Dhaka Atelier \xB7 Updated ${t(R(Date.now()))}</span></div>
      <div class="seg" role="tablist" aria-label="Time window" data-db-range>
        ${["7D","30D","90D","12M"].map(e=>`<button type="button" data-value="${e}" aria-selected="${e===v}">${e}</button>`).join("")}
      </div>
      <div class="toolbar__end">
        <button class="btn btn--sm" type="button" data-db-refresh>Refresh</button>
        <a class="btn btn--sm btn--primary" href="#/orders">Manage Orders</a>
      </div>
    </div>

    <div class="db">
      <div class="db-kpis">
        <article class="card db-kpi tile--sky">
          <div class="stat__label">Net Revenue (${t(v)})</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${i(u)}</div>
              <div class="stat__meta"><span>${s(l)} active orders</span></div>
            </div>
          </div>
          <a class="more-link" href="#/analytics">Open Analytics \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Average Order Value</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${i(T)}</div>
              <div class="stat__meta"><span>${s(C)} cancelled</span></div>
            </div>
          </div>
          <a class="more-link" href="#/orders">View Order Ledger \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Active Dispatch Queue</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${s(f)}</div>
              <div class="stat__meta"><span>${s(j)} atelier commissions</span></div>
            </div>
          </div>
          <a class="more-link" href="#/automations">Commission Workflow \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Catalog &amp; Stock Alerts</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${s(_.length)}</div>
              <div class="stat__meta"><span>${s(L)} low stock SKUs</span></div>
            </div>
          </div>
          <a class="more-link" href="#/products">Inspect Inventory \u2192</a>
        </article>
      </div>

      <article class="card db-perf">
        <header class="card__head">
          <h2 class="card__title">Fulfillment Rate</h2>
          <span class="pill pill--blue">${s(g)} / ${s(l)} delivered</span>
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
            <b>${y}%</b>
            <small>Delivered share</small>
          </div>
        </div>
        <div class="db-note">
          <h3>${l>0?"Dhaka Atelier Operations Active":"Ready for Storefront Orders"}</h3>
          <p>${l>0?`${s(f)} active orders are progressing through verification, packing, and courier dispatch.`:"No orders placed yet. Storefront orders sync here in real time."}</p>
        </div>
      </article>

      <article class="card db-an">
        <header class="card__head">
          <h2 class="card__title">Revenue Trend (BDT)</h2>
          <span class="db-an__sum">${M(u)} across ${s(o.length)} period${o.length===1?"":"s"}</span>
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
        ${E}
      </article>

      <article class="card db-vis">
        <header class="card__head">
          <h2 class="card__title">Payment Channels &amp; Weekly Pace</h2>
        </header>
        ${U}
        <div style="margin-top:16px">
          <div class="stat__label" style="margin-bottom:8px">Orders by Day (Dhaka Time)</div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-items:end;height:72px">
            ${k.map((e,r)=>`<div style="display:grid;gap:4px;justify-items:center;height:100%;align-content:end">
                <div style="width:100%;height:${e>0?Math.max(14,Math.round(e/P*100)):6}%;background:${e>0?"var(--primary)":"var(--well)"};border-radius:6px" title="${w[r]}: ${e} orders"></div>
                <small style="font-size:11px;color:var(--faint)">${w[r]}</small>
              </div>`).join("")}
          </div>
        </div>
      </article>
    </div>
  `,c.querySelectorAll("[data-db-range] button").forEach(e=>{e.addEventListener("click",()=>{const r=e.dataset.value||"30D";r!==v&&(v=r,p())})}),c.querySelector("[data-db-refresh]")?.addEventListener("click",()=>{window.syncNefertumStore?.(),p()}),c.querySelectorAll("tr[data-href]").forEach(e=>{e.addEventListener("click",()=>{location.hash=e.dataset.href})})}const q={title:"Dashboard",mount(a){c=a;const t=S();t&&(D.push(t.subscribeStore("orders",m)),D.push(t.subscribeStore("products",m))),O=()=>p(),window.addEventListener("nefertum:admin-auth",O)},enter(){m(),p()},leave(){}};export{q as page};
