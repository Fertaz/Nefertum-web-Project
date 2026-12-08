export const SKU_FIXTURES = {
  'NAT-234': {
    id: 'NAT-234',
    name: 'Apple Musk',
    brand: 'Nefertum Atelier',
    range: 'atelier',
    startingPrice: 200,
    sellPrices: { '6ml': 200, '30ml': 550, '50ml': 750, '100ml': 1300 }
  },
  'NAT-235': {
    id: 'NAT-235',
    name: 'Banana Musk',
    brand: 'Nefertum Atelier',
    range: 'atelier',
    startingPrice: 200,
    sellPrices: { '6ml': 200, '30ml': 550, '50ml': 750, '100ml': 1300 }
  },
  'NAT-236': {
    id: 'NAT-236',
    name: 'Black Oud',
    brand: 'Nefertum Atelier',
    range: 'atelier',
    startingPrice: 600,
    sellPrices: { '6ml': 600, '30ml': 1500, '50ml': 2400, '100ml': 4500 }
  },
  'NEX-001': {
    id: 'NEX-001',
    name: 'Attar Al Kaba',
    brand: 'Abdul Samad Al Qurashi',
    range: 'expressions',
    startingPrice: 250,
    sellPrices: { '6ml': 250, '30ml': 600, '50ml': 900, '100ml': 1550 }
  },
  'NCU-0001': {
    id: 'NCU-0001',
    name: '9 Pm Rebel For Man',
    brand: 'Afnan',
    range: 'curated',
    startingPrice: 400,
    sellPriceBdt: 5100,
    decantPrices: { '5ml': 400, '10ml': 750 },
    variants: [
      { id: 'NCU-0001', edition: 'Full Presentation', size: '100ML', price: 5100, hasDecants: true }
    ]
  },
  'NCU-0004': {
    id: 'NCU-0004',
    name: '9am For Women',
    brand: 'Afnan',
    range: 'curated',
    startingPrice: 350,
    sellPriceBdt: 3600,
    decantPrices: { '5ml': 350, '10ml': 600 },
    variants: [
      { id: 'NCU-0004', edition: 'Tester Bottle', size: '100ML', price: 3600, hasDecants: true },
      { id: 'NCU-0005', edition: 'Full Presentation', size: '100ML', price: 3050, hasDecants: true }
    ]
  },
  A1: {
    id: 'A1',
    name: 'Lotus Sacré',
    range: 'atelier',
    bottle: 2450,
    flacon50: 2450,
    flacon30: 1450,
    flacon15: 750,
    decant: 480,
    decant8: 390,
    decant5: 270,
    sample: 180
  },
  A2: {
    id: 'A2',
    name: 'Smoked Agarwood 1984',
    range: 'atelier',
    bottle: 2850,
    flacon50: 2850,
    flacon30: 1650,
    flacon15: 850,
    decant: 540,
    decant8: 440,
    decant5: 310,
    sample: 200
  },
  A3: {
    id: 'A3',
    name: 'Nile Iris & Cashmere',
    range: 'atelier',
    bottle: 2350,
    flacon50: 2350,
    flacon30: 1450,
    flacon15: 750,
    decant: 450,
    decant8: 370,
    decant5: 250,
    sample: 170
  },
  V5: {
    id: 'V5',
    name: 'Dior Sauvage Elixir',
    range: 'curated',
    bottle: 24500,
    flacon50: 24500,
    flacon30: 12500,
    flacon15: 5800,
    decant: 1350,
    decant8: 1100,
    decant5: 760,
    sample: 390
  }
};

