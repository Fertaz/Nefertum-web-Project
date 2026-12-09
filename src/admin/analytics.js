// Nefertum Admin — Analytics (API-backed, zero PRNG, 0-order safe)
const api = () => window.__nefertumAdminApi;

let root = null;
let range = '30D';
let channel = 'all';
let data = null;
let onAuthBound = null;

function isAdmin() {
  return window.__adminAuthenticated && window.__adminRole === 'admin';
}

async function fetchAnalytics() {
  if (!isAdmin()) return;
  try {
    const res = await fetch(`/api/analytics?range=${encodeURIComponent(range)}&channel=${encodeURIComponent(channel)}`);
    if (!res.ok) return;
    data = await res.json();
    render();
  } catch (_) {}
}

function buildLineSvg(series, A) {
  const { escapeHtml, formatBDT } = A;
  if (!series || series.length === 0) {
    return `<div class="empty" style="padding:48px 16px">${A.iconSvg('chart')}<b>No orders in this window</b><span>Total revenue is ${formatBDT(0)}. Orders placed in this range will plot automatically.</span></div>`;
  }
  const w = 680;
  const h = 240;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(100, ...series.map(s => Number(s.revenue) || 0));
  const stepX = series.length > 1 ? plotW / (series.length - 1) : 0;

  const pts = series.map((s, idx) => {
    const x = series.length === 1 ? padL + plotW / 2 : padL + idx * stepX;
    const y = padT + plotH - ((Number(s.revenue) || 0) / maxVal) * plotH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), date: s.date, revenue: Number(s.revenue) || 0 };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = pts.length > 1
    ? `${linePath} L ${pts[pts.length - 1].x} ${padT + plotH} L ${pts[0].x} ${padT + plotH} Z`
    : '';

  return `<svg class="an-chart__svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Revenue trend chart">
    <defs>
      <linearGradient id="an-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" class="an-grad-a"/>
        <stop offset="100%" class="an-grad-b"/>
      </linearGradient>
    </defs>
    <g class="an-gridlines">
      <line x1="${padL}" y1="${padT}" x2="${w - padR}" y2="${padT}"/>
      <text x="${padL - 8}" y="${padT + 4}" text-anchor="end">${escapeHtml(A.formatCompactBDT(maxVal))}</text>
      <line x1="${padL}" y1="${padT + plotH / 2}" x2="${w - padR}" y2="${padT + plotH / 2}"/>
      <text x="${padL - 8}" y="${padT + plotH / 2 + 4}" text-anchor="end">${escapeHtml(A.formatCompactBDT(maxVal / 2))}</text>
      <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}"/>
      <text x="${padL - 8}" y="${padT + plotH + 4}" text-anchor="end">৳0</text>
    </g>
    ${areaPath ? `<path class="an-area" d="${areaPath}"/>` : ''}
    <path class="an-line" d="${linePath}"/>
    ${pts.map(p => `<circle class="an-dot" cx="${p.x}" cy="${p.y}" r="4"><title>${escapeHtml(p.date)}: ${formatBDT(p.revenue)}</title></circle>`).join('')}
    <g class="an-xlabels">
      ${pts.filter((_, i) => pts.length <= 8 || i % Math.ceil(pts.length / 6) === 0 || i === pts.length - 1).map(p =>
        `<text x="${p.x}" y="${h - 6}" text-anchor="middle">${escapeHtml(String(p.date || '').slice(-5))}</text>`
      ).join('')}
    </g>
  </svg>`;
}

