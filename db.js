const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let catalogService = null;
try {
  catalogService = require('./src/catalogService.js');
} catch (_) {}

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DB_TEMP_FILE = path.join(DATA_DIR, 'db.json.tmp');
const DB_WAL_FILE = path.join(DATA_DIR, 'db.wal');

const WAL_VERSION = 1;
const WAL_COMPACT_OPS = 250;
const WAL_COMPACT_BYTES = 2 * 1024 * 1024; // 2 MiB
const WAL_OPEN_BRACE = Buffer.from('{', 'utf8');
const WAL_CLOSE_BRACE = Buffer.from('}', 'utf8');
const WAL_COMMA = Buffer.from(',', 'utf8');

const PBKDF2_ITERATIONS = 100000;
const LEGACY_ITERATIONS = 1000;
const DUMMY_SALT = crypto.createHash('sha256').update('nefertum-dummy-auth-salt').digest('hex').slice(0, 32);
const DUMMY_HASH = '0'.repeat(64);

function hashPassword(password, salt, iterations = PBKDF2_ITERATIONS) {
  return crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
}

function hashPasswordAsync(password, salt, iterations = PBKDF2_ITERATIONS) {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, iterations, 32, 'sha256', (err, derivedKey) => {
      if (err) return reject(err);
      resolve(derivedKey.toString('hex'));
    });
  });
}

function hashesEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

const DEFAULT_DB = {
  users: [],
  orders: [],
  chats: [],
  sessions: {},
  newsletter: [],
  commissions: [],
  products: [],
  coupons: [
    {
      code: 'DECANT8',
      type: 'percent',
      value: 8,
      minOrder: 3499,
      maxDiscount: 5000,
      active: true,
      description: 'Flat 8% off orders over ৳3,499'
    },
    {
      code: 'NEFERTUM10',
      type: 'percent',
      value: 10,
      minOrder: 5000,
      maxDiscount: 7500,
      active: true,
      description: '10% off orders ৳5,000+'
    },
    {
      code: 'ROYAL500',
      type: 'fixed',
      value: 500,
      minOrder: 6000,
      maxDiscount: 500,
      active: true,
      description: 'Flat ৳500 off orders ৳6,000+'
    }
  ],
  reviews: [
    {
      id: 'rev_seed_1',
      productId: 'A1',
      userId: 'usr_cust_1',
      authorName: 'Navid Chowdhury',
      rating: 5,
      title: 'Effortless in Dhaka humidity',
      comment: 'Wore the 10ml decant across Gulshan meetings in 34°C heat before committing to the 50ml flacon. Luminous blue lotus and papyrus that stays poised past midnight.',
      verifiedPurchase: true,
      createdAt: '2026-02-14T15:20:00.000Z'
    },
    {
      id: 'rev_seed_2',
      productId: 'A1',
      userId: 'guest',
      authorName: 'Tasnim Rahman',
      rating: 5,
      title: 'Pure calm in crystal',
      comment: 'Neither overly sweet nor sharp—the frankincense and water lily drydown feels genuinely meditative.',
      verifiedPurchase: false,
      createdAt: '2026-02-28T11:05:00.000Z'
    },
    {
      id: 'rev_seed_3',
      productId: 'A2',
      userId: 'usr_cust_1',
      authorName: 'Farhan Kabir',
      rating: 5,
      title: 'True Sylhet resin depth',
      comment: 'Authentic smoky agarwood without synthetic harshness. Two sprays on panjabi lasted into the next afternoon.',
      verifiedPurchase: true,
      createdAt: '2026-02-19T18:40:00.000Z'
    },
    {
      id: 'rev_seed_4',
      productId: 'A5',
      userId: 'guest',
      authorName: 'Mehreen Alam',
      rating: 5,
      title: 'Velvet Taif rose with incense',
      comment: 'Ordered the 8ml travel atomizer for a winter wedding in Banani. Every single guest asked what house it belonged to.',
      verifiedPurchase: false,
      createdAt: '2026-03-02T14:12:00.000Z'
    },
    {
      id: 'rev_seed_5',
      productId: 'A6',
      userId: 'usr_cust_1',
      authorName: 'Rafiul Islam',
      rating: 5,
      title: 'Verified batch & crisp oakmoss',
      comment: 'Hand-decanted cleanly with zero leakage to Chattogram. Identical to my Istanbul bottle.',
      verifiedPurchase: true,
      createdAt: '2026-03-06T09:30:00.000Z'
    },
    {
      id: 'rev_seed_6',
      productId: 'A7',
      userId: 'guest',
      authorName: 'Samira Karim',
      rating: 4,
      title: 'Unmistakable saffron-ambergris trail',
      comment: 'The 5ml pocket decant is the smartest way to carry BR540 Extrait for evening dinners.',
      verifiedPurchase: false,
      createdAt: '2026-03-10T16:45:00.000Z'
    },
    {
      id: 'rev_seed_7',
      productId: 'V1',
      userId: 'usr_cust_1',
      authorName: 'Shadman Hossain',
      rating: 5,
      title: 'Warm spiced dates & praline perfection',
      comment: 'Genuine Dubai batch. Amazing festive gourmand projection and unbeatable value in both 10ml decant and intact bottle.',
      verifiedPurchase: true,
      createdAt: '2026-03-12T20:15:00.000Z'
    },
    {
      id: 'rev_seed_8',
      productId: 'V5',
      userId: 'guest',
      authorName: 'Zarif Ahmed',
      rating: 5,
      title: 'Nuclear spiced lavender elixir',
      comment: 'Picked up a 5ml decant first—one spray fills a boardroom. Authentic Dior concentration.',
      verifiedPurchase: false,
      createdAt: '2026-03-15T13:50:00.000Z'
    }
  ],
  stock: {
    // Structured fragrances & Decant Vault SKUs with stock counters
    'A1': 25, 'A2': 18, 'A3': 12, 'A4': 30, 'A5': 22, 'A6': 15, 'A7': 16, 'A8': 14,
    'B1': 10, 'B2': 14, 'B3': 8,  'B4': 16, 'B5': 9,  'B6': 20,
    'C1': 12, 'C2': 15, 'C3': 10, 'C4': 8,  'C5': 14, 'C6': 11,
    'D1': 15, 'D2': 12,
    'F1': 20, 'F2': 25, 'F3': 16, 'F4': 18, 'F5': 14, 'F6': 22,
    'V1': 24, 'V2': 20, 'V3': 22, 'V4': 18, 'V5': 14, 'V6': 16, 'V7': 15, 'V8': 18, 'V9': 25, 'V10': 30,
    'S1': 30
  },
  customerMeta: {},
  settings: {
    storeName: 'Nefertum Atelier',
    tagline: 'The god of fragrance, reborn',
    currency: 'BDT',
    timezone: 'Asia/Dhaka',
    salonAddress: 'Road 45, Gulshan 2, Dhaka 1212',
    contactEmail: 'concierge@nefertum.com.bd',
    contactPhone: '+880 1712-345678',
    deliveryDhaka: 80,
    deliveryOutside: 150,
    freeDeliveryThreshold: 5000,
    notifyNewOrder: true,
    notifyLowStock: true,
    notifyCommission: true
  }
};

let db = null;
let walFd = null;
let walOpsCount = 0;
let walByteSize = 0;
let walHasHeaderOnDisk = false;
const walDirtySections = new Set();
const sectionCache = new Map();
let lastDbFingerprint = null;

// Derived in-memory cache versioning (invalidated on internal mutations, DB ref swaps, and structural array/key changes)
const derivedVersions = {
  reviews: 0,
  products: 0,
  orders: 0,
  users: 0,
  newsletter: 0,
  customerMeta: 0
};

function bumpDerivedVersion(...domains) {
  for (const d of domains) {
    derivedVersions[d] = (derivedVersions[d] || 0) + 1;
  }
}

let reviewsIndexCache = null;
let customersCache = null;
const analyticsCache = new Map();
let analyticsCacheState = null;
const REVIEWS_NORM_PID_CACHE_MAX = 2048;

function clearDerivedCaches() {
  reviewsIndexCache = null;
  customersCache = null;
  analyticsCache.clear();
  analyticsCacheState = null;
  bumpDerivedVersion('reviews', 'products', 'orders', 'users', 'newsletter', 'customerMeta');
}

function getArraySnapshot(arr) {
  const isArr = Array.isArray(arr);
  const len = isArr ? arr.length : 0;
  return {
    ref: isArr ? arr : null,
    len,
    first: len > 0 ? arr[0] : null,
    last: len > 0 ? arr[len - 1] : null
  };
}

function isArraySnapshotValid(snap, arr) {
  const isArr = Array.isArray(arr);
  if (!isArr) return snap.ref === null && snap.len === 0;
  const len = arr.length;
  return (
    snap.ref === arr &&
    snap.len === len &&
    snap.first === (len > 0 ? arr[0] : null) &&
    snap.last === (len > 0 ? arr[len - 1] : null)
  );
}

let dbWriteEpoch = 0;

function getDbWriteEpoch() {
  return dbWriteEpoch;
}

