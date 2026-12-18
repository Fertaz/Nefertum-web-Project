const $=()=>window.__nefertumAdminApi;let o=null,k="all",O="",m=new Set,R=[],j=[],L=null;function z(t,a){const l=a.normalizeOrderStatus(t.status||"pending");return{id:t.orderId||t.id,orderRef:t.orderId||t.id,customerName:t.customerName||"Atelier Patron",phone:t.phone||"",city:t.city||"",address:t.address||"",zone:t.zone||"inside_dhaka",paymentMethod:t.paymentMethod||"cod",trxId:t.paymentDetails?.trxId||"",senderPhone:t.paymentDetails?.senderPhone||"",couponCode:t.couponCode||null,discount:Number(t.discount||t.couponDiscount||0),shipping:Number(t.deliveryCost||0),giftWrap:!!t.giftWrap,giftNote:t.giftNote||"",total:Number(t.finalTotal||0),lines:Array.isArray(t.items)?t.items:[],status:l,placed:new Date(t.placedAt||t.createdAt||Date.now()).getTime()||Date.now()}}async function x(){if(!window.__adminAuthenticated)return;const t=$();if(t)try{const a=await fetch("/api/orders");if(!a.ok)return;const l=await a.json();R=Array.isArray(l.orders)?l.orders.map(n=>z(n,t)):[],h()}catch{}}function M(){const t=$();return R.length>0?R:!t||!Array.isArray(t.$.orders)?[]:t.$.orders.map(a=>({id:a.orderRef||a.id,orderRef:a.orderRef||a.id,customerName:a.customerName||t.getCustomer(a.customerId)?.name||"Atelier Patron",phone:a.phone||"",city:a.city||"",address:a.address||"",zone:a.zone||"",paymentMethod:a.paymentMethod||(String(a.payment||"").toLowerCase().includes("bkash")?"bkash":String(a.payment||"").toLowerCase().includes("nagad")?"nagad":"cod"),trxId:a.trxId||"",senderPhone:a.senderPhone||"",couponCode:a.couponCode||null,discount:Number(a.discount||0),shipping:Number(a.shipping||0),giftWrap:!!a.giftWrap,giftNote:a.giftNote||"",total:t.orderTotal(a),lines:Array.isArray(a.lines)?a.lines:[],status:t.normalizeOrderStatus(a.status||"pending"),placed:Number(a.placed)||Date.now()}))}async function U(t,a){const l=$();try{const n=await fetch(`/api/orders/${encodeURIComponent(t)}/status`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:a})}),f=await n.json().catch(()=>({}));return n.ok?(l?.toast(`Order ${t} marked ${a.toUpperCase()}.`,{ico:"check"}),await x(),window.syncNefertumStore&&await window.syncNefertumStore(),!0):(l?.toast(f.error||"Failed to update order status",{ico:"alert"}),!1)}catch{return l?.toast("Network error updating order status",{ico:"alert"}),!1}}function P(t,a=null){const l=$();if(!l||!t)return;const{escapeHtml:n,formatBDT:f,formatDateTime:w,statusPill:E,iconSvg:A,CANONICAL_STATUSES:I,STATUS_META:_,openSheet:C}=l,y=a||document.activeElement,S=window.__adminRole==="worker",N=t.status==="delivered"||t.status==="cancelled",u=["pending","paid","packed","shipped","delivered"],c=t.status==="cancelled"?-1:Math.max(0,u.indexOf(t.status)),T=t.status==="cancelled"?0:Math.round(c/(u.length-1)*100),D=t.lines.length?t.lines.map(d=>{const i=Math.max(1,Number(d.qty)||1),v=Number(d.price)||0;return`<li>
          <div class="ord-lines__name">
            <b>${n(d.name||d.id||"Fragrance")}</b>
            <small>${n(d.format||d.size||"Extrait")} \xB7 Qty ${i}</small>
          </div>
          <b>${f(v*i)}</b>
        </li>`}).join(""):'<li><span class="ops-muted">No line items recorded</span></li>',g=I.map(d=>`<option value="${d}" ${t.status===d?"selected":""}>${n(_[d]?.label||d)}</option>`).join(""),p=C({title:`Order ${t.orderRef}`,wide:!0,body:`
      <div class="ord-sh">
        <div class="ord-sh__meta">
          <span data-o="pill">${E(t.status)}</span>
          <span>Placed ${n(w(t.placed))}</span>
          <span>${n(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?` \xB7 TrxID: ${n(t.trxId)}`:""}</span>
        </div>

        <div data-o="banner">${t.status==="cancelled"?`<div class="ord-banner ord-banner--cancel">${A("alert")}<div><b>Order Cancelled</b><div>Stock for this order has been restored to the Atelier inventory.</div></div></div>`:""}</div>

        <div class="ord-steps ${t.status==="cancelled"?"is-closed":""}">
          <div class="ord-steps__track"><span class="ord-steps__fill" style="width:${T}%"></span></div>
          <ol>
            ${u.map((d,i)=>{const v=t.status!=="cancelled"&&i<c,e=t.status!=="cancelled"&&i===c;return`<li class="ord-step ${v?"is-done":""} ${e?"is-current":""}">
                <span class="ord-step__dot">${A("check")}<i>${i+1}</i></span>
                <b>${n(_[d]?.label||d)}</b>
              </li>`}).join("")}
          </ol>
        </div>

        <section class="ord-sec">
          <h3>Items <span>${t.lines.length}</span></h3>
          <ul class="ord-lines">${D}</ul>
          <dl class="ord-sum">
            <div><dt>Delivery</dt><dd>${f(t.shipping)}</dd></div>
            ${t.discount>0?`<div><dt>Discount${t.couponCode?` (${n(t.couponCode)})`:""}</dt><dd>-${f(t.discount)}</dd></div>`:""}
            ${t.giftWrap?`<div><dt>Gift Wrap</dt><dd>${n(t.giftNote||"Included (\u09F30)")}</dd></div>`:""}
            <div class="ord-sum__total"><dt>Total</dt><dd>${f(t.total)}</dd></div>
          </dl>
        </section>

        <div class="ord-two">
          <div class="ord-box">
            <h3>Patron &amp; Dispatch</h3>
            <p><b>${n(t.customerName)}</b><br/>${n(t.phone||"N/A")}<br/>${n(t.address||"")} ${n(t.city||"")}</p>
          </div>
          <div class="ord-box">
            <h3>Payment Details</h3>
            <p data-o="pay">${n(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?`<br/>TrxID: ${n(t.trxId)}`:""}${t.senderPhone?`<br/>Sender: ${n(t.senderPhone)}`:""}</p>
          </div>
        </div>
      </div>
    `,foot:`
      <div class="ord-foot">
        <select class="select" id="ord-sheet-status" style="width:auto;min-width:160px" ${S&&N?'disabled title="Terminal orders can only be modified by an Admin"':""}>
          ${g}
        </select>
        <div class="ord-foot__end">
          <a class="btn btn--sm" href="/api/orders/${encodeURIComponent(t.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a>
          <button class="btn btn--sm btn--primary" type="button" id="ord-sheet-save" ${S&&N?"disabled":""}>Update Status</button>
        </div>
      </div>
    `,onClose(){if(y&&document.contains(y)&&typeof y.focus=="function")try{y.focus()}catch{}else if(o&&t?.orderRef){const d=Array.from(o.querySelectorAll("tbody tr[data-order-id]")).find(i=>i.dataset.orderId===t.orderRef);try{d?.focus?.()}catch{}}}});p.el.querySelector("#ord-sheet-save")?.addEventListener("click",async()=>{const i=p.el.querySelector("#ord-sheet-status")?.value;if(!i)return;await U(t.orderRef,i)&&p.close()})}function h(){if(!o)return;const t=$();if(!t)return;const{escapeHtml:a,formatBDT:l,formatNum:n,formatDateTime:f,iconSvg:w,statusPill:E,emptyState:A,CANONICAL_STATUSES:I,STATUS_META:_,exportCsv:C,csvEscape:y}=t,S=o.contains(document.activeElement)&&document.activeElement.closest?.("tbody tr[data-order-id]")?.dataset?.orderId||"",N=!!(o.contains(document.activeElement)&&document.activeElement.matches?.("[data-open-order]")),u=M(),c={all:u.length};for(const e of I)c[e]=0;for(const e of u)c[e.status]=(c[e.status]||0)+1;const T=u.filter(e=>e.status!=="cancelled").reduce((e,s)=>e+s.total,0),D=(c.pending||0)+(c.paid||0)+(c.packed||0),g=O.trim().toLowerCase(),p=u.filter(e=>k!=="all"&&e.status!==k?!1:g?`${e.orderRef} ${e.customerName} ${e.phone} ${e.city} ${e.trxId} ${e.paymentMethod}`.toLowerCase().includes(g):!0),d=p.length?`<div class="table-wrap"><table class="table ord-table">
        <thead>
          <tr>
            <th class="ord-cbox"><label class="ord-check"><input type="checkbox" id="ord-check-all" aria-label="Select all orders" ${p.length&&p.every(e=>m.has(e.orderRef))?"checked":""}/></label></th>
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
          ${p.map(e=>{const s=m.has(e.orderRef),r=e.lines.reduce((b,q)=>b+(Number(q.qty)||1),0);return`<tr data-order-id="${a(e.orderRef)}" class="${s?"is-selected":""}" role="button" tabindex="0" aria-label="Inspect order ${a(e.orderRef)} for ${a(e.customerName)}">
              <td class="ord-cbox"><label class="ord-check"><input type="checkbox" class="ord-row-check" data-oid="${a(e.orderRef)}" ${s?"checked":""} aria-label="Select ${a(e.orderRef)}"/></label></td>
              <td><button type="button" class="ord-id" data-open-order="${a(e.orderRef)}"><b>${a(e.orderRef)}</b></button></td>
              <td><div class="cell-main"><div><b>${a(e.customerName)}</b><small>${a(e.phone||"")} \xB7 ${a(e.city||"Dhaka")}</small></div></div></td>
              <td>${a(f(e.placed))}</td>
              <td class="ord-col-pay"><span class="ord-ch">${a(String(e.paymentMethod||"cod").toUpperCase())}${e.trxId?` \xB7 ${a(e.trxId)}`:""}</span></td>
              <td>${n(r)} item${r===1?"":"s"}</td>
              <td class="num ord-total">${l(e.total)}</td>
              <td><a class="link-btn" href="/api/orders/${encodeURIComponent(e.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a></td>
              <td>${E(e.status)}</td>
            </tr>`}).join("")}
        </tbody>
      </table></div>`:A("No orders found",g?"Try a different order ID, phone number, or patron name.":"No orders recorded in this status yet.","cart"),i=m.size>0?`<div class="ord-bulk">
        <span class="ord-bulk__n">${m.size} selected</span>
        ${["paid","packed","shipped","delivered","cancelled"].map(e=>`<button type="button" class="btn btn--sm ord-bulk__btn" data-bulk-status="${e}">${a(_[e]?.label||e)}</button>`).join("")}
        <button type="button" class="btn btn--sm ord-bulk__clear" data-bulk-clear><span>Clear</span></button>
      </div>`:"";o.innerHTML=`
    <div class="statbar">
      <article class="card ord-stat">
        <div class="stat__label">Total Orders</div>
        <div class="stat__val">${n(u.length)}</div>
        <div class="stat__meta">Across all 6 canonical stages</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Gross Active Revenue</div>
        <div class="stat__val">${l(T)}</div>
        <div class="stat__meta">Excludes cancelled orders</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">In Fulfillment</div>
        <div class="stat__val">${n(D)}</div>
        <div class="stat__meta">Pending, paid &amp; packed</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Delivered / Cancelled</div>
        <div class="stat__val">${n(c.delivered||0)} / ${n(c.cancelled||0)}</div>
        <div class="stat__meta">Completed &amp; restored</div>
      </article>
    </div>

    <div class="ord-bar">
      <div class="ord-tabs-scroll">
        <div class="seg ord-tabs" role="tablist" aria-label="Filter orders by status">
          <button type="button" data-status="all" aria-selected="${k==="all"}">All <span class="ord-tabs__n">${c.all}</span></button>
          ${I.map(e=>`<button type="button" data-status="${e}" aria-selected="${k===e}">${a(_[e]?.label||e)} <span class="ord-tabs__n">${c[e]||0}</span></button>`).join("")}
        </div>
      </div>
      <div class="toolbar">
        <div class="input-icon ord-search">
          ${w("search")}
          <input class="input" type="search" value="${a(O)}" placeholder="Search order ID, patron, phone, TrxID\u2026" data-ord-q aria-label="Search orders" />
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-export>${w("download")}<span class="ord-export__t">Export CSV</span></button>
          <button class="btn btn--sm" type="button" data-ord-refresh>Refresh</button>
        </div>
      </div>
    </div>

    <div class="card ord-card">${d}</div>
    ${i}
  `,o.querySelectorAll(".ord-tabs button[data-status]").forEach(e=>{e.addEventListener("click",()=>{k=e.dataset.status||"all",h()})});const v=o.querySelector("[data-ord-q]");if(v?.addEventListener("input",()=>{O=v.value;const e=v.selectionStart;h();const s=o.querySelector("[data-ord-q]");s&&(s.focus(),e!=null&&s.setSelectionRange(e,e))}),o.querySelector("[data-ord-refresh]")?.addEventListener("click",()=>{x(),window.syncNefertumStore?.()}),o.querySelector("[data-export]")?.addEventListener("click",()=>{const e=[["OrderID","Patron","Phone","City","Payment","TrxID","Status","Total_BDT","Placed"],...p.map(s=>[s.orderRef,s.customerName,s.phone,s.city,s.paymentMethod,s.trxId,s.status,s.total,new Date(s.placed).toISOString()])];C(`nefertum-orders-${new Date().toISOString().slice(0,10)}.csv`,y(e))}),o.querySelector("#ord-check-all")?.addEventListener("change",e=>{e.target.checked?p.forEach(s=>m.add(s.orderRef)):p.forEach(s=>m.delete(s.orderRef)),h()}),o.querySelectorAll(".ord-row-check").forEach(e=>{e.addEventListener("click",s=>s.stopPropagation()),e.addEventListener("change",s=>{const r=s.target.dataset.oid;s.target.checked?m.add(r):m.delete(r),h()})}),o.querySelectorAll("[data-open-order]").forEach(e=>{e.addEventListener("click",s=>{s.stopPropagation();const r=u.find(b=>b.orderRef===e.dataset.openOrder);r&&P(r,e)})}),o.querySelectorAll("tbody tr[data-order-id]").forEach(e=>{const s=r=>{if(r.target.closest("a, input, label, button"))return;const b=u.find(q=>q.orderRef===e.dataset.orderId);b&&P(b,e)};e.addEventListener("click",s),e.addEventListener("keydown",r=>{if(r.key==="Enter"||r.key===" "){if(r.target.closest("a, input, label, button"))return;r.preventDefault(),s(r)}})}),S&&!document.querySelector("dialog.sheet[open]")){const e=Array.from(o.querySelectorAll("tbody tr[data-order-id]")).find(r=>r.dataset.orderId===S);(N?e?.querySelector("[data-open-order]"):e)?.focus?.()}o.querySelector("[data-bulk-clear]")?.addEventListener("click",()=>{m.clear(),h()}),o.querySelectorAll("[data-bulk-status]").forEach(e=>{e.addEventListener("click",async()=>{const s=e.dataset.bulkStatus,r=Array.from(m);for(const b of r)await U(b,s);m.clear(),h()})})}const B={title:"Orders",mount(t){o=t;const a=$();a&&j.push(a.subscribeStore("orders",()=>{R=[],h()})),L=()=>x(),window.addEventListener("nefertum:admin-auth",L)},enter({params:t}){h(),x().then(()=>{if(t&&t[0]){const a=M().find(l=>l.orderRef===t[0]||l.id===`#${t[0]}`);a&&P(a)}})},leave(){}};export{B as page};