function render() {
  if (!root) return;
  const A = api();
  if (!A) return;
  const { escapeHtml, formatBDT, formatNum, iconSvg } = A;

  if (window.__adminAuthenticated && window.__adminRole === 'worker') {
    root.innerHTML = `<div class="card"><div class="empty">${iconSvg('alert')}<b>Analytics Restricted</b><span>Only Administrators can access revenue and channel analytics.</span><a class="btn btn--primary" href="#/orders">Go to Orders</a></div></div>`;
    return;
  }

  const totalRevenue = Number(data?.totalRevenue ?? 0) || 0;
  const totalOrders = Number(data?.totalOrders ?? 0) || 0;
  const aov = totalOrders > 0 ? Math.round(Number(data?.aov ?? (totalRevenue / totalOrders)) || 0) : 0;
  const cancelledOrders = Number(data?.cancelledOrders ?? 0) || 0;
  const series = Array.isArray(data?.series) ? data.series : [];
  const channels = Array.isArray(data?.channels) ? data.channels : [];
  const topProducts = Array.isArray(data?.topProducts) ? data.topProducts : [];
  const weekdayHist = Array.isArray(data?.weekdayHistogram) && data.weekdayHistogram.length === 7 ? data.weekdayHistogram : [0, 0, 0, 0, 0, 0, 0];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const maxDay = Math.max(1, ...weekdayHist);
  const maxProdRev = Math.max(1, ...topProducts.map(p => Number(p.revenue) || 0));

  const totalChanRev = channels.reduce((s, c) => s + (Number(c.revenue) || 0), 0);
  const channelsHtml = channels.length
    ? `<div class="an-split__rows">${channels.map((ch, idx) => {
        const rev = Number(ch.revenue) || 0;
        const pct = totalChanRev > 0 ? Math.round((rev / totalChanRev) * 100) : 0;
        return `<div class="an-split__row">
          <span class="an-split__key" style="background:var(--c${(idx % 5) + 1})"></span>
          <div class="an-split__txt">
            <b>${escapeHtml(String(ch.channel || 'cod').toUpperCase())}</b>
            <small>${formatNum(ch.orders || 0)} orders · ${pct}% share</small>
          </div>
          <div class="an-split__fig"><b>${formatBDT(rev)}</b></div>
        </div>`;
      }).join('')}</div>`
    : `<div class="an-split__note">No orders recorded yet. Payment channel shares (COD, bKash, Nagad) appear once orders are placed.</div>`;

  const topHtml = topProducts.length
    ? `<div class="table-wrap"><table class="table an-ptable">
        <thead><tr><th>#</th><th>Fragrance</th><th class="num">Units</th><th class="num">Revenue (৳)</th><th class="an-ptable__bar">Share</th></tr></thead>
        <tbody>${topProducts.map((p, idx) => {
          const rev = Number(p.revenue) || 0;
          const pct = Math.round((rev / maxProdRev) * 100);
          return `<tr>
            <td class="an-rank">${idx + 1}</td>
            <td><a class="an-plink" href="#/products/${encodeURIComponent(p.id)}"><b>${escapeHtml(p.name || p.id)}</b></a></td>
            <td class="num">${formatNum(p.units || 0)}</td>
            <td class="num"><b>${formatBDT(rev)}</b></td>
            <td class="an-ptable__bar"><span class="an-pbar"><span class="an-pbar__fill" style="width:${pct}%"></span></span></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`
    : `<div class="empty">${iconSvg('box')}<b>No fragrance sales yet</b><span>Top-performing SKUs appear here once orders are recorded.</span></div>`;

  root.innerHTML = `
    <div class="an">
      <div class="toolbar an-toolbar">
        <div class="seg" role="tablist" aria-label="Analytics range" data-an-range>
          ${['7D', '30D', '90D', '12M'].map(r => `<button type="button" data-value="${r}" aria-selected="${r === range}">${r}</button>`).join('')}
        </div>
        <div class="toolbar__end">
          <div class="seg" role="tablist" aria-label="Channel filter" data-an-channel>
            ${[
              ['all', 'All'],
              ['online', 'Online'],
              ['cod', 'COD'],
              ['bkash', 'bKash'],
              ['nagad', 'Nagad']
            ].map(([k, lbl]) => `<button type="button" data-value="${k}" aria-selected="${k === channel}">${lbl}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="statbar an-kpis">
        <article class="card an-kpi">
          <div class="stat__label">Total Revenue</div>
          <div class="stat__val">${formatBDT(totalRevenue)}</div>
          <div class="stat__meta"><span>Window: ${escapeHtml(range)}</span></div>
        </article>
        <article class="card an-kpi">
          <div class="stat__label">Active Orders</div>
          <div class="stat__val">${formatNum(totalOrders)}</div>
          <div class="stat__meta"><span>Channel: ${escapeHtml(channel.toUpperCase())}</span></div>
        </article>
        <article class="card an-kpi">
          <div class="stat__label">Average Order Value</div>
          <div class="stat__val">${formatBDT(aov)}</div>
          <div class="stat__meta"><span>BDT per order</span></div>
        </article>
        <article class="card an-kpi">
          <div class="stat__label">Cancelled Orders</div>
          <div class="stat__val">${formatNum(cancelledOrders)}</div>
          <div class="stat__meta"><span>Excluded from revenue</span></div>
        </article>
      </div>

      <div class="an-grid">
        <article class="card an-main">
          <div class="an-main__head">
            <div class="an-main__fig">
              <div class="card__title">Revenue Over Time</div>
              <div class="an-main__total"><b>${formatBDT(totalRevenue)}</b></div>
            </div>
            <ul class="an-legend"><li><span class="an-sw"></span>BDT Revenue</li></ul>
          </div>
          <div class="an-chart">${buildLineSvg(series, A)}</div>
        </article>

        <article class="card an-split">
          <header class="card__head"><h2 class="card__title">Payment Split</h2></header>
          ${channelsHtml}
        </article>

        <article class="card an-products">
          <header class="card__head"><h2 class="card__title">Top Fragrances</h2></header>
          ${topHtml}
        </article>

        <article class="card an-week">
          <header class="card__head"><h2 class="card__title">Weekly Order Rhythm</h2></header>
          <div class="an-week__cap"><b>Dhaka Time (UTC+6)</b><span>${formatNum(totalOrders)} active orders</span></div>
          <div class="an-bars">
            ${weekdayHist.map((cnt, i) => {
              const hPct = cnt > 0 ? Math.max(8, Math.round((cnt / maxDay) * 100)) : 3;
              return `<div class="an-bar ${cnt > 0 ? 'is-on' : ''}" title="${dayNames[i]}: ${cnt} orders"><span class="an-bar__fill" style="height:${hPct}%"></span></div>`;
            }).join('')}
          </div>
          <div class="an-bars__x">${dayNames.map(d => `<span>${d}</span>`).join('')}</div>
        </article>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-an-range] button').forEach(btn => {
    btn.addEventListener('click', () => {
      range = btn.dataset.value || '30D';
      fetchAnalytics();
    });
  });

  root.querySelectorAll('[data-an-channel] button').forEach(btn => {
    btn.addEventListener('click', () => {
      channel = btn.dataset.value || 'all';
      fetchAnalytics();
    });
  });
}

export const page = {
  title: 'Analytics',
  mount(el) {
    root = el;
    onAuthBound = () => fetchAnalytics();
    window.addEventListener('nefertum:admin-auth', onAuthBound);
  },
  enter() {
    render();
    fetchAnalytics();
  },
  leave() {}
};
