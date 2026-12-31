const w=()=>window.__nefertumAdminApi,Z=25,U=180;let l=null,E=!1,e={},c=[],S="all",L="",y="recent",u=0,F=[],k=null,$=null,g=null,P=!1,_=!1;function j(){return window.__adminAuthenticated&&window.__adminRole==="admin"}function T(a){for(let s=0;s<a.length;s++){const t=a[s];t&&!t._q&&(t._q=`${t.name||""} ${t.email||""} ${t.phone||""} ${t.city||""} ${(t.tags||[]).join(" ")}`.toLowerCase())}return a}function R(){const a=L.trim().toLowerCase();let s=c.filter(t=>S==="repeat"&&Number(t.ordersCount||0)<2||S==="subscribed"&&!t.subscribed||S==="vip"&&!(t.tags||[]).some(r=>r.toLowerCase()==="vip")||S==="registered"&&t.source!=="registered"?!1:a?(t._q||`${t.name} ${t.email} ${t.phone} ${t.city} ${(t.tags||[]).join(" ")}`.toLowerCase()).includes(a):!0);return y==="spend"?s=[...s].sort((t,r)=>(r.totalSpent||0)-(t.totalSpent||0)):y==="orders"?s=[...s].sort((t,r)=>(r.ordersCount||0)-(t.ordersCount||0)):y==="name"&&(s=[...s].sort((t,r)=>String(t.name||"").localeCompare(String(r.name||"")))),s}async function N(a=!1){if(!j())return;const s=w();if(!a){if(window.__nefertumSyncPromise)try{await window.__nefertumSyncPromise}catch{}const r=Number(window.__nefertumCustomersSyncedAt||0);if(s&&Array.isArray(s.$.customers)&&r>0&&Date.now()-r<5e3){c=T(s.$.customers),_&&h();return}}if(P&&!a)return;if(g)try{g.abort()}catch{}const t=new AbortController;g=t,P=!0;try{const r=await fetch("/api/customers",{signal:t.signal});if(!r.ok)return;const m=await r.json();c=T(Array.isArray(m.customers)?m.customers:[]),s&&s.$&&(s.$.customers=c,window.__nefertumCustomersSyncedAt=Date.now(),s.notifyStore("customers")),_&&h()}catch(r){r?.name}finally{g===t&&(g=null,P=!1)}}function G(){const a=w();if(!a||!j())return;const{openModal:s,toast:t}=a,r=s({title:"Add Patron Record",body:`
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
    `,foot:'<button class="btn" type="button" data-dismiss>Cancel</button><button class="btn btn--primary" type="submit" form="cus-add-form">Save Patron</button>'});r.el.querySelector("#cus-add-form")?.addEventListener("submit",async m=>{m.preventDefault();const n=r.el.querySelector("#cus-new-err"),d=r.el.querySelector("#cus-new-tags").value.split(",").map(C=>C.trim()).filter(Boolean),o={name:r.el.querySelector("#cus-new-name").value.trim(),email:r.el.querySelector("#cus-new-email").value.trim(),phone:r.el.querySelector("#cus-new-phone").value.trim(),city:r.el.querySelector("#cus-new-city").value.trim(),notes:r.el.querySelector("#cus-new-notes").value.trim(),tags:d},p=await fetch("/api/customers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(o)}),f=await p.json().catch(()=>({}));if(!p.ok){n.textContent=f.error||"Failed to add customer.";return}t("Patron saved.",{ico:"check"}),r.close(),await N(!0)})}function D(a){const s=w();if(!s||!a)return;const{escapeHtml:t,formatBDT:r,formatNum:m,formatDate:n,openSheet:d,toast:o,avatar:p}=s,f=d({title:a.name||"Atelier Patron",wide:!0,body:`
      <div class="cus-prof">
        <div class="card cus-hero">
          <div class="cus-hero__id">
            ${p(a.name||"AP",45,"lg")}
            <div class="cus-hero__txt">
              <b class="cus-hero__name">${t(a.name||"Atelier Patron")}</b>
              <ul class="cus-hero__contact">
                ${a.email?`<li>${t(a.email)}</li>`:""}
                ${a.phone?`<li>${t(a.phone)}</li>`:""}
                ${a.city?`<li>${t(a.city)}</li>`:""}
              </ul>
            </div>
          </div>
          <div class="cus-hero__ltv">
            <span class="label">Lifetime Spend</span>
            <b class="cus-hero__val">${r(a.totalSpent||0)}</b>
          </div>
        </div>

        <div class="card">
          <dl class="cus-facts">
            <div><dt>Orders</dt><dd>${m(a.ordersCount||0)}</dd></div>
            <div><dt>Newsletter</dt><dd>${a.subscribed?"Subscribed":"Not subscribed"}</dd></div>
            <div><dt>Last Order</dt><dd>${a.lastOrderAt?t(n(new Date(a.lastOrderAt).getTime(),!0)):"\u2014"}</dd></div>
            <div><dt>Source</dt><dd>${t(a.source||"patron")}</dd></div>
          </dl>
        </div>

        <form class="card cus-form" id="cus-edit-form">
          <label class="field"><span class="label">Tags (comma-separated)</span><input class="input" id="cus-edit-tags" value="${t((a.tags||[]).join(", "))}" /></label>
          <label class="field"><span class="label">Concierge Notes</span><textarea class="textarea cus-note" id="cus-edit-notes" rows="4">${t(a.notes||"")}</textarea></label>
          <div class="cus-note__foot">
            <span class="card__sub">Persisted via /api/customers</span>
            <button type="submit" class="btn btn--sm btn--primary">Update Patron</button>
          </div>
        </form>
      </div>
    `});f.el.querySelector("#cus-edit-form")?.addEventListener("submit",async C=>{C.preventDefault();const q=f.el.querySelector("#cus-edit-tags").value.split(",").map(x=>x.trim()).filter(Boolean),M=f.el.querySelector("#cus-edit-notes").value.trim(),v=await fetch(`/api/customers/${encodeURIComponent(a.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({tags:q,notes:M})}),A=await v.json().catch(()=>({}));if(!v.ok){o(A.error||"Failed to update customer",{ico:"alert"});return}o("Patron updated.",{ico:"check"}),f.close(),await N(!0)})}function H(){if(!l||E)return;const a=w();if(!a)return;const{escapeHtml:s,iconSvg:t,exportCsv:r,csvEscape:m}=a;if(window.__adminAuthenticated&&window.__adminRole==="worker"){l.innerHTML=`<div class="card"><div class="empty">${t("alert")}<b>Customer Directory Restricted</b><span>Only Administrators can view patron CRM records.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`,E=!0,e={};return}l.innerHTML=`
    <div class="cus-list">
      <div class="statbar cus-tiles">
        <article class="card">
          <div class="stat__label">Total Patrons</div>
          <div class="stat__val" data-cus-stat="total">0</div>
          <div class="stat__meta">Deduplicated CRM records</div>
        </article>
        <article class="card">
          <div class="stat__label">Repeat Buyers</div>
          <div class="stat__val" data-cus-stat="repeat">0</div>
          <div class="stat__meta">2+ storefront orders</div>
        </article>
        <article class="card">
          <div class="stat__label">Newsletter Opt-Ins</div>
          <div class="stat__val" data-cus-stat="subscribed">0</div>
          <div class="stat__meta">Consented subscribers</div>
        </article>
        <article class="card">
          <div class="stat__label">Cumulative Spend</div>
          <div class="stat__val" data-cus-stat="ltv">\u09F30</div>
          <div class="stat__meta">Non-cancelled orders</div>
        </article>
      </div>

      <div class="toolbar cus-bar">
        <div class="chips cus-segs">
          ${[["all","All"],["repeat","Repeat"],["subscribed","Subscribers"],["vip","VIP"],["registered","Registered"]].map(([n,d])=>`<button type="button" class="chip" data-seg="${n}" aria-pressed="${S===n}">${d}<span class="cus-chip-n" data-seg-n="${n}">0</span></button>`).join("")}
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-cus-export>${t("download")}Export CSV</button>
          <button class="btn btn--sm btn--primary" type="button" data-cus-add>${t("plus")}Add Patron</button>
        </div>
      </div>

      <div class="card cus-tablecard">
        <header class="card__head cus-tablehead">
          <h2 class="card__title">Patron Directory <span class="cus-showing" data-cus-showing>0</span></h2>
          <div class="card__actions">
            <div class="input-icon cus-search">
              ${t("search")}
              <input class="input" type="search" value="${s(L)}" placeholder="Search patrons\u2026" data-cus-q aria-label="Search customers" />
            </div>
            <div class="cus-sort">
              <select class="select" data-cus-sort aria-label="Sort patrons">
                <option value="recent" ${y==="recent"?"selected":""}>Most recent</option>
                <option value="spend" ${y==="spend"?"selected":""}>Highest spend</option>
                <option value="orders" ${y==="orders"?"selected":""}>Most orders</option>
                <option value="name" ${y==="name"?"selected":""}>Name A\u2013Z</option>
              </select>
            </div>
          </div>
        </header>
        <div class="table-wrap" data-cus-tablewrap>
          <table class="table cus-table">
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
            <tbody data-cus-tbody></tbody>
          </table>
        </div>
        <div data-cus-empty hidden></div>
        <div class="toolbar" data-cus-pager style="padding:12px 16px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <span class="card__sub" data-cus-pager-info>Showing 0 of 0</span>
          <div style="display:flex;align-items:center;gap:8px">
            <button type="button" class="btn btn--sm" data-cus-prev disabled>Prev</button>
            <span class="card__sub" data-cus-page-label>Page 1 / 1</span>
            <button type="button" class="btn btn--sm" data-cus-next disabled>Next</button>
          </div>
        </div>
      </div>
    </div>
  `,e={statTotal:l.querySelector('[data-cus-stat="total"]'),statRepeat:l.querySelector('[data-cus-stat="repeat"]'),statSubscribed:l.querySelector('[data-cus-stat="subscribed"]'),statLtv:l.querySelector('[data-cus-stat="ltv"]'),segs:l.querySelector(".cus-segs"),showing:l.querySelector("[data-cus-showing]"),searchInput:l.querySelector("[data-cus-q]"),sortSelect:l.querySelector("[data-cus-sort]"),tableWrap:l.querySelector("[data-cus-tablewrap]"),tbody:l.querySelector("[data-cus-tbody]"),emptyHost:l.querySelector("[data-cus-empty]"),pager:l.querySelector("[data-cus-pager]"),pagerInfo:l.querySelector("[data-cus-pager-info]"),pageLabel:l.querySelector("[data-cus-page-label]"),prevBtn:l.querySelector("[data-cus-prev]"),nextBtn:l.querySelector("[data-cus-next]")},e.segs?.addEventListener("click",n=>{const d=n.target.closest("[data-seg]");d&&(S=d.dataset.seg||"all",u=0,h())}),e.searchInput?.addEventListener("input",()=>{const n=e.searchInput.value;$&&clearTimeout($),$=setTimeout(()=>{$=null,L=n,u=0,h()},180)}),e.sortSelect?.addEventListener("change",n=>{y=n.target.value,u=0,h()}),l.querySelector("[data-cus-add]")?.addEventListener("click",G),l.querySelector("[data-cus-export]")?.addEventListener("click",()=>{const n=R(),d=[["ID","Name","Email","Phone","City","Orders","TotalSpent_BDT","Subscribed","Tags"],...n.map(o=>[o.id,o.name,o.email,o.phone,o.city,o.ordersCount,o.totalSpent,o.subscribed?"Yes":"No",(o.tags||[]).join("; ")])];r(`nefertum-customers-${new Date().toISOString().slice(0,10)}.csv`,m(d))}),e.tbody?.addEventListener("click",n=>{const d=n.target.closest("tr[data-cid]");if(!d)return;const o=c.find(p=>p.id===d.dataset.cid);o&&D(o)}),e.tbody?.addEventListener("keydown",n=>{if(n.key!=="Enter"&&n.key!==" ")return;const d=n.target.closest("tr[data-cid]");if(!d)return;n.preventDefault();const o=c.find(p=>p.id===d.dataset.cid);o&&D(o)}),e.prevBtn?.addEventListener("click",()=>{u>0&&(u-=1,h())}),e.nextBtn?.addEventListener("click",()=>{const n=R(),d=Math.max(1,Math.ceil(n.length/25));u<d-1&&(u+=1,h())}),E=!0}function h(){if(!l||!_)return;const a=w();if(!a)return;if(window.__adminAuthenticated&&window.__adminRole==="worker"){H();return}H();const{escapeHtml:s,formatBDT:t,formatNum:r,formatDate:m,emptyState:n,avatar:d}=a;let o=0,p=0,f=0,C=0,q=0;for(const i of c)Number(i.ordersCount||0)>=2&&(o+=1),i.subscribed&&(p+=1),(i.tags||[]).some(b=>b.toLowerCase()==="vip")&&(f+=1),i.source==="registered"&&(C+=1),q+=Number(i.totalSpent)||0;e.statTotal&&(e.statTotal.textContent=r(c.length)),e.statRepeat&&(e.statRepeat.textContent=r(o)),e.statSubscribed&&(e.statSubscribed.textContent=r(p)),e.statLtv&&(e.statLtv.textContent=t(q));const M={all:c.length,repeat:o,subscribed:p,vip:f,registered:C};e.segs&&e.segs.querySelectorAll("[data-seg]").forEach(i=>{const b=i.dataset.seg;i.setAttribute("aria-pressed",String(S===b));const O=i.querySelector("[data-seg-n]");O&&(O.textContent=String(M[b]||0))});const v=R();e.showing&&(e.showing.textContent=r(v.length));const A=Math.max(1,Math.ceil(v.length/25));u>=A&&(u=Math.max(0,A-1));const x=u*25,I=v.slice(x,x+25),B=e.tbody&&e.tbody.contains(document.activeElement)&&document.activeElement.closest?.("tr[data-cid]")?.dataset?.cid||"";if(!v.length)e.tableWrap&&(e.tableWrap.hidden=!0),e.emptyHost&&(e.emptyHost.hidden=!1,e.emptyHost.innerHTML=n("No patrons found",L.trim()?"Try another name, email, or phone number.":"Registered patrons, guest buyers, and newsletter subscribers appear here.","users")),e.tbody&&(e.tbody.innerHTML=""),e.pager&&(e.pager.hidden=!0);else if(e.tableWrap&&(e.tableWrap.hidden=!1),e.emptyHost&&(e.emptyHost.hidden=!0,e.emptyHost.innerHTML=""),e.tbody&&(e.tbody.innerHTML=I.map(i=>`<tr data-cid="${s(i.id)}" role="button" tabindex="0" aria-label="View patron ${s(i.name||"Atelier Patron")}">
        <td><div class="cell-main">${d(i.name||"AP",42)}<div class="cus-who"><b>${s(i.name||"Atelier Patron")}</b><small>${s(i.email||"\u2014")}</small></div></div></td>
        <td>${s(i.phone||"\u2014")}</td>
        <td>${s(i.city||"\u2014")}</td>
        <td class="num">${r(i.ordersCount||0)}</td>
        <td class="num cus-spend">${t(i.totalSpent||0)}</td>
        <td><div class="cus-tags">${(i.tags||[]).slice(0,3).map(b=>`<span class="cus-tag">${s(b)}</span>`).join("")}${i.subscribed?'<span class="cus-tag">Newsletter</span>':""}</div></td>
        <td>${i.lastOrderAt?s(m(new Date(i.lastOrderAt).getTime(),!0)):'<span class="cus-none">\u2014</span>'}</td>
      </tr>`).join("")),e.pager){e.pager.hidden=!1;const i=x+1,b=Math.min(v.length,x+I.length);e.pagerInfo&&(e.pagerInfo.textContent=`Showing ${r(i)}\u2013${r(b)} of ${r(v.length)} patrons`),e.pageLabel&&(e.pageLabel.textContent=`Page ${u+1} / ${A}`),e.prevBtn&&(e.prevBtn.disabled=u<=0),e.nextBtn&&(e.nextBtn.disabled=u>=A-1)}B&&e.tbody&&Array.from(e.tbody.querySelectorAll("tr[data-cid]")).find(b=>b.dataset.cid===B)?.focus?.()}const V={title:"Customers",mount(a){l=a;const s=w();s&&F.push(s.subscribeStore("customers",()=>{Array.isArray(s.$.customers)&&(c=T(s.$.customers)),_&&h()})),k=()=>{_&&N(!1)},window.addEventListener("nefertum:admin-auth",k)},enter({params:a}){_=!0;const s=w();!c.length&&s&&Array.isArray(s.$.customers)&&s.$.customers.length&&(c=T(s.$.customers)),H(),h(),N(!1).then(()=>{if(_&&a&&a[0]){const t=c.find(r=>r.id===a[0]);t&&D(t)}})},leave(){if(_=!1,$&&(clearTimeout($),$=null),g){try{g.abort()}catch{}g=null,P=!1}E=!1,e={},l&&(l.innerHTML="")}};export{V as page};
