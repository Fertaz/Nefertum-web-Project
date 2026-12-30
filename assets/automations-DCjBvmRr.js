const g=()=>window.__nefertumAdminApi,q=24;let i=null,u=null,p=[],f="all",m=0,A=[],C=null,r=null,_=null;const k=["submitted","consulting","compounding","completed","cancelled"],y={submitted:"Submitted",consulting:"Consulting",compounding:"Compounding",completed:"Completed",cancelled:"Cancelled"},P={submitted:"amber",consulting:"blue",compounding:"sea",completed:"mint",cancelled:"coral"},h=t=>String(t.status||"submitted").toLowerCase();function L(){return f==="all"?p:p.filter(t=>h(t)===f)}async function S(){if(window.__adminAuthenticated)try{const t=await fetch("/api/commissions");if(!t.ok)return;const e=await t.json();p=Array.isArray(e.commissions)?e.commissions:[],w()}catch{}}async function E(t,e,a){const c=g(),d=p.find(s=>s.id===t),l=d?h(d):null;a&&(a.disabled=!0);try{const s=await fetch(`/api/admin/commissions/${encodeURIComponent(t)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:e})}),n=await s.json().catch(()=>({}));if(!s.ok){a&&l&&(a.value=l),c?.toast(n.error||"Failed to update commission status",{ico:"alert"});return}c?.toast(`Commission ${t} marked ${e.toUpperCase()}.`,{ico:"check"}),await S(),window.syncNefertumStore?.()}catch{a&&l&&(a.value=l),c?.toast("Network error updating commission",{ico:"alert"})}finally{a&&a.isConnected&&(a.disabled=!1)}}function x(t){return r&&r.shell&&i.contains(r.shell)?!0:(_=null,i.innerHTML=`
    <div class="au-list" data-cm-shell>
      <div class="statbar">
        <article class="card au-stat">
          <div class="stat__label">Total Commissions</div>
          <div class="stat__val" data-cm-stat="total">0</div>
          <div class="stat__meta"><span>Persisted in /api/commissions</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">In Progress</div>
          <div class="stat__val" data-cm-stat="active">0</div>
          <div class="stat__meta"><span>Submitted, consulting, compounding</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Completed Formulations</div>
          <div class="stat__val" data-cm-stat="completed">0</div>
          <div class="stat__meta"><span>Ready for patron delivery</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Low-Stock Triggers</div>
          <div class="stat__val" data-cm-stat="low">0</div>
          <div class="stat__meta"><span>SKUs at or below threshold</span></div>
        </article>
      </div>

      <div class="toolbar" data-cm-toolbar>
        <div class="seg" role="tablist" aria-label="Commission stage filter">
          <button type="button" data-cm-filter="all" aria-selected="${f==="all"}">All</button>
          ${k.map(e=>`<button type="button" data-cm-filter="${e}" aria-selected="${f===e}">${y[e]}</button>`).join("")}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cm-refresh>Refresh</button>
        </div>
      </div>

      <div data-cm-body></div>
      <div data-cm-lowstock></div>
    </div>
  `,r={shell:i.querySelector("[data-cm-shell]"),toolbar:i.querySelector("[data-cm-toolbar]"),statTotal:i.querySelector('[data-cm-stat="total"]'),statActive:i.querySelector('[data-cm-stat="active"]'),statCompleted:i.querySelector('[data-cm-stat="completed"]'),statLow:i.querySelector('[data-cm-stat="low"]'),filterButtons:Array.from(i.querySelectorAll("[data-cm-filter]")),body:i.querySelector("[data-cm-body]"),lowStock:i.querySelector("[data-cm-lowstock]")},!!t)}function M(t,e){const{escapeHtml:a,formatDateTime:c,iconSvg:d,pillHtml:l}=e,s=h(t),n=new Date(t.createdAt||Date.now()).getTime();return`<article class="card au-card ${s==="cancelled"?"is-off":""}">
    <div class="au-card__top">
      <div class="au-kind">${d("spark")}</div>
      <div class="au-card__name">
        <h3>${a(t.patronName||"Atelier Patron")}</h3>
        <p>${a(t.accordFamily||"Signature Accord")} \xB7 ${a(t.occasion||"Custom Series")}</p>
      </div>
      ${l(y[s]||s,P[s]||"gray")}
    </div>
    <dl class="au-card__stats">
      <div><dt>Phone</dt><dd>${a(t.phone||"\u2014")}</dd></div>
      <div><dt>Inscription</dt><dd>${a(t.inscription||"None")}</dd></div>
      <div><dt>Submitted</dt><dd>${a(c(n))}</dd></div>
    </dl>
    ${t.notes?`<p class="card__sub">${a(t.notes)}</p>`:""}
    <div class="au-card__foot">
      <span class="card__sub">${a(t.id)}</span>
      <select class="select" style="width:auto;height:32px;font-size:12px" data-comm-id="${a(t.id)}" aria-label="Commission stage for ${a(t.patronName||t.id)}">
        ${k.map(o=>`<option value="${o}" ${s===o?"selected":""}>${y[o]}</option>`).join("")}
      </select>
    </div>
  </article>`}function $(t=!1){if(!i)return;const e=g();if(!e)return;x(e);for(const v of r.filterButtons){const I=(v.dataset.cmFilter||"all")===f;v.setAttribute("aria-selected",String(I))}const{formatNum:a,emptyState:c}=e,d=L(),l=Math.max(1,Math.ceil(d.length/24));if(m>=l&&(m=l-1),m<0&&(m=0),!d.length){r.body.innerHTML=c("No atelier commissions yet","Custom series fragrance briefs from the storefront appear here.","spark");return}const s=m*24,n=Math.min(s+24,d.length),o=d.slice(s,n),b=l>1?`<nav class="toolbar" data-cm-pager aria-label="Commission pagination" style="margin-top:12px">
        <span class="card__sub" data-cm-page-info>Showing ${a(s+1)}\u2013${a(n)} of ${a(d.length)} \xB7 Page ${m+1} of ${l}</span>
        <div class="toolbar__end" style="gap:6px">
          <button type="button" class="btn btn--sm" data-cm-prev ${m<=0?"disabled":""}>Prev</button>
          <button type="button" class="btn btn--sm" data-cm-next ${m>=l-1?"disabled":""}>Next</button>
        </div>
      </nav>`:"";r.body.innerHTML=`<div class="au-grid">${o.map(v=>M(v,e)).join("")}</div>${b}`,t&&r.toolbar&&r.toolbar.getBoundingClientRect().top<0&&r.toolbar.scrollIntoView({behavior:"auto",block:"start"})}function H(t,e){const{escapeHtml:a,formatNum:c,iconSvg:d,pillHtml:l}=e,s=t.slice(0,8),n=s.map(o=>`${o.id}|${o.name}|${o.sku}|${o.stock}|${o.reorderAt??5}`).join(";;");n!==_&&(_=n,r.lowStock.innerHTML=s.length?`<div class="card"><header class="card__head"><h2 class="card__title">Low-Stock Replenishment Alerts</h2><a class="link-btn" href="#/products">Manage Inventory</a></header>
        <ul class="au-runs">${s.map(o=>`
          <li>
            <span class="au-kind">${d("alert")}</span>
            <div class="au-runs__who"><b>${a(o.name)}</b><small class="mono">${a(o.sku)} \xB7 Reorder at ${c(o.reorderAt??5)}</small></div>
            ${l(`${c(o.stock)} left`,Number(o.stock||0)<=0?"coral":"amber")}
          </li>`).join("")}
        </ul></div>`:"")}function w(){if(!i)return;const t=g();if(!t)return;x(t);const a=(Array.isArray(t.$.products)?t.$.products:[]).filter(n=>Number(n.stock||0)<=Number(n.reorderAt??5));let c=0,d=0;for(const n of p){const o=h(n);o==="completed"?d+=1:o!=="cancelled"&&(c+=1)}const{formatNum:l}=t,s=(n,o)=>{const b=l(o);n&&n.textContent!==b&&(n.textContent=b)};s(r.statTotal,p.length),s(r.statActive,c),s(r.statCompleted,d),s(r.statLow,a.length),$(!1),H(a,t)}function N(t){const e=t.target.closest?.("[data-cm-filter]");if(e&&i?.contains(e)){const a=e.dataset.cmFilter||"all";(a!==f||m!==0)&&(f=a,m=0,$(!1));return}if(t.target.closest?.("[data-cm-refresh]")){S();return}if(t.target.closest?.("[data-cm-prev]")){m>0&&(m-=1,$(!0));return}if(t.target.closest?.("[data-cm-next]")){const a=L().length,c=Math.max(0,Math.ceil(a/24)-1);m<c&&(m+=1,$(!0))}}function T(t){const e=t.target.closest?.("select[data-comm-id]");e&&i?.contains(e)&&E(e.dataset.commId,e.value,e)}const R={title:"Automations & Atelier Workflow",mount(t){u&&u!==t&&(u.removeEventListener("click",N),u.removeEventListener("change",T),u=null),i=t,r=null,_=null,u!==t&&(t.addEventListener("click",N),t.addEventListener("change",T),u=t);const e=g();if(e){const a=()=>{i&&!i.hidden&&w()};A.push(e.subscribeStore("products",a)),A.push(e.subscribeStore("boards",a))}C=()=>S(),window.addEventListener("nefertum:admin-auth",C)},enter(){w(),S()},leave(){}};export{R as page};
