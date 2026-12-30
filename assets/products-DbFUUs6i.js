const N=()=>window.__nefertumAdminApi;let u=null,$="",A="all",P="default",E="table",m=0;const D=24;let f=[],S=new Map;const O=new WeakMap;let Y=[],G=null,K=!1,C=null;const ee=150;let J=null,z=null,M=!0,I={total:0,totalUnits:0,lowCount:0,outCount:0};function j(){S=new Map;for(let e=0;e<f.length;e++){const t=f[e];if(t){if(t.id!=null){S.set(t.id,t);const r=String(t.id).toLowerCase();S.has(r)||S.set(r,t)}if(t.sku!=null&&t.sku!==t.id){S.has(t.sku)||S.set(t.sku,t);const r=String(t.sku).toLowerCase();S.has(r)||S.set(r,t)}}}}function x(e){if(e==null||e==="")return-1;const t=String(e),r=t.toLowerCase();for(let s=0;s<f.length;s++){const a=f[s];if(a&&(a.id===t||a.sku===t))return s}for(let s=0;s<f.length;s++){const a=f[s];if(a&&(a.id!=null&&String(a.id).toLowerCase()===r||a.sku!=null&&String(a.sku).toLowerCase()===r))return s}return-1}function te(e){let t=O.get(e);return t===void 0&&(t=`${e.id} ${e.sku} ${e.name} ${e.brand} ${e.category}`.toLowerCase(),O.set(e,t)),t}function re(e,t){const r={...e};if(t.id!==void 0&&(r.id=t.id),t.sku!==void 0&&(r.sku=t.sku||t.id||r.sku),(t.name!==void 0||t.rawName!==void 0)&&(r.name=t.name||t.rawName||r.name),t.brand!==void 0&&(r.brand=t.brand||r.brand),t.range!==void 0&&(r.range=t.range||r.range,r.hue=r.range==="atelier"?45:r.range==="expressions"?215:165),t.category!==void 0&&(r.category=t.category||r.category),t.sellPriceBdt!==void 0||t.price!==void 0||t.startingPrice!==void 0){const s=Number(t.sellPriceBdt??t.price??t.startingPrice??r.price);Number.isFinite(s)&&(r.price=s)}if(t.startingPrice!==void 0||t.sellPriceBdt!==void 0||t.price!==void 0){const s=Number(t.startingPrice??t.sellPriceBdt??t.price??r.startingPrice);Number.isFinite(s)&&(r.startingPrice=s)}return t.stock!==void 0&&t.stock!==null&&Number.isFinite(Number(t.stock))&&(r.stock=Number(t.stock)),t.reorderAt!==void 0&&t.reorderAt!==null&&Number.isFinite(Number(t.reorderAt))&&(r.reorderAt=Number(t.reorderAt)),t.sold30!==void 0&&t.sold30!==null&&Number.isFinite(Number(t.sold30))&&(r.sold30=Number(t.sold30)),t.reviews!==void 0&&t.reviews!==null&&Number.isFinite(Number(t.reviews))&&(r.reviews=Number(t.reviews)),t.rating!==void 0&&t.rating!==null&&Number.isFinite(Number(t.rating))&&(r.rating=Number(t.rating)),t.concentration!==void 0&&(r.concentration=t.concentration||r.concentration),(t.size!==void 0||t.bottleSizeMl!==void 0)&&(r.size=t.size||(t.bottleSizeMl?`${t.bottleSizeMl}ml`:r.size)),(t.description!==void 0||t.desc!==void 0)&&(r.description=t.description??t.desc??r.description),t.status!==void 0&&(r.status=t.status||r.status),r}function Z(){const e=N();if(e&&e.$){e.$.products=f,K=!0;try{e.notifyStore("products")}finally{K=!1}}}function T(e){f=e,M=!0,j(),Z(),F()}function se(e,t){if(!t||t.stock===void 0||t.stock===null)return!1;const r=Number(t.stock);if(!Number.isFinite(r)||f.length===0)return!1;let s=x(t.id);if(s<0&&e&&(s=x(e.id)),s<0&&e&&(s=x(e.sku)),s<0)return!1;const a=f.slice(),i={...a[s],stock:r};return a[s]=i,e&&(e.stock=r),T(a),!0}function ae(e){if(!e||!e.product||!e.product.id||f.length===0)return!1;const t=B(e.product);if(t.status==="archived")return!1;let r=x(t.id);r<0&&t.sku&&(r=x(t.sku));const s=f.slice();return r>=0?s[r]=t:s.push(t),T(s),!0}function ie(e,t){if(!t||!t.product||!t.product.id&&!t.product.sku||f.length===0)return!1;let r=x(t.product.id);if(r<0&&t.product.sku&&(r=x(t.product.sku)),r<0&&e&&(r=x(e.id)),r<0&&e&&(r=x(e.sku)),r<0)return!1;if(t.product.status==="archived"){const i=f.slice();return i.splice(r,1),T(i),!0}const s=re(f[r],t.product);e&&Object.assign(e,s);const a=f.slice();return a[r]=s,T(a),!0}function ne(e,t){if(!t||!t.product||t.product.status!=="archived"||!t.product.id&&!t.product.sku||f.length===0)return!1;const r=new Set([t.product.id,t.product.sku,e?.id,e?.sku].filter(a=>a!=null&&a!=="").map(a=>String(a).toLowerCase()));if(!r.size)return!1;const s=f.filter(a=>{if(!a)return!1;const i=a.id!=null?String(a.id).toLowerCase():"",d=a.sku!=null?String(a.sku).toLowerCase():"";return!r.has(i)&&!r.has(d)});return s.length===f.length?!1:(T(s),!0)}function B(e){return{id:e.id,sku:e.sku||e.id,name:e.name||e.rawName||e.id,brand:e.brand||"Nefertum Atelier",range:e.range||"curated",category:e.category||(e.range==="atelier"?"Atelier":e.range==="expressions"?"Expressions":"Curated"),price:Number(e.sellPriceBdt??e.price??e.startingPrice??0),startingPrice:Number(e.startingPrice??e.sellPriceBdt??e.price??0),stock:Number(e.stock??0),reorderAt:Number(e.reorderAt??5),sold30:Number(e.sold30??0),reviews:Number(e.reviews??0),rating:Number(e.rating??0),concentration:e.concentration||"Extrait de Parfum",size:e.size||(e.bottleSizeMl?`${e.bottleSizeMl}ml`:"50ML"),description:e.description||e.desc||"",status:e.status||"active",hue:e.range==="atelier"?45:e.range==="expressions"?215:165}}async function q(){if(window.__adminAuthenticated)try{const e=await fetch("/api/products?slim=1");if(!e.ok)return;const t=await e.json();Array.isArray(t.products)&&(f=t.products.map(B),M=!0,j(),Z(),F())}catch{}}function U(){if(f.length>0)return f;const e=N();return e&&Array.isArray(e.$.products)?e.$.products.map(B):[]}function de(){const e=N();if(!e||window.__adminRole!=="admin")return;const{openModal:t,toast:r}=e,s=t({title:"Add New Fragrance SKU",body:`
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
    `});s.el.querySelector("#prd-add-form")?.addEventListener("submit",async a=>{a.preventDefault();const i=s.el.querySelector("#prd-new-err"),d={id:s.el.querySelector("#prd-new-id").value.trim(),range:s.el.querySelector("#prd-new-range").value,name:s.el.querySelector("#prd-new-name").value.trim(),brand:s.el.querySelector("#prd-new-brand").value.trim()||"Nefertum Atelier",sellPriceBdt:Number(s.el.querySelector("#prd-new-price").value),stock:Number(s.el.querySelector("#prd-new-stock").value||0),reorderAt:Number(s.el.querySelector("#prd-new-reorder").value||5)};if(!Number.isFinite(d.sellPriceBdt)||Math.round(d.sellPriceBdt)<1){i.textContent="Enter a sell price of at least \u09F31.",i.hidden=!1;return}try{const v=await fetch("/api/products",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),l=await v.json().catch(()=>({}));if(!v.ok){i.textContent=l.error||"Unable to create product.",i.hidden=!1;return}r(`Created SKU ${l?.product?.id||d.id}.`,{ico:"check"}),s.close(),ae(l)||await q()}catch{i.textContent="Network error creating SKU.",i.hidden=!1}})}function W(e){const t=N();if(!t||!e)return;const{escapeHtml:r,formatBDT:s,formatNum:a,openSheet:i,confirmDialog:d,toast:v,thumb:l,iconSvg:o}=t,g=window.__adminRole==="admin",p=i({title:e.name,wide:!0,body:`
      <div class="prd-sh">
        <div class="prd-sh__hero">
          ${l(e.name,e.hue,56)}
          <div class="prd-sh__id">
            <span class="mono">${r(e.sku)} \xB7 ${r(e.category)}</span>
            <div class="prd-sh__meta">
              <span>${r(e.brand)}</span>
              <span>${r(e.concentration)}</span>
              <span>${r(e.size)}</span>
            </div>
          </div>
        </div>

        <div class="prd-sh__money">
          <div class="prd-tile">
            <span class="label">Selling Price</span>
            <div class="prd-tile__v">${s(e.price)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">30d Units Sold</span>
            <div class="prd-tile__v">${a(e.sold30)}</div>
          </div>
          <div class="prd-tile">
            <span class="label">Patron Reviews</span>
            <div class="prd-tile__v">${a(e.reviews)} (${e.rating?e.rating.toFixed(1):"\u2014"}\u2605)</div>
          </div>
        </div>

        <div class="prd-sh__block">
          <div class="prd-sh__bhead">
            <h3>Inventory Stock</h3>
            <span class="prd-sh__total">Reorder at <b>${a(e.reorderAt)}</b></span>
          </div>
          <div class="prd-sh__stock">
            <div>
              <b class="prd-sh__big" id="prd-sh-stock-val">${a(e.stock)}</b>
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

        ${g?`
        <form class="prd-sh__block prd-form" id="prd-edit-form">
          <div class="prd-sh__bhead prd-form__wide">
            <h3>Catalog Details (Admin)</h3>
          </div>
          <label class="field prd-form__wide">
            <span class="label">Display Name</span>
            <input class="input" id="prd-edit-name" value="${r(e.name)}" required />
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
    `}),y=p.el.querySelector("#prd-stock-input");p.el.querySelector("#prd-stock-dec")?.addEventListener("click",()=>{y.value=String(Math.max(0,Number(y.value||0)-1))}),p.el.querySelector("#prd-stock-inc")?.addEventListener("click",()=>{y.value=String(Math.max(0,Number(y.value||0)+1))}),p.el.querySelector("#prd-save-stock")?.addEventListener("click",async()=>{const k=Number(y.value);if(!Number.isFinite(k)||k<0){v("Enter a non-negative stock quantity.",{ico:"alert"});return}const h=await fetch(`/api/products/${encodeURIComponent(e.id)}/stock`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({stock:Math.round(k)})}),b=await h.json().catch(()=>({}));if(!h.ok){v(b.error||"Failed to update stock",{ico:"alert"});return}p.el.querySelector("#prd-sh-stock-val").textContent=a(b.stock),y.value=String(b.stock),v(`Stock for ${e.sku} set to ${b.stock}.`,{ico:"check"}),se(e,b)||await q()}),p.el.querySelector("#prd-edit-form")?.addEventListener("submit",async k=>{k.preventDefault();const h={name:p.el.querySelector("#prd-edit-name").value.trim(),sellPriceBdt:Number(p.el.querySelector("#prd-edit-price").value),reorderAt:Number(p.el.querySelector("#prd-edit-reorder").value||5)};if(!Number.isFinite(h.sellPriceBdt)||Math.round(h.sellPriceBdt)<1){v("Enter a sell price of at least \u09F31.",{ico:"alert"});return}const b=await fetch(`/api/products/${encodeURIComponent(e.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(h)}),L=await b.json().catch(()=>({}));if(!b.ok){v(L.error||"Failed to save product",{ico:"alert"});return}v(`Updated ${e.sku}.`,{ico:"check"}),p.close(),ie(e,L)||await q()}),p.el.querySelector("#prd-archive-btn")?.addEventListener("click",async()=>{if(!await d("Archive SKU?",`Archive ${e.name} (${e.sku})? It will no longer appear in active catalog or checkout.`,"Archive",!0))return;const h=await fetch(`/api/products/${encodeURIComponent(e.id)}`,{method:"DELETE"}),b=await h.json().catch(()=>({}));h.ok?(v(`Archived ${e.sku}.`,{ico:"check"}),p.close(),ne(e,b)||await q()):v(b.error||"Failed to archive product",{ico:"alert"})})}function le(e){if(!M&&I.total===e.length)return I;let t=0,r=0,s=0;for(let a=0;a<e.length;a++){const i=e[a],d=Number(i.stock)||0;d>0?(s+=d,d<=i.reorderAt&&t++):r++}return I={total:e.length,totalUnits:s,lowCount:t,outCount:r},M=!1,I}function ce(e,t){const r=le(e),{formatNum:s}=t,a=(i,d)=>{const v=u.querySelector(`[data-prd-stat="${i}"]`);if(v){const l=s(d);v.textContent!==l&&(v.textContent=l)}};a("total",r.total),a("units",r.totalUnits),a("low",r.lowCount),a("out",r.outCount)}function oe(e){const t=window.__adminRole==="admin";if(z===t)return;z=t;const r=u.querySelector("[data-prd-add-slot]");r&&(r.innerHTML=t?`<button class="btn btn--sm btn--primary" type="button" data-prd-add>${e.iconSvg("plus")}Add Product</button>`:"")}function Q(e){if(!e)return;const t=S.get(e)||S.get(String(e).toLowerCase())||U().find(r=>r.id===e);t&&W(t)}function w(){C&&(clearTimeout(C),C=null)}function V(e){if(J===u&&u.querySelector("[data-prd-results]"))return;J=u,z=null;const{escapeHtml:t,iconSvg:r}=e;u.innerHTML=`
    <div class="statbar">
      <article class="card prd-stat">
        <div class="stat__label">Active SKUs</div>
        <div class="stat__val" data-prd-stat="total">0</div>
        <div class="stat__meta">Synced with /api/products</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Total Stock Units</div>
        <div class="stat__val" data-prd-stat="units">0</div>
        <div class="stat__meta">Persistent vault inventory</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Low Stock</div>
        <div class="stat__val" data-prd-stat="low">0</div>
        <div class="stat__meta">At or below reorder threshold</div>
      </article>
      <article class="card prd-stat">
        <div class="stat__label">Out of Stock</div>
        <div class="stat__val" data-prd-stat="out">0</div>
        <div class="stat__meta">Requires replenishment</div>
      </article>
    </div>

    <div class="prd-bar">
      <div class="toolbar">
        <div class="input-icon prd-search">
          ${r("search")}
          <input class="input" type="search" value="${t($)}" placeholder="Search fragrance, SKU, brand\u2026" data-q aria-label="Search products" />
        </div>
        <span class="prd-count card__sub" data-prd-count></span>
        <div class="toolbar__end">
          <div class="prd-sort">
            <select class="select" data-prd-sort aria-label="Sort products">
              <option value="default">Default order</option>
              <option value="stock-asc">Stock: Low to High</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="name">Name A\u2013Z</option>
            </select>
          </div>
          <div class="seg prd-view" role="group" aria-label="Layout">
            <button type="button" data-view-mode="table" aria-pressed="${E==="table"}">Table</button>
            <button type="button" data-view-mode="grid" aria-pressed="${E==="grid"}">Grid</button>
          </div>
          <span data-prd-add-slot style="display:contents"></span>
        </div>
      </div>

      <div class="toolbar prd-filters">
        <div class="chips">
          ${[["all","All"],["curated","Curated"],["expressions","Expressions"],["atelier","Atelier"],["low","Low stock"],["out","Out of stock"]].map(([i,d])=>`<button type="button" class="chip" data-rf="${i}" aria-pressed="${A===i}">${d}</button>`).join("")}
        </div>
        <div class="toolbar__end" style="gap:6px">
          <button type="button" class="btn btn--sm" data-page-prev>Prev</button>
          <span class="card__sub" data-page-info>Page 1 / 1</span>
          <button type="button" class="btn btn--sm" data-page-next>Next</button>
        </div>
      </div>
    </div>

    <div data-prd-results></div>
  `;const s=u.querySelector("[data-q]");s?.addEventListener("input",()=>{$=s.value,m=0,w(),$.trim()===""?_():C=setTimeout(()=>{C=null,_()},ee)}),s?.addEventListener("search",()=>{(s.value!==$||s.value.trim()==="")&&($=s.value,m=0,w(),_())}),s?.addEventListener("keydown",i=>{i.key==="Enter"&&($=s.value,m=0,w(),_())}),u.querySelector("[data-prd-sort]")?.addEventListener("change",i=>{P=i.target.value,m=0,w(),_()}),u.querySelectorAll("[data-view-mode]").forEach(i=>{i.addEventListener("click",()=>{E=i.dataset.viewMode||"table",w(),_()})}),u.querySelectorAll("[data-rf]").forEach(i=>{i.addEventListener("click",()=>{A=i.dataset.rf||"all",m=0,w(),_()})}),u.querySelector("[data-page-prev]")?.addEventListener("click",()=>{m>0&&(m-=1,w(),_())}),u.querySelector("[data-page-next]")?.addEventListener("click",()=>{m+=1,w(),_()}),u.querySelector("[data-prd-add-slot]")?.addEventListener("click",i=>{i.target.closest?.("[data-prd-add]")&&de()});const a=u.querySelector("[data-prd-results]");a?.addEventListener("click",i=>{const d=i.target.closest?.("[data-pid]");d&&Q(d.dataset.pid)}),a?.addEventListener("keydown",i=>{if(i.key==="Enter"||i.key===" "){const d=i.target.closest?.("[data-pid]");d&&(i.preventDefault(),Q(d.dataset.pid))}})}function ue(e,t){const{escapeHtml:r,formatBDT:s,formatNum:a,pillHtml:i,getStockState:d,thumb:v}=t;return e.map(l=>{const o=d(l),g=o==="out"?i("Out","coral"):o==="low"?i("Low","amber"):i("In stock","mint"),p=Math.min(100,Math.round(l.stock/Math.max(1,l.reorderAt*4)*100));return`<tr data-pid="${r(l.id)}" role="button" tabindex="0" aria-label="Edit ${r(l.name)} (${r(l.sku)})">
      <td><div class="cell-main">${v(l.name,l.hue,36)}<div><b>${r(l.name)}</b><small class="mono">${r(l.sku)} \xB7 ${r(l.brand)}</small></div></div></td>
      <td>${r(l.category)}</td>
      <td class="num"><b>${s(l.price)}</b></td>
      <td class="num"><div class="prd-tstock"><b>${a(l.stock)}</b><div class="meter prd-meter prd-meter--sm" data-state="${o}"><div class="meter__fill" style="width:${p}%"></div></div></div></td>
      <td class="num">${a(l.sold30)}</td>
      <td><div class="prd-tpills">${g}</div></td>
    </tr>`}).join("")}function pe(e,t){const{escapeHtml:r,formatBDT:s,formatNum:a,iconSvg:i,pillHtml:d,getStockState:v,thumb:l}=t;return e.map(o=>{const g=v(o),p=g==="out"?d("Out of stock","coral"):g==="low"?d("Low stock","amber"):d("In stock","mint"),y=Math.min(100,Math.round(o.stock/Math.max(1,o.reorderAt*4)*100));return`<article class="prd-card" data-pid="${r(o.id)}">
      <div class="prd-card__in" role="button" tabindex="0" aria-label="Edit ${r(o.name)} (${r(o.sku)})">
        <div class="prd-card__top">
          ${l(o.name,o.hue,44)}
          <div class="prd-card__pills">${p}</div>
        </div>
        <div class="prd-card__name">
          <b>${r(o.name)}</b>
          <span class="mono">${r(o.sku)} \xB7 ${r(o.category)}</span>
        </div>
        <div class="prd-card__price">
          <b>${s(o.price)}</b>
          <span>${r(o.size)}</span>
        </div>
        <div class="prd-card__stock">
          <div class="prd-card__stockrow"><span>Stock</span><b>${a(o.stock)}</b></div>
          <div class="meter prd-meter" data-state="${g}"><div class="meter__fill" style="width:${y}%"></div></div>
        </div>
        <div class="prd-card__foot">
          <span>30d sold: <b>${a(o.sold30)}</b></span>
          <span class="prd-rating">${i("star")}<b>${o.rating?o.rating.toFixed(1):"\u2014"}</b> <small>(${a(o.reviews)})</small></span>
        </div>
      </div>
    </article>`}).join("")}function _(){if(!u)return;const e=N();if(!e)return;V(e);const{formatNum:t,emptyState:r}=e,s=u.querySelector("[data-prd-results]");if(!s)return;const a=document.activeElement,i=s.contains(a),d=i&&a.closest?.("[data-pid]")?.dataset?.pid||"",v=!!(i&&a.classList?.contains("prd-card__in")),l=U(),o=$.trim().toLowerCase(),g=A==="curated"||A==="expressions"||A==="atelier";let p=[];for(let n=0;n<l.length;n++){const c=l[n];A==="low"&&!(c.stock>0&&c.stock<=c.reorderAt)||A==="out"&&c.stock>0||g&&c.range!==A||o&&!te(c).includes(o)||p.push(c)}P==="stock-asc"?p.sort((n,c)=>n.stock-c.stock):P==="price-asc"?p.sort((n,c)=>n.price-c.price):P==="price-desc"?p.sort((n,c)=>c.price-n.price):P==="name"&&p.sort((n,c)=>n.name.localeCompare(c.name));const y=Math.max(1,Math.ceil(p.length/D));m>=y&&(m=0);const k=p.slice(m*D,(m+1)*D),h=u.querySelector("[data-prd-count]");if(h){const n=`${t(p.length)} of ${t(l.length)} SKUs`;h.textContent!==n&&(h.textContent=n)}const b=u.querySelector("[data-prd-sort]");b&&b.value!==P&&(b.value=P),u.querySelectorAll("[data-view-mode]").forEach(n=>{const c=String(E===(n.dataset.viewMode||"table"));n.getAttribute("aria-pressed")!==c&&n.setAttribute("aria-pressed",c)}),u.querySelectorAll("[data-rf]").forEach(n=>{const c=String(A===(n.dataset.rf||"all"));n.getAttribute("aria-pressed")!==c&&n.setAttribute("aria-pressed",c)});const L=u.querySelector("[data-page-prev]");L&&(L.disabled=m<=0);const R=u.querySelector("[data-page-next]");R&&(R.disabled=m>=y-1);const H=u.querySelector("[data-page-info]");if(H){const n=`Page ${m+1} / ${y}`;H.textContent!==n&&(H.textContent=n)}if(!k.length){s.dataset.prdEmpty!=="1"&&(s.innerHTML=r("No matching fragrances","Try clearing filters or searching another SKU.","box"),s.dataset.prdEmpty="1");return}if(s.dataset.prdEmpty="0",E==="grid"){const n=pe(k,e),c=s.querySelector(".prd-grid");c?c.innerHTML=n:s.innerHTML=`<div class="prd-grid">${n}</div>`}else{const n=ue(k,e),c=s.querySelector("table.prd-table tbody");c?c.innerHTML=n:s.innerHTML=`<div class="card prd-tablecard"><div class="table-wrap"><table class="table prd-table">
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
        <tbody>${n}</tbody>
      </table></div></div>`}if(d){const n=Array.from(s.querySelectorAll("[data-pid]")).find(X=>X.dataset.pid===d);(v?n?.querySelector(".prd-card__in"):n)?.focus?.()}}function F(){if(!u)return;const e=N();if(!e)return;w(),V(e),oe(e);const t=u.querySelector("[data-q]");t&&document.activeElement!==t&&t.value!==$&&(t.value=$),ce(U(),e),_()}const fe={title:"Products",mount(e){u=e;const t=N();t&&Y.push(t.subscribeStore("products",()=>{K||(Array.isArray(t.$.products)&&t.$.products.length&&(f=t.$.products.map(B),M=!0,j()),F())})),G=()=>q(),window.addEventListener("nefertum:admin-auth",G)},enter({params:e}){F(),q().then(()=>{if(e&&e[0]){const t=U().find(r=>r.id===e[0]||r.sku===e[0]);t&&W(t)}})},leave(){w()}};export{fe as page};
