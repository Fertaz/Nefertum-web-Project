const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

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
  users: [
    {
      id: 'usr_admin_1',
      name: 'Atelier Administrator',
      email: 'admin@nefertum.com.bd',
      phone: '01711000001',
      salt: 'c4ca4238a0b923820dcc509a6f75849b',
      passwordHash: hashPassword('Admin@2026', 'c4ca4238a0b923820dcc509a6f75849b'),
      role: 'admin',
      addresses: [],
      createdAt: new Date('2026-01-01').toISOString()
    },
    {
      id: 'usr_worker_1',
      name: 'Atelier Operations Specialist',
      email: 'worker@nefertum.com.bd',
      phone: '01711000002',
      salt: 'c81e728d9d4c2f636f067f89cc14862c',
      passwordHash: hashPassword('Worker@2026', 'c81e728d9d4c2f636f067f89cc14862c'),
      role: 'worker',
      addresses: [],
      createdAt: new Date('2026-01-02').toISOString()
    },
    {
      id: 'usr_cust_1',
      name: 'Navid Chowdhury',
      email: 'customer@nefertum.com.bd',
      phone: '01712345678',
      salt: 'eccbc87e4b5ce2fe28308fd9f2a7baf3',
      passwordHash: hashPassword('Customer@2026', 'eccbc87e4b5ce2fe28308fd9f2a7baf3'),
      role: 'customer',
      addresses: {
        insideDhaka: { city: 'Gulshan 2, Dhaka', detail: 'House 14, Road 45, Apt 5B' },
        outsideDhaka: { city: 'Nasirabad, Chittagong', detail: 'Villa 8, O.R. Nizam Road' }
      },
      createdAt: new Date('2026-01-03').toISOString()
    }
  ],
  orders: [],
  chats: [],
  sessions: {},
  stock: {
    // 25 structured fragrances with stock counters
    'A1': 25, 'A2': 18, 'A3': 12, 'A4': 30, 'A5': 22, 'A6': 15,
    'B1': 10, 'B2': 14, 'B3': 8,  'B4': 16, 'B5': 9,  'B6': 20,
    'C1': 12, 'C2': 15, 'C3': 10, 'C4': 8,  'C5': 14, 'C6': 11,
    'F1': 20, 'F2': 25, 'F3': 16, 'F4': 18, 'F5': 14, 'F6': 22,
    'S1': 30
  }
};

let db = null;

function loadDb() {
  if (db) return db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf8');
      db = JSON.parse(content);
      // Ensure seed users exist
      for (const defUser of DEFAULT_DB.users) {
        if (!db.users.some(u => u.email.toLowerCase() === defUser.email.toLowerCase())) {
          db.users.push(defUser);
        }
      }
      if (!db.stock) {
        db.stock = { ...DEFAULT_DB.stock };
      } else {
        for (const k of Object.keys(DEFAULT_DB.stock)) {
          if (db.stock[k] === undefined || db.stock[k] < 5) {
            db.stock[k] = DEFAULT_DB.stock[k];
          }
        }
      }
      if (!db.chats) db.chats = [];
      if (!db.orders) db.orders = [];
      if (!db.sessions) db.sessions = {};
      // Evict expired sessions on load
      const now = Date.now();
      for (const token of Object.keys(db.sessions)) {
        if (db.sessions[token].expiresAt < now) {
          delete db.sessions[token];
        }
      }
    } else {
      db = JSON.parse(JSON.stringify(DEFAULT_DB));
      saveDb();
    }
  } catch (err) {
    console.error('Failed to load DB, falling back to in-memory default:', err);
    db = JSON.parse(JSON.stringify(DEFAULT_DB));
  }
  return db;
}

