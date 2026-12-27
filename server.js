const http = require('http');
const fs = require('fs');
const path = require('path');
const db = require('./db.js');
const catalogService = require('./src/catalogService.js');
const { getFragranceStats } = require('./src/data/fragranceStats.js');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

const DEFAULT_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
};

const HTML_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://lh3.googleusercontent.com",
  "connect-src 'self' https://*.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.googleapis.com https://sheets.googleapis.com https://accounts.google.com https://*.firebaseapp.com https://sustained-casing-q5v9p.firebaseapp.com",
  "frame-src 'self' https://apis.google.com https://accounts.google.com https://*.firebaseapp.com https://sustained-casing-q5v9p.firebaseapp.com",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

function isHttpsRequest(req) {
  return Boolean(
    req && (
      req.socket?.encrypted ||
      String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() === 'https'
    )
  );
}

function getClientIp(req) {
  if (process.env.TRUST_PROXY === '1') {
    const xff = String(req?.headers?.['x-forwarded-for'] || '');
    const firstHop = xff.split(',').map(s => s.trim()).find(Boolean);
    if (firstHop) return firstHop;
  }
  return req?.socket?.remoteAddress || '127.0.0.1';
}

function getSecurityHeaders(req, { isHtml = false, noStore = false, noIndex = false } = {}) {
  const headers = {
    ...DEFAULT_SECURITY_HEADERS,
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  };
  if (isHttpsRequest(req)) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  if (isHtml) {
    headers['Content-Security-Policy'] = HTML_CSP;
  }
  if (noStore) {
    headers['Cache-Control'] = 'no-store';
  }
  if (noIndex) {
    headers['X-Robots-Tag'] = 'noindex, nofollow';
  }
  return headers;
}

function getValidatedHost(req) {
  const rawHost = req?.headers?.host;
  if (rawHost === undefined || rawHost === null || String(rawHost).trim() === '') {
    return { ok: true, host: 'localhost' };
  }
  const trimmed = String(rawHost).trim();
  if (!/^(\[[0-9a-fA-F:]+\]|[A-Za-z0-9.-]+)(?::\d{1,5})?$/.test(trimmed)) {
    return { ok: false, error: 'Invalid Host header' };
  }
  try {
    const parsed = new URL(`http://${trimmed}`);
    if (!parsed.hostname || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      return { ok: false, error: 'Invalid Host header' };
    }
    return { ok: true, host: trimmed };
  } catch (_) {
    return { ok: false, error: 'Invalid Host header' };
  }
}

function parseApiUrl(req, safeHost = 'localhost') {
  try {
    return new URL(req.url, `http://${safeHost}`);
  } catch (_) {
    const err = new Error('Malformed request URL');
    err.statusCode = 400;
    throw err;
  }
}

function decodeRouteParam(raw) {
  try {
    return decodeURIComponent(String(raw || ''));
  } catch (_) {
    const err = new Error('Malformed URL encoding in route parameter');
    err.statusCode = 400;
    throw err;
  }
}

function hasReservedProtoKeysDeep(val, depth = 0) {
  if (!val || typeof val !== 'object') return false;
  if (depth > 20) return true;
  if (Array.isArray(val)) {
    return val.some(item => hasReservedProtoKeysDeep(item, depth + 1));
  }
  for (const key of Object.getOwnPropertyNames(val)) {
    if (db.isReservedProtoKey(key)) return true;
    if (hasReservedProtoKeysDeep(val[key], depth + 1)) return true;
  }
  return false;
}

function getAllowedRequestProtocols(req) {
  if (req?.socket?.encrypted) {
    return new Set(['https:']);
  }
  if (
    process.env.TRUST_PROXY === '1' &&
    String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() === 'https'
  ) {
    return new Set(['https:', 'http:']);
  }
  return new Set(['http:']);
}

function normalizeSocketLocalHost(addr) {
  if (!addr) return '';
  let clean = String(addr).trim().toLowerCase();
  if (clean.startsWith('::ffff:')) clean = clean.slice(7);
  if (clean.includes(':') && !clean.startsWith('[')) clean = `[${clean}]`;
  return clean;
}

function getConfiguredAllowedHosts() {
  const set = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
  for (const raw of [process.env.ALLOWED_HOSTS, process.env.PUBLIC_HOST, process.env.HOST]) {
    for (const part of String(raw || '').split(',')) {
      const item = part.trim().toLowerCase();
      if (item) set.add(item);
    }
  }
  for (const rawOrigin of String(process.env.ALLOWED_ORIGINS || '').split(',')) {
    const entry = rawOrigin.trim();
    if (!entry) continue;
    try {
      const u = new URL(entry);
      if (u.host) set.add(u.host.toLowerCase());
      if (u.hostname) set.add(u.hostname.toLowerCase());
    } catch (_) {
      set.add(entry.toLowerCase());
    }
  }
  return set;
}

function isAllowedHost(rawHost, req = null) {
  if (!rawHost) return false;
  const hostStr = String(rawHost).trim().toLowerCase();
  if (!/^(\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::\d{1,5})?$/.test(hostStr)) return false;
  let parsed;
  try {
    parsed = new URL(`http://${hostStr}`);
  } catch (_) {
    return false;
  }
  const hostname = (parsed.hostname || '').toLowerCase();
  if (!hostname || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    return false;
  }

  const allowedHosts = getConfiguredAllowedHosts();
  const localAddr = normalizeSocketLocalHost(req?.socket?.localAddress);
  if (localAddr) allowedHosts.add(localAddr);

  const exactMatch = allowedHosts.has(hostStr);
  const hostOnlyMatch = allowedHosts.has(hostname);
  if (!exactMatch && !hostOnlyMatch) return false;

  if (parsed.port && !exactMatch && process.env.TRUST_PROXY !== '1') {
    const localPort = req?.socket?.localPort;
    if (!localPort || Number(parsed.port) !== Number(localPort)) {
      return false;
    }
  }
  return true;
}

