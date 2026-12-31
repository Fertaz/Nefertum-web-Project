const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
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
  "img-src 'self' data: blob: https://fimgs.net https://*.googleusercontent.com https://lh3.googleusercontent.com",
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

const HOST_HEADER_RE = /^(\[[0-9a-fA-F:]+\]|[A-Za-z0-9.-]+)(?::\d{1,5})?$/;
const DEFAULT_VALID_HOST = Object.freeze({ ok: true, host: 'localhost' });
const INVALID_HOST_RESULT = Object.freeze({ ok: false, error: 'Invalid Host header' });
const VALIDATED_HOST_CACHE_MAX = 256;
const VALIDATED_HOST_CACHE = new Map();

function getValidatedHost(req) {
  const rawHost = req?.headers?.host;
  if (rawHost === undefined || rawHost === null) {
    return DEFAULT_VALID_HOST;
  }
  const trimmed = (typeof rawHost === 'string' ? rawHost : String(rawHost)).trim();
  if (trimmed === '') {
    return DEFAULT_VALID_HOST;
  }
  const cached = VALIDATED_HOST_CACHE.get(trimmed);
  if (cached !== undefined) {
    return cached;
  }
  if (!HOST_HEADER_RE.test(trimmed)) {
    return INVALID_HOST_RESULT;
  }
  try {
    const parsed = new URL(`http://${trimmed}`);
    if (!parsed.hostname || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      return INVALID_HOST_RESULT;
    }
    const result = Object.freeze({ ok: true, host: trimmed });
    if (VALIDATED_HOST_CACHE.size >= VALIDATED_HOST_CACHE_MAX) {
      VALIDATED_HOST_CACHE.delete(VALIDATED_HOST_CACHE.keys().next().value);
    }
    VALIDATED_HOST_CACHE.set(trimmed, result);
    return result;
  } catch (_) {
    return INVALID_HOST_RESULT;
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

const PROTO_HTTPS_ONLY = new Set(['https:']);
const PROTO_HTTP_AND_HTTPS = new Set(['https:', 'http:']);
const PROTO_HTTP_ONLY = new Set(['http:']);

function getAllowedRequestProtocols(req) {
  if (req?.socket?.encrypted) {
    return PROTO_HTTPS_ONLY;
  }
  if (
    process.env.TRUST_PROXY === '1' &&
    String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() === 'https'
  ) {
    return PROTO_HTTP_AND_HTTPS;
  }
  return PROTO_HTTP_ONLY;
}

function normalizeSocketLocalHost(addr) {
  if (!addr) return '';
  let clean = String(addr).trim().toLowerCase();
  if (clean.startsWith('::ffff:')) clean = clean.slice(7);
  if (clean.includes(':') && !clean.startsWith('[')) clean = `[${clean}]`;
  return clean;
}

const BASE_ALLOWED_HOSTS = Object.freeze(['localhost', '127.0.0.1', '[::1]', '::1']);
const LOWER_HOST_HEADER_RE = /^(\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::\d{1,5})?$/;
const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let cachedEnvAllowedHosts;
let cachedEnvPublicHost;
let cachedEnvHost;
let cachedEnvAllowedOrigins;
let cachedAllowedHostsSet = null;

function getConfiguredAllowedHosts() {
  const envAllowedHosts = process.env.ALLOWED_HOSTS;
  const envPublicHost = process.env.PUBLIC_HOST;
  const envHost = process.env.HOST;
  const envAllowedOrigins = process.env.ALLOWED_ORIGINS;
  if (
    cachedAllowedHostsSet !== null &&
    cachedEnvAllowedHosts === envAllowedHosts &&
    cachedEnvPublicHost === envPublicHost &&
    cachedEnvHost === envHost &&
    cachedEnvAllowedOrigins === envAllowedOrigins
  ) {
    return cachedAllowedHostsSet;
  }
  const set = new Set(BASE_ALLOWED_HOSTS);
  for (const raw of [envAllowedHosts, envPublicHost, envHost]) {
    if (!raw) continue;
    for (const part of String(raw).split(',')) {
      const item = part.trim().toLowerCase();
      if (item) set.add(item);
    }
  }
  if (envAllowedOrigins) {
    for (const rawOrigin of String(envAllowedOrigins).split(',')) {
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
  }
  cachedEnvAllowedHosts = envAllowedHosts;
  cachedEnvPublicHost = envPublicHost;
  cachedEnvHost = envHost;
  cachedEnvAllowedOrigins = envAllowedOrigins;
  cachedAllowedHostsSet = set;
  return set;
}

let cachedParsedAllowedOriginsRaw;
let cachedParsedAllowedOrigins = null;

function getParsedAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS;
  if (cachedParsedAllowedOrigins !== null && cachedParsedAllowedOriginsRaw === raw) {
    return cachedParsedAllowedOrigins;
  }
  const origins = new Set();
  const hosts = new Set();
  let hasEntries = false;
  if (raw) {
    const parts = String(raw).split(',');
    for (let i = 0; i < parts.length; i++) {
      const entry = parts[i].trim();
      if (!entry) continue;
      hasEntries = true;
      if (/^https?:\/\//i.test(entry)) {
        try {
          origins.add(new URL(entry).origin);
        } catch (_) {}
      } else {
        try {
          const u = new URL(`http://${entry}`);
          if (!u.username && !u.password && u.pathname === '/' && !u.search && !u.hash) {
            hosts.add(u.host.toLowerCase());
          }
        } catch (_) {}
      }
    }
  }
  cachedParsedAllowedOriginsRaw = raw;
  cachedParsedAllowedOrigins = { hasEntries, origins, hosts };
  return cachedParsedAllowedOrigins;
}

function isAllowedHost(rawHost, req = null) {
  if (!rawHost) return false;
  const hostStr = String(rawHost).trim().toLowerCase();
  if (!LOWER_HOST_HEADER_RE.test(hostStr)) return false;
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

  const exactMatch = allowedHosts.has(hostStr) || (localAddr !== '' && hostStr === localAddr);
  const hostOnlyMatch = allowedHosts.has(hostname) || (localAddr !== '' && hostname === localAddr);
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
  const allowedOrigins = getParsedAllowedOrigins();
  if (allowedOrigins.hasEntries) {
    if (allowedOrigins.origins.has(parsed.origin)) return true;
    if (allowedOrigins.hosts.has(parsed.host.toLowerCase()) && allowedProtocols.has(parsed.protocol)) {
      return true;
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
  if (!MUTATION_METHODS.has(method)) return false;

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
const RATE_LIMIT_MAX_ENTRIES = 10000;
const RATE_LIMIT_PRUNE_INTERVAL_MS = 60 * 1000;
const RATE_LIMIT_PRUNE_EVERY_INSERTS = 1000;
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
const rateLimitMeta = new WeakMap();

function getRateLimitMeta(map) {
  let meta = rateLimitMeta.get(map);
  if (!meta) {
    meta = { lastPruneAt: 0, opsSincePrune: 0 };
    rateLimitMeta.set(map, meta);
  }
  return meta;
}

function pruneExpiredRateLimits(map, now, { force = false } = {}) {
  const meta = getRateLimitMeta(map);
  meta.opsSincePrune++;
  const shouldSweep =
    force ||
    (map.size > 100 && (
      meta.opsSincePrune >= RATE_LIMIT_PRUNE_EVERY_INSERTS ||
      now - meta.lastPruneAt >= RATE_LIMIT_PRUNE_INTERVAL_MS
    ));
  if (!shouldSweep) return;
  meta.lastPruneAt = now;
  meta.opsSincePrune = 0;
  for (const [ip, record] of map) {
    if (now > record.resetAt) {
      map.delete(ip);
    }
  }
}

function enforceRateLimitCap(map, key, now) {
  if (map.size < RATE_LIMIT_MAX_ENTRIES || map.has(key)) return;
  const meta = getRateLimitMeta(map);
  if (now - meta.lastPruneAt >= 1000) {
    pruneExpiredRateLimits(map, now, { force: true });
  }
  while (map.size >= RATE_LIMIT_MAX_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function peekRateLimit(bucket, key, max, windowMs = RATE_LIMIT_WINDOW_MS) {
  const now = Date.now();
  const record = bucket.get(key);
  if (!record || now > record.resetAt) {
    if (record) bucket.delete(key);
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
    if (record) bucket.delete(key);
    enforceRateLimitCap(bucket, key, now);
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
    if (record) bucket.delete(ip);
    enforceRateLimitCap(bucket, ip, now);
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

const BDT_FORMATTER = new Intl.NumberFormat('en-BD');

function formatBdt(n) {
  return '৳' + BDT_FORMATTER.format(Math.round(Number(n) || 0));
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


const SERVER_HEADERS_TIMEOUT_MS = 10_000;
const SERVER_REQUEST_TIMEOUT_MS = 30_000;
const SERVER_KEEP_ALIVE_TIMEOUT_MS = 5_000;
const SERVER_CONNECTIONS_CHECKING_INTERVAL_MS = 1_000;
const DEFAULT_BODY_TIMEOUT_MS = 15_000;

function readBody(req, { allowString = false, timeoutMs } = {}) {
  const configuredTimeout = typeof server !== 'undefined' && Number.isFinite(server?.bodyTimeoutMs) && server.bodyTimeoutMs > 0
    ? server.bodyTimeoutMs
    : DEFAULT_BODY_TIMEOUT_MS;
  const effectiveTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0
    ? timeoutMs
    : configuredTimeout;

  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    let timer = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      chunks.length = 0;
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('close', onClose);
    };

    const finishResolve = (value) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onData = (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > 2e6) {
        const sizeErr = new Error('Payload too large');
        sizeErr.statusCode = 413;
        finishReject(sizeErr);
        req.destroy();
        return;
      }
      chunks.push(buf);
    };

    const onEnd = () => {
      if (settled) return;
      if (totalBytes === 0) return finishResolve({});
      try {
        const data = (chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, totalBytes)).toString('utf8');
        chunks.length = 0;
        const parsed = JSON.parse(data);
        if (hasReservedProtoKeysDeep(parsed)) {
          const err = new Error('Reserved object key is not permitted');
          err.statusCode = 400;
          return finishReject(err);
        }
        const isPlainObject = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
        if (!isPlainObject && !(allowString && typeof parsed === 'string')) {
          const err = new Error('Invalid JSON object payload');
          err.statusCode = 400;
          return finishReject(err);
        }
        finishResolve(parsed);
      } catch (err) {
        const parseErr = new Error('Invalid JSON payload');
        parseErr.statusCode = 400;
        finishReject(parseErr);
      }
    };

    const onError = (err) => {
      finishReject(err);
    };

    const onClose = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (!settled && !req.complete) {
        const abortErr = new Error('Request aborted');
        abortErr.statusCode = 400;
        finishReject(abortErr);
      }
    };

    timer = setTimeout(() => {
      if (settled) return;
      const timeoutErr = new Error('Request Timeout');
      timeoutErr.statusCode = 408;
      const res = req._res || req.res;
      finishReject(timeoutErr);
      if (res && !res.destroyed && !res.writableEnded) {
        // Ask Node HTTP to emit Connection: close and release the socket cleanly after flushing 408 JSON.
        res.shouldKeepAlive = false;
        if (typeof req.pause === 'function') req.pause();
      } else if (typeof req.destroy === 'function') {
        req.destroy();
      }
    }, effectiveTimeoutMs);

    req.on('data', onData);
    req.on('end', onEnd);
    // Keep error listener attached so async errors emitted after destroy cannot crash the process.
    req.on('error', onError);
    req.on('close', onClose);

  });
}

const MIN_COMPRESS_BYTES = 1024;
const STATIC_COMPRESS_MAX_BYTES = 16 * 1024 * 1024;
const STATIC_CACHE_MAX_BYTES = 32 * 1024 * 1024;
const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.svg', '.json']);
const STATIC_MAX_AGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.ico', '.woff2', '.woff', '.svg']);
const staticCompressedCache = new Map();
const staticInFlightCompress = new Map();
let staticCompressedCacheBytes = 0;

function negotiateEncoding(req) {
  const header = req && req.headers ? req.headers['accept-encoding'] : '';
  if (!header) return null;
  let brQ = -1;
  let gzipQ = -1;
  let wildcardQ = -1;
  const parts = String(header).split(',');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (!part) continue;
    const segs = part.split(';');
    const coding = segs[0].trim().toLowerCase();
    let q = 1;
    for (let j = 1; j < segs.length; j++) {
      const m = segs[j].trim().match(/^q\s*=\s*([0-9.]+)$/i);
      if (m) {
        const parsed = Number(m[1]);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) q = parsed;
        else q = 0;
      }
    }
    if (coding === 'br') brQ = q;
    else if (coding === 'gzip') gzipQ = q;
    else if (coding === '*') wildcardQ = q;
  }
  const effectiveBr = brQ >= 0 ? brQ : wildcardQ;
  const effectiveGzip = gzipQ >= 0 ? gzipQ : wildcardQ;
  if (effectiveBr <= 0 && effectiveGzip <= 0) return null;
  return effectiveBr >= effectiveGzip ? 'br' : 'gzip';
}

function appendVaryHeader(headers, token) {
  const lowerToken = token.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === 'vary') {
      const existing = String(headers[key] || '');
      const tokens = existing.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      if (!tokens.includes('*') && !tokens.includes(lowerToken)) {
        headers[key] = existing ? `${existing}, ${token}` : token;
      }
      return;
    }
  }
  headers['Vary'] = token;
}

