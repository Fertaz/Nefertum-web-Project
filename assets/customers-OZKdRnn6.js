const C=()=>window.__nefertumAdminApi;let n=null,i=[],f="all",P="",p="recent",E=null;function L(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function A(){if(L())try{const t=await fetch("/api/customers");if(!t.ok)return;const a=await t.json();i=Array.isArray(a.customers)?a.customers:[];const r=C();r&&r.$&&(r.$.customers=i,r.notifyStore("customers")),w()}catch{}}function D(){const t=C();if(!t||!L())return;const{openModal:a,toast:r}=t,l=a({title:"Add Patron Record",body:`
      <form class="cus-form" id="cus-add-form">
        <label class="field"><span class="label">Full Name</span><input class="input" id="cus-new-name" required placeholder="Nusrat Jahan" autofocus /></label>
        <div class="cus-form__two">
          <label class="field"><span class="label">Email</span><input class="input" id="cus-new-email" type="email" placeholder="patron@example.com" /></label>
          <label class="field"><span class="label">Phone</span><input class="input" id="cus-new-phone" placeholder="01712345678" /></label>
        </div>
        <label class="field"><span class="label">City / Area</span><input class="input" id="cus-new-city" placeholder="Gulshan, Dhaka" /></label>
        <label class="field"><span class="label">Tags (comma-separated)</span><input class="input" id="cus-new-tags" placeholder="vip, atelier" /></label>
        <label class="field"><span class="label">Concierge Notes</span><textarea class="textarea" id="cus-new-notes" rows="3" placeholder="Scent preferences and consultation notes\u2026"></textarea></label>
        <p class="cus-form__err" id="cus-new-err"></p>
      </form>
    `,foot:'<button class="btn" type="button" data-dismiss>Cancel</button><button class="btn btn--primary" type="submit" form="cus-add-form">Save Patron</button>'});l.el.querySelector("#cus-add-form")?.addEventListener("submit",async h=>{h.preventDefault();const d=l.el.querySelector("#cus-new-err"),y=l.el.querySelector("#cus-new-tags").value.split(",").map(b=>b.trim()).filter(Boolean),m={name:l.el.querySelector("#cus-new-name").value.trim(),email:l.el.querySelector("#cus-new-email").value.trim(),phone:l.el.querySelector("#cus-new-phone").value.trim(),city:l.el.querySelector("#cus-new-city").value.trim(),notes:l.el.querySelector("#cus-new-notes").value.trim(),tags:y},v=await fetch("/api/customers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(m)}),c=await v.json().catch(()=>({}));if(!v.ok){d.textContent=c.error||"Failed to add customer.";return}r("Patron saved.",{ico:"check"}),l.close(),await A()})}function N(t){const a=C();if(!a||!t)return;const{escapeHtml:r,formatBDT:l,formatNum:h,formatDate:d,openSheet:y,toast:m,avatar:v}=a,c=y({title:t.name||"Atelier Patron",wide:!0,body:`
      <div class="cus-prof">
        <div class="card cus-hero">
          <div class="cus-hero__id">
            ${v(t.name||"AP",45,"lg")}
            <div class="cus-hero__txt">
              <b class="cus-hero__name">${r(t.name||"Atelier Patron")}</b>
              <ul class="cus-hero__contact">
                ${t.email?`<li>${r(t.email)}</li>`:""}
                ${t.phone?`<li>${r(t.phone)}</li>`:""}
                ${t.city?`<li>${r(t.city)}</li>`:""}
              </ul>
            </div>
          </div>
          <div class="cus-hero__ltv">
            <span class="label">Lifetime Spend</span>
            <b class="cus-hero__val">${l(t.totalSpent||0)}</b>
          </div>
        </div>

        <div class="card">
          <dl class="cus-facts">
            <div><dt>Orders</dt><dd>${h(t.ordersCount||0)}</dd></div>
            <div><dt>Newsletter</dt><dd>${t.subscribed?"Subscribed":"Not subscribed"}</dd></div>
            <div><dt>Last Order</dt><dd>${t.lastOrderAt?r(d(new Date(t.lastOrderAt).getTime(),!0)):"\u2014"}</dd></div>
            <div><dt>Source</dt><dd>${r(t.source||"patron")}</dd></div>
          </dl>
        </div>

        <form class="card cus-form" id="cus-edit-form">
          <label class="field"><span class="label">Tags (comma-separated)</span><input class="input" id="cus-edit-tags" value="${r((t.tags||[]).join(", "))}" /></label>
          <label class="field"><span class="label">Concierge Notes</span><textarea class="textarea cus-note" id="cus-edit-notes" rows="4">${r(t.notes||"")}</textarea></label>
          <div class="cus-note__foot">
            <span class="card__sub">Persisted via /api/customers</span>
            <button type="submit" class="btn btn--sm btn--primary">Update Patron</button>
          </div>
        </form>
      </div>
    `});c.el.querySelector("#cus-edit-form")?.addEventListener("submit",async b=>{b.preventDefault();const $=c.el.querySelector("#cus-edit-tags").value.split(",").map(o=>o.trim()).filter(Boolean),g=c.el.querySelector("#cus-edit-notes").value.trim(),S=await fetch(`/api/customers/${encodeURIComponent(t.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({tags:$,notes:g})}),_=await S.json().catch(()=>({}));if(!S.ok){m(_.error||"Failed to update customer",{ico:"alert"});return}m("Patron updated.",{ico:"check"}),c.close(),await A()})}function w(){if(!n)return;const t=C();if(!t)return;const{escapeHtml:a,formatBDT:r,formatNum:l,formatDate:h,iconSvg:d,emptyState:y,avatar:m,exportCsv:v,csvEscape:c}=t,b=n.contains(document.activeElement)&&document.activeElement.closest?.("tbody tr[data-cid]")?.dataset?.cid||"";if(window.__adminAuthenticated&&window.__adminRole==="worker"){n.innerHTML=`<div class="card"><div class="empty">${d("alert")}<b>Customer Directory Restricted</b><span>Only Administrators can view patron CRM records.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const $=i.filter(e=>Number(e.ordersCount||0)>=2).length,g=i.filter(e=>e.subscribed).length,S=i.reduce((e,s)=>e+(Number(s.totalSpent)||0),0),_=P.trim().toLowerCase();let o=i.filter(e=>f==="repeat"&&Number(e.ordersCount||0)<2||f==="subscribed"&&!e.subscribed||f==="vip"&&!(e.tags||[]).some(s=>s.toLowerCase()==="vip")||f==="registered"&&e.source!=="registered"?!1:_?`${e.name} ${e.email} ${e.phone} ${e.city} ${(e.tags||[]).join(" ")}`.toLowerCase().includes(_):!0);p==="spend"?o=[...o].sort((e,s)=>(s.totalSpent||0)-(e.totalSpent||0)):p==="orders"?o=[...o].sort((e,s)=>(s.ordersCount||0)-(e.ordersCount||0)):p==="name"&&(o=[...o].sort((e,s)=>String(e.name||"").localeCompare(String(s.name||""))));const T=o.length?`<div class="table-wrap"><table class="table cus-table">
        <thead>
          <tr>
            <th>Patron</th>
            <th>Phone</th>
            <th>City</th>
            <th class="num">Orders</th>
            <th class="num">Spend (\u09F3)</th>
            <th>Tags</th>
            <th>Last Order</th>
          </tr>
        </thead>
        <tbody>
          ${o.map(e=>`<tr data-cid="${a(e.id)}" role="button" tabindex="0" aria-label="View patron ${a(e.name||"Atelier Patron")}">
            <td><div class="cell-main">${m(e.name||"AP",42)}<div class="cus-who"><b>${a(e.name||"Atelier Patron")}</b><small>${a(e.email||"\u2014")}</small></div></div></td>
            <td>${a(e.phone||"\u2014")}</td>
            <td>${a(e.city||"\u2014")}</td>
            <td class="num">${l(e.ordersCount||0)}</td>
            <td class="num cus-spend">${r(e.totalSpent||0)}</td>
            <td><div class="cus-tags">${(e.tags||[]).slice(0,3).map(s=>`<span class="cus-tag">${a(s)}</span>`).join("")}${e.subscribed?'<span class="cus-tag">Newsletter</span>':""}</div></td>
            <td>${e.lastOrderAt?a(h(new Date(e.lastOrderAt).getTime(),!0)):'<span class="cus-none">\u2014</span>'}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>`:y("No patrons found",_?"Try another name, email, or phone number.":"Registered patrons, guest buyers, and newsletter subscribers appear here.","users");n.innerHTML=`
    <div class="cus-list">
      <div class="statbar cus-tiles">
        <article class="card">
          <div class="stat__label">Total Patrons</div>
          <div class="stat__val">${l(i.length)}</div>
          <div class="stat__meta">Deduplicated CRM records</div>
        </article>
        <article class="card">
          <div class="stat__label">Repeat Buyers</div>
          <div class="stat__val">${l($)}</div>
          <div class="stat__meta">2+ storefront orders</div>
        </article>
        <article class="card">
          <div class="stat__label">Newsletter Opt-Ins</div>
          <div class="stat__val">${l(g)}</div>
          <div class="stat__meta">Consented subscribers</div>
        </article>
        <article class="card">
          <div class="stat__label">Cumulative Spend</div>
          <div class="stat__val">${r(S)}</div>
          <div class="stat__meta">Non-cancelled orders</div>
        </article>
      </div>

      <div class="toolbar cus-bar">
        <div class="chips cus-segs">
          ${[["all","All",i.length],["repeat","Repeat",$],["subscribed","Subscribers",g],["vip","VIP",i.filter(e=>(e.tags||[]).some(s=>s.toLowerCase()==="vip")).length],["registered","Registered",i.filter(e=>e.source==="registered").length]].map(([e,s,u])=>`<button type="button" class="chip" data-seg="${e}" aria-pressed="${f===e}">${s}<span class="cus-chip-n">${u}</span></button>`).join("")}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cus-export>${d("download")}Export CSV</button>
          <button class="btn btn--sm btn--primary" type="button" data-cus-add>${d("plus")}Add Patron</button>
        </div>
      </div>

      <div class="card cus-tablecard">
        <header class="card__head cus-tablehead">
          <h2 class="card__title">Patron Directory <span class="cus-showing">${l(o.length)}</span></h2>
          <div class="card__actions">
            <div class="input-icon cus-search">
              ${d("search")}
              <input class="input" type="search" value="${a(P)}" placeholder="Search patrons\u2026" data-cus-q aria-label="Search customers" />
            </div>
            <div class="cus-sort">
              <select class="select" data-cus-sort aria-label="Sort patrons">
                <option value="recent" ${p==="recent"?"selected":""}>Most recent</option>
                <option value="spend" ${p==="spend"?"selected":""}>Highest spend</option>
                <option value="orders" ${p==="orders"?"selected":""}>Most orders</option>
                <option value="name" ${p==="name"?"selected":""}>Name A\u2013Z</option>
              </select>
            </div>
          </div>
        </header>
        ${T}
      </div>
    </div>
  `,n.querySelectorAll("[data-seg]").forEach(e=>{e.addEventListener("click",()=>{f=e.dataset.seg||"all",w()})});const q=n.querySelector("[data-cus-q]");q?.addEventListener("input",()=>{P=q.value;const e=q.selectionStart;w();const s=n.querySelector("[data-cus-q]");s&&(s.focus(),e!=null&&s.setSelectionRange(e,e))}),n.querySelector("[data-cus-sort]")?.addEventListener("change",e=>{p=e.target.value,w()}),n.querySelector("[data-cus-add]")?.addEventListener("click",D),n.querySelector("[data-cus-export]")?.addEventListener("click",()=>{const e=[["ID","Name","Email","Phone","City","Orders","TotalSpent_BDT","Subscribed","Tags"],...o.map(s=>[s.id,s.name,s.email,s.phone,s.city,s.ordersCount,s.totalSpent,s.subscribed?"Yes":"No",(s.tags||[]).join("; ")])];v(`nefertum-customers-${new Date().toISOString().slice(0,10)}.csv`,c(e))}),n.querySelectorAll("tbody tr[data-cid]").forEach(e=>{const s=()=>{const u=i.find(x=>x.id===e.dataset.cid);u&&N(u)};e.addEventListener("click",s),e.addEventListener("keydown",u=>{(u.key==="Enter"||u.key===" ")&&(u.preventDefault(),s())})}),b&&Array.from(n.querySelectorAll("tbody tr[data-cid]")).find(s=>s.dataset.cid===b)?.focus?.()}const O={title:"Customers",mount(t){n=t,E=()=>A(),window.addEventListener("nefertum:admin-auth",E)},enter({params:t}){w(),A().then(()=>{if(t&&t[0]){const a=i.find(r=>r.id===t[0]);a&&N(a)}})},leave(){}};export{O as page};
