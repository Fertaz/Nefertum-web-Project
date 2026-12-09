const $=()=>window.__nefertumAdminApi;let i=null,o=[],h="all",P="",u="recent",N=null;function L(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function w(){if(L())try{const t=await fetch("/api/customers");if(!t.ok)return;const r=await t.json();o=Array.isArray(r.customers)?r.customers:[];const a=$();a&&a.$&&(a.$.customers=o,a.notifyStore("customers")),_()}catch{}}function E(){const t=$();if(!t||!L())return;const{openModal:r,toast:a}=t,l=r({title:"Add Patron Record",body:`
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
    `,foot:'<button class="btn" type="button" data-dismiss>Cancel</button><button class="btn btn--primary" type="submit" form="cus-add-form">Save Patron</button>'});l.el.querySelector("#cus-add-form")?.addEventListener("submit",async f=>{f.preventDefault();const d=l.el.querySelector("#cus-new-err"),y=l.el.querySelector("#cus-new-tags").value.split(",").map(v=>v.trim()).filter(Boolean),p={name:l.el.querySelector("#cus-new-name").value.trim(),email:l.el.querySelector("#cus-new-email").value.trim(),phone:l.el.querySelector("#cus-new-phone").value.trim(),city:l.el.querySelector("#cus-new-city").value.trim(),notes:l.el.querySelector("#cus-new-notes").value.trim(),tags:y},m=await fetch("/api/customers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(p)}),c=await m.json().catch(()=>({}));if(!m.ok){d.textContent=c.error||"Failed to add customer.";return}a("Patron saved.",{ico:"check"}),l.close(),await w()})}function T(t){const r=$();if(!r||!t)return;const{escapeHtml:a,formatBDT:l,formatNum:f,formatDate:d,openSheet:y,toast:p,avatar:m}=r,c=y({title:t.name||"Atelier Patron",wide:!0,body:`
      <div class="cus-prof">
        <div class="card cus-hero">
          <div class="cus-hero__id">
            ${m(t.name||"AP",45,"lg")}
            <div class="cus-hero__txt">
              <b class="cus-hero__name">${a(t.name||"Atelier Patron")}</b>
              <ul class="cus-hero__contact">
                ${t.email?`<li>${a(t.email)}</li>`:""}
                ${t.phone?`<li>${a(t.phone)}</li>`:""}
                ${t.city?`<li>${a(t.city)}</li>`:""}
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
            <div><dt>Orders</dt><dd>${f(t.ordersCount||0)}</dd></div>
            <div><dt>Newsletter</dt><dd>${t.subscribed?"Subscribed":"Not subscribed"}</dd></div>
            <div><dt>Last Order</dt><dd>${t.lastOrderAt?a(d(new Date(t.lastOrderAt).getTime(),!0)):"\u2014"}</dd></div>
            <div><dt>Source</dt><dd>${a(t.source||"patron")}</dd></div>
          </dl>
        </div>

        <form class="card cus-form" id="cus-edit-form">
          <label class="field"><span class="label">Tags (comma-separated)</span><input class="input" id="cus-edit-tags" value="${a((t.tags||[]).join(", "))}" /></label>
          <label class="field"><span class="label">Concierge Notes</span><textarea class="textarea cus-note" id="cus-edit-notes" rows="4">${a(t.notes||"")}</textarea></label>
          <div class="cus-note__foot">
            <span class="card__sub">Persisted via /api/customers</span>
            <button type="submit" class="btn btn--sm btn--primary">Update Patron</button>
          </div>
        </form>
      </div>
    `});c.el.querySelector("#cus-edit-form")?.addEventListener("submit",async v=>{v.preventDefault();const g=c.el.querySelector("#cus-edit-tags").value.split(",").map(C=>C.trim()).filter(Boolean),S=c.el.querySelector("#cus-edit-notes").value.trim(),b=await fetch(`/api/customers/${encodeURIComponent(t.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({tags:g,notes:S})}),n=await b.json().catch(()=>({}));if(!b.ok){p(n.error||"Failed to update customer",{ico:"alert"});return}p("Patron updated.",{ico:"check"}),c.close(),await w()})}function _(){if(!i)return;const t=$();if(!t)return;const{escapeHtml:r,formatBDT:a,formatNum:l,formatDate:f,iconSvg:d,emptyState:y,avatar:p,exportCsv:m,csvEscape:c}=t;if(window.__adminAuthenticated&&window.__adminRole==="worker"){i.innerHTML=`<div class="card"><div class="empty">${d("alert")}<b>Customer Directory Restricted</b><span>Only Administrators can view patron CRM records.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const v=o.filter(e=>Number(e.ordersCount||0)>=2).length,g=o.filter(e=>e.subscribed).length,S=o.reduce((e,s)=>e+(Number(s.totalSpent)||0),0),b=P.trim().toLowerCase();let n=o.filter(e=>h==="repeat"&&Number(e.ordersCount||0)<2||h==="subscribed"&&!e.subscribed||h==="vip"&&!(e.tags||[]).some(s=>s.toLowerCase()==="vip")||h==="registered"&&e.source!=="registered"?!1:b?`${e.name} ${e.email} ${e.phone} ${e.city} ${(e.tags||[]).join(" ")}`.toLowerCase().includes(b):!0);u==="spend"?n=[...n].sort((e,s)=>(s.totalSpent||0)-(e.totalSpent||0)):u==="orders"?n=[...n].sort((e,s)=>(s.ordersCount||0)-(e.ordersCount||0)):u==="name"&&(n=[...n].sort((e,s)=>String(e.name||"").localeCompare(String(s.name||""))));const C=n.length?`<div class="table-wrap"><table class="table cus-table">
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
          ${n.map(e=>`<tr data-cid="${r(e.id)}">
            <td><div class="cell-main">${p(e.name||"AP",42)}<div class="cus-who"><b>${r(e.name||"Atelier Patron")}</b><small>${r(e.email||"\u2014")}</small></div></div></td>
            <td>${r(e.phone||"\u2014")}</td>
            <td>${r(e.city||"\u2014")}</td>
            <td class="num">${l(e.ordersCount||0)}</td>
            <td class="num cus-spend">${a(e.totalSpent||0)}</td>
            <td><div class="cus-tags">${(e.tags||[]).slice(0,3).map(s=>`<span class="cus-tag">${r(s)}</span>`).join("")}${e.subscribed?'<span class="cus-tag">Newsletter</span>':""}</div></td>
            <td>${e.lastOrderAt?r(f(new Date(e.lastOrderAt).getTime(),!0)):'<span class="cus-none">\u2014</span>'}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>`:y("No patrons found",b?"Try another name, email, or phone number.":"Registered patrons, guest buyers, and newsletter subscribers appear here.","users");i.innerHTML=`
    <div class="cus-list">
      <div class="statbar cus-tiles">
        <article class="card">
          <div class="stat__label">Total Patrons</div>
          <div class="stat__val">${l(o.length)}</div>
          <div class="stat__meta">Deduplicated CRM records</div>
        </article>
        <article class="card">
          <div class="stat__label">Repeat Buyers</div>
          <div class="stat__val">${l(v)}</div>
          <div class="stat__meta">2+ storefront orders</div>
        </article>
        <article class="card">
          <div class="stat__label">Newsletter Opt-Ins</div>
          <div class="stat__val">${l(g)}</div>
          <div class="stat__meta">Consented subscribers</div>
        </article>
        <article class="card">
          <div class="stat__label">Cumulative Spend</div>
          <div class="stat__val">${a(S)}</div>
          <div class="stat__meta">Non-cancelled orders</div>
        </article>
      </div>

      <div class="toolbar cus-bar">
        <div class="chips cus-segs">
          ${[["all","All",o.length],["repeat","Repeat",v],["subscribed","Subscribers",g],["vip","VIP",o.filter(e=>(e.tags||[]).some(s=>s.toLowerCase()==="vip")).length],["registered","Registered",o.filter(e=>e.source==="registered").length]].map(([e,s,q])=>`<button type="button" class="chip" data-seg="${e}" aria-pressed="${h===e}">${s}<span class="cus-chip-n">${q}</span></button>`).join("")}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cus-export>${d("download")}Export CSV</button>
          <button class="btn btn--sm btn--primary" type="button" data-cus-add>${d("plus")}Add Patron</button>
        </div>
      </div>

      <div class="card cus-tablecard">
        <header class="card__head cus-tablehead">
          <h2 class="card__title">Patron Directory <span class="cus-showing">${l(n.length)}</span></h2>
          <div class="card__actions">
            <div class="input-icon cus-search">
              ${d("search")}
              <input class="input" type="search" value="${r(P)}" placeholder="Search patrons\u2026" data-cus-q aria-label="Search customers" />
            </div>
            <div class="cus-sort">
              <select class="select" data-cus-sort aria-label="Sort patrons">
                <option value="recent" ${u==="recent"?"selected":""}>Most recent</option>
                <option value="spend" ${u==="spend"?"selected":""}>Highest spend</option>
                <option value="orders" ${u==="orders"?"selected":""}>Most orders</option>
                <option value="name" ${u==="name"?"selected":""}>Name A\u2013Z</option>
              </select>
            </div>
          </div>
        </header>
        ${C}
      </div>
    </div>
  `,i.querySelectorAll("[data-seg]").forEach(e=>{e.addEventListener("click",()=>{h=e.dataset.seg||"all",_()})});const A=i.querySelector("[data-cus-q]");A?.addEventListener("input",()=>{P=A.value;const e=A.selectionStart;_();const s=i.querySelector("[data-cus-q]");s&&(s.focus(),e!=null&&s.setSelectionRange(e,e))}),i.querySelector("[data-cus-sort]")?.addEventListener("change",e=>{u=e.target.value,_()}),i.querySelector("[data-cus-add]")?.addEventListener("click",E),i.querySelector("[data-cus-export]")?.addEventListener("click",()=>{const e=[["ID","Name","Email","Phone","City","Orders","TotalSpent_BDT","Subscribed","Tags"],...n.map(s=>[s.id,s.name,s.email,s.phone,s.city,s.ordersCount,s.totalSpent,s.subscribed?"Yes":"No",(s.tags||[]).join("; ")])];m(`nefertum-customers-${new Date().toISOString().slice(0,10)}.csv`,c(e))}),i.querySelectorAll("tbody tr[data-cid]").forEach(e=>{e.addEventListener("click",()=>{const s=o.find(q=>q.id===e.dataset.cid);s&&T(s)})})}const O={title:"Customers",mount(t){i=t,N=()=>w(),window.addEventListener("nefertum:admin-auth",N)},enter({params:t}){_(),w().then(()=>{if(t&&t[0]){const r=o.find(a=>a.id===t[0]);r&&T(r)}})},leave(){}};export{O as page};