function hasHeaderCaseInsensitive(headers, name) {
  const target = name.toLowerCase();
  return Object.keys(headers).some(k => k.toLowerCase() === target);
}

function buildWeakEtag(stats) {
  return `W/"${stats.size.toString(16)}-${Math.floor(stats.mtimeMs).toString(16)}"`;
}

function stripWeakPrefix(tag) {
  const trimmed = tag.trim();
  return trimmed.startsWith('W/') || trimmed.startsWith('w/') ? trimmed.slice(2).trim() : trimmed;
}

function isNotModified(req, etag, mtimeMs) {
  const inm = req.headers['if-none-match'];
  if (inm !== undefined) {
    const target = stripWeakPrefix(etag);
    const rawTags = String(inm).split(',');
    for (const rawTag of rawTags) {
      const t = rawTag.trim();
      if (!t) continue;
      if (t === '*' || stripWeakPrefix(t) === target) return true;
    }
    return false;
  }
  const ims = req.headers['if-modified-since'];
  if (ims !== undefined) {
    const imsMs = Date.parse(String(ims));
    if (Number.isFinite(imsMs) && Math.floor(mtimeMs / 1000) <= Math.floor(imsMs / 1000)) {
      return true;
    }
  }
  return false;
}

function compressBufferAsync(buf, encoding, { staticAsset = false } = {}, cb) {
  if (encoding === 'br') {
    const quality = staticAsset ? 6 : 4;
    zlib.brotliCompress(buf, {
      params: {
        [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
        [zlib.constants.BROTLI_PARAM_QUALITY]: quality,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length
      }
    }, cb);
  } else if (encoding === 'gzip') {
    zlib.gzip(buf, { level: 6 }, cb);
  } else {
    cb(null, buf);
  }
}

function getStaticCacheEntry(cacheKey) {
  const entry = staticCompressedCache.get(cacheKey);
  if (!entry) return null;
  // Refresh LRU recency
  staticCompressedCache.delete(cacheKey);
  staticCompressedCache.set(cacheKey, entry);
  return entry;
}

function setStaticCacheEntry(cacheKey, filePath, encoding, entry) {
  const size = entry.buf.length;
  if (size > STATIC_CACHE_MAX_BYTES / 2) return;
  // Evict stale versions of the same filePath + encoding
  for (const [k, v] of staticCompressedCache) {
    if (v.filePath === filePath && v.encoding === encoding && k !== cacheKey) {
      staticCompressedCacheBytes -= v.buf.length;
      staticCompressedCache.delete(k);
    }
  }
  if (staticCompressedCache.has(cacheKey)) {
    staticCompressedCacheBytes -= staticCompressedCache.get(cacheKey).buf.length;
    staticCompressedCache.delete(cacheKey);
  }
  while (staticCompressedCacheBytes + size > STATIC_CACHE_MAX_BYTES && staticCompressedCache.size > 0) {
    const oldestKey = staticCompressedCache.keys().next().value;
    const oldestVal = staticCompressedCache.get(oldestKey);
    staticCompressedCacheBytes -= oldestVal.buf.length;
    staticCompressedCache.delete(oldestKey);
  }
  staticCompressedCache.set(cacheKey, { ...entry, filePath, encoding });
  staticCompressedCacheBytes += size;
}

function getOrCompressStaticFile(filePath, stats, encoding, cacheKey) {
  const cached = getStaticCacheEntry(cacheKey);
  if (cached) return Promise.resolve(cached);
  const inFlight = staticInFlightCompress.get(cacheKey);
  if (inFlight) return inFlight;

  const promise = new Promise((resolve, reject) => {
    fs.readFile(filePath, (readErr, rawBuf) => {
      if (readErr) return reject(readErr);
      compressBufferAsync(rawBuf, encoding, { staticAsset: true }, (compErr, compBuf) => {
        if (!compErr && compBuf && compBuf.length < rawBuf.length) {
          const entry = { buf: compBuf, identity: false };
          setStaticCacheEntry(cacheKey, filePath, encoding, entry);
          resolve(entry);
        } else {
          const entry = { buf: rawBuf, identity: true };
          setStaticCacheEntry(cacheKey, filePath, encoding, entry);
          resolve(entry);
        }
      });
    });
  }).finally(() => {
    staticInFlightCompress.delete(cacheKey);
  });

  staticInFlightCompress.set(cacheKey, promise);
  return promise;
}

function sendJson(res, statusCode, payload, extraHeaders = {}, req = null) {
  const activeReq = req || res._req || null;
  const isHead = Boolean(activeReq && String(activeReq.method || 'GET').toUpperCase() === 'HEAD');
  const rawBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...getSecurityHeaders(activeReq),
    ...extraHeaders
  };

  if (rawBuf.length >= MIN_COMPRESS_BYTES && !hasHeaderCaseInsensitive(headers, 'content-encoding')) {
    appendVaryHeader(headers, 'Accept-Encoding');
    const encoding = negotiateEncoding(activeReq);
    if (encoding) {
      return compressBufferAsync(rawBuf, encoding, { staticAsset: false }, (err, compBuf) => {
        if (res.writableEnded || res.destroyed) return;
        if (!err && compBuf && compBuf.length < rawBuf.length) {
          headers['Content-Encoding'] = encoding;
          headers['Content-Length'] = compBuf.length;
          res.writeHead(statusCode, headers);
          return res.end(isHead ? undefined : compBuf);
        }
        headers['Content-Length'] = rawBuf.length;
        res.writeHead(statusCode, headers);
        return res.end(isHead ? undefined : rawBuf);
      });
    }
  }

  headers['Content-Length'] = rawBuf.length;
  res.writeHead(statusCode, headers);
  return res.end(isHead ? undefined : rawBuf);
}

