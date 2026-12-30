const E=()=>window.__nefertumAdminApi,V=25,D=180;let s=null,P=!1,t={},$=[],u="all",q="",d=0,T=null,b=null,v=null,A=!1,_=!1;function k(){const r=q.trim().toLowerCase();return $.filter(e=>{const a=Math.round(Number(e.rating)||5);return u==="5"&&a!==5||u==="4"&&a!==4||u==="3"&&a!==3||u==="low"&&a>2?!1:r?`${e.productId||""} ${e.customerName||e.authorName||""} ${e.title||""} ${e.comment||e.body||""} ${e.city||""}`.toLowerCase().includes(r):!0})}async function M(r=!1){if(!window.__adminAuthenticated||A&&!r)return;if(v)try{v.abort()}catch{}const e=new AbortController;v=e,A=!0;try{const a=await fetch("/api/admin/reviews",{signal:e.signal});if(!a.ok)return;const c=await a.json();$=Array.isArray(c.reviews)?c.reviews:[],_&&h()}catch(a){a?.name}finally{v===e&&(v=null,A=!1)}}async function B(r,e){const a=E();if(window.__adminRole==="admin"){e&&(e.disabled=!0);try{const c=await fetch(`/api/admin/reviews/${encodeURIComponent(r)}`,{method:"DELETE"}),p=await c.json().catch(()=>({}));if(!c.ok){a?.toast(p.error||"Failed to delete review",{ico:"alert"});return}a?.toast("Review removed.",{ico:"check"}),await M(!0)}catch{a?.toast("Network error removing review",{ico:"alert"})}finally{e&&e.isConnected&&(e.disabled=!1)}}}function I(){if(!s||P)return;const r=E();if(!r)return;const{escapeHtml:e,iconSvg:a,pillHtml:c}=r,p=window.__adminRole==="admin";s.innerHTML=`
    <div style="display:grid;gap:16px">
      <div class="statbar">
        <article class="card">
          <div class="stat__label">Total Reviews</div>
          <div class="stat__val" data-fb-stat="total">0</div>
          <div class="stat__meta">Across catalog SKUs</div>
        </article>
        <article class="card">
          <div class="stat__label">Average Rating</div>
          <div class="stat__val" data-fb-stat="avg">0.0 \u2605</div>
          <div class="stat__meta">Out of 5.0</div>
        </article>
        <article class="card">
          <div class="stat__label">Verified Patrons</div>
          <div class="stat__val" data-fb-stat="verified">0</div>
          <div class="stat__meta">Matched to orders</div>
        </article>
        <article class="card">
          <div class="stat__label">5-Star Share</div>
          <div class="stat__val" data-fb-stat="fivePct">0%</div>
          <div class="stat__meta" data-fb-stat="fiveMeta">0 five-star reviews</div>
        </article>
      </div>

      <div class="view fb">
        <article class="card fb-card">
          <header class="card__head fb-card__head">
            <span class="fb-card__ico">${a("feedback")}</span>
            <div>
              <h2 class="card__title">Patron Fragrance Reviews</h2>
              <p class="card__sub">Moderated live against /api/admin/reviews</p>
            </div>
            <div class="card__actions">
              <button class="btn btn--sm" type="button" data-fb-refresh>Refresh</button>
            </div>
          </header>

          <div class="toolbar" style="margin-bottom:14px">
            <div class="chips" data-fb-chips>
              ${[["all","All"],["5","5\u2605"],["4","4\u2605"],["3","3\u2605"],["low","1\u20132\u2605"]].map(([n,l])=>`<button type="button" class="chip" data-fb-star="${n}" aria-pressed="${u===n}">${l}</button>`).join("")}
            </div>
            <div class="toolbar__end">
              <div class="input-icon">
                ${a("search")}
                <input class="input" type="search" value="${e(q)}" placeholder="Search SKU, patron, comment\u2026" data-fb-q aria-label="Search reviews" />
              </div>
            </div>
          </div>

          <ul class="fb-list" data-fb-list></ul>
          <div data-fb-empty hidden></div>
          <div class="toolbar" data-fb-pager style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <span class="card__sub" data-fb-pager-info>Showing 0 of 0</span>
            <div style="display:flex;align-items:center;gap:8px">
              <button type="button" class="btn btn--sm" data-fb-prev disabled>Prev</button>
              <span class="card__sub" data-fb-page-label>Page 1 / 1</span>
              <button type="button" class="btn btn--sm" data-fb-next disabled>Next</button>
            </div>
          </div>
        </article>

        <div class="fb-side">
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Rating Distribution</h2></header>
            <div data-fb-breakdown></div>
          </article>
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Moderation Policy</h2></header>
            <p class="card__sub" data-fb-policy>${p?"Administrator session: you may remove abusive or spam reviews.":"Staff session: review listing is read-only; only Administrators can remove reviews."}</p>
            <div style="margin-top:10px" data-fb-badge>${c(p?"Admin Moderation Enabled":"Read-Only Staff View",p?"mint":"blue")}</div>
          </article>
        </div>
      </div>
    </div>
  `,t={statTotal:s.querySelector('[data-fb-stat="total"]'),statAvg:s.querySelector('[data-fb-stat="avg"]'),statVerified:s.querySelector('[data-fb-stat="verified"]'),statFivePct:s.querySelector('[data-fb-stat="fivePct"]'),statFiveMeta:s.querySelector('[data-fb-stat="fiveMeta"]'),chips:s.querySelector("[data-fb-chips]"),searchInput:s.querySelector("[data-fb-q]"),list:s.querySelector("[data-fb-list]"),emptyHost:s.querySelector("[data-fb-empty]"),pager:s.querySelector("[data-fb-pager]"),pagerInfo:s.querySelector("[data-fb-pager-info]"),pageLabel:s.querySelector("[data-fb-page-label]"),prevBtn:s.querySelector("[data-fb-prev]"),nextBtn:s.querySelector("[data-fb-next]"),breakdown:s.querySelector("[data-fb-breakdown]"),policy:s.querySelector("[data-fb-policy]"),badge:s.querySelector("[data-fb-badge]")},t.chips?.addEventListener("click",n=>{const l=n.target.closest("[data-fb-star]");l&&(u=l.dataset.fbStar||"all",d=0,h())}),t.searchInput?.addEventListener("input",()=>{const n=t.searchInput.value;b&&clearTimeout(b),b=setTimeout(()=>{b=null,q=n,d=0,h()},180)}),s.querySelector("[data-fb-refresh]")?.addEventListener("click",()=>M(!0)),t.list?.addEventListener("click",n=>{const l=n.target.closest("[data-del-review]");l&&B(l.dataset.delReview,l)}),t.prevBtn?.addEventListener("click",()=>{d>0&&(d-=1,h())}),t.nextBtn?.addEventListener("click",()=>{const n=k(),l=Math.max(1,Math.ceil(n.length/25));d<l-1&&(d+=1,h())}),P=!0}function h(){if(!s||!_)return;const r=E();if(!r)return;I();const{escapeHtml:e,formatNum:a,formatDateTime:c,iconSvg:p,pillHtml:n,emptyState:l}=r,y=window.__adminRole==="admin",f=$.length;let R=0,L=0;const w={1:0,2:0,3:0,4:0,5:0};for(const i of $){const o=Number(i.rating)||0;R+=o,i.verifiedPurchase&&(L+=1);const m=Math.max(1,Math.min(5,Math.round(o||5)));w[m]=(w[m]||0)+1}const H=w[5]||0,F=f>0?(R/f).toFixed(1):"0.0",N=f>0?Math.round(H/f*100):0;t.statTotal&&(t.statTotal.textContent=a(f)),t.statAvg&&(t.statAvg.textContent=`${F} \u2605`),t.statVerified&&(t.statVerified.textContent=a(L)),t.statFivePct&&(t.statFivePct.textContent=`${N}%`),t.statFiveMeta&&(t.statFiveMeta.textContent=`${a(H)} five-star reviews`),t.chips&&t.chips.querySelectorAll("[data-fb-star]").forEach(i=>{i.setAttribute("aria-pressed",String(i.dataset.fbStar===u))}),t.breakdown&&(t.breakdown.innerHTML=[5,4,3,2,1].map(i=>{const o=w[i]||0,m=f>0?Math.round(o/f*100):0;return`<div style="display:grid;grid-template-columns:44px 1fr 48px;align-items:center;gap:10px;padding:6px 0">
        <span class="mono">${i} \u2605</span>
        <div class="meter"><div class="meter__fill" style="width:${m}%"></div></div>
        <span class="num card__sub">${a(o)}</span>
      </div>`}).join("")),t.policy&&(t.policy.textContent=y?"Administrator session: you may remove abusive or spam reviews.":"Staff session: review listing is read-only; only Administrators can remove reviews."),t.badge&&(t.badge.innerHTML=n(y?"Admin Moderation Enabled":"Read-Only Staff View",y?"mint":"blue"));const g=k(),S=Math.max(1,Math.ceil(g.length/25));d>=S&&(d=Math.max(0,S-1));const x=d*25,C=g.slice(x,x+25);if(!g.length)t.list&&(t.list.hidden=!0,t.list.innerHTML=""),t.emptyHost&&(t.emptyHost.hidden=!1,t.emptyHost.innerHTML=l("No patron reviews match",f===0?"Patron reviews from product pages appear here.":"Clear filters to see all reviews.","feedback")),t.pager&&(t.pager.hidden=!0);else if(t.emptyHost&&(t.emptyHost.hidden=!0,t.emptyHost.innerHTML=""),t.list&&(t.list.hidden=!1,t.list.innerHTML=C.map(i=>{const o=Math.max(1,Math.min(5,Math.round(Number(i.rating)||5))),m=new Date(i.createdAt||Date.now()).getTime();return`<li class="fb-item" data-review-id="${e(i.id)}">
          <span class="fb-item__ico ${o>=4?"fb-item__ico--praise":o===3?"fb-item__ico--idea":"fb-item__ico--problem"}">${p("star")}</span>
          <div class="fb-item__txt">
            <b>${e(i.productId)} \xB7 ${o}\u2605 ${i.title?`\u2014 ${e(i.title)}`:""}</b>
            <small>${e(i.customerName||i.authorName||"Patron")} (${e(i.city||"Dhaka")})${i.verifiedPurchase?" \xB7 Verified Patron":""} \xB7 ${e(c(m))}</small>
            <p style="margin-top:4px;font-size:13px">${e(i.comment||i.body||"")}</p>
          </div>
          ${y?`<button type="button" class="btn btn--sm btn--danger btn-delete-review" data-del-review="${e(i.id)}">Remove</button>`:""}
        </li>`}).join("")),t.pager){t.pager.hidden=!1;const i=x+1,o=Math.min(g.length,x+C.length);t.pagerInfo&&(t.pagerInfo.textContent=`Showing ${a(i)}\u2013${a(o)} of ${a(g.length)} reviews`),t.pageLabel&&(t.pageLabel.textContent=`Page ${d+1} / ${S}`),t.prevBtn&&(t.prevBtn.disabled=d<=0),t.nextBtn&&(t.nextBtn.disabled=d>=S-1)}}const j={title:"Feedback & Reviews",mount(r){s=r,T=()=>{_&&M(!1)},window.addEventListener("nefertum:admin-auth",T)},enter(){_=!0,I(),h(),M(!1)},leave(){if(_=!1,b&&(clearTimeout(b),b=null),v){try{v.abort()}catch{}v=null,A=!1}P=!1,t={},s&&(s.innerHTML="")}};export{j as page};
