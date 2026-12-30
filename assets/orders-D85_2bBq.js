const E=()=>window.__nefertumAdminApi,Z=25,V=180;let c=null,W=!1,a={},T="all",O="",m=0,g=new Set,$=[],F=[],j=null,R=null,k=null,q=!1,x=!1;function L(t,e){const d=e.normalizeOrderStatus(t.status||"pending"),s=t.orderId||t.id,f=t.customerName||"Atelier Patron",v=t.phone||"",h=t.city||"",n=t.paymentMethod||"cod",o=t.paymentDetails?.trxId||"";return{id:s,orderRef:s,customerName:f,phone:v,city:h,address:t.address||"",zone:t.zone||"inside_dhaka",paymentMethod:n,trxId:o,senderPhone:t.paymentDetails?.senderPhone||"",couponCode:t.couponCode||null,discount:Number(t.discount||t.couponDiscount||0),shipping:Number(t.deliveryCost||0),giftWrap:!!t.giftWrap,giftNote:t.giftNote||"",total:Number(t.finalTotal||0),lines:Array.isArray(t.items)?t.items:[],status:d,placed:new Date(t.placedAt||t.createdAt||Date.now()).getTime()||Date.now(),_q:`${s} ${f} ${v} ${h} ${o} ${n}`.toLowerCase()}}function I(){const t=E();return $.length>0?$:t&&Array.isArray(window.__nefertumRawOrders)&&window.__nefertumRawOrders.length>0?($=window.__nefertumRawOrders.map(e=>L(e,t)),$):!t||!Array.isArray(t.$.orders)?[]:t.$.orders.map(e=>({id:e.orderRef||e.id,orderRef:e.orderRef||e.id,customerName:e.customerName||t.getCustomer(e.customerId)?.name||"Atelier Patron",phone:e.phone||"",city:e.city||"",address:e.address||"",zone:e.zone||"",paymentMethod:e.paymentMethod||(String(e.payment||"").toLowerCase().includes("bkash")?"bkash":String(e.payment||"").toLowerCase().includes("nagad")?"nagad":"cod"),trxId:e.trxId||"",senderPhone:e.senderPhone||"",couponCode:e.couponCode||null,discount:Number(e.discount||0),shipping:Number(e.shipping||0),giftWrap:!!e.giftWrap,giftNote:e.giftNote||"",total:t.orderTotal(e),lines:Array.isArray(e.lines)?e.lines:[],status:t.normalizeOrderStatus(e.status||"pending"),placed:Number(e.placed)||Date.now()}))}function M(t){const e=O.trim().toLowerCase();return T==="all"&&!e?t:t.filter(d=>T!=="all"&&d.status!==T?!1:e?(d._q||`${d.orderRef} ${d.customerName} ${d.phone} ${d.city} ${d.trxId} ${d.paymentMethod}`.toLowerCase()).includes(e):!0)}async function D(t=!1){if(!window.__adminAuthenticated)return;const e=E();if(!e)return;if(!t){if(window.__nefertumSyncPromise)try{await window.__nefertumSyncPromise}catch{}const s=Number(window.__nefertumStoreSyncedAt||0);if(Array.isArray(window.__nefertumRawOrders)&&s>0&&Date.now()-s<5e3){$=window.__nefertumRawOrders.map(f=>L(f,e)),x&&y();return}}if(q&&!t)return;if(k)try{k.abort()}catch{}const d=new AbortController;k=d,q=!0;try{const s=await fetch("/api/orders",{signal:d.signal});if(!s.ok)return;const f=await s.json(),v=Array.isArray(f.orders)?f.orders:[];window.__nefertumRawOrders=v,$=v.map(h=>L(h,e)),e.$&&(e.$.orders=$.map(h=>({...h})),e.notifyStore("orders")),x&&y()}catch(s){s?.name}finally{k===d&&(k=null,q=!1)}}async function G(t,e){const d=E();try{const s=await fetch(`/api/orders/${encodeURIComponent(t)}/status`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:e})}),f=await s.json().catch(()=>({}));return s.ok?(d?.toast(`Order ${t} marked ${e.toUpperCase()}.`,{ico:"check"}),await D(!0),window.loadLiveOrdersLedger?.(!1),!0):(d?.toast(f.error||"Failed to update order status",{ico:"alert"}),!1)}catch{return d?.toast("Network error updating order status",{ico:"alert"}),!1}}function H(t,e=null){const d=E();if(!d||!t)return;const{escapeHtml:s,formatBDT:f,formatDateTime:v,statusPill:h,iconSvg:n,CANONICAL_STATUSES:o,STATUS_META:l,openSheet:u}=d,b=e||document.activeElement,_=window.__adminRole==="worker",S=t.status==="delivered"||t.status==="cancelled",w=["pending","paid","packed","shipped","delivered"],A=t.status==="cancelled"?-1:Math.max(0,w.indexOf(t.status)),C=t.status==="cancelled"?0:Math.round(A/(w.length-1)*100),N=t.lines.length?t.lines.map(i=>{const p=Math.max(1,Number(i.qty)||1),P=Number(i.price)||0;return`<li>
          <div class="ord-lines__name">
            <b>${s(i.name||i.id||"Fragrance")}</b>
            <small>${s(i.format||i.size||"Extrait")} \xB7 Qty ${p}</small>
          </div>
          <b>${f(P*p)}</b>
        </li>`}).join(""):'<li><span class="ops-muted">No line items recorded</span></li>',B=o.map(i=>`<option value="${i}" ${t.status===i?"selected":""}>${s(l[i]?.label||i)}</option>`).join(""),r=u({title:`Order ${t.orderRef}`,wide:!0,body:`
      <div class="ord-sh">
        <div class="ord-sh__meta">
          <span data-o="pill">${h(t.status)}</span>
          <span>Placed ${s(v(t.placed))}</span>
          <span>${s(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?` \xB7 TrxID: ${s(t.trxId)}`:""}</span>
        </div>

        <div data-o="banner">${t.status==="cancelled"?`<div class="ord-banner ord-banner--cancel">${n("alert")}<div><b>Order Cancelled</b><div>Stock for this order has been restored to the Atelier inventory.</div></div></div>`:""}</div>

        <div class="ord-steps ${t.status==="cancelled"?"is-closed":""}">
          <div class="ord-steps__track"><span class="ord-steps__fill" style="width:${C}%"></span></div>
          <ol>
            ${w.map((i,p)=>{const P=t.status!=="cancelled"&&p<A,U=t.status!=="cancelled"&&p===A;return`<li class="ord-step ${P?"is-done":""} ${U?"is-current":""}">
                <span class="ord-step__dot">${n("check")}<i>${p+1}</i></span>
                <b>${s(l[i]?.label||i)}</b>
              </li>`}).join("")}
          </ol>
        </div>

        <section class="ord-sec">
          <h3>Items <span>${t.lines.length}</span></h3>
          <ul class="ord-lines">${N}</ul>
          <dl class="ord-sum">
            <div><dt>Delivery</dt><dd>${f(t.shipping)}</dd></div>
            ${t.discount>0?`<div><dt>Discount${t.couponCode?` (${s(t.couponCode)})`:""}</dt><dd>-${f(t.discount)}</dd></div>`:""}
            ${t.giftWrap?`<div><dt>Gift Wrap</dt><dd>${s(t.giftNote||"Included (\u09F30)")}</dd></div>`:""}
            <div class="ord-sum__total"><dt>Total</dt><dd>${f(t.total)}</dd></div>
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
        <select class="select" id="ord-sheet-status" style="width:auto;min-width:160px" ${_&&S?'disabled title="Terminal orders can only be modified by an Admin"':""}>
          ${B}
        </select>
        <div class="ord-foot__end">
          <a class="btn btn--sm" href="/api/orders/${encodeURIComponent(t.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a>
          <button class="btn btn--sm btn--primary" type="button" id="ord-sheet-save" ${_&&S?"disabled":""}>Update Status</button>
        </div>
      </div>
    `,onClose(){if(b&&document.contains(b)&&typeof b.focus=="function")try{b.focus()}catch{}else if(a.tbody&&t?.orderRef){const i=Array.from(a.tbody.querySelectorAll("tr[data-order-id]")).find(p=>p.dataset.orderId===t.orderRef);try{i?.focus?.()}catch{}}}});r.el.querySelector("#ord-sheet-save")?.addEventListener("click",async()=>{const p=r.el.querySelector("#ord-sheet-status")?.value;if(!p)return;await G(t.orderRef,p)&&r.close()})}function z(){if(!c||W)return;const t=E();if(!t)return;const{escapeHtml:e,iconSvg:d,CANONICAL_STATUSES:s,STATUS_META:f,exportCsv:v,csvEscape:h}=t;c.innerHTML=`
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
          <button type="button" data-status="all" aria-selected="${T==="all"}">All <span class="ord-tabs__n" data-tab-n="all">0</span></button>
          ${s.map(n=>`<button type="button" data-status="${n}" aria-selected="${T===n}">${e(f[n]?.label||n)} <span class="ord-tabs__n" data-tab-n="${n}">0</span></button>`).join("")}
        </div>
      </div>
      <div class="toolbar">
        <div class="input-icon ord-search">
          ${d("search")}
          <input class="input" type="search" value="${e(O)}" placeholder="Search order ID, patron, phone, TrxID\u2026" data-ord-q aria-label="Search orders" />
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-export>${d("download")}<span class="ord-export__t">Export CSV</span></button>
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
  `,a={statTotal:c.querySelector('[data-ord-stat="total"]'),statRevenue:c.querySelector('[data-ord-stat="revenue"]'),statPending:c.querySelector('[data-ord-stat="pending"]'),statTerminal:c.querySelector('[data-ord-stat="terminal"]'),tabs:c.querySelector(".ord-tabs"),searchInput:c.querySelector("[data-ord-q]"),tableWrap:c.querySelector("[data-ord-tablewrap]"),checkAll:c.querySelector("#ord-check-all"),tbody:c.querySelector("[data-ord-tbody]"),emptyHost:c.querySelector("[data-ord-empty]"),pager:c.querySelector("[data-ord-pager]"),pagerInfo:c.querySelector("[data-ord-pager-info]"),pageLabel:c.querySelector("[data-ord-page-label]"),prevBtn:c.querySelector("[data-ord-prev]"),nextBtn:c.querySelector("[data-ord-next]"),bulkHost:c.querySelector("[data-ord-bulk-host]")},a.tabs?.addEventListener("click",n=>{const o=n.target.closest("button[data-status]");o&&(T=o.dataset.status||"all",m=0,y())}),a.searchInput?.addEventListener("input",()=>{const n=a.searchInput.value;R&&clearTimeout(R),R=setTimeout(()=>{R=null,O=n,m=0,y()},180)}),c.querySelector("[data-ord-refresh]")?.addEventListener("click",()=>{D(!0)}),c.querySelector("[data-export]")?.addEventListener("click",()=>{const n=M(I()),o=[["OrderID","Patron","Phone","City","Payment","TrxID","Status","Total_BDT","Placed"],...n.map(l=>[l.orderRef,l.customerName,l.phone,l.city,l.paymentMethod,l.trxId,l.status,l.total,new Date(l.placed).toISOString()])];v(`nefertum-orders-${new Date().toISOString().slice(0,10)}.csv`,h(o))}),a.checkAll?.addEventListener("change",n=>{const o=M(I()),l=Math.max(1,Math.ceil(o.length/25)),u=Math.min(m,l-1),b=o.slice(u*25,(u+1)*25);n.target.checked?b.forEach(_=>g.add(_.orderRef)):b.forEach(_=>g.delete(_.orderRef)),y()}),a.tbody?.addEventListener("click",n=>{if(n.target.closest(".ord-row-check")){n.stopPropagation();return}const o=n.target.closest("[data-open-order]");if(o){n.stopPropagation();const b=I().find(_=>_.orderRef===o.dataset.openOrder);b&&H(b,o);return}if(n.target.closest("a, input, label, button"))return;const l=n.target.closest("tr[data-order-id]");if(!l)return;const u=I().find(b=>b.orderRef===l.dataset.orderId);u&&H(u,l)}),a.tbody?.addEventListener("change",n=>{const o=n.target.closest(".ord-row-check");if(!o)return;const l=o.dataset.oid;o.checked?g.add(l):g.delete(l),y()}),a.tbody?.addEventListener("keydown",n=>{if(n.key!=="Enter"&&n.key!==" "||n.target.closest("a, input, label, button"))return;const o=n.target.closest("tr[data-order-id]");if(!o)return;n.preventDefault();const l=I().find(u=>u.orderRef===o.dataset.orderId);l&&H(l,o)}),a.prevBtn?.addEventListener("click",()=>{m>0&&(m-=1,y())}),a.nextBtn?.addEventListener("click",()=>{const n=M(I()),o=Math.max(1,Math.ceil(n.length/25));m<o-1&&(m+=1,y())}),a.bulkHost?.addEventListener("click",async n=>{if(n.target.closest("[data-bulk-clear]")){g.clear(),y();return}const o=n.target.closest("[data-bulk-status]");if(!o)return;const l=o.dataset.bulkStatus,u=Array.from(g);for(const b of u)await G(b,l);g.clear(),y()}),W=!0}function y(){if(!c||!x)return;const t=E();if(!t)return;z();const{escapeHtml:e,formatBDT:d,formatNum:s,formatDateTime:f,statusPill:v,emptyState:h,CANONICAL_STATUSES:n,STATUS_META:o}=t,l=I(),u={all:l.length};for(const r of n)u[r]=0;let b=0;for(const r of l)u[r.status]=(u[r.status]||0)+1,r.status!=="cancelled"&&(b+=r.total);const _=(u.pending||0)+(u.paid||0)+(u.packed||0);a.statTotal&&(a.statTotal.textContent=s(l.length)),a.statRevenue&&(a.statRevenue.textContent=d(b)),a.statPending&&(a.statPending.textContent=s(_)),a.statTerminal&&(a.statTerminal.textContent=`${s(u.delivered||0)} / ${s(u.cancelled||0)}`),a.tabs&&a.tabs.querySelectorAll("button[data-status]").forEach(r=>{const i=r.dataset.status||"all";r.setAttribute("aria-selected",String(i===T));const p=r.querySelector("[data-tab-n]");p&&(p.textContent=String(u[i]||0))});const S=M(l),w=Math.max(1,Math.ceil(S.length/25));m>=w&&(m=Math.max(0,w-1));const A=m*25,C=S.slice(A,A+25);a.checkAll&&(a.checkAll.checked=C.length>0&&C.every(r=>g.has(r.orderRef)));const N=a.tbody&&a.tbody.contains(document.activeElement)&&document.activeElement.closest?.("tr[data-order-id]")?.dataset?.orderId||"",B=!!(a.tbody&&a.tbody.contains(document.activeElement)&&document.activeElement.matches?.("[data-open-order]"));if(!S.length)a.tableWrap&&(a.tableWrap.hidden=!0),a.emptyHost&&(a.emptyHost.hidden=!1,a.emptyHost.innerHTML=h("No orders found",O.trim()?"Try a different order ID, phone number, or patron name.":"No orders recorded in this status yet.","cart")),a.tbody&&(a.tbody.innerHTML=""),a.pager&&(a.pager.hidden=!0);else if(a.tableWrap&&(a.tableWrap.hidden=!1),a.emptyHost&&(a.emptyHost.hidden=!0,a.emptyHost.innerHTML=""),a.tbody&&(a.tbody.innerHTML=C.map(r=>{const i=g.has(r.orderRef),p=r.lines.reduce((P,U)=>P+(Number(U.qty)||1),0);return`<tr data-order-id="${e(r.orderRef)}" class="${i?"is-selected":""}" role="button" tabindex="0" aria-label="Inspect order ${e(r.orderRef)} for ${e(r.customerName)}">
          <td class="ord-cbox"><label class="ord-check"><input type="checkbox" class="ord-row-check" data-oid="${e(r.orderRef)}" ${i?"checked":""} aria-label="Select ${e(r.orderRef)}"/></label></td>
          <td><button type="button" class="ord-id" data-open-order="${e(r.orderRef)}"><b>${e(r.orderRef)}</b></button></td>
          <td><div class="cell-main"><div><b>${e(r.customerName)}</b><small>${e(r.phone||"")} \xB7 ${e(r.city||"Dhaka")}</small></div></div></td>
          <td>${e(f(r.placed))}</td>
          <td class="ord-col-pay"><span class="ord-ch">${e(String(r.paymentMethod||"cod").toUpperCase())}${r.trxId?` \xB7 ${e(r.trxId)}`:""}</span></td>
          <td>${s(p)} item${p===1?"":"s"}</td>
          <td class="num ord-total">${d(r.total)}</td>
          <td><a class="link-btn" href="/api/orders/${encodeURIComponent(r.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a></td>
          <td>${v(r.status)}</td>
        </tr>`}).join("")),a.pager){a.pager.hidden=!1;const r=A+1,i=Math.min(S.length,A+C.length);a.pagerInfo&&(a.pagerInfo.textContent=`Showing ${s(r)}\u2013${s(i)} of ${s(S.length)} orders`),a.pageLabel&&(a.pageLabel.textContent=`Page ${m+1} / ${w}`),a.prevBtn&&(a.prevBtn.disabled=m<=0),a.nextBtn&&(a.nextBtn.disabled=m>=w-1)}if(a.bulkHost&&(a.bulkHost.innerHTML=g.size>0?`<div class="ord-bulk">
          <span class="ord-bulk__n">${g.size} selected</span>
          ${["paid","packed","shipped","delivered","cancelled"].map(r=>`<button type="button" class="btn btn--sm ord-bulk__btn" data-bulk-status="${r}">${e(o[r]?.label||r)}</button>`).join("")}
          <button type="button" class="btn btn--sm ord-bulk__clear" data-bulk-clear><span>Clear</span></button>
        </div>`:""),N&&a.tbody&&!document.querySelector("dialog.sheet[open]")){const r=Array.from(a.tbody.querySelectorAll("tr[data-order-id]")).find(p=>p.dataset.orderId===N);(B?r?.querySelector("[data-open-order]"):r)?.focus?.()}}const J={title:"Orders",mount(t){c=t;const e=E();e&&F.push(e.subscribeStore("orders",()=>{Array.isArray(window.__nefertumRawOrders)?$=window.__nefertumRawOrders.map(d=>L(d,e)):$=[],x&&y()})),j=()=>{x&&D(!1)},window.addEventListener("nefertum:admin-auth",j)},enter({params:t}){x=!0,z(),y(),D(!1).then(()=>{if(x&&t&&t[0]){const e=I().find(d=>d.orderRef===t[0]||d.id===`#${t[0]}`);e&&H(e)}})},leave(){if(x=!1,R&&(clearTimeout(R),R=null),k){try{k.abort()}catch{}k=null,q=!1}W=!1,a={},c&&(c.innerHTML="")}};export{J as page};