// ==================== BOUNDED HOT-READ JSON CACHE ====================
const API_CACHE_MAX_ENTRIES = 64;
const API_CACHE_MAX_BYTES = 16 * 1024 * 1024; // 16 MB total (raw + compressed buffers)
const API_CACHE_MAX_KEY_LEN = 512;
const API_COMPRESS_MIN_BYTES = 1024;
const API_DB_FILE = path.join(ROOT, 'data', 'db.json');

const apiHotCache = new Map();
let apiHotCacheBytes = 0;
let apiCacheEpoch = 0;
let catalogVersion = 0;
let apiCacheHits = 0;
let apiCacheMisses = 0;
let apiCacheEvictions = 0;

const objRefIds = new WeakMap();
let nextObjRefId = 1;

function getRefId(val) {
  if (!val || typeof val !== 'object') return 0;
  let id = objRefIds.get(val);
  if (!id) {
    id = nextObjRefId++;
    objRefIds.set(val, id);
  }
  return id;
}

function getDbFileSignature() {
  try {
    const st = fs.statSync(API_DB_FILE);
    return `${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`;
  } catch (_) {
    return 'missing';
  }
}

function getLastItemSignature(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return '0';
  const last = arr[arr.length - 1];
  if (!last || typeof last !== 'object') return String(arr.length);
  return `${arr.length}:${last.id || ''}:${last.updatedAt || last.placedAt || last.createdAt || ''}:${last.status || ''}:${last.sellPriceBdt ?? ''}`;
}

function getCatalogVersionKey(currentDb) {
  const products = currentDb && Array.isArray(currentDb.products) ? currentDb.products : null;
  const stock = currentDb && currentDb.stock ? currentDb.stock : null;
  const writeEpoch = typeof db.getDbWriteEpoch === 'function' ? db.getDbWriteEpoch() : 0;
  return `e${apiCacheEpoch}:w${writeEpoch}:c${catalogVersion}:d${getRefId(currentDb)}:p${getRefId(products)}:${getLastItemSignature(products)}:s${getRefId(stock)}:f${getDbFileSignature()}`;
}

