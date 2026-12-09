const $=()=>window.__nefertumAdminApi;let n=null,l=[],c="all",p="",g=null;async function o(){if(window.__adminAuthenticated)try{const i=await fetch("/api/admin/reviews");if(!i.ok)return;const a=await i.json();l=Array.isArray(a.reviews)?a.reviews:[],v()}catch{}}async function E(i){const a=$();if(window.__adminRole==="admin")try{const s=await fetch(`/api/admin/reviews/${encodeURIComponent(i)}`,{method:"DELETE"}),u=await s.json().catch(()=>({}));if(!s.ok){a?.toast(u.error||"Failed to delete review",{ico:"alert"});return}a?.toast("Review removed.",{ico:"check"}),await o()}catch{a?.toast("Network error removing review",{ico:"alert"})}}function v(){if(!n)return;const i=$();if(!i)return;const{escapeHtml:a,formatNum:s,formatDateTime:u,iconSvg:m,pillHtml:y,emptyState:S}=i,d=window.__adminRole==="admin",r=l.length,A=l.reduce((e,t)=>e+(Number(t.rating)||0),0),R=r>0?(A/r).toFixed(1):"0.0",x=l.filter(e=>e.verifiedPurchase).length,b=l.filter(e=>Math.round(Number(e.rating)||0)===5).length,M=r>0?Math.round(b/r*100):0,h=p.trim().toLowerCase(),w=l.filter(e=>{const t=Math.round(Number(e.rating)||5);return c==="5"&&t!==5||c==="4"&&t!==4||c==="3"&&t!==3||c==="low"&&t>2?!1:h?`${e.productId||""} ${e.customerName||e.authorName||""} ${e.title||""} ${e.comment||e.body||""} ${e.city||""}`.toLowerCase().includes(h):!0}),N=[5,4,3,2,1].map(e=>{const t=l.filter(q=>Math.round(Number(q.rating)||0)===e).length,_=r>0?Math.round(t/r*100):0;return`<div style="display:grid;grid-template-columns:44px 1fr 48px;align-items:center;gap:10px;padding:6px 0">
      <span class="mono">${e} \u2605</span>
      <div class="meter"><div class="meter__fill" style="width:${_}%"></div></div>
      <span class="num card__sub">${s(t)}</span>
    </div>`}).join(""),k=w.length?`<ul class="fb-list">${w.map(e=>{const t=Math.max(1,Math.min(5,Math.round(Number(e.rating)||5))),_=new Date(e.createdAt||Date.now()).getTime();return`<li class="fb-item" data-review-id="${a(e.id)}">
          <span class="fb-item__ico ${t>=4?"fb-item__ico--praise":t===3?"fb-item__ico--idea":"fb-item__ico--problem"}">${m("star")}</span>
          <div class="fb-item__txt">
            <b>${a(e.productId)} \xB7 ${t}\u2605 ${e.title?`\u2014 ${a(e.title)}`:""}</b>
            <small>${a(e.customerName||e.authorName||"Patron")} (${a(e.city||"Dhaka")})${e.verifiedPurchase?" \xB7 Verified Patron":""} \xB7 ${a(u(_))}</small>
            <p style="margin-top:4px;font-size:13px">${a(e.comment||e.body||"")}</p>
          </div>
          ${d?`<button type="button" class="btn btn--sm btn--danger btn-delete-review" data-del-review="${a(e.id)}">Remove</button>`:""}
        </li>`}).join("")}</ul>`:S("No patron reviews match",r===0?"Patron reviews from product pages appear here.":"Clear filters to see all reviews.","feedback");n.innerHTML=`
    <div style="display:grid;gap:16px">
      <div class="statbar">
        <article class="card">
          <div class="stat__label">Total Reviews</div>
          <div class="stat__val">${s(r)}</div>
          <div class="stat__meta">Across catalog SKUs</div>
        </article>
        <article class="card">
          <div class="stat__label">Average Rating</div>
          <div class="stat__val">${a(R)} \u2605</div>
          <div class="stat__meta">Out of 5.0</div>
        </article>
        <article class="card">
          <div class="stat__label">Verified Patrons</div>
          <div class="stat__val">${s(x)}</div>
          <div class="stat__meta">Matched to orders</div>
        </article>
        <article class="card">
          <div class="stat__label">5-Star Share</div>
          <div class="stat__val">${M}%</div>
          <div class="stat__meta">${s(b)} five-star reviews</div>
        </article>
      </div>

      <div class="view fb">
        <article class="card fb-card">
          <header class="card__head fb-card__head">
            <span class="fb-card__ico">${m("feedback")}</span>
            <div>
              <h2 class="card__title">Patron Fragrance Reviews</h2>
              <p class="card__sub">Moderated live against /api/admin/reviews</p>
            </div>
            <div class="card__actions">
              <button class="btn btn--sm" type="button" data-fb-refresh>Refresh</button>
            </div>
          </header>

          <div class="toolbar" style="margin-bottom:14px">
            <div class="chips">
              ${[["all","All"],["5","5\u2605"],["4","4\u2605"],["3","3\u2605"],["low","1\u20132\u2605"]].map(([e,t])=>`<button type="button" class="chip" data-fb-star="${e}" aria-pressed="${c===e}">${t}</button>`).join("")}
            </div>
            <div class="toolbar__end">
              <div class="input-icon">
                ${m("search")}
                <input class="input" type="search" value="${a(p)}" placeholder="Search SKU, patron, comment\u2026" data-fb-q aria-label="Search reviews" />
              </div>
            </div>
          </div>

          ${k}
        </article>

        <div class="fb-side">
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Rating Distribution</h2></header>
            ${N}
          </article>
          <article class="card fb-card">
            <header class="card__head"><h2 class="card__title">Moderation Policy</h2></header>
            <p class="card__sub">${d?"Administrator session: you may remove abusive or spam reviews.":"Staff session: review listing is read-only; only Administrators can remove reviews."}</p>
            <div style="margin-top:10px">${y(d?"Admin Moderation Enabled":"Read-Only Staff View",d?"mint":"blue")}</div>
          </article>
        </div>
      </div>
    </div>
  `,n.querySelectorAll("[data-fb-star]").forEach(e=>{e.addEventListener("click",()=>{c=e.dataset.fbStar||"all",v()})});const f=n.querySelector("[data-fb-q]");f?.addEventListener("input",()=>{p=f.value;const e=f.selectionStart;v();const t=n.querySelector("[data-fb-q]");t&&(t.focus(),e!=null&&t.setSelectionRange(e,e))}),n.querySelector("[data-fb-refresh]")?.addEventListener("click",o),d&&n.querySelectorAll("[data-del-review]").forEach(e=>{e.addEventListener("click",()=>E(e.dataset.delReview))})}const L={title:"Feedback & Reviews",mount(i){n=i,g=()=>o(),window.addEventListener("nefertum:admin-auth",g)},enter(){v(),o()},leave(){}};export{L as page};
