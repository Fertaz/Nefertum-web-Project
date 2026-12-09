const f=()=>window.__nefertumAdminApi;let o=null,g="all",E="",h=new Set,N=[],M=[],P=null;function U(t,a){const d=a.normalizeOrderStatus(t.status||"pending");return{id:t.orderId||t.id,orderRef:t.orderId||t.id,customerName:t.customerName||"Atelier Patron",phone:t.phone||"",city:t.city||"",address:t.address||"",zone:t.zone||"inside_dhaka",paymentMethod:t.paymentMethod||"cod",trxId:t.paymentDetails?.trxId||"",senderPhone:t.paymentDetails?.senderPhone||"",couponCode:t.couponCode||null,discount:Number(t.discount||t.couponDiscount||0),shipping:Number(t.deliveryCost||0),giftWrap:!!t.giftWrap,giftNote:t.giftNote||"",total:Number(t.finalTotal||0),lines:Array.isArray(t.items)?t.items:[],status:d,placed:new Date(t.placedAt||t.createdAt||Date.now()).getTime()||Date.now()}}async function x(){if(!window.__adminAuthenticated)return;const t=f();if(t)try{const a=await fetch("/api/orders");if(!a.ok)return;const d=await a.json();N=Array.isArray(d.orders)?d.orders.map(r=>U(r,t)):[],b()}catch{}}function O(){const t=f();return N.length>0?N:!t||!Array.isArray(t.$.orders)?[]:t.$.orders.map(a=>({id:a.orderRef||a.id,orderRef:a.orderRef||a.id,customerName:a.customerName||t.getCustomer(a.customerId)?.name||"Atelier Patron",phone:a.phone||"",city:a.city||"",address:a.address||"",zone:a.zone||"",paymentMethod:a.paymentMethod||(String(a.payment||"").toLowerCase().includes("bkash")?"bkash":String(a.payment||"").toLowerCase().includes("nagad")?"nagad":"cod"),trxId:a.trxId||"",senderPhone:a.senderPhone||"",couponCode:a.couponCode||null,discount:Number(a.discount||0),shipping:Number(a.shipping||0),giftWrap:!!a.giftWrap,giftNote:a.giftNote||"",total:t.orderTotal(a),lines:Array.isArray(a.lines)?a.lines:[],status:t.normalizeOrderStatus(a.status||"pending"),placed:Number(a.placed)||Date.now()}))}async function q(t,a){const d=f();try{const r=await fetch(`/api/orders/${encodeURIComponent(t)}/status`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:a})}),$=await r.json().catch(()=>({}));return r.ok?(d?.toast(`Order ${t} marked ${a.toUpperCase()}.`,{ico:"check"}),await x(),window.syncNefertumStore&&await window.syncNefertumStore(),!0):(d?.toast($.error||"Failed to update order status",{ico:"alert"}),!1)}catch{return d?.toast("Network error updating order status",{ico:"alert"}),!1}}function D(t){const a=f();if(!a||!t)return;const{escapeHtml:d,formatBDT:r,formatDateTime:$,statusPill:S,iconSvg:k,CANONICAL_STATUSES:C,STATUS_META:y,openSheet:w}=a,A=window.__adminRole==="worker",I=t.status==="delivered"||t.status==="cancelled",c=["pending","paid","packed","shipped","delivered"],l=t.status==="cancelled"?-1:Math.max(0,c.indexOf(t.status)),T=t.status==="cancelled"?0:Math.round(l/(c.length-1)*100),R=t.lines.length?t.lines.map(n=>{const p=Math.max(1,Number(n.qty)||1),m=Number(n.price)||0;return`<li>
          <div class="ord-lines__name">
            <b>${d(n.name||n.id||"Fragrance")}</b>
            <small>${d(n.format||n.size||"Extrait")} \xB7 Qty ${p}</small>
          </div>
          <b>${r(m*p)}</b>
        </li>`}).join(""):'<li><span class="ops-muted">No line items recorded</span></li>',_=C.map(n=>`<option value="${n}" ${t.status===n?"selected":""}>${d(y[n]?.label||n)}</option>`).join(""),u=w({title:`Order ${t.orderRef}`,wide:!0,body:`
      <div class="ord-sh">
        <div class="ord-sh__meta">
          <span data-o="pill">${S(t.status)}</span>
          <span>Placed ${d($(t.placed))}</span>
          <span>${d(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?` \xB7 TrxID: ${d(t.trxId)}`:""}</span>
        </div>

        <div data-o="banner">${t.status==="cancelled"?`<div class="ord-banner ord-banner--cancel">${k("alert")}<div><b>Order Cancelled</b><div>Stock for this order has been restored to the Atelier inventory.</div></div></div>`:""}</div>

        <div class="ord-steps ${t.status==="cancelled"?"is-closed":""}">
          <div class="ord-steps__track"><span class="ord-steps__fill" style="width:${T}%"></span></div>
          <ol>
            ${c.map((n,p)=>{const m=t.status!=="cancelled"&&p<l,e=t.status!=="cancelled"&&p===l;return`<li class="ord-step ${m?"is-done":""} ${e?"is-current":""}">
                <span class="ord-step__dot">${k("check")}<i>${p+1}</i></span>
                <b>${d(y[n]?.label||n)}</b>
              </li>`}).join("")}
          </ol>
        </div>

        <section class="ord-sec">
          <h3>Items <span>${t.lines.length}</span></h3>
          <ul class="ord-lines">${R}</ul>
          <dl class="ord-sum">
            <div><dt>Delivery</dt><dd>${r(t.shipping)}</dd></div>
            ${t.discount>0?`<div><dt>Discount${t.couponCode?` (${d(t.couponCode)})`:""}</dt><dd>-${r(t.discount)}</dd></div>`:""}
            ${t.giftWrap?`<div><dt>Gift Wrap</dt><dd>${d(t.giftNote||"Included (\u09F30)")}</dd></div>`:""}
            <div class="ord-sum__total"><dt>Total</dt><dd>${r(t.total)}</dd></div>
          </dl>
        </section>

        <div class="ord-two">
          <div class="ord-box">
            <h3>Patron &amp; Dispatch</h3>
            <p><b>${d(t.customerName)}</b><br/>${d(t.phone||"N/A")}<br/>${d(t.address||"")} ${d(t.city||"")}</p>
          </div>
          <div class="ord-box">
            <h3>Payment Details</h3>
            <p data-o="pay">${d(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?`<br/>TrxID: ${d(t.trxId)}`:""}${t.senderPhone?`<br/>Sender: ${d(t.senderPhone)}`:""}</p>
          </div>
        </div>
      </div>
    `,foot:`
      <div class="ord-foot">
        <select class="select" id="ord-sheet-status" style="width:auto;min-width:160px" ${A&&I?'disabled title="Terminal orders can only be modified by an Admin"':""}>
          ${_}
        </select>
        <div class="ord-foot__end">
          <a class="btn btn--sm" href="/api/orders/${encodeURIComponent(t.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a>
          <button class="btn btn--sm btn--primary" type="button" id="ord-sheet-save" ${A&&I?"disabled":""}>Update Status</button>
        </div>
      </div>
    `});u.el.querySelector("#ord-sheet-save")?.addEventListener("click",async()=>{const p=u.el.querySelector("#ord-sheet-status")?.value;if(!p)return;await q(t.orderRef,p)&&u.close()})}function b(){if(!o)return;const t=f();if(!t)return;const{escapeHtml:a,formatBDT:d,formatNum:r,formatDateTime:$,iconSvg:S,statusPill:k,emptyState:C,CANONICAL_STATUSES:y,STATUS_META:w,exportCsv:A,csvEscape:I}=t,c=O(),l={all:c.length};for(const e of y)l[e]=0;for(const e of c)l[e.status]=(l[e.status]||0)+1;const T=c.filter(e=>e.status!=="cancelled").reduce((e,s)=>e+s.total,0),R=(l.pending||0)+(l.paid||0)+(l.packed||0),_=E.trim().toLowerCase(),u=c.filter(e=>g!=="all"&&e.status!==g?!1:_?`${e.orderRef} ${e.customerName} ${e.phone} ${e.city} ${e.trxId} ${e.paymentMethod}`.toLowerCase().includes(_):!0),n=u.length?`<div class="table-wrap"><table class="table ord-table">
        <thead>
          <tr>
            <th class="ord-cbox"><label class="ord-check"><input type="checkbox" id="ord-check-all" aria-label="Select all orders" ${u.length&&u.every(e=>h.has(e.orderRef))?"checked":""}/></label></th>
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
        <tbody>
          ${u.map(e=>{const s=h.has(e.orderRef),i=e.lines.reduce((v,L)=>v+(Number(L.qty)||1),0);return`<tr data-order-id="${a(e.orderRef)}" class="${s?"is-selected":""}">
              <td class="ord-cbox"><label class="ord-check"><input type="checkbox" class="ord-row-check" data-oid="${a(e.orderRef)}" ${s?"checked":""} aria-label="Select ${a(e.orderRef)}"/></label></td>
              <td><button type="button" class="ord-id" data-open-order="${a(e.orderRef)}"><b>${a(e.orderRef)}</b></button></td>
              <td><div class="cell-main"><div><b>${a(e.customerName)}</b><small>${a(e.phone||"")} \xB7 ${a(e.city||"Dhaka")}</small></div></div></td>
              <td>${a($(e.placed))}</td>
              <td class="ord-col-pay"><span class="ord-ch">${a(String(e.paymentMethod||"cod").toUpperCase())}${e.trxId?` \xB7 ${a(e.trxId)}`:""}</span></td>
              <td>${r(i)} item${i===1?"":"s"}</td>
              <td class="num ord-total">${d(e.total)}</td>
              <td><a class="link-btn" href="/api/orders/${encodeURIComponent(e.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a></td>
              <td>${k(e.status)}</td>
            </tr>`}).join("")}
        </tbody>
      </table></div>`:C("No orders found",_?"Try a different order ID, phone number, or patron name.":"No orders recorded in this status yet.","cart"),p=h.size>0?`<div class="ord-bulk">
        <span class="ord-bulk__n">${h.size} selected</span>
        ${["paid","packed","shipped","delivered","cancelled"].map(e=>`<button type="button" class="btn btn--sm ord-bulk__btn" data-bulk-status="${e}">${a(w[e]?.label||e)}</button>`).join("")}
        <button type="button" class="btn btn--sm ord-bulk__clear" data-bulk-clear><span>Clear</span></button>
      </div>`:"";o.innerHTML=`
    <div class="statbar">
      <article class="card ord-stat">
        <div class="stat__label">Total Orders</div>
        <div class="stat__val">${r(c.length)}</div>
        <div class="stat__meta">Across all 6 canonical stages</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Gross Active Revenue</div>
        <div class="stat__val">${d(T)}</div>
        <div class="stat__meta">Excludes cancelled orders</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">In Fulfillment</div>
        <div class="stat__val">${r(R)}</div>
        <div class="stat__meta">Pending, paid &amp; packed</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Delivered / Cancelled</div>
        <div class="stat__val">${r(l.delivered||0)} / ${r(l.cancelled||0)}</div>
        <div class="stat__meta">Completed &amp; restored</div>
      </article>
    </div>

    <div class="ord-bar">
      <div class="ord-tabs-scroll">
        <div class="seg ord-tabs" role="tablist" aria-label="Filter orders by status">
          <button type="button" data-status="all" aria-selected="${g==="all"}">All <span class="ord-tabs__n">${l.all}</span></button>
          ${y.map(e=>`<button type="button" data-status="${e}" aria-selected="${g===e}">${a(w[e]?.label||e)} <span class="ord-tabs__n">${l[e]||0}</span></button>`).join("")}
        </div>
      </div>
      <div class="toolbar">
        <div class="input-icon ord-search">
          ${S("search")}
          <input class="input" type="search" value="${a(E)}" placeholder="Search order ID, patron, phone, TrxID\u2026" data-ord-q aria-label="Search orders" />
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-export>${S("download")}<span class="ord-export__t">Export CSV</span></button>
          <button class="btn btn--sm" type="button" data-ord-refresh>Refresh</button>
        </div>
      </div>
    </div>

    <div class="card ord-card">${n}</div>
    ${p}
  `,o.querySelectorAll(".ord-tabs button[data-status]").forEach(e=>{e.addEventListener("click",()=>{g=e.dataset.status||"all",b()})});const m=o.querySelector("[data-ord-q]");m?.addEventListener("input",()=>{E=m.value;const e=m.selectionStart;b();const s=o.querySelector("[data-ord-q]");s&&(s.focus(),e!=null&&s.setSelectionRange(e,e))}),o.querySelector("[data-ord-refresh]")?.addEventListener("click",()=>{x(),window.syncNefertumStore?.()}),o.querySelector("[data-export]")?.addEventListener("click",()=>{const e=[["OrderID","Patron","Phone","City","Payment","TrxID","Status","Total_BDT","Placed"],...u.map(s=>[s.orderRef,s.customerName,s.phone,s.city,s.paymentMethod,s.trxId,s.status,s.total,new Date(s.placed).toISOString()])];A(`nefertum-orders-${new Date().toISOString().slice(0,10)}.csv`,I(e))}),o.querySelector("#ord-check-all")?.addEventListener("change",e=>{e.target.checked?u.forEach(s=>h.add(s.orderRef)):u.forEach(s=>h.delete(s.orderRef)),b()}),o.querySelectorAll(".ord-row-check").forEach(e=>{e.addEventListener("click",s=>s.stopPropagation()),e.addEventListener("change",s=>{const i=s.target.dataset.oid;s.target.checked?h.add(i):h.delete(i),b()})}),o.querySelectorAll("[data-open-order]").forEach(e=>{e.addEventListener("click",s=>{s.stopPropagation();const i=c.find(v=>v.orderRef===e.dataset.openOrder);i&&D(i)})}),o.querySelectorAll("tbody tr[data-order-id]").forEach(e=>{e.addEventListener("click",s=>{if(s.target.closest("a, input, label, button"))return;const i=c.find(v=>v.orderRef===e.dataset.orderId);i&&D(i)})}),o.querySelector("[data-bulk-clear]")?.addEventListener("click",()=>{h.clear(),b()}),o.querySelectorAll("[data-bulk-status]").forEach(e=>{e.addEventListener("click",async()=>{const s=e.dataset.bulkStatus,i=Array.from(h);for(const v of i)await q(v,s);h.clear(),b()})})}const j={title:"Orders",mount(t){o=t;const a=f();a&&M.push(a.subscribeStore("orders",()=>{N=[],b()})),P=()=>x(),window.addEventListener("nefertum:admin-auth",P)},enter({params:t}){b(),x().then(()=>{if(t&&t[0]){const a=O().find(d=>d.orderRef===t[0]||d.id===`#${t[0]}`);a&&D(a)}})},leave(){}};export{j as page};