function getAdminProductsVersionKey(currentDb, role) {
  const orders = currentDb && Array.isArray(currentDb.orders) ? currentDb.orders : null;
  const reviews = currentDb && Array.isArray(currentDb.reviews) ? currentDb.reviews : null;
  const hourBucket = Math.floor(Date.now() / 3600000);
  return `${getCatalogVersionKey(currentDb)}:r${role}:o${getRefId(orders)}:${getLastItemSignature(orders)}:v${getRefId(reviews)}:${getLastItemSignature(reviews)}:h${hourBucket}`;
}

function getConfigVersionKey(currentDb) {
  const settings = currentDb && currentDb.settings ? currentDb.settings : null;
  const bkash = process.env.NEFERTUM_BKASH_MERCHANT || '';
  const nagad = process.env.NEFERTUM_NAGAD_MERCHANT || '';
  return `e${apiCacheEpoch}:d${getRefId(currentDb)}:t${getRefId(settings)}:f${getDbFileSignature()}:b${bkash}:n${nagad}`;
}

function getEntryBytes(entry) {
  return entry.raw.length + (entry.br ? entry.br.length : 0) + (entry.gzip ? entry.gzip.length : 0);
}

function deleteApiHotCacheEntry(key) {
  const existing = apiHotCache.get(key);
  if (!existing) return false;
  apiHotCacheBytes -= existing.totalBytes;
  if (apiHotCacheBytes < 0) apiHotCacheBytes = 0;
  apiHotCache.delete(key);
  return true;
}

function evictApiHotCacheIfNeeded() {
  while (apiHotCache.size > API_CACHE_MAX_ENTRIES || apiHotCacheBytes > API_CACHE_MAX_BYTES) {
    const oldestKey = apiHotCache.keys().next().value;
    if (oldestKey === undefined) break;
    deleteApiHotCacheEntry(oldestKey);
    apiCacheEvictions++;
  }
}

function bumpApiCacheEpoch() {
  apiCacheEpoch++;
  apiHotCache.clear();
  apiHotCacheBytes = 0;
}

function negotiateHotCacheEncoding(acceptEncodingHeader) {
  if (!acceptEncodingHeader) return 'identity';
  const raw = String(acceptEncodingHeader).toLowerCase();
  if (!raw.includes('br') && !raw.includes('gzip')) return 'identity';

  let brQ = null;
  let gzipQ = null;
  const parts = raw.split(',');
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i].trim();
    if (!seg) continue;
    const sub = seg.split(';');
    const name = sub[0].trim();
    if (name !== 'br' && name !== 'gzip') continue;
    let q = 1;
    for (let j = 1; j < sub.length; j++) {
      const param = sub[j].trim();
      if (param.startsWith('q=')) {
        const parsed = Number(param.slice(2).trim());
        q = Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : 0;
        break;
      }
    }
    if (name === 'br') brQ = brQ === null ? q : Math.max(brQ, q);
    if (name === 'gzip') gzipQ = gzipQ === null ? q : Math.max(gzipQ, q);
  }

  const effBr = brQ === null ? 0 : brQ;
  const effGz = gzipQ === null ? 0 : gzipQ;
  if (effBr > 0 && effBr >= effGz) return 'br';
  if (effGz > 0) return 'gzip';
  return 'identity';
}

function ifNoneMatchMatches(headerVal, etag) {
  if (!headerVal || !etag) return false;
  const raw = String(headerVal).trim();
  if (!raw) return false;
  if (raw === '*') return true;
  const target = etag.replace(/^W\//, '');
  const parts = raw.split(',');
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i].trim();
    if (!token) continue;
    if (token === '*') return true;
    if (token.replace(/^W\//, '') === target) return true;
  }
  return false;
}

function compressBuffer(rawBuf, encoding) {
  if (encoding === 'br') {
    return zlib.brotliCompressSync(rawBuf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
    });
  }
  if (encoding === 'gzip') {
    return zlib.gzipSync(rawBuf, { level: 6 });
  }
  return rawBuf;
}

function buildHotCacheEntry(versionKey, payload) {
  const raw = Buffer.from(JSON.stringify(payload), 'utf8');
  const hash = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16);
  const etag = `W/"${raw.length}-${hash}"`;
  return {
    versionKey,
    raw,
    br: null,
    gzip: null,
    etag,
    totalBytes: raw.length
  };
}

function getCanonicalCatalogQueryKey(searchParams) {
  const entries = Array.from(searchParams.entries())
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)));
  return new URLSearchParams(entries).toString();
}

function sendCachedJson(req, res, cacheKey, versionKey, computePayload, extraHeaders = {}) {
  const canCache = typeof cacheKey === 'string' && cacheKey.length <= API_CACHE_MAX_KEY_LEN;
  let entry = null;

  if (canCache) {
    const existing = apiHotCache.get(cacheKey);
    if (existing && existing.versionKey === versionKey) {
      // Refresh LRU position (O(1) delete + re-insert on Map)
      apiHotCache.delete(cacheKey);
      apiHotCache.set(cacheKey, existing);
      entry = existing;
      apiCacheHits++;
    } else {
      if (existing) deleteApiHotCacheEntry(cacheKey);
      apiCacheMisses++;
      entry = buildHotCacheEntry(versionKey, computePayload());
      if (entry.totalBytes <= API_CACHE_MAX_BYTES) {
        apiHotCache.set(cacheKey, entry);
        apiHotCacheBytes += entry.totalBytes;
        evictApiHotCacheIfNeeded();
      }
    }
  } else {
    apiCacheMisses++;
    entry = buildHotCacheEntry(versionKey, computePayload());
  }

  if (ifNoneMatchMatches(req.headers['if-none-match'], entry.etag)) {
    res.writeHead(304, {
      'ETag': entry.etag,
      'Cache-Control': 'no-store',
      'Vary': 'Accept-Encoding',
      ...getSecurityHeaders(req),
      ...extraHeaders
    });
    return res.end();
  }

  const shouldCompress = entry.raw.length >= API_COMPRESS_MIN_BYTES;
  const encoding = shouldCompress ? negotiateHotCacheEncoding(req.headers['accept-encoding']) : 'identity';
  let bodyBuf = entry.raw;

  if (encoding === 'br' || encoding === 'gzip') {
    if (!entry[encoding]) {
      const compressed = compressBuffer(entry.raw, encoding);
      // Only cache compressed variant if compression actually saved bytes
      entry[encoding] = compressed.length < entry.raw.length ? compressed : entry.raw;
      if (canCache && apiHotCache.get(cacheKey) === entry) {
        const nextTotal = getEntryBytes(entry);
        const delta = nextTotal - entry.totalBytes;
        entry.totalBytes = nextTotal;
        apiHotCacheBytes += delta;
        if (entry.totalBytes > API_CACHE_MAX_BYTES) {
          deleteApiHotCacheEntry(cacheKey);
        } else {
          evictApiHotCacheIfNeeded();
        }
      }
    }
    bodyBuf = entry[encoding];
  }

  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Accept-Encoding',
    'ETag': entry.etag,
    'Content-Length': bodyBuf.length,
    ...getSecurityHeaders(req),
    ...extraHeaders
  };
  if (encoding !== 'identity' && bodyBuf !== entry.raw) {
    headers['Content-Encoding'] = encoding;
  }

  res.writeHead(200, headers);
  return res.end(bodyBuf);
}

