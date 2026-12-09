const g=()=>window.__nefertumAdminApi;let u=null,C="",w="all",b="default",x="table",o=0;const U=24;let q=[],j=[],T=null;function M(e){return{id:e.id,sku:e.sku||e.id,name:e.name||e.rawName||e.id,brand:e.brand||"Nefertum Atelier",range:e.range||"curated",category:e.category||(e.range==="atelier"?"Atelier":e.range==="expressions"?"Expressions":"Curated"),price:Number(e.sellPriceBdt??e.price??e.startingPrice??0),startingPrice:Number(e.startingPrice??e.sellPriceBdt??e.price??0),stock:Number(e.stock??0),reorderAt:Number(e.reorderAt??5),sold30:Number(e.sold30??0),reviews:Number(e.reviews??0),rating:Number(e.rating??0),concentration:e.concentration||"Extrait de Parfum",size:e.size||(e.bottleSizeMl?`${e.bottleSizeMl}ml`:"50ML"),description:e.description||e.desc||"",status:e.status||"active",hue:e.range==="atelier"?45:e.range==="expressions"?215:165}}async function S(){if(window.__adminAuthenticated)try{const e=await fetch("/api/products");if(!e.ok)return;const a=await e.json();if(Array.isArray(a.products)){q=a.products.map(M);const d=g();d&&d.$&&(d.$.products=q,d.notifyStore("products")),m()}}catch{}}function I(){if(q.length>0)return q;const e=g();return e&&Array.isArray(e.$.products)?e.$.products.map(M):[]}function B(){const e=g();if(!e||window.__adminRole!=="admin")return;const{openModal:a,toast:d}=e,r=a({title:"Add New Fragrance SKU",body:`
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
    `});r.el.querySelector("#prd-add-form")?.addEventListener("submit",async p=>{p.preventDefault();const l=r.el.querySelector("#prd-new-err"),h={id:r.el.querySelector("#prd-new-id").value.trim(),range:r.el.querySelector("#prd-new-range").value,name:r.el.querySelector("#prd-new-name").value.trim(),brand:r.el.querySelector("#prd-new-brand").value.trim()||"Nefertum Atelier",sellPriceBdt:Number(r.el.querySelector("#prd-new-price").value),stock:Number(r.el.querySelector("#prd-new-stock").value||0),reorderAt:Number(r.el.querySelector("#prd-new-reorder").value||5)};if(!Number.isFinite(h.sellPriceBdt)||h.sellPriceBdt<=0){l.textContent="Enter a sell price above \u09F30.",l.hidden=!1;return}try{const n=await fetch("/api/products",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(h)}),k=await n.json().catch(()=>({}));if(!n.ok){l.textContent=k.error||"Unable to create product.",l.hidden=!1;return}d(`Created SKU ${h.id}.`,{ico:"check"}),r.close(),await S()}catch{l.textContent="Network error creating SKU.",l.hidden=!1}})}function D(e){const a=g();if(!a||!e)return;const{escapeHtml:d,formatBDT:r,formatNum:p,openSheet:l,confirmDialog:h,toast:n,thumb:k,iconSvg:f}=a,N=window.__adminRole==="admin",c=l({title:e.name,wide:!0,body:`
      <div class="prd-sh">
        <div class="prd-sh__hero">
          ${k(e.name,e.hue,56)}
          <div class="prd-sh__id">
            <span class="mono">${d(e.sku)} \xB7 ${d(e.category)}</span>
            <div class="prd-sh__meta">
              <span>${d(e.brand)}</span>
              <span>${d(e.concentration)}</span>
              <span>${d(e.size)}</span>
            </div>
          </div>
        </div>

        <div class="prd-sh__money">
          <div class="prd-tile">
            <span class="label">Selling Price</span>
            <div class="prd-tile__v">${r(e.price)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">30d Units Sold</span>
            <div class="prd-tile__v">${p(e.sold30)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">Patron Reviews</span>
            <div class="prd-tile__v">${p(e.reviews)} (${e.rating?e.rating.toFixed(1):"\u2014"}\u2605)</div>
          </div>
        </div>

        <div class="prd-sh__block">
          <div class="prd-sh__bhead">
            <h3>Inventory Stock</h3>
            <span class="prd-sh__total">Reorder at <b>${p(e.reorderAt)}</b></span>
          </div>
          <div class="prd-sh__stock">
            <div>
              <b class="prd-sh__big" id="prd-sh-stock-val">${p(e.stock)}</b>
              <span class="prd-sh__unit">units in vault</span>
            </div>
            <div class="prd-step">
              <button type="button" class="icon-btn" id="prd-stock-dec" aria-label="Decrease stock">\u2212</button>
              <input class="input prd-step__n" id="prd-stock-input" type="number" min="0" value="${e.stock}" style="width:76px;height:32px;text-align:center" />
              <button type="button" class="icon-btn" id="prd-stock-inc" aria-label="Increase stock">+</button>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button type="button" class="btn btn--sm btn--primary" id="prd-save-stock">Save Stock</button>
          </div>
        </div>

        ${N?`
        <form class="prd-sh__block prd-form" id="prd-edit-form">
          <div class="prd-sh__bhead prd-form__wide">
            <h3>Catalog Details (Admin)</h3>
          </div>
          <label class="field prd-form__wide">
            <span class="label">Display Name</span>
            <input class="input" id="prd-edit-name" value="${d(e.name)}" required />
          </label>
          <label class="field">
            <span class="label">Sell Price (BDT)</span>
            <div class="prd-cur"><span aria-hidden="true">\u09F3</span><input class="input" id="prd-edit-price" type="number" min="1" value="${e.price}" required /></div>
          </label>
          <label class="field">
            <span class="label">Reorder Threshold</span>
            <input class="input" id="prd-edit-reorder" type="number" min="0" value="${e.reorderAt}" />
          </label>
          <div class="prd-form__wide" style="display:flex;justify-content:space-between;gap:8px;margin-top:6px">
            <button type="button" class="btn btn--sm btn--danger" id="prd-archive-btn">Archive SKU</button>
            <button type="submit" class="btn btn--sm btn--primary">Save Details</button>
          </div>
        </form>`:""}
      </div>
    `}),_=c.el.querySelector("#prd-stock-input");c.el.querySelector("#prd-stock-dec")?.addEventListener("click",()=>{_.value=String(Math.max(0,Number(_.value||0)-1))}),c.el.querySelector("#prd-stock-inc")?.addEventListener("click",()=>{_.value=String(Math.max(0,Number(_.value||0)+1))}),c.el.querySelector("#prd-save-stock")?.addEventListener("click",async()=>{const y=Number(_.value);if(!Number.isFinite(y)||y<0){n("Enter a non-negative stock quantity.",{ico:"alert"});return}const v=await fetch(`/api/products/${encodeURIComponent(e.id)}/stock`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({stock:Math.round(y)})}),i=await v.json().catch(()=>({}));if(!v.ok){n(i.error||"Failed to update stock",{ico:"alert"});return}c.el.querySelector("#prd-sh-stock-val").textContent=p(i.stock),n(`Stock for ${e.sku} set to ${i.stock}.`,{ico:"check"}),await S()}),c.el.querySelector("#prd-edit-form")?.addEventListener("submit",async y=>{y.preventDefault();const v={name:c.el.querySelector("#prd-edit-name").value.trim(),sellPriceBdt:Number(c.el.querySelector("#prd-edit-price").value),reorderAt:Number(c.el.querySelector("#prd-edit-reorder").value||5)},i=await fetch(`/api/products/${encodeURIComponent(e.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(v)}),$=await i.json().catch(()=>({}));if(!i.ok){n($.error||"Failed to save product",{ico:"alert"});return}n(`Updated ${e.sku}.`,{ico:"check"}),c.close(),await S()}),c.el.querySelector("#prd-archive-btn")?.addEventListener("click",async()=>{if(!await h("Archive SKU?",`Archive ${e.name} (${e.sku})? It will no longer appear in active catalog or checkout.`,"Archive",!0))return;const v=await fetch(`/api/products/${encodeURIComponent(e.id)}`,{method:"DELETE"});if(v.ok)n(`Archived ${e.sku}.`,{ico:"check"}),c.close(),await S();else{const i=await v.json().catch(()=>({}));n(i.error||"Failed to archive product",{ico:"alert"})}})}function m(){if(!u)return;const e=g();if(!e)return;const{escapeHtml:a,formatBDT:d,formatNum:r,iconSvg:p,pillHtml:l,emptyState:h,getStockState:n,thumb:k}=e,f=I(),N=window.__adminRole==="admin",c=f.filter(t=>t.stock>0&&t.stock<=t.reorderAt).length,_=f.filter(t=>t.stock<=0).length,y=f.reduce((t,s)=>t+Math.max(0,Number(s.stock)||0),0),v=C.trim().toLowerCase();let i=f.filter(t=>w==="low"&&!(t.stock>0&&t.stock<=t.reorderAt)||w==="out"&&t.stock>0||["curated","expressions","atelier"].includes(w)&&t.range!==w?!1:v?`${t.id} ${t.sku} ${t.name} ${t.brand} ${t.category}`.toLowerCase().includes(v):!0);b==="stock-asc"?i=[...i].sort((t,s)=>t.stock-s.stock):b==="price-asc"?i=[...i].sort((t,s)=>t.price-s.price):b==="price-desc"?i=[...i].sort((t,s)=>s.price-t.price):b==="name"&&(i=[...i].sort((t,s)=>t.name.localeCompare(s.name)));const $=Math.max(1,Math.ceil(i.length/U));o>=$&&(o=0);const P=i.slice(o*U,(o+1)*U),R=P.length?x==="grid"?`<div class="prd-grid">${P.map(t=>{const s=n(t),A=s==="out"?l("Out of stock","coral"):s==="low"?l("Low stock","amber"):l("In stock","mint"),L=Math.min(100,Math.round(t.stock/Math.max(1,t.reorderAt*4)*100));return`<article class="prd-card" data-pid="${a(t.id)}">
            <div class="prd-card__in" tabindex="0">
              <div class="prd-card__top">
                ${k(t.name,t.hue,44)}
                <div class="prd-card__pills">${A}</div>
              </div>
              <div class="prd-card__name">
                <b>${a(t.name)}</b>
                <span class="mono">${a(t.sku)} \xB7 ${a(t.category)}</span>
              </div>
              <div class="prd-card__price">
                <b>${d(t.price)}</b>
                <span>${a(t.size)}</span>
              </div>
              <div class="prd-card__stock">
                <div class="prd-card__stockrow"><span>Stock</span><b>${r(t.stock)}</b></div>
                <div class="meter prd-meter" data-state="${s}"><div class="meter__fill" style="width:${L}%"></div></div>
              </div>
              <div class="prd-card__foot">
                <span>30d sold: <b>${r(t.sold30)}</b></span>
                <span class="prd-rating">${p("star")}<b>${t.rating?t.rating.toFixed(1):"\u2014"}</b> <small>(${r(t.reviews)})</small></span>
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
            ${P.map(t=>{const s=n(t),A=s==="out"?l("Out","coral"):s==="low"?l("Low","amber"):l("In stock","mint"),L=Math.min(100,Math.round(t.stock/Math.max(1,t.reorderAt*4)*100));return`<tr data-pid="${a(t.id)}">
                <td><div class="cell-main">${k(t.name,t.hue,36)}<div><b>${a(t.name)}</b><small class="mono">${a(t.sku)} \xB7 ${a(t.brand)}</small></div></div></td>
                <td>${a(t.category)}</td>
                <td class="num"><b>${d(t.price)}</b></td>
                <td class="num"><div class="prd-tstock"><b>${r(t.stock)}</b><div class="meter prd-meter prd-meter--sm" data-state="${s}"><div class="meter__fill" style="width:${L}%"></div></div></div></td>
                <td class="num">${r(t.sold30)}</td>
                <td><div class="prd-tpills">${A}</div></td>
              </tr>`}).join("")}
          </tbody>
        </table></div></div>`:h("No matching fragrances","Try clearing filters or searching another SKU.","box");u.innerHTML=`
    <div class="statbar">
      <article class="card prd-stat">
        <div class="stat__label">Active SKUs</div>
        <div class="stat__val">${r(f.length)}</div>
        <div class="stat__meta">Synced with /api/products</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Total Stock Units</div>
        <div class="stat__val">${r(y)}</div>
        <div class="stat__meta">Persistent vault inventory</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Low Stock</div>
        <div class="stat__val">${r(c)}</div>
        <div class="stat__meta">At or below reorder threshold</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Out of Stock</div>
        <div class="stat__val">${r(_)}</div>
        <div class="stat__meta">Requires replenishment</div>
      </article>
    </div>

    <div class="prd-bar">
      <div class="toolbar">
        <div class="input-icon prd-search">
          ${p("search")}
          <input class="input" type="search" value="${a(C)}" placeholder="Search fragrance, SKU, brand\u2026" data-q aria-label="Search products" />
        </div>
        <span class="prd-count card__sub">${r(i.length)} of ${r(f.length)} SKUs</span>
        <div class="toolbar__end">
          <div class="prd-sort">
            <select class="select" data-prd-sort aria-label="Sort products">
              <option value="default" ${b==="default"?"selected":""}>Default order</option>
              <option value="stock-asc" ${b==="stock-asc"?"selected":""}>Stock: Low to High</option>
              <option value="price-asc" ${b==="price-asc"?"selected":""}>Price: Low to High</option>
              <option value="price-desc" ${b==="price-desc"?"selected":""}>Price: High to Low</option>
              <option value="name" ${b==="name"?"selected":""}>Name A\u2013Z</option>
            </select>
          </div>
          <div class="seg prd-view" role="group" aria-label="Layout">
            <button type="button" data-view-mode="table" aria-pressed="${x==="table"}">Table</button>
            <button type="button" data-view-mode="grid" aria-pressed="${x==="grid"}">Grid</button>
          </div>
          ${N?`<button class="btn btn--sm btn--primary" type="button" data-prd-add>${p("plus")}Add Product</button>`:""}
        </div>
      </div>

      <div class="toolbar prd-filters">
        <div class="chips">
          ${[["all","All"],["curated","Curated"],["expressions","Expressions"],["atelier","Atelier"],["low","Low stock"],["out","Out of stock"]].map(([t,s])=>`<button type="button" class="chip" data-rf="${t}" aria-pressed="${w===t}">${s}</button>`).join("")}
        </div>
        <div class="toolbar__end" style="gap:6px">
          <button type="button" class="btn btn--sm" data-page-prev ${o<=0?"disabled":""}>Prev</button>
          <span class="card__sub">Page ${o+1} / ${$}</span>
          <button type="button" class="btn btn--sm" data-page-next ${o>=$-1?"disabled":""}>Next</button>
        </div>
      </div>
    </div>

    ${R}
  `;const E=u.querySelector("[data-q]");E?.addEventListener("input",()=>{C=E.value,o=0;const t=E.selectionStart;m();const s=u.querySelector("[data-q]");s&&(s.focus(),t!=null&&s.setSelectionRange(t,t))}),u.querySelector("[data-prd-sort]")?.addEventListener("change",t=>{b=t.target.value,o=0,m()}),u.querySelectorAll("[data-view-mode]").forEach(t=>{t.addEventListener("click",()=>{x=t.dataset.viewMode||"table",m()})}),u.querySelectorAll("[data-rf]").forEach(t=>{t.addEventListener("click",()=>{w=t.dataset.rf||"all",o=0,m()})}),u.querySelector("[data-page-prev]")?.addEventListener("click",()=>{o>0&&(o-=1,m())}),u.querySelector("[data-page-next]")?.addEventListener("click",()=>{o<$-1&&(o+=1,m())}),u.querySelector("[data-prd-add]")?.addEventListener("click",B),u.querySelectorAll("[data-pid]").forEach(t=>{t.addEventListener("click",()=>{const s=f.find(A=>A.id===t.dataset.pid);s&&D(s)})})}const F={title:"Products",mount(e){u=e;const a=g();a&&j.push(a.subscribeStore("products",()=>{Array.isArray(a.$.products)&&a.$.products.length&&(q=a.$.products.map(M)),m()})),T=()=>S(),window.addEventListener("nefertum:admin-auth",T)},enter({params:e}){m(),S().then(()=>{if(e&&e[0]){const a=I().find(d=>d.id===e[0]||d.sku===e[0]);a&&D(a)}})},leave(){}};export{F as page};