export const DEMO_ACCOUNTS = {
  admin: {
    id: 'usr_admin_1',
    name: 'Atelier Administrator',
    email: 'admin@nefertum.com.bd',
    password: 'Admin@2026',
    phone: '01711000001',
    role: 'admin'
  },
  worker: {
    id: 'usr_worker_1',
    name: 'Atelier Operations Specialist',
    email: 'worker@nefertum.com.bd',
    password: 'Worker@2026',
    phone: '01711000002',
    role: 'worker'
  },
  customer: {
    id: 'usr_cust_1',
    name: 'Navid Chowdhury',
    email: 'customer@nefertum.com.bd',
    password: 'Customer@2026',
    phone: '01712345678',
    role: 'customer'
  }
};

export const VALID_BD_PHONES = [
  '01712345678',
  '+880 1712-345678',
  '8801812345678',
  '01912-876543',
  '01611223344',
  '01511223344'
];

export const INVALID_BD_PHONES = [
  '',
  '12345',
  '00000000000',
  '01212345678',
  '0171234567',
  '017123456789',
  '+14155552671',
  'abcdefghijk'
];

export const BD_PHONES = {
  valid: VALID_BD_PHONES,
  invalid: INVALID_BD_PHONES
};

export const MERCHANT_WALLETS = {
  bkash: '01712-345678',
  nagad: '01912-876543'
};

export const PAYMENT_FIXTURES = {
  valid: {
    cod: {
      paymentMethod: 'cod'
    },
    bkash: {
      paymentMethod: 'bkash',
      paymentDetails: {
        trxId: 'bk98ab12',
        senderPhone: '01712-345678'
      },
      expectedNormalizedTrxId: 'BK98AB12'
    },
    nagad: {
      paymentMethod: 'nagad',
      paymentDetails: {
        trxId: 'ng-778899',
        senderPhone: '+880 1912-876543'
      },
      expectedNormalizedTrxId: 'NG-778899'
    }
  },
  invalid: {
    bkashMissingDetails: {
      paymentMethod: 'bkash'
    },
    bkashMissingTrxId: {
      paymentMethod: 'bkash',
      paymentDetails: { senderPhone: '01712345678' }
    },
    bkashMissingSenderPhone: {
      paymentMethod: 'bkash',
      paymentDetails: { trxId: 'BK98AB12' }
    },
    bkashShortTrxId: {
      paymentMethod: 'bkash',
      paymentDetails: { trxId: 'ab12', senderPhone: '01712345678' }
    },
    bkashBadCharsTrxId: {
      paymentMethod: 'bkash',
      paymentDetails: { trxId: 'bad!trx#1', senderPhone: '01712345678' }
    },
    bkashLongTrxId: {
      paymentMethod: 'bkash',
      paymentDetails: { trxId: 'A'.repeat(25), senderPhone: '01712345678' }
    },
    nagadBadPhone: {
      paymentMethod: 'nagad',
      paymentDetails: { trxId: 'NG778899', senderPhone: '12345' }
    }
  }
};

export const XSS_VECTORS = [
  '<img src=x onerror=alert(1)>',
  '<script>alert(1)</script>',
  '"><svg onload=alert(1)>',
  "javascript:alert('xss')"
];

export const CSRF_VECTORS = [
  { name: 'cross-origin Origin header', headers: { Origin: 'https://evil.example' } },
  { name: 'cross-origin Referer header', headers: { Referer: 'https://evil.example/attack' } },
  { name: 'Sec-Fetch-Site cross-site', headers: { 'Sec-Fetch-Site': 'cross-site' } }
];

export const PATH_TRAVERSAL_VECTORS = [
  '/assets/%2e%2e/db.js',
  '/assets/..%2fserver.js',
  '/%c0%af',
  '/assets/foo%00.js'
];

export const SECURITY_VECTORS = {
  xss: XSS_VECTORS,
  csrf: CSRF_VECTORS,
  pathTraversal: PATH_TRAVERSAL_VECTORS
};

export const CANONICAL_ORDER_STATUSES = [
  'pending',
  'paid',
  'packed',
  'shipped',
  'delivered',
  'cancelled'
];