// ==================== EPOCH-INVALIDATED DYNAMIC ROUTE CACHE ====================
const DYNAMIC_CACHE_CORE_MAX_ENTRIES = 16;
const DYNAMIC_REVIEWS_CACHE_MAX_ENTRIES = 128;
const DYNAMIC_COMMISSIONS_PAGED_CACHE_MAX_ENTRIES = 64;
const DYNAMIC_CACHE_MAX_KEY_LEN = 128;
const DYNAMIC_CACHE_COMPRESS_MIN_BYTES = 1024;
const COMMISSIONS_OPTIN_DEFAULT_LIMIT = 50;
const COMMISSIONS_OPTIN_MAX_LIMIT = 500;

let dynamicCacheEpoch = -1;
const dynamicCoreCache = new Map();
const dynamicReviewsCache = new Map();
const dynamicCommissionsPagedCache = new Map();
let dynamicCacheHits = 0;
let dynamicCacheMisses = 0;
let dynamicCacheEvictions = 0;
let dynamicCacheBypasses = 0;

function syncDynamicCacheEpoch() {
  const epoch = typeof db.getDbWriteEpoch === 'function' ? db.getDbWriteEpoch() : 0;
  if (epoch !== dynamicCacheEpoch) {
    dynamicCoreCache.clear();
    dynamicReviewsCache.clear();
    dynamicCommissionsPagedCache.clear();
    dynamicCacheEpoch = epoch;
  }
  return epoch;
}

function negotiateDynamicCacheEncoding(acceptEncodingHeader) {
  if (!acceptEncodingHeader) return 'identity';
  const raw = String(acceptEncodingHeader).toLowerCase();
  if (!raw.includes('br') && !raw.includes('gzip')) return 'identity';

  let brQ = null;
  let gzipQ = null;
  const parts = raw.split(',');
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i].trim();
    if (!seg) continue;
    const sub = seg.split(';');
    const name = sub[0].trim();
    if (name !== 'br' && name !== 'gzip') continue;
    let q = 1;
    for (let j = 1; j < sub.length; j++) {
      const param = sub[j].trim();
      if (param.startsWith('q=')) {
        const parsed = Number(param.slice(2).trim());
        q = Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : 0;
        break;
      }
    }
    if (name === 'br') brQ = brQ === null ? q : Math.max(brQ, q);
    if (name === 'gzip') gzipQ = gzipQ === null ? q : Math.max(gzipQ, q);
  }

  const effBr = brQ === null ? 0 : brQ;
  const effGz = gzipQ === null ? 0 : gzipQ;
  if (effBr > 0 && effBr >= effGz) return 'br';
  if (effGz > 0) return 'gzip';
  return 'identity';
}

function compressDynamicBuffer(rawBuf, encoding) {
  if (encoding === 'br') {
    return zlib.brotliCompressSync(rawBuf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
    });
  }
  if (encoding === 'gzip') {
    return zlib.gzipSync(rawBuf, { level: 6 });
  }
  return rawBuf;
}

function getDynamicCacheEntry(cacheMap, cacheKey, maxEntries, computePayload) {
  syncDynamicCacheEpoch();
  const existing = cacheMap.get(cacheKey);
  if (existing) {
    // Refresh LRU order in O(1) via Map delete + set
    cacheMap.delete(cacheKey);
    cacheMap.set(cacheKey, existing);
    dynamicCacheHits++;
    return existing;
  }

  dynamicCacheMisses++;
  const raw = Buffer.from(JSON.stringify(computePayload()), 'utf8');
  const entry = { raw, br: null, gzip: null };
  cacheMap.set(cacheKey, entry);
  while (cacheMap.size > maxEntries) {
    const oldestKey = cacheMap.keys().next().value;
    if (oldestKey === undefined) break;
    cacheMap.delete(oldestKey);
    dynamicCacheEvictions++;
  }
  return entry;
}

function sendDynamicCacheEntry(req, res, entry, statusCode = 200) {
  const encoding = entry.raw.length >= DYNAMIC_CACHE_COMPRESS_MIN_BYTES
    ? negotiateDynamicCacheEncoding(req.headers['accept-encoding'])
    : 'identity';
  let bodyBuf = entry.raw;
  if (encoding === 'br' || encoding === 'gzip') {
    if (!entry[encoding]) {
      const compressed = compressDynamicBuffer(entry.raw, encoding);
      entry[encoding] = compressed.length < entry.raw.length ? compressed : entry.raw;
    }
    bodyBuf = entry[encoding];
  }
  const isCompressed = (encoding === 'br' || encoding === 'gzip') && bodyBuf !== entry.raw;
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Accept-Encoding',
    'Content-Length': bodyBuf.length,
    ...getSecurityHeaders(req)
  };
  if (isCompressed) {
    headers['Content-Encoding'] = encoding;
  }
  res.writeHead(statusCode, headers);
  if (req.method === 'HEAD') {
    return res.end();
  }
  return res.end(bodyBuf);
}

function sendDynamicCachedJson(req, res, cacheMap, cacheKey, maxEntries, computePayload) {
  const entry = getDynamicCacheEntry(cacheMap, cacheKey, maxEntries, computePayload);
  return sendDynamicCacheEntry(req, res, entry, 200);
}

function getDynamicCacheStats() {
  return {
    epoch: dynamicCacheEpoch,
    dbEpoch: typeof db.getDbWriteEpoch === 'function' ? db.getDbWriteEpoch() : 0,
    coreSize: dynamicCoreCache.size,
    coreMaxEntries: DYNAMIC_CACHE_CORE_MAX_ENTRIES,
    reviewsSize: dynamicReviewsCache.size,
    reviewsMaxEntries: DYNAMIC_REVIEWS_CACHE_MAX_ENTRIES,
    commissionsPagedSize: dynamicCommissionsPagedCache.size,
    commissionsPagedMaxEntries: DYNAMIC_COMMISSIONS_PAGED_CACHE_MAX_ENTRIES,
    hits: dynamicCacheHits,
    misses: dynamicCacheMisses,
    evictions: dynamicCacheEvictions,
    bypasses: dynamicCacheBypasses
  };
}