function isAllowedOriginHeader(rawUrl, expectedHost, req = null) {
  if (!rawUrl) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (_) {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const allowedProtocols = getAllowedRequestProtocols(req);
  const allowedList = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  if (allowedList.length > 0) {
    for (const entry of allowedList) {
      if (/^https?:\/\//i.test(entry)) {
        try {
          const u = new URL(entry);
          if (u.origin === parsed.origin) return true;
        } catch (_) {}
      } else {
        try {
          const u = new URL(`http://${entry}`);
          if (
            !u.username &&
            !u.password &&
            u.pathname === '/' &&
            !u.search &&
            !u.hash &&
            u.host.toLowerCase() === parsed.host.toLowerCase() &&
            allowedProtocols.has(parsed.protocol)
          ) {
            return true;
          }
        } catch (_) {}
      }
    }
    return false;
  }
  return Boolean(
    expectedHost &&
    isAllowedHost(expectedHost, req) &&
    parsed.host.toLowerCase() === String(expectedHost).toLowerCase() &&
    allowedProtocols.has(parsed.protocol)
  );
}

function isCrossOriginMutationRejected(req) {
  const method = String(req.method || 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return false;

  const secFetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') return true;

  const host = req.headers.host;
  const origin = req.headers.origin;
  if (origin !== undefined) {
    return !isAllowedOriginHeader(String(origin).trim(), host, req);
  }

  const referer = req.headers.referer;
  if (referer !== undefined) {
    return !isAllowedOriginHeader(String(referer).trim(), host, req);
  }

  return false;
}

function buildSessionCookie(req, token, { clear = false } = {}) {
  const secureAttr = isHttpsRequest(req) ? '; Secure' : '';
  if (clear) {
    return `nefertum_session=; Path=/; HttpOnly; SameSite=Lax${secureAttr}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
  return `nefertum_session=${token}; Path=/; HttpOnly; SameSite=Lax${secureAttr}; Max-Age=604800`;
}

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const rateLimitBuckets = {
  login: new Map(),
  loginIp: new Map(),
  register: new Map(),
  orders: new Map(),
  orderTrack: new Map(),
  invoice: new Map(),
  chat: new Map(),
  reviews: new Map(),
  newsletter: new Map(),
  commissions: new Map()
};

function pruneExpiredRateLimits(map, now) {
  if (map.size > 100) {
    for (const [ip, record] of map) {
      if (now > record.resetAt) {
        map.delete(ip);
      }
    }
  }
}

function peekRateLimit(bucket, key, max, windowMs = RATE_LIMIT_WINDOW_MS) {
  const now = Date.now();
  pruneExpiredRateLimits(bucket, now);
  const record = bucket.get(key);
  if (!record || now > record.resetAt) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (record.count >= max) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function recordRateLimitHit(bucket, key, windowMs = RATE_LIMIT_WINDOW_MS) {
  const now = Date.now();
  pruneExpiredRateLimits(bucket, now);
  let record = bucket.get(key);
  if (!record || now > record.resetAt) {
    record = { count: 0, resetAt: now + windowMs };
  }
  record.count++;
  bucket.set(key, record);
}

function checkRateLimit(bucket, ip, max, windowMs = RATE_LIMIT_WINDOW_MS) {
  const now = Date.now();
  pruneExpiredRateLimits(bucket, now);
  let record = bucket.get(ip);
  if (!record || now > record.resetAt) {
    record = { count: 0, resetAt: now + windowMs };
  }
  if (record.count >= max) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }
  record.count++;
  bucket.set(ip, record);
  return { allowed: true, retryAfterSeconds: 0 };
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBdt(n) {
  return '৳' + Math.round(Number(n) || 0).toLocaleString('en-BD');
}

function renderInvoiceHtml(order) {
  const placedDate = order.placedAt
    ? new Date(order.placedAt).toLocaleString('en-BD', {
        timeZone: 'Asia/Dhaka', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      })
    : '—';
  const rawSub = order.rawSubtotal !== undefined
    ? order.rawSubtotal
    : (order.subtotal || 0) + (order.discount || 0);
  const comboDisc = order.comboDiscount !== undefined ? order.comboDiscount : ((order.discount || 0) - (order.couponDiscount || 0));
  const couponDisc = order.couponDiscount || 0;
  const paymentLabels = {
    cod: 'Cash on Delivery (COD)',
    bkash: 'bKash Digital Wallet',
    nagad: 'Nagad Digital Wallet'
  };
  const payLabel = paymentLabels[order.paymentMethod] || String(order.paymentMethod || 'COD').toUpperCase();
  const trxLine = order.paymentDetails && order.paymentDetails.trxId
    ? `<div class="meta-line"><span>Wallet TrxID:</span> <strong class="mono">${escapeHtml(order.paymentDetails.trxId)}</strong>${order.paymentDetails.senderPhone ? ` <span class="muted">(${escapeHtml(order.paymentDetails.senderPhone)})</span>` : ''}</div>`
    : '';
  const itemsRows = (order.items || []).map((item, idx) => {
    const lineTotal = (Number(item.price) || 0) * (Number(item.qty) || 1);
    const comboBadge = item.isCombo
      ? ` <span class="pill">${/3x/i.test(String(item.format || '')) || item.comboType === 'trio' ? 'Triptych' : 'Duet Pair'}</span>`
      : '';
    return `<tr>
      <td class="mono muted">${String(idx + 1).padStart(2, '0')}</td>
      <td>
        <div class="item-title">${escapeHtml(item.name)}${comboBadge}</div>
        <div class="item-sub">${escapeHtml(item.format || '50ml Flacon')} · ${escapeHtml(item.concentration || 'Extrait de Parfum')}</div>
      </td>
      <td class="num mono">${Number(item.qty) || 1}</td>
      <td class="num mono">${formatBdt(item.price)}</td>
      <td class="num mono strong">${formatBdt(lineTotal)}</td>
    </tr>`;
  }).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Invoice ${escapeHtml(order.orderId)} — NEFERTUM Dhaka Atelier</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=IBM+Plex+Mono:wght@400;500;600&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f4f1ea;
      --paper: #fbfaf6;
      --ink: #17140f;
      --muted: #575043;
      --gold: #785904;
      --line: rgba(23, 20, 15, 0.14);
      --sans: 'Schibsted Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      --serif: 'Cormorant Garamond', Georgia, serif;
      --mono: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 20px;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    .toolbar {
      max-width: 820px;
      margin: 0 auto 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .btn {
      appearance: none;
      border: 1px solid var(--ink);
      background: var(--ink);
      color: var(--paper);
      font-family: var(--mono);
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 10px 18px;
      border-radius: 999px;
      cursor: pointer;
      text-decoration: none;
    }
    .btn--ghost {
      background: transparent;
      color: var(--ink);
      border-color: var(--line);
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: var(--paper);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 44px 48px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--line);
    }
    .brand-mark {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .wordmark {
      font-weight: 700;
      font-size: 20px;
      letter-spacing: 0.22em;
    }
    .sub-origin {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--gold);
      letter-spacing: 0.1em;
      text-transform: uppercase;
      margin-top: 4px;
    }
    .inv-meta {
      text-align: right;
    }
    .inv-title {
      margin: 0;
      font-family: var(--serif);
      font-weight: 400;
      font-size: 28px;
    }
    .mono {
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
    }
    .muted { color: var(--muted); }
    .gold { color: var(--gold); }
    .strong { font-weight: 600; }
    .status-badge {
      display: inline-block;
      margin-top: 8px;
      padding: 4px 10px;
      border: 1px solid var(--line);
      border-radius: 999px;
      font-family: var(--mono);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--gold);
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      padding: 24px 0;
      border-bottom: 1px solid var(--line);
    }
    .box-heading {
      margin: 0 0 8px;
      font-family: var(--mono);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--muted);
    }
    .meta-line { font-size: 13.5px; margin-bottom: 3px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 16px;
    }
    th {
      text-align: left;
      font-family: var(--mono);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      padding: 10px 8px;
      border-bottom: 1px solid var(--line);
    }
    td {
      padding: 14px 8px;
      border-bottom: 1px solid var(--line);
      vertical-align: top;
      font-size: 14px;
    }
    .num { text-align: right; white-space: nowrap; }
    .item-title { font-weight: 600; }
    .item-sub { font-size: 12.5px; color: var(--muted); margin-top: 2px; }
    .pill {
      display: inline-block;
      font-family: var(--mono);
      font-size: 10px;
      padding: 1px 7px;
      border: 1px solid var(--line);
      border-radius: 999px;
      color: var(--gold);
      vertical-align: middle;
      margin-left: 6px;
    }
    .totals {
      margin-top: 22px;
      margin-left: auto;
      max-width: 340px;
    }
    .tot-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      font-size: 14px;
    }
    .tot-row--grand {
      margin-top: 8px;
      padding-top: 12px;
      border-top: 1px solid var(--ink);
      font-size: 17px;
      font-weight: 600;
    }
    .gift-callout {
      margin-top: 24px;
      padding: 14px 18px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: rgba(120, 89, 4, 0.04);
      font-size: 13.5px;
    }
    .foot {
      margin-top: 32px;
      padding-top: 18px;
      border-top: 1px solid var(--line);
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: var(--muted);
    }
    @media (max-width: 640px) {
      .sheet { padding: 24px 18px; }
      .head, .grid-2, .foot { grid-template-columns: 1fr; flex-direction: column; text-align: left; }
      .inv-meta { text-align: left; }
    }
    @media print {
      @page { size: A4; margin: 12mm; }
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { border: none; border-radius: 0; padding: 0; max-width: none; background: #ffffff; }
      thead { display: table-header-group; }
      tr, .totals, .gift-callout, .foot { break-inside: avoid; page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <a class="btn btn--ghost" href="/">← Return to Nefertum Atelier</a>
    <button class="btn" type="button" id="btn-print-invoice" onclick="window.print()">Print / Save Official PDF</button>
  </div>
  <main class="sheet" id="invoice-sheet">
    <header class="head">
      <div>
        <div class="brand-mark">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="#785904" stroke-width="1.5" aria-hidden="true">
            <path d="M14 4C16.5 8 19 11.5 19 15.5C19 18.8 16.8 21 14 21C11.2 21 9 18.8 9 15.5C9 11.5 11.5 8 14 4Z"/>
            <path d="M9 16C6 14.5 4 11.5 4 8.5C7.2 9 9.8 11.2 10.8 14"/>
            <path d="M19 16C22 14.5 24 11.5 24 8.5C20.8 9 18.2 11.2 17.2 14"/>
            <line x1="6" y1="24" x2="22" y2="24"/>
          </svg>
          <div>
            <div class="wordmark">NEFERTUM</div>
            <div class="sub-origin">Gulshan 2 Salon · Dhaka, Bangladesh</div>
          </div>
        </div>
      </div>
      <div class="inv-meta">
        <h1 class="inv-title">Official Atelier Invoice</h1>
        <div class="mono strong" style="margin-top:4px">${escapeHtml(order.orderId)}</div>
        <div class="mono muted" style="font-size:12px;margin-top:2px">Issued: ${escapeHtml(placedDate)}</div>
        <span class="status-badge">Status: ${escapeHtml(order.status || 'pending')}</span>
      </div>
    </header>

    <section class="grid-2">
      <div>
        <h2 class="box-heading">Patron &amp; Dispatch Destination</h2>
        <div class="meta-line strong">${escapeHtml(order.customerName)}</div>
        <div class="meta-line mono">${escapeHtml(order.phone)}</div>
        <div class="meta-line">${escapeHtml(order.address)}</div>
        <div class="meta-line">${escapeHtml(order.city)} · <span class="mono muted">${order.zone === 'outside_dhaka' ? 'Outside Dhaka Courier' : 'Inside Dhaka Dispatch'}</span></div>
      </div>
      <div>
        <h2 class="box-heading">Settlement &amp; Authenticity</h2>
        <div class="meta-line"><span>Method:</span> <strong>${escapeHtml(payLabel)}</strong></div>
        ${trxLine}
        <div class="meta-line"><span>Presentation:</span> ${order.giftWrap ? '<strong class="gold">Atelier Wax-Sealed Gift Wrap (Complimentary ৳0)</strong>' : 'Signature Linen Flacon Box'}</div>
        <div class="meta-line muted" style="margin-top:6px;font-size:12px">100% Authentic Batch-Verified Oils &amp; Fresh Glass Decants</div>
      </div>
    </section>

    <table aria-label="Invoice Line Items">
      <thead>
        <tr>
          <th style="width:44px">#</th>
          <th>Fragrance &amp; Vessel</th>
          <th class="num">Qty</th>
          <th class="num">Unit (BDT)</th>
          <th class="num">Line Total</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows}
      </tbody>
    </table>

    ${order.giftWrap ? `<div class="gift-callout">
      <strong>Complimentary Atelier Wax-Sealed Gift Presentation (৳0)</strong>
      ${order.giftNote ? `<div class="muted" style="margin-top:4px"> Handwritten Card Note: “${escapeHtml(order.giftNote)}”</div>` : '<div class="muted" style="margin-top:4px">Hand-pressed gold wax seal &amp; ivory linen ribbon included.</div>'}
    </div>` : ''}
    ${order.notes ? `<div class="gift-callout" style="margin-top:12px"><strong>Dispatch Instructions:</strong> <span class="muted">${escapeHtml(order.notes)}</span></div>` : ''}

    <div class="totals">
      <div class="tot-row"><span>Items Subtotal</span><span class="mono">${formatBdt(rawSub)}</span></div>
      ${comboDisc > 0 ? `<div class="tot-row gold"><span>Signature Duet Savings</span><span class="mono">−${formatBdt(comboDisc)}</span></div>` : ''}
      ${couponDisc > 0 ? `<div class="tot-row gold"><span>Promo Code (${escapeHtml(order.couponCode || 'PROMO')})</span><span class="mono">−${formatBdt(couponDisc)}</span></div>` : ''}
      ${order.giftWrap ? `<div class="tot-row"><span>Atelier Wax-Sealed Gift Wrap</span><span class="mono gold">৳0 (Complimentary)</span></div>` : ''}
      <div class="tot-row"><span>Courier Dispatch (${order.zone === 'outside_dhaka' ? 'Nationwide' : 'Dhaka Metro'})</span><span class="mono">${order.deliveryCost === 0 ? '৳0 (Free)' : formatBdt(order.deliveryCost)}</span></div>
      <div class="tot-row tot-row--grand"><span>Total BDT</span><span class="mono">${formatBdt(order.finalTotal)}</span></div>
    </div>

    <footer class="foot">
      <div>NEFERTUM (N-E-F-E-R-T-U-M) · Road 45, Gulshan 2, Dhaka 1212 · concierge@nefertum.com.bd</div>
      <div class="mono">Authentic Haute Parfumerie · Bangladesh</div>
    </footer>
  </main>
</body>
</html>`;
}


function readBody(req, { allowString = false } = {}) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 2e6) {
        req.destroy();
        const sizeErr = new Error('Payload too large');
        sizeErr.statusCode = 413;
        reject(sizeErr);
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        const parsed = JSON.parse(data);
        if (hasReservedProtoKeysDeep(parsed)) {
          const err = new Error('Reserved object key is not permitted');
          err.statusCode = 400;
          return reject(err);
        }
        const isPlainObject = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
        if (!isPlainObject && !(allowString && typeof parsed === 'string')) {
          const err = new Error('Invalid JSON object payload');
          err.statusCode = 400;
          return reject(err);
        }
        resolve(parsed);
      } catch (err) {
        const parseErr = new Error('Invalid JSON payload');
        parseErr.statusCode = 400;
        reject(parseErr);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload, extraHeaders = {}, req = null) {
  const activeReq = req || res._req || null;
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...getSecurityHeaders(activeReq),
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function parseCookies(req) {
  const list = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      const key = parts.shift().trim();
      try {
        list[key] = decodeURIComponent(parts.join('='));
      } catch (e) {
        list[key] = parts.join('=');
      }
    });
  }
  return list;
}

