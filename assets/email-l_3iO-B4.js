const A=()=>window.__nefertumAdminApi,M=25,B=180;let t=null,g=!1,e={},p=[],S="",l=0,H=null,f=null,c=null,y=!1,b=!1;function I(){return window.__adminAuthenticated&&window.__adminRole==="admin"}function E(){const s=S.trim().toLowerCase();return p.filter(r=>s?`${r.email||""} ${r.source||""}`.toLowerCase().includes(s):!0)}async function L(s=!1){if(!I()||y&&!s)return;if(c)try{c.abort()}catch{}const r=new AbortController;c=r,y=!0;try{const a=await fetch("/api/admin/newsletter",{signal:r.signal});if(!a.ok)return;const d=await a.json();p=Array.isArray(d.subscribers)?d.subscribers:[];const u=A();u&&u.$&&(u.$.newsletterSubscribers=p),b&&_()}catch(a){a?.name}finally{c===r&&(c=null,y=!1)}}function T(){if(!t||g)return;const s=A();if(!s)return;const{escapeHtml:r,iconSvg:a,exportCsv:d,csvEscape:u}=s;if(window.__adminAuthenticated&&window.__adminRole==="worker"){t.innerHTML=`<div class="card"><div class="empty">${a("alert")}<b>Newsletter Ledger Restricted</b><span>Only Administrators can view patron email subscribers.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`,g=!0,e={};return}t.innerHTML=`
    <div class="statbar em-stats">
      <article class="card">
        <div class="stat__label">Total Subscribers</div>
        <div class="stat__val" data-em-stat="total">0</div>
        <div class="stat__meta">Verified opt-in ledger</div>
      </article>
      <article class="card">
        <div class="stat__label">Filtered View</div>
        <div class="stat__val" data-em-stat="filtered">0</div>
        <div class="stat__meta">Matching current search</div>
      </article>
      <article class="card">
        <div class="stat__label">Primary Capture Source</div>
        <div class="stat__val" data-em-stat="source">footer</div>
        <div class="stat__meta">Storefront subscription origin</div>
      </article>
      <article class="card">
        <div class="stat__label">Latest Signup</div>
        <div class="stat__val" style="font-size:18px" data-em-stat="latest">\u2014</div>
        <div class="stat__meta">Dhaka time (UTC+6)</div>
      </article>
    </div>

    <div class="toolbar em-toolbar">
      <div class="input-icon em-search">
        ${a("search")}
        <input class="input" type="search" value="${r(S)}" placeholder="Search subscriber email or source\u2026" data-em-q aria-label="Search subscribers" />
      </div>
      <div class="toolbar__end">
        <button class="btn btn--sm" type="button" data-em-export>${a("download")}Export CSV</button>
        <button class="btn btn--sm" type="button" data-em-refresh>Refresh</button>
      </div>
    </div>

    <div class="card em-list">
      <header class="card__head">
        <h2 class="card__title">Newsletter Subscribers</h2>
      </header>
      <div class="em-cols" data-em-cols hidden><span>Subscriber</span><span>Consent</span><span>Source</span><span>Subscribed At</span><span class="em-num">Type</span><span class="em-num">House</span><span class="em-num">State</span></div>
      <ul class="em-rows" data-em-rows></ul>
      <div data-em-empty hidden></div>
      <div class="toolbar" data-em-pager style="padding:12px 16px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span class="card__sub" data-em-pager-info>Showing 0 of 0</span>
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="btn btn--sm" data-em-prev disabled>Prev</button>
          <span class="card__sub" data-em-page-label>Page 1 / 1</span>
          <button type="button" class="btn btn--sm" data-em-next disabled>Next</button>
        </div>
      </div>
    </div>
  `,e={statTotal:t.querySelector('[data-em-stat="total"]'),statFiltered:t.querySelector('[data-em-stat="filtered"]'),statSource:t.querySelector('[data-em-stat="source"]'),statLatest:t.querySelector('[data-em-stat="latest"]'),searchInput:t.querySelector("[data-em-q]"),cols:t.querySelector("[data-em-cols]"),rows:t.querySelector("[data-em-rows]"),emptyHost:t.querySelector("[data-em-empty]"),pager:t.querySelector("[data-em-pager]"),pagerInfo:t.querySelector("[data-em-pager-info]"),pageLabel:t.querySelector("[data-em-page-label]"),prevBtn:t.querySelector("[data-em-prev]"),nextBtn:t.querySelector("[data-em-next]")},e.searchInput?.addEventListener("input",()=>{const m=e.searchInput.value;f&&clearTimeout(f),f=setTimeout(()=>{f=null,S=m,l=0,_()},180)}),t.querySelector("[data-em-refresh]")?.addEventListener("click",()=>L(!0)),t.querySelector("[data-em-export]")?.addEventListener("click",()=>{const m=E(),v=[["ID","Email","Source","ConsentedAt"],...m.map(n=>[n.id||"",n.email||"",n.source||"footer",n.consentedAt||n.createdAt||""])];d(`nefertum-newsletter-${new Date().toISOString().slice(0,10)}.csv`,u(v))}),e.prevBtn?.addEventListener("click",()=>{l>0&&(l-=1,_())}),e.nextBtn?.addEventListener("click",()=>{const m=E(),v=Math.max(1,Math.ceil(m.length/25));l<v-1&&(l+=1,_())}),g=!0}function _(){if(!t||!b)return;const s=A();if(!s)return;if(window.__adminAuthenticated&&window.__adminRole==="worker"){T();return}T();const{escapeHtml:r,formatNum:a,formatDateTime:d,iconSvg:u,emptyState:m,pillHtml:v}=s,n=E(),$=p[0]?.createdAt?d(new Date(p[0].createdAt).getTime()):"\u2014",x=new Map;for(const i of p){const o=i.source||"footer";x.set(o,(x.get(o)||0)+1)}const q=Array.from(x.entries()).sort((i,o)=>o[1]-i[1])[0]?.[0]||"footer";e.statTotal&&(e.statTotal.textContent=a(p.length)),e.statFiltered&&(e.statFiltered.textContent=a(n.length)),e.statSource&&(e.statSource.textContent=q),e.statLatest&&(e.statLatest.textContent=$);const h=Math.max(1,Math.ceil(n.length/25));l>=h&&(l=Math.max(0,h-1));const w=l*25,C=n.slice(w,w+25);if(!n.length)e.cols&&(e.cols.hidden=!0),e.rows&&(e.rows.hidden=!0,e.rows.innerHTML=""),e.emptyHost&&(e.emptyHost.hidden=!1,e.emptyHost.innerHTML=m("No newsletter subscribers yet",S.trim()?"No matching email address or source.":"Subscribers opting in from the storefront footer appear here.","mail")),e.pager&&(e.pager.hidden=!0);else if(e.cols&&(e.cols.hidden=!1),e.emptyHost&&(e.emptyHost.hidden=!0,e.emptyHost.innerHTML=""),e.rows&&(e.rows.hidden=!1,e.rows.innerHTML=C.map(i=>{const o=new Date(i.consentedAt||i.createdAt||Date.now()).getTime();return`<li class="em-row">
          <div class="em-row__name">
            <span class="em-mail__from-av">${u("mail")}</span>
            <div><b>${r(i.email)}</b><small>ID: ${r(i.id||"sub")}</small></div>
          </div>
          <div class="em-row__status">${v("Consented","mint")}</div>
          <div class="em-row__aud"><span>${r(i.source||"footer")}</span></div>
          <div class="em-row__date"><span>${r(d(o))}</span></div>
          <div class="em-num"><span>Opt-In</span></div>
          <div class="em-num"><span>BDT Ledger</span></div>
          <div class="em-row__rev em-num"><span>Active</span></div>
        </li>`}).join("")),e.pager){e.pager.hidden=!1;const i=w+1,o=Math.min(n.length,w+C.length);e.pagerInfo&&(e.pagerInfo.textContent=`Showing ${a(i)}\u2013${a(o)} of ${a(n.length)} subscribers`),e.pageLabel&&(e.pageLabel.textContent=`Page ${l+1} / ${h}`),e.prevBtn&&(e.prevBtn.disabled=l<=0),e.nextBtn&&(e.nextBtn.disabled=l>=h-1)}}const D={title:"Email & Newsletter",mount(s){t=s,H=()=>{b&&L(!1)},window.addEventListener("nefertum:admin-auth",H)},enter(){b=!0,T(),_(),L(!1)},leave(){if(b=!1,f&&(clearTimeout(f),f=null),c){try{c.abort()}catch{}c=null,y=!1}g=!1,e={},t&&(t.innerHTML="")}};export{D as page};