function hasOnlyAllowedQueryParams(searchParams, allowedKeys) {
  const seen = new Set();
  for (const key of searchParams.keys()) {
    if (!allowedKeys.has(key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

function parseCommissionsOptInPagination(searchParams) {
  const hasLimit = searchParams.has('limit');
  const hasOffset = searchParams.has('offset');
  if (!hasLimit && !hasOffset) return null;
  const rawLimit = hasLimit ? Number.parseInt(searchParams.get('limit'), 10) : NaN;
  const rawOffset = hasOffset ? Number.parseInt(searchParams.get('offset'), 10) : NaN;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(COMMISSIONS_OPTIN_MAX_LIMIT, Math.max(1, rawLimit))
    : COMMISSIONS_OPTIN_DEFAULT_LIMIT;
  const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;
  return { limit, offset };
}

function paginateCommissionsList(items, pagination) {
  const total = items.length;
  const { limit, offset } = pagination;
  const sliced = items.slice(offset, offset + limit);
  const page = Math.floor(offset / limit) + 1;
  const totalPages = Math.ceil(total / limit);
  return {
    items: sliced,
    pagination: {
      page,
      limit,
      offset,
      total,
      totalPages,
      hasMore: offset + sliced.length < total
    }
  };
}

function parseCookies(req) {
  const list = {};
  const rc = req.headers.cookie;
  if (!rc) return list;
  const len = rc.length;
  let start = 0;
  while (start <= len) {
    let end = rc.indexOf(';', start);
    if (end === -1) end = len;
    const eq = rc.indexOf('=', start);
    let key;
    let rawVal;
    if (eq !== -1 && eq < end) {
      key = rc.slice(start, eq).trim();
      rawVal = rc.slice(eq + 1, end);
    } else {
      key = rc.slice(start, end).trim();
      rawVal = '';
    }
    if (rawVal.indexOf('%') !== -1) {
      try {
        list[key] = decodeURIComponent(rawVal);
      } catch (_) {
        list[key] = rawVal;
      }
    } else {
      list[key] = rawVal;
    }
    start = end + 1;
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
  req._res = res;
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
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      const origEnd = res.end.bind(res);
      let epochBumped = false;
      res.end = function (...args) {
        if (!epochBumped && res.statusCode >= 200 && res.statusCode < 400) {
          epochBumped = true;
          bumpApiCacheEpoch();
        }
        return origEnd(...args);
      };
    }
    try {
      // 0a. Public Catalog List & Search API
      if (req.method === 'GET' && cleanUrl === '/api/catalog') {
        const urlObj = parseApiUrl(req, safeHost);
        const currentDb = db.loadDb();
        const canonicalQuery = getCanonicalCatalogQueryKey(urlObj.searchParams);
        const cacheKey = `GET:/api/catalog?${canonicalQuery}`;
        const versionKey = getCatalogVersionKey(currentDb);
        return sendCachedJson(req, res, cacheKey, versionKey, () => {
          const params = Object.fromEntries(urlObj.searchParams.entries());
          const result = catalogService.queryCatalog(params, {
            dbProducts: currentDb.products || [],
            excludeAdditionIds: Object.keys(db.CATALOG_PRICES)
          });
          if (Array.isArray(result.items)) {
            result.items = result.items.map(({ costs, costStorePriceBdt, costRegularPriceBdt, costPerMlBdt, ...pub }) => pub);
          }
          return { ok: true, ...result };
        });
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
        const versionKey = getCatalogVersionKey(currentDb);
        return sendCachedJson(req, res, 'GET:/api/catalog-meta', versionKey, () => {
          const meta = catalogService.getCatalogMeta({
            dbProducts: currentDb.products || [],
            excludeAdditionIds: Object.keys(db.CATALOG_PRICES)
          });
          return {
            ok: true,
            counts: meta.counts,
            brands: meta.brands,
            accords: meta.accords,
            accordStats: meta.accordStats
          };
        });
      }

      // 0e. Public Storefront Configuration (Merchant Wallets & Delivery Config)
      if (req.method === 'GET' && cleanUrl === '/api/config') {
        const currentDb = db.loadDb();
        const versionKey = getConfigVersionKey(currentDb);
        return sendCachedJson(req, res, 'GET:/api/config', versionKey, () => {
          const delivery = db.getPublicDeliveryConfig();
          return {
            ok: true,
            merchants: {
              bkash: process.env.NEFERTUM_BKASH_MERCHANT || '01712-345678',
              nagad: process.env.NEFERTUM_NAGAD_MERCHANT || '01912-876543'
            },
            delivery,
            deliveryDhaka: delivery.deliveryDhaka,
            deliveryOutside: delivery.deliveryOutside,
            freeDeliveryThreshold: delivery.freeDeliveryThreshold
          };
        });
      }

      // 0f. Public Brands Directory API
      if (req.method === 'GET' && cleanUrl === '/api/brands') {
        const urlObj = parseApiUrl(req, safeHost);
        const detailed = urlObj.searchParams.get('detailed') === 'true';
        const currentDb = db.loadDb();
        const cacheKey = detailed ? 'GET:/api/brands?detailed=true' : 'GET:/api/brands';
        const versionKey = getCatalogVersionKey(currentDb);
        return sendCachedJson(req, res, cacheKey, versionKey, () => {
          const brands = catalogService.getAllBrands();
          const payload = { ok: true, total: brands.length, brands };
          if (detailed) {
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
          return payload;
        });
      }

      // 0g. Public Accords Directory API
      if (req.method === 'GET' && cleanUrl === '/api/accords') {
        const currentDb = db.loadDb();
        const versionKey = getCatalogVersionKey(currentDb);
        return sendCachedJson(req, res, 'GET:/api/accords', versionKey, () => {
          const accords = catalogService.getAllAccords();
          return {
            ok: true,
            total: accords.length,
            accords,
            accordStats: catalogService.getDetailedAccords()
          };
        });
      }

      // 0h. Admin Catalog Reload / Re-import
      if (req.method === 'POST' && cleanUrl === '/api/catalog/import') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        catalogService.loadCatalogs();
        catalogVersion++;
        bumpApiCacheEpoch();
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
        const user = await db.registerUserAsync(body);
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
        const user = await db.authenticateUserAsync(cleanEmail, body.password);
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
        const urlObj = parseApiUrl(req, safeHost);
        const isStaff = session.role === 'admin' || session.role === 'worker';
        if (isStaff && urlObj.searchParams.size === 0) {
          return sendDynamicCachedJson(
            req,
            res,
            dynamicCoreCache,
            'orders:staff',
            DYNAMIC_CACHE_CORE_MAX_ENTRIES,
            () => ({ ok: true, orders: db.getOrders(session.userId, session.role) })
          );
        }
        dynamicCacheBypasses++;
        const orders = db.getOrders(session.userId, session.role);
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
        if (urlObj.searchParams.size === 0) {
          return sendDynamicCachedJson(
            req,
            res,
            dynamicCoreCache,
            'chat_threads:staff',
            DYNAMIC_CACHE_CORE_MAX_ENTRIES,
            () => ({ ok: true, threads: db.getConciergeThreads(session.role) })
          );
        }
        dynamicCacheBypasses++;
        const metaOnlyParam = String(urlObj.searchParams.get('metaOnly') || '').trim().toLowerCase();
        const isMetaOnly = metaOnlyParam === '1' || metaOnlyParam === 'true' || metaOnlyParam === 'yes';
        if (isMetaOnly) {
          const threads = db.getConciergeThreads(session.role);
          const metaThreads = threads.map(t => ({
            customerId: t.customerId,
            latestTimestamp: t.latestTimestamp,
            unreadCount: t.unreadCount,
            messageCount: Array.isArray(t.messages) ? t.messages.length : 0
          }));
          const body = JSON.stringify({ ok: true, threads: metaThreads });
          const etag = `W/"${crypto.createHash('sha1').update(session.role).update('\0').update(body).digest('base64url')}"`;
          const metaHeaders = {
            ETag: etag,
            'Cache-Control': 'private, no-cache',
            Vary: 'Authorization, Cookie',
            ...getSecurityHeaders(req)
          };
          const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
          if (ifNoneMatch) {
            const strongEtag = etag.startsWith('W/') ? etag.slice(2) : etag;
            const matches = ifNoneMatch.split(',').some(rawTag => {
              const candidate = rawTag.trim();
              if (!candidate) return false;
              if (candidate === '*') return true;
              const strongCandidate = candidate.startsWith('W/') ? candidate.slice(2) : candidate;
              return strongCandidate === strongEtag;
            });
            if (matches) {
              res.writeHead(304, metaHeaders);
              return res.end();
            }
          }
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            ...metaHeaders
          });
          return res.end(body);
        }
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
          const urlObj = parseApiUrl(req, safeHost);
          const slimFlag = urlObj.searchParams.get('slim');
          const fieldsParam = urlObj.searchParams.get('fields');
          const isSlim = slimFlag === '1' || slimFlag === 'true' || fieldsParam === 'admin';
          const pagination = parseOptInPagination(urlObj.searchParams);
          const q = parseOptInQuery(urlObj.searchParams);
          if (!pagination && !q) {
            const currentDb = db.loadDb();
            const cacheKey = `GET:/api/products:${session.role}:slim=${isSlim ? 1 : 0}`;
            const versionKey = getAdminProductsVersionKey(currentDb, session.role);
            return sendCachedJson(req, res, cacheKey, versionKey, () => ({
              ok: true,
              products: db.listAdminProducts(session.role, isSlim ? { slim: true } : undefined)
            }));
          }
          const products = db.listAdminProducts(session.role, isSlim ? { slim: true } : undefined);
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
          const urlObj = parseApiUrl(req, safeHost);
          if (urlObj.searchParams.size === 0) {
            return sendDynamicCachedJson(
              req,
              res,
              dynamicCoreCache,
              'customers:admin',
              DYNAMIC_CACHE_CORE_MAX_ENTRIES,
              () => ({ ok: true, customers: db.getCustomers(session.role) })
            );
          }
          dynamicCacheBypasses++;
          const customers = db.getCustomers(session.role);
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
      // Opt-in pagination / summaryOnly helpers (default responses stay 100% byte-identical)
      const REVIEWS_OPTIN_DEFAULT_LIMIT = 50;
      const REVIEWS_OPTIN_MAX_LIMIT = 200;

      function parseReviewsIntParam(searchParams, key) {
        if (!searchParams.has(key)) return NaN;
        const raw = searchParams.get(key);
        const trimmed = raw === null ? '' : String(raw).trim();
        if (!trimmed) return NaN;
        const n = Number(trimmed);
        return Number.isFinite(n) ? Math.trunc(n) : NaN;
      }

      function isReviewsTruthyFlag(val) {
        if (val === null || val === undefined) return false;
        const s = String(val).trim().toLowerCase();
        return s === '1' || s === 'true' || s === 'yes';
      }

      function parseReviewsOptIn(reqObj, host) {
        if (!reqObj.url || !reqObj.url.includes('?')) return null;
        const searchParams = parseApiUrl(reqObj, host).searchParams;
        const hasLimit = searchParams.has('limit');
        const hasOffset = searchParams.has('offset');
        const hasPage = searchParams.has('page');
        const summaryOnly = isReviewsTruthyFlag(searchParams.get('summaryOnly'));
        if (!hasLimit && !hasOffset && !hasPage && !summaryOnly) return null;

        if (summaryOnly) {
          return { summaryOnly: true, limit: 0, offset: 0, page: null };
        }

        const rawLimit = parseReviewsIntParam(searchParams, 'limit');
        const limit = Number.isFinite(rawLimit)
          ? Math.min(REVIEWS_OPTIN_MAX_LIMIT, Math.max(1, rawLimit))
          : REVIEWS_OPTIN_DEFAULT_LIMIT;

        let offset = 0;
        let page = null;
        if (hasOffset) {
          const rawOffset = parseReviewsIntParam(searchParams, 'offset');
          offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;
        } else if (hasPage) {
          const rawPage = parseReviewsIntParam(searchParams, 'page');
          page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
          offset = (page - 1) * limit;
        }

        return { summaryOnly: false, limit, offset, page };
      }

      function applyReviewsOptIn(summary, optIn) {
        if (!optIn) return summary;
        if (optIn.summaryOnly) {
          return {
            ...summary,
            reviews: [],
            summaryOnly: true
          };
        }
        const allReviews = Array.isArray(summary.reviews) ? summary.reviews : [];
        const total = allReviews.length;
        const sliced = allReviews.slice(optIn.offset, optIn.offset + optIn.limit);
        const page = optIn.page !== null ? optIn.page : Math.floor(optIn.offset / optIn.limit) + 1;
        const totalPages = Math.ceil(total / optIn.limit);
        return {
          ...summary,
          reviews: sliced,
          pagination: {
            page,
            limit: optIn.limit,
            offset: optIn.offset,
            total,
            totalPages,
            hasMore: optIn.offset + sliced.length < total
          }
        };
      }

      if (cleanUrl === '/api/reviews' && req.method === 'POST') {
        const clientIp = getClientIp(req);
        const rl = checkRateLimit(rateLimitBuckets.reviews, clientIp, 25);
        if (!rl.allowed) {
          return sendJson(res, 429, { ok: false, error: 'Too many review submissions. Please try again shortly.' }, {
            'Retry-After': String(rl.retryAfterSeconds)
          });
        }
        const optIn = parseReviewsOptIn(req, safeHost);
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
        const summary = optIn ? applyReviewsOptIn(result.summary, optIn) : result.summary;
        return sendJson(res, 201, { ok: true, review: result.review, summary });
      }

      const productReviewsMatch = cleanUrl.match(/^\/api\/reviews\/([^/]+)$/);
      if (productReviewsMatch && req.method === 'GET') {
        const optIn = parseReviewsOptIn(req, safeHost);
        const productId = decodeRouteParam(productReviewsMatch[1]);
        const urlObj = parseApiUrl(req, safeHost);
        if (urlObj.searchParams.size === 0 && productId.length <= DYNAMIC_CACHE_MAX_KEY_LEN) {
          return sendDynamicCachedJson(
            req,
            res,
            dynamicReviewsCache,
            `reviews:${productId}`,
            DYNAMIC_REVIEWS_CACHE_MAX_ENTRIES,
            () => ({ ok: true, ...db.getProductReviews(productId) })
          );
        }
        dynamicCacheBypasses++;
        const summary = db.getProductReviews(productId);
        const payload = optIn ? applyReviewsOptIn(summary, optIn) : summary;
        return sendJson(res, 200, { ok: true, ...payload });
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
        const urlObj = parseApiUrl(req, safeHost);
        const isStaff = session.role === 'worker' || session.role === 'admin';
        const pagination = parseCommissionsOptInPagination(urlObj.searchParams);
        const allowedKeys = new Set(['limit', 'offset']);
        const onlyPaginationKeys = hasOnlyAllowedQueryParams(urlObj.searchParams, allowedKeys);
        const hasCanonicalPaginationParams =
          (!urlObj.searchParams.has('limit') || /^\d+$/.test(String(urlObj.searchParams.get('limit')).trim())) &&
          (!urlObj.searchParams.has('offset') || /^\d+$/.test(String(urlObj.searchParams.get('offset')).trim()));

        if (isStaff && !pagination && urlObj.searchParams.size === 0) {
          return sendDynamicCachedJson(
            req,
            res,
            dynamicCoreCache,
            'commissions:staff',
            DYNAMIC_CACHE_CORE_MAX_ENTRIES,
            () => ({ ok: true, commissions: db.getCommissions(session.userId, session.role) })
          );
        }

        if (isStaff && pagination && onlyPaginationKeys && hasCanonicalPaginationParams) {
          const pagedKey = `commissions:staff:l${pagination.limit}:o${pagination.offset}`;
          return sendDynamicCachedJson(
            req,
            res,
            dynamicCommissionsPagedCache,
            pagedKey,
            DYNAMIC_COMMISSIONS_PAGED_CACHE_MAX_ENTRIES,
            () => {
              const all = db.getCommissions(session.userId, session.role);
              const paged = paginateCommissionsList(all, pagination);
              return { ok: true, commissions: paged.items, pagination: paged.pagination };
            }
          );
        }

        dynamicCacheBypasses++;
        const commissions = db.getCommissions(session.userId, session.role);
        if (pagination) {
          const paged = paginateCommissionsList(commissions, pagination);
          return sendJson(res, 200, { ok: true, commissions: paged.items, pagination: paged.pagination });
        }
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
    const isAllowedJson = normalizedUrl === '/assets/publicCatalog.json' || normalizedUrl === '/assets/bottle-images.json';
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
    // Keep no-store for sensitive admin routes; short max-age for binary media/fonts/icons;
    // no-cache + ETag/304 for HTML/JS/CSS/JSON so fixed-filename esbuild bundles never go stale on deploy.
    const cacheControl = noStore
      ? 'no-store'
      : (STATIC_MAX_AGE_EXTS.has(ext) ? 'public, max-age=3600' : 'no-cache');
    const isCompressible =
      COMPRESSIBLE_EXTS.has(ext) &&
      stats.size >= MIN_COMPRESS_BYTES &&
      stats.size <= STATIC_COMPRESS_MAX_BYTES;
    const baseHeaders = {
      'Cache-Control': cacheControl,
      ...getSecurityHeaders(req, { isHtml, noStore, noIndex })
    };
    if (isCompressible) {
      appendVaryHeader(baseHeaders, 'Accept-Encoding');
    }
    if (!noStore) {
      const etag = buildWeakEtag(stats);
      baseHeaders['ETag'] = etag;
      baseHeaders['Last-Modified'] = stats.mtime.toUTCString();
      if (isNotModified(req, etag, stats.mtimeMs)) {
        res.writeHead(304, baseHeaders);
        return res.end();
      }
    }

    const contentType = MIME[ext] || 'application/octet-stream';
    const isHead = req.method === 'HEAD';
    const encoding = isCompressible ? negotiateEncoding(req) : null;

    if (encoding) {
      const cacheKey = `${filePath}|${stats.mtimeMs}|${stats.size}|${encoding}`;
      return getOrCompressStaticFile(filePath, stats, encoding, cacheKey)
        .then((entry) => {
          if (res.writableEnded || res.destroyed) return;
          const headers = {
            ...baseHeaders,
            'Content-Type': contentType,
            'Content-Length': entry.buf.length
          };
          if (!entry.identity) {
            headers['Content-Encoding'] = encoding;
          }
          res.writeHead(200, headers);
          return res.end(isHead ? undefined : entry.buf);
        })
        .catch((readErr) => {
          if (res.writableEnded || res.destroyed) return;
          if (!res.headersSent) {
            const status = readErr && readErr.code === 'ENOENT' ? 404 : 500;
            res.writeHead(status, {
              'Content-Type': 'text/plain; charset=utf-8',
              ...getSecurityHeaders(req)
            });
            return res.end(status === 404 ? 'Not Found' : 'Internal Server Error');
          }
          res.destroy(readErr);
        });
    }

    res.writeHead(200, {
      ...baseHeaders,
      'Content-Type': contentType,
      'Content-Length': stats.size
    });
    if (isHead) {
      return res.end();
    }
    const stream = fs.createReadStream(filePath);
    let cleaned = false;
    const destroyStream = () => {
      if (!cleaned) {
        cleaned = true;
        stream.destroy();
      }
    };
    res.once('close', () => {
      if (!res.writableEnded) destroyStream();
    });
    res.once('error', destroyStream);
    stream.once('error', (streamErr) => {
      destroyStream();
      if (!res.headersSent) {
        const status = streamErr && streamErr.code === 'ENOENT' ? 404 : 500;
        res.writeHead(status, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...getSecurityHeaders(req)
        });
        res.end(status === 404 ? 'Not Found' : 'Internal Server Error');
      } else if (!res.destroyed) {
        res.destroy(streamErr);
      }
    });
    stream.pipe(res);
  });
});

server.headersTimeout = SERVER_HEADERS_TIMEOUT_MS;
server.requestTimeout = SERVER_REQUEST_TIMEOUT_MS;
server.keepAliveTimeout = SERVER_KEEP_ALIVE_TIMEOUT_MS;
server.connectionsCheckingInterval = SERVER_CONNECTIONS_CHECKING_INTERVAL_MS;
server.bodyTimeoutMs = DEFAULT_BODY_TIMEOUT_MS;
server.readBody = readBody;

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Nefertum Luxury Fragrance House running at http://localhost:${PORT}/`);
  });
}

