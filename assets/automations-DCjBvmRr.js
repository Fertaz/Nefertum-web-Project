const v=()=>window.__nefertumAdminApi;let o=null,r=[],l="all",h=[],$=null;const g=["submitted","consulting","compounding","completed","cancelled"],_={submitted:"Submitted",consulting:"Consulting",compounding:"Compounding",completed:"Completed",cancelled:"Cancelled"},L={submitted:"amber",consulting:"blue",compounding:"sea",completed:"mint",cancelled:"coral"};async function m(){if(window.__adminAuthenticated)try{const s=await fetch("/api/commissions");if(!s.ok)return;const a=await s.json();r=Array.isArray(a.commissions)?a.commissions:[],c()}catch{}}async function N(s,a){const e=v();try{const n=await fetch(`/api/admin/commissions/${encodeURIComponent(s)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:a})}),d=await n.json().catch(()=>({}));if(!n.ok){e?.toast(d.error||"Failed to update commission status",{ico:"alert"});return}e?.toast(`Commission ${s} marked ${a.toUpperCase()}.`,{ico:"check"}),await m(),window.syncNefertumStore?.()}catch{e?.toast("Network error updating commission",{ico:"alert"})}}function c(){if(!o)return;const s=v();if(!s)return;const{escapeHtml:a,formatNum:e,formatDateTime:n,iconSvg:d,pillHtml:b,emptyState:S}=s,u=(Array.isArray(s.$.products)?s.$.products:[]).filter(t=>Number(t.stock||0)<=Number(t.reorderAt??5)),w=r.filter(t=>!["completed","cancelled"].includes(String(t.status||"").toLowerCase())),y=r.filter(t=>String(t.status||"").toLowerCase()==="completed"),f=r.filter(t=>l==="all"?!0:String(t.status||"submitted").toLowerCase()===l),A=f.length?`<div class="au-grid">${f.map(t=>{const i=String(t.status||"submitted").toLowerCase(),k=new Date(t.createdAt||Date.now()).getTime();return`<article class="card au-card ${i==="cancelled"?"is-off":""}">
          <div class="au-card__top">
            <div class="au-kind">${d("spark")}</div>
            <div class="au-card__name">
              <h3>${a(t.patronName||"Atelier Patron")}</h3>
              <p>${a(t.accordFamily||"Signature Accord")} \xB7 ${a(t.occasion||"Custom Series")}</p>
            </div>
            ${b(_[i]||i,L[i]||"gray")}
          </div>
          <dl class="au-card__stats">
            <div><dt>Phone</dt><dd>${a(t.phone||"\u2014")}</dd></div>
            <div><dt>Inscription</dt><dd>${a(t.inscription||"None")}</dd></div>
            <div><dt>Submitted</dt><dd>${a(n(k))}</dd></div>
          </dl>
          ${t.notes?`<p class="card__sub">${a(t.notes)}</p>`:""}
          <div class="au-card__foot">
            <span class="card__sub">${a(t.id)}</span>
            <select class="select" style="width:auto;height:32px;font-size:12px" data-comm-id="${a(t.id)}" aria-label="Commission stage for ${a(t.patronName||t.id)}">
              ${g.map(p=>`<option value="${p}" ${i===p?"selected":""}>${_[p]}</option>`).join("")}
            </select>
          </div>
        </article>`}).join("")}</div>`:S("No atelier commissions yet","Custom series fragrance briefs from the storefront appear here.","spark"),C=u.length?`<div class="card"><header class="card__head"><h2 class="card__title">Low-Stock Replenishment Alerts</h2><a class="link-btn" href="#/products">Manage Inventory</a></header>
        <ul class="au-runs">${u.slice(0,8).map(t=>`
          <li>
            <span class="au-kind">${d("alert")}</span>
            <div class="au-runs__who"><b>${a(t.name)}</b><small class="mono">${a(t.sku)} \xB7 Reorder at ${e(t.reorderAt??5)}</small></div>
            ${b(`${e(t.stock)} left`,Number(t.stock||0)<=0?"coral":"amber")}
          </li>`).join("")}
        </ul></div>`:"";o.innerHTML=`
    <div class="au-list">
      <div class="statbar">
        <article class="card au-stat">
          <div class="stat__label">Total Commissions</div>
          <div class="stat__val">${e(r.length)}</div>
          <div class="stat__meta"><span>Persisted in /api/commissions</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">In Progress</div>
          <div class="stat__val">${e(w.length)}</div>
          <div class="stat__meta"><span>Submitted, consulting, compounding</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Completed Formulations</div>
          <div class="stat__val">${e(y.length)}</div>
          <div class="stat__meta"><span>Ready for patron delivery</span></div>
        </article>
        <article class="card au-stat">
          <div class="stat__label">Low-Stock Triggers</div>
          <div class="stat__val">${e(u.length)}</div>
          <div class="stat__meta"><span>SKUs at or below threshold</span></div>
        </article>
      </div>

      <div class="toolbar">
        <div class="seg" role="tablist" aria-label="Commission stage filter">
          <button type="button" data-cm-filter="all" aria-selected="${l==="all"}">All</button>
          ${g.map(t=>`<button type="button" data-cm-filter="${t}" aria-selected="${l===t}">${_[t]}</button>`).join("")}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cm-refresh>Refresh</button>
        </div>
      </div>

      ${A}
      ${C}
    </div>
  `,o.querySelectorAll("[data-cm-filter]").forEach(t=>{t.addEventListener("click",()=>{l=t.dataset.cmFilter||"all",c()})}),o.querySelector("[data-cm-refresh]")?.addEventListener("click",m),o.querySelectorAll("[data-comm-id]").forEach(t=>{t.addEventListener("change",i=>{N(i.target.dataset.commId,i.target.value)})})}const T={title:"Automations & Atelier Workflow",mount(s){o=s;const a=v();a&&(h.push(a.subscribeStore("products",c)),h.push(a.subscribeStore("boards",c))),$=()=>m(),window.addEventListener("nefertum:admin-auth",$)},enter(){c(),m()},leave(){}};export{T as page};
