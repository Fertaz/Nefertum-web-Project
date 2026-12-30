const k=()=>window.__nefertumAdminApi;let o=null,E="all",L="",p=new Set,x=[],H=[],B=null,U=!1,M=0;function G(t,a){const l=a.normalizeOrderStatus(t.status||"pending");return{id:t.orderId||t.id,orderRef:t.orderId||t.id,customerName:t.customerName||"Atelier Patron",phone:t.phone||"",city:t.city||"",address:t.address||"",zone:t.zone||"inside_dhaka",paymentMethod:t.paymentMethod||"cod",trxId:t.paymentDetails?.trxId||"",senderPhone:t.paymentDetails?.senderPhone||"",couponCode:t.couponCode||null,discount:Number(t.discount||t.couponDiscount||0),shipping:Number(t.deliveryCost||0),giftWrap:!!t.giftWrap,giftNote:t.giftNote||"",total:Number(t.finalTotal||0),lines:Array.isArray(t.items)?t.items:[],status:l,placed:new Date(t.placedAt||t.createdAt||Date.now()).getTime()||Date.now()}}async function T(){if(!window.__adminAuthenticated)return;const t=k();if(t)try{const a=await fetch("/api/orders");if(!a.ok)return;const l=await a.json();x=Array.isArray(l.orders)?l.orders.map(r=>G(r,t)):[],v()}catch{}}function F(){const t=k();return x.length>0?x:!t||!Array.isArray(t.$.orders)?[]:t.$.orders.map(a=>({id:a.orderRef||a.id,orderRef:a.orderRef||a.id,customerName:a.customerName||t.getCustomer(a.customerId)?.name||"Atelier Patron",phone:a.phone||"",city:a.city||"",address:a.address||"",zone:a.zone||"",paymentMethod:a.paymentMethod||(String(a.payment||"").toLowerCase().includes("bkash")?"bkash":String(a.payment||"").toLowerCase().includes("nagad")?"nagad":"cod"),trxId:a.trxId||"",senderPhone:a.senderPhone||"",couponCode:a.couponCode||null,discount:Number(a.discount||0),shipping:Number(a.shipping||0),giftWrap:!!a.giftWrap,giftNote:a.giftNote||"",total:t.orderTotal(a),lines:Array.isArray(a.lines)?a.lines:[],status:t.normalizeOrderStatus(a.status||"pending"),placed:Number(a.placed)||Date.now()}))}async function W(t,a,{skipRefresh:l=!1,silent:r=!1}={}){const u=k();try{const y=await fetch(`/api/orders/${encodeURIComponent(t)}/status`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:a})}),A=await y.json().catch(()=>({}));if(!y.ok)return r||u?.toast(A.error||"Failed to update order status",{ico:"alert"}),!1;const _=x.find(S=>S.orderRef===t||S.id===t);return _&&(_.status=u?.normalizeOrderStatus?u.normalizeOrderStatus(a):a),r||u?.toast(`Order ${t} marked ${a.toUpperCase()}.`,{ico:"check"}),l||(window.syncNefertumStore?await window.syncNefertumStore():await T()),!0}catch{return r||u?.toast("Network error updating order status",{ico:"alert"}),!1}}function z(t,a=null){const l=k();if(!l||!t)return;const{escapeHtml:r,formatBDT:u,formatDateTime:y,statusPill:A,iconSvg:_,CANONICAL_STATUSES:S,STATUS_META:I,openSheet:O}=l,w=a||document.activeElement,N=window.__adminRole==="worker",D=t.status==="delivered"||t.status==="cancelled",f=["pending","paid","packed","shipped","delivered"],i=t.status==="cancelled"?-1:Math.max(0,f.indexOf(t.status)),q=t.status==="cancelled"?0:Math.round(i/(f.length-1)*100),P=t.lines.length?t.lines.map(n=>{const c=Math.max(1,Number(n.qty)||1),$=Number(n.price)||0;return`<li>
          <div class="ord-lines__name">
            <b>${r(n.name||n.id||"Fragrance")}</b>
            <small>${r(n.format||n.size||"Extrait")} \xB7 Qty ${c}</small>
          </div>
          <b>${u($*c)}</b>
        </li>`}).join(""):'<li><span class="ops-muted">No line items recorded</span></li>',R=S.map(n=>`<option value="${n}" ${t.status===n?"selected":""}>${r(I[n]?.label||n)}</option>`).join(""),m=O({title:`Order ${t.orderRef}`,wide:!0,body:`
      <div class="ord-sh">
        <div class="ord-sh__meta">
          <span data-o="pill">${A(t.status)}</span>
          <span>Placed ${r(y(t.placed))}</span>
          <span>${r(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?` \xB7 TrxID: ${r(t.trxId)}`:""}</span>
        </div>

        <div data-o="banner">${t.status==="cancelled"?`<div class="ord-banner ord-banner--cancel">${_("alert")}<div><b>Order Cancelled</b><div>Stock for this order has been restored to the Atelier inventory.</div></div></div>`:""}</div>

        <div class="ord-steps ${t.status==="cancelled"?"is-closed":""}">
          <div class="ord-steps__track"><span class="ord-steps__fill" style="width:${q}%"></span></div>
          <ol>
            ${f.map((n,c)=>{const $=t.status!=="cancelled"&&c<i,e=t.status!=="cancelled"&&c===i;return`<li class="ord-step ${$?"is-done":""} ${e?"is-current":""}">
                <span class="ord-step__dot">${_("check")}<i>${c+1}</i></span>
                <b>${r(I[n]?.label||n)}</b>
              </li>`}).join("")}
          </ol>
        </div>

        <section class="ord-sec">
          <h3>Items <span>${t.lines.length}</span></h3>
          <ul class="ord-lines">${P}</ul>
          <dl class="ord-sum">
            <div><dt>Delivery</dt><dd>${u(t.shipping)}</dd></div>
            ${t.discount>0?`<div><dt>Discount${t.couponCode?` (${r(t.couponCode)})`:""}</dt><dd>-${u(t.discount)}</dd></div>`:""}
            ${t.giftWrap?`<div><dt>Gift Wrap</dt><dd>${r(t.giftNote||"Included (\u09F30)")}</dd></div>`:""}
            <div class="ord-sum__total"><dt>Total</dt><dd>${u(t.total)}</dd></div>
          </dl>
        </section>

        <div class="ord-two">
          <div class="ord-box">
            <h3>Patron &amp; Dispatch</h3>
            <p><b>${r(t.customerName)}</b><br/>${r(t.phone||"N/A")}<br/>${r(t.address||"")} ${r(t.city||"")}</p>
          </div>
          <div class="ord-box">
            <h3>Payment Details</h3>
            <p data-o="pay">${r(String(t.paymentMethod||"cod").toUpperCase())}${t.trxId?`<br/>TrxID: ${r(t.trxId)}`:""}${t.senderPhone?`<br/>Sender: ${r(t.senderPhone)}`:""}</p>
          </div>
        </div>
      </div>
    `,foot:`
      <div class="ord-foot">
        <select class="select" id="ord-sheet-status" style="width:auto;min-width:160px" ${N&&D?'disabled title="Terminal orders can only be modified by an Admin"':""}>
          ${R}
        </select>
        <div class="ord-foot__end">
          <a class="btn btn--sm" href="/api/orders/${encodeURIComponent(t.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a>
          <button class="btn btn--sm btn--primary" type="button" id="ord-sheet-save" ${N&&D?"disabled":""}>Update Status</button>
        </div>
      </div>
    `,onClose(){if(w&&document.contains(w)&&typeof w.focus=="function")try{w.focus()}catch{}else if(o&&t?.orderRef){const n=Array.from(o.querySelectorAll("tbody tr[data-order-id]")).find(c=>c.dataset.orderId===t.orderRef);try{n?.focus?.()}catch{}}}});m.el.querySelector("#ord-sheet-save")?.addEventListener("click",async()=>{const c=m.el.querySelector("#ord-sheet-status")?.value;if(!c)return;await W(t.orderRef,c)&&m.close()})}function v(){if(!o)return;const t=k();if(!t)return;M+=1;const{escapeHtml:a,formatBDT:l,formatNum:r,formatDateTime:u,iconSvg:y,statusPill:A,emptyState:_,CANONICAL_STATUSES:S,STATUS_META:I,exportCsv:O,csvEscape:w}=t,N=o.contains(document.activeElement)&&document.activeElement.closest?.("tbody tr[data-order-id]")?.dataset?.orderId||"",D=!!(o.contains(document.activeElement)&&document.activeElement.matches?.("[data-open-order]")),f=F(),i={all:f.length};for(const e of S)i[e]=0;for(const e of f)i[e.status]=(i[e.status]||0)+1;const q=f.filter(e=>e.status!=="cancelled").reduce((e,s)=>e+s.total,0),P=(i.pending||0)+(i.paid||0)+(i.packed||0),R=L.trim().toLowerCase(),m=f.filter(e=>E!=="all"&&e.status!==E?!1:R?`${e.orderRef} ${e.customerName} ${e.phone} ${e.city} ${e.trxId} ${e.paymentMethod}`.toLowerCase().includes(R):!0),n=m.length?`<div class="table-wrap"><table class="table ord-table">
        <thead>
          <tr>
            <th class="ord-cbox"><label class="ord-check"><input type="checkbox" id="ord-check-all" aria-label="Select all orders" ${m.length&&m.every(e=>p.has(e.orderRef))?"checked":""}/></label></th>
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
          ${m.map(e=>{const s=p.has(e.orderRef),d=e.lines.reduce((h,b)=>h+(Number(b.qty)||1),0);return`<tr data-order-id="${a(e.orderRef)}" class="${s?"is-selected":""}" role="button" tabindex="0" aria-label="Inspect order ${a(e.orderRef)} for ${a(e.customerName)}">
              <td class="ord-cbox"><label class="ord-check"><input type="checkbox" class="ord-row-check" data-oid="${a(e.orderRef)}" ${s?"checked":""} aria-label="Select ${a(e.orderRef)}"/></label></td>
              <td><button type="button" class="ord-id" data-open-order="${a(e.orderRef)}"><b>${a(e.orderRef)}</b></button></td>
              <td><div class="cell-main"><div><b>${a(e.customerName)}</b><small>${a(e.phone||"")} \xB7 ${a(e.city||"Dhaka")}</small></div></div></td>
              <td>${a(u(e.placed))}</td>
              <td class="ord-col-pay"><span class="ord-ch">${a(String(e.paymentMethod||"cod").toUpperCase())}${e.trxId?` \xB7 ${a(e.trxId)}`:""}</span></td>
              <td>${r(d)} item${d===1?"":"s"}</td>
              <td class="num ord-total">${l(e.total)}</td>
              <td><a class="link-btn" href="/api/orders/${encodeURIComponent(e.orderRef)}/invoice" target="_blank" rel="noopener">Invoice \u2197</a></td>
              <td>${A(e.status)}</td>
            </tr>`}).join("")}
        </tbody>
      </table></div>`:_("No orders found",R?"Try a different order ID, phone number, or patron name.":"No orders recorded in this status yet.","cart"),c=p.size>0?`<div class="ord-bulk">
        <span class="ord-bulk__n">${p.size} selected</span>
        ${["paid","packed","shipped","delivered","cancelled"].map(e=>`<button type="button" class="btn btn--sm ord-bulk__btn" data-bulk-status="${e}">${a(I[e]?.label||e)}</button>`).join("")}
        <button type="button" class="btn btn--sm ord-bulk__clear" data-bulk-clear><span>Clear</span></button>
      </div>`:"";o.innerHTML=`
    <div class="statbar">
      <article class="card ord-stat">
        <div class="stat__label">Total Orders</div>
        <div class="stat__val">${r(f.length)}</div>
        <div class="stat__meta">Across all 6 canonical stages</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Gross Active Revenue</div>
        <div class="stat__val">${l(q)}</div>
        <div class="stat__meta">Excludes cancelled orders</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">In Fulfillment</div>
        <div class="stat__val">${r(P)}</div>
        <div class="stat__meta">Pending, paid &amp; packed</div>
      </article>
      <article class="card ord-stat">
        <div class="stat__label">Delivered / Cancelled</div>
        <div class="stat__val">${r(i.delivered||0)} / ${r(i.cancelled||0)}</div>
        <div class="stat__meta">Completed &amp; restored</div>
      </article>
    </div>

    <div class="ord-bar">
      <div class="ord-tabs-scroll">
        <div class="seg ord-tabs" role="tablist" aria-label="Filter orders by status">
          <button type="button" data-status="all" aria-selected="${E==="all"}">All <span class="ord-tabs__n">${i.all}</span></button>
          ${S.map(e=>`<button type="button" data-status="${e}" aria-selected="${E===e}">${a(I[e]?.label||e)} <span class="ord-tabs__n">${i[e]||0}</span></button>`).join("")}
        </div>
      </div>
      <div class="toolbar">
        <div class="input-icon ord-search">
          ${y("search")}
          <input class="input" type="search" value="${a(L)}" placeholder="Search order ID, patron, phone, TrxID\u2026" data-ord-q aria-label="Search orders" />
        </div>
        <div class="toolbar__end">
          <button class="btn btn--sm" type="button" data-export>${y("download")}<span class="ord-export__t">Export CSV</span></button>
          <button class="btn btn--sm" type="button" data-ord-refresh>Refresh</button>
        </div>
      </div>
    </div>

    <div class="card ord-card">${n}</div>
    ${c}
  `,o.querySelectorAll(".ord-tabs button[data-status]").forEach(e=>{e.addEventListener("click",()=>{E=e.dataset.status||"all",v()})});const $=o.querySelector("[data-ord-q]");if($?.addEventListener("input",()=>{L=$.value;const e=$.selectionStart;v();const s=o.querySelector("[data-ord-q]");s&&(s.focus(),e!=null&&s.setSelectionRange(e,e))}),o.querySelector("[data-ord-refresh]")?.addEventListener("click",()=>{window.syncNefertumStore?window.syncNefertumStore():T()}),o.querySelector("[data-export]")?.addEventListener("click",()=>{const e=[["OrderID","Patron","Phone","City","Payment","TrxID","Status","Total_BDT","Placed"],...m.map(s=>[s.orderRef,s.customerName,s.phone,s.city,s.paymentMethod,s.trxId,s.status,s.total,new Date(s.placed).toISOString()])];O(`nefertum-orders-${new Date().toISOString().slice(0,10)}.csv`,w(e))}),o.querySelector("#ord-check-all")?.addEventListener("change",e=>{e.target.checked?m.forEach(s=>p.add(s.orderRef)):m.forEach(s=>p.delete(s.orderRef)),v()}),o.querySelectorAll(".ord-row-check").forEach(e=>{e.addEventListener("click",s=>s.stopPropagation()),e.addEventListener("change",s=>{const d=s.target.dataset.oid;s.target.checked?p.add(d):p.delete(d),v()})}),o.querySelectorAll("[data-open-order]").forEach(e=>{e.addEventListener("click",s=>{s.stopPropagation();const d=f.find(h=>h.orderRef===e.dataset.openOrder);d&&z(d,e)})}),o.querySelectorAll("tbody tr[data-order-id]").forEach(e=>{const s=d=>{if(d.target.closest("a, input, label, button"))return;const h=f.find(b=>b.orderRef===e.dataset.orderId);h&&z(h,e)};e.addEventListener("click",s),e.addEventListener("keydown",d=>{if(d.key==="Enter"||d.key===" "){if(d.target.closest("a, input, label, button"))return;d.preventDefault(),s(d)}})}),N&&!document.querySelector("dialog.sheet[open]")){const e=Array.from(o.querySelectorAll("tbody tr[data-order-id]")).find(d=>d.dataset.orderId===N);(D?e?.querySelector("[data-open-order]"):e)?.focus?.()}o.querySelector("[data-bulk-clear]")?.addEventListener("click",()=>{p.clear(),v()}),o.querySelectorAll("[data-bulk-status]").forEach(e=>{e.addEventListener("click",async()=>{if(U||p.size===0)return;const s=e.dataset.bulkStatus,d=Array.from(p),h=k();U=!0,o.querySelectorAll("[data-bulk-status], [data-bulk-clear]").forEach(g=>{g.disabled=!0});let b=0,C=0;try{for(const g of d)await W(g,s,{skipRefresh:!0,silent:!0})?b+=1:C+=1}finally{U=!1,p.clear();let g=!1;if(b>0){const j=M;window.syncNefertumStore?(await window.syncNefertumStore(),g=M>j):(await T(),g=!0)}g||v(),C===0?h?.toast(`Updated ${b} order${b===1?"":"s"} to ${s.toUpperCase()}.`,{ico:"check"}):b>0?h?.toast(`Updated ${b}/${d.length} orders to ${s.toUpperCase()}; ${C} failed.`,{ico:"alert"}):h?.toast(`Failed to update ${C} order${C===1?"":"s"}.`,{ico:"alert"})}})})}const J={title:"Orders",mount(t){o=t;const a=k();a&&H.push(a.subscribeStore("orders",()=>{x=[],v()})),B=()=>T(),window.addEventListener("nefertum:admin-auth",B)},enter({params:t}){v(),T().then(()=>{if(t&&t[0]){const a=F().find(l=>l.orderRef===t[0]||l.id===`#${t[0]}`);a&&z(a)}})},leave(){}};export{J as page};