Object.defineProperty(server, '__testHelpers', {
  value: Object.freeze({
    getValidatedHost,
    getConfiguredAllowedHosts,
    isAllowedHost,
    isAllowedOriginHeader,
    isCrossOriginMutationRejected,
    parseCookies,
    readBody,
    formatBdt,
    VALIDATED_HOST_CACHE_MAX
  }),
  enumerable: false
});

Object.defineProperty(server, '_hotReadCache', {
  enumerable: false,
  configurable: false,
  value: {
    limits: { maxEntries: API_CACHE_MAX_ENTRIES, maxBytes: API_CACHE_MAX_BYTES, compressMinBytes: API_COMPRESS_MIN_BYTES },
    getStats() {
      return {
        entries: apiHotCache.size,
        bytes: apiHotCacheBytes,
        epoch: apiCacheEpoch,
        catalogVersion,
        hits: apiCacheHits,
        misses: apiCacheMisses,
        evictions: apiCacheEvictions,
        keys: Array.from(apiHotCache.keys())
      };
    },
    clear() {
      apiHotCache.clear();
      apiHotCacheBytes = 0;
    },
    bumpEpoch() {
      bumpApiCacheEpoch();
    },
    negotiateHotCacheEncoding,
    ifNoneMatchMatches
  }
});

server.getDynamicCacheStats = getDynamicCacheStats;
server.negotiateDynamicCacheEncoding = negotiateDynamicCacheEncoding;


module.exports = server;