function ensureBootstrapUsers(targetDb) {
  if (!Array.isArray(targetDb.users)) targetDb.users = [];
  let changed = false;

  if (process.env.NODE_ENV === 'production') {
    const hasAdmin = targetDb.users.some(u => u.role === 'admin');
    if (!hasAdmin) {
      const adminEmail = String(process.env.NEFERTUM_ADMIN_EMAIL || '').trim().toLowerCase();
      const adminPassword = String(process.env.NEFERTUM_ADMIN_PASSWORD || '');
      const isValidEmail = /^[^\s@<>"'`\\]+@[^\s@<>"'`\\]+\.[^\s@<>"'`\\]{2,}$/.test(adminEmail);
      if (isValidEmail && adminPassword.length >= 12) {
        const salt = generateSalt();
        targetDb.users.push({
          id: 'usr_admin_1',
          name: 'Atelier Administrator',
          email: adminEmail,
          phone: '',
          salt,
          iterations: PBKDF2_ITERATIONS,
          passwordHash: hashPassword(adminPassword, salt, PBKDF2_ITERATIONS),
          role: 'admin',
          addresses: [],
          createdAt: new Date().toISOString()
        });
        changed = true;
      } else {
        console.warn('[Nefertum] Production mode started without an admin account. Set valid NEFERTUM_ADMIN_EMAIL and NEFERTUM_ADMIN_PASSWORD (>=12 chars) to bootstrap one.');
      }
    }
    return changed;
  }

  if (process.env.NEFERTUM_DEMO_SEED !== '0') {
    const devSeeds = [
      {
        id: 'usr_admin_1',
        name: 'Atelier Administrator',
        email: 'admin@nefertum.com.bd',
        phone: '01711000001',
        pass: 'Admin@2026',
        role: 'admin',
        addresses: [],
        createdAt: new Date('2026-01-01').toISOString()
      },
      {
        id: 'usr_worker_1',
        name: 'Atelier Operations Specialist',
        email: 'worker@nefertum.com.bd',
        phone: '01711000002',
        pass: 'Worker@2026',
        role: 'worker',
        addresses: [],
        createdAt: new Date('2026-01-02').toISOString()
      },
      {
        id: 'usr_cust_1',
        name: 'Navid Chowdhury',
        email: 'customer@nefertum.com.bd',
        phone: '01712345678',
        pass: 'Customer@2026',
        role: 'customer',
        addresses: {
          insideDhaka: { city: 'Gulshan 2, Dhaka', detail: 'House 14, Road 45, Apt 5B' },
          outsideDhaka: { city: 'Nasirabad, Chittagong', detail: 'Villa 8, O.R. Nizam Road' }
        },
        createdAt: new Date('2026-01-03').toISOString()
      }
    ];
    for (const seed of devSeeds) {
      if (!targetDb.users.some(u => u.email.toLowerCase() === seed.email.toLowerCase())) {
        const salt = generateSalt();
        const { pass, ...rest } = seed;
        targetDb.users.push({
          ...rest,
          salt,
          iterations: PBKDF2_ITERATIONS,
          passwordHash: hashPassword(pass, salt, PBKDF2_ITERATIONS)
        });
        changed = true;
      }
    }
  }
  return changed;
}

function ensureCatalogStockInitialized(targetDb) {
  if (!targetDb.stock || typeof targetDb.stock !== 'object' || Array.isArray(targetDb.stock)) {
    targetDb.stock = {};
  }
  let changed = false;
  for (const k of Object.keys(DEFAULT_DB.stock)) {
    if (targetDb.stock[k] === undefined || targetDb.stock[k] === null) {
      targetDb.stock[k] = DEFAULT_DB.stock[k];
      changed = true;
    }
  }
  if (catalogService) {
    const items = catalogService.queryCatalog({ limit: 5000 }).items || [];
    for (const item of items) {
      if (item && item.id && (targetDb.stock[item.id] === undefined || targetDb.stock[item.id] === null)) {
        targetDb.stock[item.id] = 20;
        changed = true;
      }
    }
  }
  for (const p of (targetDb.products || [])) {
    if (p && p.status !== 'archived' && p.id && (targetDb.stock[p.id] === undefined || targetDb.stock[p.id] === null)) {
      const n = Number(p.stock);
      targetDb.stock[p.id] = Number.isFinite(n) && n >= 0 ? Math.round(n) : 20;
      changed = true;
    }
  }
  return changed;
}

const SESSION_SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const SESSION_SWEEP_THRESHOLD = 100;
const MAX_ACTIVE_SESSIONS = 1000;
let lastSessionSweepAt = 0;

function evictExpiredAndCapSessions(sessions, now = Date.now(), { force = false, keepToken = null } = {}) {
  if (!sessions || typeof sessions !== 'object') return false;
  const tokens = Object.keys(sessions);
  const count = tokens.length;
  if (!force && count < SESSION_SWEEP_THRESHOLD && (now - lastSessionSweepAt) < SESSION_SWEEP_INTERVAL_MS) {
    return false;
  }
  lastSessionSweepAt = now;
  let changed = false;
  const needCapCheck = count > MAX_ACTIVE_SESSIONS;
  const activeEntries = needCapCheck ? [] : null;
  for (let i = 0; i < count; i++) {
    const token = tokens[i];
    const s = sessions[token];
    if (!s || typeof s !== 'object' || !(Number(s.expiresAt) > now)) {
      if (token !== keepToken) {
        delete sessions[token];
        changed = true;
      }
    } else if (needCapCheck && token !== keepToken) {
      activeEntries.push([token, Number(s.createdAt) || 0, Number(s.expiresAt) || 0]);
    }
  }
  const maxOthers = keepToken && sessions[keepToken] ? MAX_ACTIVE_SESSIONS - 1 : MAX_ACTIVE_SESSIONS;
  if (activeEntries && activeEntries.length > maxOthers) {
    activeEntries.sort((a, b) => (a[1] - b[1]) || (a[2] - b[2]));
    const toRemove = activeEntries.length - maxOthers;
    for (let i = 0; i < toRemove; i++) {
      delete sessions[activeEntries[i][0]];
      changed = true;
    }
  }
  return changed;
}

let productsMutationVersion = 0;
let productAliasCache = null;

function notifyProductsMutated() {
  productsMutationVersion++;
  productAliasCache = null;
  if (catalogService && typeof catalogService.invalidateCatalogCache === 'function') {
    catalogService.invalidateCatalogCache();
  }
}

function getProductAliasMap(currentDb) {
  const products = currentDb && Array.isArray(currentDb.products) ? currentDb.products : null;
  const len = products ? products.length : 0;
  if (
    productAliasCache &&
    productAliasCache.version === productsMutationVersion &&
    productAliasCache.productsRef === products &&
    productAliasCache.length === len
  ) {
    let valid = true;
    const refs = productAliasCache.refs;
    const idSnap = productAliasCache.ids;
    const skuSnap = productAliasCache.skus;
    for (let i = 0; i < len; i++) {
      const p = products[i];
      if (p !== refs[i] || (p ? p.id : undefined) !== idSnap[i] || (p ? p.sku : undefined) !== skuSnap[i]) {
        valid = false;
        break;
      }
    }
    if (valid) return productAliasCache.map;
  }

  const map = new Map();
  const refs = new Array(len);
  const ids = new Array(len);
  const skus = new Array(len);
  for (let i = 0; i < len; i++) {
    const p = products[i];
    refs[i] = p;
    if (!p) {
      ids[i] = undefined;
      skus[i] = undefined;
      continue;
    }
    ids[i] = p.id;
    skus[i] = p.sku;
    const canonId = p.id ? String(p.id) : '';
    const pidLower = p.id ? String(p.id).toLowerCase() : '';
    const pskuLower = p.sku ? String(p.sku).toLowerCase() : '';
    // Preserve Array.prototype.find() first-match precedence for case-insensitive id/sku lookup
    if (pidLower && !map.has(pidLower)) map.set(pidLower, canonId);
    if (pskuLower && !map.has(pskuLower)) map.set(pskuLower, canonId);
  }
  productAliasCache = {
    version: productsMutationVersion,
    productsRef: products,
    length: len,
    refs,
    ids,
    skus,
    map
  };
  return map;
}

function loadDb() {
  if (db) return db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      unlinkQuietSync(DB_TEMP_FILE);
      const rawBytes = fs.readFileSync(DB_FILE);
      const baseSha256 = computeSha256Hex(rawBytes);
      const fileFingerprint = getStatFingerprint(DB_FILE, baseSha256);
      db = JSON.parse(rawBytes.toString('utf8'));
      const usersSeeded = ensureBootstrapUsers(db);
      if (!Array.isArray(db.products)) db.products = [];
      const stockInitialized = ensureCatalogStockInitialized(db);
      if (!db.customerMeta || typeof db.customerMeta !== 'object' || Array.isArray(db.customerMeta)) {
        db.customerMeta = {};
      }
      if (!db.settings || typeof db.settings !== 'object' || Array.isArray(db.settings)) {
        db.settings = { ...DEFAULT_DB.settings };
      } else {
        db.settings = { ...DEFAULT_DB.settings, ...db.settings };
      }
      if (!Array.isArray(db.coupons)) {
        db.coupons = JSON.parse(JSON.stringify(DEFAULT_DB.coupons));
      }
      db.coupons = db.coupons.map(c => ({
        ...c,
        minOrder: Number(c.minOrder ?? c.minSubtotal ?? 0),
        minSubtotal: Number(c.minSubtotal ?? c.minOrder ?? 0),
        description: c.description || c.label || '',
        label: c.label || c.description || ''
      }));
      if (!Array.isArray(db.reviews)) {
        db.reviews = JSON.parse(JSON.stringify(DEFAULT_DB.reviews));
      }
      db.reviews = db.reviews.map(r => ({
        ...r,
        authorName: r.authorName || r.customerName || 'Atelier Patron',
        customerName: r.customerName || r.authorName || 'Atelier Patron',
        comment: r.comment || r.body || '',
        body: r.body || r.comment || '',
        format: r.format || r.formatPurchased || '',
        formatPurchased: r.formatPurchased || r.format || '',
        city: r.city || 'Dhaka'
      }));
      if (!db.chats) db.chats = [];
      if (!db.orders) db.orders = [];
      if (!db.sessions) db.sessions = {};
      if (!Array.isArray(db.newsletter)) db.newsletter = [];
      if (!Array.isArray(db.commissions)) db.commissions = [];
      lastDbFingerprint = fileFingerprint;
      sectionCache.clear();
      const walState = replayWalIfValid(db, fileFingerprint);
      // Evict expired sessions on load
      evictExpiredAndCapSessions(db.sessions, Date.now(), { force: true });
      notifyProductsMutated();
      if (usersSeeded || stockInitialized || walState.needsCompact) {
        checkpointDb(null);
      }
    } else {
      db = JSON.parse(JSON.stringify(DEFAULT_DB));
      ensureBootstrapUsers(db);
      ensureCatalogStockInitialized(db);
      checkpointDb(null);
    }
  } catch (err) {
    console.error('Failed to load DB, falling back to in-memory default:', err);
    closeWalFd();
    lastDbFingerprint = null;
    sectionCache.clear();
    walOpsCount = 0;
    walByteSize = 0;
    walHasHeaderOnDisk = false;
    walDirtySections.clear();
    db = JSON.parse(JSON.stringify(DEFAULT_DB));
    ensureBootstrapUsers(db);
    ensureCatalogStockInitialized(db);
  }
  clearDerivedCaches();
  dbWriteEpoch++;
  return db;
}

function sleepSyncBrief(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch (_) {
    const until = Date.now() + ms;
    while (Date.now() < until) {}
  }
}

function isTransientFsError(err) {
  return Boolean(err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES'));
}

function retryFsSync(fn, maxRetries = 10, delayMs = 20) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return fn();
    } catch (fsErr) {
      if (isTransientFsError(fsErr) && attempt < maxRetries) {
        sleepSyncBrief(delayMs);
        continue;
      }
      throw fsErr;

    }
  }
}

function closeWalFd() {
  if (walFd !== null) {
    const fd = walFd;
    walFd = null;
    try {
      fs.closeSync(fd);
    } catch (_) {}
  }
}

function unlinkQuietSync(filePath) {
  try {
    retryFsSync(() => fs.unlinkSync(filePath), 5, 10);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'EISDIR' || err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
      return;
    }
    try { fs.unlinkSync(filePath); } catch (_) {}
  }
}

function computeSha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function getStatFingerprint(filePath, sha256Hex) {
  const st = fs.statSync(filePath, { bigint: true });
  return {
    baseSha256: sha256Hex,
    baseSize: st.size.toString(),
    baseIno: st.ino.toString(),
    baseMtimeNs: st.mtimeNs.toString()
  };
}

function fingerprintsMatch(a, b) {
  if (!a || !b) return false;
  return (
    a.baseSha256 === b.baseSha256 &&
    String(a.baseSize) === String(b.baseSize) &&
    String(a.baseIno) === String(b.baseIno) &&
    String(a.baseMtimeNs) === String(b.baseMtimeNs)
  );
}

function resetWalState({ unlinkFile = false } = {}) {
  closeWalFd();
  walOpsCount = 0;
  walByteSize = 0;
  walHasHeaderOnDisk = false;
  walDirtySections.clear();
  if (unlinkFile) {
    unlinkQuietSync(DB_WAL_FILE);
  }
}

function applyStockDelta(targetDb, delta) {
  if (!delta || typeof delta !== 'object' || Array.isArray(delta)) return;
  if (!targetDb.stock || typeof targetDb.stock !== 'object' || Array.isArray(targetDb.stock)) {
    targetDb.stock = {};
  }
  for (const [skuId, qty] of Object.entries(delta)) {
    if (isReservedProtoKey(skuId)) continue;
    const n = Number(qty);
    if (Number.isFinite(n) && n >= 0) {
      targetDb.stock[skuId] = Math.round(n);
    }
  }
  walDirtySections.add('stock');
}

function applyWalRecord(targetDb, rec) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return false;
  switch (rec.op) {
    case 'session.set': {
      if (typeof rec.token !== 'string' || !rec.token || isReservedProtoKey(rec.token)) return false;
      if (!rec.data || typeof rec.data !== 'object' || Array.isArray(rec.data)) return false;
      if (!targetDb.sessions || typeof targetDb.sessions !== 'object' || Array.isArray(targetDb.sessions)) {
        targetDb.sessions = {};
      }
      targetDb.sessions[rec.token] = rec.data;
      walDirtySections.add('sessions');
      return true;
    }
    case 'session.del': {
      if (!Array.isArray(rec.tokens)) return false;
      if (targetDb.sessions && typeof targetDb.sessions === 'object') {
        for (const tok of rec.tokens) {
          if (typeof tok === 'string' && !isReservedProtoKey(tok)) {
            delete targetDb.sessions[tok];
          }
        }
      }
      walDirtySections.add('sessions');
      return true;
    }
    case 'order.create': {
      if (!rec.order || typeof rec.order !== 'object' || Array.isArray(rec.order)) return false;
      if (!Array.isArray(targetDb.orders)) targetDb.orders = [];
      const oid = rec.order.orderId || rec.order.id;
      if (!oid || !targetDb.orders.some(o => o && (o.orderId === oid || o.id === oid))) {
        targetDb.orders.unshift(rec.order);
      }
      walDirtySections.add('orders');
      if (rec.stockDelta) applyStockDelta(targetDb, rec.stockDelta);
      return true;
    }
    case 'order.update': {
      if (typeof rec.orderId !== 'string' || !rec.orderId) return false;
      if (Array.isArray(targetDb.orders)) {
        const order = targetDb.orders.find(o => o && (o.orderId === rec.orderId || o.id === rec.orderId));
        if (order) {
          if (typeof rec.status === 'string') order.status = rec.status;
          if (typeof rec.updatedAt === 'string') order.updatedAt = rec.updatedAt;
          if (rec.stockRestored === true) {
            order.stockRestored = true;
            if (typeof rec.stockRestoredAt === 'string') order.stockRestoredAt = rec.stockRestoredAt;
          } else if (rec.stockRestored === false) {
            order.stockRestored = false;
            delete order.stockRestoredAt;
          }
        }
      }
      walDirtySections.add('orders');
      if (rec.stockDelta) applyStockDelta(targetDb, rec.stockDelta);
      return true;
    }
    case 'chat.add': {
      if (!rec.message || typeof rec.message !== 'object' || Array.isArray(rec.message)) return false;
      if (!Array.isArray(targetDb.chats)) targetDb.chats = [];
      const mid = rec.message.id;
      if (!mid || !targetDb.chats.some(c => c && c.id === mid)) {
        targetDb.chats.push(rec.message);
      }
      walDirtySections.add('chats');
      return true;
    }
    case 'review.add': {
      if (!rec.review || typeof rec.review !== 'object' || Array.isArray(rec.review)) return false;
      if (!Array.isArray(targetDb.reviews)) targetDb.reviews = [];
      const rid = rec.review.id;
      if (!rid || !targetDb.reviews.some(r => r && r.id === rid)) {
        targetDb.reviews.unshift(rec.review);
      }
      walDirtySections.add('reviews');
      return true;
    }
    case 'review.del': {
      if (typeof rec.id !== 'string' || !rec.id) return false;
      if (Array.isArray(targetDb.reviews)) {
        const idx = targetDb.reviews.findIndex(r => r && r.id === rec.id);
        if (idx !== -1) targetDb.reviews.splice(idx, 1);
      }
      walDirtySections.add('reviews');
      return true;
    }
    case 'newsletter.add': {
      if (!rec.subscriber || typeof rec.subscriber !== 'object' || Array.isArray(rec.subscriber)) return false;
      if (!Array.isArray(targetDb.newsletter)) targetDb.newsletter = [];
      const sid = rec.subscriber.id;
      const semail = String(rec.subscriber.email || '').toLowerCase();
      if (!targetDb.newsletter.some(n => n && ((sid && n.id === sid) || (semail && String(n.email || '').toLowerCase() === semail)))) {
        targetDb.newsletter.unshift(rec.subscriber);
      }
      walDirtySections.add('newsletter');
      return true;
    }
    case 'commission.add': {
      if (!rec.commission || typeof rec.commission !== 'object' || Array.isArray(rec.commission)) return false;
      if (!Array.isArray(targetDb.commissions)) targetDb.commissions = [];
      const cid = rec.commission.id;
      if (!cid || !targetDb.commissions.some(c => c && c.id === cid)) {
        targetDb.commissions.unshift(rec.commission);
      }
      walDirtySections.add('commissions');
      return true;
    }
    case 'commission.status': {
      if (typeof rec.id !== 'string' || !rec.id) return false;
      if (Array.isArray(targetDb.commissions)) {
        const comm = targetDb.commissions.find(c => c && c.id === rec.id);
        if (comm) {
          if (typeof rec.status === 'string') comm.status = rec.status;
          if (typeof rec.updatedAt === 'string') comm.updatedAt = rec.updatedAt;
        }
      }
      walDirtySections.add('commissions');
      return true;
    }
    case 'stock.set': {
      if (typeof rec.skuId !== 'string' || !rec.skuId || isReservedProtoKey(rec.skuId)) return false;
      const n = Number(rec.qty);
      if (!Number.isFinite(n) || n < 0) return false;
      if (!targetDb.stock || typeof targetDb.stock !== 'object' || Array.isArray(targetDb.stock)) {
        targetDb.stock = {};
      }
      targetDb.stock[rec.skuId] = Math.round(n);
      walDirtySections.add('stock');
      return true;
    }
    default:
      return false;
  }
}

function replayWalIfValid(targetDb, fileFingerprint) {
  resetWalState({ unlinkFile: false });
  if (!fs.existsSync(DB_WAL_FILE)) {
    return { replayed: 0, skipped: 0, needsCompact: false };
  }
  try {
    let rawBuf;
    try {
      rawBuf = fs.readFileSync(DB_WAL_FILE);
    } catch (readErr) {
      console.warn('[Nefertum] Unreadable db.wal, recovering from db.json:', readErr.message);
      resetWalState({ unlinkFile: true });
      return { replayed: 0, skipped: 0, needsCompact: false };
    }
    if (!rawBuf.length) {
      resetWalState({ unlinkFile: true });
      return { replayed: 0, skipped: 0, needsCompact: false };
    }
    const text = rawBuf.toString('utf8');
    const endsWithNewline = text.endsWith('\n');
    const rawLines = text.split('\n');
    const lines = [];
    for (let i = 0; i < rawLines.length; i++) {
      const trimmed = rawLines[i].trim();
      if (trimmed) lines.push({ line: trimmed, isLast: i === rawLines.length - 1 });
    }
    if (!lines.length) {
      resetWalState({ unlinkFile: true });
      return { replayed: 0, skipped: 0, needsCompact: false };
    }
    let header;
    try {
      header = JSON.parse(lines[0].line);
    } catch (hdrErr) {
      console.warn('[Nefertum] Corrupt/truncated db.wal header, recovering from db.json:', hdrErr.message);
      resetWalState({ unlinkFile: true });
      return { replayed: 0, skipped: 0, needsCompact: false };
    }
    if (!header || header.op !== 'header' || header.v !== WAL_VERSION || !fingerprintsMatch(header, fileFingerprint)) {
      // External modification or snapshot restore of db.json detected — discard stale WAL
      resetWalState({ unlinkFile: true });
      return { replayed: 0, skipped: 0, needsCompact: false };
    }
    let replayed = 0;
    let skipped = 0;
    let needsCompact = !endsWithNewline;
    for (let i = 1; i < lines.length; i++) {
      const entry = lines[i];
      const isFinalEntry = i === lines.length - 1;
      let rec;
      try {
        rec = JSON.parse(entry.line);
      } catch (_) {
        skipped++;
        needsCompact = true;
        if (isFinalEntry && !endsWithNewline) {
          // Tolerate torn final line from abrupt power loss mid-append
          break;
        }
        // Skip corrupt mid-file JSONL line and continue replaying valid subsequent records
        continue;
      }
      if (!applyWalRecord(targetDb, rec)) {
        skipped++;
        needsCompact = true;
        continue;
      }
      replayed++;
    }
    if (skipped > 0) {
      console.warn(`[Nefertum] Skipped ${skipped} corrupt/invalid db.wal record(s); compacting clean snapshot.`);
    }
    walHasHeaderOnDisk = true;
    walOpsCount = replayed;
    walByteSize = rawBuf.length;
    if (walOpsCount >= WAL_COMPACT_OPS || walByteSize >= WAL_COMPACT_BYTES) {
      needsCompact = true;
    }
    return { replayed, skipped, needsCompact };
  } catch (err) {
    console.warn('[Nefertum] Unexpected db.wal replay error, recovering from db.json:', err.message);
    resetWalState({ unlinkFile: true });
    return { replayed: 0, skipped: 0, needsCompact: false };
  }
}

function ensureWalOpen() {
  if (walFd !== null) return true;
  if (!lastDbFingerprint) return false;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (walHasHeaderOnDisk && fs.existsSync(DB_WAL_FILE)) {
    walFd = fs.openSync(DB_WAL_FILE, 'a');
    return true;
  }
  const headerBuf = Buffer.from(JSON.stringify({
    op: 'header',
    v: WAL_VERSION,
    ...lastDbFingerprint
  }) + '\n', 'utf8');
  const fd = fs.openSync(DB_WAL_FILE, 'w');
  try {
    fs.writeSync(fd, headerBuf, 0, headerBuf.length);
    fs.fsyncSync(fd);
    walFd = fd;
    walHasHeaderOnDisk = true;
    walOpsCount = 0;
    walByteSize = headerBuf.length;
    walDirtySections.clear();
    return true;
  } catch (err) {
    try { fs.closeSync(fd); } catch (_) {}
    throw err;
  }
}

function appendWal(record, sections) {
  if (!db) return false;
  dbWriteEpoch++;
  if (!lastDbFingerprint) {
    return checkpointDb(null);
  }
  try {
    const lineBuf = Buffer.from(JSON.stringify(record) + '\n', 'utf8');
    let wrote = false;
    for (let attempt = 0; attempt <= 5; attempt++) {
      try {
        if (!ensureWalOpen()) {
          return checkpointDb(null);
        }
        fs.writeSync(walFd, lineBuf, 0, lineBuf.length);
        fs.fsyncSync(walFd);
        wrote = true;
        break;
      } catch (fsErr) {
        closeWalFd();
        if (isTransientFsError(fsErr) && attempt < 5) {
          sleepSyncBrief(15);
          continue;
        }
        throw fsErr;
      }
    }
    if (!wrote) return false;
    walOpsCount++;
    walByteSize += lineBuf.length;
    if (Array.isArray(sections)) {
      for (const s of sections) {
        walDirtySections.add(s);
        sectionCache.delete(s);
      }
    }
    if (walOpsCount >= WAL_COMPACT_OPS || walByteSize >= WAL_COMPACT_BYTES) {
      checkpointDb([...walDirtySections]);
    }
    return true;
  } catch (err) {
    console.warn('[Nefertum] WAL append failed, falling back to atomic snapshot checkpoint:', err.message);
    resetWalState({ unlinkFile: true });
    return checkpointDb(null);
  }
}

function checkpointDb(dirtySections = null) {
  if (!db) return false;
  dbWriteEpoch++;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const keys = Object.keys(db);
    const fullRebuild = !Array.isArray(dirtySections);
    const dirtySet = fullRebuild ? null : new Set(dirtySections);
    if (fullRebuild) {
      sectionCache.clear();
    } else {
      const keySet = new Set(keys);
      for (const cachedKey of Array.from(sectionCache.keys())) {
        if (!keySet.has(cachedKey)) sectionCache.delete(cachedKey);
      }
    }

    const buffers = new Array(keys.length);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      let buf = sectionCache.get(k);
      if (!buf || fullRebuild || dirtySet.has(k) || walDirtySections.has(k)) {
        const serializedVal = JSON.stringify(db[k]);
        buf = Buffer.from(`${JSON.stringify(k)}:${serializedVal === undefined ? 'null' : serializedVal}`, 'utf8');
        sectionCache.set(k, buf);
      }
      buffers[i] = buf;
    }

    const hash = crypto.createHash('sha256');
    const writeAndHash = (fd, chunk) => {
      fs.writeSync(fd, chunk, 0, chunk.length);
      hash.update(chunk);
    };

    retryFsSync(() => {
      let fd = null;
      try {
        fd = fs.openSync(DB_TEMP_FILE, 'w');
        writeAndHash(fd, WAL_OPEN_BRACE);
        for (let i = 0; i < buffers.length; i++) {
          if (i > 0) writeAndHash(fd, WAL_COMMA);
          writeAndHash(fd, buffers[i]);
        }
        writeAndHash(fd, WAL_CLOSE_BRACE);
        fs.closeSync(fd);
        fd = null;
        fs.renameSync(DB_TEMP_FILE, DB_FILE);
      } catch (err) {
        if (fd !== null) {
          try { fs.closeSync(fd); } catch (_) {}
        }
        unlinkQuietSync(DB_TEMP_FILE);
        throw err;
      }
    });

    const sha256Hex = hash.digest('hex');
    lastDbFingerprint = getStatFingerprint(DB_FILE, sha256Hex);
    resetWalState({ unlinkFile: true });
    return true;
  } catch (err) {
    console.error('Failed to save DB file:', err);
    throw new Error(`Database persistence failure: ${err.message}`);
  }
}

function saveDb() {
  return checkpointDb(null);
}

// User & Auth Management
function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, salt, ...safe } = user;
  return safe;
}

function validateOptionalBdPhone(rawPhone) {
  if (rawPhone !== undefined && rawPhone !== null && typeof rawPhone !== 'string') {
    const err = new Error('Phone number must be a valid text string');
    err.statusCode = 400;
    throw err;
  }
  const trimmed = (typeof rawPhone === 'string' ? rawPhone : '').trim();
  if (!trimmed) return '';
  const stripped = trimmed.replace(/[\s\-()]/g, '');
  if (!/^(?:\+?880|0)?1[3-9]\d{8}$/.test(stripped)) {
    const err = new Error('Please enter a valid Bangladesh mobile number (e.g. 01712345678)');
    err.statusCode = 400;
    throw err;
  }
  return `0${stripped.slice(-10)}`;
}

function validateAndNormalizeRegistration(payload, currentDb) {
  const { name, email, phone, password } = (payload && typeof payload === 'object' && !Array.isArray(payload)) ? payload : {};
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    const err = new Error('Name, email, and password must be valid text strings');
    err.statusCode = 400;
    throw err;
  }
  if (phone !== undefined && phone !== null && typeof phone !== 'string') {
    const err = new Error('Phone number must be a valid text string');
    err.statusCode = 400;
    throw err;
  }
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const rawPassword = password;
  if (!cleanName || !cleanEmail || !rawPassword || !rawPassword.trim()) {
    const err = new Error('Name, email, and password are required');
    err.statusCode = 400;
    throw err;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) {
    const err = new Error('Please enter a valid email address');
    err.statusCode = 400;
    throw err;
  }
  if (rawPassword.length < 6 || rawPassword.length > 256) {
    const err = new Error('Password must be at least 6 characters');
    err.statusCode = 400;
    throw err;
  }
  if (currentDb.users.some(u => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with this email address already exists');
  }
  const cleanPhone = validateOptionalBdPhone(phone);
  return { cleanName, cleanEmail, cleanPhone, rawPassword };
}

function registerUser(payload) {
  const currentDb = loadDb();
  const { cleanName, cleanEmail, cleanPhone, rawPassword } = validateAndNormalizeRegistration(payload, currentDb);

  // Security enforcement: Public registration is strictly customer role
  const salt = generateSalt();
  const newUser = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName.slice(0, 120),
    email: cleanEmail,
    phone: cleanPhone,
    salt,
    iterations: PBKDF2_ITERATIONS,
    passwordHash: hashPassword(rawPassword, salt, PBKDF2_ITERATIONS),
    role: 'customer',
    addresses: {
      insideDhaka: { city: '', detail: '' },
      outsideDhaka: { city: '', detail: '' }
    },
    wardrobe: [],
    wardrobeFormats: {},
    createdAt: new Date().toISOString()
  };

  currentDb.users.push(newUser);
  bumpDerivedVersion('users');
  checkpointDb(['users']);
  return sanitizeUser(newUser);
}

async function registerUserAsync(payload) {
  const currentDb = loadDb();
  const { cleanName, cleanEmail, cleanPhone, rawPassword } = validateAndNormalizeRegistration(payload, currentDb);

  // Security enforcement: Public registration is strictly customer role
  const salt = generateSalt();
  const passwordHash = await hashPasswordAsync(rawPassword, salt, PBKDF2_ITERATIONS);

  // Re-check uniqueness after yielding to the event loop to prevent duplicate accounts under concurrency
  if (currentDb.users.some(u => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with this email address already exists');
  }

  const newUser = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName.slice(0, 120),
    email: cleanEmail,
    phone: cleanPhone,
    salt,
    iterations: PBKDF2_ITERATIONS,
    passwordHash,
    role: 'customer',
    addresses: {
      insideDhaka: { city: '', detail: '' },
      outsideDhaka: { city: '', detail: '' }
    },
    wardrobe: [],
    wardrobeFormats: {},
    createdAt: new Date().toISOString()
  };

  currentDb.users.push(newUser);
  bumpDerivedVersion('users');
  checkpointDb(['users']);
  return sanitizeUser(newUser);
}

function authenticateUser(email, password) {
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) return null;
  const currentDb = loadDb();
  const user = currentDb.users.find(u => u.email.toLowerCase() === cleanEmail);
  if (!user) return null;

  const salt = typeof user.salt === 'string' && user.salt ? user.salt : DUMMY_SALT;
  const hasExplicitModernIterations = user.iterations === PBKDF2_ITERATIONS;
  const iterations = Number.isInteger(user.iterations) && user.iterations > 0 ? user.iterations : PBKDF2_ITERATIONS;
  const inputHash = hashPassword(password, salt, iterations);
  if (!hashesEqualHex(inputHash, user.passwordHash)) {
    // Backward compatibility fallback for legacy 1000-iteration hashes
    if (!hasExplicitModernIterations && iterations !== LEGACY_ITERATIONS) {
      const legacyHash = hashPassword(password, salt, LEGACY_ITERATIONS);
      if (hashesEqualHex(legacyHash, user.passwordHash)) {
        user.iterations = PBKDF2_ITERATIONS;
        user.passwordHash = hashPassword(password, salt, PBKDF2_ITERATIONS);
        checkpointDb(['users']);
        return sanitizeUser(user);
      }
    }
    return null;
  }

  if (iterations < PBKDF2_ITERATIONS) {
    user.iterations = PBKDF2_ITERATIONS;
    user.passwordHash = hashPassword(password, salt, PBKDF2_ITERATIONS);
    saveDb();
  }

  return sanitizeUser(user);
}

async function authenticateUserAsync(email, password) {
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) return null;
  const currentDb = loadDb();
  const user = currentDb.users.find(u => u.email.toLowerCase() === cleanEmail);
  if (!user) {
    // Constant-work dummy hash to eliminate email-enumeration timing side-channel
    const dummyHash = await hashPasswordAsync(password, DUMMY_SALT, PBKDF2_ITERATIONS);
    hashesEqualHex(dummyHash, DUMMY_HASH);
    return null;
  }

  const salt = typeof user.salt === 'string' && user.salt ? user.salt : DUMMY_SALT;
  const hasExplicitModernIterations = user.iterations === PBKDF2_ITERATIONS;
  const iterations = Number.isInteger(user.iterations) && user.iterations > 0 ? user.iterations : PBKDF2_ITERATIONS;
  const inputHash = await hashPasswordAsync(password, salt, iterations);
  if (!hashesEqualHex(inputHash, user.passwordHash)) {
    // Backward compatibility fallback for legacy 1000-iteration hashes (only when iterations wasn't explicitly 100000)
    if (!hasExplicitModernIterations && iterations !== LEGACY_ITERATIONS) {
      const legacyHash = await hashPasswordAsync(password, salt, LEGACY_ITERATIONS);
      if (hashesEqualHex(legacyHash, user.passwordHash)) {
        user.iterations = PBKDF2_ITERATIONS;
        user.passwordHash = await hashPasswordAsync(password, salt, PBKDF2_ITERATIONS);
        checkpointDb(['users']);
        return sanitizeUser(user);
      }
    }
    return null;
  }

  if (iterations < PBKDF2_ITERATIONS) {
    user.iterations = PBKDF2_ITERATIONS;
    user.passwordHash = await hashPasswordAsync(password, salt, PBKDF2_ITERATIONS);
    checkpointDb(['users']);
  }

  return sanitizeUser(user);
}

function createSession(user) {
  const currentDb = loadDb();
  if (!currentDb.sessions) currentDb.sessions = {};
  const now = Date.now();
  const token = generateToken();
  const sessionData = {
    token,
    userId: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    createdAt: now,
    expiresAt: now + 7 * 24 * 60 * 60 * 1000 // 7 days
  };
  currentDb.sessions[token] = sessionData;
  const evicted = evictExpiredAndCapSessions(currentDb.sessions, now, { keepToken: token });
  if (evicted) {
    checkpointDb(['sessions']);
  } else {
    appendWal({ op: 'session.set', token, data: sessionData }, ['sessions']);
  }
  return token;
}

function getSession(token) {
  if (!token) return null;
  const currentDb = loadDb();
  if (!currentDb.sessions) return null;
  const session = currentDb.sessions[token];
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    delete currentDb.sessions[token];
    appendWal({ op: 'session.del', tokens: [token] }, ['sessions']);
    return null;
  }
  return session;
}

function deleteSession(token) {
  if (!token) return;
  const currentDb = loadDb();
  if (currentDb.sessions && currentDb.sessions[token]) {
    delete currentDb.sessions[token];
    appendWal({ op: 'session.del', tokens: [token] }, ['sessions']);
  }
}

function getUserById(userId) {
  const currentDb = loadDb();
  const user = currentDb.users.find(u => u.id === userId);
  return sanitizeUser(user);
}

function getUsers() {
  const currentDb = loadDb();
  return currentDb.users.map(sanitizeUser);
}

function updateUserRole(adminUserId, targetUserId, newRole) {
  const currentDb = loadDb();
  const adminUser = currentDb.users.find(u => u.id === adminUserId);
  if (!adminUser || adminUser.role !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to modify roles');
    err.statusCode = 403;
    throw err;
  }

  if (!['customer', 'worker'].includes(newRole)) {
    const err = new Error('Invalid role: Can only assign worker or customer roles');
    err.statusCode = 400;
    throw err;
  }

  const target = currentDb.users.find(u => u.id === targetUserId);
  if (!target) {
    const err = new Error('Target user not found');
    err.statusCode = 404;
    throw err;
  }

  // Prevent demoting the primary/last remaining admin
  if (target.role === 'admin') {
    const adminCount = currentDb.users.filter(u => u.role === 'admin').length;
    if (adminCount <= 1) {
      const err = new Error('Cannot change role: At least one administrator must remain');
      err.statusCode = 400;
      throw err;
    }
  }

  target.role = newRole;
  bumpDerivedVersion('users');

  // Update active sessions for target user
  if (currentDb.sessions) {
    for (const session of Object.values(currentDb.sessions)) {
      if (session.userId === targetUserId) {
        session.role = newRole;
      }
    }
  }

  checkpointDb(['users', 'sessions']);
  return sanitizeUser(target);
}

function updateUserProfile(userId, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Profile payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  const { name, phone, addresses, wardrobe, wardrobeFormats } = payload;
  if (name !== undefined && name !== null && typeof name !== 'string') {
    const err = new Error('Profile name must be a valid text string');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const user = currentDb.users.find(u => u.id === userId);
  if (!user) throw new Error('User not found');

  if (typeof name === 'string' && name.trim()) user.name = name.trim().slice(0, 120);
  if (phone !== undefined) user.phone = validateOptionalBdPhone(phone);
  if (addresses) {
    if (typeof addresses === 'object' && !Array.isArray(addresses)) {
      for (const [grp, obj] of [['insideDhaka', addresses.insideDhaka], ['outsideDhaka', addresses.outsideDhaka]]) {
        if (obj !== undefined && obj !== null) {
          if (typeof obj !== 'object' || Array.isArray(obj)) {
            const err = new Error(`Invalid profile address (${grp})`);
            err.statusCode = 400;
            throw err;
          }
          assertOptionalString(obj.city, `${grp}.city`);
          assertOptionalString(obj.detail, `${grp}.detail`);
          assertOptionalString(obj.address, `${grp}.address`);
        }
      }
      user.addresses = {
        insideDhaka: {
          city: addresses.insideDhaka?.city || '',
          detail: addresses.insideDhaka?.detail || addresses.insideDhaka?.address || ''
        },
        outsideDhaka: {
          city: addresses.outsideDhaka?.city || '',
          detail: addresses.outsideDhaka?.detail || addresses.outsideDhaka?.address || ''
        }
      };
    } else if (Array.isArray(addresses)) {
      for (const a of addresses) {
        if (a && typeof a === 'object') {
          assertOptionalString(a.city, 'address.city');
          assertOptionalString(a.address, 'address.address');
          assertOptionalString(a.detail, 'address.detail');
        }
      }
      const inside = addresses.find(a => a.zone === 'inside_dhaka') || addresses[0] || {};
      const outside = addresses.find(a => a.zone === 'outside_dhaka') || addresses[1] || {};
      user.addresses = {
        insideDhaka: { city: inside.city || '', detail: inside.address || inside.detail || '' },
        outsideDhaka: { city: outside.city || '', detail: outside.address || outside.detail || '' }
      };
    }
  }
  if (wardrobe !== undefined) {
    if (!Array.isArray(wardrobe) || wardrobe.some(id => typeof id !== 'string')) {
      const err = new Error('Wardrobe must be an array of fragrance SKU strings');
      err.statusCode = 400;
      throw err;
    }
    const cleanIds = [];
    for (const rawId of wardrobe) {
      const id = rawId.trim();
      if (id && !isReservedProtoKey(id) && hasOwn(CATALOG_PRICES, id) && !cleanIds.includes(id) && cleanIds.length < 50) {
        cleanIds.push(id);
      }
    }
    user.wardrobe = cleanIds;
  }
  if (wardrobeFormats !== undefined && wardrobeFormats !== null) {
    if (typeof wardrobeFormats !== 'object' || Array.isArray(wardrobeFormats)) {
      const err = new Error('wardrobeFormats must be an object');
      err.statusCode = 400;
      throw err;
    }
    const validFormats = new Set(['sample', 'decant5', 'decant8', 'decant', 'flacon15', 'flacon30', 'flacon50', 'bottle']);
    const cleanFormats = {};
    for (const [k, v] of Object.entries(wardrobeFormats)) {
      if (typeof v !== 'string') {
        const err = new Error('wardrobeFormats values must be text strings');
        err.statusCode = 400;
        throw err;
      }
      if (!isReservedProtoKey(k) && hasOwn(CATALOG_PRICES, k) && validFormats.has(v)) {
        cleanFormats[k] = v;
      }
    }
    user.wardrobeFormats = cleanFormats;
  }

  bumpDerivedVersion('users');
  checkpointDb(['users']);
  return sanitizeUser(user);
}

// Authoritative Fragrance Catalog Pricing for Server-Side Price Revalidation
const CATALOG_PRICES = {
  A1: { name: 'Lotus Sacré', bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, decant8: 390, decant5: 270, sample: 180 },
  A2: { name: 'Smoked Agarwood 1984', bottle: 2850, flacon50: 2850, flacon30: 1650, flacon15: 850, decant: 540, decant8: 440, decant5: 310, sample: 200 },
  A3: { name: 'Nile Iris & Cashmere', bottle: 2350, flacon50: 2350, flacon30: 1450, flacon15: 750, decant: 450, decant8: 370, decant5: 250, sample: 170 },
  A4: { name: 'Nefertum Sovereign', bottle: 3200, flacon50: 3200, flacon30: 1850, flacon15: 950, decant: 620, decant8: 510, decant5: 350, sample: 220 },
  B1: { name: 'Lotus Sacré First Press', bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, decant8: 390, decant5: 270, sample: 180 },
  B4: { name: 'Sylhet Agarwood Noir', bottle: 2950, flacon50: 2950, flacon30: 1650, flacon15: 850, decant: 580, decant8: 470, decant5: 320, sample: 220 },
  B5: { name: 'Royal Blue Lotus Extrait', bottle: 2650, flacon50: 2650, flacon30: 1550, flacon15: 800, decant: 520, decant8: 420, decant5: 290, sample: 190 },
  F1: { name: 'Lotus Sacré No. 1', bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, decant8: 390, decant5: 270, sample: 180 },
  F2: { name: 'Smoked Agarwood 1984', bottle: 2850, flacon50: 2850, flacon30: 1650, flacon15: 850, decant: 540, decant8: 440, decant5: 310, sample: 200 },
  A5: { name: 'Rose of Thebes Custom Extrait', bottle: 4500, flacon50: 4500, flacon30: 2600, flacon15: 1250, decant: 850, decant8: 690, decant5: 480, sample: 320 },
  B2: { name: 'Gulshan Private Formulation', bottle: 4800, flacon50: 4800, flacon30: 2800, flacon15: 1350, decant: 950, decant8: 780, decant5: 540, sample: 350 },
  B6: { name: 'Dhaka Monsoon Petrichor', bottle: 3800, flacon50: 3800, flacon30: 2200, flacon15: 1100, decant: 720, decant8: 590, decant5: 410, sample: 280 },
  C1: { name: 'Atelier Blue Lotus Reserve', bottle: 4200, flacon50: 4200, flacon30: 2400, flacon15: 1200, decant: 820, decant8: 670, decant5: 460, sample: 300 },
  C2: { name: 'Vintage 1984 Barrel Oud', bottle: 5600, flacon50: 5600, flacon30: 3200, flacon15: 1600, decant: 1100, decant8: 890, decant5: 620, sample: 420 },
  C3: { name: 'Sovereign Royal Attar', bottle: 5200, flacon50: 5200, flacon30: 3000, flacon15: 1500, decant: 1200, decant8: 980, decant5: 680, sample: 450 },
  F3: { name: 'Rose of Thebes Custom Extrait', bottle: 4500, flacon50: 4500, flacon30: 2600, flacon15: 1250, decant: 850, decant8: 690, decant5: 480, sample: 320 },
  A6: { name: 'Hacivat Sovereign Extrait', bottle: 18200, flacon50: 18200, flacon30: 9500, flacon15: 4500, decant: 950, decant8: 780, decant5: 540, sample: 350 },
  A7: { name: 'Baccarat Rouge 540 Extrait', bottle: 38500, flacon50: 38500, flacon30: 19500, flacon15: 8500, decant: 1450, decant8: 1180, decant5: 820, sample: 450 },
  A8: { name: 'Interlude Black Iris', bottle: 26500, flacon50: 26500, flacon30: 14000, flacon15: 6500, decant: 1200, decant8: 980, decant5: 680, sample: 400 },
  B3: { name: 'Xerjoff Naxos 1861', bottle: 24500, flacon50: 24500, flacon30: 13000, flacon15: 6000, decant: 1100, decant8: 890, decant5: 620, sample: 380 },
  D1: { name: 'Creed Aventus Sovereign', bottle: 34000, flacon50: 34000, flacon30: 18000, flacon15: 8000, decant: 1400, decant8: 1140, decant5: 790, sample: 450 },
  D2: { name: 'Roja Parfums Elysium', bottle: 36000, flacon50: 36000, flacon30: 19000, flacon15: 8500, decant: 1500, decant8: 1220, decant5: 850, sample: 480 },
  F4: { name: 'MFK Baccarat Rouge 540', bottle: 38500, flacon50: 38500, flacon30: 19500, flacon15: 8500, decant: 1450, decant8: 1180, decant5: 820, sample: 450 },
  F5: { name: 'Creed Aventus Sovereign', bottle: 34000, flacon50: 34000, flacon30: 18000, flacon15: 8000, decant: 1400, decant8: 1140, decant5: 790, sample: 450 },
  F6: { name: 'Nishane Hacivat Extrait', bottle: 18200, flacon50: 18200, flacon30: 9500, flacon15: 4500, decant: 950, decant8: 780, decant5: 540, sample: 350 },
  V1: { name: 'Lattafa Khamrah', bottle: 4200, flacon50: 4200, flacon30: 1650, flacon15: 920, decant: 620, decant8: 510, decant5: 350, sample: 190 },
  V2: { name: 'Club de Nuit Intense Limited Edition', bottle: 6800, flacon50: 6800, flacon30: 2450, flacon15: 1350, decant: 880, decant8: 720, decant5: 490, sample: 240 },
  V3: { name: 'Rasasi Hawas Ice', bottle: 5600, flacon50: 5600, flacon30: 2100, flacon15: 1150, decant: 750, decant8: 610, decant5: 420, sample: 210 },
  V4: { name: 'Afnan Turathi Blue', bottle: 4600, flacon50: 4600, flacon30: 1750, flacon15: 960, decant: 650, decant8: 530, decant5: 360, sample: 190 },
  V5: { name: 'Dior Sauvage Elixir', bottle: 24500, flacon50: 24500, flacon30: 12500, flacon15: 5800, decant: 1350, decant8: 1100, decant5: 760, sample: 390 },
  V6: { name: 'Bleu de Chanel Eau de Parfum', bottle: 21500, flacon50: 21500, flacon30: 11200, flacon15: 5200, decant: 1250, decant8: 1020, decant5: 710, sample: 360 },
  V7: { name: 'YSL Libre Intense', bottle: 17800, flacon50: 17800, flacon30: 9200, flacon15: 4400, decant: 1080, decant8: 880, decant5: 610, sample: 320 },
  V8: { name: 'Acqua di Giò Parfum', bottle: 16900, flacon50: 16900, flacon30: 8800, flacon15: 4200, decant: 1020, decant8: 830, decant5: 580, sample: 300 },
  V9: { name: 'Versace Eros Miniature Dab (5ml)', bottle: 1850, flacon50: 1850, flacon30: 1850, flacon15: 1850, decant: 950, decant8: 790, decant5: 650, sample: 260 },
  V10: { name: 'Atelier Brass Travel Atomizer', bottle: 1650, flacon50: 1650, flacon30: 1150, flacon15: 790, decant: 590, decant8: 550, decant5: 450, sample: 290 }
};

const RESERVED_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isReservedProtoKey(key) {
  return RESERVED_PROTO_KEYS.has(String(key ?? '').trim());
}

function assertNotReservedKey(key, label = 'Identifier') {
  if (isReservedProtoKey(key)) {
    const err = new Error(`Invalid ${label}: reserved key is not allowed`);
    err.statusCode = 400;
    throw err;
  }
}

function assertOptionalString(val, fieldName) {
  if (val !== undefined && val !== null && typeof val !== 'string') {
    const err = new Error(`Invalid ${fieldName}: must be a valid text string`);
    err.statusCode = 400;
    throw err;
  }
}

function assertOptionalFiniteNumber(val, fieldName, { min = null, max = null, integer = false, allowNull = true } = {}) {
  if (val === undefined || (allowNull && val === null)) return null;
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    const err = new Error(`Invalid ${fieldName}: must be a finite number`);
    err.statusCode = 400;
    throw err;
  }
  if (integer && !Number.isInteger(val)) {
    const err = new Error(`Invalid ${fieldName}: must be an integer`);
    err.statusCode = 400;
    throw err;
  }
  if (min !== null && val < min) {
    const err = new Error(`Invalid ${fieldName}: must be >= ${min}`);
    err.statusCode = 400;
    throw err;
  }
  if (max !== null && val > max) {
    const err = new Error(`Invalid ${fieldName}: must be <= ${max}`);
    err.statusCode = 400;
    throw err;
  }
  return val;
}

function hasOwn(obj, key) {
  return Boolean(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
}

function resolveCanonicalSkuIdWithMap(rawId, currentDb, aliasMap, { stripBlend = true } = {}) {
  const trimmed = String(rawId || '').trim();
  if (!trimmed || isReservedProtoKey(trimmed)) return '';
  const base = stripBlend ? trimmed.replace(/-blend$/i, '') : trimmed;
  if (!base || isReservedProtoKey(base)) return '';

  const baseLower = base.toLowerCase();
  if (aliasMap && aliasMap.has(baseLower)) {
    const mapped = aliasMap.get(baseLower);
    if (mapped) return mapped;
  }

  if (hasOwn(CATALOG_PRICES, base)) return base;
  const upper = base.toUpperCase();
  if (hasOwn(CATALOG_PRICES, upper)) return upper;

  if (catalogService) {
    const prod = catalogService.getProductById(base);
    if (prod && prod.id) return String(prod.id);
  }

  if (currentDb.stock && hasOwn(currentDb.stock, base)) return base;
  return upper;
}

function resolveCanonicalSkuId(rawId, options = {}) {
  const currentDb = loadDb();
  return resolveCanonicalSkuIdWithMap(rawId, currentDb, getProductAliasMap(currentDb), options);
}

function getStockValue(targetDb, skuId) {
  if (!targetDb || !targetDb.stock || !skuId || isReservedProtoKey(skuId)) return 20;
  if (!hasOwn(targetDb.stock, skuId)) return 20;
  const n = Number(targetDb.stock[skuId]);
  return Number.isFinite(n) ? n : 20;
}

function findMatchedCatalogVariant(variants, f, hostId = null) {
  if (!Array.isArray(variants) || variants.length <= 1) return null;
  let editionRe = null;
  if (f.includes('tester')) editionRe = /tester/i;
  else if (f.includes('miniature') || f.includes('dab')) editionRe = /miniature/i;
  else if (f.includes('set') || f.includes('box')) editionRe = /set/i;
  else if (f.includes('full') || f.includes('presentation') || f.includes('retail')) editionRe = /full|presentation|retail/i;
  if (!editionRe) return null;

  const candidates = variants.filter(v => v && editionRe.test(String(v.edition || '')));
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const mlMatch = f.match(/(?:^|\D)(\d+)\s*ml(?:\b|$)/);
  const reqMl = mlMatch ? Number(mlMatch[1]) : null;
  if (reqMl) {
    const sizeMatches = candidates.filter(v =>
      Number(v.bottleSizeMl) === reqMl ||
      new RegExp(`(?:^|\\D)${reqMl}\\s*ml(?:\\b|$)`, 'i').test(String(v.size || ''))
    );
    if (sizeMatches.length === 1) return sizeMatches[0];
    if (sizeMatches.length > 1) {
      if (hostId) {
        const hostSize = sizeMatches.find(v => v.id === hostId);
        if (hostSize) return hostSize;
      }
      return sizeMatches[0];
    }
  }
  if (hostId) {
    const hostCand = candidates.find(v => v.id === hostId);
    if (hostCand) return hostCand;
  }
  return candidates[0];
}

function resolveCatalogVariantPrice(currentDb, matchedVariant) {
  if (!matchedVariant || !matchedVariant.id) return { blocked: true, price: null };
  const vId = String(matchedVariant.id).trim();
  const vLower = vId.toLowerCase();
  const vDbProd = (currentDb?.products || []).find(
    p => p && (
      p.id === vId ||
      p.sku === vId ||
      String(p.id || '').toLowerCase() === vLower ||
      String(p.sku || '').toLowerCase() === vLower
    )
  );
  const vCatalogProd = catalogService ? catalogService.getProductById(vId) : null;
  if (vDbProd) {
    if (vDbProd.status && vDbProd.status !== 'active') {
      return { blocked: true, price: null };
    }
    if (vDbProd.priceOnRequest === true) {
      return { blocked: true, price: null };
    }
    if (Number.isFinite(Number(vDbProd.sellPriceBdt)) && Number(vDbProd.sellPriceBdt) > 0) {
      return { blocked: false, price: Math.round(Number(vDbProd.sellPriceBdt)) };
    }
    if (vDbProd.priceOnRequest === false) {
      const fallbackV = Number(vCatalogProd?.sellPriceBdt) || Number(matchedVariant.price);
      return Number.isFinite(fallbackV) && fallbackV > 0
        ? { blocked: false, price: Math.round(fallbackV) }
        : { blocked: true, price: null };
    }
  }
  if (vCatalogProd?.priceOnRequest === true) {
    return { blocked: true, price: null };
  }
  const baseV = Number(matchedVariant.price ?? vCatalogProd?.sellPriceBdt);
  return Number.isFinite(baseV) && baseV > 0
    ? { blocked: false, price: Math.round(baseV) }
    : { blocked: true, price: null };
}

function resolveAuthoritativePriceDetails(fragId, format) {
  const rawId = String(fragId || '').trim();
  if (!rawId || isReservedProtoKey(rawId)) return { price: null, stockSkuId: '', sizeMl: null };
  const isBlend = /-blend$/i.test(rawId);
  const lookupId = resolveCanonicalSkuId(rawId, { stripBlend: true });
  if (!lookupId || isReservedProtoKey(lookupId)) return { price: null, stockSkuId: '', sizeMl: null };
  const roundBlend = (baseP) => (isBlend ? Math.round((baseP + 250) / 50) * 50 : baseP);

  // 1. Check admin-managed db.products overrides/custom SKUs merged with catalog/CATALOG_PRICES base
  const currentDb = loadDb();
  const lookupLower = lookupId.toLowerCase();
  const dbProd = (currentDb.products || []).find(
    p => p && (
      p.id === lookupId ||
      p.sku === lookupId ||
      String(p.id || '').toLowerCase() === lookupLower ||
      String(p.sku || '').toLowerCase() === lookupLower
    )
  );
  const cat = hasOwn(CATALOG_PRICES, lookupId) ? CATALOG_PRICES[lookupId] : null;
  const catalogProd = catalogService ? catalogService.getProductById(lookupId) : null;

  if (dbProd) {
    if (dbProd.status && dbProd.status !== 'active') return { price: null, stockSkuId: lookupId, sizeMl: null };
    const f = String(format || '').trim().toLowerCase();
    const effectiveRange = dbProd.range || catalogProd?.range || '';
    const isPor = dbProd.priceOnRequest === true ||
      (typeof dbProd.priceOnRequest !== 'boolean' && Boolean(catalogProd?.priceOnRequest));

    const mergedDecantPrices = {
      ...(catalogProd?.decantPrices || {}),
      ...(dbProd.decantPrices || {})
    };
    const mergedSellPrices = {
      ...(catalogProd?.sellPrices || {}),
      ...(dbProd.sellPrices || {})
    };
    if (
      (effectiveRange === 'expressions' || effectiveRange === 'atelier') &&
      Number.isFinite(Number(dbProd.sellPriceBdt)) &&
      Number(dbProd.sellPriceBdt) > 0 &&
      !dbProd.sellPrices?.['50ml']
    ) {
      mergedSellPrices['50ml'] = Math.round(Number(dbProd.sellPriceBdt));
    }
    if (!cat && (effectiveRange === 'expressions' || effectiveRange === 'atelier')) {
      const base50 = mergedSellPrices['50ml'] ||
        (Number.isFinite(Number(dbProd.sellPriceBdt)) && Number(dbProd.sellPriceBdt) > 0 ? Math.round(Number(dbProd.sellPriceBdt)) : null) ||
        (Number.isFinite(Number(catalogProd?.sellPriceBdt)) && Number(catalogProd.sellPriceBdt) > 0 ? Math.round(Number(catalogProd.sellPriceBdt)) : null) ||
        (Number.isFinite(Number(dbProd.startingPrice)) && Number(dbProd.startingPrice) > 0 ? Math.round(Number(dbProd.startingPrice)) : null) ||
        (Number.isFinite(Number(catalogProd?.startingPrice)) && Number(catalogProd.startingPrice) > 0 ? Math.round(Number(catalogProd.startingPrice)) : null);
      if (base50 && base50 > 0) {
        if (effectiveRange === 'atelier') {
          if (!mergedSellPrices['6ml']) mergedSellPrices['6ml'] = Math.round(base50 * 0.27);
          if (!mergedSellPrices['30ml']) mergedSellPrices['30ml'] = Math.round(base50 * 0.73);
          if (!mergedSellPrices['50ml']) mergedSellPrices['50ml'] = base50;
          if (!mergedSellPrices['100ml']) mergedSellPrices['100ml'] = Math.round(base50 * 1.73);
        } else {
          if (!mergedSellPrices['6ml']) mergedSellPrices['6ml'] = Math.round(base50 * 0.35);
          if (!mergedSellPrices['30ml']) mergedSellPrices['30ml'] = Math.round(base50 * 0.75);
          if (!mergedSellPrices['50ml']) mergedSellPrices['50ml'] = base50;
          if (!mergedSellPrices['100ml']) mergedSellPrices['100ml'] = Math.round(base50 * 1.8);
        }
      }
    }
    const mergedPrices = {
      ...(cat || {}),
      ...(dbProd.prices || {})
    };
    if (cat && Number.isFinite(Number(dbProd.sellPriceBdt)) && Number(dbProd.sellPriceBdt) > 0) {
      const ovSell = Math.round(Number(dbProd.sellPriceBdt));
      if (!dbProd.prices?.flacon50 && cat.flacon50 !== undefined) mergedPrices.flacon50 = ovSell;
      if (!dbProd.prices?.bottle && cat.bottle !== undefined) mergedPrices.bottle = ovSell;
    }

    let baseP = null;
    let stockSkuId = lookupId;
    let billedMl = null;
    const defaultBottleMl = Number(dbProd.bottleSizeMl ?? catalogProd?.bottleSizeMl) ||
      (lookupId === 'V9' ? 5 : (effectiveRange === 'curated' && !cat ? 100 : 50));
    const explicitMlMatch = f.match(/(?:^|\D)(\d+)\s*ml(?:\b|$)/);
    const explicitMl = explicitMlMatch ? Number(explicitMlMatch[1]) : null;
    const isMiniatureNonDecant = !cat && (f.includes('miniature') || f.includes('dab')) && !f.includes('decant');
    if (cat && (f === 'sample' || f === 'decant5' || f === 'decant8' || f === 'decant' || f === 'flacon15' || f === 'flacon30' || f === 'flacon50' || f === 'bottle')) {
      if (isPor && (f === 'flacon15' || f === 'flacon30' || f === 'flacon50' || f === 'bottle')) return { price: null, stockSkuId: lookupId, sizeMl: null };
      baseP = mergedPrices[f];
      const catMlMap = { sample: 2, decant5: 5, decant8: 8, decant: 10, flacon15: 15, flacon30: 30, flacon50: 50, bottle: defaultBottleMl };
      billedMl = catMlMap[f];
    } else if (cat && (/(?:^|\D)3x\s*8\s*ml(?:\b|$)/.test(f) || f.includes('trio'))) {
      if (isPor) return { price: null, stockSkuId: lookupId, sizeMl: null };
      baseP = mergedPrices.flacon50 || mergedPrices.bottle;
      billedMl = explicitMl || 8;
    } else if (cat && (/(?:^|\D)2x\s*8\s*ml(?:\b|$)/.test(f) || f.includes('duo atomizer'))) {
      if (isPor) return { price: null, stockSkuId: lookupId, sizeMl: null };
      baseP = mergedPrices.flacon30;
      billedMl = explicitMl || 30;
    } else if (cat && f.includes('miniature dab')) {
      if (isPor) return { price: null, stockSkuId: lookupId, sizeMl: null };
      baseP = mergedPrices.bottle;
      billedMl = 5;
    } else if (!isMiniatureNonDecant && (f.includes('decant') || f.includes('atomizer') || f.includes('sample') || f.includes('discovery') || f.includes('vial') || /(?:^|\D)(?:2|5|8|10)\s*ml(?:\b|$)/.test(f))) {
      if (/(?:^|\D)2\s*ml(?:\b|$)/.test(f) || ((f.includes('sample') || f.includes('discovery') || f.includes('vial')) && (explicitMl === null || explicitMl === 2))) {
        baseP = mergedPrices.sample || mergedDecantPrices['2ml'];
        billedMl = 2;
      } else if (/(?:^|\D)5\s*ml(?:\b|$)/.test(f) && !f.includes('miniature')) {
        baseP = mergedDecantPrices['5ml'] || mergedPrices.decant5;
        billedMl = 5;
      } else if (/(?:^|\D)8\s*ml(?:\b|$)/.test(f)) {
        baseP = mergedDecantPrices['8ml'] || mergedPrices.decant8;
        billedMl = 8;
      } else if (/(?:^|\D)10\s*ml(?:\b|$)/.test(f)) {
        baseP = mergedDecantPrices['10ml'] || mergedPrices.decant;
        billedMl = 10;
      } else if (/(?:^|\D)6\s*ml(?:\b|$)/.test(f)) {
        baseP = mergedSellPrices['6ml'];
        billedMl = 6;
      }
      if (!baseP && !isPor && f.includes('miniature') && (explicitMl === null || explicitMl === 5)) {
        baseP = mergedPrices.bottle || dbProd.sellPriceBdt;
        billedMl = 5;
      }
      if (!baseP && explicitMl !== null) {
        return { price: null, stockSkuId: lookupId, sizeMl: null };
      }
      if (!baseP) {
        const decantCandidates = (effectiveRange === 'curated' || isPor)
          ? [
              [mergedDecantPrices['10ml'], 10],
              [mergedDecantPrices['5ml'], 5],
              [mergedDecantPrices['8ml'], 8],
              [mergedDecantPrices['2ml'], 2],
              [mergedPrices.decant, 10],
              [mergedPrices.decant5, 5],
              [mergedPrices.decant8, 8],
              [mergedPrices.sample, 2],
              [mergedSellPrices['6ml'], 6]
            ]
          : [
              [mergedDecantPrices['10ml'], 10],
              [mergedDecantPrices['5ml'], 5],
              [mergedPrices.decant, 10],
              [mergedSellPrices['6ml'], 6],
              [dbProd.sellPriceBdt, defaultBottleMl],
              [dbProd.startingPrice, defaultBottleMl],
              [dbProd.price, defaultBottleMl]
            ];
        const hit = decantCandidates.find(([val]) => Number.isFinite(Number(val)) && Number(val) > 0);
        if (hit) {
          baseP = hit[0];
          billedMl = hit[1];
        }
      }
    } else {
      const effectiveVariants = Array.isArray(dbProd.variants) ? dbProd.variants : catalogProd?.variants;
      const matchedVariant = catalogProd?.range === 'curated'
        ? findMatchedCatalogVariant(effectiveVariants, f, lookupId)
        : null;
      if (isPor) {
        if (matchedVariant && matchedVariant.id !== lookupId) {
          const vr = resolveCatalogVariantPrice(currentDb, matchedVariant);
          if (vr.blocked) return { price: null, stockSkuId: lookupId, sizeMl: null };
          baseP = vr.price;
          stockSkuId = resolveCanonicalSkuId(matchedVariant.id, { stripBlend: false }) || matchedVariant.id;
          billedMl = Number(matchedVariant.bottleSizeMl) || parseInt(String(matchedVariant.size || ''), 10) || defaultBottleMl;
        }
      } else if (matchedVariant && matchedVariant.id !== lookupId) {
        const vr = resolveCatalogVariantPrice(currentDb, matchedVariant);
        if (vr.blocked) return { price: null, stockSkuId: lookupId, sizeMl: null };
        baseP = vr.price;
        stockSkuId = resolveCanonicalSkuId(matchedVariant.id, { stripBlend: false }) || matchedVariant.id;
        billedMl = Number(matchedVariant.bottleSizeMl) || parseInt(String(matchedVariant.size || ''), 10) || defaultBottleMl;
      } else if (/(?:^|\D)6\s*ml(?:\b|$)/.test(f) && mergedSellPrices['6ml']) {
        baseP = mergedSellPrices['6ml'];
        billedMl = 6;
      } else if (/(?:^|\D)15\s*ml(?:\b|$)/.test(f) && mergedPrices.flacon15) {
        baseP = mergedPrices.flacon15;
        billedMl = 15;
      } else if (/(?:^|\D)30\s*ml(?:\b|$)/.test(f) && (mergedSellPrices['30ml'] || mergedPrices.flacon30)) {
        baseP = mergedSellPrices['30ml'] || mergedPrices.flacon30;
        billedMl = 30;
      } else if (/(?:^|\D)50\s*ml(?:\b|$)/.test(f) && (mergedSellPrices['50ml'] || mergedPrices.flacon50 || mergedPrices.bottle)) {
        baseP = mergedSellPrices['50ml'] || mergedPrices.flacon50 || mergedPrices.bottle;
        billedMl = 50;
      } else if (/(?:^|\D)100\s*ml(?:\b|$)/.test(f) && mergedSellPrices['100ml']) {
        baseP = mergedSellPrices['100ml'];
        billedMl = 100;
      } else if (catalogProd?.range === 'curated' && Array.isArray(effectiveVariants) && effectiveVariants.length > 1) {
        if (matchedVariant) {
          const vr = resolveCatalogVariantPrice(currentDb, matchedVariant);
          if (vr.blocked) return { price: null, stockSkuId: lookupId, sizeMl: null };
          baseP = vr.price;
          stockSkuId = resolveCanonicalSkuId(matchedVariant.id, { stripBlend: false }) || matchedVariant.id;
          billedMl = Number(matchedVariant.bottleSizeMl) || parseInt(String(matchedVariant.size || ''), 10) || defaultBottleMl;
        } else {
          baseP = dbProd.sellPriceBdt ?? catalogProd.sellPriceBdt;
          billedMl = defaultBottleMl;
        }
      } else if (effectiveRange === 'curated') {
        baseP = dbProd.sellPriceBdt || mergedSellPrices['50ml'] || mergedPrices.flacon50 || mergedPrices.bottle || catalogProd?.sellPriceBdt || null;
        billedMl = (dbProd.sellPriceBdt || catalogProd?.sellPriceBdt) ? defaultBottleMl : 50;
      } else {
        baseP = dbProd.sellPriceBdt || mergedSellPrices['50ml'] || mergedPrices.flacon50 || mergedPrices.bottle || catalogProd?.sellPriceBdt || dbProd.startingPrice || dbProd.price || null;
        billedMl = (mergedSellPrices['50ml'] || mergedPrices.flacon50 || mergedPrices.bottle || dbProd.sellPriceBdt || catalogProd?.sellPriceBdt) ? (Number(dbProd.bottleSizeMl ?? catalogProd?.bottleSizeMl) || 50) : defaultBottleMl;
      }
    }
    const numBase = Number(baseP);
    if (Number.isFinite(numBase) && numBase > 0) {
      return { price: roundBlend(Math.round(numBase)), stockSkuId, sizeMl: billedMl || defaultBottleMl };
    }
    return { price: null, stockSkuId, sizeMl: null };
  }

  if (cat) {
    const f = String(format || '').trim().toLowerCase();
    const explicitMlMatch = f.match(/(?:^|\D)(\d+)\s*ml(?:\b|$)/);
    const explicitMl = explicitMlMatch ? Number(explicitMlMatch[1]) : null;
    const catBottleMl = lookupId === 'V9' ? 5 : 50;
    let baseP = null;
    let billedMl = catBottleMl;
    if (f === 'sample' || f === 'decant5' || f === 'decant8' || f === 'decant' || f === 'flacon15' || f === 'flacon30' || f === 'flacon50' || f === 'bottle') {
      baseP = cat[f];
      const catMlMap = { sample: 2, decant5: 5, decant8: 8, decant: 10, flacon15: 15, flacon30: 30, flacon50: 50, bottle: catBottleMl };
      billedMl = catMlMap[f];
    } else if (/(?:^|\D)3x\s*8\s*ml(?:\b|$)/.test(f) || f.includes('trio')) {
      baseP = cat.flacon50 || cat.bottle;
      billedMl = explicitMl || 8;
    } else if (/(?:^|\D)2x\s*8\s*ml(?:\b|$)/.test(f) || f.includes('duo atomizer')) {
      baseP = cat.flacon30;
      billedMl = explicitMl || 30;
    } else if (f.includes('miniature dab')) {
      baseP = cat.bottle;
      billedMl = 5;
    } else if ((f.includes('sample') || f.includes('discovery') || f.includes('vial')) && explicitMl !== null && explicitMl !== 2) {
      return { price: null, stockSkuId: lookupId, sizeMl: null };
    } else if (/(?:^|\D)2\s*ml(?:\b|$)/.test(f) || f.includes('sample') || f.includes('discovery') || f.includes('vial')) {
      baseP = cat.sample;
      billedMl = 2;
    } else if (/(?:^|\D)5\s*ml(?:\b|$)/.test(f)) {
      baseP = cat.decant5 || cat.sample;
      billedMl = cat.decant5 ? 5 : 2;
    } else if (/(?:^|\D)8\s*ml(?:\b|$)/.test(f)) {
      baseP = cat.decant8 || cat.decant;
      billedMl = cat.decant8 ? 8 : 10;
    } else if (/(?:^|\D)10\s*ml(?:\b|$)/.test(f)) {
      baseP = cat.decant;
      billedMl = 10;
    } else if (/(?:^|\D)15\s*ml(?:\b|$)/.test(f)) {
      baseP = cat.flacon15 || 750;
      billedMl = 15;
    } else if (/(?:^|\D)30\s*ml(?:\b|$)/.test(f)) {
      baseP = cat.flacon30 || 1450;
      billedMl = 30;
    } else if (f.includes('decant')) {
      baseP = cat.decant;
      billedMl = 10;
    } else {
      baseP = cat.flacon50 || cat.bottle;
      billedMl = cat.flacon50 ? 50 : catBottleMl;
    }
    return { price: baseP ? roundBlend(baseP) : null, stockSkuId: lookupId, sizeMl: baseP ? billedMl : null };
  }

  // Authoritative pricing for all 2,078 catalog items (NCU-*, NAT-*, NEX-*)
  if (catalogProd) {
    const prod = catalogProd;
    const f = String(format || '').toLowerCase();
    const isMiniatureNonDecant = (f.includes('miniature') || f.includes('dab')) && !f.includes('decant');
    const prodBottleMl = Number(prod.bottleSizeMl) || (prod.range === 'curated' ? 100 : 50);
    // Decants
    if (!isMiniatureNonDecant && (f.includes('decant') || f.includes('atomizer') || f.includes('sample') || f.includes('discovery') || f.includes('vial') || /(?:^|\D)(?:2|5|8|10)\s*ml(?:\b|$)/.test(f))) {
      const explicitMlMatch = f.match(/(?:^|\D)(\d+)\s*ml(?:\b|$)/);
      const explicitMl = explicitMlMatch ? Number(explicitMlMatch[1]) : null;
      let baseP = null;
      let billedMl = null;
      if (/(?:^|\D)2\s*ml(?:\b|$)/.test(f) && prod.decantPrices?.['2ml']) { baseP = prod.decantPrices['2ml']; billedMl = 2; }
      else if (/(?:^|\D)5\s*ml(?:\b|$)/.test(f) && prod.decantPrices?.['5ml']) { baseP = prod.decantPrices['5ml']; billedMl = 5; }
      else if (/(?:^|\D)8\s*ml(?:\b|$)/.test(f) && prod.decantPrices?.['8ml']) { baseP = prod.decantPrices['8ml']; billedMl = 8; }
      else if (/(?:^|\D)10\s*ml(?:\b|$)/.test(f) && prod.decantPrices?.['10ml']) { baseP = prod.decantPrices['10ml']; billedMl = 10; }
      else if (/(?:^|\D)6\s*ml(?:\b|$)/.test(f) && prod.sellPrices?.['6ml']) { baseP = prod.sellPrices['6ml']; billedMl = 6; }
      if (!baseP && explicitMl !== null) return { price: null, stockSkuId: lookupId, sizeMl: null };
      if (!baseP) {
        const hit = [
          [prod.decantPrices?.['10ml'], 10],
          [prod.decantPrices?.['5ml'], 5],
          [prod.decantPrices?.['8ml'], 8],
          [prod.decantPrices?.['2ml'], 2],
          [prod.sellPrices?.['6ml'], 6],
          [prod.priceOnRequest ? null : prod.startingPrice, prodBottleMl]
        ].find(([val]) => Number.isFinite(Number(val)) && Number(val) > 0);
        if (hit) {
          baseP = hit[0];
          billedMl = hit[1];
        }
      }
      return { price: baseP ? roundBlend(baseP) : null, stockSkuId: lookupId, sizeMl: baseP ? billedMl : null };
    }
    // Expressions / Atelier multi-size flacons
    if (prod.range === 'expressions' || prod.range === 'atelier') {
      let baseP = null;
      let billedMl = prodBottleMl;
      if (/(?:^|\D)6\s*ml(?:\b|$)/.test(f) && prod.sellPrices?.['6ml']) { baseP = prod.sellPrices['6ml']; billedMl = 6; }
      else if (/(?:^|\D)30\s*ml(?:\b|$)/.test(f) && prod.sellPrices?.['30ml']) { baseP = prod.sellPrices['30ml']; billedMl = 30; }
      else if (/(?:^|\D)50\s*ml(?:\b|$)/.test(f) && prod.sellPrices?.['50ml']) { baseP = prod.sellPrices['50ml']; billedMl = 50; }
      else if (/(?:^|\D)100\s*ml(?:\b|$)/.test(f) && prod.sellPrices?.['100ml']) { baseP = prod.sellPrices['100ml']; billedMl = 100; }
      else {
        baseP = prod.sellPrices?.['50ml'] || prod.startingPrice;
        billedMl = prod.sellPrices?.['50ml'] ? 50 : prodBottleMl;
      }
      return { price: baseP ? roundBlend(baseP) : null, stockSkuId: lookupId, sizeMl: baseP ? billedMl : null };
    }
    // Curated authentic bottles & variants
    if (prod.range === 'curated') {
      const matchedVariant = findMatchedCatalogVariant(prod.variants, f, lookupId);
      if (matchedVariant) {
        const vr = resolveCatalogVariantPrice(currentDb, matchedVariant);
        if (vr.blocked) return { price: null, stockSkuId: lookupId, sizeMl: null };
        const variantSkuId = resolveCanonicalSkuId(matchedVariant.id, { stripBlend: false }) || matchedVariant.id;
        const variantMl = Number(matchedVariant.bottleSizeMl) || parseInt(String(matchedVariant.size || ''), 10) || prodBottleMl;
        return { price: vr.price ? roundBlend(vr.price) : null, stockSkuId: variantSkuId, sizeMl: vr.price ? variantMl : null };
      }
      const baseP = prod.priceOnRequest ? null : prod.sellPriceBdt;
      return { price: baseP ? roundBlend(baseP) : null, stockSkuId: lookupId, sizeMl: baseP ? prodBottleMl : null };
    }
    const fallbackP = prod.startingPrice || prod.sellPriceBdt || null;
    return { price: fallbackP ? roundBlend(fallbackP) : null, stockSkuId: lookupId, sizeMl: fallbackP ? prodBottleMl : null };
  }

  return { price: null, stockSkuId: lookupId, sizeMl: null };
}

function getAuthoritativePrice(fragId, format) {
  return resolveAuthoritativePriceDetails(fragId, format).price;
}

function assertBlendableOilSku(currentDb, oid) {
  const oidLower = String(oid || '').toLowerCase();
  const dbProd = (currentDb?.products || []).find(
    pr => pr && (
      pr.id === oid || pr.sku === oid ||
      String(pr.id || '').toLowerCase() === oidLower ||
      String(pr.sku || '').toLowerCase() === oidLower
    )
  );
  if (dbProd && (dbProd.status === 'archived' || dbProd.status === 'draft')) {
    const err = new Error(`Blend oil SKU '${oid}' is not available`);
    err.statusCode = 400;
    throw err;
  }
  const cat = hasOwn(CATALOG_PRICES, oid) ? CATALOG_PRICES[oid] : null;
  const catalogProd = catalogService ? catalogService.getProductById(oid) : null;
  const effectiveRange = String(
    dbProd?.range || catalogProd?.range || (cat ? (oid.startsWith('V') ? 'curated' : 'atelier') : '')
  ).toLowerCase();
  const isPor = (dbProd && typeof dbProd.priceOnRequest === 'boolean')
    ? dbProd.priceOnRequest
    : Boolean(catalogProd?.priceOnRequest);
  if ((effectiveRange !== 'atelier' && effectiveRange !== 'expressions') || isPor) {
    const err = new Error(`Only Atelier or Expressions oils may be used in a custom blend (invalid SKU: ${oid})`);
    err.statusCode = 400;
    throw err;
  }
}

function getAuthoritativeBlendPriceDetails(oilIds, format, sizeMl) {
  if (!Array.isArray(oilIds) || oilIds.length === 0 || oilIds.length > 3) {
    const err = new Error('Custom blends require between 1 and 3 oil SKUs');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const uniqueIds = [];
  for (const raw of oilIds) {
    const rawStr = String(raw || '').trim();
    assertNotReservedKey(rawStr, 'blend oil SKU ID');
    const clean = resolveCanonicalSkuId(rawStr, { stripBlend: true });
    if (!clean) {
      const err = new Error('Blend oil ID cannot be empty');
      err.statusCode = 400;
      throw err;
    }
    assertBlendableOilSku(currentDb, clean);
    if (!uniqueIds.includes(clean)) {
      uniqueIds.push(clean);
    }
  }
  if (uniqueIds.length === 0 || uniqueIds.length > 3) {
    const err = new Error('Custom blends require between 1 and 3 unique oil SKUs');
    err.statusCode = 400;
    throw err;
  }

  const fmtRaw = String(format || '').trim();
  const effectiveFormat = fmtRaw
    ? (sizeMl && !/\d+\s*ml/i.test(fmtRaw) ? `${fmtRaw} (${sizeMl}ml)` : fmtRaw)
    : (sizeMl ? `${sizeMl}ml` : '50ml');

  const prices = [];
  let billedSizeMl = null;
  for (const oid of uniqueIds) {
    const details = resolveAuthoritativePriceDetails(oid, effectiveFormat);
    const p = details.price;
    if (p === null || !Number.isFinite(p) || p <= 0) {
      const err = new Error(`Unknown or unpriced blend oil SKU: ${oid}`);
      err.statusCode = 400;
      throw err;
    }
    if (billedSizeMl === null && details.sizeMl) {
      billedSizeMl = details.sizeMl;
    }
    prices.push(p);
  }

  const sum = prices.reduce((s, n) => s + n, 0);
  const avgSell = Math.round(sum / prices.length);
  return {
    price: Math.round((avgSell + 250) / 50) * 50,
    sizeMl: billedSizeMl || 50
  };
}

function getAuthoritativeBlendPrice(oilIds, format, sizeMl) {
  return getAuthoritativeBlendPriceDetails(oilIds, format, sizeMl).price;
}

// Promotional Coupon Validation & Admin Ledger
function validateCoupon(code, subtotal) {
  const currentDb = loadDb();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) {
    throw new Error('Please enter a promotional code');
  }
  const coupon = (currentDb.coupons || []).find(c => String(c.code || '').toUpperCase() === cleanCode);
  if (!coupon) {
    const nfErr = new Error('Coupon code not found');
    nfErr.statusCode = 404;
    throw nfErr;
  }
  if (!coupon.active) {
    throw new Error('Invalid or inactive promotional code');
  }
  const cleanSubtotal = Math.max(0, Number(subtotal) || 0);
  const minOrder = Math.max(0, Number(coupon.minOrder ?? coupon.minSubtotal) || 0);
  if (cleanSubtotal < minOrder) {
    throw new Error(`Order subtotal must be at least ৳${minOrder.toLocaleString('en-BD')} to apply ${coupon.code}`);
  }
  let discountAmount = 0;
  if (coupon.type === 'percent') {
    discountAmount = Math.round(cleanSubtotal * ((Number(coupon.value) || 0) / 100));
  } else {
    discountAmount = Math.round(Number(coupon.value) || 0);
  }
  if (coupon.maxDiscount && Number(coupon.maxDiscount) > 0) {
    discountAmount = Math.min(discountAmount, Math.round(Number(coupon.maxDiscount)));
  }
  discountAmount = Math.min(discountAmount, cleanSubtotal);
  const desc = coupon.description || coupon.label || '';
  return {
    valid: true,
    code: coupon.code,
    type: coupon.type,
    value: Number(coupon.value),
    minOrder,
    minSubtotal: minOrder,
    maxDiscount: Number(coupon.maxDiscount) || 0,
    description: desc,
    label: desc,
    discountAmount
  };
}

function listCoupons(actorRole) {
  if (actorRole !== 'admin') {
    throw new Error('Unauthorized: Administrative access required to view coupon ledger');
  }
  const currentDb = loadDb();
  return (currentDb.coupons || []).map(c => ({
    ...c,
    minOrder: Number(c.minOrder ?? c.minSubtotal ?? 0),
    minSubtotal: Number(c.minSubtotal ?? c.minOrder ?? 0),
    description: c.description || c.label || '',
    label: c.label || c.description || ''
  }));
}

function upsertCoupon(adminUserId, payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Coupon payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const adminUser = currentDb.users.find(u => u.id === adminUserId);
  if (!adminUser || adminUser.role !== 'admin') {
    throw new Error('Unauthorized: Administrative access required to manage coupons');
  }
  assertOptionalString(payload.code, 'code');
  assertOptionalString(payload.type, 'type');
  assertOptionalString(payload.description, 'description');
  assertOptionalString(payload.label, 'label');
  if (payload.active !== undefined && typeof payload.active !== 'boolean') {
    const err = new Error('Invalid active: must be a boolean');
    err.statusCode = 400;
    throw err;
  }
  const code = String(payload.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    throw new Error('Coupon code must be 3–24 uppercase letters, numbers, hyphens, or underscores');
  }
  const rawType = String(payload.type || '').toLowerCase();
  const type = (rawType === 'fixed' || rawType === 'flat') ? 'fixed' : (rawType === 'percent' ? 'percent' : null);
  if (!type) {
    throw new Error('Coupon type must be percent or fixed');
  }
  const value = assertOptionalFiniteNumber(payload.value, 'value', { allowNull: false });
  if (value <= 0 || (type === 'percent' && value > 90)) {
    throw new Error(type === 'percent' ? 'Percentage value must be between 1 and 90' : 'Fixed discount value must be greater than 0');
  }
  const rawMinOrder = payload.minOrder !== undefined ? payload.minOrder : payload.minSubtotal;
  const checkedMin = assertOptionalFiniteNumber(rawMinOrder, 'minOrder', { min: 0 });
  const minOrder = checkedMin !== null ? Math.round(checkedMin) : 0;
  const checkedMax = assertOptionalFiniteNumber(payload.maxDiscount, 'maxDiscount', { min: 0 });
  const maxDiscount = checkedMax !== null
    ? Math.round(checkedMax)
    : (type === 'fixed' ? value : 0);
  const active = payload.active !== undefined ? payload.active : true;
  const description = String(payload.description || payload.label || '').trim().slice(0, 140) ||
    (type === 'percent' ? `${value}% off orders ৳${minOrder.toLocaleString('en-BD')}+` : `Flat ৳${value} off orders ৳${minOrder.toLocaleString('en-BD')}+`);

  if (!Array.isArray(currentDb.coupons)) currentDb.coupons = [];
  const existingIdx = currentDb.coupons.findIndex(c => String(c.code || '').toUpperCase() === code);
  const record = { code, type, value, minOrder, minSubtotal: minOrder, maxDiscount, active, description, label: description };
  if (existingIdx >= 0) {
    currentDb.coupons[existingIdx] = record;
  } else {
    currentDb.coupons.push(record);
  }
  checkpointDb(['coupons']);
  return record;
}

function deleteCoupon(adminUserId, code) {
  const currentDb = loadDb();
  const adminUser = currentDb.users.find(u => u.id === adminUserId);
  if (!adminUser || adminUser.role !== 'admin') {
    throw new Error('Unauthorized: Administrative access required to delete coupons');
  }
  const cleanCode = String(code || '').trim().toUpperCase();
  const idx = (currentDb.coupons || []).findIndex(c => String(c.code || '').toUpperCase() === cleanCode);
  if (idx === -1) {
    throw new Error('Coupon not found');
  }
  const [removed] = currentDb.coupons.splice(idx, 1);
  checkpointDb(['coupons']);
  return removed;
}

// Order Management & Bangladesh Logistics Taxonomy
const DHAKA_METRO_AREAS = [
  'dhaka', 'gulshan', 'banani', 'baridhara', 'dhanmondi', 'uttara', 'mirpur',
  'mohammadpur', 'motijheel', 'tejgaon', 'badda', 'bashundhara', 'rampura',
  'khilgaon', 'shantinagar', 'malibagh', 'moghbazar', 'shahbagh', 'farmgate',
  'mohakhali', 'cantonment', 'lalbagh', 'puran dhaka', 'old dhaka', 'jatrabari',
  'wari', 'sutrapur', 'keraniganj', 'savar', 'dhamrai', 'ashulia', 'niketan',
  'bhatara', 'kuril', 'azimpur', 'pallabi', 'kafrul', 'khilkhet', 'aftabnagar'
];

const OUTSIDE_DHAKA_DISTRICTS = [
  'chittagong', 'chattogram', 'sylhet', 'rajshahi', 'khulna', 'barisal', 'barishal',
  'rangpur', 'mymensingh', 'comilla', 'cumilla', "cox's bazar", 'coxs bazar',
  'bogra', 'bogura', 'jessore', 'jashore', 'dinajpur', 'kushtia', 'pabna',
  'tangail', 'faridpur', 'gazipur', 'narayanganj', 'narsingdi', 'brahmanbaria',
  'feni', 'noakhali', 'lakshmipur', 'chandpur', 'sunamganj', 'habiganj',
  'moulvibazar', 'maulvibazar', 'netrokona', 'kishoreganj', 'sherpur', 'jamalpur',
  'natore', 'naogaon', 'chapai', 'chapainawabganj', 'joypurhat', 'sirajganj',
  'bagerhat', 'satkhira', 'chuadanga', 'meherpur', 'jhenaidah', 'magura',
  'narail', 'patuakhali', 'bhola', 'pirojpur', 'barguna', 'jhalokati',
  'panchagarh', 'thakurgaon', 'nilphamari', 'lalmonirhat', 'kurigram',
  'gaibandha', 'munshiganj', 'manikganj', 'rajbari', 'gopalganj', 'madaripur',
  'shariatpur', 'bandarban', 'rangamati', 'khagrachhari'
];

function resolveDeliveryZone(city, requestedZone) {
  const cleanZone = String(requestedZone || '').trim().toLowerCase();
  const safeFallback = cleanZone === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka';
  if (!city || typeof city !== 'string') return safeFallback;
  const val = city.toLowerCase().trim();
  if (!val) return safeFallback;

  // 1. Authoritative check for Outside Dhaka districts
  for (const dist of OUTSIDE_DHAKA_DISTRICTS) {
    if (val.includes(dist)) return 'outside_dhaka';
  }

  // 2. Authoritative check for Dhaka Metropolitan areas
  for (const dhaka of DHAKA_METRO_AREAS) {
    if (val.includes(dhaka)) return 'inside_dhaka';
  }

  return safeFallback;
}

function toNonNegConfigInt(val, fallback) {
  if (val === undefined || val === null || typeof val === 'boolean') return fallback;
  const s = String(val).trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

function getPublicDeliveryConfig(targetDb = null) {
  const source = targetDb || loadDb();
  const s = (source && source.settings && typeof source.settings === 'object') ? source.settings : {};
  return {
    deliveryDhaka: toNonNegConfigInt(s.deliveryDhaka, 80),
    deliveryOutside: toNonNegConfigInt(s.deliveryOutside, 150),
    freeDeliveryThreshold: toNonNegConfigInt(s.freeDeliveryThreshold, 5000)
  };
}

function calculateDeliveryCost(zone, subtotal) {
  const { deliveryDhaka, deliveryOutside, freeDeliveryThreshold } = getPublicDeliveryConfig();
  const cleanSub = Math.max(0, Number(subtotal) || 0);
  if (cleanSub >= freeDeliveryThreshold) return 0;
  return zone === 'outside_dhaka' ? deliveryOutside : deliveryDhaka;
}

function parseOrderItemQty(rawQty) {
  let qty;
  if (typeof rawQty === 'number') {
    qty = rawQty;
  } else if (typeof rawQty === 'string') {
    const trimmed = rawQty.trim();
    if (!/^\d+$/.test(trimmed)) {
      const err = new Error('Order item quantity must be a positive integer between 1 and 100');
      err.statusCode = 400;
      throw err;
    }
    qty = Number(trimmed);
  } else {
    const err = new Error('Order item quantity must be a positive integer between 1 and 100');
    err.statusCode = 400;
    throw err;
  }
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > 100) {
    const err = new Error('Order item quantity must be a safe integer between 1 and 100');
    err.statusCode = 400;
    throw err;
  }
  return qty;
}

function createOrder(userId, orderPayload) {
  if (!orderPayload || typeof orderPayload !== 'object' || Array.isArray(orderPayload)) {
    const err = new Error('Order payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const isGuest = !userId || userId === 'guest';
  let user = null;
  if (!isGuest) {
    user = currentDb.users.find(u => u.id === userId);
  }

  const {
    customerName,
    phone,
    address,
    city,
    zone = 'inside_dhaka',
    paymentMethod = 'cod',
    paymentDetails: rawPaymentDetails = null,
    couponCode = '',
    giftWrap = false,
    giftNote = '',
    items = [],
    notes = ''
  } = orderPayload;

  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error('Scent bag is empty. Please select a fragrance to proceed.');
    err.statusCode = 400;
    throw err;
  }

  for (const [fieldName, fieldVal] of [
    ['notes', notes],
    ['giftNote', giftNote],
    ['couponCode', couponCode],
    ['zone', zone],
    ['paymentMethod', paymentMethod]
  ]) {
    if (fieldVal !== undefined && fieldVal !== null && typeof fieldVal !== 'string') {
      const err = new Error(`Invalid ${fieldName}: must be a valid text string`);
      err.statusCode = 400;
      throw err;
    }
  }

  if (
    typeof customerName !== 'string' ||
    typeof phone !== 'string' ||
    typeof address !== 'string' ||
    typeof city !== 'string'
  ) {
    const err = new Error('Recipient details (name, phone, address, city) must be valid text strings');
    err.statusCode = 400;
    throw err;
  }

  const cleanCustomerName = customerName.trim();
  const cleanPhone = phone.trim();
  const cleanAddress = address.trim();
  const cleanCity = city.trim();

  if (!cleanCustomerName || !cleanPhone || !cleanAddress || !cleanCity) {
    const err = new Error('Recipient details (name, phone, address, city) are required');
    err.statusCode = 400;
    throw err;
  }
  const strippedOrderPhone = cleanPhone.replace(/[\s\-()]/g, '');
  if (!strippedOrderPhone || !/^(?:\+?880|0)?1[3-9]\d{8}$/.test(strippedOrderPhone)) {
    const err = new Error('Please enter a valid Bangladesh mobile number (e.g. 01712345678)');
    err.statusCode = 400;
    throw err;
  }

  let cleanRequestedZone = 'inside_dhaka';
  if (zone !== undefined && zone !== null && zone.trim() !== '') {
    cleanRequestedZone = zone.trim().toLowerCase();
    if (cleanRequestedZone !== 'inside_dhaka' && cleanRequestedZone !== 'outside_dhaka') {
      const err = new Error("Invalid delivery zone: Must be 'inside_dhaka' or 'outside_dhaka'");
      err.statusCode = 400;
      throw err;
    }
  }

  const cleanPaymentMethod = ['cod', 'bkash', 'nagad'].includes(String(paymentMethod || '').toLowerCase())
    ? String(paymentMethod).toLowerCase()
    : 'cod';

  let validatedPaymentDetails = null;
  if (cleanPaymentMethod === 'bkash' || cleanPaymentMethod === 'nagad') {
    if (rawPaymentDetails !== undefined && rawPaymentDetails !== null && (typeof rawPaymentDetails !== 'object' || Array.isArray(rawPaymentDetails))) {
      const err = new Error('Payment details must be a valid object');
      err.statusCode = 400;
      throw err;
    }
    const rawSenderVal = rawPaymentDetails?.senderPhone !== undefined ? rawPaymentDetails.senderPhone : orderPayload.senderPhone;
    const rawTrxVal = rawPaymentDetails?.trxId !== undefined ? rawPaymentDetails.trxId : orderPayload.trxId;
    if (
      (rawSenderVal !== undefined && rawSenderVal !== null && typeof rawSenderVal !== 'string') ||
      (rawTrxVal !== undefined && rawTrxVal !== null && typeof rawTrxVal !== 'string')
    ) {
      const err = new Error('Wallet senderPhone and trxId must be valid text strings');
      err.statusCode = 400;
      throw err;
    }
    const rawSenderPhone = String(rawSenderVal || '').trim();
    const strippedSenderPhone = rawSenderPhone.replace(/[\s\-()]/g, '');
    const trxId = String(rawTrxVal || '').trim().toUpperCase();
    if (!trxId || !/^[A-Z0-9-]{5,24}$/.test(trxId)) {
      const err = new Error('Valid wallet TrxID is required (5–24 alphanumeric characters)');
      err.statusCode = 400;
      throw err;
    }
    if (!strippedSenderPhone || !/^(?:\+?880|0)?1[3-9]\d{8}$/.test(strippedSenderPhone)) {
      const err = new Error('Valid Bangladesh wallet sender phone number is required');
      err.statusCode = 400;
      throw err;
    }
    validatedPaymentDetails = {
      provider: cleanPaymentMethod,
      senderPhone: rawSenderPhone,
      trxId,
      verificationStatus: 'submitted'
    };
  }

  // Validate stock vs bag BEFORE deducting so a failed coupon/stock check never leaves partial deductions
  let rawSubtotal = 0;
  let bundleDiscounts = 0;
  const legacyComboSkus = new Set();
  const pendingDeductions = [];
  const validatedItems = [];

  function queueStockDeduction(skuId, neededQty, displayLabel) {
    const canonId = resolveCanonicalSkuId(skuId, { stripBlend: true });
    if (!canonId || isReservedProtoKey(canonId)) {
      const err = new Error('Invalid fragrance SKU ID');
      err.statusCode = 400;
      throw err;
    }
    const allocatedSoFar = pendingDeductions
      .filter(d => d.fragId === canonId)
      .reduce((s, d) => s + d.qty, 0);
    const currentStock = getStockValue(currentDb, canonId);
    if (currentStock - allocatedSoFar < neededQty) {
      const err = new Error(`Insufficient stock for fragrance ${displayLabel || canonId}. Available: ${Math.max(0, currentStock - allocatedSoFar)}`);
      err.statusCode = 400;
      throw err;
    }
    pendingDeductions.push({ fragId: canonId, qty: neededQty });
  }

  function isEligibleDuoFlacon(skuId, dbProdOverride, cat, catalogProd, unitPrice) {
    if (!Number.isFinite(unitPrice) || unitPrice < 400) return false;
    if (cat && /miniature|atomizer|5ml/i.test(String(cat.name || ''))) return false;
    const range = String(dbProdOverride?.range || catalogProd?.range || (skuId.startsWith('V') ? 'curated' : 'atelier')).toLowerCase();
    if (!cat && range === 'curated') {
      const bottleMl = Number(dbProdOverride?.bottleSizeMl ?? catalogProd?.bottleSizeMl);
      const sizeStr = String(dbProdOverride?.size || catalogProd?.size || '');
      if (bottleMl !== 50 && !/\b50\s*ml\b/i.test(sizeStr)) return false;
    }
    return true;
  }

  function resolveBundleComponent(cid, mode) {
    const rawCid = String(cid || '').trim();
    if (!rawCid || /-blend$/i.test(rawCid) || isReservedProtoKey(rawCid)) return null;
    const cleanCid = resolveCanonicalSkuId(rawCid, { stripBlend: false });
    if (!cleanCid || !isValidCatalogProductId(cleanCid)) return null;
    const cleanLower = cleanCid.toLowerCase();
    const dbProdOverride = (currentDb.products || []).find(
      pr => pr && (
        pr.id === cleanCid || pr.sku === cleanCid ||
        String(pr.id || '').toLowerCase() === cleanLower ||
        String(pr.sku || '').toLowerCase() === cleanLower
      )
    );
    if (dbProdOverride && (dbProdOverride.status === 'archived' || dbProdOverride.status === 'draft')) return null;
    const cat = hasOwn(CATALOG_PRICES, cleanCid) ? CATALOG_PRICES[cleanCid] : null;
    const catalogProd = catalogService ? catalogService.getProductById(cleanCid) : null;

    if (mode === 'trio') {
      // Strictly eligible 10ml Discovery Triptych decants only (no full-bottle fallback, <= ৳750 per 10ml decant)
      const explicit10ml = Number(
        dbProdOverride?.decantPrices?.['10ml'] ??
        dbProdOverride?.prices?.decant ??
        catalogProd?.decantPrices?.['10ml'] ??
        cat?.decant ??
        0
      );
      if (!Number.isFinite(explicit10ml) || explicit10ml <= 0 || explicit10ml > 750) return null;
      return {
        id: cleanCid,
        price: Math.round(explicit10ml),
        name: dbProdOverride?.name || cat?.name || catalogProd?.name || cleanCid
      };
    }

    // COMBO-DUO: eligible 50ml flacons only (>= ৳400 per flacon)
    let p = null;
    if (dbProdOverride) {
      p = getAuthoritativePrice(cleanCid, '50ml Flacon');
    } else if (cat) {
      p = cat.flacon50 || null;
    } else if (catalogProd) {
      if (catalogProd.range === 'expressions' || catalogProd.range === 'atelier') {
        p = catalogProd.sellPrices?.['50ml'] ?? null;
      } else {
        p = getAuthoritativePrice(cleanCid, '50ml Flacon');
      }
    }
    if (p === null || !Number.isFinite(p) || !isEligibleDuoFlacon(cleanCid, dbProdOverride, cat, catalogProd, p)) {
      return null;
    }
    return {
      id: cleanCid,
      price: Math.round(p),
      name: dbProdOverride?.name || cat?.name || catalogProd?.name || cleanCid
    };
  }

  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      const err = new Error('Each order item must be a valid object');
      err.statusCode = 400;
      throw err;
    }
    const qty = parseOrderItemQty(item.qty);
    if (typeof item.id !== 'string') {
      const err = new Error('Each order item must specify a valid fragrance SKU ID');
      err.statusCode = 400;
      throw err;
    }
    const fragId = item.id.trim();
    assertNotReservedKey(fragId, 'fragrance SKU ID');
    if (!fragId) {
      const err = new Error('Each order item must specify a valid fragrance SKU ID');
      err.statusCode = 400;
      throw err;
    }
    if (item.format !== undefined && item.format !== null && typeof item.format !== 'string') {
      const err = new Error('Order item format must be a valid text string');
      err.statusCode = 400;
      throw err;
    }
    if (
      item.size !== undefined &&
      item.size !== null &&
      typeof item.size !== 'string' &&
      !(typeof item.size === 'number' && Number.isFinite(item.size))
    ) {
      const err = new Error('Order item size must be a valid text string');
      err.statusCode = 400;
      throw err;
    }
    if (item.name !== undefined && item.name !== null && typeof item.name !== 'string') {
      const err = new Error('Order item name must be a valid text string');
      err.statusCode = 400;
      throw err;
    }
    assertOptionalString(item.range, 'order item range');
    assertOptionalString(item.concentration, 'order item concentration');
    let explicitSizeMl = null;
    if (item.sizeMl !== undefined && item.sizeMl !== null && item.sizeMl !== '') {
      if (typeof item.sizeMl !== 'number' || !Number.isFinite(item.sizeMl) || item.sizeMl <= 0) {
        const err = new Error('Order item sizeMl must be a positive finite number');
        err.statusCode = 400;
        throw err;
      }
      explicitSizeMl = Math.round(item.sizeMl);
    }
    const fmtStr = typeof item.format === 'string' ? item.format : '';
    const sizeStr = typeof item.size === 'string'
      ? item.size.trim()
      : (typeof item.size === 'number' && Number.isFinite(item.size) ? `${item.size}ml` : '');
    const sizeMlFromSize = sizeStr.match(/(\d+)\s*ml/i);
    const fmtMlMatch = fmtStr.match(/(\d+)\s*ml/i);
    const explicitSizeTextMl = sizeMlFromSize
      ? parseInt(sizeMlFromSize[1], 10)
      : (/^\d+$/.test(sizeStr) ? parseInt(sizeStr, 10) : null);
    const explicitFmtTextMl = fmtMlMatch ? parseInt(fmtMlMatch[1], 10) : null;
    if (explicitSizeTextMl !== null && explicitFmtTextMl !== null && explicitSizeTextMl !== explicitFmtTextMl) {
      const err = new Error(`Conflicting order item format (${explicitFmtTextMl}ml) and size (${explicitSizeTextMl}ml)`);
      err.statusCode = 400;
      throw err;
    }
    const authoritativeTextMl = explicitSizeTextMl !== null ? explicitSizeTextMl : explicitFmtTextMl;
    if (explicitSizeMl !== null && authoritativeTextMl !== null && explicitSizeMl !== authoritativeTextMl) {
      const err = new Error(`Conflicting order item sizeMl (${explicitSizeMl}ml) and format/size (${authoritativeTextMl}ml)`);
      err.statusCode = 400;
      throw err;
    }
    const isDuoBundle = fragId.startsWith('COMBO-DUO');
    const isTrioBundle = fragId.startsWith('COMBO-TRIO');
    if (!isDuoBundle && !isTrioBundle && (
      item.comboType === 'duo' ||
      item.comboType === 'trio' ||
      (item.isCombo && /(?:2x\s*50ml|3x\s*10ml)/i.test(fmtStr))
    )) {
      const err = new Error('Bundle items must use a COMBO-DUO or COMBO-TRIO SKU ID');
      err.statusCode = 400;
      throw err;
    }
    const isCustomBlend = !isDuoBundle && !isTrioBundle && (
      /-blend$/i.test(fragId) || (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0)
    );

    let unitPrice = 0;
    let billedSizeMl = null;
    let resolvedBlendOilIds = null;
    let resolvedComboIds = null;
    let canonicalItemId = fragId;
    let resolvedStockSkuId = null;
    let isEligibleLegacyCombo = false;
    if (isDuoBundle) {
      if (Array.isArray(item.comboIds) && item.comboIds.some(id => typeof id !== 'string')) {
        const err = new Error('COMBO-DUO SKU IDs must be valid text strings');
        err.statusCode = 400;
        throw err;
      }
      const cIds = Array.isArray(item.comboIds) ? item.comboIds.map(id => id.trim()).filter(Boolean) : [];
      if (cIds.length !== 2) {
        const err = new Error('COMBO-DUO requires exactly 2 valid fragrance SKU IDs');
        err.statusCode = 400;
        throw err;
      }
      const c0 = resolveBundleComponent(cIds[0], 'duo');
      const c1 = resolveBundleComponent(cIds[1], 'duo');
      if (!c0 || !c1) {
        const err = new Error(`Unknown or unpriced fragrance SKU in COMBO-DUO: ${!c0 ? cIds[0] : cIds[1]}`);
        err.statusCode = 400;
        throw err;
      }
      if (c0.id === c1.id) {
        const err = new Error('COMBO-DUO requires 2 distinct fragrance SKUs');
        err.statusCode = 400;
        throw err;
      }
      unitPrice = c0.price + c1.price;
      billedSizeMl = 50;
      resolvedComboIds = [c0.id, c1.id];
      queueStockDeduction(c0.id, qty, c0.name);
      queueStockDeduction(c1.id, qty, c1.name);
      bundleDiscounts += Math.min(unitPrice, 400) * qty;
    } else if (isTrioBundle) {
      if (Array.isArray(item.comboIds) && item.comboIds.some(id => typeof id !== 'string')) {
        const err = new Error('COMBO-TRIO SKU IDs must be valid text strings');
        err.statusCode = 400;
        throw err;
      }
      const cIds = Array.isArray(item.comboIds) ? item.comboIds.map(id => id.trim()).filter(Boolean) : [];
      if (cIds.length !== 3) {
        const err = new Error('COMBO-TRIO requires exactly 3 valid fragrance SKU IDs');
        err.statusCode = 400;
        throw err;
      }
      const comps = cIds.map(cid => resolveBundleComponent(cid, 'trio'));
      const badIdx = comps.findIndex(c => !c);
      if (badIdx !== -1) {
        const err = new Error(`Unknown or unpriced fragrance SKU in COMBO-TRIO: ${cIds[badIdx]}`);
        err.statusCode = 400;
        throw err;
      }
      if (new Set(comps.map(c => c.id)).size !== 3) {
        const err = new Error('COMBO-TRIO requires 3 distinct fragrance SKUs');
        err.statusCode = 400;
        throw err;
      }
      unitPrice = comps[0].price + comps[1].price + comps[2].price;
      billedSizeMl = 10;
      resolvedComboIds = comps.map(c => c.id);
      for (const comp of comps) {
        queueStockDeduction(comp.id, qty, comp.name);
      }
      bundleDiscounts += Math.min(unitPrice, Math.max(0, unitPrice - 1250)) * qty;
    } else if (isCustomBlend) {
      const rawIds = (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0)
        ? item.blendOilIds
        : [fragId.replace(/-blend$/i, '')];
      if (rawIds.length === 0 || rawIds.length > 3) {
        const err = new Error('Custom blends support 1 to 3 atelier oils');
        err.statusCode = 400;
        throw err;
      }
      const oilIds = [];
      for (const raw of rawIds) {
        if (typeof raw !== 'string') {
          const err = new Error('Blend oil SKU IDs must be valid text strings');
          err.statusCode = 400;
          throw err;
        }
        const rawStr = raw.trim();
        assertNotReservedKey(rawStr, 'blend oil SKU ID');
        const clean = resolveCanonicalSkuId(rawStr, { stripBlend: true });
        if (!clean) {
          const err = new Error('Invalid blend oil SKU ID');
          err.statusCode = 400;
          throw err;
        }
        assertBlendableOilSku(currentDb, clean);
        if (!oilIds.includes(clean)) oilIds.push(clean);
      }
      if (oilIds.length === 0 || oilIds.length > 3) {
        const err = new Error('Custom blends support 1 to 3 unique atelier oils');
        err.statusCode = 400;
        throw err;
      }
      const blendEffectiveFormat = (sizeStr && !/\d+\s*ml/i.test(fmtStr))
        ? `${fmtStr.trim()} ${sizeStr}`.trim()
        : fmtStr;
      const blendDetails = getAuthoritativeBlendPriceDetails(oilIds, blendEffectiveFormat, explicitSizeMl);
      unitPrice = blendDetails.price;
      billedSizeMl = blendDetails.sizeMl;
      resolvedBlendOilIds = oilIds;
      canonicalItemId = `${oilIds[0]}-blend`;
      for (const oid of oilIds) {
        const oilMeta = catalogService ? catalogService.getProductById(oid) : null;
        queueStockDeduction(oid, qty, oilMeta?.name || CATALOG_PRICES[oid]?.name || oid);
      }
    } else {
      const canonId = resolveCanonicalSkuId(fragId, { stripBlend: false });
      assertNotReservedKey(canonId, 'fragrance SKU ID');
      const effectiveFormat = (sizeStr && !/\d+\s*ml/i.test(fmtStr))
        ? `${fmtStr.trim()} ${sizeStr}`.trim()
        : fmtStr;
      const authDetails = resolveAuthoritativePriceDetails(canonId, effectiveFormat);
      const authPrice = authDetails.price;
      if (authPrice === null || !Number.isFinite(authPrice) || authPrice <= 0) {
        const err = new Error(`Unknown or unpriced fragrance SKU: ${fragId}`);
        err.statusCode = 400;
        throw err;
      }
      unitPrice = authPrice;
      billedSizeMl = authDetails.sizeMl;
      canonicalItemId = canonId;
      resolvedStockSkuId = authDetails.stockSkuId || canonId;
      queueStockDeduction(resolvedStockSkuId, qty, item.name || resolvedStockSkuId);
      const parsedSizeStr = sizeMlFromSize ? parseInt(sizeMlFromSize[1], 10) : parseInt(sizeStr, 10);
      const hasExplicitNon50Size = (explicitSizeMl !== null && explicitSizeMl !== 50) ||
        (sizeStr !== '' && parsedSizeStr !== 50) ||
        (billedSizeMl !== null && billedSizeMl !== 50);
      const isLegacy50mlFormat = (!fmtStr.trim() || /(?:^|\D)50\s*ml(?:\b|$)/i.test(fmtStr)) &&
        !/(decant|sample|atomizer|miniature|(?:^|\D)(?:2|5|6|8|10|15|30)\s*ml(?:\b|$))/i.test(fmtStr);
      const canonCat = hasOwn(CATALOG_PRICES, canonId) ? CATALOG_PRICES[canonId] : null;
      const canonProd = catalogService ? catalogService.getProductById(canonId) : null;
      const canonDbProd = (currentDb.products || []).find(pr => pr && (pr.id === canonId || pr.sku === canonId));
      isEligibleLegacyCombo = Boolean(
        item.isCombo &&
        !hasExplicitNon50Size &&
        isLegacy50mlFormat &&
        unitPrice >= 1000 &&
        isEligibleDuoFlacon(canonId, canonDbProd, canonCat, canonProd, unitPrice)
      );
      if (isEligibleLegacyCombo) {
        legacyComboSkus.add(canonId);
      }
    }

    rawSubtotal += unitPrice * qty;
    const baseMetaId = canonicalItemId.replace(/-blend$/i, '');
    const prodMeta = catalogService ? catalogService.getProductById(baseMetaId) : null;
    const itemMarkedCombo = Boolean(isDuoBundle || isTrioBundle || isEligibleLegacyCombo);
    const resolvedSizeMl = billedSizeMl || prodMeta?.bottleSizeMl || 50;
    validatedItems.push({
      id: canonicalItemId,
      ...(resolvedStockSkuId && resolvedStockSkuId !== canonicalItemId ? { stockSkuId: resolvedStockSkuId } : {}),
      name: item.name || (hasOwn(CATALOG_PRICES, baseMetaId) ? CATALOG_PRICES[baseMetaId].name : null) || prodMeta?.name || 'Nefertum Fragrance',
      range: isCustomBlend ? (prodMeta?.range || 'atelier') : (typeof item.range === 'string' && item.range ? item.range : (prodMeta?.range || 'curated')),
      format: fmtStr || 'Full Flacon (50ml)',
      sizeMl: resolvedSizeMl,
      concentration: (typeof item.concentration === 'string' && item.concentration ? item.concentration : '') || prodMeta?.concentration || 'Extrait de Parfum',
      price: unitPrice,
      qty,
      isCombo: itemMarkedCombo,
      ...(resolvedBlendOilIds ? { blendOilIds: resolvedBlendOilIds } : {}),
      ...(resolvedComboIds ? {
        comboIds: resolvedComboIds,
        comboType: isDuoBundle ? 'duo' : 'trio'
      } : {})
    });
  }

  // Authoritative server-side discount calculation: Duet (-৳400), Triptych (৳1,250 bundle), and legacy combo pairs
  const legacyPairDiscount = legacyComboSkus.size >= 2 ? Math.floor(legacyComboSkus.size / 2) * 400 : 0;
  const applicableDiscounts = Math.min(rawSubtotal, bundleDiscounts + legacyPairDiscount);

  const subtotalAfterCombo = Math.max(0, rawSubtotal - applicableDiscounts);

  // Authoritative server-side promotional coupon revalidation
  let appliedCoupon = null;
  let couponDiscount = 0;
  if (couponCode && String(couponCode).trim()) {
    appliedCoupon = validateCoupon(couponCode, subtotalAfterCombo);
    couponDiscount = appliedCoupon.discountAmount;
  }

  // Commit stock deductions now that all validations passed
  const walStockDelta = {};
  for (const d of pendingDeductions) {
    const cur = getStockValue(currentDb, d.fragId);
    const nextVal = cur - d.qty;
    currentDb.stock[d.fragId] = nextVal;
    walStockDelta[d.fragId] = nextVal;
  }

  const totalDiscount = applicableDiscounts + couponDiscount;
  const authoritativeZone = resolveDeliveryZone(cleanCity, cleanRequestedZone);
  const subtotal = Math.max(0, rawSubtotal - totalDiscount);
  const deliveryCost = calculateDeliveryCost(authoritativeZone, subtotal);
  const isGiftWrapped = Boolean(giftWrap);
  const giftWrapFee = 0;
  const cleanGiftNote = isGiftWrapped ? String(giftNote || '').trim().slice(0, 240) : '';
  const finalTotal = subtotal + deliveryCost + giftWrapFee;

  let orderId;
  do {
    orderId = `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}`;
  } while ((currentDb.orders || []).some(o => o.orderId === orderId || o.id === orderId));

  const orderRecord = {
    id: orderId,
    orderId,
    userId: (!user || isGuest) ? 'guest' : userId,
    customerName: cleanCustomerName,
    phone: cleanPhone,
    address: cleanAddress,
    city: cleanCity,
    zone: authoritativeZone,
    deliveryCost,
    rawSubtotal,
    subtotal,
    comboDiscount: applicableDiscounts,
    couponCode: appliedCoupon ? appliedCoupon.code : null,
    couponDiscount,
    discountAmount: couponDiscount,
    discount: totalDiscount,
    giftWrap: isGiftWrapped,
    giftWrapFee,
    giftWrapCost: giftWrapFee,
    giftNote: cleanGiftNote,
    finalTotal,
    paymentMethod: cleanPaymentMethod,
    paymentDetails: validatedPaymentDetails,
    items: validatedItems,
    notes: (notes || '').trim(),
    status: 'pending',
    placedAt: new Date().toISOString()
  };

  currentDb.orders.unshift(orderRecord);
  invalidateAdminProductsCache();
  bumpDerivedVersion('orders');
  appendWal(
    { op: 'order.create', order: orderRecord, stockDelta: Object.keys(walStockDelta).length ? walStockDelta : null },
    Object.keys(walStockDelta).length ? ['orders', 'stock'] : ['orders']
  );

  return orderRecord;
}

function getOrders(userId, role) {
  const currentDb = loadDb();
  if (role === 'customer') {
    // Strictly scoped to customer's own orders
    return currentDb.orders.filter(o => o.userId === userId);
  }
  // Workers and Admins see all orders
  return currentDb.orders;
}

function getOrderById(orderId, userId, role) {
  const currentDb = loadDb();
  const order = currentDb.orders.find(o => o.orderId === orderId || o.id === orderId);
  if (!order) return null;

  // Security enforcement: Customers can only access their own order
  if (role === 'customer' && order.userId !== userId) {
    return null;
  }
  return order;
}

const CANONICAL_ORDER_STATUSES = ['pending', 'paid', 'packed', 'shipped', 'delivered', 'cancelled'];
const ORDER_STATUS_ALIASES = {
  pending: 'pending',
  paid: 'paid',
  confirmed: 'paid',
  macerating: 'paid',
  packed: 'packed',
  shipped: 'shipped',
  dispatched: 'shipped',
  delivered: 'delivered',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  refunded: 'cancelled',
  closed: 'cancelled'
};

function normalizeOrderStatus(status) {
  const key = String(status || '').trim().toLowerCase();
  return ORDER_STATUS_ALIASES[key] || null;
}

function updateOrderStatus(orderId, status, actorRole) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Only staff and administrators can update order status');
    err.statusCode = 403;
    throw err;
  }
  if (typeof status !== 'string') {
    const err = new Error(`Invalid status: Must be one of ${CANONICAL_ORDER_STATUSES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }
  const nextStatus = normalizeOrderStatus(status);
  if (!nextStatus) {
    const err = new Error(`Invalid status: Must be one of ${CANONICAL_ORDER_STATUSES.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  const currentDb = loadDb();
  const order = currentDb.orders.find(o => o.orderId === orderId || o.id === orderId);
  if (!order) {
    const err = new Error('Order not found');
    err.statusCode = 404;
    throw err;
  }

  const curStatus = normalizeOrderStatus(order.status) || 'pending';
  if ((curStatus === 'delivered' || curStatus === 'cancelled') && actorRole === 'worker') {
    const err = new Error(`Terminal order status '${curStatus}' cannot be modified by worker`);
    err.statusCode = 403;
    throw err;
  }

  let walStockDelta = null;
  let walStockRestored = undefined;
  if (nextStatus === 'cancelled' && !order.stockRestored) {
    if (!currentDb.stock || typeof currentDb.stock !== 'object') {
      currentDb.stock = {};
    }
    walStockDelta = {};
    for (const item of (order.items || [])) {
      const qty = Math.max(1, parseInt(item.qty, 10) || 1);
      if (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0) {
        for (const oid of item.blendOilIds) {
          const cleanOid = resolveCanonicalSkuId(oid, { stripBlend: true });
          if (cleanOid && !isReservedProtoKey(cleanOid)) {
            const cur = getStockValue(currentDb, cleanOid);
            currentDb.stock[cleanOid] = cur + qty;
            walStockDelta[cleanOid] = currentDb.stock[cleanOid];
          }
        }
      } else if (item.isCombo && Array.isArray(item.comboIds) && item.comboIds.length > 0) {
        for (const cid of item.comboIds) {
          const cleanCid = resolveCanonicalSkuId(cid, { stripBlend: false });
          if (cleanCid && !isReservedProtoKey(cleanCid)) {
            const cur = getStockValue(currentDb, cleanCid);
            currentDb.stock[cleanCid] = cur + qty;
            walStockDelta[cleanCid] = currentDb.stock[cleanCid];
          }
        }
      } else {
        const cleanId = resolveCanonicalSkuId(item.stockSkuId || item.id, { stripBlend: true });
        if (cleanId && !isReservedProtoKey(cleanId)) {
          const cur = getStockValue(currentDb, cleanId);
          currentDb.stock[cleanId] = cur + qty;
          walStockDelta[cleanId] = currentDb.stock[cleanId];
        }
      }
    }
    order.stockRestored = true;
    order.stockRestoredAt = new Date().toISOString();
    walStockRestored = true;
  } else if (curStatus === 'cancelled' && nextStatus !== 'cancelled' && order.stockRestored) {
    if (!currentDb.stock || typeof currentDb.stock !== 'object') {
      currentDb.stock = {};
    }
    const pendingReactivation = [];
    const checkAndQueue = (skuId, qtyNeeded) => {
      const cleanId = resolveCanonicalSkuId(skuId, { stripBlend: true });
      if (!cleanId || isReservedProtoKey(cleanId)) return;
      const already = pendingReactivation
        .filter(d => d.skuId === cleanId)
        .reduce((s, d) => s + d.qty, 0);
      const avail = getStockValue(currentDb, cleanId);
      if (avail - already < qtyNeeded) {
        const err = new Error(`Insufficient stock to reactivate order for SKU ${cleanId}. Available: ${Math.max(0, avail - already)}`);
        err.statusCode = 400;
        throw err;
      }
      pendingReactivation.push({ skuId: cleanId, qty: qtyNeeded });
    };

    for (const item of (order.items || [])) {
      const qty = Math.max(1, parseInt(item.qty, 10) || 1);
      if (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0) {
        for (const oid of item.blendOilIds) {
          checkAndQueue(oid, qty);
        }
      } else if (item.isCombo && Array.isArray(item.comboIds) && item.comboIds.length > 0) {
        for (const cid of item.comboIds) {
          checkAndQueue(cid, qty);
        }
      } else {
        checkAndQueue(item.stockSkuId || item.id, qty);
      }
    }

    walStockDelta = {};
    for (const d of pendingReactivation) {
      currentDb.stock[d.skuId] = getStockValue(currentDb, d.skuId) - d.qty;
      walStockDelta[d.skuId] = currentDb.stock[d.skuId];
    }
    order.stockRestored = false;
    delete order.stockRestoredAt;
    walStockRestored = false;
  }

  order.status = nextStatus;
  order.updatedAt = new Date().toISOString();
  invalidateAdminProductsCache();
  bumpDerivedVersion('orders', 'products');
  appendWal(
    {
      op: 'order.update',
      orderId: order.orderId || order.id,
      status: order.status,
      updatedAt: order.updatedAt,
      ...(walStockRestored !== undefined ? { stockRestored: walStockRestored } : {}),
      ...(order.stockRestoredAt ? { stockRestoredAt: order.stockRestoredAt } : {}),
      ...(walStockDelta && Object.keys(walStockDelta).length ? { stockDelta: walStockDelta } : {})
    },
    walStockDelta && Object.keys(walStockDelta).length ? ['orders', 'stock'] : ['orders']
  );

  return order;
}

// Order-Linked Customer & Staff Chat
function getOrderChat(orderId, userId, role) {
  const order = getOrderById(orderId, userId, role);
  if (!order) {
    throw new Error('Order not found or unauthorized to view conversations for this order');
  }

  const currentDb = loadDb();
  return currentDb.chats.filter(c => c.orderId === order.orderId);
}

function addOrderChatMessage(orderId, userId, senderName, senderRole, message) {
  const order = getOrderById(orderId, userId, senderRole);
  if (!order) {
    throw new Error('Order not found or unauthorized to participate in this conversation');
  }

  if (typeof message !== 'string') {
    const err = new Error('Message content must be a valid text string');
    err.statusCode = 400;
    throw err;
  }
  const text = message.trim();
  if (!text) {
    const err = new Error('Message content cannot be empty');
    err.statusCode = 400;
    throw err;
  }

  const currentDb = loadDb();
  const chatMessage = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    customerId: (order.userId && order.userId !== 'guest') ? order.userId : null,
    orderId: order.orderId,
    userId,
    senderId: userId,
    senderName,
    senderRole, // 'customer', 'worker', or 'admin'
    message: text,
    timestamp: new Date().toISOString()
  };

  currentDb.chats.push(chatMessage);
  appendWal({ op: 'chat.add', message: chatMessage }, ['chats']);
  return chatMessage;
}

// Concierge Customer & Staff Chat Engine
function getCustomerChat(customerId, requestingUserId, requestingRole) {
  if (requestingRole === 'customer' && customerId !== requestingUserId) {
    throw new Error('Unauthorized to view this conversation');
  }

  const currentDb = loadDb();
  const customerOrders = new Set(
    currentDb.orders.filter(o => o.userId === customerId).map(o => o.orderId)
  );

  return currentDb.chats.filter(c => {
    if (c.customerId === customerId) return true;
    if (c.orderId && customerOrders.has(c.orderId)) return true;
    if (c.userId === customerId && c.senderRole === 'customer') return true;
    return false;
  }).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
}

function addChatMessage(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Chat message payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  const { customerId, orderId = null, senderId, senderName, senderRole, message } = payload;
  if (typeof message !== 'string') {
    const err = new Error('Message content must be a valid text string');
    err.statusCode = 400;
    throw err;
  }
  const text = message.trim();
  if (!text) {
    const err = new Error('Message content cannot be empty');
    err.statusCode = 400;
    throw err;
  }
  if (customerId !== undefined && customerId !== null && typeof customerId !== 'string') {
    const err = new Error('Customer ID must be a valid text string');
    err.statusCode = 400;
    throw err;
  }
  if (orderId !== undefined && orderId !== null && typeof orderId !== 'string') {
    const err = new Error('Order ID must be a valid text string');
    err.statusCode = 400;
    throw err;
  }

  const currentDb = loadDb();
  let targetCustomerId = customerId;

  if (senderRole === 'customer') {
    targetCustomerId = senderId;
  } else if (!targetCustomerId) {
    if (orderId) {
      const order = currentDb.orders.find(o => o.orderId === orderId || o.id === orderId);
      if (order && order.userId && order.userId !== 'guest') targetCustomerId = order.userId;
    }
    if (!targetCustomerId) {
      throw new Error('Customer ID is required for staff replies');
    }
  }

  const chatMessage = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    customerId: targetCustomerId,
    orderId: orderId || null,
    userId: senderId,
    senderId,
    senderName,
    senderRole, // 'customer', 'worker', 'admin'
    message: text,
    timestamp: new Date().toISOString()
  };

  currentDb.chats.push(chatMessage);
  appendWal({ op: 'chat.add', message: chatMessage }, ['chats']);
  return chatMessage;
}

function isDigitCode(c) {
  return c >= 48 && c <= 57;
}

function isFastIsoUtcMs(ts) {
  if (typeof ts !== 'string' || ts.length !== 24) return false;
  if (
    ts.charCodeAt(4) !== 45 || // '-'
    ts.charCodeAt(7) !== 45 || // '-'
    ts.charCodeAt(10) !== 84 || // 'T'
    ts.charCodeAt(13) !== 58 || // ':'
    ts.charCodeAt(16) !== 58 || // ':'
    ts.charCodeAt(19) !== 46 || // '.'
    ts.charCodeAt(23) !== 90 // 'Z'
  ) {
    return false;
  }
  if (
    !isDigitCode(ts.charCodeAt(0)) || !isDigitCode(ts.charCodeAt(1)) ||
    !isDigitCode(ts.charCodeAt(2)) || !isDigitCode(ts.charCodeAt(3)) ||
    !isDigitCode(ts.charCodeAt(5)) || !isDigitCode(ts.charCodeAt(6)) ||
    !isDigitCode(ts.charCodeAt(8)) || !isDigitCode(ts.charCodeAt(9)) ||
    !isDigitCode(ts.charCodeAt(11)) || !isDigitCode(ts.charCodeAt(12)) ||
    !isDigitCode(ts.charCodeAt(14)) || !isDigitCode(ts.charCodeAt(15)) ||
    !isDigitCode(ts.charCodeAt(17)) || !isDigitCode(ts.charCodeAt(18)) ||
    !isDigitCode(ts.charCodeAt(20)) || !isDigitCode(ts.charCodeAt(21)) ||
    !isDigitCode(ts.charCodeAt(22))
  ) {
    return false;
  }
  const month = (ts.charCodeAt(5) - 48) * 10 + (ts.charCodeAt(6) - 48);
  const day = (ts.charCodeAt(8) - 48) * 10 + (ts.charCodeAt(9) - 48);
  if (month < 1 || month > 12 || day < 1) return false;
  if (month === 2) {
    // Exclude Feb 29+ so leap/rollover dates fall back to Date parsing for exact parity.
    if (day > 28) return false;
  } else if (month === 4 || month === 6 || month === 9 || month === 11) {
    if (day > 30) return false;
  } else if (day > 31) {
    return false;
  }
  const hour = (ts.charCodeAt(11) - 48) * 10 + (ts.charCodeAt(12) - 48);
  const minute = (ts.charCodeAt(14) - 48) * 10 + (ts.charCodeAt(15) - 48);
  const second = (ts.charCodeAt(17) - 48) * 10 + (ts.charCodeAt(18) - 48);
  return hour <= 23 && minute <= 59 && second <= 59;
}

function getConciergeThreads(requestingRole) {
  if (!['worker', 'admin'].includes(requestingRole)) {
    throw new Error('Unauthorized: Staff access required');
  }

  const currentDb = loadDb();
  const chats = currentDb.chats;
  if (!chats.length) return [];

  const usersById = new Map();
  const users = currentDb.users;
  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    if (u && !usersById.has(u.id)) usersById.set(u.id, u);
  }

  // Build orders lookup lazily so calls where every chat has customerId avoid scanning orders.
  let ordersById = null;
  function getOrderByKey(key) {
    if (ordersById === null) {
      ordersById = new Map();
      const orders = currentDb.orders;
      for (let i = 0; i < orders.length; i++) {
        const o = orders[i];
        if (!o) continue;
        if (o.orderId && !ordersById.has(o.orderId)) ordersById.set(o.orderId, o);
        if (o.id && !ordersById.has(o.id)) ordersById.set(o.id, o);
      }
    }
    return ordersById.get(key);
  }

  const threadsMap = new Map();

  // Associate all chat messages
  for (let i = 0; i < chats.length; i++) {
    const c = chats[i];
    let cId = c.customerId;
    if (!cId && c.orderId) {
      const order = getOrderByKey(c.orderId);
      if (order && order.userId && order.userId !== 'guest') cId = order.userId;
    }
    if (!cId && c.senderRole === 'customer') {
      cId = c.userId || c.senderId;
    }
    if (!cId) continue;

    let thread = threadsMap.get(cId);
    if (!thread) {
      const custUser = usersById.get(cId);
      const city = custUser?.addresses?.insideDhaka?.city || custUser?.addresses?.outsideDhaka?.city || 'Dhaka';
      thread = {
        customerId: cId,
        customerName: custUser?.name || 'Valued Patron',
        customerEmail: custUser?.email || '',
        customerCity: city,
        customerPhone: custUser?.phone || '',
        latestMessage: '',
        latestTimestamp: '',
        unreadCount: 0,
        messages: []
      };
      threadsMap.set(cId, thread);
    }

    thread.messages.push(c);
  }

  const result = [];
  for (const thread of threadsMap.values()) {
    const msgs = thread.messages;
    if (msgs.length === 0) continue;

    if (msgs.length > 1) {
      let allIso = isFastIsoUtcMs(msgs[0].timestamp);
      let sorted = allIso;
      if (allIso) {
        let prevTs = msgs[0].timestamp;
        for (let i = 1; i < msgs.length; i++) {
          const curTs = msgs[i].timestamp;
          if (!isFastIsoUtcMs(curTs)) {
            allIso = false;
            sorted = false;
            break;
          }
          if (curTs < prevTs) {
            sorted = false;
          }
          prevTs = curTs;
        }
      }

      if (!sorted) {
        if (allIso) {
          msgs.sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0));
        } else {
          const keyed = new Array(msgs.length);
          for (let i = 0; i < msgs.length; i++) {
            keyed[i] = { msg: msgs[i], ms: new Date(msgs[i].timestamp).getTime() };
          }
          let keyedSorted = true;
          for (let i = 1; i < keyed.length; i++) {
            const diff = keyed[i].ms - keyed[i - 1].ms;
            if (diff < 0 || Number.isNaN(diff)) {
              keyedSorted = false;
              break;
            }
          }
          if (!keyedSorted) {
            keyed.sort((a, b) => a.ms - b.ms);
            for (let i = 0; i < msgs.length; i++) msgs[i] = keyed[i].msg;
          }
        }
      }
    }

    const latest = msgs[msgs.length - 1];

    thread.latestMessage = latest.message;
    thread.latestTimestamp = latest.timestamp;

    // Accurate unread count: count customer messages sent after the latest staff reply
    let unread = 0;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].senderRole === 'customer') {
        unread++;
      } else {
        break; // Reached staff reply
      }
    }
    thread.unreadCount = unread;
    result.push(thread);
  }

  if (result.length > 1) {
    let prevHasTs = Boolean(result[0].latestTimestamp);
    let prevTs = prevHasTs ? result[0].latestTimestamp : '';
    let allThreadIso = !prevHasTs || isFastIsoUtcMs(prevTs);
    let threadsSorted = allThreadIso;

    if (allThreadIso) {
      for (let i = 1; i < result.length; i++) {
        const curRawTs = result[i].latestTimestamp;
        const curHasTs = Boolean(curRawTs);
        if (curHasTs && !isFastIsoUtcMs(curRawTs)) {
          allThreadIso = false;
          threadsSorted = false;
          break;
        }
        if ((!prevHasTs && curHasTs) || (prevHasTs && curHasTs && curRawTs > prevTs)) {
          threadsSorted = false;
        }
        prevHasTs = curHasTs;
        prevTs = curHasTs ? curRawTs : '';
      }
    }

    if (!threadsSorted) {
      if (allThreadIso) {
        result.sort((a, b) => {
          const at = a.latestTimestamp;
          const bt = b.latestTimestamp;
          if (!at && !bt) return 0;
          if (!at) return 1;
          if (!bt) return -1;
          return bt < at ? -1 : bt > at ? 1 : 0;
        });
      } else {
        const keyed = new Array(result.length);
        for (let i = 0; i < result.length; i++) {
          const thread = result[i];
          const ts = thread.latestTimestamp;
          const hasTs = Boolean(ts);
          keyed[i] = { thread, hasTs, ms: hasTs ? new Date(ts).getTime() : NaN };
        }
        keyed.sort((a, b) => {
          if (!a.hasTs && !b.hasTs) return 0;
          if (!a.hasTs) return 1;
          if (!b.hasTs) return -1;
          return b.ms - a.ms;
        });
        for (let i = 0; i < result.length; i++) result[i] = keyed[i].thread;
      }
    }
  }


  return result;
}

function getAllChats(role) {
  if (!['worker', 'admin'].includes(role)) {
    throw new Error('Unauthorized: Staff access required');
  }
  const currentDb = loadDb();
  return currentDb.chats;
}

function getStock() {
  const currentDb = loadDb();
  return { ...currentDb.stock };
}

function setStock(skuId, qty) {
  const cleanId = String(skuId || '').trim();
  if (!cleanId) {
    const err = new Error('SKU ID is required');
    err.statusCode = 400;
    throw err;
  }
  assertNotReservedKey(cleanId, 'SKU ID');
  const num = Number(qty);
  if (!Number.isFinite(num) || num < 0) {
    const err = new Error('Stock quantity must be a non-negative finite number');
    err.statusCode = 400;
    throw err;
  }
  const canonicalId = resolveCanonicalSkuId(cleanId, { stripBlend: true }) || cleanId;
  assertNotReservedKey(canonicalId, 'SKU ID');
  const currentDb = loadDb();
  if (!currentDb.stock) currentDb.stock = {};
  currentDb.stock[canonicalId] = Math.round(num);
  invalidateAdminProductsCache();
  bumpDerivedVersion('products');
  appendWal({ op: 'stock.set', skuId: canonicalId, qty: currentDb.stock[canonicalId] }, ['stock']);

  return currentDb.stock[canonicalId];
}

// Patron Reviews & 5-Star Histogram Engine
function normalizeReviewProductId(rawPid) {
  const pid = String(rawPid || '').trim();
  if (!pid || isReservedProtoKey(pid)) return '';
  const isBlend = /-blend$/i.test(pid);
  const canonBase = resolveCanonicalSkuId(pid, { stripBlend: true });
  if (!canonBase) return pid;
  return isBlend ? `${canonBase}-blend` : canonBase;
}

function normalizeReviewProductIdWithMap(rawPid, currentDb, aliasMap, memo) {
  const pid = String(rawPid || '').trim();
  if (!pid || isReservedProtoKey(pid)) return '';
  if (memo && memo.has(pid)) return memo.get(pid);
  const isBlend = /-blend$/i.test(pid);
  const canonBase = resolveCanonicalSkuIdWithMap(pid, currentDb, aliasMap, { stripBlend: true });
  const result = canonBase ? (isBlend ? `${canonBase}-blend` : canonBase) : pid;
  if (memo) memo.set(pid, result);
  return result;
}

function getReviewsIndexCache(currentDb) {
  const stockObj = currentDb.stock && typeof currentDb.stock === 'object' ? currentDb.stock : null;
  if (
    reviewsIndexCache &&
    reviewsIndexCache.dbRef === currentDb &&
    reviewsIndexCache.reviewsVersion === derivedVersions.reviews &&
    reviewsIndexCache.productsVersion === derivedVersions.products &&
    isArraySnapshotValid(reviewsIndexCache.reviewsSnap, currentDb.reviews) &&
    isArraySnapshotValid(reviewsIndexCache.productsSnap, currentDb.products) &&
    reviewsIndexCache.stockRef === stockObj
  ) {
    return reviewsIndexCache;
  }

  const aliasMap = getProductAliasMap(currentDb);
  const normPidMap = new Map();
  const resolveNormPid = (rawPid) => {
    const key = String(rawPid || '').trim();
    if (normPidMap.has(key)) return normPidMap.get(key);
    const val = normalizeReviewProductIdWithMap(key, currentDb, aliasMap, null);
    if (normPidMap.size < REVIEWS_NORM_PID_CACHE_MAX) {
      normPidMap.set(key, val);
    }
    return val;
  };

  const buckets = new Map();
  for (const r of (currentDb.reviews || [])) {
    if (!r) continue;
    const rawPid = String(r.productId || '').trim();
    const canonPid = resolveNormPid(rawPid) || rawPid;
    let bucket = buckets.get(canonPid);
    if (!bucket) {
      bucket = [];
      buckets.set(canonPid, bucket);
    }
    const { userId: _uid, ...pub } = r;
    const stars = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
    const ts = new Date(r.createdAt).getTime();
    bucket.push({ pub, stars, ts });
  }

  const byProduct = new Map();
  for (const [canonPid, items] of buckets.entries()) {
    items.sort((a, b) => b.ts - a.ts);
    const ratingBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    const publicReviews = new Array(items.length);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      ratingBreakdown[it.stars] = (ratingBreakdown[it.stars] || 0) + 1;
      sum += it.stars;
      publicReviews[i] = it.pub;
    }
    const totalReviews = items.length;
    const averageRating = totalReviews > 0 ? Number((sum / totalReviews).toFixed(1)) : 0;
    byProduct.set(canonPid, {
      averageRating,
      totalReviews,
      ratingBreakdown,
      publicReviews
    });
  }

  reviewsIndexCache = {
    dbRef: currentDb,
    reviewsVersion: derivedVersions.reviews,
    productsVersion: derivedVersions.products,
    reviewsSnap: getArraySnapshot(currentDb.reviews),
    productsSnap: getArraySnapshot(currentDb.products),
    stockRef: stockObj,
    normPidMap,
    byProduct
  };
  return reviewsIndexCache;
}

function getProductReviews(productId) {
  const currentDb = loadDb();
  const cache = getReviewsIndexCache(currentDb);
  const pid = String(productId || '').trim();
  let canonicalPid;
  if (cache.normPidMap.has(pid)) {
    canonicalPid = cache.normPidMap.get(pid) || pid;
  } else {
    const aliasMap = getProductAliasMap(currentDb);
    const resolved = normalizeReviewProductIdWithMap(pid, currentDb, aliasMap, null);
    if (cache.normPidMap.size < REVIEWS_NORM_PID_CACHE_MAX) {
      cache.normPidMap.set(pid, resolved);
    }
    canonicalPid = resolved || pid;
  }

  const entry = cache.byProduct.get(canonicalPid);
  if (!entry) {
    return {
      productId: canonicalPid,
      averageRating: 0,
      totalReviews: 0,
      totalCount: 0,
      ratingBreakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      reviews: []
    };
  }

  return {
    productId: canonicalPid,
    averageRating: entry.averageRating,
    totalReviews: entry.totalReviews,
    totalCount: entry.totalReviews,
    ratingBreakdown: { ...entry.ratingBreakdown },
    distribution: { ...entry.ratingBreakdown },
    reviews: entry.publicReviews.map(r => ({ ...r }))
  };
}

let ALL_CATALOG_IDS = null;
function findDbProductByIdOrSku(products, key, keyLower) {
  if (!Array.isArray(products) || products.length === 0) return null;
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    if (!p) continue;
    const pid = p.id;
    const psku = p.sku;
    if (pid === key || psku === key) return p;
    if (pid && String(pid).toLowerCase() === keyLower) return p;
    if (psku && String(psku).toLowerCase() === keyLower) return p;
  }
  return null;
}

function isValidCatalogProductId(pid) {
  const raw = String(pid || '').trim();
  if (!raw || isReservedProtoKey(raw)) return false;
  const cleanPid = raw.replace(/-blend$/i, '');
  if (!cleanPid || isReservedProtoKey(cleanPid)) return false;
  const currentDb = loadDb();
  const products = currentDb.products;
  const cleanLower = cleanPid.toLowerCase();
  const directMatch = findDbProductByIdOrSku(products, cleanPid, cleanLower);
  if (directMatch) {
    if (directMatch.id && isReservedProtoKey(String(directMatch.id))) return false;
    return !directMatch.status || directMatch.status === 'active';
  }
  const upperPid = cleanPid.toUpperCase();
  if (hasOwn(CATALOG_PRICES, cleanPid) || hasOwn(CATALOG_PRICES, upperPid)) return true;
  if (catalogService) {
    const prod = catalogService.getProductById(cleanPid);
    if (!prod || !prod.id) return false;
    const prodId = String(prod.id);
    if (isReservedProtoKey(prodId)) return false;
    const prodIdLower = prodId.toLowerCase();
    if (prodIdLower !== cleanLower) {
      const canonicalOverride = findDbProductByIdOrSku(products, prodId, prodIdLower);
      if (canonicalOverride) {
        return !canonicalOverride.status || canonicalOverride.status === 'active';
      }
    }
    return true;
  }
  if (!ALL_CATALOG_IDS) {
    try {
      const p = path.join(__dirname, 'assets', 'publicCatalog.json');
      if (fs.existsSync(p)) {
        const { hydrateCatalogData } = require('./assets/fragranceStats.js');
        const rawJson = hydrateCatalogData(JSON.parse(fs.readFileSync(p, 'utf8')));
        const allItems = [...(rawJson.atelier || []), ...(rawJson.expressions || []), ...(rawJson.curated || [])];
        ALL_CATALOG_IDS = new Set(allItems.map(i => i.id));
      } else {
        ALL_CATALOG_IDS = new Set();
      }
    } catch (_) {
      ALL_CATALOG_IDS = new Set();
    }
  }
  return ALL_CATALOG_IDS.has(cleanPid) || ALL_CATALOG_IDS.has(upperPid);
}

function addProductReview(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Review payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  const { productId, userId = 'guest', authorName = '', customerName = '', phone = '', orderId = '', city = '', format = '', formatPurchased = '', rating, title = '', comment = '', body = '' } = payload;
  for (const [k, v] of [
    ['productId', productId],
    ['authorName', authorName],
    ['customerName', customerName],
    ['phone', phone],
    ['orderId', orderId],
    ['city', city],
    ['format', format],
    ['formatPurchased', formatPurchased],
    ['title', title],
    ['comment', comment],
    ['body', body]
  ]) {
    if (v !== undefined && v !== null && typeof v !== 'string') {
      const err = new Error(`Invalid ${k}: must be a valid text string`);
      err.statusCode = 400;
      throw err;
    }
  }
  const currentDb = loadDb();
  const rawPid = String(productId || '').trim();
  if (!isValidCatalogProductId(rawPid)) {
    const err = new Error('Unknown fragrance product ID');
    err.statusCode = 400;
    throw err;
  }
  const pid = normalizeReviewProductId(rawPid) || rawPid;
  const cleanPid = pid.replace(/-blend$/i, '');
  const cleanCanonBase = resolveCanonicalSkuId(cleanPid, { stripBlend: true }) || cleanPid;
  const numRating = assertOptionalFiniteNumber(rating, 'rating', { min: 1, max: 5, integer: true, allowNull: false });
  const cleanComment = String(comment || body || '').trim();
  if (cleanComment.length < 3) {
    throw new Error('Please share a brief review (at least 3 characters)');
  }
  const cleanAuthor = String(authorName || customerName || '').trim().slice(0, 80) || 'Atelier Patron';
  const cleanTitle = String(title || '').trim().slice(0, 120);
  const cleanFormat = String(format || formatPurchased || '').trim().slice(0, 60);
  const cleanCity = String(city || 'Dhaka').trim().slice(0, 60);
  const normPhone = normalizeBdPhone(phone);
  const isOrderActive = (order) => order && normalizeOrderStatus(order.status) !== 'cancelled';
  const orderMatchesProduct = (order) => (order.items || []).some(i => {
    const itemId = String(i.id || '').trim();
    const itemNorm = normalizeReviewProductId(itemId) || itemId;
    const hasBlendOils = Array.isArray(i.blendOilIds) && i.blendOilIds.length > 0;
    if (hasBlendOils) {
      return i.blendOilIds.some(
        oid => (resolveCanonicalSkuId(oid, { stripBlend: true }) || String(oid || '').trim().replace(/-blend$/i, '')) === cleanCanonBase
      );
    }
    if (itemId === pid || itemNorm === pid) return true;
    if (!/-blend$/i.test(itemId) && !/-blend$/i.test(pid)) {
      const itemBaseId = resolveCanonicalSkuId(itemId, { stripBlend: true }) || itemId;
      if (itemBaseId === cleanCanonBase) return true;
    }
    if (i.isCombo && Array.isArray(i.comboIds) && i.comboIds.some(cid => (resolveCanonicalSkuId(cid, { stripBlend: true }) || String(cid || '').trim()) === cleanCanonBase)) {
      return true;
    }
    return false;
  });
  const cleanOrderId = String(orderId || '').trim();
  const verifiedPurchase = Boolean(
    (userId && userId !== 'guest' && (currentDb.orders || []).some(o => isOrderActive(o) && o.userId === userId && orderMatchesProduct(o))) ||
    (cleanOrderId && normPhone.length >= 8 && (currentDb.orders || []).some(o =>
      isOrderActive(o) &&
      (o.orderId === cleanOrderId || o.id === cleanOrderId) &&
      normalizeBdPhone(o.phone) === normPhone &&
      orderMatchesProduct(o)
    ))
  );

  const review = {
    id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    productId: pid,
    userId: userId || 'guest',
    authorName: cleanAuthor,
    customerName: cleanAuthor,
    city: cleanCity,
    format: cleanFormat,
    formatPurchased: cleanFormat,
    rating: numRating,
    title: cleanTitle,
    comment: cleanComment.slice(0, 800),
    body: cleanComment.slice(0, 800),
    verifiedPurchase,
    createdAt: new Date().toISOString()
  };

  if (!Array.isArray(currentDb.reviews)) currentDb.reviews = [];
  currentDb.reviews.unshift(review);
  invalidateAdminProductsCache();
  bumpDerivedVersion('reviews');
  appendWal({ op: 'review.add', review }, ['reviews']);

  const { userId: _uid, ...publicReview } = review;
  return {
    review: publicReview,
    summary: getProductReviews(pid)
  };
}

function getAllReviews(role) {
  if (!['worker', 'admin'].includes(role)) {
    throw new Error('Unauthorized: Staff access required');
  }
  const currentDb = loadDb();
  return [...(currentDb.reviews || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function deleteReview(adminUserId, reviewId) {
  const currentDb = loadDb();
  const adminUser = currentDb.users.find(u => u.id === adminUserId);
  if (!adminUser || adminUser.role !== 'admin') {
    throw new Error('Unauthorized: Administrative access required to delete reviews');
  }
  const cleanId = String(reviewId || '').trim();
  const idx = (currentDb.reviews || []).findIndex(r => r.id === cleanId);
  if (idx === -1) {
    throw new Error('Review not found');
  }
  const [removed] = currentDb.reviews.splice(idx, 1);
  invalidateAdminProductsCache();
  bumpDerivedVersion('reviews');
  appendWal({ op: 'review.del', id: cleanId }, ['reviews']);

  return removed;
}

// Guest & Patron Public Order Tracking + Invoice Authorization
function normalizeBdPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

function trackOrderPublic(orderId, phone) {
  const currentDb = loadDb();
  const oid = String(orderId || '').trim().toUpperCase();
  const normPhone = normalizeBdPhone(phone);
  if (!oid || normPhone.length < 8) {
    throw new Error('Order ID and recipient phone number are required');
  }

  const order = (currentDb.orders || []).find(
    o => String(o.orderId || o.id || '').toUpperCase() === oid
  );
  if (!order || normalizeBdPhone(order.phone) !== normPhone) {
    throw new Error('No matching order found for this Order ID and phone number');
  }

  const stageOrder = ['pending', 'paid', 'packed', 'shipped', 'delivered'];
  const stageLabels = {
    pending: 'Order Placed · Awaiting Confirmation',
    paid: 'Payment Verified · Compounding in Gulshan Atelier',
    packed: 'Wax-Sealed & Packed · Ready for Courier Hand-off',
    shipped: 'Dispatched · In Transit Across Bangladesh',
    delivered: 'Delivered · Received by Patron',
    cancelled: 'Order Cancelled · Stock Restored to Atelier'
  };
  const normStatus = normalizeOrderStatus(order.status) || 'pending';
  const isCancelled = normStatus === 'cancelled';
  const currentIdx = isCancelled ? -1 : Math.max(0, stageOrder.indexOf(normStatus));

  return {
    id: order.orderId,
    orderId: order.orderId,
    customerName: order.customerName,
    city: order.city,
    zone: order.zone,
    status: normStatus,
    cancelled: isCancelled,
    statusLabel: stageLabels[normStatus] || stageLabels.pending,
    stageIndex: currentIdx,
    stages: [
      { key: 'pending', label: 'Order Placed', done: !isCancelled && currentIdx >= 0 },
      { key: 'paid', label: 'Verified & Compounding', done: !isCancelled && currentIdx >= 1 },
      { key: 'packed', label: 'Atelier Packed', done: !isCancelled && currentIdx >= 2 },
      { key: 'shipped', label: 'Dispatched', done: !isCancelled && currentIdx >= 3 },
      { key: 'delivered', label: 'Delivered', done: !isCancelled && currentIdx >= 4 }
    ],
    items: order.items || [],
    rawSubtotal: order.rawSubtotal || (order.subtotal + (order.discount || 0)),
    subtotal: order.subtotal,
    comboDiscount: order.comboDiscount || 0,
    couponCode: order.couponCode || null,
    couponDiscount: order.couponDiscount || 0,
    discountAmount: order.couponDiscount || 0,
    discount: order.discount || 0,
    deliveryCost: order.deliveryCost || 0,
    giftWrap: Boolean(order.giftWrap),
    giftWrapFee: order.giftWrapFee || 0,
    giftWrapCost: order.giftWrapFee || 0,
    giftNote: order.giftNote || '',
    finalTotal: order.finalTotal,
    paymentMethod: order.paymentMethod,
    trxId: order.paymentDetails?.trxId || '',
    placedAt: order.placedAt
  };
}

function getOrderForInvoice(orderId, { userId = null, role = null, phone = '' } = {}) {
  const currentDb = loadDb();
  const oid = String(orderId || '').trim().toUpperCase();
  if (!oid) return null;

  const order = (currentDb.orders || []).find(
    o => String(o.orderId || o.id || '').toUpperCase() === oid
  );
  if (!order) return null;

  if (role === 'admin' || role === 'worker') return order;
  if (role === 'customer' && userId && order.userId === userId) return order;

  const normQueryPhone = normalizeBdPhone(phone);
  if (normQueryPhone.length >= 8 && normalizeBdPhone(order.phone) === normQueryPhone) {
    return order;
  }
  return null;
}

// Newsletter Subscription Persistence
function subscribeNewsletter(payload = {}) {
  const currentDb = loadDb();
  const rawEmail = typeof payload === 'string' ? payload : payload?.email;
  if (typeof rawEmail !== 'string') {
    const err = new Error('Please enter a valid email address');
    err.statusCode = 400;
    throw err;
  }
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@<>"'`\\]+@[^\s@<>"'`\\]+\.[^\s@<>"'`\\]{2,}$/.test(cleanEmail)) {
    const err = new Error('Please enter a valid email address');
    err.statusCode = 400;
    throw err;
  }
  if (payload && typeof payload === 'object') {
    if (payload.consent !== undefined && typeof payload.consent !== 'boolean') {
      const err = new Error('Invalid consent: must be a boolean');
      err.statusCode = 400;
      throw err;
    }
    if (payload.consent === false) {
      const err = new Error('Subscription consent is required');
      err.statusCode = 400;
      throw err;
    }
    assertOptionalString(payload.source, 'source');
  }

  if (!Array.isArray(currentDb.newsletter)) currentDb.newsletter = [];
  const existing = currentDb.newsletter.find(n => String(n.email || '').toLowerCase() === cleanEmail);
  if (existing) {
    return { alreadySubscribed: true, subscriber: existing };
  }

  const nowIso = new Date().toISOString();
  const rawSource = (payload && typeof payload === 'object' && typeof payload.source === 'string') ? payload.source : 'footer';
  const cleanSource = rawSource
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 40) || 'footer';
  const subscriber = {
    id: `news_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    email: cleanEmail,
    source: cleanSource,
    consentedAt: nowIso,
    createdAt: nowIso
  };
  currentDb.newsletter.unshift(subscriber);
  bumpDerivedVersion('newsletter');
  appendWal({ op: 'newsletter.add', subscriber }, ['newsletter']);
  return { alreadySubscribed: false, subscriber };
}

function getNewsletterSubscribers(role) {
  if (role !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required');
    err.statusCode = 403;
    throw err;
  }
  const currentDb = loadDb();
  return [...(currentDb.newsletter || [])];
}

// Atelier Custom Series Commission Persistence
function createCommission(userId, payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Commission payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  for (const [fieldName, fieldVal] of [
    ['patronName', payload.patronName],
    ['name', payload.name],
    ['phone', payload.phone],
    ['email', payload.email],
    ['accordFamily', payload.accordFamily],
    ['family', payload.family],
    ['occasion', payload.occasion],
    ['inscription', payload.inscription],
    ['notes', payload.notes],
    ['notesPref', payload.notesPref]
  ]) {
    assertOptionalString(fieldVal, fieldName);
  }
  const currentDb = loadDb();
  const patronName = String(payload.patronName || payload.name || '').trim().slice(0, 120);
  if (!patronName) {
    const err = new Error('Patron name is required');
    err.statusCode = 400;
    throw err;
  }
  const rawPhone = String(payload.phone || '').trim();
  const strippedPhone = rawPhone.replace(/[\s\-()]/g, '');
  if (!strippedPhone || !/^(?:\+?880|0)?1[3-9]\d{8}$/.test(strippedPhone)) {
    const err = new Error('Valid Bangladesh mobile number is required');
    err.statusCode = 400;
    throw err;
  }
  const cleanEmail = String(payload.email || '').trim().toLowerCase();
  if (cleanEmail && (cleanEmail.length > 254 || !/^[^\s@<>"'`\\]+@[^\s@<>"'`\\]+\.[^\s@<>"'`\\]{2,}$/.test(cleanEmail))) {
    const err = new Error('Invalid email address format');
    err.statusCode = 400;
    throw err;
  }
  const inscription = String(payload.inscription || '').trim();
  if (inscription.length > 18) {
    const err = new Error('Flacon inscription must be 18 characters or fewer');
    err.statusCode = 400;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const commission = {
    id: `comm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: (userId && userId !== 'guest') ? userId : 'guest',
    patronName,
    phone: rawPhone,
    email: cleanEmail,
    accordFamily: String(payload.accordFamily || payload.family || '').trim().slice(0, 80),
    occasion: String(payload.occasion || '').trim().slice(0, 120),
    inscription,
    notes: String(payload.notes || payload.notesPref || '').trim().slice(0, 1000),
    status: 'submitted',
    createdAt: nowIso,
    updatedAt: nowIso
  };

  if (!Array.isArray(currentDb.commissions)) currentDb.commissions = [];
  currentDb.commissions.unshift(commission);
  appendWal({ op: 'commission.add', commission }, ['commissions']);
  return commission;
}

function getCommissions(userId, role) {
  const currentDb = loadDb();
  const list = [...(currentDb.commissions || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (role === 'worker' || role === 'admin') {
    return list;
  }
  if (role === 'customer' && userId && userId !== 'guest') {
    return list.filter(c => c.userId === userId);
  }
  const err = new Error('Unauthorized to view atelier commissions');
  err.statusCode = 403;
  throw err;
}

function updateCommissionStatus(commissionId, status, actorRole) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Staff access required');
    err.statusCode = 403;
    throw err;
  }
  const validStatuses = ['submitted', 'consulting', 'compounding', 'completed', 'cancelled'];
  if (typeof status !== 'string') {
    const err = new Error(`Invalid commission status: Must be one of ${validStatuses.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }
  const cleanStatus = status.trim().toLowerCase();
  if (!validStatuses.includes(cleanStatus)) {
    const err = new Error(`Invalid commission status: Must be one of ${validStatuses.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const cleanId = String(commissionId || '').trim();
  const comm = (currentDb.commissions || []).find(c => c.id === cleanId);
  if (!comm) {
    const err = new Error('Commission request not found');
    err.statusCode = 404;
    throw err;
  }
  comm.status = cleanStatus;
  comm.updatedAt = new Date().toISOString();
  appendWal({ op: 'commission.status', id: comm.id, status: comm.status, updatedAt: comm.updatedAt }, ['commissions']);
  return comm;
}

// ============================================================================
// Admin Products, Stock, Customers, Analytics, Settings & Staff (M3)
// ============================================================================
function stripProductInternalCosts(prod, actorRole) {
  if (!prod || actorRole === 'admin') return prod;
  const { costs: _c, costStorePriceBdt: _cs, costRegularPriceBdt: _cr, costPerMlBdt: _cpm, costPrice100mlBdt: _cp100, ...safe } = prod;
  return safe;
}

function getCatalogProductOverride(id, canonicalId = null) {
  const keys = [String(id || '').trim(), String(canonicalId || '').trim()]
    .filter(k => k && !isReservedProtoKey(k));
  if (keys.length === 0) return null;
  const currentDb = loadDb();
  const lowerKeys = keys.map(k => k.toLowerCase());
  return (currentDb.products || []).find(
    p => p && (
      keys.some(k => p.id === k || p.sku === k) ||
      lowerKeys.some(lk => String(p.id || '').toLowerCase() === lk || String(p.sku || '').toLowerCase() === lk)
    )
  ) || null;
}

function getCustomProductById(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId || isReservedProtoKey(cleanId)) return null;
  const currentDb = loadDb();
  const cleanLower = cleanId.toLowerCase();
  const found = (currentDb.products || []).find(
    p => p && (
      p.id === cleanId ||
      p.sku === cleanId ||
      String(p.id || '').toLowerCase() === cleanLower ||
      String(p.sku || '').toLowerCase() === cleanLower
    )
  );
  if (found && found.status && found.status !== 'active') return null;

  const lookupPriceId = hasOwn(CATALOG_PRICES, cleanId)
    ? cleanId
    : (hasOwn(CATALOG_PRICES, cleanId.toUpperCase()) ? cleanId.toUpperCase() : cleanId);
  const entry = hasOwn(CATALOG_PRICES, lookupPriceId) ? CATALOG_PRICES[lookupPriceId] : null;
  let base = null;
  if (entry) {
    const isCuratedVault = lookupPriceId.startsWith('V');
    base = {
      id: lookupPriceId,
      sku: lookupPriceId,
      name: entry.name,
      brand: isCuratedVault ? 'Curated Vault' : 'Nefertum Atelier',
      range: isCuratedVault ? 'curated' : 'atelier',
      concentration: isCuratedVault ? 'Eau de Parfum' : 'Extrait de Parfum',
      size: isCuratedVault ? '100ML' : '50ML',
      sellPriceBdt: entry.flacon50 || entry.bottle || 0,
      startingPrice: entry.sample || entry.decant5 || entry.decant || entry.bottle || 0,
      ...(isCuratedVault
        ? {
            decantPrices: {
              ...(entry.decant5 ? { '5ml': entry.decant5 } : {}),
              ...(entry.decant ? { '10ml': entry.decant } : {})
            }
          }
        : {
            sellPrices: {
              ...(entry.decant5 ? { '6ml': entry.decant5 } : {}),
              ...(entry.flacon30 ? { '30ml': entry.flacon30 } : {}),
              ...(entry.flacon50 || entry.bottle ? { '50ml': entry.flacon50 || entry.bottle } : {})
            }
          }),
      prices: { ...entry },
      status: 'active'
    };
  }

  if (!found && !base) return null;
  const merged = { ...(base || {}), ...(found || {}) };
  if (base && found) {
    if (base.decantPrices) {
      merged.decantPrices = { ...base.decantPrices, ...(found.decantPrices || {}) };
    }
    if (Number.isFinite(Number(found.sellPriceBdt)) && Number(found.sellPriceBdt) > 0) {
      const overridden50 = Math.round(Number(found.sellPriceBdt));
      if (base.sellPrices) {
        merged.sellPrices = { ...base.sellPrices, ...(found.sellPrices || {}) };
        if (!found.sellPrices?.['50ml']) {
          merged.sellPrices['50ml'] = overridden50;
        }
      }
      if (base.prices) {
        merged.prices = { ...base.prices, ...(found.prices || {}) };
        if (!found.prices?.flacon50 && base.prices.flacon50 !== undefined) merged.prices.flacon50 = overridden50;
        if (!found.prices?.bottle && base.prices.bottle !== undefined) merged.prices.bottle = overridden50;
      }
    }
  }
  return stripProductInternalCosts(merged, 'customer');
}

function computeSold30AndReviewMaps(currentDb) {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const sold30Map = new Map();
  for (const ord of (currentDb.orders || [])) {
    if (!ord) continue;
    if (normalizeOrderStatus(ord.status) === 'cancelled') continue;
    const ts = new Date(ord.placedAt || ord.createdAt || 0).getTime();
    if (Number.isFinite(ts) && ts > 0 && ts < cutoff) continue;
    for (const item of (ord.items || [])) {
      const q = Math.max(1, parseInt(item.qty, 10) || 1);
      if (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0) {
        for (const oid of item.blendOilIds) {
          const cleanOid = String(oid || '').trim().replace(/-blend$/i, '');
          if (cleanOid) sold30Map.set(cleanOid, (sold30Map.get(cleanOid) || 0) + q);
        }
      } else if (item.isCombo && Array.isArray(item.comboIds) && item.comboIds.length > 0) {
        for (const cid of item.comboIds) {
          const cleanCid = String(cid || '').trim();
          if (cleanCid) sold30Map.set(cleanCid, (sold30Map.get(cleanCid) || 0) + q);
        }
      } else {
        const baseId = String(item.id || '').trim().replace(/-blend$/i, '');
        if (baseId) sold30Map.set(baseId, (sold30Map.get(baseId) || 0) + q);
      }
    }
  }

  const revMap = new Map();
  for (const rev of (currentDb.reviews || [])) {
    if (!rev || !rev.productId) continue;
    const basePid = String(rev.productId).trim().replace(/-blend$/i, '');
    const cur = revMap.get(basePid) || { count: 0, sum: 0 };
    cur.count += 1;
    cur.sum += Math.min(5, Math.max(1, Math.round(Number(rev.rating) || 5)));
    revMap.set(basePid, cur);
  }
  return { sold30Map, revMap };
}

let adminProductsCacheEpoch = 0;
const adminProductsCache = {
  admin: null,
  worker: null
};

function invalidateAdminProductsCache() {
  adminProductsCacheEpoch += 1;
  adminProductsCache.admin = null;
  adminProductsCache.worker = null;
}

function projectSlimAdminProduct(prod, actorRole) {
  if (!prod) return prod;
  const slim = {
    id: prod.id,
    sku: prod.sku || prod.id,
    name: prod.name || prod.rawName || prod.id,
    brand: prod.brand,
    range: prod.range,
    category: prod.category,
    sellPriceBdt: prod.sellPriceBdt,
    startingPrice: prod.startingPrice,
    stock: prod.stock,
    reorderAt: prod.reorderAt,
    sold30: prod.sold30,
    reviews: prod.reviews,
    rating: prod.rating,
    concentration: prod.concentration,
    status: prod.status
  };
  if (prod.price !== undefined) slim.price = prod.price;
  if (prod.size !== undefined) slim.size = prod.size;
  else if (prod.bottleSizeMl !== undefined) slim.bottleSizeMl = prod.bottleSizeMl;
  if (prod.family !== undefined) slim.family = prod.family;
  if (actorRole === 'admin') {
    if (prod.costStorePriceBdt !== undefined) slim.costStorePriceBdt = prod.costStorePriceBdt;
    if (prod.costPrice100mlBdt !== undefined) slim.costPrice100mlBdt = prod.costPrice100mlBdt;
  }
  return slim;
}

function buildAdminProductsCacheMeta(currentDb, minuteBucket) {
  const products = Array.isArray(currentDb.products) ? currentDb.products : null;
  const orders = Array.isArray(currentDb.orders) ? currentDb.orders : null;
  const reviews = Array.isArray(currentDb.reviews) ? currentDb.reviews : null;
  const pLen = products ? products.length : 0;
  const oLen = orders ? orders.length : 0;
  const rLen = reviews ? reviews.length : 0;
  return {
    epoch: adminProductsCacheEpoch,
    dbRef: currentDb,
    stockRef: currentDb.stock,
    productsRef: products,
    productsLen: pLen,
    productsFirst: pLen > 0 ? products[0] : null,
    productsLast: pLen > 0 ? products[pLen - 1] : null,
    ordersRef: orders,
    ordersLen: oLen,
    ordersFirst: oLen > 0 ? orders[0] : null,
    ordersLast: oLen > 0 ? orders[oLen - 1] : null,
    reviewsRef: reviews,
    reviewsLen: rLen,
    reviewsFirst: rLen > 0 ? reviews[0] : null,
    reviewsLast: rLen > 0 ? reviews[rLen - 1] : null,
    minuteBucket
  };
}

function isAdminProductsCacheValid(entry, currentDb, minuteBucket) {
  if (!entry) return false;
  const products = Array.isArray(currentDb.products) ? currentDb.products : null;
  const orders = Array.isArray(currentDb.orders) ? currentDb.orders : null;
  const reviews = Array.isArray(currentDb.reviews) ? currentDb.reviews : null;
  const pLen = products ? products.length : 0;
  const oLen = orders ? orders.length : 0;
  const rLen = reviews ? reviews.length : 0;
  return (
    entry.epoch === adminProductsCacheEpoch &&
    entry.dbRef === currentDb &&
    entry.stockRef === currentDb.stock &&
    entry.productsRef === products &&
    entry.productsLen === pLen &&
    entry.productsFirst === (pLen > 0 ? products[0] : null) &&
    entry.productsLast === (pLen > 0 ? products[pLen - 1] : null) &&
    entry.ordersRef === orders &&
    entry.ordersLen === oLen &&
    entry.ordersFirst === (oLen > 0 ? orders[0] : null) &&
    entry.ordersLast === (oLen > 0 ? orders[oLen - 1] : null) &&
    entry.reviewsRef === reviews &&
    entry.reviewsLen === rLen &&
    entry.reviewsFirst === (rLen > 0 ? reviews[0] : null) &&
    entry.reviewsLast === (rLen > 0 ? reviews[rLen - 1] : null) &&
    entry.minuteBucket === minuteBucket
  );
}

function listAdminProducts(actorRole, options = {}) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Staff access required');
    err.statusCode = 403;
    throw err;
  }
  const wantSlim = Boolean(options && options.slim);
  const currentDb = loadDb();
  const minuteBucket = Math.floor(Date.now() / 60000);
  const cached = adminProductsCache[actorRole];
  if (isAdminProductsCacheValid(cached, currentDb, minuteBucket)) {
    if (wantSlim) {
      if (!cached.slim) {
        cached.slim = cached.full.map(p => projectSlimAdminProduct(p, actorRole));
      }
      return cached.slim.slice();
    }
    return cached.full.slice();
  }

  const { sold30Map, revMap } = computeSold30AndReviewMaps(currentDb);
  const prodMap = new Map();

  for (const [id, entry] of Object.entries(CATALOG_PRICES)) {
    const range = id.startsWith('V') ? 'curated' : 'atelier';
    prodMap.set(id, {
      id,
      sku: id,
      name: entry.name,
      brand: id.startsWith('V') ? 'Curated Vault' : 'Nefertum Atelier',
      range,
      category: range === 'curated' ? 'Curated' : 'Atelier',
      sellPriceBdt: entry.flacon50 || entry.bottle || 0,
      startingPrice: entry.sample || entry.decant || entry.bottle || 0,
      prices: { ...entry },
      reorderAt: 5,
      status: 'active'
    });
  }

  if (catalogService) {
    const items = catalogService.queryCatalog({ limit: 5000 }).items || [];
    for (const item of items) {
      if (!item || !item.id) continue;
      const cleanItem = stripProductInternalCosts({
        ...item,
        sku: item.sku || item.id,
        category: item.rangeLabel || item.range || 'Curated',
        sellPriceBdt: item.sellPriceBdt || item.sellPrices?.['50ml'] || item.startingPrice || 0,
        reorderAt: 5,
        status: 'active'
      }, actorRole);
      prodMap.set(item.id, cleanItem);
    }
  }

  for (const override of (currentDb.products || [])) {
    if (!override || !override.id) continue;
    if (override.status === 'archived') {
      prodMap.delete(override.id);
      if (override.sku) prodMap.delete(override.sku);
      continue;
    }
    const existing = prodMap.get(override.id) || {};
    const mergedProd = {
      ...existing,
      ...override,
      sku: override.sku || existing.sku || override.id
    };
    const hasOverridePositivePrice = (
      (Number.isFinite(Number(override.sellPriceBdt)) && Number(override.sellPriceBdt) > 0) ||
      (Number.isFinite(Number(override.startingPrice)) && Number(override.startingPrice) > 0) ||
      Boolean(override.sellPrices && Object.values(override.sellPrices).some(v => Number.isFinite(Number(v)) && Number(v) > 0))
    );
    if (override.priceOnRequest === false || (override.priceOnRequest !== true && hasOverridePositivePrice)) {
      mergedProd.priceOnRequest = false;
    }
    prodMap.set(override.id, stripProductInternalCosts(mergedProd, actorRole));
  }

  const results = [];
  for (const [id, prod] of prodMap.entries()) {
    const stockVal = currentDb.stock && currentDb.stock[id] !== undefined ? Number(currentDb.stock[id]) : 20;
    const revStat = revMap.get(id);
    results.push({
      ...prod,
      stock: Number.isFinite(stockVal) ? stockVal : 20,
      reorderAt: Number.isFinite(Number(prod.reorderAt)) ? Number(prod.reorderAt) : 5,
      sold30: sold30Map.get(id) || 0,
      reviews: revStat ? revStat.count : 0,
      rating: revStat && revStat.count > 0 ? Number((revStat.sum / revStat.count).toFixed(1)) : (prod.stats?.metrics?.rating || 0)
    });
  }

  const entry = {
    ...buildAdminProductsCacheMeta(currentDb, minuteBucket),
    full: results,
    slim: wantSlim ? results.map(p => projectSlimAdminProduct(p, actorRole)) : null
  };
  adminProductsCache[actorRole] = entry;
  return wantSlim ? entry.slim.slice() : entry.full.slice();
}

function validatePriceMap(rawMap, fieldName) {
  if (rawMap === undefined || rawMap === null) return undefined;
  if (typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    const err = new Error(`${fieldName} must be an object mapping sizes to positive prices`);
    err.statusCode = 400;
    throw err;
  }
  const clean = {};
  for (const [k, v] of Object.entries(rawMap)) {
    assertNotReservedKey(k, `${fieldName} key`);
    const cleanKey = String(k || '').trim();
    if (!cleanKey) {
      const err = new Error(`${fieldName} cannot contain empty size keys`);
      err.statusCode = 400;
      throw err;
    }
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.round(v) < 1) {
      const err = new Error(`${fieldName}['${cleanKey}'] must be a finite number >= 1`);
      err.statusCode = 400;
      throw err;
    }
    const rounded = Math.round(v);
    clean[cleanKey] = rounded;
  }
  return clean;
}

function createAdminProduct(actorRole, payload = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to create products');
    err.statusCode = 403;
    throw err;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Product payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  for (const [fieldName, fieldVal] of [
    ['id', payload.id],
    ['sku', payload.sku],
    ['name', payload.name],
    ['brand', payload.brand],
    ['category', payload.category],
    ['range', payload.range],
    ['gender', payload.gender],
    ['concentration', payload.concentration],
    ['size', payload.size],
    ['description', payload.description],
    ['status', payload.status]
  ]) {
    assertOptionalString(fieldVal, fieldName);
  }
  const currentDb = loadDb();
  const id = String(payload.id || payload.sku || '').trim();
  assertNotReservedKey(id, 'SKU/ID');
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(id)) {
    const err = new Error('Valid SKU/ID (2–64 alphanumeric, hyphen, or underscore characters) is required');
    err.statusCode = 400;
    throw err;
  }
  const name = String(payload.name || '').trim().slice(0, 140);
  if (!name) {
    const err = new Error('Product name is required');
    err.statusCode = 400;
    throw err;
  }
  const validatedSellPrices = validatePriceMap(payload.sellPrices, 'sellPrices');
  const rawPriceInput = payload.sellPriceBdt ?? payload.price ?? payload.startingPrice ?? validatedSellPrices?.['50ml'];
  const rawPrice = assertOptionalFiniteNumber(rawPriceInput, 'sellPriceBdt', { allowNull: false });
  if (Math.round(rawPrice) < 1) {
    const err = new Error('A sellPriceBdt of at least 1 BDT is required');
    err.statusCode = 400;
    throw err;
  }
  const existsActive = hasOwn(CATALOG_PRICES, id) ||
    hasOwn(CATALOG_PRICES, id.toUpperCase()) ||
    Boolean(catalogService && catalogService.getProductById(id)) ||
    (currentDb.products || []).some(p => p && p.status !== 'archived' && (
      p.id === id || p.sku === id ||
      String(p.id || '').toLowerCase() === id.toLowerCase() ||
      String(p.sku || '').toLowerCase() === id.toLowerCase()
    ));
  if (existsActive) {
    const err = new Error(`Product SKU '${id}' already exists`);
    err.statusCode = 400;
    throw err;
  }

  let stockVal = 20;
  if (payload.stock !== undefined && payload.stock !== null) {
    const s = assertOptionalFiniteNumber(payload.stock, 'stock', { min: 0, allowNull: false });
    stockVal = Math.round(s);
  }
  const reorderChecked = assertOptionalFiniteNumber(payload.reorderAt, 'reorderAt', { min: 0 });
  const reorderAt = reorderChecked !== null ? Math.round(reorderChecked) : 5;
  const rawRange = String(payload.range || 'curated').trim().toLowerCase();
  const range = ['curated', 'expressions', 'atelier'].includes(rawRange) ? rawRange : 'curated';
  const nowIso = new Date().toISOString();

  if (
    rawPriceInput !== undefined &&
    validatedSellPrices?.['50ml'] !== undefined &&
    Math.round(rawPrice) !== validatedSellPrices['50ml']
  ) {
    const err = new Error("Conflicting 50ml price: sellPriceBdt and sellPrices['50ml'] must match when both are provided");
    err.statusCode = 400;
    throw err;
  }
  const validatedDecantPrices = validatePriceMap(payload.decantPrices, 'decantPrices');

  let statusVal = 'active';
  if (payload.status !== undefined) {
    const cleanSt = String(payload.status).trim().toLowerCase();
    if (!['active', 'draft'].includes(cleanSt)) {
      const err = new Error("Product status must be 'active' or 'draft'");
      err.statusCode = 400;
      throw err;
    }
    statusVal = cleanSt;
  }
  let startingPriceVal = Math.round(rawPrice);
  if (payload.startingPrice !== undefined && payload.startingPrice !== null) {
    const sp = assertOptionalFiniteNumber(payload.startingPrice, 'startingPrice', { allowNull: false });
    if (Math.round(sp) < 1) {
      const err = new Error('startingPrice must be a finite number >= 1');
      err.statusCode = 400;
      throw err;
    }
    startingPriceVal = Math.round(sp);
  } else {
    const subVals = [
      ...Object.values(validatedDecantPrices || {}),
      ...Object.values(validatedSellPrices || {})
    ].map(Number).filter(n => Number.isFinite(n) && n > 0);
    if (subVals.length > 0) {
      startingPriceVal = Math.min(...subVals, Math.round(rawPrice));
    }
  }

  const record = {
    id,
    sku: id,
    name,
    brand: String(payload.brand || 'Nefertum Atelier').trim().slice(0, 100) || 'Nefertum Atelier',
    range,
    category: String(payload.category || (range === 'atelier' ? 'Atelier' : range === 'expressions' ? 'Expressions' : 'Curated')).trim().slice(0, 60),
    gender: String(payload.gender || 'Unisex').trim().slice(0, 30),
    concentration: String(payload.concentration || 'Extrait de Parfum').trim().slice(0, 80),
    size: String(payload.size || '50ML').trim().slice(0, 40),
    sellPriceBdt: Math.round(rawPrice),
    startingPrice: startingPriceVal,
    ...(validatedSellPrices ? { sellPrices: validatedSellPrices } : {}),
    ...(validatedDecantPrices ? { decantPrices: validatedDecantPrices } : {}),
    reorderAt,
    status: statusVal,
    description: String(payload.description || '').trim().slice(0, 500),
    createdAt: nowIso,
    updatedAt: nowIso
  };

  if (!Array.isArray(currentDb.products)) currentDb.products = [];
  const idLower = id.toLowerCase();
  currentDb.products = currentDb.products.filter(
    p => p &&
      String(p.id || '').toLowerCase() !== idLower &&
      String(p.sku || '').toLowerCase() !== idLower
  );
  currentDb.products.push(record);
  if (!currentDb.stock) currentDb.stock = {};
  currentDb.stock[id] = stockVal;
  invalidateAdminProductsCache();
  notifyProductsMutated();
  bumpDerivedVersion('products');
  checkpointDb(['products', 'stock']);


  return {
    ...record,
    stock: stockVal,
    sold30: 0,
    reviews: 0,
    rating: 0
  };
}

function updateAdminProduct(actorRole, productId, payload = {}) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Staff access required');
    err.statusCode = 403;
    throw err;
  }
  const rawId = String(productId || '').trim();
  if (!rawId) {
    const err = new Error('Product ID is required');
    err.statusCode = 400;
    throw err;
  }
  assertNotReservedKey(rawId, 'Product ID');
  const currentDb = loadDb();
  const baseCatalog = catalogService ? catalogService.getProductById(rawId) : null;
  const upperRawId = rawId.toUpperCase();
  const catalogPriceKey = hasOwn(CATALOG_PRICES, rawId)
    ? rawId
    : (hasOwn(CATALOG_PRICES, upperRawId) ? upperRawId : null);
  const rawLower = rawId.toLowerCase();
  const existingByRaw = (currentDb.products || []).find(
    p => p && (
      p.id === rawId || p.sku === rawId ||
      String(p.id || '').toLowerCase() === rawLower ||
      String(p.sku || '').toLowerCase() === rawLower
    )
  );
  const cleanId = baseCatalog?.id || catalogPriceKey || existingByRaw?.id || rawId;
  assertNotReservedKey(cleanId, 'Product ID');
  const cleanLower = cleanId.toLowerCase();
  const existingOverride = existingByRaw || (currentDb.products || []).find(
    p => p && (p.id === cleanId || p.sku === cleanId || String(p.id || '').toLowerCase() === cleanLower)
  );
  const priceLookupId = catalogPriceKey || (hasOwn(CATALOG_PRICES, cleanId)
    ? cleanId
    : (hasOwn(CATALOG_PRICES, cleanId.toUpperCase()) ? cleanId.toUpperCase() : null));
  const basePriceEntry = priceLookupId ? CATALOG_PRICES[priceLookupId] : null;
  if (!existingOverride && !baseCatalog && !basePriceEntry) {
    const err = new Error(`Product '${rawId}' not found`);
    err.statusCode = 404;
    throw err;
  }
  if (existingOverride && existingOverride.status === 'archived' && actorRole !== 'admin') {
    const err = new Error(`Product '${cleanId}' is archived`);
    err.statusCode = 404;
    throw err;
  }

  if (actorRole === 'worker') {
    const allowedWorkerKeys = new Set(['stock', 'delta', 'reorderAt']);
    for (const k of Object.keys(payload || {})) {
      if (!allowedWorkerKeys.has(k)) {
        const err = new Error(`Workers may only update stock, delta, or reorderAt (forbidden field: ${k})`);
        err.statusCode = 403;
        throw err;
      }
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Product update payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  for (const [fieldName, fieldVal] of [
    ['name', payload.name],
    ['brand', payload.brand],
    ['category', payload.category],
    ['range', payload.range],
    ['concentration', payload.concentration],
    ['size', payload.size],
    ['description', payload.description],
    ['status', payload.status]
  ]) {
    assertOptionalString(fieldVal, fieldName);
  }
  const patch = {};
  if (payload.name !== undefined && payload.name !== null) {
    const nm = payload.name.trim().slice(0, 140);
    if (!nm) {
      const err = new Error('Product name cannot be empty');
      err.statusCode = 400;
      throw err;
    }
    patch.name = nm;
  }
  if (payload.brand !== undefined && payload.brand !== null) patch.brand = payload.brand.trim().slice(0, 100);
  if (payload.category !== undefined && payload.category !== null) patch.category = payload.category.trim().slice(0, 60);
  if (payload.range !== undefined && payload.range !== null) {
    const r = payload.range.trim().toLowerCase();
    if (!['curated', 'expressions', 'atelier'].includes(r)) {
      const err = new Error("Product range must be 'curated', 'expressions', or 'atelier'");
      err.statusCode = 400;
      throw err;
    }
    patch.range = r;
  }
  if (payload.concentration !== undefined && payload.concentration !== null) patch.concentration = payload.concentration.trim().slice(0, 80);
  if (payload.size !== undefined && payload.size !== null) patch.size = payload.size.trim().slice(0, 40);
  if (payload.description !== undefined && payload.description !== null) patch.description = payload.description.trim().slice(0, 500);
  const effectiveRange = patch.range || existingOverride?.range || baseCatalog?.range || (priceLookupId ? (priceLookupId.startsWith('V') ? 'curated' : 'atelier') : 'curated');
  if (payload.sellPriceBdt !== undefined || payload.price !== undefined) {
    const rawPriceInput = payload.sellPriceBdt !== undefined ? payload.sellPriceBdt : payload.price;
    const pVal = assertOptionalFiniteNumber(rawPriceInput, 'sellPriceBdt', { allowNull: false });
    if (Math.round(pVal) < 1) {
      const err = new Error('Price must be a finite number >= 1');
      err.statusCode = 400;
      throw err;
    }
    const newSell = Math.round(pVal);
    patch.sellPriceBdt = newSell;
    if (basePriceEntry && payload.prices === undefined) {
      patch.prices = {
        ...basePriceEntry,
        ...(existingOverride?.prices || {}),
        ...(basePriceEntry.flacon50 !== undefined ? { flacon50: newSell } : {}),
        ...(basePriceEntry.bottle !== undefined ? { bottle: newSell } : {})
      };
    }
    if (payload.sellPrices === undefined) {
      const existingSellPrices = existingOverride?.sellPrices || null;
      const baseSellPrices = baseCatalog?.sellPrices || null;
      const has50mlMap = Boolean(
        existingSellPrices?.['50ml'] !== undefined ||
        baseSellPrices?.['50ml'] !== undefined ||
        effectiveRange === 'atelier' ||
        effectiveRange === 'expressions'
      );
      if (has50mlMap) {
        const srcMap = existingSellPrices || baseSellPrices;
        if (srcMap && Object.keys(srcMap).length > 0) {
          const old50 = Number(
            srcMap['50ml'] ||
            existingOverride?.sellPriceBdt ||
            baseCatalog?.sellPriceBdt ||
            basePriceEntry?.flacon50 ||
            basePriceEntry?.bottle ||
            0
          );
          const nextSellPrices = {};
          if (old50 > 0 && old50 !== newSell) {
            const ratio = newSell / old50;
            for (const [k, v] of Object.entries(srcMap)) {
              if (k === '50ml') {
                nextSellPrices[k] = newSell;
              } else {
                const numV = Number(v);
                if (Number.isFinite(numV) && numV > 0) {
                  nextSellPrices[k] = Math.max(1, Math.round(numV * ratio));
                }
              }
            }
          } else {
            Object.assign(nextSellPrices, srcMap);
          }
          nextSellPrices['50ml'] = newSell;
          patch.sellPrices = nextSellPrices;
        } else {
          patch.sellPrices = { '50ml': newSell };
        }
      }
    }
  }
  if (payload.sellPrices !== undefined) {
    const cleanSellPrices = validatePriceMap(payload.sellPrices, 'sellPrices');
    if (cleanSellPrices) {
      if ((payload.sellPriceBdt !== undefined || payload.price !== undefined) && cleanSellPrices['50ml'] !== undefined && patch.sellPriceBdt !== cleanSellPrices['50ml']) {
        const err = new Error("Conflicting 50ml price: sellPriceBdt and sellPrices['50ml'] must match when both are provided");
        err.statusCode = 400;
        throw err;
      }
      patch.sellPrices = { ...(baseCatalog?.sellPrices || {}), ...(existingOverride?.sellPrices || {}), ...cleanSellPrices };
      if (payload.sellPriceBdt === undefined && payload.price === undefined && cleanSellPrices['50ml'] !== undefined) {
        patch.sellPriceBdt = cleanSellPrices['50ml'];
        if (basePriceEntry && payload.prices === undefined) {
          patch.prices = {
            ...basePriceEntry,
            ...(existingOverride?.prices || {}),
            ...(patch.prices || {}),
            ...(basePriceEntry.flacon50 !== undefined ? { flacon50: cleanSellPrices['50ml'] } : {}),
            ...(basePriceEntry.bottle !== undefined ? { bottle: cleanSellPrices['50ml'] } : {})
          };
        }
      } else if ((payload.sellPriceBdt !== undefined || payload.price !== undefined) && cleanSellPrices['50ml'] === undefined) {
        patch.sellPrices['50ml'] = patch.sellPriceBdt;
      }
    }
  }
  if (payload.decantPrices !== undefined) {
    const cleanDecants = validatePriceMap(payload.decantPrices, 'decantPrices');
    if (cleanDecants) {
      patch.decantPrices = { ...(baseCatalog?.decantPrices || {}), ...(existingOverride?.decantPrices || {}), ...cleanDecants };
    }
  }
  if (payload.startingPrice !== undefined) {
    const sp = assertOptionalFiniteNumber(payload.startingPrice, 'startingPrice', { allowNull: false });
    if (Math.round(sp) < 1) {
      const err = new Error('startingPrice must be a finite number >= 1');
      err.statusCode = 400;
      throw err;
    }
    patch.startingPrice = Math.round(sp);
  } else if (
    payload.sellPriceBdt !== undefined ||
    payload.price !== undefined ||
    payload.sellPrices !== undefined ||
    payload.decantPrices !== undefined
  ) {
    const mergedDecants = { ...(baseCatalog?.decantPrices || {}), ...(existingOverride?.decantPrices || {}), ...(patch.decantPrices || {}) };
    const mergedSells = { ...(baseCatalog?.sellPrices || {}), ...(existingOverride?.sellPrices || {}), ...(patch.sellPrices || {}) };
    const mergedLegacyPrices = { ...(basePriceEntry || {}), ...(existingOverride?.prices || {}), ...(patch.prices || {}) };
    const effectiveSell = patch.sellPriceBdt ?? existingOverride?.sellPriceBdt ?? baseCatalog?.sellPriceBdt ?? basePriceEntry?.flacon50 ?? basePriceEntry?.bottle;
    const subVals = [
      ...Object.values(mergedDecants),
      ...Object.values(mergedSells),
      mergedLegacyPrices.sample,
      mergedLegacyPrices.decant5,
      mergedLegacyPrices.decant
    ].map(Number).filter(n => Number.isFinite(n) && n > 0);
    const candidates = [
      ...subVals,
      ...(Number.isFinite(Number(effectiveSell)) && Number(effectiveSell) > 0 ? [Math.round(Number(effectiveSell))] : [])
    ];
    if (candidates.length > 0) {
      patch.startingPrice = Math.min(...candidates);
    }
  }
  if (payload.reorderAt !== undefined) {
    const ra = assertOptionalFiniteNumber(payload.reorderAt, 'reorderAt', { min: 0, allowNull: false });
    patch.reorderAt = Math.round(ra);
  }
  if (payload.status !== undefined) {
    const cleanStatus = String(payload.status ?? '').trim().toLowerCase();
    if (!['active', 'draft', 'archived'].includes(cleanStatus)) {
      const err = new Error("Product status must be 'active', 'draft', or 'archived'");
      err.statusCode = 400;
      throw err;
    }
    patch.status = cleanStatus;
  }
  if (payload.priceOnRequest !== undefined) {
    if (typeof payload.priceOnRequest !== 'boolean') {
      const err = new Error('priceOnRequest must be a boolean');
      err.statusCode = 400;
      throw err;
    }
    patch.priceOnRequest = payload.priceOnRequest;
  } else {
    const hasPositiveNonDecantPatch = (
      (Number.isFinite(Number(patch.sellPriceBdt)) && Number(patch.sellPriceBdt) > 0) ||
      (payload.startingPrice !== undefined && Number.isFinite(Number(patch.startingPrice)) && Number(patch.startingPrice) > 0) ||
      Boolean(patch.sellPrices && Object.values(patch.sellPrices).some(v => Number.isFinite(Number(v)) && Number(v) > 0)) ||
      Boolean(patch.prices && ['bottle', 'flacon50', 'flacon30', 'flacon15'].some(k => Number.isFinite(Number(patch.prices[k])) && Number(patch.prices[k]) > 0))
    );
    if (hasPositiveNonDecantPatch) {
      patch.priceOnRequest = false;
    }
  }

  let nextStock = currentDb.stock && currentDb.stock[cleanId] !== undefined ? Number(currentDb.stock[cleanId]) : 20;
  if (payload.stock !== undefined && payload.stock !== null) {
    const s = assertOptionalFiniteNumber(payload.stock, 'stock', { min: 0, allowNull: false });
    nextStock = Math.round(s);
    if (!currentDb.stock) currentDb.stock = {};
    currentDb.stock[cleanId] = nextStock;
  } else if (payload.delta !== undefined && payload.delta !== null) {
    const d = assertOptionalFiniteNumber(payload.delta, 'delta', { allowNull: false });
    if (nextStock + d < 0) {
      const err = new Error('Resulting stock cannot be negative or non-numeric');
      err.statusCode = 400;
      throw err;
    }
    nextStock = Math.round(nextStock + d);
    if (!currentDb.stock) currentDb.stock = {};
    currentDb.stock[cleanId] = nextStock;
  }

  const baseObj = existingOverride || {
    id: cleanId,
    sku: cleanId,
    name: baseCatalog?.name || basePriceEntry?.name || cleanId,
    brand: baseCatalog?.brand || 'Nefertum Atelier',
    range: baseCatalog?.range || (cleanId.startsWith('V') ? 'curated' : 'atelier'),
    ...(basePriceEntry ? {
      sellPriceBdt: basePriceEntry.flacon50 || basePriceEntry.bottle || 0,
      startingPrice: basePriceEntry.sample || basePriceEntry.decant || basePriceEntry.bottle || 0,
      prices: { ...basePriceEntry }
    } : {}),
    ...(baseCatalog?.decantPrices ? { decantPrices: { ...baseCatalog.decantPrices } } : {}),
    ...(baseCatalog?.sellPrices ? { sellPrices: { ...baseCatalog.sellPrices } } : {}),
    ...(typeof baseCatalog?.priceOnRequest === 'boolean' ? { priceOnRequest: baseCatalog.priceOnRequest } : {}),
    status: 'active'
  };
  const updated = {
    ...baseObj,
    ...patch,
    ...(baseCatalog?.decantPrices || existingOverride?.decantPrices || patch.decantPrices
      ? { decantPrices: { ...(baseCatalog?.decantPrices || {}), ...(existingOverride?.decantPrices || {}), ...(patch.decantPrices || {}) } }
      : {}),
    ...(baseCatalog?.sellPrices || existingOverride?.sellPrices || patch.sellPrices
      ? { sellPrices: { ...(baseCatalog?.sellPrices || {}), ...(existingOverride?.sellPrices || {}), ...(patch.sellPrices || {}) } }
      : {}),
    id: cleanId,
    sku: cleanId,
    updatedAt: new Date().toISOString()
  };

  if (!Array.isArray(currentDb.products)) currentDb.products = [];
  const idx = currentDb.products.findIndex(p => p && (p.id === cleanId || p.sku === cleanId));
  if (idx >= 0) currentDb.products[idx] = updated;
  else currentDb.products.push(updated);

  invalidateAdminProductsCache();
  notifyProductsMutated();
  bumpDerivedVersion('products');
  checkpointDb(['products', 'stock']);

  return stripProductInternalCosts({ ...updated, stock: nextStock }, actorRole);
}

function updateProductStock(actorRole, skuId, payload = {}) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Staff access required');
    err.statusCode = 403;
    throw err;
  }
  const rawId = String(skuId || '').trim();
  if (!rawId) {
    const err = new Error('SKU ID is required');
    err.statusCode = 400;
    throw err;
  }
  assertNotReservedKey(rawId, 'SKU ID');
  const cleanId = resolveCanonicalSkuId(rawId, { stripBlend: true }) || rawId;
  assertNotReservedKey(cleanId, 'SKU ID');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Stock payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  const hasStock = hasOwn(payload, 'stock') && payload.stock !== undefined && payload.stock !== null;
  const hasDelta = hasOwn(payload, 'delta') && payload.delta !== undefined && payload.delta !== null;
  if (!hasStock && !hasDelta) {
    const err = new Error('Provide numeric stock or delta');
    err.statusCode = 400;
    throw err;
  }

  const currentDb = loadDb();
  if (!currentDb.stock) currentDb.stock = {};
  if (!isValidCatalogProductId(cleanId) && !hasOwn(currentDb.stock, cleanId)) {
    const err = new Error(`Unknown product SKU: ${rawId}`);
    err.statusCode = 404;
    throw err;
  }

  let nextQty;
  if (hasStock) {
    const n = assertOptionalFiniteNumber(payload.stock, 'stock', { min: 0, allowNull: false });
    nextQty = Math.round(n);
  } else {
    const d = assertOptionalFiniteNumber(payload.delta, 'delta', { allowNull: false });
    const cur = getStockValue(currentDb, cleanId);
    nextQty = Math.round(cur + d);
    if (nextQty < 0) {
      const err = new Error(`Resulting stock for ${cleanId} cannot be negative`);
      err.statusCode = 400;
      throw err;
    }
  }

  currentDb.stock[cleanId] = nextQty;
  invalidateAdminProductsCache();
  bumpDerivedVersion('products');
  checkpointDb(['stock']);

  return { id: cleanId, stock: nextQty };
}

function archiveAdminProduct(actorRole, productId) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to archive products');
    err.statusCode = 403;
    throw err;
  }
  const rawId = String(productId || '').trim();
  if (!rawId) {
    const err = new Error('Product ID is required');
    err.statusCode = 400;
    throw err;
  }
  assertNotReservedKey(rawId, 'Product ID');
  const currentDb = loadDb();
  const baseCatalog = catalogService ? catalogService.getProductById(rawId) : null;
  const upperRawId = rawId.toUpperCase();
  const catalogPriceKey = hasOwn(CATALOG_PRICES, rawId)
    ? rawId
    : (hasOwn(CATALOG_PRICES, upperRawId) ? upperRawId : null);
  const rawLower = rawId.toLowerCase();
  const existingByRaw = (currentDb.products || []).find(
    p => p && (
      p.id === rawId || p.sku === rawId ||
      String(p.id || '').toLowerCase() === rawLower ||
      String(p.sku || '').toLowerCase() === rawLower
    )
  );
  const cleanId = baseCatalog?.id || catalogPriceKey || existingByRaw?.id || rawId;
  const cleanLower = cleanId.toLowerCase();
  const existingOverride = existingByRaw || (currentDb.products || []).find(
    p => p && (p.id === cleanId || p.sku === cleanId || String(p.id || '').toLowerCase() === cleanLower)
  );
  const basePriceEntry = catalogPriceKey
    ? CATALOG_PRICES[catalogPriceKey]
    : (hasOwn(CATALOG_PRICES, cleanId)
      ? CATALOG_PRICES[cleanId]
      : (hasOwn(CATALOG_PRICES, cleanId.toUpperCase()) ? CATALOG_PRICES[cleanId.toUpperCase()] : null));
  if (!existingOverride && !baseCatalog && !basePriceEntry) {
    const err = new Error(`Product '${rawId}' not found`);
    err.statusCode = 404;
    throw err;
  }

  const archivedRecord = {
    ...(existingOverride || {
      id: cleanId,
      sku: cleanId,
      name: baseCatalog?.name || basePriceEntry?.name || cleanId
    }),
    id: cleanId,
    sku: cleanId,
    status: 'archived',
    archivedAt: new Date().toISOString()
  };

  if (!Array.isArray(currentDb.products)) currentDb.products = [];
  const idx = currentDb.products.findIndex(p => p && (p.id === cleanId || p.sku === cleanId));
  if (idx >= 0) currentDb.products[idx] = archivedRecord;
  else currentDb.products.push(archivedRecord);
  invalidateAdminProductsCache();
  notifyProductsMutated();
  bumpDerivedVersion('products');
  checkpointDb(['products']);

  return archivedRecord;
}

function getCustomers(actorRole) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to view customers');
    err.statusCode = 403;
    throw err;
  }
  const currentDb = loadDb();
  const metaObj = currentDb.customerMeta && typeof currentDb.customerMeta === 'object' ? currentDb.customerMeta : null;
  const metaKeyCount = metaObj ? Object.keys(metaObj).length : 0;

  if (
    customersCache &&
    customersCache.dbRef === currentDb &&
    customersCache.usersVersion === derivedVersions.users &&
    customersCache.ordersVersion === derivedVersions.orders &&
    customersCache.newsletterVersion === derivedVersions.newsletter &&
    customersCache.customerMetaVersion === derivedVersions.customerMeta &&
    isArraySnapshotValid(customersCache.usersSnap, currentDb.users) &&
    isArraySnapshotValid(customersCache.ordersSnap, currentDb.orders) &&
    isArraySnapshotValid(customersCache.newsletterSnap, currentDb.newsletter) &&
    customersCache.customerMetaRef === metaObj &&
    customersCache.customerMetaKeyCount === metaKeyCount
  ) {
    return customersCache.list.map(c => ({ ...c, tags: c.tags.slice() }));
  }

  const byKey = new Map();
  const keyById = new Map();
  const keyByPhone = new Map();

  function upsertRecord(primaryKey, patch) {
    const existing = byKey.get(primaryKey) || {
      id: patch.id || primaryKey,
      name: '',
      email: '',
      phone: '',
      city: '',
      ordersCount: 0,
      totalSpent: 0,
      lastOrderAt: null,
      subscribed: false,
      consentedAt: null,
      notes: '',
      tags: [],
      source: patch.source || 'patron',
      createdAt: patch.createdAt || null
    };
    const mergedTags = Array.from(new Set([...(existing.tags || []), ...(patch.tags || [])].filter(Boolean)));
    const next = {
      ...existing,
      ...patch,
      id: existing.id && !String(existing.id).startsWith('phone:') && !String(existing.id).startsWith('guest:') ? existing.id : (patch.id || existing.id),
      name: patch.name || existing.name || 'Atelier Patron',
      email: patch.email || existing.email || '',
      phone: patch.phone || existing.phone || '',
      city: patch.city || existing.city || '',
      notes: patch.notes !== undefined ? patch.notes : existing.notes,
      tags: mergedTags,
      subscribed: Boolean(existing.subscribed || patch.subscribed),
      consentedAt: patch.consentedAt || existing.consentedAt || null,
      ordersCount: existing.ordersCount,
      totalSpent: existing.totalSpent,
      lastOrderAt: existing.lastOrderAt
    };
    byKey.set(primaryKey, next);
    if (next.id) keyById.set(next.id, primaryKey);
    const normPh = normalizeBdPhone(next.phone);
    if (normPh.length >= 8) keyByPhone.set(normPh, primaryKey);
    return next;
  }

  for (const u of (currentDb.users || [])) {
    if (!u || u.role !== 'customer') continue;
    const email = String(u.email || '').trim().toLowerCase();
    const key = email || `id:${u.id}`;
    const city = u.addresses?.insideDhaka?.city || u.addresses?.outsideDhaka?.city || '';
    upsertRecord(key, {
      id: u.id,
      name: u.name || 'Patron',
      email,
      phone: u.phone || '',
      city,
      source: 'registered',
      createdAt: u.createdAt || null
    });
  }

  for (const sub of (currentDb.newsletter || [])) {
    if (!sub || !sub.email) continue;
    const email = String(sub.email).trim().toLowerCase();
    const existing = byKey.get(email);
    upsertRecord(email, {
      id: existing?.id || sub.id,
      name: existing?.name || email.split('@')[0],
      email,
      subscribed: true,
      consentedAt: sub.consentedAt || sub.createdAt || null,
      source: existing?.source || 'newsletter',
      createdAt: existing?.createdAt || sub.createdAt || null
    });
  }

  for (const [metaId, meta] of Object.entries(metaObj || {})) {
    if (!meta || typeof meta !== 'object') continue;
    const email = String(meta.email || '').trim().toLowerCase();
    const normPh = normalizeBdPhone(meta.phone);
    let targetKey = null;
    if (email && byKey.has(email)) targetKey = email;
    else if (keyById.has(metaId)) targetKey = keyById.get(metaId);
    else if (normPh.length >= 8 && keyByPhone.has(normPh)) targetKey = keyByPhone.get(normPh);
    else targetKey = email || `id:${metaId}`;

    const existing = byKey.get(targetKey);
    upsertRecord(targetKey, {
      id: existing?.id || meta.id || metaId,
      ...(meta.name ? { name: meta.name } : {}),
      ...(email ? { email } : {}),
      ...(meta.phone ? { phone: meta.phone } : {}),
      ...(meta.city ? { city: meta.city } : {}),
      notes: meta.notes !== undefined ? meta.notes : (existing?.notes || ''),
      tags: Array.isArray(meta.tags) ? meta.tags : (existing?.tags || []),
      source: existing?.source || meta.source || 'manual',
      createdAt: existing?.createdAt || meta.createdAt || null
    });
    keyById.set(metaId, targetKey);
  }

  const lastOrderMsByKey = new Map();
  for (const ord of (currentDb.orders || [])) {
    if (!ord) continue;
    const ordEmail = String(ord.email || ord.customerEmail || '').trim().toLowerCase();
    const normPh = normalizeBdPhone(ord.phone);
    let targetKey = null;
    if (ord.userId && ord.userId !== 'guest' && keyById.has(ord.userId)) {
      targetKey = keyById.get(ord.userId);
    } else if (ordEmail && byKey.has(ordEmail)) {
      targetKey = ordEmail;
    } else if (normPh.length >= 8 && keyByPhone.has(normPh)) {
      targetKey = keyByPhone.get(normPh);
    } else {
      targetKey = ordEmail || (normPh.length >= 8 ? `phone:${normPh}` : `guest:${ord.orderId}`);
    }

    const prev = byKey.get(targetKey);
    const rec = upsertRecord(targetKey, {
      id: prev?.id || (ord.userId && ord.userId !== 'guest' ? ord.userId : `guest_${normPh || ord.orderId}`),
      name: prev?.name || ord.customerName || 'Guest Patron',
      email: prev?.email || ordEmail,
      phone: prev?.phone || ord.phone || '',
      city: prev?.city || ord.city || '',
      source: prev?.source || 'guest_order',
      createdAt: prev?.createdAt || ord.placedAt || null
    });

    rec.ordersCount += 1;
    if (normalizeOrderStatus(ord.status) !== 'cancelled') {
      rec.totalSpent += Number(ord.finalTotal) || 0;
    }
    const ordTs = ord.placedAt || ord.createdAt || null;
    if (ordTs) {
      const ordMs = new Date(ordTs).getTime();
      const prevMs = lastOrderMsByKey.get(targetKey);
      if (!rec.lastOrderAt || ordMs > prevMs) {
        rec.lastOrderAt = ordTs;
        lastOrderMsByKey.set(targetKey, ordMs);
      }
    }
  }

  const list = Array.from(byKey.values())
    .map(rec => ({
      rec,
      sortMs: new Date(rec.lastOrderAt || rec.createdAt || 0).getTime() || 0
    }))
    .sort((a, b) => b.sortMs - a.sortMs)
    .map(x => x.rec);

  customersCache = {
    dbRef: currentDb,
    usersVersion: derivedVersions.users,
    ordersVersion: derivedVersions.orders,
    newsletterVersion: derivedVersions.newsletter,
    customerMetaVersion: derivedVersions.customerMeta,
    usersSnap: getArraySnapshot(currentDb.users),
    ordersSnap: getArraySnapshot(currentDb.orders),
    newsletterSnap: getArraySnapshot(currentDb.newsletter),
    customerMetaRef: metaObj,
    customerMetaKeyCount: metaKeyCount,
    list
  };

  return list.map(c => ({ ...c, tags: c.tags.slice() }));
}

function createCustomer(actorRole, payload = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to create customers');
    err.statusCode = 403;
    throw err;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Customer payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  for (const [fieldName, fieldVal] of [
    ['name', payload.name],
    ['email', payload.email],
    ['city', payload.city],
    ['notes', payload.notes]
  ]) {
    assertOptionalString(fieldVal, fieldName);
  }
  if (payload.tags !== undefined && payload.tags !== null) {
    if (!Array.isArray(payload.tags) || payload.tags.some(t => typeof t !== 'string')) {
      const err = new Error('Customer tags must be an array of text strings');
      err.statusCode = 400;
      throw err;
    }
  }
  const name = String(payload.name || '').trim().slice(0, 120);
  const email = String(payload.email || '').trim().toLowerCase().slice(0, 160);
  const phone = validateOptionalBdPhone(payload.phone);
  if (!name && !email && !phone) {
    const err = new Error('Customer name, email, or phone is required');
    err.statusCode = 400;
    throw err;
  }
  if (email && !/^[^\s@<>"'`\\]+@[^\s@<>"'`\\]+\.[^\s@<>"'`\\]{2,}$/.test(email)) {
    const err = new Error('Invalid email address');
    err.statusCode = 400;
    throw err;
  }

  const currentDb = loadDb();
  if (!currentDb.customerMeta || typeof currentDb.customerMeta !== 'object') currentDb.customerMeta = {};
  const customers = getCustomers(actorRole);
  const existing = email ? customers.find(c => c.email === email) : null;
  const id = existing?.id || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map(t => t.trim().slice(0, 40)).filter(Boolean).slice(0, 12)
    : [];

  const metaRecord = {
    ...(currentDb.customerMeta[id] || {}),
    id,
    name: name || existing?.name || 'Atelier Patron',
    email: email || existing?.email || '',
    phone: phone || existing?.phone || '',
    city: String(payload.city || existing?.city || '').trim().slice(0, 80),
    notes: String(payload.notes || '').trim().slice(0, 1000),
    tags,
    source: existing?.source || 'manual',
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  currentDb.customerMeta[id] = metaRecord;
  bumpDerivedVersion('customerMeta');
  checkpointDb(['customerMeta']);
  // Avoid redundant second getCustomers() pass when no phone/email cross-record merge can occur
  const normPh = normalizeBdPhone(metaRecord.phone);
  const phoneCollides = normPh.length >= 8 && customers.some(c => c.id !== id && normalizeBdPhone(c.phone) === normPh);
  if (phoneCollides) {
    return getCustomers(actorRole).find(c => c.id === id) || metaRecord;
  }
  const mergedTags = Array.from(new Set(tags.filter(Boolean)));
  if (existing) {
    return {
      ...existing,
      id: existing.id,
      name: metaRecord.name,
      email: metaRecord.email,
      phone: metaRecord.phone,
      city: metaRecord.city,
      notes: metaRecord.notes,
      tags: mergedTags,
      source: existing.source,
      createdAt: existing.createdAt
    };
  }
  return {
    id,
    name: metaRecord.name,
    email: metaRecord.email,
    phone: metaRecord.phone,
    city: metaRecord.city,
    ordersCount: 0,
    totalSpent: 0,
    lastOrderAt: null,
    subscribed: false,
    consentedAt: null,
    notes: metaRecord.notes,
    tags: mergedTags,
    source: metaRecord.source,
    createdAt: metaRecord.createdAt
  };


}

function updateCustomer(actorRole, customerId, payload = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to update customers');
    err.statusCode = 403;
    throw err;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Customer update payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  for (const [fieldName, fieldVal] of [
    ['name', payload.name],
    ['email', payload.email],
    ['city', payload.city],
    ['notes', payload.notes]
  ]) {
    assertOptionalString(fieldVal, fieldName);
  }
  if (payload.tags !== undefined && payload.tags !== null) {
    if (!Array.isArray(payload.tags) || payload.tags.some(t => typeof t !== 'string')) {
      const err = new Error('Customer tags must be an array of text strings');
      err.statusCode = 400;
      throw err;
    }
  }
  const cleanId = String(customerId || '').trim();
  if (!cleanId) {
    const err = new Error('Customer ID is required');
    err.statusCode = 400;
    throw err;
  }
  assertNotReservedKey(cleanId, 'Customer ID');
  const currentDb = loadDb();
  if (!currentDb.customerMeta || typeof currentDb.customerMeta !== 'object') currentDb.customerMeta = {};
  const customers = getCustomers(actorRole);
  const cleanIdLower = cleanId.toLowerCase();
  const existing = customers.find(c => c.id === cleanId || (c.email && c.email === cleanIdLower));
  if (!existing && !hasOwn(currentDb.customerMeta, cleanId)) {
    const err = new Error('Customer not found');
    err.statusCode = 404;
    throw err;
  }

  const targetId = existing?.id || cleanId;
  assertNotReservedKey(targetId, 'Customer ID');
  let cleanEmailUpdate;
  if (payload.email !== undefined) {
    cleanEmailUpdate = String(payload.email || '').trim().toLowerCase().slice(0, 160);
    if (cleanEmailUpdate && !/^[^\s@<>"'`\\]+@[^\s@<>"'`\\]+\.[^\s@<>"'`\\]{2,}$/.test(cleanEmailUpdate)) {
      const err = new Error('Invalid email address');
      err.statusCode = 400;
      throw err;
    }
  }
  const cleanPhoneUpdate = payload.phone !== undefined ? validateOptionalBdPhone(payload.phone) : undefined;
  const prevMeta = hasOwn(currentDb.customerMeta, targetId) ? (currentDb.customerMeta[targetId] || {}) : {};
  const nextMeta = {
    ...prevMeta,
    id: targetId,
    ...(payload.name !== undefined ? { name: String(payload.name || '').trim().slice(0, 120) } : (existing?.name ? { name: existing.name } : {})),
    ...(payload.email !== undefined ? { email: cleanEmailUpdate } : (existing?.email ? { email: existing.email } : {})),
    ...(payload.phone !== undefined ? { phone: cleanPhoneUpdate } : (existing?.phone ? { phone: existing.phone } : {})),
    ...(payload.city !== undefined ? { city: String(payload.city || '').trim().slice(0, 80) } : (existing?.city ? { city: existing.city } : {})),
    ...(payload.notes !== undefined ? { notes: String(payload.notes || '').trim().slice(0, 1000) } : {}),
    ...(Array.isArray(payload.tags) ? { tags: payload.tags.map(t => t.trim().slice(0, 40)).filter(Boolean).slice(0, 12) } : {}),
    updatedAt: new Date().toISOString()
  };

  currentDb.customerMeta[targetId] = nextMeta;
  bumpDerivedVersion('customerMeta');
  checkpointDb(['customerMeta']);
  if (!existing) return nextMeta;
  // Avoid redundant second getCustomers() pass unless a field was cleared or may collide/merge with another record
  const clearedField = (
    (payload.name !== undefined && !nextMeta.name) ||
    (payload.email !== undefined && !nextMeta.email) ||
    (payload.phone !== undefined && !nextMeta.phone) ||
    (payload.city !== undefined && !nextMeta.city)
  );
  const nextEmail = nextMeta.email || '';
  const emailChanged = payload.email !== undefined && nextEmail !== (existing.email || '');
  const nextNormPh = normalizeBdPhone(nextMeta.phone);
  const phoneChanged = payload.phone !== undefined && nextNormPh !== normalizeBdPhone(existing.phone);
  const hasCollision = (
    (emailChanged && nextEmail && customers.some(c => c.id !== targetId && c.email === nextEmail)) ||
    (phoneChanged && nextNormPh.length >= 8 && customers.some(c => c.id !== targetId && normalizeBdPhone(c.phone) === nextNormPh))
  );
  if (clearedField || hasCollision) {
    return getCustomers(actorRole).find(c => c.id === targetId) || nextMeta;
  }
  const nextTags = Array.isArray(nextMeta.tags)
    ? Array.from(new Set(nextMeta.tags.filter(Boolean)))
    : (existing.tags || []);
  return {
    ...existing,
    ...(nextMeta.name ? { name: nextMeta.name } : {}),
    ...(nextMeta.email ? { email: nextMeta.email } : {}),
    ...(nextMeta.phone ? { phone: nextMeta.phone } : {}),
    ...(nextMeta.city ? { city: nextMeta.city } : {}),
    notes: nextMeta.notes !== undefined ? nextMeta.notes : (existing.notes || ''),
    tags: nextTags
  };


}

function cloneAnalyticsResult(entry) {
  return {
    range: entry.range,
    channel: entry.channel,
    totalRevenue: entry.totalRevenue,
    revenue: entry.revenue,
    totalOrders: entry.totalOrders,
    ordersCount: entry.ordersCount,
    orderCount: entry.orderCount,
    averageOrderValue: entry.averageOrderValue,
    aov: entry.aov,
    cancelledOrders: entry.cancelledOrders,
    kpis: { ...entry.kpis },
    series: entry.series.map(s => ({ ...s })),
    channels: entry.channels.map(c => ({ ...c })),
    topProducts: entry.topProducts.map(p => ({ ...p })),
    weekdayHistogram: entry.weekdayHistogram.slice(),
    hourHistogram: entry.hourHistogram.slice()
  };
}

function getAnalytics(actorRole, { range = '30D', channel = 'all' } = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to view analytics');
    err.statusCode = 403;
    throw err;
  }
  const rawRange = String(range || '30D').trim().toUpperCase();
  const normRange = ['7D', '30D', '90D', '12M'].includes(rawRange) ? rawRange : '30D';
  const daysWindow = normRange === '7D' ? 7 : normRange === '90D' ? 90 : normRange === '12M' ? 365 : 30;

  const rawChan = String(channel || 'all').trim().toLowerCase();
  const normChannel = ['all', 'online', 'store', 'cod', 'bkash', 'nagad'].includes(rawChan) ? rawChan : 'all';

  const currentDb = loadDb();
  const nowMs = Date.now();
  const utcDay = Math.floor(nowMs / 86400000);
  const dhakaDay = Math.floor((nowMs + 6 * 60 * 60 * 1000) / 86400000);

  if (
    !analyticsCacheState ||
    analyticsCacheState.dbRef !== currentDb ||
    analyticsCacheState.ordersVersion !== derivedVersions.orders ||
    !isArraySnapshotValid(analyticsCacheState.ordersSnap, currentDb.orders) ||
    analyticsCacheState.utcDay !== utcDay ||
    analyticsCacheState.dhakaDay !== dhakaDay
  ) {
    analyticsCache.clear();
    analyticsCacheState = {
      dbRef: currentDb,
      ordersVersion: derivedVersions.orders,
      ordersSnap: getArraySnapshot(currentDb.orders),
      utcDay,
      dhakaDay
    };
  }

  const cacheKey = `${normRange}|${normChannel}`;
  const cached = analyticsCache.get(cacheKey);
  if (cached) {
    return cloneAnalyticsResult(cached);
  }

  const cutoffMs = nowMs - daysWindow * 24 * 60 * 60 * 1000;

  const windowOrders = (currentDb.orders || []).filter(o => {
    if (!o) return false;
    const ts = new Date(o.placedAt || o.createdAt || 0).getTime();
    if (Number.isFinite(ts) && ts > 0 && ts < cutoffMs) return false;
    if (normChannel === 'all') return true;
    if (normChannel === 'online' || normChannel === 'store') {
      return String(o.channel || 'online').toLowerCase() === normChannel;
    }
    return String(o.paymentMethod || 'cod').toLowerCase() === normChannel;
  });

  let cancelledOrders = 0;
  const activeOrders = [];
  for (const o of windowOrders) {
    if (normalizeOrderStatus(o.status) === 'cancelled') {
      cancelledOrders += 1;
    } else {
      activeOrders.push(o);
    }
  }

  const totalOrders = activeOrders.length;
  const totalRevenue = activeOrders.reduce((s, o) => s + (Number(o.finalTotal) || 0), 0);
  const aov = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

  const seriesMap = new Map();
  const channelsMap = new Map();
  const productTotals = new Map();
  const weekdayHistogram = [0, 0, 0, 0, 0, 0, 0];
  const hourHistogram = Array.from({ length: 24 }, () => 0);

  for (const o of activeOrders) {
    const dt = new Date(o.placedAt || o.createdAt || nowMs);
    const dhakaMs = dt.getTime() + 6 * 60 * 60 * 1000;
    const dhakaDate = new Date(dhakaMs);
    const bucketKey = normRange === '12M'
      ? dhakaDate.toISOString().slice(0, 7)
      : dhakaDate.toISOString().slice(0, 10);

    const sb = seriesMap.get(bucketKey) || { date: bucketKey, revenue: 0, orders: 0 };
    sb.revenue += Number(o.finalTotal) || 0;
    sb.orders += 1;
    seriesMap.set(bucketKey, sb);

    weekdayHistogram[dhakaDate.getUTCDay()] += 1;
    hourHistogram[dhakaDate.getUTCHours()] += 1;

    const pm = String(o.paymentMethod || 'cod').toLowerCase();
    const cb = channelsMap.get(pm) || { channel: pm, orders: 0, revenue: 0 };
    cb.orders += 1;
    cb.revenue += Number(o.finalTotal) || 0;
    channelsMap.set(pm, cb);

    for (const item of (o.items || [])) {
      const pid = String(item.id || '').trim();
      if (!pid) continue;
      const qty = Math.max(1, parseInt(item.qty, 10) || 1);
      const rev = (Number(item.price) || 0) * qty;
      const pb = productTotals.get(pid) || { id: pid, name: item.name || pid, units: 0, revenue: 0 };
      pb.units += qty;
      pb.revenue += rev;
      productTotals.set(pid, pb);
    }
  }

  const series = Array.from(seriesMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const channels = Array.from(channelsMap.values()).sort((a, b) => b.revenue - a.revenue);
  const topProducts = Array.from(productTotals.values()).sort((a, b) => b.revenue - a.revenue || b.units - a.units).slice(0, 10);

  const result = {
    range: normRange,
    channel: normChannel,
    totalRevenue,
    revenue: totalRevenue,
    totalOrders,
    ordersCount: totalOrders,
    orderCount: totalOrders,
    averageOrderValue: aov,
    aov,
    cancelledOrders,
    kpis: {
      revenue: totalRevenue,
      orders: totalOrders,
      aov
    },
    series,
    channels,
    topProducts,
    weekdayHistogram,
    hourHistogram
  };
  analyticsCache.set(cacheKey, result);
  return cloneAnalyticsResult(result);
}

function getSettings(actorRole) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to view settings');
    err.statusCode = 403;
    throw err;
  }
  const currentDb = loadDb();
  return { ...DEFAULT_DB.settings, ...(currentDb.settings || {}) };
}

function updateSettings(actorRole, payload = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to update settings');
    err.statusCode = 403;
    throw err;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('Settings payload must be a valid JSON object');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const base = { ...DEFAULT_DB.settings, ...(currentDb.settings || {}) };
  const next = { ...base };

  const stringFields = {
    storeName: 120,
    tagline: 180,
    currency: 12,
    timezone: 64,
    salonAddress: 240,
    contactEmail: 160,
    contactPhone: 40
  };
  for (const [k, maxLen] of Object.entries(stringFields)) {
    if (payload[k] !== undefined) {
      if (typeof payload[k] !== 'string') {
        const err = new Error(`Invalid ${k}: must be a valid text string`);
        err.statusCode = 400;
        throw err;
      }
      next[k] = payload[k].trim().slice(0, maxLen) || base[k];
    }
  }
  for (const numKey of ['deliveryDhaka', 'deliveryOutside', 'freeDeliveryThreshold']) {
    if (payload[numKey] !== undefined) {
      const n = assertOptionalFiniteNumber(payload[numKey], numKey, { min: 0, allowNull: false });
      next[numKey] = Math.round(n);
    }
  }
  for (const boolKey of ['notifyNewOrder', 'notifyLowStock', 'notifyCommission']) {
    if (payload[boolKey] !== undefined) {
      if (typeof payload[boolKey] !== 'boolean') {
        const err = new Error(`Invalid ${boolKey}: must be a boolean`);
        err.statusCode = 400;
        throw err;
      }
      next[boolKey] = payload[boolKey];
    }
  }

  currentDb.settings = next;
  checkpointDb(['settings']);
  return { ...currentDb.settings };
}

function getStaffMembers(actorRole) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Staff access required');
    err.statusCode = 403;
    throw err;
  }
  const currentDb = loadDb();
  return (currentDb.users || [])
    .filter(u => u && (u.role === 'admin' || u.role === 'worker'))
    .map(u => {
      const parts = String(u.name || u.email || 'ST').trim().split(/\s+/).filter(Boolean);
      const initials = parts.length >= 2
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : String(parts[0] || 'ST').slice(0, 2).toUpperCase();
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        phone: u.phone || '',
        initials,
        createdAt: u.createdAt || null
      };
    });
}

// Background TTL cleanup for dead sessions
if (typeof setInterval !== 'undefined') {
  const sessionCleanupTimer = setInterval(() => {
    try {
      if (!db || !db.sessions) return;
      const changed = evictExpiredAndCapSessions(db.sessions, Date.now(), { force: true });
      if (changed) checkpointDb(['sessions']);
    } catch (e) {}
  }, 60 * 60 * 1000); // Hourly
  if (sessionCleanupTimer.unref) sessionCleanupTimer.unref();
}

if (typeof process !== 'undefined' && typeof process.on === 'function') {
  process.on('exit', closeWalFd);
}

module.exports = {
  loadDb,
  saveDb,
  getDbWriteEpoch,
  hashPassword,
  hashPasswordAsync,
  registerUser,
  registerUserAsync,
  authenticateUser,
  authenticateUserAsync,
  createSession,
  getSession,
  deleteSession,
  getUserById,
  getUsers,
  updateUserRole,
  updateUserProfile,
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  CANONICAL_ORDER_STATUSES,
  normalizeOrderStatus,
  getOrderChat,
  addOrderChatMessage,
  getCustomerChat,
  addChatMessage,
  getConciergeThreads,
  getAllChats,
  getStock,
  setStock,
  listAdminProducts,
  createAdminProduct,
  updateAdminProduct,
  updateProductStock,
  archiveAdminProduct,
  getCatalogProductOverride,
  getCustomProductById,
  getCustomers,
  createCustomer,
  updateCustomer,
  getAnalytics,
  getSettings,
  updateSettings,
  getStaffMembers,
  getPublicDeliveryConfig,
  calculateDeliveryCost,
  isReservedProtoKey,
  resolveDeliveryZone,
  DHAKA_METRO_AREAS,
  OUTSIDE_DHAKA_DISTRICTS,
  CATALOG_PRICES,
  getAuthoritativePrice,
  getAuthoritativeBlendPrice,
  validateCoupon,
  listCoupons,
  upsertCoupon,
  deleteCoupon,
  getProductReviews,
  addProductReview,
  getAllReviews,
  deleteReview,
  normalizeBdPhone,
  trackOrderPublic,
  getOrderForInvoice,
  subscribeNewsletter,
  getNewsletterSubscribers,
  createCommission,
  getCommissions,
  updateCommissionStatus
};

