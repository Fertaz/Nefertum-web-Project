const O=()=>window.__nefertumAdminApi;let y=null,w="30D",A="all",l=null,T=null;function C(){return window.__adminAuthenticated&&window.__adminRole==="admin"}async function k(){if(C())try{const t=await fetch(`/api/analytics?range=${encodeURIComponent(w)}&channel=${encodeURIComponent(A)}`);if(!t.ok)return;l=await t.json(),D()}catch{}}function M(t,o){const{escapeHtml:c,formatBDT:v}=o;if(!t||t.length===0)return`<div class="empty" style="padding:48px 16px">${o.iconSvg("chart")}<b>No orders in this window</b><span>Total revenue is ${v(0)}. Orders placed in this range will plot automatically.</span></div>`;const p=680,u=240,s=56,$=16,n=18,N=28,_=p-s-$,r=u-n-N,b=Math.max(100,...t.map(e=>Number(e.revenue)||0)),x=t.length>1?_/(t.length-1):0,d=t.map((e,h)=>{const a=t.length===1?s+_/2:s+h*x,i=n+r-(Number(e.revenue)||0)/b*r;return{x:Number(a.toFixed(1)),y:Number(i.toFixed(1)),date:e.date,revenue:Number(e.revenue)||0}}),f=d.map((e,h)=>`${h===0?"M":"L"} ${e.x} ${e.y}`).join(" "),g=d.length>1?`${f} L ${d[d.length-1].x} ${n+r} L ${d[0].x} ${n+r} Z`:"";return`<svg class="an-chart__svg" viewBox="0 0 ${p} ${u}" preserveAspectRatio="none" role="img" aria-label="Revenue trend chart">
    <defs>
      <linearGradient id="an-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" class="an-grad-a"/>
        <stop offset="100%" class="an-grad-b"/>
      </linearGradient>
    </defs>
    <g class="an-gridlines">
      <line x1="${s}" y1="${n}" x2="${p-$}" y2="${n}"/>
      <text x="${s-8}" y="${n+4}" text-anchor="end">${c(o.formatCompactBDT(b))}</text>
      <line x1="${s}" y1="${n+r/2}" x2="${p-$}" y2="${n+r/2}"/>
      <text x="${s-8}" y="${n+r/2+4}" text-anchor="end">${c(o.formatCompactBDT(b/2))}</text>
      <line x1="${s}" y1="${n+r}" x2="${p-$}" y2="${n+r}"/>
      <text x="${s-8}" y="${n+r+4}" text-anchor="end">\u09F30</text>
    </g>
    ${g?`<path class="an-area" d="${g}"/>`:""}
    <path class="an-line" d="${f}"/>
    ${d.map(e=>`<circle class="an-dot" cx="${e.x}" cy="${e.y}" r="4"><title>${c(e.date)}: ${v(e.revenue)}</title></circle>`).join("")}
    <g class="an-xlabels">
      ${d.filter((e,h)=>d.length<=8||h%Math.ceil(d.length/6)===0||h===d.length-1).map(e=>`<text x="${e.x}" y="${u-6}" text-anchor="middle">${c(String(e.date||"").slice(-5))}</text>`).join("")}
    </g>
  </svg>`}function D(){if(!y)return;const t=O();if(!t)return;const{escapeHtml:o,formatBDT:c,formatNum:v,iconSvg:p}=t;if(window.__adminAuthenticated&&window.__adminRole==="worker"){y.innerHTML=`<div class="card"><div class="empty">${p("alert")}<b>Analytics Restricted</b><span>Only Administrators can access revenue and channel analytics.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;return}const u=Number(l?.totalRevenue??0)||0,s=Number(l?.totalOrders??0)||0,$=s>0?Math.round(Number(l?.aov??u/s)||0):0,n=Number(l?.cancelledOrders??0)||0,N=Array.isArray(l?.series)?l.series:[],_=Array.isArray(l?.channels)?l.channels:[],r=Array.isArray(l?.topProducts)?l.topProducts:[],b=Array.isArray(l?.weekdayHistogram)&&l.weekdayHistogram.length===7?l.weekdayHistogram:[0,0,0,0,0,0,0],x=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],d=Math.max(1,...b),f=Math.max(1,...r.map(a=>Number(a.revenue)||0)),g=_.reduce((a,i)=>a+(Number(i.revenue)||0),0),e=_.length?`<div class="an-split__rows">${_.map((a,i)=>{const m=Number(a.revenue)||0,R=g>0?Math.round(m/g*100):0;return`<div class="an-split__row">
          <span class="an-split__key" style="background:var(--c${i%5+1})"></span>
          <div class="an-split__txt">
            <b>${o(String(a.channel||"cod").toUpperCase())}</b>
            <small>${v(a.orders||0)} orders \xB7 ${R}% share</small>
          </div>
          <div class="an-split__fig"><b>${c(m)}</b></div>
        </div>`}).join("")}</div>`:'<div class="an-split__note">No orders recorded yet. Payment channel shares (COD, bKash, Nagad) appear once orders are placed.</div>',h=r.length?`<div class="table-wrap"><table class="table an-ptable">
        <thead><tr><th>#</th><th>Fragrance</th><th class="num">Units</th><th class="num">Revenue (\u09F3)</th><th class="an-ptable__bar">Share</th></tr></thead>
        <tbody>${r.map((a,i)=>{const m=Number(a.revenue)||0,R=Math.round(m/f*100);return`<tr>
            <td class="an-rank">${i+1}</td>
            <td><a class="an-plink" href="#/products/${encodeURIComponent(a.id)}"><b>${o(a.name||a.id)}</b></a></td>
            <td class="num">${v(a.units||0)}</td>
            <td class="num"><b>${c(m)}</b></td>
            <td class="an-ptable__bar"><span class="an-pbar"><span class="an-pbar__fill" style="width:${R}%"></span></span></td>
          </tr>`}).join("")}</tbody>
      </table></div>`:`<div class="empty">${p("box")}<b>No fragrance sales yet</b><span>Top-performing SKUs appear here once orders are recorded.</span></div>`;y.innerHTML=`
    <div class="an">
      <div class="toolbar an-toolbar">
        <div class="seg" role="tablist" aria-label="Analytics range" data-an-range>
          ${["7D","30D","90D","12M"].map(a=>`<button type="button" data-value="${a}" aria-selected="${a===w}">${a}</button>`).join("")}
        </div>
        <div class="toolbar__end">
          <div class="seg" role="tablist" aria-label="Channel filter" data-an-channel>
            ${[["all","All"],["online","Online"],["cod","COD"],["bkash","bKash"],["nagad","Nagad"]].map(([a,i])=>`<button type="button" data-value="${a}" aria-selected="${a===A}">${i}</button>`).join("")}
          </div>
        </div>
      </div>

      <div class="statbar an-kpis">
        <article class="card an-kpi">
          <div class="stat__label">Total Revenue</div>
          <div class="stat__val">${c(u)}</div>
          <div class="stat__meta"><span>Window: ${o(w)}</span></div>
        </article>
        <article class="card an-kpi">
          <div class="stat__label">Active Orders</div>
          <div class="stat__val">${v(s)}</div>
          <div class="stat__meta"><span>Channel: ${o(A.toUpperCase())}</span></div>
        </article>
        <article class="card an-kpi">
          <div class="stat__label">Average Order Value</div>
          <div class="stat__val">${c($)}</div>
          <div class="stat__meta"><span>BDT per order</span></div>
        </article>
        <article class="card an-kpi">
          <div class="stat__label">Cancelled Orders</div>
          <div class="stat__val">${v(n)}</div>
          <div class="stat__meta"><span>Excluded from revenue</span></div>
        </article>
      </div>

      <div class="an-grid">
        <article class="card an-main">
          <div class="an-main__head">
            <div class="an-main__fig">
              <div class="card__title">Revenue Over Time</div>
              <div class="an-main__total"><b>${c(u)}</b></div>
            </div>
            <ul class="an-legend"><li><span class="an-sw"></span>BDT Revenue</li></ul>
          </div>
          <div class="an-chart">${M(N,t)}</div>
        </article>

        <article class="card an-split">
          <header class="card__head"><h2 class="card__title">Payment Split</h2></header>
          ${e}
        </article>

        <article class="card an-products">
          <header class="card__head"><h2 class="card__title">Top Fragrances</h2></header>
          ${h}
        </article>

        <article class="card an-week">
          <header class="card__head"><h2 class="card__title">Weekly Order Rhythm</h2></header>
          <div class="an-week__cap"><b>Dhaka Time (UTC+6)</b><span>${v(s)} active orders</span></div>
          <div class="an-bars">
            ${b.map((a,i)=>{const m=a>0?Math.max(8,Math.round(a/d*100)):3;return`<div class="an-bar ${a>0?"is-on":""}" title="${x[i]}: ${a} orders"><span class="an-bar__fill" style="height:${m}%"></span></div>`}).join("")}
          </div>
          <div class="an-bars__x">${x.map(a=>`<span>${a}</span>`).join("")}</div>
        </article>
      </div>
    </div>
  `,y.querySelectorAll("[data-an-range] button").forEach(a=>{a.addEventListener("click",()=>{w=a.dataset.value||"30D",k()})}),y.querySelectorAll("[data-an-channel] button").forEach(a=>{a.addEventListener("click",()=>{A=a.dataset.value||"all",k()})})}const S={title:"Analytics",mount(t){y=t,T=()=>k(),window.addEventListener("nefertum:admin-auth",T)},enter(){D(),k()},leave(){}};export{S as page};
