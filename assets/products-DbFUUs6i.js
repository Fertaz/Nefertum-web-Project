const w=()=>window.__nefertumAdminApi;let c=null,U="",S="all",h="default",N="table",o=0;const T=24;let q=[],K=[],D=null;function B(t){return{id:t.id,sku:t.sku||t.id,name:t.name||t.rawName||t.id,brand:t.brand||"Nefertum Atelier",range:t.range||"curated",category:t.category||(t.range==="atelier"?"Atelier":t.range==="expressions"?"Expressions":"Curated"),price:Number(t.sellPriceBdt??t.price??t.startingPrice??0),startingPrice:Number(t.startingPrice??t.sellPriceBdt??t.price??0),stock:Number(t.stock??0),reorderAt:Number(t.reorderAt??5),sold30:Number(t.sold30??0),reviews:Number(t.reviews??0),rating:Number(t.rating??0),concentration:t.concentration||"Extrait de Parfum",size:t.size||(t.bottleSizeMl?`${t.bottleSizeMl}ml`:"50ML"),description:t.description||t.desc||"",status:t.status||"active",hue:t.range==="atelier"?45:t.range==="expressions"?215:165}}async function A(){if(window.__adminAuthenticated)try{const t=await fetch("/api/products?slim=1");if(!t.ok)return;const a=await t.json();if(Array.isArray(a.products)){q=a.products.map(B);const d=w();d&&d.$&&(d.$.products=q,d.notifyStore("products")),f()}}catch{}}function I(){if(q.length>0)return q;const t=w();return t&&Array.isArray(t.$.products)?t.$.products.map(B):[]}function H(){const t=w();if(!t||window.__adminRole!=="admin")return;const{openModal:a,toast:d}=t,r=a({title:"Add New Fragrance SKU",body:`
      <form class="prd-form" id="prd-add-form">
        <label class="field">
          <span class="label">SKU / Product ID</span>
          <input class="input" id="prd-new-id" required pattern="[A-Za-z0-9_-]{2,64}" placeholder="NF-AT-099" autofocus />
        </label>
        <label class="field">
          <span class="label">Range</span>
          <select class="select" id="prd-new-range">
            <option value="curated">Curated</option>
            <option value="expressions">Expressions</option>
            <option value="atelier">Atelier</option>
          </select>
        </label>
        <label class="field prd-form__wide">
          <span class="label">Fragrance Name</span>
          <input class="input" id="prd-new-name" required placeholder="Gulshan Lotus Extrait" />
        </label>
        <label class="field">
          <span class="label">Brand / House</span>
          <input class="input" id="prd-new-brand" value="Nefertum Atelier" />
        </label>
        <label class="field">
          <span class="label">Sell Price (BDT)</span>
          <div class="prd-cur"><span aria-hidden="true">\u09F3</span><input class="input" id="prd-new-price" type="number" min="1" required placeholder="2450" /></div>
        </label>
        <label class="field">
          <span class="label">Initial Stock</span>
          <input class="input" id="prd-new-stock" type="number" min="0" value="20" required />
        </label>
        <label class="field">
          <span class="label">Reorder Threshold</span>
          <input class="input" id="prd-new-reorder" type="number" min="0" value="5" />
        </label>
        <p class="prd-err prd-form__wide" id="prd-new-err" hidden></p>
      </form>
    `,foot:`
      <button class="btn" type="button" data-dismiss>Cancel</button>
      <button class="btn btn--primary" type="submit" form="prd-add-form">Create SKU</button>
    `});r.el.querySelector("#prd-add-form")?.addEventListener("submit",async u=>{u.preventDefault();const n=r.el.querySelector("#prd-new-err"),y={id:r.el.querySelector("#prd-new-id").value.trim(),range:r.el.querySelector("#prd-new-range").value,name:r.el.querySelector("#prd-new-name").value.trim(),brand:r.el.querySelector("#prd-new-brand").value.trim()||"Nefertum Atelier",sellPriceBdt:Number(r.el.querySelector("#prd-new-price").value),stock:Number(r.el.querySelector("#prd-new-stock").value||0),reorderAt:Number(r.el.querySelector("#prd-new-reorder").value||5)};if(!Number.isFinite(y.sellPriceBdt)||Math.round(y.sellPriceBdt)<1){n.textContent="Enter a sell price of at least \u09F31.",n.hidden=!1;return}try{const l=await fetch("/api/products",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(y)}),$=await l.json().catch(()=>({}));if(!l.ok){n.textContent=$.error||"Unable to create product.",n.hidden=!1;return}d(`Created SKU ${y.id}.`,{ico:"check"}),r.close(),await A()}catch{n.textContent="Network error creating SKU.",n.hidden=!1}})}function F(t){const a=w();if(!a||!t)return;const{escapeHtml:d,formatBDT:r,formatNum:u,openSheet:n,confirmDialog:y,toast:l,thumb:$,iconSvg:P}=a,L=window.__adminRole==="admin",i=n({title:t.name,wide:!0,body:`
      <div class="prd-sh">
        <div class="prd-sh__hero">
          ${$(t.name,t.hue,56)}
          <div class="prd-sh__id">
            <span class="mono">${d(t.sku)} \xB7 ${d(t.category)}</span>
            <div class="prd-sh__meta">
              <span>${d(t.brand)}</span>
              <span>${d(t.concentration)}</span>
              <span>${d(t.size)}</span>
            </div>
          </div>
        </div>

        <div class="prd-sh__money">
          <div class="prd-tile">
            <span class="label">Selling Price</span>
            <div class="prd-tile__v">${r(t.price)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">30d Units Sold</span>
            <div class="prd-tile__v">${u(t.sold30)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">Patron Reviews</span>
            <div class="prd-tile__v">${u(t.reviews)} (${t.rating?t.rating.toFixed(1):"\u2014"}\u2605)</div>
          </div>
        </div>

        <div class="prd-sh__block">
          <div class="prd-sh__bhead">
            <h3>Inventory Stock</h3>
            <span class="prd-sh__total">Reorder at <b>${u(t.reorderAt)}</b></span>
          </div>
          <div class="prd-sh__stock">
            <div>
              <b class="prd-sh__big" id="prd-sh-stock-val">${u(t.stock)}</b>
              <span class="prd-sh__unit">units in vault</span>
            </div>
            <div class="prd-step">
              <button type="button" class="icon-btn" id="prd-stock-dec" aria-label="Decrease stock">\u2212</button>
              <input class="input prd-step__n" id="prd-stock-input" type="number" min="0" value="${t.stock}" style="width:76px;height:32px;text-align:center" />
              <button type="button" class="icon-btn" id="prd-stock-inc" aria-label="Increase stock">+</button>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button type="button" class="btn btn--sm btn--primary" id="prd-save-stock">Save Stock</button>
          </div>
        </div>

        ${L?`
        <form class="prd-sh__block prd-form" id="prd-edit-form">
          <div class="prd-sh__bhead prd-form__wide">
            <h3>Catalog Details (Admin)</h3>
          </div>
          <label class="field prd-form__wide">
            <span class="label">Display Name</span>
            <input class="input" id="prd-edit-name" value="${d(t.name)}" required />
          </label>
          <label class="field">
            <span class="label">Sell Price (BDT)</span>
            <div class="prd-cur"><span aria-hidden="true">\u09F3</span><input class="input" id="prd-edit-price" type="number" min="1" value="${t.price}" required /></div>
          </label>
          <label class="field">
            <span class="label">Reorder Threshold</span>
            <input class="input" id="prd-edit-reorder" type="number" min="0" value="${t.reorderAt}" />
          </label>
          <div class="prd-form__wide" style="display:flex;justify-content:space-between;gap:8px;margin-top:6px">
            <button type="button" class="btn btn--sm btn--danger" id="prd-archive-btn">Archive SKU</button>
            <button type="submit" class="btn btn--sm btn--primary">Save Details</button>
          </div>
        </form>`:""}
      </div>
    `}),k=i.el.querySelector("#prd-stock-input");i.el.querySelector("#prd-stock-dec")?.addEventListener("click",()=>{k.value=String(Math.max(0,Number(k.value||0)-1))}),i.el.querySelector("#prd-stock-inc")?.addEventListener("click",()=>{k.value=String(Math.max(0,Number(k.value||0)+1))}),i.el.querySelector("#prd-save-stock")?.addEventListener("click",async()=>{const _=Number(k.value);if(!Number.isFinite(_)||_<0){l("Enter a non-negative stock quantity.",{ico:"alert"});return}const p=await fetch(`/api/products/${encodeURIComponent(t.id)}/stock`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({stock:Math.round(_)})}),b=await p.json().catch(()=>({}));if(!p.ok){l(b.error||"Failed to update stock",{ico:"alert"});return}i.el.querySelector("#prd-sh-stock-val").textContent=u(b.stock),l(`Stock for ${t.sku} set to ${b.stock}.`,{ico:"check"}),await A()}),i.el.querySelector("#prd-edit-form")?.addEventListener("submit",async _=>{_.preventDefault();const p={name:i.el.querySelector("#prd-edit-name").value.trim(),sellPriceBdt:Number(i.el.querySelector("#prd-edit-price").value),reorderAt:Number(i.el.querySelector("#prd-edit-reorder").value||5)};if(!Number.isFinite(p.sellPriceBdt)||Math.round(p.sellPriceBdt)<1){l("Enter a sell price of at least \u09F31.",{ico:"alert"});return}const b=await fetch(`/api/products/${encodeURIComponent(t.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(p)}),x=await b.json().catch(()=>({}));if(!b.ok){l(x.error||"Failed to save product",{ico:"alert"});return}l(`Updated ${t.sku}.`,{ico:"check"}),i.close(),await A()}),i.el.querySelector("#prd-archive-btn")?.addEventListener("click",async()=>{if(!await y("Archive SKU?",`Archive ${t.name} (${t.sku})? It will no longer appear in active catalog or checkout.`,"Archive",!0))return;const p=await fetch(`/api/products/${encodeURIComponent(t.id)}`,{method:"DELETE"});if(p.ok)l(`Archived ${t.sku}.`,{ico:"check"}),i.close(),await A();else{const b=await p.json().catch(()=>({}));l(b.error||"Failed to archive product",{ico:"alert"})}})}function f(){if(!c)return;const t=w();if(!t)return;const{escapeHtml:a,formatBDT:d,formatNum:r,iconSvg:u,pillHtml:n,emptyState:y,getStockState:l,thumb:$}=t,P=c.contains(document.activeElement)&&document.activeElement.closest?.("[data-pid]")?.dataset?.pid||"",L=!!(c.contains(document.activeElement)&&document.activeElement.classList?.contains("prd-card__in")),i=I(),k=window.__adminRole==="admin",_=i.filter(e=>e.stock>0&&e.stock<=e.reorderAt).length,p=i.filter(e=>e.stock<=0).length,b=i.reduce((e,s)=>e+Math.max(0,Number(s.stock)||0),0),x=U.trim().toLowerCase();let v=i.filter(e=>S==="low"&&!(e.stock>0&&e.stock<=e.reorderAt)||S==="out"&&e.stock>0||["curated","expressions","atelier"].includes(S)&&e.range!==S?!1:x?`${e.id} ${e.sku} ${e.name} ${e.brand} ${e.category}`.toLowerCase().includes(x):!0);h==="stock-asc"?v=[...v].sort((e,s)=>e.stock-s.stock):h==="price-asc"?v=[...v].sort((e,s)=>e.price-s.price):h==="price-desc"?v=[...v].sort((e,s)=>s.price-e.price):h==="name"&&(v=[...v].sort((e,s)=>e.name.localeCompare(s.name)));const E=Math.max(1,Math.ceil(v.length/T));o>=E&&(o=0);const C=v.slice(o*T,(o+1)*T),R=C.length?N==="grid"?`<div class="prd-grid">${C.map(e=>{const s=l(e),g=s==="out"?n("Out of stock","coral"):s==="low"?n("Low stock","amber"):n("In stock","mint"),m=Math.min(100,Math.round(e.stock/Math.max(1,e.reorderAt*4)*100));return`<article class="prd-card" data-pid="${a(e.id)}">
            <div class="prd-card__in" role="button" tabindex="0" aria-label="Edit ${a(e.name)} (${a(e.sku)})">
              <div class="prd-card__top">
                ${$(e.name,e.hue,44)}
                <div class="prd-card__pills">${g}</div>
              </div>
              <div class="prd-card__name">
                <b>${a(e.name)}</b>
                <span class="mono">${a(e.sku)} \xB7 ${a(e.category)}</span>
              </div>
              <div class="prd-card__price">
                <b>${d(e.price)}</b>
                <span>${a(e.size)}</span>
              </div>
              <div class="prd-card__stock">
                <div class="prd-card__stockrow"><span>Stock</span><b>${r(e.stock)}</b></div>
                <div class="meter prd-meter" data-state="${s}"><div class="meter__fill" style="width:${m}%"></div></div>
              </div>
              <div class="prd-card__foot">
                <span>30d sold: <b>${r(e.sold30)}</b></span>
                <span class="prd-rating">${u("star")}<b>${e.rating?e.rating.toFixed(1):"\u2014"}</b> <small>(${r(e.reviews)})</small></span>
              </div>
            </div>
          </article>`}).join("")}</div>`:`<div class="card prd-tablecard"><div class="table-wrap"><table class="table prd-table">
          <thead>
            <tr>
              <th>Fragrance &amp; SKU</th>
              <th>Range</th>
              <th class="num">Price (\u09F3)</th>
              <th class="num">Stock</th>
              <th class="num">30d Sold</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${C.map(e=>{const s=l(e),g=s==="out"?n("Out","coral"):s==="low"?n("Low","amber"):n("In stock","mint"),m=Math.min(100,Math.round(e.stock/Math.max(1,e.reorderAt*4)*100));return`<tr data-pid="${a(e.id)}" role="button" tabindex="0" aria-label="Edit ${a(e.name)} (${a(e.sku)})">
                <td><div class="cell-main">${$(e.name,e.hue,36)}<div><b>${a(e.name)}</b><small class="mono">${a(e.sku)} \xB7 ${a(e.brand)}</small></div></div></td>
                <td>${a(e.category)}</td>
                <td class="num"><b>${d(e.price)}</b></td>
                <td class="num"><div class="prd-tstock"><b>${r(e.stock)}</b><div class="meter prd-meter prd-meter--sm" data-state="${s}"><div class="meter__fill" style="width:${m}%"></div></div></div></td>
                <td class="num">${r(e.sold30)}</td>
                <td><div class="prd-tpills">${g}</div></td>
              </tr>`}).join("")}
          </tbody>
        </table></div></div>`:y("No matching fragrances","Try clearing filters or searching another SKU.","box");c.innerHTML=`
    <div class="statbar">
      <article class="card prd-stat">
        <div class="stat__label">Active SKUs</div>
        <div class="stat__val">${r(i.length)}</div>
        <div class="stat__meta">Synced with /api/products</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Total Stock Units</div>
        <div class="stat__val">${r(b)}</div>
        <div class="stat__meta">Persistent vault inventory</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Low Stock</div>
        <div class="stat__val">${r(_)}</div>
        <div class="stat__meta">At or below reorder threshold</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Out of Stock</div>
        <div class="stat__val">${r(p)}</div>
        <div class="stat__meta">Requires replenishment</div>
      </article>
    </div>

    <div class="prd-bar">
      <div class="toolbar">
        <div class="input-icon prd-search">
          ${u("search")}
          <input class="input" type="search" value="${a(U)}" placeholder="Search fragrance, SKU, brand\u2026" data-q aria-label="Search products" />
        </div>
        <span class="prd-count card__sub">${r(v.length)} of ${r(i.length)} SKUs</span>
        <div class="toolbar__end">
          <div class="prd-sort">
            <select class="select" data-prd-sort aria-label="Sort products">
              <option value="default" ${h==="default"?"selected":""}>Default order</option>
              <option value="stock-asc" ${h==="stock-asc"?"selected":""}>Stock: Low to High</option>
              <option value="price-asc" ${h==="price-asc"?"selected":""}>Price: Low to High</option>
              <option value="price-desc" ${h==="price-desc"?"selected":""}>Price: High to Low</option>
              <option value="name" ${h==="name"?"selected":""}>Name A\u2013Z</option>
            </select>
          </div>
          <div class="seg prd-view" role="group" aria-label="Layout">
            <button type="button" data-view-mode="table" aria-pressed="${N==="table"}">Table</button>
            <button type="button" data-view-mode="grid" aria-pressed="${N==="grid"}">Grid</button>
          </div>
          ${k?`<button class="btn btn--sm btn--primary" type="button" data-prd-add>${u("plus")}Add Product</button>`:""}
        </div>
      </div>

      <div class="toolbar prd-filters">
        <div class="chips">
          ${[["all","All"],["curated","Curated"],["expressions","Expressions"],["atelier","Atelier"],["low","Low stock"],["out","Out of stock"]].map(([e,s])=>`<button type="button" class="chip" data-rf="${e}" aria-pressed="${S===e}">${s}</button>`).join("")}
        </div>
        <div class="toolbar__end" style="gap:6px">
          <button type="button" class="btn btn--sm" data-page-prev ${o<=0?"disabled":""}>Prev</button>
          <span class="card__sub">Page ${o+1} / ${E}</span>
          <button type="button" class="btn btn--sm" data-page-next ${o>=E-1?"disabled":""}>Next</button>
        </div>
      </div>
    </div>

    ${R}
  `;const M=c.querySelector("[data-q]");if(M?.addEventListener("input",()=>{U=M.value,o=0;const e=M.selectionStart;f();const s=c.querySelector("[data-q]");s&&(s.focus(),e!=null&&s.setSelectionRange(e,e))}),c.querySelector("[data-prd-sort]")?.addEventListener("change",e=>{h=e.target.value,o=0,f()}),c.querySelectorAll("[data-view-mode]").forEach(e=>{e.addEventListener("click",()=>{N=e.dataset.viewMode||"table",f()})}),c.querySelectorAll("[data-rf]").forEach(e=>{e.addEventListener("click",()=>{S=e.dataset.rf||"all",o=0,f()})}),c.querySelector("[data-page-prev]")?.addEventListener("click",()=>{o>0&&(o-=1,f())}),c.querySelector("[data-page-next]")?.addEventListener("click",()=>{o<E-1&&(o+=1,f())}),c.querySelector("[data-prd-add]")?.addEventListener("click",H),c.querySelectorAll("[data-pid]").forEach(e=>{const s=()=>{const m=i.find(j=>j.id===e.dataset.pid);m&&F(m)};e.addEventListener("click",s),(e.querySelector(".prd-card__in")||e).addEventListener("keydown",m=>{(m.key==="Enter"||m.key===" ")&&(m.preventDefault(),s())})}),P){const e=Array.from(c.querySelectorAll("[data-pid]")).find(g=>g.dataset.pid===P);(L?e?.querySelector(".prd-card__in"):e)?.focus?.()}}const O={title:"Products",mount(t){c=t;const a=w();a&&K.push(a.subscribeStore("products",()=>{Array.isArray(a.$.products)&&a.$.products.length&&(q=a.$.products.map(B)),f()})),D=()=>A(),window.addEventListener("nefertum:admin-auth",D)},enter({params:t}){f(),A().then(()=>{if(t&&t[0]){const a=I().find(d=>d.id===t[0]||d.sku===t[0]);a&&F(a)}})},leave(){}};export{O as page};