function getAuthSession(req) {
  // Check Authorization Bearer header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const session = db.getSession(token);
    if (session) return session;
  }

  // Check cookie
  const cookies = parseCookies(req);
  if (cookies.nefertum_session) {
    const session = db.getSession(cookies.nefertum_session);
    if (session) return session;
  }

  return null;
}

function requireAuth(req, res) {
  const session = getAuthSession(req);
  if (!session) {
    sendJson(res, 401, { error: 'Authentication required' });
    return null;
  }
  return session;
}

function requireRole(req, res, allowedRoles) {
  const session = requireAuth(req, res);
  if (!session) return null;
  if (!allowedRoles.includes(session.role)) {
    sendJson(res, 403, {
      error: `Access restricted. Role '${session.role}' is not authorized for this action.`
    });
    return null;
  }
  return session;
}

const server = http.createServer(async (req, res) => {
  res._req = req;
  let cleanUrl = req.url.split('?')[0].split('#')[0];

  // Gracefully handle legacy prefix mount point /gesso
  if (cleanUrl === '/gesso') {
    res.writeHead(301, {
      Location: '/',
      ...getSecurityHeaders(req)
    });
    return res.end();
  }

  if (cleanUrl.startsWith('/gesso/')) {
    cleanUrl = cleanUrl.slice(6) || '/';
  }

  const hostCheck = getValidatedHost(req);
  if (!hostCheck.ok) {
    if (cleanUrl === '/api' || cleanUrl.startsWith('/api/')) {
      return sendJson(res, 400, { ok: false, error: hostCheck.error });
    }
    res.writeHead(400, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Bad Request');
  }
  const safeHost = hostCheck.host;

  // ==================== REST API ROUTES ====================
  if (cleanUrl === '/api' || cleanUrl.startsWith('/api/')) {
    if (isCrossOriginMutationRejected(req)) {
      return sendJson(res, 403, { ok: false, error: 'Cross-origin request rejected' });
    }
    if (cleanUrl === '/api') {
      return sendJson(res, 404, { error: 'API endpoint not found' });
    }
    try {
      // 0a. Public Catalog List & Search API
      if (req.method === 'GET' && cleanUrl === '/api/catalog') {
        const urlObj = parseApiUrl(req, safeHost);
        const params = Object.fromEntries(urlObj.searchParams.entries());
        const currentDb = db.loadDb();
        const result = catalogService.queryCatalog(params, {
          dbProducts: currentDb.products || [],
          excludeAdditionIds: Object.keys(db.CATALOG_PRICES)
        });
        if (Array.isArray(result.items)) {
          result.items = result.items.map(({ costs, costStorePriceBdt, costRegularPriceBdt, costPerMlBdt, ...pub }) => pub);
        }
        return sendJson(res, 200, { ok: true, ...result });
      }

      // 0b. Single Product Details API
      if (req.method === 'GET' && cleanUrl.startsWith('/api/catalog/')) {
        const id = decodeRouteParam(cleanUrl.slice('/api/catalog/'.length));
        if (db.isReservedProtoKey(id)) {
          return sendJson(res, 400, { ok: false, error: 'Invalid product ID' });
        }
        const catalogProd = catalogService.getProductById(id);
        const override = db.getCatalogProductOverride(id, catalogProd?.id);
        let product = null;
        if (override && override.status && override.status !== 'active') {
          product = null;
        } else if (catalogProd) {
          product = override ? { ...catalogProd, ...override } : { ...catalogProd };
          if (override && (catalogProd.decantPrices || override.decantPrices)) {
            product.decantPrices = { ...(catalogProd.decantPrices || {}), ...(override.decantPrices || {}) };
          }
          if (override && (catalogProd.sellPrices || override.sellPrices)) {
            product.sellPrices = { ...(catalogProd.sellPrices || {}), ...(override.sellPrices || {}) };
          }
          if (override) {
            const hasValidOverrideSell = Number.isFinite(Number(override.sellPriceBdt)) && Number(override.sellPriceBdt) > 0;
            const hasValidOverrideStarting = Number.isFinite(Number(override.startingPrice)) && Number(override.startingPrice) > 0;
            const hasValidOverrideSellMap = Boolean(
              override.sellPrices && Object.values(override.sellPrices).some(v => Number.isFinite(Number(v)) && Number(v) > 0)
            );
            const hasValidOverrideVariant = Array.isArray(override.variants) && override.variants.some(v => Number.isFinite(Number(v?.price)) && Number(v.price) > 0);
            if (override.priceOnRequest === true) {
              product.priceOnRequest = true;
              product.sellPriceBdt = null;
              const decantVals = product.decantPrices && typeof product.decantPrices === 'object'
                ? Object.values(product.decantPrices).map(Number).filter(n => Number.isFinite(n) && n > 0)
                : [];
              product.startingPrice = decantVals.length > 0 ? Math.min(...decantVals) : null;
            } else {
              if (hasValidOverrideSell) {
                const roundedSell = Math.round(Number(override.sellPriceBdt));
                if ((catalogProd.range === 'expressions' || catalogProd.range === 'atelier') && !override.sellPrices?.['50ml']) {
                  product.sellPrices = product.sellPrices || {};
                  product.sellPrices['50ml'] = roundedSell;
                }
                if (!override.startingPrice) {
                  product.startingPrice = product.decantPrices?.['5ml'] || product.sellPrices?.['6ml'] || roundedSell;
                }
              }
              const hasBottlePriceOverride = hasValidOverrideSell || hasValidOverrideSellMap || hasValidOverrideVariant ||
                (hasValidOverrideStarting && !(catalogProd.range === 'curated' && product.decantPrices && !hasValidOverrideSell));
              if (override.priceOnRequest === false) {
                product.priceOnRequest = false;
              } else if (hasBottlePriceOverride) {
                product.priceOnRequest = false;
              }
            }
          }
          const baseVariants = Array.isArray(override?.variants) ? override.variants : catalogProd.variants;
          if (Array.isArray(baseVariants)) {
            product.variants = catalogService.resolveCatalogVariants(
              baseVariants,
              catalogProd.id,
              vid => db.getCatalogProductOverride(vid)
            );
            if (product.hasTesterAvailable !== undefined) {
              product.hasTesterAvailable = product.variants.some(v => /tester/i.test(v?.edition || ''));
            }
          }
        } else {
          product = db.getCustomProductById(id);
        }
        if (!product) {
          return sendJson(res, 404, { ok: false, error: 'Product not found' });
        }
        const session = getAuthSession(req);
        const isStaff = session && (session.role === 'admin' || session.role === 'worker');
        const urlObj = parseApiUrl(req, safeHost);
        const wantInternal = isStaff && urlObj.searchParams.get('internal') === 'true';

        if (wantInternal) {
          return sendJson(res, 200, { ok: true, product });
        }
        const { costs, costStorePriceBdt, costRegularPriceBdt, costPerMlBdt, ...safeProduct } = product;
        return sendJson(res, 200, { ok: true, product: safeProduct });
      }

      // 0c. Fragrance Stats & Main Accords API
      if (req.method === 'GET' && cleanUrl === '/api/fragrance-stats') {
        const urlObj = parseApiUrl(req, safeHost);
        const brand = urlObj.searchParams.get('brand') || '';
        const name = urlObj.searchParams.get('name') || urlObj.searchParams.get('q') || '';
        const inspiredBy = urlObj.searchParams.get('inspiredBy') || '';
        const stats = getFragranceStats(brand, name, inspiredBy);
        return sendJson(res, 200, { ok: true, stats });
      }

      // 0d. Catalog Filter Metadata API (All Brands & Accords)
      if (req.method === 'GET' && cleanUrl === '/api/catalog-meta') {
        const currentDb = db.loadDb();
        const catalogOpts = {
          dbProducts: currentDb.products || [],
          excludeAdditionIds: Object.keys(db.CATALOG_PRICES)
        };
        return sendJson(res, 200, {
          ok: true,
          counts: {
            all: catalogService.queryCatalog({ limit: 1 }, catalogOpts).total,
            expressions: catalogService.queryCatalog({ range: 'expressions', limit: 1 }, catalogOpts).total,
            atelier: catalogService.queryCatalog({ range: 'atelier', limit: 1 }, catalogOpts).total,
            curated: catalogService.queryCatalog({ range: 'curated', limit: 1 }, catalogOpts).total,
            bdInspired: catalogService.queryCatalog({ inspiredType: 'bd_inspired', limit: 1 }, catalogOpts).total,
            importedClone: catalogService.queryCatalog({ inspiredType: 'imported_clone', limit: 1 }, catalogOpts).total,
            authenticOriginal: catalogService.queryCatalog({ inspiredType: 'none', limit: 1 }, catalogOpts).total,
            inspiredAll: catalogService.queryCatalog({ inspired: 'yes', limit: 1 }, catalogOpts).total
          },
          brands: catalogService.getAllBrands(),
          accords: catalogService.getAllAccords(),
          accordStats: catalogService.getDetailedAccords()
        });
      }

      // 0e. Public Storefront Configuration (Merchant Wallets & Delivery Config)
      if (req.method === 'GET' && cleanUrl === '/api/config') {
        const delivery = db.getPublicDeliveryConfig();
        return sendJson(res, 200, {
          ok: true,
          merchants: {
            bkash: process.env.NEFERTUM_BKASH_MERCHANT || '01712-345678',
            nagad: process.env.NEFERTUM_NAGAD_MERCHANT || '01912-876543'
          },
          delivery,
          deliveryDhaka: delivery.deliveryDhaka,
          deliveryOutside: delivery.deliveryOutside,
          freeDeliveryThreshold: delivery.freeDeliveryThreshold
        });
      }

      // 0f. Public Brands Directory API
      if (req.method === 'GET' && cleanUrl === '/api/brands') {
        const urlObj = parseApiUrl(req, safeHost);
        const brands = catalogService.getAllBrands();
        const payload = { ok: true, total: brands.length, brands };
        if (urlObj.searchParams.get('detailed') === 'true') {
          const allItems = catalogService.queryCatalog({ limit: 3000 }).items || [];
          const counts = new Map();
          for (const item of allItems) {
            if (item.brand) counts.set(item.brand, (counts.get(item.brand) || 0) + 1);
            if (item.inspiredBy && item.inspiredBy !== item.brand) {
              counts.set(item.inspiredBy, (counts.get(item.inspiredBy) || 0) + 1);
            }
          }
          payload.brandCounts = Array.from(counts.entries())
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
        }
        return sendJson(res, 200, payload);
      }

      // 0g. Public Accords Directory API
      if (req.method === 'GET' && cleanUrl === '/api/accords') {
        const accords = catalogService.getAllAccords();
        return sendJson(res, 200, {
          ok: true,
          total: accords.length,
          accords,
          accordStats: catalogService.getDetailedAccords()
        });
      }

      // 0h. Admin Catalog Reload / Re-import
      if (req.method === 'POST' && cleanUrl === '/api/catalog/import') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        catalogService.loadCatalogs();
        return sendJson(res, 200, { ok: true, message: 'Catalog reloaded successfully' });
      }
      // 1. Auth Registration (Public: Strictly assigns role 'customer')
      if (req.method === 'POST' && cleanUrl === '/api/auth/register') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.register, clientIp, 10);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many registration attempts. Please try again later.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const body = await readBody(req);
        const user = db.registerUser(body);
        const token = db.createSession(user);
        return sendJson(res, 201, { ok: true, user, token }, {
          'Set-Cookie': buildSessionCookie(req, token)
        });
      }

      // 2. Auth Login (Customer, Worker, Admin)
      if (req.method === 'POST' && cleanUrl === '/api/auth/login') {
        const clientIp = getClientIp(req);
        const ipRl = peekRateLimit(rateLimitBuckets.loginIp, clientIp, 15);
        if (!ipRl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many login attempts. Please wait 15 minutes.' }, {
            'Retry-After': String(ipRl.retryAfterSeconds)
          });
        }
        const body = await readBody(req);
        const postBodyIpRl = peekRateLimit(rateLimitBuckets.loginIp, clientIp, 15);
        if (!postBodyIpRl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many login attempts. Please wait 15 minutes.' }, {
            'Retry-After': String(postBodyIpRl.retryAfterSeconds)
          });
        }
        const cleanEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
        const accountKey = `${clientIp}:${cleanEmail || '_'}`;
        const rl = checkRateLimit(rateLimitBuckets.login, accountKey, 5);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many login attempts. Please wait 15 minutes.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const user = db.authenticateUser(cleanEmail, body.password);
        if (!user) {
          recordRateLimitHit(rateLimitBuckets.loginIp, clientIp);
          return sendJson(res, 401, { ok: false, error: 'Invalid email or password' });
        }
        rateLimitBuckets.login.delete(accountKey);
        const token = db.createSession(user);
        return sendJson(res, 200, { ok: true, user, token }, {
          'Set-Cookie': buildSessionCookie(req, token)
        });
      }

      // 3. Auth Me
      if (req.method === 'GET' && cleanUrl === '/api/auth/me') {
        const session = getAuthSession(req);
        if (!session) {
          return sendJson(res, 401, { ok: false, error: 'Not authenticated' });
        }
        const user = db.getUserById(session.userId);
        return sendJson(res, 200, { ok: true, user, role: session.role });
      }

      // 4. Auth Logout
      if (req.method === 'POST' && cleanUrl === '/api/auth/logout') {
        const session = getAuthSession(req);
        if (session) {
          db.deleteSession(session.token);
        }
        return sendJson(res, 200, { ok: true, success: true }, {
          'Set-Cookie': buildSessionCookie(req, '', { clear: true })
        });
      }

      // 5. Customer Profile & Addresses
      if (cleanUrl === '/api/customer/profile') {
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          const user = db.getUserById(session.userId);
          return sendJson(res, 200, { ok: true, user });
        }
        if (req.method === 'PUT') {
          const body = await readBody(req);
          const updated = db.updateUserProfile(session.userId, body);
          return sendJson(res, 200, { ok: true, user: updated });
        }
      }

      // Opt-in pagination / summary / since helpers (100% backward compatible when params omitted)
      const OPTIN_DEFAULT_LIMIT = 50;
      const OPTIN_MAX_LIMIT = 500;

      function parseOptInPagination(searchParams) {
        const hasPage = searchParams.has('page');
        const hasLimit = searchParams.has('limit');
        if (!hasPage && !hasLimit) return null;
        const rawLimit = hasLimit ? Number.parseInt(searchParams.get('limit'), 10) : NaN;
        const rawPage = hasPage ? Number.parseInt(searchParams.get('page'), 10) : NaN;
        const limit = Number.isFinite(rawLimit) ? Math.min(OPTIN_MAX_LIMIT, Math.max(1, rawLimit)) : OPTIN_DEFAULT_LIMIT;
        const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
        return { page, limit };
      }

      function parseOptInQuery(searchParams) {
        const raw = searchParams.get('q');
        if (raw === null) return '';
        return String(raw).trim().toLowerCase().slice(0, 120);
      }

      function isTruthyQueryFlag(val) {
        if (val === null || val === undefined) return false;
        const s = String(val).trim().toLowerCase();
        return s === '1' || s === 'true' || s === 'yes';
      }

      function parseOptInSince(searchParams) {
        if (!searchParams.has('since')) return { present: false, invalid: false, ms: NaN };
        const raw = String(searchParams.get('since') || '').trim();
        if (!raw) return { present: false, invalid: false, ms: NaN };
        const ms = Date.parse(raw);
        if (!Number.isFinite(ms)) return { present: true, invalid: true, ms: NaN };
        return { present: true, invalid: false, ms };
      }

      function matchesSearchFields(query, fields) {
        if (!query) return true;
        for (let i = 0; i < fields.length; i++) {
          const val = fields[i];
          if (val !== undefined && val !== null && String(val).toLowerCase().includes(query)) {
            return true;
          }
        }
        return false;
      }

      function paginateOptInList(items, pagination) {
        const total = items.length;
        const { page, limit } = pagination;
        const totalPages = Math.ceil(total / limit);
        const offset = (page - 1) * limit;
        return {
          items: items.slice(offset, offset + limit),
          pagination: {
            page,
            limit,
            total,
            totalPages,
            hasMore: page < totalPages
          }
        };
      }

      function summarizeThread(thread) {
        const msgs = Array.isArray(thread.messages) ? thread.messages : [];
        return {
          customerId: thread.customerId,
          customerName: thread.customerName,
          customerEmail: thread.customerEmail,
          customerCity: thread.customerCity,
          customerPhone: thread.customerPhone,
          latestMessage: thread.latestMessage,
          latestTimestamp: thread.latestTimestamp,
          unreadCount: thread.unreadCount,
          messageCount: msgs.length,
          lastMessage: msgs.length > 0 ? msgs[msgs.length - 1] : null
        };
      }

      function summarizeAdminChats(chats) {
        const byCustomer = new Map();
        for (let i = 0; i < chats.length; i++) {
          const c = chats[i];
          if (!c) continue;
          const key = c.customerId || (c.orderId ? `order:${c.orderId}` : (c.senderId || c.userId || `unknown:${i}`));
          let group = byCustomer.get(key);
          if (!group) {
            group = {
              customerId: c.customerId || null,
              orderId: c.orderId || null,
              messageCount: 0,
              unreadCount: 0,
              latestTimestamp: '',
              latestMessage: '',
              lastMessage: null,
              _messages: []
            };
            byCustomer.set(key, group);
          }
          group.messageCount++;
          if (c.orderId && !group.orderId) group.orderId = c.orderId;
          group._messages.push(c);
        }
        const result = [];
        for (const group of byCustomer.values()) {
          const msgs = group._messages;
          msgs.sort((a, b) => (Date.parse(a.timestamp) || 0) - (Date.parse(b.timestamp) || 0));
          const last = msgs[msgs.length - 1] || null;
          let unread = 0;
          for (let i = msgs.length - 1; i >= 0; i--) {
            if (msgs[i].senderRole === 'customer') unread++;
            else break;
          }
          result.push({
            customerId: group.customerId,
            orderId: group.orderId,
            messageCount: group.messageCount,
            unreadCount: unread,
            latestTimestamp: last ? (last.timestamp || '') : '',
            latestMessage: last ? (last.message || '') : '',
            lastMessage: last
          });
        }
        result.sort((a, b) => (Date.parse(b.latestTimestamp) || 0) - (Date.parse(a.latestTimestamp) || 0));
        return result;
      }

      function sendOptInJsonWithEtag(payload, scopeKey = '') {
        const body = JSON.stringify(payload);
        const etag = `W/"${require('crypto').createHash('sha1').update(scopeKey).update('\0').update(body).digest('base64url')}"`;
        const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
        if (ifNoneMatch) {
          const candidates = ifNoneMatch.split(',').map(s => s.trim());
          const strongTag = etag.replace(/^W\//, '');
          if (candidates.includes('*') || candidates.includes(etag) || candidates.includes(strongTag)) {
            res.writeHead(304, {
              ETag: etag,
              ...getSecurityHeaders(req, { noStore: true })
            });
            return res.end();
          }
        }
        return sendJson(res, 200, payload, { ETag: etag });
      }

      // 6. Orders: List & Create
      if (cleanUrl === '/api/orders' && req.method === 'GET') {
        const session = requireAuth(req, res);
        if (!session) return;
        const orders = db.getOrders(session.userId, session.role);
        const urlObj = parseApiUrl(req, safeHost);
        const pagination = parseOptInPagination(urlObj.searchParams);
        const q = parseOptInQuery(urlObj.searchParams);
        if (!pagination && !q) {
          return sendJson(res, 200, { ok: true, orders });
        }
        const filtered = q
          ? orders.filter(o => o && matchesSearchFields(q, [
              o.orderId, o.id, o.customerName, o.phone, o.city, o.status, o.paymentMethod, o.couponCode
            ]))
          : orders;
        if (pagination) {
          const paged = paginateOptInList(filtered, pagination);
          return sendJson(res, 200, { ok: true, orders: paged.items, pagination: paged.pagination });
        }
        return sendJson(res, 200, { ok: true, orders: filtered });
      }

      if (cleanUrl === '/api/orders' && req.method === 'POST') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.orders, clientIp, 20);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many order submissions. Please wait shortly.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const session = getAuthSession(req);
        const userId = session ? session.userId : 'guest';
        const body = await readBody(req);
        const order = db.createOrder(userId, body);
        return sendJson(res, 201, { ok: true, order });
      }

      // 6b. Public Guest & Patron Order Tracking (Order ID + Recipient Phone verification)
      if (cleanUrl === '/api/orders/track' && req.method === 'GET') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.orderTrack, clientIp, 30);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many order tracking lookups. Please try again shortly.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const urlObj = parseApiUrl(req, safeHost);
        const orderId = urlObj.searchParams.get('orderId') || '';
        const phone = urlObj.searchParams.get('phone') || '';
        if (!orderId.trim() || !phone.trim()) {
          return sendJson(res, 400, { ok: false, error: 'Order ID and recipient phone number are required' });
        }
        try {
          const tracking = db.trackOrderPublic(orderId, phone);
          return sendJson(res, 200, { ok: true, tracking, order: tracking });
        } catch (err) {
          return sendJson(res, 404, { ok: false, error: err.message });
        }
      }

      // 6c. Printable Atelier HTML Invoice: GET /api/orders/:id/invoice?phone=...
      const invoiceMatch = cleanUrl.match(/^\/api\/orders\/([^/]+)\/invoice$/);
      if (invoiceMatch && req.method === 'GET') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.invoice, clientIp, 30);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many invoice requests. Please try again shortly.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const orderId = decodeRouteParam(invoiceMatch[1]);
        const urlObj = parseApiUrl(req, safeHost);
        const phone = urlObj.searchParams.get('phone') || '';
        const session = getAuthSession(req);
        const order = db.getOrderForInvoice(orderId, {
          userId: session ? session.userId : null,
          role: session ? session.role : null,
          phone
        });
        if (!order) {
          return sendJson(res, (session || phone.trim()) ? 403 : 401, {
            ok: false,
            error: 'Unauthorized or order not found for invoice access'
          });
        }
        const html = renderInvoiceHtml(order);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          ...getSecurityHeaders(req, { isHtml: true, noStore: true, noIndex: true })
        });
        return res.end(html);
      }

      // 7. Orders: Specific Order
      const orderMatch = cleanUrl.match(/^\/api\/orders\/([^/]+)$/);
      if (orderMatch) {
        const orderId = decodeRouteParam(orderMatch[1]);
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          const order = db.getOrderById(orderId, session.userId, session.role);
          if (!order) {
            return sendJson(res, 404, { error: 'Order not found or unauthorized' });
          }
          return sendJson(res, 200, { order });
        }
      }

      // 8. Order Status update endpoint: PUT /api/orders/:id/status
      const orderStatusMatch = cleanUrl.match(/^\/api\/orders\/([^/]+)\/status$/);
      if (orderStatusMatch && req.method === 'PUT') {
        const orderId = decodeRouteParam(orderStatusMatch[1]);
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const body = await readBody(req);
        const updated = db.updateOrderStatus(orderId, body.status, session.role);
        return sendJson(res, 200, { order: updated });
      }

      // 9a. Concierge Chat Threads (Worker & Admin only)
      if (cleanUrl === '/api/chat/threads' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const urlObj = parseApiUrl(req, safeHost);
        const pagination = parseOptInPagination(urlObj.searchParams);
        const q = parseOptInQuery(urlObj.searchParams);
        const isSummary = isTruthyQueryFlag(urlObj.searchParams.get('summary'));
        const sinceInfo = parseOptInSince(urlObj.searchParams);
        if (sinceInfo.invalid) {
          return sendJson(res, 400, { ok: false, error: 'Invalid since timestamp' });
        }
        const rawThreads = db.getConciergeThreads(session.role);
        if (!pagination && !q && !isSummary && !sinceInfo.present) {
          return sendJson(res, 200, { ok: true, threads: rawThreads });
        }
        let maxLatestMs = NaN;
        let latestTimestamp = '';
        for (let i = 0; i < rawThreads.length; i++) {
          const ts = rawThreads[i]?.latestTimestamp || '';
          const ms = ts ? Date.parse(ts) : NaN;
          if (Number.isFinite(ms) && (!Number.isFinite(maxLatestMs) || ms > maxLatestMs)) {
            maxLatestMs = ms;
            latestTimestamp = ts;
          }
        }
        let list = rawThreads;
        if (sinceInfo.present) {
          list = list.filter(t => {
            const ms = Date.parse(t?.latestTimestamp || '');
            return Number.isFinite(ms) && ms > sinceInfo.ms;
          });
        }
        if (q) {
          list = list.filter(t => t && matchesSearchFields(q, [
            t.customerId, t.customerName, t.customerEmail, t.customerPhone, t.customerCity, t.latestMessage
          ]));
        }
        if (isSummary) {
          list = list.map(summarizeThread);
        }
        const useEtag = isSummary || sinceInfo.present;
        if (sinceInfo.present && list.length === 0) {
          const emptyPayload = {
            ok: true,
            threads: [],
            unchanged: true,
            latestTimestamp: latestTimestamp || null,
            ...(pagination ? { pagination: paginateOptInList([], pagination).pagination } : {})
          };
          return sendOptInJsonWithEtag(emptyPayload, session.role);
        }
        let payload;
        if (pagination) {
          const paged = paginateOptInList(list, pagination);
          payload = {
            ok: true,
            threads: paged.items,
            ...(sinceInfo.present ? { unchanged: false, latestTimestamp: latestTimestamp || null } : {}),
            pagination: paged.pagination
          };
        } else {
          payload = {
            ok: true,
            threads: list,
            ...(sinceInfo.present ? { unchanged: false, latestTimestamp: latestTimestamp || null } : {})
          };
        }
        if (useEtag) {
          return sendOptInJsonWithEtag(payload, session.role);
        }
        return sendJson(res, 200, payload);
      }

      // 9b. Customer & Staff Concierge Chat: GET & POST /api/chat
      if (cleanUrl === '/api/chat') {
        if (req.method === 'POST') {
          const clientIp = getClientIp(req);
          const rl = checkRateLimit(rateLimitBuckets.chat, clientIp, 60);
          if (!rl.allowed) {
            return sendJson(res, 429, { ok: false, error: 'Too many chat messages. Please slow down.' }, {
              'Retry-After': String(rl.retryAfterSeconds)
            });
          }
        }
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          try {
            const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
            const queryCustId = urlObj.searchParams.get('customerId');
            const targetCustId = (['worker', 'admin'].includes(session.role) && queryCustId)
              ? queryCustId
              : session.userId;
            const messages = db.getCustomerChat(targetCustId, session.userId, session.role);
            return sendJson(res, 200, { ok: true, messages });
          } catch (err) {
            return sendJson(res, err.statusCode || 403, { ok: false, error: err.message });
          }
        }

        if (req.method === 'POST') {
          try {
            const body = await readBody(req);
            const targetCustId = session.role === 'customer' ? session.userId : body.customerId;
            const chatMsg = db.addChatMessage({
              customerId: targetCustId,
              orderId: body.orderId || null,
              senderId: session.userId,
              senderName: session.name,
              senderRole: session.role,
              message: body.message
            });
            return sendJson(res, 201, { ok: true, message: chatMsg });
          } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message });
          }
        }
      }

      // 9c. Order-Linked Chat (Legacy & Specific order modal)
      const chatMatch = cleanUrl.match(/^\/api\/chat\/([^/]+)$/);
      if (chatMatch && cleanUrl !== '/api/chat/threads') {
        const orderId = decodeRouteParam(chatMatch[1]);
        if (req.method === 'POST') {
          const clientIp = getClientIp(req);
          const rl = checkRateLimit(rateLimitBuckets.chat, clientIp, 60);
          if (!rl.allowed) {
            return sendJson(res, 429, { ok: false, error: 'Too many chat messages. Please slow down.' }, {
              'Retry-After': String(rl.retryAfterSeconds)
            });
          }
        }
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          try {
            const messages = db.getOrderChat(orderId, session.userId, session.role);
            return sendJson(res, 200, { ok: true, messages });
          } catch (err) {
            return sendJson(res, err.statusCode || 403, { ok: false, error: err.message });
          }
        }
        if (req.method === 'POST') {
          try {
            const body = await readBody(req);
            const chatMsg = db.addOrderChatMessage(
              orderId,
              session.userId,
              session.name,
              session.role,
              body.message
            );
            return sendJson(res, 201, { ok: true, message: chatMsg });
          } catch (err) {
            return sendJson(res, err.statusCode || 403, { ok: false, error: err.message });
          }
        }
      }

      // 10. Staff View All Chats: GET /api/admin/chats
      if (cleanUrl === '/api/admin/chats' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const chats = db.getAllChats(session.role);
        const urlObj = parseApiUrl(req, safeHost);
        const pagination = parseOptInPagination(urlObj.searchParams);
        const q = parseOptInQuery(urlObj.searchParams);
        const isSummary = isTruthyQueryFlag(urlObj.searchParams.get('summary'));
        if (!pagination && !q && !isSummary) {
          return sendJson(res, 200, { chats });
        }
        let list = isSummary ? summarizeAdminChats(chats) : chats;
        if (q) {
          list = isSummary
            ? list.filter(g => g && matchesSearchFields(q, [
                g.customerId, g.orderId, g.latestMessage, g.lastMessage?.senderName
              ]))
            : list.filter(c => c && matchesSearchFields(q, [
                c.id, c.customerId, c.orderId, c.senderName, c.senderRole, c.message
              ]));
        }
        if (pagination) {
          const paged = paginateOptInList(list, pagination);
          return sendJson(res, 200, {
            chats: paged.items,
            ...(isSummary ? { summary: true } : {}),
            pagination: paged.pagination
          });
        }
        return sendJson(res, 200, { chats: list, ...(isSummary ? { summary: true } : {}) });
      }

      // 11. Admin User Management: GET /api/admin/users
      if (cleanUrl === '/api/admin/users' && req.method === 'GET') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const users = db.getUsers();
        const urlObj = parseApiUrl(req, safeHost);
        const pagination = parseOptInPagination(urlObj.searchParams);
        const q = parseOptInQuery(urlObj.searchParams);
        if (!pagination && !q) {
          return sendJson(res, 200, { users });
        }
        const filtered = q
          ? users.filter(u => u && matchesSearchFields(q, [u.id, u.name, u.email, u.phone, u.role]))
          : users;
        if (pagination) {
          const paged = paginateOptInList(filtered, pagination);
          return sendJson(res, 200, { users: paged.items, pagination: paged.pagination });
        }
        return sendJson(res, 200, { users: filtered });
      }

      // 12. Admin Assign/Revoke Worker Role: PUT /api/admin/users/:id/role
      const userRoleMatch = cleanUrl.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
      if (userRoleMatch && req.method === 'PUT') {
        const targetUserId = decodeRouteParam(userRoleMatch[1]);
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const body = await readBody(req);
        const updated = db.updateUserRole(session.userId, targetUserId, body.role);
        return sendJson(res, 200, { user: updated });
      }

      // 13. Products Stock & Admin Catalog / Customers / Analytics / Settings / Staff (M3)
      if (cleanUrl === '/api/products/stock' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const stock = db.getStock();
        return sendJson(res, 200, { stock });
      }

      const productStockMatch = cleanUrl.match(/^\/api\/products\/([^/]+)\/stock$/);
      if (productStockMatch && req.method === 'PUT') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const skuId = decodeRouteParam(productStockMatch[1]);
        const body = await readBody(req);
        const updated = db.updateProductStock(session.role, skuId, body);
        return sendJson(res, 200, { ok: true, id: updated.id, stock: updated.stock });
      }

      if (cleanUrl === '/api/products') {
        if (req.method === 'GET') {
          const session = requireRole(req, res, ['worker', 'admin']);
          if (!session) return;
          const products = db.listAdminProducts(session.role);
          const urlObj = parseApiUrl(req, safeHost);
          const pagination = parseOptInPagination(urlObj.searchParams);
          const q = parseOptInQuery(urlObj.searchParams);
          if (!pagination && !q) {
            return sendJson(res, 200, { ok: true, products });
          }
          const filtered = q
            ? products.filter(p => p && matchesSearchFields(q, [
                p.id, p.sku, p.name, p.brand, p.range, p.category, p.status
              ]))
            : products;
          if (pagination) {
            const paged = paginateOptInList(filtered, pagination);
            return sendJson(res, 200, { ok: true, products: paged.items, pagination: paged.pagination });
          }
          return sendJson(res, 200, { ok: true, products: filtered });
        }
        if (req.method === 'POST') {
          const session = requireRole(req, res, ['admin']);
          if (!session) return;
          const body = await readBody(req);
          const product = db.createAdminProduct(session.role, body);
          return sendJson(res, 201, { ok: true, product });
        }
      }

      const productItemMatch = cleanUrl.match(/^\/api\/products\/([^/]+)$/);
      if (productItemMatch) {
        const productId = decodeRouteParam(productItemMatch[1]);
        if (req.method === 'PUT') {
          const session = requireRole(req, res, ['worker', 'admin']);
          if (!session) return;
          const body = await readBody(req);
          const product = db.updateAdminProduct(session.role, productId, body);
          return sendJson(res, 200, { ok: true, product });
        }
        if (req.method === 'DELETE') {
          const session = requireRole(req, res, ['admin']);
          if (!session) return;
          const product = db.archiveAdminProduct(session.role, productId);
          return sendJson(res, 200, { ok: true, product });
        }
      }

      if (cleanUrl === '/api/customers') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        if (req.method === 'GET') {
          const customers = db.getCustomers(session.role);
          const urlObj = parseApiUrl(req, safeHost);
          const pagination = parseOptInPagination(urlObj.searchParams);
          const q = parseOptInQuery(urlObj.searchParams);
          if (!pagination && !q) {
            return sendJson(res, 200, { ok: true, customers });
          }
          const filtered = q
            ? customers.filter(c => c && matchesSearchFields(q, [
                c.id, c.name, c.email, c.phone, c.city, c.notes, c.source,
                Array.isArray(c.tags) ? c.tags.join(' ') : ''
              ]))
            : customers;
          if (pagination) {
            const paged = paginateOptInList(filtered, pagination);
            return sendJson(res, 200, { ok: true, customers: paged.items, pagination: paged.pagination });
          }
          return sendJson(res, 200, { ok: true, customers: filtered });
        }
        if (req.method === 'POST') {
          const body = await readBody(req);
          const customer = db.createCustomer(session.role, body);
          return sendJson(res, 201, { ok: true, customer });
        }
      }

      const customerItemMatch = cleanUrl.match(/^\/api\/customers\/([^/]+)$/);
      if (customerItemMatch && req.method === 'PUT') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const customerId = decodeRouteParam(customerItemMatch[1]);
        const body = await readBody(req);
        const customer = db.updateCustomer(session.role, customerId, body);
        return sendJson(res, 200, { ok: true, customer });
      }

      if (cleanUrl === '/api/analytics' && req.method === 'GET') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const urlObj = parseApiUrl(req, safeHost);
        const range = urlObj.searchParams.get('range') || '30D';
        const channel = urlObj.searchParams.get('channel') || 'all';
        const analytics = db.getAnalytics(session.role, { range, channel });
        return sendJson(res, 200, { ok: true, ...analytics, analytics });
      }

      if (cleanUrl === '/api/admin/settings') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        if (req.method === 'GET') {
          return sendJson(res, 200, { ok: true, settings: db.getSettings(session.role) });
        }
        if (req.method === 'PUT') {
          const body = await readBody(req);
          return sendJson(res, 200, { ok: true, settings: db.updateSettings(session.role, body) });
        }
      }

      if (cleanUrl === '/api/admin/staff' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        return sendJson(res, 200, { ok: true, staff: db.getStaffMembers(session.role) });
      }

      // 14. Promotional Coupon Validation (Public) & Admin Coupon Ledger
      const couponValidateMatch = cleanUrl.match(/^\/api\/coupons\/([^/]+)$/);
      if (couponValidateMatch && req.method === 'GET') {
        const code = decodeRouteParam(couponValidateMatch[1]);
        const urlObj = parseApiUrl(req, safeHost);
        const subtotal = Number(urlObj.searchParams.get('subtotal') || 0);
        try {
          const coupon = db.validateCoupon(code, subtotal);
          return sendJson(res, 200, { ok: true, coupon, ...coupon });
        } catch (err) {
          return sendJson(res, err.statusCode || 400, { ok: false, error: err.message });
        }
      }

      if (cleanUrl === '/api/admin/coupons') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        if (req.method === 'GET') {
          return sendJson(res, 200, { ok: true, coupons: db.listCoupons(session.role) });
        }
        if (req.method === 'POST') {
          const body = await readBody(req);
          const coupon = db.upsertCoupon(session.userId, body);
          return sendJson(res, 200, { ok: true, coupon });
        }
      }

      const adminCouponDeleteMatch = cleanUrl.match(/^\/api\/admin\/coupons\/([^/]+)$/);
      if (adminCouponDeleteMatch && req.method === 'DELETE') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const code = decodeRouteParam(adminCouponDeleteMatch[1]);
        const deleted = db.deleteCoupon(session.userId, code);
        return sendJson(res, 200, { ok: true, deleted });
      }

      // 15. Patron Reviews & 5-Star Histogram (Public GET/POST + Staff/Admin Moderation)
      if (cleanUrl === '/api/reviews' && req.method === 'POST') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.reviews, clientIp, 25);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many review submissions. Please try again shortly.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const session = getAuthSession(req);
        const body = await readBody(req);
        const result = db.addProductReview({
          productId: body.productId,
          userId: session ? session.userId : 'guest',
          authorName: body.authorName !== undefined ? body.authorName : (body.customerName !== undefined ? body.customerName : (session ? session.name : '')),
          customerName: body.customerName,
          phone: body.phone !== undefined ? body.phone : '',
          orderId: body.orderId !== undefined ? body.orderId : '',
          city: body.city !== undefined ? body.city : 'Dhaka',
          format: body.format !== undefined ? body.format : '',
          formatPurchased: body.formatPurchased !== undefined ? body.formatPurchased : '',
          rating: body.rating,
          title: body.title,
          comment: body.comment !== undefined ? body.comment : '',
          body: body.body !== undefined ? body.body : ''
        });
        return sendJson(res, 201, { ok: true, review: result.review, summary: result.summary });
      }

      const productReviewsMatch = cleanUrl.match(/^\/api\/reviews\/([^/]+)$/);
      if (productReviewsMatch && req.method === 'GET') {
        const productId = decodeRouteParam(productReviewsMatch[1]);
        const summary = db.getProductReviews(productId);
        return sendJson(res, 200, { ok: true, ...summary });
      }

      if (cleanUrl === '/api/admin/reviews' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const reviews = db.getAllReviews(session.role);
        const urlObj = parseApiUrl(req, safeHost);
        const pagination = parseOptInPagination(urlObj.searchParams);
        const q = parseOptInQuery(urlObj.searchParams);
        if (!pagination && !q) {
          return sendJson(res, 200, { ok: true, reviews });
        }
        const filtered = q
          ? reviews.filter(r => r && matchesSearchFields(q, [
              r.id, r.productId, r.authorName, r.customerName, r.city, r.title, r.comment, r.body, r.format, r.formatPurchased
            ]))
          : reviews;
        if (pagination) {
          const paged = paginateOptInList(filtered, pagination);
          return sendJson(res, 200, { ok: true, reviews: paged.items, pagination: paged.pagination });
        }
        return sendJson(res, 200, { ok: true, reviews: filtered });
      }

      const adminReviewDeleteMatch = cleanUrl.match(/^\/api\/admin\/reviews\/([^/]+)$/);
      if (adminReviewDeleteMatch && req.method === 'DELETE') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const reviewId = decodeRouteParam(adminReviewDeleteMatch[1]);
        const deleted = db.deleteReview(session.userId, reviewId);
        return sendJson(res, 200, { ok: true, deleted });
      }

      // 16. Newsletter Subscription & Admin Ledger
      if (cleanUrl === '/api/newsletter' && req.method === 'POST') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.newsletter, clientIp, 15);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many newsletter requests. Please try again later.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const body = await readBody(req, { allowString: true });
        const result = db.subscribeNewsletter(body);
        return sendJson(res, result.alreadySubscribed ? 200 : 201, {
          ok: true,
          alreadySubscribed: result.alreadySubscribed,
          subscriber: result.subscriber
        });
      }

      if (cleanUrl === '/api/admin/newsletter' && req.method === 'GET') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const subscribers = db.getNewsletterSubscribers(session.role);
        return sendJson(res, 200, { ok: true, subscribers });
      }

      // 17. Atelier Custom Series Commissions
      if (cleanUrl === '/api/commissions' && req.method === 'POST') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.commissions, clientIp, 15);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many commission submissions. Please try again later.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const session = getAuthSession(req);
        const body = await readBody(req);
        const commission = db.createCommission(session ? session.userId : 'guest', body);
        return sendJson(res, 201, { ok: true, commission });
      }

      if (cleanUrl === '/api/commissions' && req.method === 'GET') {
        const session = requireAuth(req, res);
        if (!session) return;
        const commissions = db.getCommissions(session.userId, session.role);
        return sendJson(res, 200, { ok: true, commissions });
      }

      const adminCommissionMatch = cleanUrl.match(/^\/api\/admin\/commissions\/([^/]+)$/);
      if (adminCommissionMatch && req.method === 'PUT') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const commissionId = decodeRouteParam(adminCommissionMatch[1]);
        const body = await readBody(req);
        const commission = db.updateCommissionStatus(commissionId, body.status, session.role);
        return sendJson(res, 200, { ok: true, commission });
      }

      // Fallback for unhandled API routes
      return sendJson(res, 404, { error: 'API endpoint not found' });
    } catch (err) {
      console.error('API Error:', err);
      return sendJson(res, err.statusCode || 400, { ok: false, error: err.message || 'Internal Server Error' });
    }
  }

  // ==================== STATIC FILE & PAGE SERVING (STRICT ALLOWLIST) ====================
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Method Not Allowed');
  }

  if (cleanUrl.includes('\\') || cleanUrl.includes('\0')) {
    res.writeHead(400, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Bad Request');
  }

  let decodedUrl;
  try {
    decodedUrl = decodeURIComponent(cleanUrl);
  } catch (e) {
    res.writeHead(400, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Bad Request');
  }

  if (decodedUrl.includes('\\') || decodedUrl.includes('\0')) {
    res.writeHead(400, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Bad Request');
  }

  const rawSegments = decodedUrl.split('/').filter(Boolean);
  if (rawSegments.some(seg => seg === '..' || (seg.startsWith('.') && seg !== '.'))) {
    res.writeHead(403, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Forbidden');
  }

  const normalizedUrl = path.posix.normalize(decodedUrl);
  const normSegments = normalizedUrl.split('/').filter(Boolean);
  if (normSegments.some(seg => seg === '..' || seg.startsWith('.'))) {
    res.writeHead(403, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Forbidden');
  }

  let filePath = null;
  let isHtml = false;
  let noStore = false;
  let noIndex = false;
  let overrideExt = null;

  if (normalizedUrl === '/' || normalizedUrl === '/index.html') {
    filePath = path.join(ROOT, 'index.html');
    isHtml = true;
  } else if (
    normalizedUrl === '/admin' ||
    normalizedUrl === '/admin/' ||
    normalizedUrl === '/admin.html' ||
    normalizedUrl === '/dashboard' ||
    normalizedUrl === '/dashboard/'
  ) {
    filePath = path.join(ROOT, 'admin.html');
    isHtml = true;
    noStore = true;
    noIndex = true;
  } else if (normalizedUrl === '/favicon.ico') {
    filePath = path.join(ROOT, 'assets', 'favicon.svg');
    overrideExt = '.svg';
  } else if (normalizedUrl.startsWith('/assets/')) {
    const rel = normalizedUrl.slice('/assets/'.length);
    const lowerRel = rel.toLowerCase();
    const ext = path.posix.extname(lowerRel);
    const allowedAssetsExts = new Set(['.js', '.mjs', '.css', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.woff2', '.woff']);
    const isBlockedAsset = lowerRel.endsWith('.test.js') || lowerRel.endsWith('.test.mjs') || lowerRel.endsWith('.map');
    const isAllowedJson = normalizedUrl === '/assets/publicCatalog.json';
    if (!isBlockedAsset && (allowedAssetsExts.has(ext) || isAllowedJson)) {
      const assetsRoot = path.resolve(ROOT, 'assets');
      const resolved = path.resolve(assetsRoot, rel);
      if (resolved.startsWith(assetsRoot + path.sep)) {
        filePath = resolved;
      }
    }
  } else if (normalizedUrl.startsWith('/public/')) {
    const rel = normalizedUrl.slice('/public/'.length);
    const ext = path.posix.extname(rel.toLowerCase());
    const allowedPublicExts = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff2', '.woff']);
    if (allowedPublicExts.has(ext)) {
      const publicRoot = path.resolve(ROOT, 'public');
      const resolved = path.resolve(publicRoot, rel);
      if (resolved.startsWith(publicRoot + path.sep)) {
        filePath = resolved;
      }
    }
  } else if (normalizedUrl.startsWith('/src/assets/images/')) {
    const rel = normalizedUrl.slice('/src/assets/images/'.length);
    const ext = path.posix.extname(rel.toLowerCase());
    const allowedImageExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.svg']);
    if (allowedImageExts.has(ext)) {
      const imagesRoot = path.resolve(ROOT, 'src', 'assets', 'images');
      const resolved = path.resolve(imagesRoot, rel);
      if (resolved.startsWith(imagesRoot + path.sep)) {
        filePath = resolved;
      }
    }
  }

  if (!filePath) {
    res.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      ...getSecurityHeaders(req)
    });
    return res.end('Not Found');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        ...getSecurityHeaders(req)
      });
      return res.end('Not Found');
    }
    const ext = overrideExt || path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': noStore ? 'no-store' : 'no-cache',
      ...getSecurityHeaders(req, { isHtml, noStore, noIndex })
    });
    if (req.method === 'HEAD') {
      return res.end();
    }
    fs.createReadStream(filePath).pipe(res);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Nefertum Luxury Fragrance House running at http://localhost:${PORT}/`);
  });
}

module.exports = server;