function saveDb() {
  if (!db) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    // Atomic disk write: write to temp file then rename to avoid partial writes or corruption
    const payload = JSON.stringify(db);
    fs.writeFileSync(DB_TEMP_FILE, payload, 'utf8');
    fs.renameSync(DB_TEMP_FILE, DB_FILE);
  } catch (err) {
    console.error('Failed to save DB file:', err);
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
    throw new Error('Unauthorized: Administrative access required to modify roles');
  }

  if (!['customer', 'worker'].includes(newRole)) {
    throw new Error('Invalid role: Can only assign worker or customer roles');
  }

  const target = currentDb.users.find(u => u.id === targetUserId);
  if (!target) {
    throw new Error('Target user not found');
  }

  // Prevent demoting the primary admin
  if (target.role === 'admin') {
    const adminCount = currentDb.users.filter(u => u.role === 'admin').length;
    if (adminCount <= 1) {
      throw new Error('Cannot change role: At least one administrator must remain');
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

function updateUserProfile(userId, { name, phone, addresses }) {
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

  saveDb();
  return sanitizeUser(user);
}

// Authoritative Fragrance Catalog Pricing for Server-Side Price Revalidation
const CATALOG_PRICES = {
  A1: { name: 'Lotus Sacré', bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, sample: 180 },
  A2: { name: 'Smoked Agarwood 1984', bottle: 2850, flacon50: 2850, flacon30: 1650, flacon15: 850, decant: 540, sample: 200 },
  A3: { name: 'Nile Iris & Cashmere', bottle: 2350, flacon50: 2350, flacon30: 1450, flacon15: 750, decant: 450, sample: 170 },
  A4: { name: 'Nefertum Sovereign', bottle: 3200, flacon50: 3200, flacon30: 1850, flacon15: 950, decant: 620, sample: 220 },
  B1: { name: 'Lotus Sacré First Press', bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, sample: 180 },
  B4: { name: 'Sylhet Agarwood Noir', bottle: 2950, flacon50: 2950, flacon30: 1650, flacon15: 850, decant: 580, sample: 220 },
  B5: { name: 'Royal Blue Lotus Extrait', bottle: 2650, flacon50: 2650, flacon30: 1550, flacon15: 800, decant: 520, sample: 190 },
  F1: { name: 'Lotus Sacré No. 1', bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, sample: 180 },
  F2: { name: 'Smoked Agarwood 1984', bottle: 2850, flacon50: 2850, flacon30: 1650, flacon15: 850, decant: 540, sample: 200 },
  A5: { name: 'Rose of Thebes Custom Extrait', bottle: 4500, flacon50: 4500, flacon30: 2600, flacon15: 1250, decant: 850, sample: 320 },
  B2: { name: 'Gulshan Private Formulation', bottle: 4800, flacon50: 4800, flacon30: 2800, flacon15: 1350, decant: 950, sample: 350 },
  B6: { name: 'Dhaka Monsoon Petrichor', bottle: 3800, flacon50: 3800, flacon30: 2200, flacon15: 1100, decant: 720, sample: 280 },
  C1: { name: 'Atelier Blue Lotus Reserve', bottle: 4200, flacon50: 4200, flacon30: 2400, flacon15: 1200, decant: 820, sample: 300 },
  C2: { name: 'Vintage 1984 Barrel Oud', bottle: 5600, flacon50: 5600, flacon30: 3200, flacon15: 1600, decant: 1100, sample: 420 },
  C3: { name: 'Sovereign Royal Attar', bottle: 5200, flacon50: 5200, flacon30: 3000, flacon15: 1500, decant: 1200, sample: 450 },
  F3: { name: 'Rose of Thebes Custom Extrait', bottle: 4500, flacon50: 4500, flacon30: 2600, flacon15: 1250, decant: 850, sample: 320 },
  A6: { name: 'Hacivat Sovereign Extrait', bottle: 18200, flacon50: 18200, flacon30: 9500, flacon15: 4500, decant: 950, sample: 350 },
  A7: { name: 'Baccarat Rouge 540 Extrait', bottle: 38500, flacon50: 38500, flacon30: 19500, flacon15: 8500, decant: 1450, sample: 450 },
  A8: { name: 'Interlude Black Iris', bottle: 26500, flacon50: 26500, flacon30: 14000, flacon15: 6500, decant: 1200, sample: 400 },
  B3: { name: 'Xerjoff Naxos 1861', bottle: 24500, flacon50: 24500, flacon30: 13000, flacon15: 6000, decant: 1100, sample: 380 },
  D1: { name: 'Creed Aventus Sovereign', bottle: 34000, flacon50: 34000, flacon30: 18000, flacon15: 8000, decant: 1400, sample: 450 },
  D2: { name: 'Roja Parfums Elysium', bottle: 36000, flacon50: 36000, flacon30: 19000, flacon15: 8500, decant: 1500, sample: 480 },
  F4: { name: 'MFK Baccarat Rouge 540', bottle: 38500, flacon50: 38500, flacon30: 19500, flacon15: 8500, decant: 1450, sample: 450 },
  F5: { name: 'Creed Aventus Sovereign', bottle: 34000, flacon50: 34000, flacon30: 18000, flacon15: 8000, decant: 1400, sample: 450 },
  F6: { name: 'Nishane Hacivat Extrait', bottle: 18200, flacon50: 18200, flacon30: 9500, flacon15: 4500, decant: 950, sample: 350 }
};

function getAuthoritativePrice(fragId, format) {
  const cat = CATALOG_PRICES[fragId];
  if (!cat) return null;
  const f = (format || '').toLowerCase();
  if (f.includes('15ml')) return cat.flacon15 || 750;
  if (f.includes('30ml')) return cat.flacon30 || 1450;
  if (f.includes('decant') || f.includes('10ml')) return cat.decant;
  if (f.includes('sample') || f.includes('2ml') || f.includes('discovery') || f.includes('vial')) return cat.sample;
  return cat.flacon50 || cat.bottle;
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
    items = [],
    notes = '',
    discount = 0
  } = orderPayload;

  if (!items || items.length === 0) {
    throw new Error('Scent bag is empty. Please select a fragrance to proceed.');
  }

  if (!customerName || !phone || !address || !city) {
    throw new Error('Recipient details (name, phone, address, city) are required');
  }

  // Validate stock and compute item totals with authoritative price revalidation
  let rawSubtotal = 0;
  const validatedItems = [];

  for (const item of items) {
    const qty = Math.max(1, parseInt(item.qty, 10) || 1);
    const fragId = item.id || 'A1';
    const authPrice = getAuthoritativePrice(fragId, item.format);

    // Revalidate price against authoritative catalog (enforce catalog price if tampered)
    let unitPrice = authPrice !== null ? authPrice : Math.max(0, parseInt(item.price, 10) || 0);

    // If item is not a combo bundle and client sent mismatched price, enforce authoritative catalog price
    if (authPrice !== null && !item.isCombo) {
      unitPrice = authPrice;
    }

    // Check stock
    const currentStock = currentDb.stock[fragId] !== undefined ? currentDb.stock[fragId] : 20;
    if (currentStock < qty) {
      throw new Error(`Insufficient stock for fragrance ${item.name || fragId}. Available: ${currentStock}`);
    }

    // Deduct stock
    currentDb.stock[fragId] = currentStock - qty;

    rawSubtotal += unitPrice * qty;
    validatedItems.push({
      id: fragId,
      name: item.name || (CATALOG_PRICES[fragId]?.name) || 'Nefertum Fragrance',
      format: item.format || 'Full Flacon (50ml)',
      concentration: item.concentration || 'Extrait de Parfum',
      price: unitPrice,
      qty,
      isCombo: !!item.isCombo
    });
  }

  // Authoritative server-side discount calculation: verified combo pairs receive ৳400 discount
  let applicableDiscounts = 0;
  const comboCount = validatedItems.filter(i => i.isCombo).reduce((acc, i) => acc + i.qty, 0);
  if (comboCount >= 2) {
    applicableDiscounts = Math.min(rawSubtotal, Math.floor(comboCount / 2) * 400);
  }

  const authoritativeZone = resolveDeliveryZone(city, zone);
  const subtotal = Math.max(0, rawSubtotal - applicableDiscounts);
  const deliveryCost = calculateDeliveryCost(authoritativeZone, subtotal);
  const finalTotal = subtotal + deliveryCost;
  const orderId = `NF-DHAKA-${Math.floor(100000 + Math.random() * 900000)}`;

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
    subtotal,
    discount: applicableDiscounts,
    finalTotal,
    paymentMethod,
    items: validatedItems,
    notes: (notes || '').trim(),
    status: paymentMethod === 'cod' ? 'pending' : 'paid',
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

function updateOrderStatus(orderId, status, actorRole) {
  if (!['worker', 'admin'].includes(actorRole)) {
    throw new Error('Unauthorized: Only staff and administrators can update order status');
  }
  const validStatuses = ['pending', 'paid', 'packed', 'shipped'];
  if (!validStatuses.includes(status)) {
    throw new Error(`Invalid status: Must be one of ${validStatuses.join(', ')}`);
  }

  const currentDb = loadDb();
  const order = currentDb.orders.find(o => o.orderId === orderId || o.id === orderId);
  if (!order) throw new Error('Order not found');

  order.status = status;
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
  getOrderChat,
  addOrderChatMessage,
  getCustomerChat,
  addChatMessage,
  getConciergeThreads,
  getAllChats,
  getStock,
  calculateDeliveryCost,
  resolveDeliveryZone,
  DHAKA_METRO_AREAS,
  OUTSIDE_DHAKA_DISTRICTS,
  CATALOG_PRICES,
  getAuthoritativePrice
};
