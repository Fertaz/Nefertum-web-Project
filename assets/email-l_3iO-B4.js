const _=()=>window.__nefertumAdminApi;let r=null,i=[],u="",w=null;function L(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function v(){if(L())try{const a=await fetch("/api/admin/newsletter");if(!a.ok)return;const s=await a.json();i=Array.isArray(s.subscribers)?s.subscribers:[];const n=_();n&&n.$&&(n.$.newsletterSubscribers=i),p()}catch{}}function p(){if(!r)return;const a=_();if(!a)return;const{escapeHtml:s,formatNum:n,formatDateTime:b,iconSvg:l,emptyState:f,exportCsv:h,csvEscape:S,pillHtml:$}=a;if(window.__adminAuthenticated&&window.__adminRole==="worker"){r.innerHTML=`<div class="card"><div class="empty">${l("alert")}<b>Newsletter Ledger Restricted</b><span>Only Administrators can view patron email subscribers.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const o=u.trim().toLowerCase(),c=i.filter(e=>o?`${e.email||""} ${e.source||""}`.toLowerCase().includes(o):!0),y=i[0]?.createdAt?b(new Date(i[0].createdAt).getTime()):"\u2014",d=new Map;for(const e of i){const t=e.source||"footer";d.set(t,(d.get(t)||0)+1)}const A=Array.from(d.entries()).sort((e,t)=>t[1]-e[1])[0]?.[0]||"footer",g=c.length?`<ul class="em-rows">${c.map(e=>{const t=new Date(e.consentedAt||e.createdAt||Date.now()).getTime();return`<li class="em-row">
          <div class="em-row__name">
            <span class="em-mail__from-av">${l("mail")}</span>
            <div><b>${s(e.email)}</b><small>ID: ${s(e.id||"sub")}</small></div>
          </div>
          <div class="em-row__status">${$("Consented","mint")}</div>
          <div class="em-row__aud"><span>${s(e.source||"footer")}</span></div>
          <div class="em-row__date"><span>${s(b(t))}</span></div>
          <div class="em-num"><span>Opt-In</span></div>
          <div class="em-num"><span>BDT Ledger</span></div>
          <div class="em-row__rev em-num"><span>Active</span></div>
        </li>`}).join("")}</ul>`:f("No newsletter subscribers yet",o?"No matching email address or source.":"Subscribers opting in from the storefront footer appear here.","mail");r.innerHTML=`
    <div class="statbar em-stats">
      <article class="card">
        <div class="stat__label">Total Subscribers</div>
        <div class="stat__val">${n(i.length)}</div>
        <div class="stat__meta">Verified opt-in ledger</div>
      </article>
      <article class="card">
        <div class="stat__label">Filtered View</div>
        <div class="stat__val">${n(c.length)}</div>
        <div class="stat__meta">Matching current search</div>
      </article>
      <article class="card">
        <div class="stat__label">Primary Capture Source</div>
        <div class="stat__val">${s(A)}</div>
        <div class="stat__meta">Storefront subscription origin</div>
      </article>
      <article class="card">
        <div class="stat__label">Latest Signup</div>
        <div class="stat__val" style="font-size:18px">${s(y)}</div>
        <div class="stat__meta">Dhaka time (UTC+6)</div>
      </article>
    </div>

    <div class="toolbar em-toolbar">
      <div class="input-icon em-search">
        ${l("search")}
        <input class="input" type="search" value="${s(u)}" placeholder="Search subscriber email or source\u2026" data-em-q aria-label="Search subscribers" />
      </div>
      <div class="toolbar__end">
        <button class="btn btn--sm" type="button" data-em-export>${l("download")}Export CSV</button>
        <button class="btn btn--sm" type="button" data-em-refresh>Refresh</button>
      </div>
    </div>

    <div class="card em-list">
      <header class="card__head">
        <h2 class="card__title">Newsletter Subscribers</h2>
      </header>
      ${c.length?'<div class="em-cols"><span>Subscriber</span><span>Consent</span><span>Source</span><span>Subscribed At</span><span class="em-num">Type</span><span class="em-num">House</span><span class="em-num">State</span></div>':""}
      ${g}
    </div>
  `;const m=r.querySelector("[data-em-q]");m?.addEventListener("input",()=>{u=m.value;const e=m.selectionStart;p();const t=r.querySelector("[data-em-q]");t&&(t.focus(),e!=null&&t.setSelectionRange(e,e))}),r.querySelector("[data-em-refresh]")?.addEventListener("click",v),r.querySelector("[data-em-export]")?.addEventListener("click",()=>{const e=[["ID","Email","Source","ConsentedAt"],...c.map(t=>[t.id||"",t.email||"",t.source||"footer",t.consentedAt||t.createdAt||""])];h(`nefertum-newsletter-${new Date().toISOString().slice(0,10)}.csv`,S(e))})}const q={title:"Email & Newsletter",mount(a){r=a,w=()=>v(),window.addEventListener("nefertum:admin-auth",w)},enter(){p(),v()},leave(){}};export{q as page};
