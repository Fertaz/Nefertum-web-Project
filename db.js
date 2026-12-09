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

const PBKDF2_ITERATIONS = 100000;
const LEGACY_ITERATIONS = 1000;

function hashPassword(password, salt, iterations = PBKDF2_ITERATIONS) {
  return crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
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

function loadDb() {
  if (db) return db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf8');
      db = JSON.parse(content);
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
      // Evict expired sessions on load
      const now = Date.now();
      for (const token of Object.keys(db.sessions)) {
        if (db.sessions[token].expiresAt < now) {
          delete db.sessions[token];
        }
      }
      if (usersSeeded || stockInitialized) {
        saveDb();
      }
    } else {
      db = JSON.parse(JSON.stringify(DEFAULT_DB));
      ensureBootstrapUsers(db);
      ensureCatalogStockInitialized(db);
      saveDb();
    }
  } catch (err) {
    console.error('Failed to load DB, falling back to in-memory default:', err);
    db = JSON.parse(JSON.stringify(DEFAULT_DB));
    ensureBootstrapUsers(db);
    ensureCatalogStockInitialized(db);
  }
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

function saveDb() {
  if (!db) return false;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    // Atomic disk write: write to temp file then rename to avoid partial writes or corruption
    const payload = JSON.stringify(db);
    const maxRetries = 10;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        fs.writeFileSync(DB_TEMP_FILE, payload, 'utf8');
        fs.renameSync(DB_TEMP_FILE, DB_FILE);
        return true;
      } catch (fsErr) {
        const isTransient = fsErr && (fsErr.code === 'EPERM' || fsErr.code === 'EBUSY' || fsErr.code === 'EACCES');
        if (isTransient && attempt < maxRetries) {
          sleepSyncBrief(20);
          continue;
        }
        throw fsErr;
      }
    }
    return true;
  } catch (err) {
    console.error('Failed to save DB file:', err);
    throw new Error(`Database persistence failure: ${err.message}`);
  }
}

// User & Auth Management
function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, salt, ...safe } = user;
  return safe;
}

function registerUser({ name, email, phone, password }) {
  const currentDb = loadDb();
  if (!email || !password || !name) {
    throw new Error('Name, email, and password are required');
  }
  const cleanEmail = email.trim().toLowerCase();
  if (currentDb.users.some(u => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with this email address already exists');
  }

  // Security enforcement: Public registration is strictly customer role
  const salt = generateSalt();
  const newUser = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    email: cleanEmail,
    phone: (phone || '').trim(),
    salt,
    iterations: PBKDF2_ITERATIONS,
    passwordHash: hashPassword(password, salt, PBKDF2_ITERATIONS),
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
  saveDb();
  return sanitizeUser(newUser);
}

function authenticateUser(email, password) {
  const currentDb = loadDb();
  if (!email || !password) return null;
  const cleanEmail = email.trim().toLowerCase();
  const user = currentDb.users.find(u => u.email.toLowerCase() === cleanEmail);
  if (!user) return null;

  const iterations = user.iterations || PBKDF2_ITERATIONS;
  let inputHash = hashPassword(password, user.salt, iterations);
  if (inputHash !== user.passwordHash) {
    // Backward compatibility fallback for legacy 1000-iteration hashes
    const legacyHash = hashPassword(password, user.salt, LEGACY_ITERATIONS);
    if (legacyHash === user.passwordHash) {
      user.iterations = PBKDF2_ITERATIONS;
      user.passwordHash = hashPassword(password, user.salt, PBKDF2_ITERATIONS);
      saveDb();
      return sanitizeUser(user);
    }
    return null;
  }

  return sanitizeUser(user);
}

function createSession(user) {
  const currentDb = loadDb();
  if (!currentDb.sessions) currentDb.sessions = {};
  const token = generateToken();
  const sessionData = {
    token,
    userId: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    createdAt: Date.now(),
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  };
  currentDb.sessions[token] = sessionData;
  saveDb();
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
    saveDb();
    return null;
  }
  return session;
}