export const LEGACY_STATUS_ALIASES = {
  confirmed: 'paid',
  macerating: 'paid',
  dispatched: 'shipped',
  refunded: 'cancelled',
  closed: 'cancelled'
};

export const EXPECTED_STATIC_ALLOWED = [
  '/',
  '/index.html',
  '/admin',
  '/admin.html',
  '/dashboard',
  '/favicon.ico',
  '/assets/editorial.js',
  '/assets/editorial.css',
  '/assets/explore.js',
  '/assets/explore.css',
  '/assets/sheets-manager.js',
  '/assets/publicCatalog.json',
  '/src/assets/images/nefertum_hero_sanctuary_1795070136056.jpg'
];

export const EXPECTED_STATIC_BLOCKED = [
  '/db.js',
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/firebase-applet-config.json',
  '/firebase-blueprint.json',
  '/metadata.json',
  '/firestore.rules',
  '/firestore.rules.test.ts',
  '/eslint.config.mjs',
  '/tsconfig.json',
  '/src/catalogService.js',
  '/src/firebase/client.ts',
  '/src/data/pricingConfig.js',
  '/data/db.json',
  '/docs/README.md',
  '/README.md',
  '/AUDIT_REMEDIATION_REPORT.md',
  '/security_spec.md',
  '/test.js',
  '/assets/editorial.js.map',
  '/assets/editorial-logic.test.mjs',
  '/assets/secret.json'
];

