const T=()=>window.__nefertumAdminApi;let l=null,p="30D",i=null,b=[],g=!1,c=null,m=!1,k=[],L=null;function V(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function w(t=!1){if(!V()||g&&!t)return;let s=!1;if(!t){if(window.__nefertumSyncPromise)try{await window.__nefertumSyncPromise}catch{}const n=Number(window.__nefertumStoreSyncedAt||0);Array.isArray(window.__nefertumCommissions)&&n>0&&Date.now()-n<5e3&&(b=window.__nefertumCommissions,s=!0)}if(c)try{c.abort()}catch{}const d=new AbortController;c=d,g=!0;try{const n=[fetch(`/api/analytics?range=${encodeURIComponent(p)}&channel=all`,{signal:d.signal})];s||n.push(fetch("/api/commissions",{signal:d.signal}));const[r,f]=await Promise.all(n);if(r&&r.ok&&(i=await r.json()),f&&f.ok){const u=await f.json();b=Array.isArray(u.commissions)?u.commissions:[],window.__nefertumCommissions=b}}catch(n){n?.name}finally{c===d&&(c=null,g=!1),m&&_()}}function _(){if(!l||!m)return;const t=T();if(!t)return;const{escapeHtml:s,formatBDT:d,formatCompactBDT:n,formatNum:r,formatDateTime:f,iconSvg:u,statusPill:H}=t,A=l.contains(document.activeElement)&&document.activeElement.closest?.("tr[data-href]")?.dataset?.href||"";if(window.__adminAuthenticated&&window.__adminRole==="worker"){l.innerHTML=`<div class="card"><div class="empty">${u("alert")}<b>Operations Dashboard Restricted</b><span>Staff accounts operate in Orders, Products, and Messages.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const v=Array.isArray(t.$.orders)?t.$.orders:[],S=Array.isArray(t.$.products)?t.$.products:[],$=Number(i?.totalRevenue??v.filter(e=>t.normalizeOrderStatus(e.status)!=="cancelled").reduce((e,a)=>e+t.orderTotal(a),0))||0,o=Number(i?.totalOrders??v.filter(e=>t.normalizeOrderStatus(e.status)!=="cancelled").length)||0,P=o>0?Math.round(Number(i?.aov??$/o)||0):0,E=Number(i?.cancelledOrders??v.filter(e=>t.normalizeOrderStatus(e.status)==="cancelled").length)||0,j=S.filter(e=>Number(e.stock||0)<=Number(e.reorderAt??5)).length,D=v.filter(e=>!["delivered","cancelled"].includes(t.normalizeOrderStatus(e.status))).length,x=v.filter(e=>t.normalizeOrderStatus(e.status)==="delivered").length,O=o>0?Math.round(x/o*100):0,h=Array.isArray(i?.series)?i.series:[],B=Math.max(1,...h.map(e=>Number(e.revenue)||0)),R=Array.isArray(i?.channels)?i.channels:[],M=Array.isArray(i?.weekdayHistogram)&&i.weekdayHistogram.length===7?i.weekdayHistogram:[0,0,0,0,0,0,0],C=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],z=Math.max(1,...M),q=b.filter(e=>!["completed","cancelled"].includes(String(e.status||"").toLowerCase())).length,U=Math.max(0,Math.min(100,O)),I=h.length?h.slice(-12).map(e=>{const a=Number(e.revenue)||0,N=Math.max(6,Math.round(a/B*100));return`
          <div class="db-col is-on" title="${s(e.date)}: ${d(a)} (${r(e.orders)} orders)">
            <div class="db-col__track">
              <div class="db-col__fill" style="top:${100-N}%"></div>
            </div>
            <span class="db-col__x">${s(String(e.date||"").slice(-5))}</span>
          </div>`}).join(""):`<div class="empty" style="grid-column:1/-1;padding:36px 12px">${u("chart")}<b>No orders recorded in ${s(p)}</b><span>Storefront revenue in BDT (\u09F3) appears here as orders arrive.</span></div>`,F=v.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Patron</th><th>Status</th><th class="num">Total (\u09F3)</th></tr></thead><tbody>${v.slice(0,6).map(e=>`
        <tr data-href="#/orders/${encodeURIComponent(e.orderRef||String(e.id).replace(/^#/,""))}" role="button" tabindex="0" aria-label="Open order ${s(e.orderRef||e.id)}">
          <td class="ord-id"><b>${s(e.orderRef||e.id)}</b></td>
          <td>${s(e.customerName||"Atelier Patron")}</td>
          <td>${H(e.status)}</td>
          <td class="num"><b>${d(t.orderTotal(e))}</b></td>
        </tr>`).join("")}</tbody></table></div>`:`<div class="empty">${u("cart")}<b>No orders yet</b><span>Completed checkouts from the storefront will appear here.</span></div>`,G=R.length?`<div class="db-legend">${R.map((e,a)=>`
        <button type="button" data-ch="${s(e.channel)}">
          <i style="--c:var(--c${a%5+1})"></i>
          <span class="db-legend__l">${s(String(e.channel||"cod").toUpperCase())} (${r(e.orders)})</span>
          <span class="db-legend__v">${d(e.revenue)}</span>
        </button>`).join("")}</div>`:'<p class="card__sub">No payment channel activity recorded yet for this window.</p>';l.innerHTML=`
    <div class="toolbar db-bar">
      <div class="db-asof">${u("clock")}<span>Dhaka Atelier \xB7 Updated ${s(f(Date.now()))}</span></div>
      <div class="seg" role="tablist" aria-label="Time window" data-db-range>
        ${["7D","30D","90D","12M"].map(e=>`<button type="button" data-value="${e}" aria-selected="${e===p}">${e}</button>`).join("")}
      </div>
      <div class="toolbar__end">
        <button class="btn btn--sm" type="button" data-db-refresh>Refresh</button>
        <a class="btn btn--sm btn--primary" href="#/orders">Manage Orders</a>
      </div>
    </div>

    <div class="db">
      <div class="db-kpis">
        <article class="card db-kpi tile--sky">
          <div class="stat__label">Net Revenue (${s(p)})</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${d($)}</div>
              <div class="stat__meta"><span>${r(o)} active orders</span></div>
            </div>
          </div>
          <a class="more-link" href="#/analytics">Open Analytics \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Average Order Value</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${d(P)}</div>
              <div class="stat__meta"><span>${r(E)} cancelled</span></div>
            </div>
          </div>
          <a class="more-link" href="#/orders">View Order Ledger \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Active Dispatch Queue</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${r(D)}</div>
              <div class="stat__meta"><span>${r(q)} atelier commissions</span></div>
            </div>
          </div>
          <a class="more-link" href="#/automations">Commission Workflow \u2192</a>
        </article>

        <article class="card db-kpi">
          <div class="stat__label">Catalog &amp; Stock Alerts</div>
          <div class="db-kpi__row">
            <div class="db-kpi__fig">
              <div class="stat__val">${r(S.length)}</div>
              <div class="stat__meta"><span>${r(j)} low stock SKUs</span></div>
            </div>
          </div>
          <a class="more-link" href="#/products">Inspect Inventory \u2192</a>
        </article>
      </div>

      <article class="card db-perf">
        <header class="card__head">
          <h2 class="card__title">Fulfillment Rate</h2>
          <span class="pill pill--blue">${r(x)} / ${r(o)} delivered</span>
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
            <path class="db-g-arc" d="M 24 106 A 86 86 0 0 1 196 106" pathLength="100" style="stroke-dasharray:${U} 100"/>
          </svg>
          <div class="db-gauge__c">
            <b>${O}%</b>
            <small>Delivered share</small>
          </div>
        </div>
        <div class="db-note">
          <h3>${o>0?"Dhaka Atelier Operations Active":"Ready for Storefront Orders"}</h3>
          <p>${o>0?`${r(D)} active orders are progressing through verification, packing, and courier dispatch.`:"No orders placed yet. Storefront orders sync here in real time."}</p>
        </div>
      </article>

      <article class="card db-an">
        <header class="card__head">
          <h2 class="card__title">Revenue Trend (BDT)</h2>
          <span class="db-an__sum">${n($)} across ${r(h.length)} period${h.length===1?"":"s"}</span>
        </header>
        <div class="db-chart">
          <div class="db-plot">
            <div class="db-cols" style="grid-template-columns:repeat(${Math.max(1,Math.min(12,h.length))},minmax(0,1fr))">
              ${I}
            </div>
          </div>
        </div>
      </article>

      <article class="card db-heatc">
        <header class="card__head">
          <h2 class="card__title">Recent Storefront Orders</h2>
          <div class="card__actions"><a class="link-btn" href="#/orders">All orders</a></div>
        </header>
        ${F}
      </article>

      <article class="card db-vis">
        <header class="card__head">
          <h2 class="card__title">Payment Channels &amp; Weekly Pace</h2>
        </header>
        ${G}
        <div style="margin-top:16px">
          <div class="stat__label" style="margin-bottom:8px">Orders by Day (Dhaka Time)</div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-items:end;height:72px">
            ${M.map((e,a)=>`<div style="display:grid;gap:4px;justify-items:center;height:100%;align-content:end">
                <div style="width:100%;height:${e>0?Math.max(14,Math.round(e/z*100)):6}%;background:${e>0?"var(--primary)":"var(--well)"};border-radius:6px" title="${C[a]}: ${e} orders"></div>
                <small style="font-size:11px;color:var(--faint)">${C[a]}</small>
              </div>`).join("")}
          </div>
        </div>
      </article>
    </div>
  `,l.querySelectorAll("[data-db-range] button").forEach(e=>{e.addEventListener("click",()=>{const a=e.dataset.value||"30D";a!==p&&(p=a,w(!0))})}),l.querySelector("[data-db-refresh]")?.addEventListener("click",()=>{window.syncNefertumStore?.(),w(!0)});const y=l.querySelector(".db-heatc tbody");y?.addEventListener("click",e=>{const a=e.target.closest("tr[data-href]");a&&(location.hash=a.dataset.href)}),y?.addEventListener("keydown",e=>{if(e.key!=="Enter"&&e.key!==" ")return;const a=e.target.closest("tr[data-href]");a&&(e.preventDefault(),location.hash=a.dataset.href)}),A&&y&&Array.from(y.querySelectorAll("tr[data-href]")).find(a=>a.dataset.href===A)?.focus?.()}const W={title:"Dashboard",mount(t){l=t;const s=T();s&&(k.push(s.subscribeStore("orders",()=>{m&&_()})),k.push(s.subscribeStore("products",()=>{m&&_()})),k.push(s.subscribeStore("boards",()=>{Array.isArray(window.__nefertumCommissions)&&(b=window.__nefertumCommissions),m&&_()}))),L=()=>{m&&w(!1)},window.addEventListener("nefertum:admin-auth",L)},enter(){m=!0,_(),w(!1)},leave(){if(m=!1,c){try{c.abort()}catch{}c=null,g=!1}l&&(l.innerHTML="")}};export{W as page};