function deleteSession(token) {
  if (!token) return;
  const currentDb = loadDb();
  if (currentDb.sessions && currentDb.sessions[token]) {
    delete currentDb.sessions[token];
    saveDb();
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
  saveDb();

  // Update active sessions for target user
  if (currentDb.sessions) {
    for (const session of Object.values(currentDb.sessions)) {
      if (session.userId === targetUserId) {
        session.role = newRole;
      }
    }
  }

  return sanitizeUser(target);
}

function updateUserProfile(userId, { name, phone, addresses, wardrobe, wardrobeFormats }) {
  const currentDb = loadDb();
  const user = currentDb.users.find(u => u.id === userId);
  if (!user) throw new Error('User not found');

  if (name && name.trim()) user.name = name.trim();
  if (phone !== undefined) user.phone = phone.trim();
  if (addresses) {
    if (typeof addresses === 'object' && !Array.isArray(addresses)) {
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
      const inside = addresses.find(a => a.zone === 'inside_dhaka') || addresses[0] || {};
      const outside = addresses.find(a => a.zone === 'outside_dhaka') || addresses[1] || {};
      user.addresses = {
        insideDhaka: { city: inside.city || '', detail: inside.address || inside.detail || '' },
        outsideDhaka: { city: outside.city || '', detail: outside.address || outside.detail || '' }
      };
    }
  }
  if (Array.isArray(wardrobe)) {
    const cleanIds = [];
    for (const rawId of wardrobe) {
      const id = String(rawId || '').trim();
      if (CATALOG_PRICES[id] && !cleanIds.includes(id) && cleanIds.length < 50) {
        cleanIds.push(id);
      }
    }
    user.wardrobe = cleanIds;
  }
  if (wardrobeFormats && typeof wardrobeFormats === 'object' && !Array.isArray(wardrobeFormats)) {
    const validFormats = new Set(['sample', 'decant5', 'decant8', 'decant', 'flacon15', 'flacon30', 'flacon50', 'bottle']);
    const cleanFormats = {};
    for (const [k, v] of Object.entries(wardrobeFormats)) {
      if (CATALOG_PRICES[k] && validFormats.has(String(v || ''))) {
        cleanFormats[k] = String(v);
      }
    }
    user.wardrobeFormats = cleanFormats;
  }

  saveDb();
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

function getAuthoritativePrice(fragId, format) {
  const rawId = String(fragId || '').trim();
  if (!rawId) return null;
  const isBlend = /-blend$/i.test(rawId);
  const lookupId = isBlend ? rawId.replace(/-blend$/i, '') : rawId;
  const roundBlend = (baseP) => (isBlend ? Math.round((baseP + 250) / 50) * 50 : baseP);

  // 1. Check admin-managed db.products overrides/custom SKUs first (archival or price overrides take immediate effect)
  const currentDb = loadDb();
  const dbProd = (currentDb.products || []).find(
    p => p && (p.id === lookupId || p.sku === lookupId)
  );
  if (dbProd) {
    if (dbProd.status === 'archived') return null;
    const f = String(format || '').toLowerCase();
    let baseP = null;
    if (f.includes('decant') || f.includes('atomizer') || f.includes('sample')) {
      if (f.includes('2ml') || f.includes('sample')) baseP = dbProd.prices?.sample || dbProd.decantPrices?.['2ml'];
      else if (f.includes('5ml')) baseP = dbProd.decantPrices?.['5ml'] || dbProd.prices?.decant5;
      else if (f.includes('8ml')) baseP = dbProd.prices?.decant8;
      else if (f.includes('10ml')) baseP = dbProd.decantPrices?.['10ml'] || dbProd.prices?.decant;
      else if (f.includes('6ml')) baseP = dbProd.sellPrices?.['6ml'];
      baseP = baseP || dbProd.decantPrices?.['10ml'] || dbProd.decantPrices?.['5ml'] || dbProd.prices?.decant || dbProd.sellPrices?.['6ml'] || dbProd.startingPrice || dbProd.sellPriceBdt || dbProd.price || null;
    } else {
      if (f.includes('6ml') && dbProd.sellPrices?.['6ml']) baseP = dbProd.sellPrices['6ml'];
      else if (f.includes('15ml') && dbProd.prices?.flacon15) baseP = dbProd.prices.flacon15;
      else if (f.includes('30ml') && (dbProd.sellPrices?.['30ml'] || dbProd.prices?.flacon30)) baseP = dbProd.sellPrices?.['30ml'] || dbProd.prices?.flacon30;
      else if (f.includes('50ml') && (dbProd.sellPrices?.['50ml'] || dbProd.prices?.flacon50 || dbProd.prices?.bottle)) baseP = dbProd.sellPrices?.['50ml'] || dbProd.prices?.flacon50 || dbProd.prices?.bottle;
      else if (f.includes('100ml') && dbProd.sellPrices?.['100ml']) baseP = dbProd.sellPrices['100ml'];
      else baseP = dbProd.sellPrices?.['50ml'] || dbProd.sellPriceBdt || dbProd.startingPrice || dbProd.prices?.flacon50 || dbProd.prices?.bottle || dbProd.price || null;
    }
    const numBase = Number(baseP);
    if (Number.isFinite(numBase) && numBase > 0) {
      return roundBlend(Math.round(numBase));
    }
  }

  const cat = CATALOG_PRICES[lookupId];
  if (cat) {
    const f = String(format || '').trim().toLowerCase();
    let baseP = null;
    if (f === 'sample' || f === 'decant5' || f === 'decant8' || f === 'decant' || f === 'flacon15' || f === 'flacon30' || f === 'flacon50' || f === 'bottle') {
      baseP = cat[f];
    } else if (f.includes('3x 8ml') || f.includes('trio')) baseP = cat.flacon50 || cat.bottle;
    else if (f.includes('2x 8ml') || f.includes('duo atomizer')) baseP = cat.flacon30;
    else if (f.includes('miniature dab')) baseP = cat.bottle;
    else if (/(?:^|\D)2ml(?:\b|$)/.test(f) || f.includes('sample') || f.includes('discovery') || f.includes('vial')) baseP = cat.sample;
    else if (/(?:^|\D)5ml(?:\b|$)/.test(f)) baseP = cat.decant5 || cat.sample;
    else if (/(?:^|\D)8ml(?:\b|$)/.test(f)) baseP = cat.decant8 || cat.decant;
    else if (/(?:^|\D)10ml(?:\b|$)/.test(f)) baseP = cat.decant;
    else if (/(?:^|\D)15ml(?:\b|$)/.test(f)) baseP = cat.flacon15 || 750;
    else if (/(?:^|\D)30ml(?:\b|$)/.test(f)) baseP = cat.flacon30 || 1450;
    else if (f.includes('decant')) baseP = cat.decant;
    else baseP = cat.flacon50 || cat.bottle;
    return baseP ? roundBlend(baseP) : null;
  }

  // Authoritative pricing for all 2,078 catalog items (NCU-*, NAT-*, NEX-*)
  if (catalogService) {
    const prod = catalogService.getProductById(lookupId);
    if (prod) {
      const f = String(format || '').toLowerCase();
      // Decants
      if (f.includes('decant') || f.includes('atomizer') || f.includes('sample')) {
        let baseP = null;
        if (f.includes('5ml') && prod.decantPrices?.['5ml']) baseP = prod.decantPrices['5ml'];
        else if (f.includes('10ml') && prod.decantPrices?.['10ml']) baseP = prod.decantPrices['10ml'];
        else if (f.includes('6ml') && prod.sellPrices?.['6ml']) baseP = prod.sellPrices['6ml'];
        else baseP = prod.decantPrices?.['10ml'] || prod.decantPrices?.['5ml'] || prod.sellPrices?.['6ml'] || prod.startingPrice;
        return baseP ? roundBlend(baseP) : null;
      }
      // Expressions / Atelier multi-size flacons
      if (prod.range === 'expressions' || prod.range === 'atelier') {
        let baseP = null;
        if (f.includes('6ml') && prod.sellPrices?.['6ml']) baseP = prod.sellPrices['6ml'];
        else if (f.includes('30ml') && prod.sellPrices?.['30ml']) baseP = prod.sellPrices['30ml'];
        else if (f.includes('50ml') && prod.sellPrices?.['50ml']) baseP = prod.sellPrices['50ml'];
        else if (f.includes('100ml') && prod.sellPrices?.['100ml']) baseP = prod.sellPrices['100ml'];
        else baseP = prod.sellPrices?.['50ml'] || prod.startingPrice;
        return baseP ? roundBlend(baseP) : null;
      }
      // Curated authentic bottles & variants
      if (prod.range === 'curated') {
        let baseP = prod.sellPriceBdt;
        if (Array.isArray(prod.variants) && prod.variants.length > 1) {
          if (f.includes('tester')) {
            const tv = prod.variants.find(v => /tester/i.test(v.edition));
            if (tv && tv.price) baseP = tv.price;
          } else if (f.includes('miniature') || f.includes('dab')) {
            const mv = prod.variants.find(v => /miniature/i.test(v.edition));
            if (mv && mv.price) baseP = mv.price;
          } else if (f.includes('set') || f.includes('box')) {
            const sv = prod.variants.find(v => /set/i.test(v.edition));
            if (sv && sv.price) baseP = sv.price;
          }
        }
        return baseP ? roundBlend(baseP) : null;
      }
      const fallbackP = prod.startingPrice || prod.sellPriceBdt || null;
      return fallbackP ? roundBlend(fallbackP) : null;
    }
  }

  return null;
}

function getAuthoritativeBlendPrice(oilIds, format, sizeMl) {
  if (!Array.isArray(oilIds) || oilIds.length === 0 || oilIds.length > 3) {
    const err = new Error('Custom blends require between 1 and 3 oil SKUs');
    err.statusCode = 400;
    throw err;
  }
  const uniqueIds = [];
  for (const raw of oilIds) {
    const clean = String(raw || '').trim().replace(/-blend$/i, '');
    if (!clean) {
      const err = new Error('Blend oil ID cannot be empty');
      err.statusCode = 400;
      throw err;
    }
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
  for (const oid of uniqueIds) {
    const p = getAuthoritativePrice(oid, effectiveFormat);
    if (p === null || !Number.isFinite(p) || p <= 0) {
      const err = new Error(`Unknown or unpriced blend oil SKU: ${oid}`);
      err.statusCode = 400;
      throw err;
    }
    prices.push(p);
  }

  const sum = prices.reduce((s, n) => s + n, 0);
  const avgSell = Math.round(sum / prices.length);
  return Math.round((avgSell + 250) / 50) * 50;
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
  const currentDb = loadDb();
  const adminUser = currentDb.users.find(u => u.id === adminUserId);
  if (!adminUser || adminUser.role !== 'admin') {
    throw new Error('Unauthorized: Administrative access required to manage coupons');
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
  const value = Number(payload.value);
  if (!Number.isFinite(value) || value <= 0 || (type === 'percent' && value > 90)) {
    throw new Error(type === 'percent' ? 'Percentage value must be between 1 and 90' : 'Fixed discount value must be greater than 0');
  }
  const minOrder = Math.max(0, Math.round(Number(payload.minOrder ?? payload.minSubtotal) || 0));
  const hasExplicitMax = payload.maxDiscount !== undefined && payload.maxDiscount !== null && String(payload.maxDiscount).trim() !== '';
  const maxDiscount = hasExplicitMax
    ? Math.max(0, Math.round(Number(payload.maxDiscount) || 0))
    : (type === 'fixed' ? value : 0);
  const active = payload.active !== undefined ? Boolean(payload.active) : true;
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
  saveDb();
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
  saveDb();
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
  if (!city || typeof city !== 'string') return requestedZone || 'inside_dhaka';
  const val = city.toLowerCase().trim();
  if (!val) return requestedZone || 'inside_dhaka';

  // 1. Authoritative check for Outside Dhaka districts
  for (const dist of OUTSIDE_DHAKA_DISTRICTS) {
    if (val.includes(dist)) return 'outside_dhaka';
  }

  // 2. Authoritative check for Dhaka Metropolitan areas
  for (const dhaka of DHAKA_METRO_AREAS) {
    if (val.includes(dhaka)) return 'inside_dhaka';
  }

  return requestedZone || 'inside_dhaka';
}

function calculateDeliveryCost(zone, subtotal) {
  if (subtotal >= 5000) return 0;
  return zone === 'outside_dhaka' ? 150 : 80;
}

function createOrder(userId, orderPayload) {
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

  if (!items || items.length === 0) {
    throw new Error('Scent bag is empty. Please select a fragrance to proceed.');
  }

  if (!customerName || !phone || !address || !city) {
    throw new Error('Recipient details (name, phone, address, city) are required');
  }

  const cleanPaymentMethod = ['cod', 'bkash', 'nagad'].includes(String(paymentMethod || '').toLowerCase())
    ? String(paymentMethod).toLowerCase()
    : 'cod';

  let validatedPaymentDetails = null;
  if (cleanPaymentMethod === 'bkash' || cleanPaymentMethod === 'nagad') {
    const rawSenderPhone = String(rawPaymentDetails?.senderPhone || orderPayload.senderPhone || '').trim();
    const strippedSenderPhone = rawSenderPhone.replace(/[\s\-()]/g, '');
    const trxId = String(rawPaymentDetails?.trxId || orderPayload.trxId || '').trim().toUpperCase();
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
  let legacyComboUnits = 0;
  const pendingDeductions = [];
  const validatedItems = [];

  function queueStockDeduction(skuId, neededQty, displayLabel) {
    const allocatedSoFar = pendingDeductions
      .filter(d => d.fragId === skuId)
      .reduce((s, d) => s + d.qty, 0);
    const currentStock = currentDb.stock[skuId] !== undefined ? currentDb.stock[skuId] : 20;
    if (currentStock - allocatedSoFar < neededQty) {
      const err = new Error(`Insufficient stock for fragrance ${displayLabel || skuId}. Available: ${Math.max(0, currentStock - allocatedSoFar)}`);
      err.statusCode = 400;
      throw err;
    }
    pendingDeductions.push({ fragId: skuId, qty: neededQty });
  }

  function resolveBundleComponent(cid, mode) {
    const cleanCid = String(cid || '').trim();
    if (!cleanCid || /-blend$/i.test(cleanCid)) return null;
    if (!isValidCatalogProductId(cleanCid)) return null;
    const dbProdOverride = (currentDb.products || []).find(pr => pr && pr.status !== 'archived' && (pr.id === cleanCid || pr.sku === cleanCid));
    if (dbProdOverride) {
      const p = getAuthoritativePrice(cleanCid, mode === 'duo' ? '50ml Flacon' : '10ml Travel Decant');
      if (p && p > 0) return { id: cleanCid, price: p, name: dbProdOverride.name || CATALOG_PRICES[cleanCid]?.name || cleanCid };
    }
    if (CATALOG_PRICES[cleanCid]) {
      const p = mode === 'duo'
        ? (CATALOG_PRICES[cleanCid].flacon50 || CATALOG_PRICES[cleanCid].bottle)
        : CATALOG_PRICES[cleanCid].decant;
      return (p && p > 0) ? { id: cleanCid, price: p, name: CATALOG_PRICES[cleanCid].name } : null;
    }
    const p = getAuthoritativePrice(cleanCid, mode === 'duo' ? '50ml Flacon' : '10ml Travel Decant');
    if (p === null || !Number.isFinite(p) || p <= 0) return null;
    const meta = catalogService ? catalogService.getProductById(cleanCid) : null;
    return { id: cleanCid, price: p, name: meta?.name || cleanCid };
  }

  for (const item of items) {
    const qty = Math.max(1, parseInt(item.qty, 10) || 1);
    const fragId = String(item.id || '').trim();
    if (!fragId) {
      const err = new Error('Each order item must specify a valid fragrance SKU ID');
      err.statusCode = 400;
      throw err;
    }
    const fmtStr = String(item.format || '');
    const isDuoBundle = fragId.startsWith('COMBO-DUO') || item.comboType === 'duo' || (item.isCombo && /2x\s*50ml/i.test(fmtStr));
    const isTrioBundle = fragId.startsWith('COMBO-TRIO') || item.comboType === 'trio' || (item.isCombo && /3x\s*10ml/i.test(fmtStr));
    const isCustomBlend = !isDuoBundle && !isTrioBundle && (
      /-blend$/i.test(fragId) || (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0)
    );

    let unitPrice = 0;
    let resolvedBlendOilIds = null;
    if (isDuoBundle) {
      const cIds = Array.isArray(item.comboIds) ? item.comboIds.map(id => String(id || '').trim()).filter(Boolean) : [];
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
      unitPrice = c0.price + c1.price;
      queueStockDeduction(c0.id, qty, c0.name);
      queueStockDeduction(c1.id, qty, c1.name);
      bundleDiscounts += 400 * qty;
    } else if (isTrioBundle) {
      const cIds = Array.isArray(item.comboIds) ? item.comboIds.map(id => String(id || '').trim()).filter(Boolean) : [];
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
      unitPrice = comps[0].price + comps[1].price + comps[2].price;
      for (const comp of comps) {
        queueStockDeduction(comp.id, qty, comp.name);
      }
      bundleDiscounts += Math.max(0, unitPrice - 1250) * qty;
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
        const clean = String(raw || '').trim().replace(/-blend$/i, '');
        if (!clean) {
          const err = new Error('Invalid blend oil SKU ID');
          err.statusCode = 400;
          throw err;
        }
        if (!oilIds.includes(clean)) oilIds.push(clean);
      }
      if (oilIds.length === 0 || oilIds.length > 3) {
        const err = new Error('Custom blends support 1 to 3 unique atelier oils');
        err.statusCode = 400;
        throw err;
      }
      unitPrice = getAuthoritativeBlendPrice(oilIds, item.format, item.sizeMl);
      resolvedBlendOilIds = oilIds;
      for (const oid of oilIds) {
        const oilMeta = catalogService ? catalogService.getProductById(oid) : null;
        queueStockDeduction(oid, qty, oilMeta?.name || CATALOG_PRICES[oid]?.name || oid);
      }
    } else {
      const authPrice = getAuthoritativePrice(fragId, item.format);
      if (authPrice === null || !Number.isFinite(authPrice) || authPrice <= 0) {
        const err = new Error(`Unknown or unpriced fragrance SKU: ${fragId}`);
        err.statusCode = 400;
        throw err;
      }
      unitPrice = authPrice;
      queueStockDeduction(fragId, qty, item.name || fragId);
      if (item.isCombo) {
        legacyComboUnits += qty;
      }
    }

    rawSubtotal += unitPrice * qty;
    const prodMeta = catalogService ? catalogService.getProductById(fragId.replace(/-blend$/i, '')) : null;
    validatedItems.push({
      id: fragId,
      name: item.name || (CATALOG_PRICES[fragId]?.name) || prodMeta?.name || 'Nefertum Fragrance',
      range: item.range || prodMeta?.range || 'curated',
      format: item.format || 'Full Flacon (50ml)',
      sizeMl: item.sizeMl || parseInt(item.format) || (prodMeta?.bottleSizeMl || 50),
      concentration: item.concentration || prodMeta?.concentration || 'Extrait de Parfum',
      price: unitPrice,
      qty,
      isCombo: !!(item.isCombo || isDuoBundle || isTrioBundle),
      ...(resolvedBlendOilIds ? { blendOilIds: resolvedBlendOilIds } : {}),
      ...(Array.isArray(item.comboIds) ? { comboIds: item.comboIds } : {}),
      ...(item.comboType ? { comboType: item.comboType } : {})
    });
  }

  // Authoritative server-side discount calculation: Duet (-৳400), Triptych (৳1,250 bundle), and legacy combo pairs
  const legacyPairDiscount = legacyComboUnits >= 2 ? Math.floor(legacyComboUnits / 2) * 400 : 0;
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
  for (const d of pendingDeductions) {
    const cur = currentDb.stock[d.fragId] !== undefined ? currentDb.stock[d.fragId] : 20;
    currentDb.stock[d.fragId] = cur - d.qty;
  }

  const totalDiscount = applicableDiscounts + couponDiscount;
  const authoritativeZone = resolveDeliveryZone(city, zone);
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
    customerName: customerName.trim(),
    phone: phone.trim(),
    address: address.trim(),
    city: city.trim(),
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
  saveDb();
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

  if (nextStatus === 'cancelled' && !order.stockRestored) {
    if (!currentDb.stock || typeof currentDb.stock !== 'object') {
      currentDb.stock = {};
    }
    for (const item of (order.items || [])) {
      const qty = Math.max(1, parseInt(item.qty, 10) || 1);
      if (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0) {
        for (const oid of item.blendOilIds) {
          const cleanOid = String(oid || '').trim().replace(/-blend$/i, '');
          if (cleanOid) {
            const cur = currentDb.stock[cleanOid] !== undefined ? Number(currentDb.stock[cleanOid]) : 20;
            currentDb.stock[cleanOid] = (Number.isFinite(cur) ? cur : 20) + qty;
          }
        }
      } else if (Array.isArray(item.comboIds) && item.comboIds.length > 0) {
        for (const cid of item.comboIds) {
          const cleanCid = String(cid || '').trim();
          if (cleanCid) {
            const cur = currentDb.stock[cleanCid] !== undefined ? Number(currentDb.stock[cleanCid]) : 20;
            currentDb.stock[cleanCid] = (Number.isFinite(cur) ? cur : 20) + qty;
          }
        }
      } else {
        const cleanId = String(item.id || '').trim().replace(/-blend$/i, '');
        if (cleanId) {
          const cur = currentDb.stock[cleanId] !== undefined ? Number(currentDb.stock[cleanId]) : 20;
          currentDb.stock[cleanId] = (Number.isFinite(cur) ? cur : 20) + qty;
        }
      }
    }
    order.stockRestored = true;
    order.stockRestoredAt = new Date().toISOString();
  }

  order.status = nextStatus;
  order.updatedAt = new Date().toISOString();
  saveDb();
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

  const text = (message || '').trim();
  if (!text) {
    throw new Error('Message content cannot be empty');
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
  saveDb();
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

function addChatMessage({ customerId, orderId = null, senderId, senderName, senderRole, message }) {
  const text = (message || '').trim();
  if (!text) {
    throw new Error('Message content cannot be empty');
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
  saveDb();
  return chatMessage;
}

function getConciergeThreads(requestingRole) {
  if (!['worker', 'admin'].includes(requestingRole)) {
    throw new Error('Unauthorized: Staff access required');
  }

  const currentDb = loadDb();
  const threadsMap = new Map();

  function ensureThread(custUser, fallbackId) {
    const cId = custUser ? custUser.id : fallbackId;
    if (!threadsMap.has(cId)) {
      const city = custUser?.addresses?.insideDhaka?.city || custUser?.addresses?.outsideDhaka?.city || 'Dhaka';
      threadsMap.set(cId, {
        customerId: cId,
        customerName: custUser?.name || 'Valued Patron',
        customerEmail: custUser?.email || '',
        customerCity: city,
        customerPhone: custUser?.phone || '',
        latestMessage: '',
        latestTimestamp: '',
        unreadCount: 0,
        messages: []
      });
    }
    return threadsMap.get(cId);
  }

  // Associate all chat messages
  for (const c of currentDb.chats) {
    let cId = c.customerId;
    if (!cId && c.orderId) {
      const order = currentDb.orders.find(o => o.orderId === c.orderId || o.id === c.orderId);
      if (order && order.userId && order.userId !== 'guest') cId = order.userId;
    }
    if (!cId && c.senderRole === 'customer') {
      cId = c.userId || c.senderId;
    }
    if (!cId) continue;

    const user = currentDb.users.find(u => u.id === cId);
    const thread = ensureThread(user, cId);
    thread.messages.push(c);
  }

  const result = [];
  for (const thread of threadsMap.values()) {
    if (thread.messages.length === 0) continue;
    thread.messages.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    const latest = thread.messages[thread.messages.length - 1];
    thread.latestMessage = latest.message;
    thread.latestTimestamp = latest.timestamp;

    // Accurate unread count: count customer messages sent after the latest staff reply
    let unread = 0;
    for (let i = thread.messages.length - 1; i >= 0; i--) {
      if (thread.messages[i].senderRole === 'customer') {
        unread++;
      } else {
        break; // Reached staff reply
      }
    }
    thread.unreadCount = unread;
    result.push(thread);
  }

  result.sort((a, b) => {
    if (!a.latestTimestamp && !b.latestTimestamp) return 0;
    if (!a.latestTimestamp) return 1;
    if (!b.latestTimestamp) return -1;
    return new Date(b.latestTimestamp) - new Date(a.latestTimestamp);
  });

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
  const num = Number(qty);
  if (!Number.isFinite(num) || num < 0) {
    const err = new Error('Stock quantity must be a non-negative finite number');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  if (!currentDb.stock) currentDb.stock = {};
  currentDb.stock[cleanId] = Math.round(num);
  saveDb();
  return currentDb.stock[cleanId];
}

// Patron Reviews & 5-Star Histogram Engine
function getProductReviews(productId) {
  const currentDb = loadDb();
  const pid = String(productId || '').trim();
  const list = (currentDb.reviews || [])
    .filter(r => r.productId === pid)
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const ratingBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of list) {
    const stars = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
    ratingBreakdown[stars] = (ratingBreakdown[stars] || 0) + 1;
    sum += stars;
  }
  const totalReviews = list.length;
  const averageRating = totalReviews > 0 ? Number((sum / totalReviews).toFixed(1)) : 0;
  const publicReviews = list.map(({ userId: _uid, ...pub }) => pub);

  return {
    productId: pid,
    averageRating,
    totalReviews,
    totalCount: totalReviews,
    ratingBreakdown,
    distribution: ratingBreakdown,
    reviews: publicReviews
  };
}

let ALL_CATALOG_IDS = null;
function isValidCatalogProductId(pid) {
  const raw = String(pid || '').trim();
  if (!raw) return false;
  const cleanPid = raw.replace(/-blend$/i, '');
  if (!cleanPid) return false;
  const currentDb = loadDb();
  const dbProd = (currentDb.products || []).find(
    p => p && (p.id === cleanPid || p.sku === cleanPid)
  );
  if (dbProd) {
    return dbProd.status !== 'archived';
  }
  if (CATALOG_PRICES[cleanPid]) return true;
  if (catalogService && catalogService.getProductById(cleanPid)) return true;
  if (!ALL_CATALOG_IDS) {
    try {
      const p = path.join(__dirname, 'assets', 'publicCatalog.json');
      if (fs.existsSync(p)) {
        const rawJson = JSON.parse(fs.readFileSync(p, 'utf8'));
        const allItems = [...(rawJson.atelier || []), ...(rawJson.expressions || []), ...(rawJson.curated || [])];
        ALL_CATALOG_IDS = new Set(allItems.map(i => i.id));
      } else {
        ALL_CATALOG_IDS = new Set();
      }
    } catch (_) {
      ALL_CATALOG_IDS = new Set();
    }
  }
  return ALL_CATALOG_IDS.has(cleanPid);
}

function addProductReview({ productId, userId = 'guest', authorName = '', customerName = '', phone = '', city = '', format = '', formatPurchased = '', rating, title = '', comment = '', body = '' }) {
  const currentDb = loadDb();
  const pid = String(productId || '').trim();
  if (!isValidCatalogProductId(pid)) {
    const err = new Error('Unknown fragrance product ID');
    err.statusCode = 400;
    throw err;
  }
  const cleanPid = pid.replace(/-blend$/i, '');
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    throw new Error('Rating must be an integer between 1 and 5');
  }
  const cleanComment = String(comment || body || '').trim();
  if (cleanComment.length < 3) {
    throw new Error('Please share a brief review (at least 3 characters)');
  }
  const cleanAuthor = String(authorName || customerName || '').trim().slice(0, 80) || 'Atelier Patron';
  const cleanTitle = String(title || '').trim().slice(0, 120);
  const cleanFormat = String(format || formatPurchased || '').trim().slice(0, 60);
  const cleanCity = String(city || 'Dhaka').trim().slice(0, 60);
  const normPhone = normalizeBdPhone(phone);
  const orderMatchesProduct = (order) => (order.items || []).some(i => {
    const itemId = String(i.id || '').trim();
    const itemBaseId = itemId.replace(/-blend$/i, '');
    if (itemId === pid || itemBaseId === cleanPid) return true;
    if (Array.isArray(i.blendOilIds) && i.blendOilIds.some(oid => String(oid || '').trim().replace(/-blend$/i, '') === cleanPid)) {
      return true;
    }
    return false;
  });
  const verifiedPurchase = Boolean(
    (userId && userId !== 'guest' && (currentDb.orders || []).some(o => o.userId === userId && orderMatchesProduct(o))) ||
    (normPhone.length >= 8 && (currentDb.orders || []).some(o => normalizeBdPhone(o.phone) === normPhone && orderMatchesProduct(o)))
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
  saveDb();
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
  saveDb();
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
  const cleanEmail = String(rawEmail || '').trim().toLowerCase();
  if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@<>"'`\\]+@[^\s@<>"'`\\]+\.[^\s@<>"'`\\]{2,}$/.test(cleanEmail)) {
    const err = new Error('Please enter a valid email address');
    err.statusCode = 400;
    throw err;
  }
  if (payload && typeof payload === 'object' && payload.consent === false) {
    const err = new Error('Subscription consent is required');
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(currentDb.newsletter)) currentDb.newsletter = [];
  const existing = currentDb.newsletter.find(n => String(n.email || '').toLowerCase() === cleanEmail);
  if (existing) {
    return { alreadySubscribed: true, subscriber: existing };
  }

  const nowIso = new Date().toISOString();
  const cleanSource = String((payload && payload.source) || 'footer')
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
  saveDb();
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
  saveDb();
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
  const cleanStatus = String(status || '').trim().toLowerCase();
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
  saveDb();
  return comm;
}

// ============================================================================
// Admin Products, Stock, Customers, Analytics, Settings & Staff (M3)
// ============================================================================
function stripProductInternalCosts(prod, actorRole) {
  if (!prod || actorRole === 'admin') return prod;
  const { costs: _c, costStorePriceBdt: _cs, costRegularPriceBdt: _cr, costPerMlBdt: _cpm, ...safe } = prod;
  return safe;
}

function getCatalogProductOverride(id, canonicalId = null) {
  const keys = [String(id || '').trim(), String(canonicalId || '').trim()].filter(Boolean);
  if (keys.length === 0) return null;
  const currentDb = loadDb();
  return (currentDb.products || []).find(
    p => p && keys.some(k => p.id === k || p.sku === k)
  ) || null;
}

function getCustomProductById(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;
  const currentDb = loadDb();
  const found = (currentDb.products || []).find(
    p => p && (p.id === cleanId || p.sku === cleanId)
  );
  if (found && found.status === 'archived') return null;

  const entry = CATALOG_PRICES[cleanId];
  let base = null;
  if (entry) {
    const isCuratedVault = cleanId.startsWith('V');
    base = {
      id: cleanId,
      sku: cleanId,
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
  if (base && found && Number.isFinite(Number(found.sellPriceBdt)) && Number(found.sellPriceBdt) > 0) {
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
      } else if (Array.isArray(item.comboIds) && item.comboIds.length > 0) {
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

function listAdminProducts(actorRole) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Staff access required');
    err.statusCode = 403;
    throw err;
  }
  const currentDb = loadDb();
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
    prodMap.set(override.id, stripProductInternalCosts({
      ...existing,
      ...override,
      sku: override.sku || existing.sku || override.id
    }, actorRole));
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
  return results;
}

function createAdminProduct(actorRole, payload = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to create products');
    err.statusCode = 403;
    throw err;
  }
  const currentDb = loadDb();
  const id = String(payload.id || payload.sku || '').trim();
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
  const rawPrice = Number(payload.sellPriceBdt ?? payload.price ?? payload.startingPrice);
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
    const err = new Error('A positive sellPriceBdt is required');
    err.statusCode = 400;
    throw err;
  }
  const existsActive = Boolean(CATALOG_PRICES[id]) ||
    Boolean(catalogService && catalogService.getProductById(id)) ||
    (currentDb.products || []).some(p => p && p.status !== 'archived' && (p.id === id || p.sku === id));
  if (existsActive) {
    const err = new Error(`Product SKU '${id}' already exists`);
    err.statusCode = 400;
    throw err;
  }

  let stockVal = 20;
  if (payload.stock !== undefined && payload.stock !== null && String(payload.stock).trim() !== '') {
    const s = Number(payload.stock);
    if (!Number.isFinite(s) || s < 0) {
      const err = new Error('Stock must be a non-negative finite number');
      err.statusCode = 400;
      throw err;
    }
    stockVal = Math.round(s);
  }
  const reorderAt = (payload.reorderAt !== undefined && payload.reorderAt !== null && String(payload.reorderAt).trim() !== '')
    ? Math.max(0, Math.round(Number(payload.reorderAt) || 0))
    : 5;
  const rawRange = String(payload.range || 'curated').trim().toLowerCase();
  const range = ['curated', 'expressions', 'atelier'].includes(rawRange) ? rawRange : 'curated';
  const nowIso = new Date().toISOString();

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
    startingPrice: (Number.isFinite(Number(payload.startingPrice)) && Number(payload.startingPrice) > 0)
      ? Math.round(Number(payload.startingPrice))
      : Math.round(rawPrice),
    ...(payload.sellPrices && typeof payload.sellPrices === 'object' ? { sellPrices: payload.sellPrices } : {}),
    ...(payload.decantPrices && typeof payload.decantPrices === 'object' ? { decantPrices: payload.decantPrices } : {}),
    reorderAt,
    status: 'active',
    description: String(payload.description || '').trim().slice(0, 500),
    createdAt: nowIso,
    updatedAt: nowIso
  };

  if (!Array.isArray(currentDb.products)) currentDb.products = [];
  currentDb.products = currentDb.products.filter(p => p && p.id !== id && p.sku !== id);
  currentDb.products.push(record);
  if (!currentDb.stock) currentDb.stock = {};
  currentDb.stock[id] = stockVal;
  saveDb();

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
  const cleanId = String(productId || '').trim();
  if (!cleanId) {
    const err = new Error('Product ID is required');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const existingOverride = (currentDb.products || []).find(p => p && (p.id === cleanId || p.sku === cleanId));
  const baseCatalog = catalogService ? catalogService.getProductById(cleanId) : null;
  const basePriceEntry = CATALOG_PRICES[cleanId] || null;
  if (!existingOverride && !baseCatalog && !basePriceEntry) {
    const err = new Error(`Product '${cleanId}' not found`);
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

  const patch = {};
  if (payload.name !== undefined) {
    const nm = String(payload.name || '').trim().slice(0, 140);
    if (!nm) {
      const err = new Error('Product name cannot be empty');
      err.statusCode = 400;
      throw err;
    }
    patch.name = nm;
  }
  if (payload.brand !== undefined) patch.brand = String(payload.brand || '').trim().slice(0, 100);
  if (payload.category !== undefined) patch.category = String(payload.category || '').trim().slice(0, 60);
  if (payload.range !== undefined) {
    const r = String(payload.range || '').trim().toLowerCase();
    if (['curated', 'expressions', 'atelier'].includes(r)) patch.range = r;
  }
  if (payload.concentration !== undefined) patch.concentration = String(payload.concentration || '').trim().slice(0, 80);
  if (payload.size !== undefined) patch.size = String(payload.size || '').trim().slice(0, 40);
  if (payload.description !== undefined) patch.description = String(payload.description || '').trim().slice(0, 500);
  if (payload.sellPriceBdt !== undefined || payload.price !== undefined) {
    const pVal = Number(payload.sellPriceBdt ?? payload.price);
    if (!Number.isFinite(pVal) || pVal <= 0) {
      const err = new Error('Price must be a positive finite number');
      err.statusCode = 400;
      throw err;
    }
    patch.sellPriceBdt = Math.round(pVal);
    if (payload.startingPrice === undefined) patch.startingPrice = Math.round(pVal);
  }
  if (payload.startingPrice !== undefined) {
    const sp = Number(payload.startingPrice);
    if (!Number.isFinite(sp) || sp <= 0) {
      const err = new Error('startingPrice must be a positive finite number');
      err.statusCode = 400;
      throw err;
    }
    patch.startingPrice = Math.round(sp);
  }
  if (payload.sellPrices && typeof payload.sellPrices === 'object') patch.sellPrices = payload.sellPrices;
  if (payload.decantPrices && typeof payload.decantPrices === 'object') patch.decantPrices = payload.decantPrices;
  if (payload.reorderAt !== undefined) {
    const ra = Number(payload.reorderAt);
    if (!Number.isFinite(ra) || ra < 0) {
      const err = new Error('reorderAt must be a non-negative finite number');
      err.statusCode = 400;
      throw err;
    }
    patch.reorderAt = Math.round(ra);
  }
  if (payload.status !== undefined && ['active', 'draft', 'archived'].includes(String(payload.status))) {
    patch.status = String(payload.status);
  }

  let nextStock = currentDb.stock && currentDb.stock[cleanId] !== undefined ? Number(currentDb.stock[cleanId]) : 20;
  if (payload.stock !== undefined && payload.stock !== null && String(payload.stock).trim() !== '') {
    const s = Number(payload.stock);
    if (!Number.isFinite(s) || s < 0) {
      const err = new Error('Stock must be a non-negative finite number');
      err.statusCode = 400;
      throw err;
    }
    nextStock = Math.round(s);
    if (!currentDb.stock) currentDb.stock = {};
    currentDb.stock[cleanId] = nextStock;
  } else if (payload.delta !== undefined && payload.delta !== null && String(payload.delta).trim() !== '') {
    const d = Number(payload.delta);
    if (!Number.isFinite(d) || nextStock + d < 0) {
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
    status: 'active'
  };
  const updated = {
    ...baseObj,
    ...patch,
    id: cleanId,
    sku: cleanId,
    updatedAt: new Date().toISOString()
  };

  if (!Array.isArray(currentDb.products)) currentDb.products = [];
  const idx = currentDb.products.findIndex(p => p && (p.id === cleanId || p.sku === cleanId));
  if (idx >= 0) currentDb.products[idx] = updated;
  else currentDb.products.push(updated);

  saveDb();
  return stripProductInternalCosts({ ...updated, stock: nextStock }, actorRole);
}

function updateProductStock(actorRole, skuId, payload = {}) {
  if (!['worker', 'admin'].includes(actorRole)) {
    const err = new Error('Unauthorized: Staff access required');
    err.statusCode = 403;
    throw err;
  }
  const cleanId = String(skuId || '').trim();
  if (!cleanId) {
    const err = new Error('SKU ID is required');
    err.statusCode = 400;
    throw err;
  }
  const hasStock = payload && Object.prototype.hasOwnProperty.call(payload, 'stock') &&
    payload.stock !== undefined && payload.stock !== null && String(payload.stock).trim() !== '';
  const hasDelta = payload && Object.prototype.hasOwnProperty.call(payload, 'delta') &&
    payload.delta !== undefined && payload.delta !== null && String(payload.delta).trim() !== '';
  if (!hasStock && !hasDelta) {
    const err = new Error('Provide numeric stock or delta');
    err.statusCode = 400;
    throw err;
  }

  const currentDb = loadDb();
  if (!currentDb.stock) currentDb.stock = {};
  if (!isValidCatalogProductId(cleanId) && currentDb.stock[cleanId] === undefined) {
    const err = new Error(`Unknown product SKU: ${cleanId}`);
    err.statusCode = 404;
    throw err;
  }

  let nextQty;
  if (hasStock) {
    const n = Number(payload.stock);
    if (!Number.isFinite(n) || n < 0) {
      const err = new Error('Stock must be a non-negative finite number');
      err.statusCode = 400;
      throw err;
    }
    nextQty = Math.round(n);
  } else {
    const d = Number(payload.delta);
    if (!Number.isFinite(d)) {
      const err = new Error('Delta must be a finite number');
      err.statusCode = 400;
      throw err;
    }
    const cur = currentDb.stock[cleanId] !== undefined ? Number(currentDb.stock[cleanId]) : 20;
    nextQty = Math.round((Number.isFinite(cur) ? cur : 20) + d);
    if (nextQty < 0) {
      const err = new Error(`Resulting stock for ${cleanId} cannot be negative`);
      err.statusCode = 400;
      throw err;
    }
  }

  currentDb.stock[cleanId] = nextQty;
  saveDb();
  return { id: cleanId, stock: nextQty };
}

function archiveAdminProduct(actorRole, productId) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to archive products');
    err.statusCode = 403;
    throw err;
  }
  const cleanId = String(productId || '').trim();
  if (!cleanId) {
    const err = new Error('Product ID is required');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  const existingOverride = (currentDb.products || []).find(p => p && (p.id === cleanId || p.sku === cleanId));
  const baseCatalog = catalogService ? catalogService.getProductById(cleanId) : null;
  const basePriceEntry = CATALOG_PRICES[cleanId] || null;
  if (!existingOverride && !baseCatalog && !basePriceEntry) {
    const err = new Error(`Product '${cleanId}' not found`);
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
  saveDb();
  return archivedRecord;
}

function getCustomers(actorRole) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to view customers');
    err.statusCode = 403;
    throw err;
  }
  const currentDb = loadDb();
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

  for (const [metaId, meta] of Object.entries(currentDb.customerMeta || {})) {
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

    const rec = upsertRecord(targetKey, {
      id: byKey.get(targetKey)?.id || (ord.userId && ord.userId !== 'guest' ? ord.userId : `guest_${normPh || ord.orderId}`),
      name: byKey.get(targetKey)?.name || ord.customerName || 'Guest Patron',
      email: byKey.get(targetKey)?.email || ordEmail,
      phone: byKey.get(targetKey)?.phone || ord.phone || '',
      city: byKey.get(targetKey)?.city || ord.city || '',
      source: byKey.get(targetKey)?.source || 'guest_order',
      createdAt: byKey.get(targetKey)?.createdAt || ord.placedAt || null
    });

    rec.ordersCount += 1;
    if (normalizeOrderStatus(ord.status) !== 'cancelled') {
      rec.totalSpent += Number(ord.finalTotal) || 0;
    }
    const ordTs = ord.placedAt || ord.createdAt || null;
    if (ordTs && (!rec.lastOrderAt || new Date(ordTs) > new Date(rec.lastOrderAt))) {
      rec.lastOrderAt = ordTs;
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    const tb = new Date(b.lastOrderAt || b.createdAt || 0).getTime() || 0;
    const ta = new Date(a.lastOrderAt || a.createdAt || 0).getTime() || 0;
    return tb - ta;
  });
}

function createCustomer(actorRole, payload = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to create customers');
    err.statusCode = 403;
    throw err;
  }
  const name = String(payload.name || '').trim().slice(0, 120);
  const email = String(payload.email || '').trim().toLowerCase().slice(0, 160);
  const phone = String(payload.phone || '').trim().slice(0, 30);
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
  const existing = getCustomers(actorRole).find(c => (email && c.email === email));
  const id = existing?.id || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map(t => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 12)
    : [];

  currentDb.customerMeta[id] = {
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
  saveDb();
  return getCustomers(actorRole).find(c => c.id === id) || currentDb.customerMeta[id];
}

function updateCustomer(actorRole, customerId, payload = {}) {
  if (actorRole !== 'admin') {
    const err = new Error('Unauthorized: Administrative access required to update customers');
    err.statusCode = 403;
    throw err;
  }
  const cleanId = String(customerId || '').trim();
  if (!cleanId) {
    const err = new Error('Customer ID is required');
    err.statusCode = 400;
    throw err;
  }
  const currentDb = loadDb();
  if (!currentDb.customerMeta || typeof currentDb.customerMeta !== 'object') currentDb.customerMeta = {};
  const existing = getCustomers(actorRole).find(c => c.id === cleanId || (c.email && c.email === cleanId.toLowerCase()));
  if (!existing && !currentDb.customerMeta[cleanId]) {
    const err = new Error('Customer not found');
    err.statusCode = 404;
    throw err;
  }

  const targetId = existing?.id || cleanId;
  const prevMeta = currentDb.customerMeta[targetId] || {};
  const nextMeta = {
    ...prevMeta,
    id: targetId,
    ...(payload.name !== undefined ? { name: String(payload.name || '').trim().slice(0, 120) } : (existing?.name ? { name: existing.name } : {})),
    ...(payload.email !== undefined ? { email: String(payload.email || '').trim().toLowerCase().slice(0, 160) } : (existing?.email ? { email: existing.email } : {})),
    ...(payload.phone !== undefined ? { phone: String(payload.phone || '').trim().slice(0, 30) } : (existing?.phone ? { phone: existing.phone } : {})),
    ...(payload.city !== undefined ? { city: String(payload.city || '').trim().slice(0, 80) } : (existing?.city ? { city: existing.city } : {})),
    ...(payload.notes !== undefined ? { notes: String(payload.notes || '').trim().slice(0, 1000) } : {}),
    ...(Array.isArray(payload.tags) ? { tags: payload.tags.map(t => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 12) } : {}),
    updatedAt: new Date().toISOString()
  };

  currentDb.customerMeta[targetId] = nextMeta;
  saveDb();
  return getCustomers(actorRole).find(c => c.id === targetId) || nextMeta;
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

  return {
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
      next[k] = String(payload[k] || '').trim().slice(0, maxLen) || base[k];
    }
  }
  for (const numKey of ['deliveryDhaka', 'deliveryOutside', 'freeDeliveryThreshold']) {
    if (payload[numKey] !== undefined) {
      const n = Number(payload[numKey]);
      if (Number.isFinite(n) && n >= 0) next[numKey] = Math.round(n);
    }
  }
  for (const boolKey of ['notifyNewOrder', 'notifyLowStock', 'notifyCommission']) {
    if (payload[boolKey] !== undefined) {
      next[boolKey] = Boolean(payload[boolKey]);
    }
  }

  currentDb.settings = next;
  saveDb();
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
      const now = Date.now();
      let changed = false;
      for (const [token, session] of Object.entries(db.sessions)) {
        if (session.expiresAt < now) {
          delete db.sessions[token];
          changed = true;
        }
      }
      if (changed) saveDb();
    } catch (e) {}
  }, 60 * 60 * 1000); // Hourly
  if (sessionCleanupTimer.unref) sessionCleanupTimer.unref();
}

module.exports = {
  loadDb,
  saveDb,
  hashPassword,
  registerUser,
  authenticateUser,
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
  calculateDeliveryCost,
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

