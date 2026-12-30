const k=()=>window.__nefertumAdminApi,J=25,K=180;let c=null,W=!1,a={},C="all",L="",g=0,_=new Set,w=[],Z=[],j=null,T=null,x=null,q=!1,I=!1,M=!1,V=0;function D(t,e){const l=e.normalizeOrderStatus(t.status||"pending"),s=t.orderId||t.id,u=t.customerName||"Atelier Patron",h=t.phone||"",y=t.city||"",n=t.paymentMethod||"cod",d=t.paymentDetails?.trxId||"";return{id:s,orderRef:s,customerName:u,phone:h,city:y,address:t.address||"",zone:t.zone||"inside_dhaka",paymentMethod:n,trxId:d,senderPhone:t.paymentDetails?.senderPhone||"",couponCode:t.couponCode||null,discount:Number(t.discount||t.couponDiscount||0),shipping:Number(t.deliveryCost||0),giftWrap:!!t.giftWrap,giftNote:t.giftNote||"",total:Number(t.finalTotal||0),lines:Array.isArray(t.items)?t.items:[],status:l,placed:new Date(t.placedAt||t.createdAt||Date.now()).getTime()||Date.now(),_q:`${s} ${u} ${h} ${y} ${d} ${n}`.toLowerCase()}}function E(){const t=k();return w.length>0?w:t&&Array.isArray(window.__nefertumRawOrders)&&window.__nefertumRawOrders.length>0?(w=window.__nefertumRawOrders.map(e=>D(e,t)),w):!t||!Array.isArray(t.$.orders)?[]:t.$.orders.map(e=>({id:e.orderRef||e.id,orderRef:e.orderRef||e.id,customerName:e.customerName||t.getCustomer(e.customerId)?.name||"Atelier Patron",phone:e.phone||"",city:e.city||"",address:e.address||"",zone:e.zone||"",paymentMethod:e.paymentMethod||(String(e.payment||"").toLowerCase().includes("bkash")?"bkash":String(e.payment||"").toLowerCase().includes("nagad")?"nagad":"cod"),trxId:e.trxId||"",senderPhone:e.senderPhone||"",couponCode:e.couponCode||null,discount:Number(e.discount||0),shipping:Number(e.shipping||0),giftWrap:!!e.giftWrap,giftNote:e.giftNote||"",total:t.orderTotal(e),lines:Array.isArray(e.lines)?e.lines:[],status:t.normalizeOrderStatus(e.status||"pending"),placed:Number(e.placed)||Date.now()}))}function H(t){const e=L.trim().toLowerCase();return C==="all"&&!e?t:t.filter(l=>C!=="all"&&l.status!==C?!1:e?(l._q||`${l.orderRef} ${l.customerName} ${l.phone} ${l.city} ${l.trxId} ${l.paymentMethod}`.toLowerCase()).includes(e):!0)}async function N(t=!1){if(!window.__adminAuthenticated)return;const e=k();if(!e)return;if(!t){if(window.__nefertumSyncPromise)try{await window.__nefertumSyncPromise}catch{}const s=Number(window.__nefertumStoreSyncedAt||0);if(Array.isArray(window.__nefertumRawOrders)&&s>0&&Date.now()-s<5e3){w=window.__nefertumRawOrders.map(u=>D(u,e)),I&&S();return}}if(q&&!t)return;if(x)try{x.abort()}catch{}const l=new AbortController;x=l,q=!0;try{const s=await fetch("/api/orders",{signal:l.signal});if(!s.ok)return;const u=await s.json(),h=Array.isArray(u.orders)?u.orders:[];window.__nefertumRawOrders=h,w=h.map(y=>D(y,e)),e.$&&(e.$.orders=w.map(y=>({...y})),e.notifyStore("orders")),I&&S()}catch(s){s?.name}finally{x===l&&(x=null,q=!1)}}async function F(t,e,{skipRefresh:l=!1,silent:s=!1}={}){const u=k();try{const h=await fetch(`/api/orders/${encodeURIComponent(t)}/status`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:e})}),y=await h.json().catch(()=>({}));if(!h.ok)return s||u?.toast(y.error||"Failed to update order status",{ico:"alert"}),!1;const n=w.find(d=>d.orderRef===t||d.id===t);return n&&(n.status=u?.normalizeOrderStatus?u.normalizeOrderStatus(e):e),s||u?.toast(`Order ${t} marked ${e.toUpperCase()}.`,{ico:"check"}),l||(await N(!0),window.loadLiveOrdersLedger?.(!1)),!0}catch{return s||u?.toast("Network error updating order status",{ico:"alert"}),!1}}function B(t,e=null){const l=k();if(!l||!t)return;const{escapeHtml:s,formatBDT:u,formatDateTime:h,statusPill:y,iconSvg:n,CANONICAL_STATUSES:d,STATUS_META:o,openSheet:p}=l,b=e||document.activeElement,m=window.__adminRole==="worker",v=t.status==="delivered"||t.status==="cancelled",$=["pending","paid","packed","shipped","delivered"],A=t.status==="cancelled"?-1:Math.max(0,$.indexOf(t.status)),R=t.status==="cancelled"?0:Math.round(A/($.length-1)*100),O=t.lines.length?t.lines.map(i=>{const f=Math.max(1,Number(i.qty)||1),P=Number(i.price)||0;return`<li>
          <div class="ord-lines__name">
            <b>${s(i.name||i.id||"Fragrance")}</b>
            <small>${s(i.format||i.size||"Extrait")} \xB7 Qty ${f}</small>
          </div>
          <b>${u(P*f)}</b>
        </li>`}).join(""):'<li><span class="ops-muted">No line items recorded</span></li>',U=d.map(i=>`<option value="${i}" ${t.status===i?"selected":""}>${s(o[i]?.label||i)}</option>`).join(""),r=p({title:`Order ${t.orderRef}`,wide:!0,body:`
      <div class="ord-sh">
        <div class="ord-sh__meta">
          <span data-o="pill">${y(t.status)}</span>
          <span>Placed ${s(h(t.placed))}</span>
          <span>${s(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?` \xB7 TrxID: ${s(t.trxId)}`:""}</span>
        </div>

        <div data-o="banner">${t.status==="cancelled"?`<div class="ord-banner ord-banner--cancel">${n("alert")}<div><b>Order Cancelled</b><div>Stock for this order has been restored to the Atelier inventory.</div></div></div>`:""}</div>

        <div class="ord-steps ${t.status==="cancelled"?"is-closed":""}">
          <div class="ord-steps__track"><span class="ord-steps__fill" style="width:${R}%"></span></div>
          <ol>
            ${$.map((i,f)=>{const P=t.status!=="cancelled"&&f<A,z=t.status!=="cancelled"&&f===A;return`<li class="ord-step ${P?"is-done":""} ${z?"is-current":""}">
                <span class="ord-step__dot">${n("check")}<i>${f+1}</i></span>
                <b>${s(o[i]?.label||i)}</b>
              </li>`}).join("")}
          </ol>
        </div>

        <section class="ord-sec">
          <h3>Items <span>${t.lines.length}</span></h3>
          <ul class="ord-lines">${O}</ul>
          <dl class="ord-sum">
            <div><dt>Delivery</dt><dd>${u(t.shipping)}</dd></div>
            ${t.discount>0?`<div><dt>Discount${t.couponCode?` (${s(t.couponCode)})`:""}</dt><dd>-${u(t.discount)}</dd></div>`:""}
            ${t.giftWrap?`<div><dt>Gift Wrap</dt><dd>${s(t.giftNote||"Included (\u09F30)")}</dd></div>`:""}
            <div class="ord-sum__total"><dt>Total</dt><dd>${u(t.total)}</dd></div>
          </dl>
        </section>

        <div class="ord-two">
          <div class="ord-box">
            <h3>Patron &amp; Dispatch</h3>
            <p><b>${s(t.customerName)}</b><br/>${s(t.phone||"N/A")}<br/>${s(t.address||"")} ${s(t.city||"")}</p>
          </div>
          <div class="ord-box">
            <h3>Payment Details</h3>
            <p data-o="pay">${s(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?`<br/>TrxID: ${s(t.trxId)}`:""}${t.senderPhone?`<br/>Sender: ${s(t.senderPhone)}`:""}</p>
          </div>
        </div>
      </div>
    `,foot:`
      <div class="ord-foot">
        <select class="select" id="ord-sheet-status" style="width:auto;min-width:160px" ${m&&v?'disabled title="Terminal orders can only be modified by an Admin"':""}>
          ${U}
        </select>
        <div class="ord-foot__end">
          <a class="btn btn--sm" href="/api/orders/${encodeURIComponent(t.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a>
          <button class="btn btn--sm btn--primary" type="button" id="ord-sheet-save" ${m&&v?"disabled":""}>Update Status</button>
        </div>
      </div>
    `,onClose(){if(b&&document.contains(b)&&typeof b.focus=="function")try{b.focus()}catch{}else if(a.tbody&&t?.orderRef){const i=Array.from(a.tbody.querySelectorAll("tr[data-order-id]")).find(f=>f.dataset.orderId===t.orderRef);try{i?.focus?.()}catch{}}}});r.el.querySelector("#ord-sheet-save")?.addEventListener("click",async()=>{const f=r.el.querySelector("#ord-sheet-status")?.value;if(!f)return;await F(t.orderRef,f)&&r.close()})}function G(){if(!c||W)return;const t=k();if(!t)return;V+=1;const{escapeHtml:e,iconSvg:l,CANONICAL_STATUSES:s,STATUS_META:u,exportCsv:h,csvEscape:y}=t;c.innerHTML=`
    <div class="statbar">
      <article class="card ord-stat">
        <div class="stat__label">Total Orders</div>
        <div class="stat__val" data-ord-stat="total">0</div>
        <div class="stat__meta">Across all 6 canonical stages</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Gross Active Revenue</div>
        <div class="stat__val" data-ord-stat="revenue">\u09F30</div>
        <div class="stat__meta">Excludes cancelled orders</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">In Fulfillment</div>
        <div class="stat__val" data-ord-stat="pending">0</div>
        <div class="stat__meta">Pending, paid &amp; packed</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Delivered / Cancelled</div>
        <div class="stat__val" data-ord-stat="terminal">0 / 0</div>
        <div class="stat__meta">Completed &amp; restored</div>
      </article>
    </div>

    <div class="ord-bar">
      <div class="ord-tabs-scroll">
        <div class="seg ord-tabs" role="tablist" aria-label="Filter orders by status">
          <button type="button" data-status="all" aria-selected="${C==="all"}">All <span class="ord-tabs__n" data-tab-n="all">0</span></button>
          ${s.map(n=>`<button type="button" data-status="${n}" aria-selected="${C===n}">${e(u[n]?.label||n)} <span class="ord-tabs__n" data-tab-n="${n}">0</span></button>`).join("")}
        </div>
      </div>
      <div class="toolbar">
        <div class="input-icon ord-search">
          ${l("search")}
          <input class="input" type="search" value="${e(L)}" placeholder="Search order ID, patron, phone, TrxID\u2026" data-ord-q aria-label="Search orders" />
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-export>${l("download")}<span class="ord-export__t">Export CSV</span></button>
          <button class="btn btn--sm" type="button" data-ord-refresh>Refresh</button>
        </div>
      </div>
    </div>

    <div class="card ord-card">
      <div class="table-wrap" data-ord-tablewrap>
        <table class="table ord-table">
          <thead>
            <tr>
              <th class="ord-cbox"><label class="ord-check"><input type="checkbox" id="ord-check-all" aria-label="Select all orders on this page"/></label></th>
              <th>Order</th>
              <th>Patron</th>
              <th>Placed</th>
              <th class="ord-col-pay">Payment</th>
              <th>Items</th>
              <th class="num">Total (\u09F3)</th>
              <th>Invoice</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody data-ord-tbody></tbody>
        </table>
      </div>
      <div data-ord-empty hidden></div>
      <div class="toolbar" data-ord-pager style="padding:12px 16px;border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span class="card__sub" data-ord-pager-info>Showing 0 of 0</span>
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="btn btn--sm" data-ord-prev disabled>Prev</button>
          <span class="card__sub" data-ord-page-label>Page 1 / 1</span>
          <button type="button" class="btn btn--sm" data-ord-next disabled>Next</button>
        </div>
      </div>
    </div>
    <div data-ord-bulk-host></div>
  `,a={statTotal:c.querySelector('[data-ord-stat="total"]'),statRevenue:c.querySelector('[data-ord-stat="revenue"]'),statPending:c.querySelector('[data-ord-stat="pending"]'),statTerminal:c.querySelector('[data-ord-stat="terminal"]'),tabs:c.querySelector(".ord-tabs"),searchInput:c.querySelector("[data-ord-q]"),tableWrap:c.querySelector("[data-ord-tablewrap]"),checkAll:c.querySelector("#ord-check-all"),tbody:c.querySelector("[data-ord-tbody]"),emptyHost:c.querySelector("[data-ord-empty]"),pager:c.querySelector("[data-ord-pager]"),pagerInfo:c.querySelector("[data-ord-pager-info]"),pageLabel:c.querySelector("[data-ord-page-label]"),prevBtn:c.querySelector("[data-ord-prev]"),nextBtn:c.querySelector("[data-ord-next]"),bulkHost:c.querySelector("[data-ord-bulk-host]")},a.tabs?.addEventListener("click",n=>{const d=n.target.closest("button[data-status]");d&&(C=d.dataset.status||"all",g=0,S())}),a.searchInput?.addEventListener("input",()=>{const n=a.searchInput.value;T&&clearTimeout(T),T=setTimeout(()=>{T=null,L=n,g=0,S()},180)}),c.querySelector("[data-ord-refresh]")?.addEventListener("click",()=>{N(!0)}),c.querySelector("[data-export]")?.addEventListener("click",()=>{const n=H(E()),d=[["OrderID","Patron","Phone","City","Payment","TrxID","Status","Total_BDT","Placed"],...n.map(o=>[o.orderRef,o.customerName,o.phone,o.city,o.paymentMethod,o.trxId,o.status,o.total,new Date(o.placed).toISOString()])];h(`nefertum-orders-${new Date().toISOString().slice(0,10)}.csv`,y(d))}),a.checkAll?.addEventListener("change",n=>{const d=H(E()),o=Math.max(1,Math.ceil(d.length/25)),p=Math.min(g,o-1),b=d.slice(p*25,(p+1)*25);n.target.checked?b.forEach(m=>_.add(m.orderRef)):b.forEach(m=>_.delete(m.orderRef)),S()}),a.tbody?.addEventListener("click",n=>{if(n.target.closest(".ord-row-check")){n.stopPropagation();return}const d=n.target.closest("[data-open-order]");if(d){n.stopPropagation();const b=E().find(m=>m.orderRef===d.dataset.openOrder);b&&B(b,d);return}if(n.target.closest("a, input, label, button"))return;const o=n.target.closest("tr[data-order-id]");if(!o)return;const p=E().find(b=>b.orderRef===o.dataset.orderId);p&&B(p,o)}),a.tbody?.addEventListener("change",n=>{const d=n.target.closest(".ord-row-check");if(!d)return;const o=d.dataset.oid;d.checked?_.add(o):_.delete(o),S()}),a.tbody?.addEventListener("keydown",n=>{if(n.key!=="Enter"&&n.key!==" "||n.target.closest("a, input, label, button"))return;const d=n.target.closest("tr[data-order-id]");if(!d)return;n.preventDefault();const o=E().find(p=>p.orderRef===d.dataset.orderId);o&&B(o,d)}),a.prevBtn?.addEventListener("click",()=>{g>0&&(g-=1,S())}),a.nextBtn?.addEventListener("click",()=>{const n=H(E()),d=Math.max(1,Math.ceil(n.length/25));g<d-1&&(g+=1,S())}),a.bulkHost?.addEventListener("click",async n=>{if(n.target.closest("[data-bulk-clear]")){if(M)return;_.clear(),S();return}const d=n.target.closest("[data-bulk-status]");if(!d||M||_.size===0)return;const o=d.dataset.bulkStatus,p=Array.from(_),b=k();M=!0,a.bulkHost.querySelectorAll("[data-bulk-status], [data-bulk-clear]").forEach($=>{$.disabled=!0});let m=0,v=0;try{for(const $ of p)await F($,o,{skipRefresh:!0,silent:!0})?m+=1:v+=1}finally{M=!1,_.clear(),m>0?(await N(!0),window.loadLiveOrdersLedger?.(!1)):S(),v===0?b?.toast(`Updated ${m} order${m===1?"":"s"} to ${o.toUpperCase()}.`,{ico:"check"}):m>0?b?.toast(`Updated ${m}/${p.length} orders to ${o.toUpperCase()}; ${v} failed.`,{ico:"alert"}):b?.toast(`Failed to update ${v} order${v===1?"":"s"}.`,{ico:"alert"})}}),W=!0}function S(){if(!c||!I)return;const t=k();if(!t)return;G();const{escapeHtml:e,formatBDT:l,formatNum:s,formatDateTime:u,statusPill:h,emptyState:y,CANONICAL_STATUSES:n,STATUS_META:d}=t,o=E(),p={all:o.length};for(const r of n)p[r]=0;let b=0;for(const r of o)p[r.status]=(p[r.status]||0)+1,r.status!=="cancelled"&&(b+=r.total);const m=(p.pending||0)+(p.paid||0)+(p.packed||0);a.statTotal&&(a.statTotal.textContent=s(o.length)),a.statRevenue&&(a.statRevenue.textContent=l(b)),a.statPending&&(a.statPending.textContent=s(m)),a.statTerminal&&(a.statTerminal.textContent=`${s(p.delivered||0)} / ${s(p.cancelled||0)}`),a.tabs&&a.tabs.querySelectorAll("button[data-status]").forEach(r=>{const i=r.dataset.status||"all";r.setAttribute("aria-selected",String(i===C));const f=r.querySelector("[data-tab-n]");f&&(f.textContent=String(p[i]||0))});const v=H(o),$=Math.max(1,Math.ceil(v.length/25));g>=$&&(g=Math.max(0,$-1));const A=g*25,R=v.slice(A,A+25);a.checkAll&&(a.checkAll.checked=R.length>0&&R.every(r=>_.has(r.orderRef)));const O=a.tbody&&a.tbody.contains(document.activeElement)&&document.activeElement.closest?.("tr[data-order-id]")?.dataset?.orderId||"",U=!!(a.tbody&&a.tbody.contains(document.activeElement)&&document.activeElement.matches?.("[data-open-order]"));if(!v.length)a.tableWrap&&(a.tableWrap.hidden=!0),a.emptyHost&&(a.emptyHost.hidden=!1,a.emptyHost.innerHTML=y("No orders found",L.trim()?"Try a different order ID, phone number, or patron name.":"No orders recorded in this status yet.","cart")),a.tbody&&(a.tbody.innerHTML=""),a.pager&&(a.pager.hidden=!0);else if(a.tableWrap&&(a.tableWrap.hidden=!1),a.emptyHost&&(a.emptyHost.hidden=!0,a.emptyHost.innerHTML=""),a.tbody&&(a.tbody.innerHTML=R.map(r=>{const i=_.has(r.orderRef),f=r.lines.reduce((P,z)=>P+(Number(z.qty)||1),0);return`<tr data-order-id="${e(r.orderRef)}" class="${i?"is-selected":""}" role="button" tabindex="0" aria-label="Inspect order ${e(r.orderRef)} for ${e(r.customerName)}">
          <td class="ord-cbox"><label class="ord-check"><input type="checkbox" class="ord-row-check" data-oid="${e(r.orderRef)}" ${i?"checked":""} aria-label="Select ${e(r.orderRef)}"/></label></td>
          <td><button type="button" class="ord-id" data-open-order="${e(r.orderRef)}"><b>${e(r.orderRef)}</b></button></td>
          <td><div class="cell-main"><div><b>${e(r.customerName)}</b><small>${e(r.phone||"")} \xB7 ${e(r.city||"Dhaka")}</small></div></div></td>
          <td>${e(u(r.placed))}</td>
          <td class="ord-col-pay"><span class="ord-ch">${e(String(r.paymentMethod||"cod").toUpperCase())}${r.trxId?` \xB7 ${e(r.trxId)}`:""}</span></td>
          <td>${s(f)} item${f===1?"":"s"}</td>
          <td class="num ord-total">${l(r.total)}</td>
          <td><a class="link-btn" href="/api/orders/${encodeURIComponent(r.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a></td>
          <td>${h(r.status)}</td>
        </tr>`}).join("")),a.pager){a.pager.hidden=!1;const r=A+1,i=Math.min(v.length,A+R.length);a.pagerInfo&&(a.pagerInfo.textContent=`Showing ${s(r)}\u2013${s(i)} of ${s(v.length)} orders`),a.pageLabel&&(a.pageLabel.textContent=`Page ${g+1} / ${$}`),a.prevBtn&&(a.prevBtn.disabled=g<=0),a.nextBtn&&(a.nextBtn.disabled=g>=$-1)}if(a.bulkHost&&(a.bulkHost.innerHTML=_.size>0?`<div class="ord-bulk">
          <span class="ord-bulk__n">${_.size} selected</span>
          ${["paid","packed","shipped","delivered","cancelled"].map(r=>`<button type="button" class="btn btn--sm ord-bulk__btn" data-bulk-status="${r}">${e(d[r]?.label||r)}</button>`).join("")}
          <button type="button" class="btn btn--sm ord-bulk__clear" data-bulk-clear><span>Clear</span></button>
        </div>`:""),O&&a.tbody&&!document.querySelector("dialog.sheet[open]")){const r=Array.from(a.tbody.querySelectorAll("tr[data-order-id]")).find(f=>f.dataset.orderId===O);(U?r?.querySelector("[data-open-order]"):r)?.focus?.()}}const Q={title:"Orders",mount(t){c=t;const e=k();e&&Z.push(e.subscribeStore("orders",()=>{Array.isArray(window.__nefertumRawOrders)?w=window.__nefertumRawOrders.map(l=>D(l,e)):w=[],I&&S()})),j=()=>{I&&N(!1)},window.addEventListener("nefertum:admin-auth",j)},enter({params:t}){I=!0,G(),S(),N(!1).then(()=>{if(I&&t&&t[0]){const e=E().find(l=>l.orderRef===t[0]||l.id===`#${t[0]}`);e&&B(e)}})},leave(){if(I=!1,T&&(clearTimeout(T),T=null),x){try{x.abort()}catch{}x=null,q=!1}W=!1,a={},c&&(c.innerHTML="")}};export{Q as page};