export const SHEETS_MOCK_SCRIPT = `(() => {
  const SHEET_HEADERS = [
    'SKU / ID', 'Perfume Name', 'Brand / House', 'Inspired By', 'Range',
    'Gender', 'Concentration', '6ml (BDT)', '30ml (BDT)', '50ml (BDT)',
    '100ml (BDT)', 'Bottle Price (BDT)', 'Main Accords', 'Top Notes',
    'Heart Notes', 'Base Notes', 'Description'
  ];

  class WorkspaceApiError extends Error {
    constructor(message, status, details) {
      super(message);
      this.name = 'WorkspaceApiError';
      this.status = status;
      this.isAuthError = status === 401 || status === 403;
      this.details = details || null;
    }
  }

  const defaultSpreadsheets = {
    'mock_sheet_nefertum_2026': {
      spreadsheetId: 'mock_sheet_nefertum_2026',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/mock_sheet_nefertum_2026/edit',
      title: 'NEFERTUM Curated Sync 2026',
      modifiedTime: '2026-03-01T10:00:00.000Z',
      tabs: {
        'Curated Launch': [
          ['SKU / ID', 'Perfume Name', 'Brand / House', 'Inspired By', 'Range', 'Gender', '6ml (BDT)', '30ml (BDT)', '50ml (BDT)', '100ml (BDT)', 'Main Accords', 'Description'],
          ['NAT-M01', 'Nile Blue Lotus Reserve', 'Nefertum Atelier', '', 'Atelier', 'Unisex', '280', '750', '1150', '2050', 'Floral, Aquatic, Amber', 'Cold-macerated lotus extrait'],
          ['NEX-M02', 'Dhaka Velvet Oud', 'Nefertum Expressions', 'Tom Ford Oud Wood', 'Expressions', 'Unisex', '320', '850', '1250', '2200', 'Oud, Woody, Warm Spicy', 'Hand-blended Dhaka atelier edition'],
          ['NCU-M03', 'Royal Saffron Elixir', 'Maison Test', '', 'Curated', 'Men', '', '', '', '6400', 'Amber, Sweet, Woody', 'Full presentation sealed flacon']
        ],
        'Reserve Vault': [
          ['SKU / ID', 'Perfume Name', 'Brand / House', 'Range', 'Gender', '6ml (BDT)', '50ml (BDT)', 'Main Accords'],
          ['NAT-M04', 'Papyrus & Myrrh', 'Nefertum Atelier', 'Atelier', 'Unisex', '260', '1050', 'Woody, Smoky, Amber']
        ]
      }
    },
    'mock_sheet_archive_2025': {
      spreadsheetId: 'mock_sheet_archive_2025',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/mock_sheet_archive_2025/edit',
      title: 'Dhaka Seasonal Archive',
      modifiedTime: '2026-02-15T09:00:00.000Z',
      tabs: {
        'Winter Selection': [
          ['SKU / ID', 'Perfume Name', 'Brand / House', 'Range', 'Gender', '6ml (BDT)', '50ml (BDT)', 'Main Accords'],
          ['NAT-W01', 'Sylhet Smoked Agar', 'Nefertum Atelier', 'Atelier', 'Unisex', '450', '1850', 'Oud, Smoky, Woody']
        ]
      }
    }
  };

  let accessToken = null;
  let currentPatron = null;
  const store = JSON.parse(JSON.stringify(defaultSpreadsheets));
  const control = {
    nextErrorStatus: null,
    calls: { listDrive: 0, getMeta: 0, readTab: 0, appendRow: 0, createSheet: 0, overwriteTab: 0 },
    reset() {
      accessToken = null;
      currentPatron = null;
      control.nextErrorStatus = null;
      Object.keys(control.calls).forEach(k => { control.calls[k] = 0; });
    },
    setToken(tok, patron) {
      accessToken = tok || 'mock-google-oauth-token';
      currentPatron = patron || { uid: 'mock_uid_1', email: 'sheets.patron@nefertum.com.bd', displayName: 'Sheets Patron', name: 'Sheets Patron', role: 'customer', emailVerified: true };
    },
    seedCustomTab(id, tabTitle, rows) {
      if (!store[id]) {
        store[id] = { spreadsheetId: id, spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/' + id, title: id, modifiedTime: new Date().toISOString(), tabs: {} };
      }
      store[id].tabs[tabTitle] = rows;
    }
  };
  window.__SHEETS_MOCK_CONTROL__ = control;

  function maybeThrowAuth(token) {
    if (control.nextErrorStatus) {
      const code = control.nextErrorStatus;
      control.nextErrorStatus = null;
      throw new WorkspaceApiError('Mock Google API error ' + code, code);
    }
    if (!token) {
      throw new WorkspaceApiError('Google Sheets session expired. Please sign in with Google again.', 401);
    }
  }

  function extractSpreadsheetId(input) {
    const trimmed = String(input || '').trim();
    if (!trimmed) return null;
    const m = trimmed.match(/\\/spreadsheets\\/d\\/([a-zA-Z0-9-_]{10,})/);
    if (m && m[1]) return m[1];
    if (/^[a-zA-Z0-9-_]{10,120}$/.test(trimmed)) return trimmed;
    return null;
  }

  function quoteSheetTab(tabName) {
    const clean = String(tabName || '').trim();
    return clean ? "'" + clean.replace(/'/g, "''") + "'" : "'Sheet'";
  }

  function parsePriceValue(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
    const cleaned = String(raw).replace(/৳|bdt|tk\\.?|taka|usd|\\$|,/gi, '').trim();
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  }

  function normalizeRangeValue(raw, inspired) {
    const v = String(raw || '').toLowerCase();
    if (v.includes('expression') || v.includes('inspired') || String(inspired || '').trim()) return 'expressions';
    if (v.includes('curated') || v.includes('authentic') || v.includes('niche')) return 'curated';
    return 'atelier';
  }

  function parseSheetRowsToCatalog(rows, opts) {
    if (!Array.isArray(rows) || rows.length < 2) {
      return { items: [], detectedColumns: {}, skippedRows: 0, headers: rows && rows[0] ? rows[0] : [] };
    }
    const headers = rows[0].map(h => String(h || '').trim());
    const findCol = patterns => headers.findIndex(h => patterns.some(p => p.test(h.toLowerCase())));
    const col = {
      id: findCol([/^sku/, /^id$/, /sku\\s*\\/\\s*id/]),
      name: findCol([/perfume\\s*name/, /^name$/, /fragrance/]),
      brand: findCol([/brand/, /house/]),
      inspiredBy: findCol([/inspired/]),
      range: findCol([/^range$/, /collection/]),
      gender: findCol([/gender/]),
      concentration: findCol([/concentration/]),
      p6: findCol([/6\\s*ml/]),
      p30: findCol([/30\\s*ml/]),
      p50: findCol([/50\\s*ml/]),
      p100: findCol([/100\\s*ml/]),
      bottle: findCol([/bottle\\s*price/, /^price/]),
      accords: findCol([/accord/]),
      desc: findCol([/desc/])
    };
    const detectedColumns = {};
    Object.entries(col).forEach(([k, idx]) => { if (idx >= 0) detectedColumns[k] = headers[idx]; });
    const items = [];
    let skippedRows = 0;

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const name = col.name >= 0 ? String(row[col.name] || '').trim() : '';
      if (!name) { skippedRows++; continue; }
      const inspiredBy = col.inspiredBy >= 0 ? String(row[col.inspiredBy] || '').trim() : '';
      const range = normalizeRangeValue(col.range >= 0 ? row[col.range] : '', inspiredBy);
      const id = (col.id >= 0 && String(row[col.id] || '').trim()) || ('NSH-' + String(items.length + 1).padStart(3, '0'));
      const brand = (col.brand >= 0 && String(row[col.brand] || '').trim()) || 'Nefertum Atelier';
      const gender = (col.gender >= 0 && String(row[col.gender] || '').trim()) || 'Unisex';
      const p6 = col.p6 >= 0 ? parsePriceValue(row[col.p6]) : null;
      const p30 = col.p30 >= 0 ? parsePriceValue(row[col.p30]) : null;
      const p50 = col.p50 >= 0 ? parsePriceValue(row[col.p50]) : null;
      const p100 = col.p100 >= 0 ? parsePriceValue(row[col.p100]) : null;
      const pBottle = col.bottle >= 0 ? parsePriceValue(row[col.bottle]) : null;
      const sellPrices = {};
      if (p6) sellPrices['6ml'] = p6;
      if (p30) sellPrices['30ml'] = p30;
      if (p50) sellPrices['50ml'] = p50;
      if (p100) sellPrices['100ml'] = p100;
      const numericPrices = Object.values(sellPrices).concat(pBottle ? [pBottle] : []);
      const startingPrice = numericPrices.length ? Math.min.apply(null, numericPrices) : 500;
      const rawAccords = col.accords >= 0 ? String(row[col.accords] || '') : 'Woody, Amber';
      const accordList = rawAccords.split(',').map(s => s.trim()).filter(Boolean);
      const accords = (accordList.length ? accordList : ['Woody']).map((a, idx) => ({
        name: a, weight: Math.max(40, 100 - idx * 15), color: '#5c4033', textColor: '#ffffff'
      }));
      const family = accords[0] ? accords[0].name : 'Woody';
      const rangeLabel = range === 'expressions' ? 'Expressions (Inspired)' : range === 'curated' ? 'Curated (Authentic)' : 'Atelier (Custom)';

      items.push({
        id,
        sl: items.length + 1,
        name,
        rawName: name,
        brand,
        inspiredBy,
        range,
        rangeLabel,
        isInspired: range === 'expressions',
        inspiredType: range === 'expressions' ? 'bd_inspired' : 'none',
        originRegion: 'Dhaka',
        originTier: range,
        gender,
        concentration: (col.concentration >= 0 && String(row[col.concentration] || '').trim()) || 'Extrait de Parfum (30%)',
        family,
        sellPrices: range === 'curated' ? {} : sellPrices,
        sellPriceBdt: range === 'curated' ? (pBottle || p100 || startingPrice) : null,
        startingPrice,
        decantPrices: range === 'curated' ? { '5ml': Math.round(startingPrice * 0.1), '10ml': Math.round(startingPrice * 0.18) } : null,
        bottleSizeMl: 100,
        image: '/src/assets/images/nefertum_hero_sanctuary_1795070136056.jpg',
        description: (col.desc >= 0 && String(row[col.desc] || '').trim()) || ((opts && opts.sheetTitle) || 'Google Sheets entry'),
        source: 'google_sheets',
        stats: {
          brand,
          perfumeName: name,
          accords,
          pyramid: { top: 'Bergamot', heart: 'Lotus', base: 'Agarwood' },
          metrics: { longevity: { rating: 'Long Lasting', score: 82 }, sillage: { rating: 'Moderate', score: 75 }, season: 'All Season', dayNight: 'Evening', rating: 4.8, reviewsCount: 1 }
        }
      });
    }
    return { items, detectedColumns, skippedRows, headers };
  }

  function buildSinglePerfumeRow(draft) {
    const d = draft || {};
    return [
      d.id || ('NSH-' + Math.floor(100 + Math.random() * 899)),
      d.name || '',
      d.brand || 'Nefertum Atelier',
      d.inspiredBy || '',
      d.range || 'atelier',
      d.gender || 'Unisex',
      d.concentration || 'Extrait de Parfum (30%)',
      String(d.price6ml || ''),
      String(d.price30ml || ''),
      String(d.price50ml || ''),
      String(d.price100ml || ''),
      String(d.bottlePrice || ''),
      d.accords || 'Woody, Amber',
      d.topNotes || '',
      d.heartNotes || '',
      d.baseNotes || '',
      d.description || ''
    ];
  }

  function serializeCatalogToSheetRows(items) {
    const rows = [SHEET_HEADERS.slice()];
    (items || []).forEach(it => {
      rows.push([
        it.id || '',
        it.name || '',
        it.brand || '',
        it.inspiredBy || '',
        it.range || 'atelier',
        it.gender || 'Unisex',
        it.concentration || '',
        String(it.sellPrices?.['6ml'] || ''),
        String(it.sellPrices?.['30ml'] || ''),
        String(it.sellPrices?.['50ml'] || ''),
        String(it.sellPrices?.['100ml'] || ''),
        String(it.sellPriceBdt || ''),
        (it.stats?.accords || []).map(a => a.name).join(', '),
        it.stats?.pyramid?.top || '',
        it.stats?.pyramid?.heart || '',
        it.stats?.pyramid?.base || '',
        it.description || ''
      ]);
    });
    return rows;
  }

  const sheetsMock = {
    WORKSPACE_SCOPES: ['https://www.googleapis.com/auth/drive.readonly', 'https://www.googleapis.com/auth/spreadsheets'],
    SHEET_HEADERS,
    WorkspaceApiError,
    getAccessToken: () => accessToken,
    hasWorkspaceAccess: () => Boolean(accessToken),
    clearAccessToken: () => {
      accessToken = null;
      window.dispatchEvent(new CustomEvent('nefertum:firebase-auth', { detail: { user: currentPatron, ready: true, hasWorkspaceAccess: false } }));
    },
    extractSpreadsheetId,
    quoteSheetTab,
    parsePriceValue,
    normalizeRangeValue,
    parseSheetRowsToCatalog,
    serializeCatalogToSheetRows,
    buildSinglePerfumeRow,
    async listDriveSpreadsheets(token, searchTerm = '') {
      control.calls.listDrive++;
      maybeThrowAuth(token);
      const q = String(searchTerm || '').trim().toLowerCase();
      return Object.values(store)
        .filter(s => !q || s.title.toLowerCase().includes(q))
        .map(s => ({ id: s.spreadsheetId, name: s.title, modifiedTime: s.modifiedTime, webViewLink: s.spreadsheetUrl }));
    },
    async getSpreadsheetMetadata(token, spreadsheetId) {
      control.calls.getMeta++;
      maybeThrowAuth(token);
      const doc = store[spreadsheetId];
      if (!doc) throw new WorkspaceApiError('Spreadsheet not found: ' + spreadsheetId, 404);
      return {
        spreadsheetId: doc.spreadsheetId,
        spreadsheetUrl: doc.spreadsheetUrl,
        title: doc.title,
        sheets: Object.keys(doc.tabs).map((title, idx) => ({
          sheetId: idx + 1,
          title,
          index: idx,
          rowCount: doc.tabs[title].length,
          columnCount: 17
        }))
      };
    },
    async readSheetTabValues(token, spreadsheetId, tabTitle) {
      control.calls.readTab++;
      maybeThrowAuth(token);
      const doc = store[spreadsheetId];
      if (!doc || !doc.tabs[tabTitle]) throw new WorkspaceApiError('Tab not found', 404);
      return JSON.parse(JSON.stringify(doc.tabs[tabTitle]));
    },
    async createPerfumeSpreadsheet(token, title, tabTitle, rows) {
      control.calls.createSheet++;
      maybeThrowAuth(token);
      const id = 'mock_created_' + Date.now();
      const tTitle = String(title || 'NEFERTUM Perfume List').trim();
      const wTab = String(tabTitle || 'Perfume List').trim();
      store[id] = {
        spreadsheetId: id,
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/' + id + '/edit',
        title: tTitle,
        modifiedTime: new Date().toISOString(),
        tabs: { [wTab]: JSON.parse(JSON.stringify(rows || [SHEET_HEADERS])) }
      };
      return { spreadsheetId: id, spreadsheetUrl: store[id].spreadsheetUrl, title: tTitle, tabTitle: wTab, updatedRows: (rows || []).length };
    },
    async overwriteSheetTabValues(token, spreadsheetId, tabTitle, rows) {
      control.calls.overwriteTab++;
      maybeThrowAuth(token);
      const doc = store[spreadsheetId];
      if (!doc) throw new WorkspaceApiError('Spreadsheet not found', 404);
      doc.tabs[tabTitle] = JSON.parse(JSON.stringify(rows || []));
      return { updatedRows: doc.tabs[tabTitle].length };
    },
    async appendPerfumeRow(token, spreadsheetId, tabTitle, rowValues) {
      control.calls.appendRow++;
      maybeThrowAuth(token);
      const doc = store[spreadsheetId];
      if (!doc || !doc.tabs[tabTitle]) throw new WorkspaceApiError('Tab not found', 404);
      doc.tabs[tabTitle].push(rowValues.slice());
      return { updatedRows: 1 };
    }
  };

  function patchFirebaseObj(target) {
    const base = target && typeof target === 'object' ? target : {};
    base.getCurrentPatron = () => currentPatron;
    base.getAccessToken = () => accessToken;
    base.hasWorkspaceAccess = () => Boolean(accessToken);
    base.clearAccessToken = sheetsMock.clearAccessToken;
    base.signInWithGoogle = async () => {
      control.setToken('mock-google-oauth-token');
      window.dispatchEvent(new CustomEvent('nefertum:firebase-auth', { detail: { user: currentPatron, ready: true, hasWorkspaceAccess: true } }));
      return { user: currentPatron, accessToken };
    };
    base.signOutPatron = async () => {
      accessToken = null;
      currentPatron = null;
      window.dispatchEvent(new CustomEvent('nefertum:firebase-auth', { detail: { user: null, ready: true, hasWorkspaceAccess: false } }));
    };
    base.sheets = sheetsMock;
    return base;
  }

  let internalFirebase = patchFirebaseObj({});
  Object.defineProperty(window, 'NefertumFirebase', {
    configurable: true,
    enumerable: true,
    get() {
      return internalFirebase;
    },
    set(nextVal) {
      internalFirebase = patchFirebaseObj(nextVal);
    }
  });
})();`;
