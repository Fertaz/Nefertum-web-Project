import { hydrateCatalogItem } from './fragranceStats.js';
// NEFERTUM — Pure Commerce, Catalog & Olfactory Logic Module
// Decoupled pure helpers shared by the storefront and node:test suite.

export const PHOTO_ASSETS = {
  hero: '/src/assets/images/nefertum_hero_sanctuary_1795070136056.jpg',
  atelierWall: '/src/assets/images/nefertum_atelier_wall_1795070135504.jpg',
  bestsellersTrio: '/src/assets/images/nefertum_trio_bestsellers_1795070135681.jpg',
  customAtelier: '/src/assets/images/nefertum_custom_atelier_1795070135577.jpg',
  flaconLotus: '/src/assets/images/nefertum_flacon_lotus_1795070135671.jpg',
  flaconOud: '/src/assets/images/nefertum_flacon_oud_1795070134997.jpg',
  flaconRose: '/src/assets/images/nefertum_flacon_rose_1795070135027.jpg',
  flaconNiche: '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg'
};

const LOCAL_IMG_JPG_RE = /^\/src\/assets\/images\/([a-zA-Z0-9_-]+)\.jpg$/;

export function toLocalWebpUrl(url, opts = {}) {
  if (typeof url !== 'string' || !url) return '';
  const match = LOCAL_IMG_JPG_RE.exec(url);
  if (!match) return url;
  const suffix = opts && opts.thumb ? '-thumb.webp' : '.webp';
  return `/src/assets/images/${match[1]}${suffix}`;
}

export const SWATCH_FORMATS = [
  { key: 'bottle', short: '50ml', label: '50ml Flacon', swatch: '#17140f', ring: '#c59b27' },
  { key: 'flacon30', short: '30ml', label: '30ml Flacon', swatch: '#1a365d', ring: '#1a365d' },
  { key: 'decant', short: '10ml', label: '10ml Travel Decant', swatch: '#8b6a3e', ring: '#8b6a3e' },
  { key: 'decant5', short: '5ml', label: '5ml Pocket Decant', swatch: '#b9aa94', ring: '#8d7d67' },
  { key: 'sample', short: '2ml', label: '2ml Discovery Sample', swatch: '#e5ddd0', ring: '#9c907f' }
];

export const DHAKA_METRO_AREAS = [
  'dhaka', 'gulshan', 'banani', 'baridhara', 'dhanmondi', 'uttara', 'mirpur',
  'mohammadpur', 'motijheel', 'tejgaon', 'badda', 'bashundhara', 'rampura',
  'khilgaon', 'shantinagar', 'malibagh', 'moghbazar', 'shahbagh', 'farmgate',
  'mohakhali', 'cantonment', 'lalbagh', 'puran dhaka', 'old dhaka', 'jatrabari',
  'wari', 'sutrapur', 'keraniganj', 'savar', 'dhamrai', 'ashulia', 'niketan',
  'bhatara', 'kuril', 'azimpur', 'pallabi', 'kafrul', 'khilkhet', 'aftabnagar'
];

export const OUTSIDE_DHAKA_DISTRICTS = [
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

const BDT_FORMATTER = new Intl.NumberFormat('en-BD');
const MATCH_CORPUS_CACHE = new WeakMap();
const EVENING_CORPUS_RE = /evening|night|festive|winter|autumn|16\+|commanding/;
const DAILY_CORPUS_RE = /year-round|daily|signature|spring|summer|radiant|enveloping/;

function getMatchEntry(f) {
  if (!f || typeof f !== 'object') {
    return { corpus: '', isEvening: false, isDaily: false };
  }
  const name = f.name || '';
  const family = f.family || '';
  const accord = f.accord || '';
  const top = f.top || '';
  const heart = f.heart || '';
  const base = f.base || '';
  const desc = f.desc || '';
  const season = f.season || '';

  const cached = MATCH_CORPUS_CACHE.get(f);
  if (
    cached &&
    cached.name === name &&
    cached.family === family &&
    cached.accord === accord &&
    cached.top === top &&
    cached.heart === heart &&
    cached.base === base &&
    cached.desc === desc &&
    cached.season === season
  ) {
    return cached;
  }

  const corpus = `${name} ${family} ${accord} ${top} ${heart} ${base} ${desc} ${season}`.toLowerCase();
  const entry = {
    name,
    family,
    accord,
    top,
    heart,
    base,
    desc,
    season,
    corpus,
    isEvening: EVENING_CORPUS_RE.test(corpus),
    isDaily: DAILY_CORPUS_RE.test(corpus),
    vibeScores: Object.create(null)
  };
  MATCH_CORPUS_CACHE.set(f, entry);
  return entry;
}

function getVibeScore(entry, vibeKey, vibeKeywords) {
  const cached = entry.vibeScores[vibeKey];
  if (cached && cached.ref === vibeKeywords && cached.len === vibeKeywords.length) {
    return cached.score;
  }
  let score = 0;
  const corpus = entry.corpus;
  for (let i = 0; i < vibeKeywords.length; i++) {
    if (corpus.includes(vibeKeywords[i])) {
      score += 3;
    }
  }
  entry.vibeScores[vibeKey] = { ref: vibeKeywords, len: vibeKeywords.length, score };
  return score;
}

export function formatBdt(amount) {
  const n = Math.round(Number(amount) || 0);
  return '৳' + BDT_FORMATTER.format(n);
}

export function predictDeliveryZone(cityInput) {
  if (!cityInput || typeof cityInput !== 'string') return null;
  const val = cityInput.toLowerCase().trim();
  if (!val) return null;

  for (const dist of OUTSIDE_DHAKA_DISTRICTS) {
    if (val.includes(dist)) return 'outside_dhaka';
  }
  for (const dhaka of DHAKA_METRO_AREAS) {
    if (val.includes(dhaka)) return 'inside_dhaka';
  }
  return null;
}

function toNonNegInt(val, fallback) {
  if (val === undefined || val === null || typeof val === 'boolean') return fallback;
  const s = String(val).trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

export function normalizeDeliverySettings(settings = null) {
  const s = settings && typeof settings === 'object' ? settings : {};
  return {
    deliveryDhaka: toNonNegInt(s.deliveryDhaka, 80),
    deliveryOutside: toNonNegInt(s.deliveryOutside, 150),
    freeDeliveryThreshold: toNonNegInt(s.freeDeliveryThreshold, 5000)
  };
}

export function calculateDelivery(zone, subtotal, deliverySettings = null) {
  const cleanSub = Math.max(0, Number(subtotal) || 0);
  const cfg = normalizeDeliverySettings(deliverySettings);
  if (cfg.freeDeliveryThreshold > 0 && cleanSub >= cfg.freeDeliveryThreshold) return 0;
  if (cfg.freeDeliveryThreshold === 0) return 0;
  return zone === 'outside_dhaka' ? cfg.deliveryOutside : cfg.deliveryDhaka;
}

export function isValidBangladeshPhone(phone) {
  const clean = String(phone || '').replace(/[\s\-()]/g, '');
  return /^(?:\+?880|0)?1[3-9]\d{8}$/.test(clean);
}

export function getPhotoForFragrance(frag) {
  if (!frag) return PHOTO_ASSETS.flaconLotus;
  const id = String(frag.id || '');
  if (['A2', 'B4', 'C2', 'F2', 'V1', 'V2'].includes(id)) return PHOTO_ASSETS.flaconOud;
  if (['A5', 'A3', 'B2', 'C3', 'F3', 'V7'].includes(id)) return PHOTO_ASSETS.flaconRose;
  if (['A6', 'A7', 'A8', 'B3', 'D1', 'D2', 'F4', 'F5', 'F6', 'V3', 'V4', 'V5', 'V6', 'V8', 'V9', 'V10'].includes(id)) {
    return PHOTO_ASSETS.flaconNiche;
  }
  if (frag.range === 'custom') return PHOTO_ASSETS.flaconRose;
  if (frag.range === 'authentic') return PHOTO_ASSETS.flaconNiche;
  if (frag.family === 'Woody' || frag.family === 'Amber') return PHOTO_ASSETS.flaconOud;
  return PHOTO_ASSETS.flaconLotus;
}

export function getRangeBadgeText(frag) {
  if (!frag) return 'Extrait';
  if (frag.brandTier === 'arabian') return 'Arabian Vault';
  if (frag.brandTier === 'designer') return 'Designer Vault';
  if (frag.range === 'custom') return 'Atelier Custom';
  if (frag.range === 'authentic') return 'Authentic Niche';
  return 'Expressions · 30%';
}

export function getRangeCategory(frag) {
  if (!frag) return 'expressions';
  if (String(frag.id || '').startsWith('V')) return 'vault';
  if (frag.range === 'custom') return 'atelier';
  if (frag.range === 'authentic') return 'curated';
  return 'expressions';
}

// Curated deduplicated catalog ordering for the storefront
export const PRIMARY_STOREFRONT_IDS = [
  'A1', 'A2', 'A5', 'A6', 'A7', 'A4', 'C2', 'B6',
  'A3', 'A8', 'B2', 'B3', 'D1', 'D2', 'C1', 'C3',
  'B4', 'B5', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8'
];

export function buildStorefrontCatalog(fragrancesMap) {
  const seen = new Set();
  const list = [];
  for (const id of PRIMARY_STOREFRONT_IDS) {
    if (fragrancesMap[id] && !seen.has(id)) {
      seen.add(id);
      list.push({
        ...fragrancesMap[id],
        photo: getPhotoForFragrance(fragrancesMap[id]),
        badge: getRangeBadgeText(fragrancesMap[id]),
        category: getRangeCategory(fragrancesMap[id])
      });
    }
  }
  return list;
}

export function filterCatalog(items, { range = 'all', family = 'all', query = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  return items.filter(item => {
    if (range && range !== 'all') {
      if (range === 'vault') {
        if (item.category !== 'vault') return false;
      } else if (range === 'curated') {
        if (item.category !== 'curated' && item.category !== 'vault') return false;
      } else if (item.category !== range) {
        return false;
      }
    }
    if (family && family !== 'all' && item.family !== family) {
      return false;
    }
    if (q) {
      const haystack = [
        item.name,
        item.sub,
        item.house,
        item.family,
        item.accord,
        item.top,
        item.heart,
        item.base,
        item.rangeLabel,
        item.desc
      ].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function calculateBagTotals(cartItems, { zone = 'inside_dhaka', appliedCoupon = null, deliverySettings = null } = {}) {
  const items = Array.isArray(cartItems) ? cartItems : [];
  let rawSubtotal = 0;
  let bundleDiscounts = 0;
  const legacyComboSkus = new Set();
  let itemCount = 0;

  for (const item of items) {
    if (!item) continue;
    const qty = Math.max(1, Math.round(Number(item.qty) || 1));
    const unitPrice = Math.max(0, Number(item.price) || 0);
    rawSubtotal += unitPrice * qty;
    itemCount += qty;

    const fragId = String(item.id || '').trim();
    const fmtStr = String(item.format || '');
    const isDuoBundle = fragId.startsWith('COMBO-DUO');
    const isTrioBundle = fragId.startsWith('COMBO-TRIO');
    const isBlendItem = !isDuoBundle && !isTrioBundle && (
      fragId.toLowerCase().endsWith('-blend') || (Array.isArray(item.blendOilIds) && item.blendOilIds.length > 0)
    );

    if (isDuoBundle) {
      if (unitPrice >= 800) {
        bundleDiscounts += Math.min(unitPrice, 400) * qty;
      }
    } else if (isTrioBundle) {
      bundleDiscounts += Math.min(unitPrice, Math.max(0, unitPrice - 1250)) * qty;
    } else if (item.isCombo && !isBlendItem) {
      const hasExplicitNon50Size = item.sizeMl !== undefined && item.sizeMl !== null && item.sizeMl !== '' && Number(item.sizeMl) !== 50;
      const isExcludedSku = /^(?:v9|v10)$/i.test(fragId.trim()) ||
        /miniature|atomizer|\bdab\b/i.test(String(item.name || ''));
      const isLegacy50mlFormat = (!fmtStr.trim() || /(?:^|\D)50\s*ml(?:\b|$)/i.test(fmtStr)) &&
        !/(decant|sample|atomizer|miniature|(?:^|\D)(?:2|5|6|8|10|15|30)\s*ml(?:\b|$))/i.test(fmtStr);
      if (!hasExplicitNon50Size && !isExcludedSku && isLegacy50mlFormat && unitPrice >= 1000) {
        const rawUpper = fragId.trim().toUpperCase();
        const aliasMatch = rawUpper.match(/^(NCU|NAT|NEX)-0*(\d+)$/);
        const normComboKey = aliasMatch
          ? `${aliasMatch[1]}-${aliasMatch[1] === 'NCU' ? String(parseInt(aliasMatch[2], 10)).padStart(4, '0') : String(parseInt(aliasMatch[2], 10)).padStart(3, '0')}`
          : rawUpper;
        if (normComboKey) {
          legacyComboSkus.add(normComboKey);
        }
      }
    }
  }

  const legacyPairDiscount = legacyComboSkus.size >= 2 ? Math.floor(legacyComboSkus.size / 2) * 400 : 0;
  const comboDiscount = Math.min(rawSubtotal, bundleDiscounts + legacyPairDiscount);
  const subtotalAfterCombo = Math.max(0, rawSubtotal - comboDiscount);

  let couponDiscount = 0;
  let couponValid = false;
  if (appliedCoupon && subtotalAfterCombo >= (Number(appliedCoupon.minOrder ?? appliedCoupon.minSubtotal) || 0)) {
    couponValid = true;
    if (appliedCoupon.type === 'percent') {
      couponDiscount = Math.round(subtotalAfterCombo * ((Number(appliedCoupon.value) || 0) / 100));
    } else {
      couponDiscount = Math.round(Number(appliedCoupon.value) || 0);
    }
    if (appliedCoupon.maxDiscount && Number(appliedCoupon.maxDiscount) > 0) {
      couponDiscount = Math.min(couponDiscount, Math.round(Number(appliedCoupon.maxDiscount)));
    }
    couponDiscount = Math.min(couponDiscount, subtotalAfterCombo);
  }

  const cfg = normalizeDeliverySettings(deliverySettings);
  const subtotal = Math.max(0, subtotalAfterCombo - couponDiscount);
  const deliveryCost = rawSubtotal > 0 ? calculateDelivery(zone, subtotal, cfg) : 0;
  const freeShippingRemaining = cfg.freeDeliveryThreshold > 0 ? Math.max(0, cfg.freeDeliveryThreshold - subtotal) : 0;
  const freeShippingPct = cfg.freeDeliveryThreshold > 0
    ? Math.min(100, Math.round((subtotal / cfg.freeDeliveryThreshold) * 100))
    : 100;
  const finalTotal = subtotal + deliveryCost;

  return {
    itemCount,
    rawSubtotal,
    comboDiscount,
    subtotalAfterCombo,
    couponDiscount,
    couponValid,
    subtotal,
    deliveryCost,
    freeShippingRemaining,
    freeShippingPct,
    finalTotal
  };
}



export const RANGE_DATA = {
  expressions: [
    { id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', price: 2450, note: 'Blue Lotus & White Amber', range: 'Expressions', family: 'Floral' },
    { id: 'A2', name: 'Smoked Agarwood 1984', format: '50ml Flacon', price: 2850, note: 'Sylhet Oud & Damask Rose', range: 'Expressions', family: 'Woody' },
    { id: 'A3', name: 'Nile Iris & Cashmere', format: '50ml Flacon', price: 2650, note: 'Florentine Orris & Cedar', range: 'Expressions', family: 'Floral' },
    { id: 'A4', name: 'Papyrus & Cardamom', format: '50ml Flacon', price: 2550, note: 'Fresh Green Accord & Vetiver', range: 'Expressions', family: 'Fresh' },
    { id: 'A5', name: 'Ambergris Imperial', format: '50ml Flacon', price: 3200, note: 'Celestial Ambergris & Resins', range: 'Expressions', family: 'Amber' },
    { id: 'A6', name: 'Bengal Spiced Tobacco', format: '50ml Flacon', price: 2950, note: 'Honeyed Tobacco & Tonka', range: 'Expressions', family: 'Gourmand' }
  ],
  atelier: [
    { id: 'B1', name: 'Sylhet Wild Agarwood Bespoke', format: '100ml Flacon', price: 18500, note: 'Pure Dehn Al Oud & Smoked Birch', range: 'Atelier', family: 'Woody' },
    { id: 'B2', name: 'Sacred Taif Rose Absolute', format: '100ml Flacon', price: 16200, note: 'First Harvest Dew & Royal Amber', range: 'Atelier', family: 'Floral' },
    { id: 'B3', name: 'Kyphi Temple Incense', format: '100ml Flacon', price: 14800, note: 'Frankincense & Myrrh Maceration', range: 'Atelier', family: 'Oriental' },
    { id: 'B4', name: 'Monsoon Vetiver Distillate', format: '100ml Flacon', price: 12500, note: 'Rain Petrichor & Smoked Roots', range: 'Atelier', family: 'Fresh' },
    { id: 'B5', name: 'Madagascan Vanilla Bourbon', format: '100ml Flacon', price: 13900, note: 'Dark Aged Cacao & Smoked Pods', range: 'Atelier', family: 'Gourmand' },
    { id: 'B6', name: 'Golden Labdanum Resin', format: '100ml Flacon', price: 15400, note: 'Solar Amber & Frankincense Tears', range: 'Atelier', family: 'Amber' }
  ],
  curated: [
    { id: 'C1', name: 'MFK Baccarat Rouge 540 Extrait', format: '70ml Flacon', price: 42000, note: 'Saffron & Jasmine Grandiflorum', range: 'Curated', family: 'Amber' },
    { id: 'C2', name: 'Creed Aventus', format: '100ml Flacon', price: 38500, note: 'Bergamot & Smoked Birch Accord', range: 'Curated', family: 'Fresh' },
    { id: 'C3', name: 'Amouage Interlude Man', format: '100ml Flacon', price: 32000, note: 'Oregano & Smoked Opoponax', range: 'Curated', family: 'Oriental' },
    { id: 'C4', name: 'Nishane Hacivat', format: '100ml Flacon', price: 26500, note: 'Pineapple & Oakmoss Absolute', range: 'Curated', family: 'Fresh' },
    { id: 'C5', name: 'Xerjoff Naxos', format: '100ml Flacon', price: 29000, note: 'Honey Tobacco & Calabrian Lemon', range: 'Curated', family: 'Gourmand' },
    { id: 'C6', name: 'Roja Parfums Elysium Parfum', format: '100ml Flacon', price: 39500, note: 'Grapefruit & Musk Complex', range: 'Curated', family: 'Fresh' }
  ]
};

export const RITUAL_VIBE_KEYWORDS = {
  sovereign: ['oud', 'agarwood', 'amber', 'ambergris', 'resin', 'frankincense', 'smoke', 'woody', 'oriental', 'leather', 'sandalwood'],
  radiant: ['citrus', 'bergamot', 'papyrus', 'fresh', 'neroli', 'mandarin', 'vetiver', 'aquatic', 'pink pepper', 'lemon', 'cedar'],
  meditative: ['lotus', 'water lily', 'rose', 'jasmine', 'floral', 'orris', 'kyphi', 'incense', 'tea', 'lavender', 'sage'],
  enigmatic: ['tobacco', 'vanilla', 'cacao', 'tonka', 'cardamom', 'gourmand', 'patchouli', 'spiced', 'saffron', 'cinnamon']
};

export function computeFragranceMetrics(frag = {}) {
  const concStr = frag.concentration || '';
  const match = concStr.match(/(\d+)%/);
  let oilPercent = match ? parseInt(match[1], 10) : null;

  if (!oilPercent) {
    const lower = concStr.toLowerCase();
    if (lower.includes('pure extrait') || lower.includes('attar') || lower.includes('elixir')) {
      oilPercent = 35;
    } else if (lower.includes('extrait') || lower.includes('reserve') || lower.includes('custom')) {
      oilPercent = 30;
    } else if (lower.includes('eau de parfum') || lower.includes('edp')) {
      oilPercent = 22;
    } else if (lower.includes('cologne') || lower.includes('toilette') || lower.includes('edt')) {
      oilPercent = 18;
    } else {
      oilPercent = 25;
    }
  }

  const longStr = frag.longevity || '';
  const longMatch = longStr.match(/(\d+)/);
  const hours = longMatch ? parseInt(longMatch[1], 10) : Math.round(oilPercent * 0.5);

  let longevityScore = Math.min(98, Math.max(45, Math.round((hours / 24) * 60 + 38)));
  if (hours >= 24) longevityScore = 98;
  else if (hours >= 18) longevityScore = 92;
  else if (hours >= 16) longevityScore = 88;
  else if (hours >= 14) longevityScore = 82;
  else if (hours >= 12) longevityScore = 74;
  else if (hours >= 8) longevityScore = 60;

  const sillageStr = (frag.sillage || '').toLowerCase();
  let sillageScore = 75;
  let sillageRadius = '4–6 ft';
  let sillageRating = 'Pronounced';

  if (sillageStr.includes('trailing') || sillageStr.includes('cloud') || sillageStr.includes('enormous') || sillageStr.includes('nuclear')) {
    sillageScore = 98;
    sillageRadius = '8–10+ ft';
    sillageRating = 'Trailing Cloud';
  } else if (sillageStr.includes('commanding') || sillageStr.includes('majestic')) {
    sillageScore = 92;
    sillageRadius = '6–8 ft';
    sillageRating = 'Commanding';
  } else if (sillageStr.includes('enveloping')) {
    sillageScore = 88;
    sillageRadius = '6–8 ft';
    sillageRating = 'Enveloping';
  } else if (sillageStr.includes('potent') || sillageStr.includes('radiant')) {
    sillageScore = 86;
    sillageRadius = '5–7 ft';
    sillageRating = 'Potent';
  } else if (sillageStr.includes('magnetic') || sillageStr.includes('opulent')) {
    sillageScore = 80;
    sillageRadius = '4–6 ft';
    sillageRating = 'Magnetic';
  } else if (sillageStr.includes('luminous') || sillageStr.includes('atmospheric') || sillageStr.includes('sparkling')) {
    sillageScore = 74;
    sillageRadius = '3–5 ft';
    sillageRating = 'Luminous';
  } else if (sillageStr.includes('subtle') || sillageStr.includes('intimate') || sillageStr.includes('translucent')) {
    sillageScore = 70;
    sillageRadius = '2–3 ft';
    sillageRating = 'Intimate Aura';
  } else {
    if (oilPercent >= 32) {
      sillageScore = 92;
      sillageRadius = '6–8 ft';
      sillageRating = 'Enveloping';
    } else if (oilPercent >= 28) {
      sillageScore = 85;
      sillageRadius = '5–7 ft';
      sillageRating = 'Pronounced';
    } else if (oilPercent >= 22) {
      sillageScore = 78;
      sillageRadius = '4–6 ft';
      sillageRating = 'Moderate-Pronounced';
    } else {
      sillageScore = 65;
      sillageRadius = '2–4 ft';
      sillageRating = 'Moderate';
    }
  }

  let concBadge = 'Extrait';
  const cLower = concStr.toLowerCase();
  if (cLower.includes('pure extrait')) concBadge = 'Pure Extrait';
  else if (cLower.includes('custom')) concBadge = 'Atelier Custom';
  else if (cLower.includes('eau de parfum') || cLower.includes('edp')) concBadge = 'Eau de Parfum';
  else if (cLower.includes('cologne') || cLower.includes('edt')) concBadge = 'Cologne';
  else if (oilPercent >= 30) concBadge = 'Atelier Extrait';

  return {
    oilPercent,
    concentration: concStr || `Extrait (${oilPercent}%)`,
    concBadge,
    sillage: {
      score: sillageScore,
      rating: sillageRating,
      radius: sillageRadius,
      display: `${sillageRating} · ${sillageScore}%`
    },
    longevity: {
      score: longevityScore,
      hours: `${hours}+ Hours`,
      display: `${hours}+ Hours (${longevityScore}%)`
    },
    sillageScore,
    sillageLabel: sillageRating,
    longevityScore,
    longevityLabel: `${hours}+ Hours`
  };
}

export function matchFragrances(catalogOrAnswers, maybeAnswers) {
  let catalog;
  let answers;
  if (Array.isArray(catalogOrAnswers)) {
    catalog = catalogOrAnswers;
    answers = maybeAnswers || {};
  } else {
    catalog = [];
    answers = catalogOrAnswers || {};
  }

  if (!catalog.length) return [];

  const { vibe = 'sovereign', occasion = 'evening', format = 'bottle' } = answers;
  const vibeKey = RITUAL_VIBE_KEYWORDS[vibe] ? vibe : 'sovereign';
  const vibeKeywords = RITUAL_VIBE_KEYWORDS[vibeKey];
  const isEvening = occasion === 'evening';
  const isDaily = occasion === 'daily';
  const isDecant = format === 'decant';

  // Track exact top-2 in a single linear pass (preserving ES2019+ stable sort tie-breaking)
  let best1 = null;
  let best1Score = -Infinity;
  let best1Bottle = -Infinity;
  let best2 = null;
  let best2Score = -Infinity;
  let best2Bottle = -Infinity;

  for (let i = 0; i < catalog.length; i++) {
    const f = catalog[i];
    if (!f) continue;
    const entry = getMatchEntry(f);
    let score = getVibeScore(entry, vibeKey, vibeKeywords);

    if (isEvening) {
      if (entry.isEvening) score += 4;
      if (f.family === 'Woody' || f.family === 'Oriental' || f.family === 'Amber') score += 3;
    } else if (isDaily) {
      if (entry.isDaily) score += 4;
      if (f.family === 'Fresh' || f.family === 'Floral' || f.family === 'Gourmand') score += 3;
    }

    if (isDecant) {
      if (f.prices && f.prices.decant) score += 1;
    } else {
      if (f.prices && f.prices.bottle) score += 1;
    }

    const bottlePrice = f.prices?.bottle || 0;
    if (score > best1Score || (score === best1Score && bottlePrice > best1Bottle)) {
      best2 = best1;
      best2Score = best1Score;
      best2Bottle = best1Bottle;
      best1 = { fragrance: f, score };
      best1Score = score;
      best1Bottle = bottlePrice;
    } else if (score > best2Score || (score === best2Score && bottlePrice > best2Bottle)) {
      best2 = { fragrance: f, score };
      best2Score = score;
      best2Bottle = bottlePrice;
    }
  }

  const topTwo = best1 ? (best2 ? [best1, best2] : [best1]) : [];
  const selectedFormatKey = isDecant ? 'decant' : 'bottle';

  return topTwo.map(({ fragrance, score }) => {
    let rationale = '';
    if (vibe === 'sovereign') rationale = 'Resonant with Sylhet oud, noble resins & evening sillage';
    else if (vibe === 'radiant') rationale = 'Harvested citrus bergamot, papyrus & uplifting daytime brightness';
    else if (vibe === 'meditative') rationale = 'Sacred blue lotus, water lily dew & grounding incense tranquility';
    else if (vibe === 'enigmatic') rationale = 'Dark spiced cacao, honeyed tobacco & alluring intimate depth';

    const formatLabel = selectedFormatKey === 'decant' ? '10ml Travel Decant' : '50ml Flacon';
    const price = fragrance.prices?.[selectedFormatKey] || (selectedFormatKey === 'decant' ? 450 : 2450);

    return {
      fragrance,
      score: Math.max(1, score),
      rationale,
      formatKey: selectedFormatKey,
      formatLabel,
      price
    };
  });
}

export function createFragranceProfileHTML(fragranceId, fragrance) {
  const f = fragrance || {};
  const metrics = computeFragranceMetrics(f);
  const name = f.name || 'Nefertum Fragrance';

  return `
    <div class="work__profile" data-fragrance-id="${fragranceId}" aria-label="${name} Olfactory Metrics">
      <div class="work__profile-header">
        <span class="work__profile-badge">${metrics.concBadge}</span>
        <span class="work__profile-oil">${metrics.oilPercent}% Pure Extrait Oil</span>
      </div>
      <div class="work__metric-row">
        <div class="work__metric-label">
          <span>Sillage & Scent Cloud</span>
          <strong>${metrics.sillage.rating} (${metrics.sillage.score}%)</strong>
        </div>
        <div class="work__meter-track" role="progressbar" data-metric="sillage" aria-valuenow="${metrics.sillage.score}" aria-valuemin="0" aria-valuemax="100" aria-label="Sillage Projection: ${metrics.sillage.rating}">
          <div class="work__meter-fill" style="width:${metrics.sillage.score}%;background:linear-gradient(90deg, #b08d57, #dfc18b)"></div>
        </div>
      </div>
      <div class="work__metric-row">
        <div class="work__metric-label">
          <span>Longevity & Tenacity</span>
          <strong>${metrics.longevity.hours}</strong>
        </div>
        <div class="work__meter-track" role="progressbar" data-metric="longevity" aria-valuenow="${metrics.longevity.score}" aria-valuemin="0" aria-valuemax="100" aria-label="Longevity Profile: ${metrics.longevity.hours}">
          <div class="work__meter-fill" style="width:${metrics.longevity.score}%;background:linear-gradient(90deg, #b08d57, #dfc18b)"></div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// LIVE CATALOG ADAPTERS (AUTHORITATIVE /api/catalog PIPELINE)
// ============================================================================
export function inferOlfactoryFamily(raw) {
  if (!raw) return 'Woody';
  if (raw.family && ['Floral', 'Woody', 'Oriental', 'Fresh', 'Amber', 'Gourmand'].includes(raw.family)) {
    return raw.family;
  }
  const accords = (raw.stats?.accords || []).map(a => String(a.name || '').toLowerCase());
  const top = accords[0] || '';
  const joined = `${top} ${accords.slice(0, 3).join(' ')} ${raw.name || ''}`.toLowerCase();

  if (/\b(oud|woody|cedar|vetiver|sandalwood|cypress|earthy|mossy)\b/.test(top) || /\boud\b/.test(joined)) return 'Woody';
  if (/\b(rose|floral|white floral|yellow floral|iris|violet|jasmine|lotus|powdery)\b/.test(top)) return 'Floral';
  if (/\b(vanilla|sweet|gourmand|caramel|honey|chocolate|cacao|coffee|almond|fruity)\b/.test(top)) return 'Gourmand';
  if (/\b(amber|balsamic|resinous|warm spicy|smoky)\b/.test(top)) return 'Amber';
  if (/\b(citrus|fresh|fresh spicy|aquatic|marine|green|aromatic|ozonic|lavender)\b/.test(top)) return 'Fresh';
  if (/\b(leather|tobacco|spicy|incense|animalic|musky|oriental)\b/.test(top)) return 'Oriental';

  if (/\b(rose|floral|jasmine|iris|lotus)\b/.test(joined)) return 'Floral';
  if (/\b(vanilla|sweet|gourmand|honey|tobacco|tonka)\b/.test(joined)) return 'Gourmand';
  if (/\b(amber|resin|balsamic)\b/.test(joined)) return 'Amber';
  if (/\b(citrus|fresh|aquatic|marine|bergamot|neroli)\b/.test(joined)) return 'Fresh';
  if (/\b(leather|spicy|incense|oriental)\b/.test(joined)) return 'Oriental';
  return 'Woody';
}

export function isExternalBottleUrl(url) {
  return /^https:\/\/fimgs\.net\//i.test(String(url || '').trim());
}

export function resolveBottleImageUrl(item, bottleMap = null) {
  if (!item) return PHOTO_ASSETS.flaconNiche;
  const custom = item.imageUrl || item.image || item.photo;
  if (custom && typeof custom === 'string' && /^(?:\/(?!\/)|https?:\/\/)/i.test(custom.trim())) {
    return custom.trim();
  }
  const range = String(item.range || '').toLowerCase();
  if (range !== 'atelier' && bottleMap && bottleMap.ids && item.id) {
    const numId = bottleMap.ids[item.id];
    if (Number.isInteger(numId) && numId > 0) {
      const cdn = bottleMap.cdn || 'https://fimgs.net/mdimg/perfume/375x500.';
      const ext = bottleMap.ext || '.jpg';
      return `${cdn}${numId}${ext}`;
    }
  }
  return getLiveCatalogPhoto(item);
}

export function getLiveCatalogPhoto(raw) {
  if (!raw) return PHOTO_ASSETS.flaconNiche;
  if (raw.photo) return raw.photo;
  if (raw.image) return raw.image;
  if (raw.range === 'atelier') return PHOTO_ASSETS.flaconOud;
  if (raw.range === 'expressions') {
    const accords = (raw.stats?.accords || []).map(a => String(a.name || '').toLowerCase());
    if (accords.some(a => a.includes('rose') || a.includes('floral'))) return PHOTO_ASSETS.flaconRose;
    if (accords.some(a => a.includes('oud') || a.includes('wood') || a.includes('amber'))) return PHOTO_ASSETS.flaconOud;
    return PHOTO_ASSETS.flaconLotus;
  }
  return PHOTO_ASSETS.flaconNiche;
}

export function normalizeLiveCatalogItem(rawInput) {
  if (!rawInput || !rawInput.id) return null;
  const raw = hydrateCatalogItem(rawInput);
  const cleanBrand = String(raw.brand || 'Nefertum Atelier').replace(/Nerfertum/gi, 'Nefertum').trim();
  const range = raw.range || 'curated';
  const family = inferOlfactoryFamily(raw);
  const accordsList = Array.isArray(raw.stats?.accords) ? raw.stats.accords : [];
  const accordText = accordsList.length
    ? accordsList.slice(0, 2).map(a => String(a.name || '').replace(/(^|\s)\S/g, ch => ch.toUpperCase())).join(' & ')
    : (raw.concentration || family);

  const badge =
    range === 'atelier'
      ? 'Atelier Custom'
      : range === 'expressions'
        ? 'Expressions · 30%'
        : (raw.categoryOrigin ? String(raw.categoryOrigin).split('/')[0].trim() : 'Authentic Curated');

  // Build real format swatches matching the item's live price tiers
  const swatches = [];
  const prices = {};
  const volumes = {};

  if (range === 'curated') {
    const bottleSizeLabel = raw.size || `${raw.bottleSizeMl || 100}ml`;
    const bottlePrice = !raw.priceOnRequest && Number.isFinite(Number(raw.sellPriceBdt)) && Number(raw.sellPriceBdt) > 0
      ? Number(raw.sellPriceBdt)
      : 0;
    if (bottlePrice > 0) {
      swatches.push({
        key: 'bottle',
        short: bottleSizeLabel.replace(/ML$/i, 'ml'),
        label: `${bottleSizeLabel} Full Flacon`,
        swatch: '#17140f',
        price: bottlePrice,
        sizeMl: raw.bottleSizeMl || parseInt(bottleSizeLabel, 10) || 100
      });
      prices.bottle = bottlePrice;
      volumes.bottle = `${bottleSizeLabel} Full Flacon`;
    }
    if (raw.decantPrices && typeof raw.decantPrices === 'object') {
      const decantByMl = new Map();
      for (const [rawKey, rawVal] of Object.entries(raw.decantPrices)) {
        const dp = Number(rawVal);
        if (!Number.isFinite(dp) || dp <= 0) continue;
        const keyLower = String(rawKey || '').trim().toLowerCase();
        let ml = NaN;
        if (keyLower === 'decant10') ml = 10;
        else if (keyLower === 'decant8') ml = 8;
        else if (keyLower === 'decant5') ml = 5;
        else if (keyLower === 'decant2' || keyLower === 'sample') ml = 2;
        else {
          const m = keyLower.match(/^(?:decant)?(\d+)\s*(?:ml)?$/i);
          if (m) ml = parseInt(m[1], 10);
        }
        if (!Number.isFinite(ml) || ml <= 0) continue;
        const isExplicitMl = /^\d+\s*ml$/i.test(keyLower);
        if (!decantByMl.has(ml) || isExplicitMl) {
          decantByMl.set(ml, { ml, price: dp });
        }
      }
      const sortedDecants = Array.from(decantByMl.values()).sort((a, b) => b.ml - a.ml);
      for (const { ml, price } of sortedDecants) {
        const key = ml === 10 ? 'decant' : `decant${ml}`;
        const label = ml === 10
          ? '10ml Travel Decant'
          : ml === 5
            ? '5ml Pocket Decant'
            : ml === 2
              ? '2ml Discovery Sample'
              : `${ml}ml Travel Decant`;
        const swatch = ml === 10
          ? '#8b6a3e'
          : ml === 5
            ? '#b9aa94'
            : ml === 8
              ? '#6d573a'
              : ml === 2
                ? '#d2c7b6'
                : '#9d8667';
        swatches.push({
          key,
          short: `${ml}ml`,
          label,
          swatch,
          price,
          sizeMl: ml
        });
        prices[key] = price;
        volumes[key] = label;
      }
    }
  } else {
    const sp = raw.sellPrices || {};
    if (sp['50ml']) {
      swatches.push({ key: 'bottle', short: '50ml', label: '50ml Flacon', swatch: '#17140f', price: Number(sp['50ml']), sizeMl: 50 });
      prices.bottle = Number(sp['50ml']);
      volumes.bottle = '50ml Flacon';
    }
    if (sp['30ml']) {
      swatches.push({ key: 'flacon30', short: '30ml', label: '30ml Flacon', swatch: '#1a365d', price: Number(sp['30ml']), sizeMl: 30 });
      prices.flacon30 = Number(sp['30ml']);
      volumes.flacon30 = '30ml Flacon';
    }
    if (sp['100ml']) {
      swatches.push({ key: 'flacon100', short: '100ml', label: '100ml Reserve', swatch: '#8b6a3e', price: Number(sp['100ml']), sizeMl: 100 });
      prices.flacon100 = Number(sp['100ml']);
      volumes.flacon100 = '100ml Reserve';
    }
    if (sp['6ml']) {
      swatches.push({ key: 'decant', short: '6ml', label: '6ml Roll-on / Decant', swatch: '#b9aa94', price: Number(sp['6ml']), sizeMl: 6 });
      prices.decant = Number(sp['6ml']);
      volumes.decant = '6ml Roll-on / Decant';
    }
  }

  const fallbackPrice = !raw.priceOnRequest ? (Number(raw.sellPriceBdt) || Number(raw.startingPrice) || 0) : 0;
  if (!raw.priceOnRequest && !swatches.length && fallbackPrice > 0) {
    swatches.push({ key: 'bottle', short: '50ml', label: '50ml Flacon', swatch: '#17140f', price: fallbackPrice, sizeMl: 50 });
    prices.bottle = fallbackPrice;
    volumes.bottle = '50ml Flacon';
  }
  if (!raw.priceOnRequest && !prices.bottle && swatches[0]) prices.bottle = swatches[0].price;

  const minDecantPrice = swatches.filter(s => s.key !== 'bottle').reduce((m, s) => (m === 0 || s.price < m ? s.price : m), 0);
  const hasDecants = Boolean(
    (raw.decantPrices && Object.values(raw.decantPrices).some(v => Number(v) > 0)) ||
    Number(raw.sellPrices?.['6ml']) > 0
  );

  return {
    id: String(raw.id),
    name: String(raw.name || ''),
    brand: cleanBrand,
    house: cleanBrand,
    inspiredBy: raw.inspiredBy ? String(raw.inspiredBy) : '',
    range,
    category: range,
    hasDecants,
    rangeLabel: raw.rangeLabel || badge,
    badge,
    family,
    accord: accordText,
    accords: accordsList.map(a => String(a.name || '').toLowerCase()),
    gender: raw.gender || 'Unisex',
    concentration: raw.concentration || (range === 'atelier' ? 'Pure Perfume Oil / Attar' : 'Extrait de Parfum'),
    photo: getLiveCatalogPhoto(raw),
    swatches,
    prices,
    volumes,
    startingPrice: Number(raw.startingPrice) || minDecantPrice || prices.decant || prices.bottle || 0,
    top: raw.stats?.pyramid?.top || '',
    heart: raw.stats?.pyramid?.heart || '',
    base: raw.stats?.pyramid?.base || '',
    desc: raw.description || '',
    longevity: raw.stats?.metrics?.longevity?.rating || '12+ Hours',
    sillage: raw.stats?.metrics?.sillage?.rating || 'Enveloping',
    season: raw.stats?.metrics?.season || 'All Season',
    rating: Number(raw.stats?.metrics?.rating) || 4.5,
    reviewsCount: Number(raw.stats?.metrics?.reviewsCount) || 0
  };
}

export function selectHomepageShowcase(normalizedItems, { range = 'all', family = 'all', limit = 24 } = {}) {
  const list = Array.isArray(normalizedItems) ? normalizedItems : [];
  const filtered = list.filter(item => {
    if (!item || item.startingPrice <= 0) return false;
    if (range && range !== 'all') {
      if (range === 'vault') {
        if (!item.hasDecants) return false;
      } else if (item.range !== range) {
        return false;
      }
    }
    if (family && family !== 'all' && item.family !== family) {
      return false;
    }
    return true;
  });

  const byScore = (a, b) =>
    (b.rating * 100 + Math.min(b.reviewsCount, 1200) * 0.15) -
    (a.rating * 100 + Math.min(a.reviewsCount, 1200) * 0.15);

  if (range !== 'all') {
    return [...filtered].sort(byScore).slice(0, limit);
  }

  // Interleave top-rated creations across Expressions, Atelier, and Curated so
  // the homepage bestsellers showcase reflects the breadth of the live catalog.
  const buckets = [
    filtered.filter(i => i.range === 'expressions').sort(byScore),
    filtered.filter(i => i.range === 'atelier').sort(byScore),
    filtered.filter(i => i.range === 'curated').sort(byScore)
  ];

  const picked = [];
  const seen = new Set();
  let cursor = 0;
  while (picked.length < limit) {
    let addedInRound = false;
    for (const bucket of buckets) {
      if (cursor < bucket.length && picked.length < limit) {
        const candidate = bucket[cursor];
        if (!seen.has(candidate.id)) {
          seen.add(candidate.id);
          picked.push(candidate);
          addedInRound = true;
        }
      }
    }
    if (!addedInRound) break;
    cursor++;
  }
  return picked;
}

const SEARCH_INDEX_CACHE = new WeakMap();

function getSearchIndex(item) {
  let idx = SEARCH_INDEX_CACHE.get(item);
  if (idx) return idx;
  const name = (item.name || '').toLowerCase();
  const brand = (item.brand || '').toLowerCase();
  const inspired = (item.inspiredBy || '').toLowerCase();
  const accord = (item.accord || '').toLowerCase();
  const notes = `${item.top || ''} ${item.heart || ''} ${item.base || ''} ${(item.accords || []).join(' ')} ${item.family || ''}`.toLowerCase();
  const haystack = `${name} ${brand} ${inspired} ${accord} ${notes}`;
  idx = { name, brand, inspired, accord, notes, haystack };
  SEARCH_INDEX_CACHE.set(item, idx);
  return idx;
}

export function searchLiveCatalog(normalizedItems, query, limit = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(normalizedItems)) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const tokenCount = tokens.length;
  const scored = [];

  for (let i = 0; i < normalizedItems.length; i++) {
    const item = normalizedItems[i];
    if (!item || typeof item !== 'object') continue;
    const { name, brand, inspired, accord, notes, haystack } = getSearchIndex(item);

    if (tokenCount === 1) {
      if (!haystack.includes(q)) continue;
    } else {
      let allMatch = true;
      for (let t = 0; t < tokenCount; t++) {
        if (!haystack.includes(tokens[t])) {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) continue;
    }

    let score = 0;
    if (name === q) score += 200;
    else if (name.startsWith(q)) score += 120;
    else if (name.includes(q)) score += 80;

    if (brand.startsWith(q) || inspired.startsWith(q)) score += 50;
    else if (brand.includes(q) || inspired.includes(q)) score += 30;

    if (accord.includes(q)) score += 20;
    if (notes.includes(q)) score += 10;
    score += Math.min(10, (item.rating || 4) * 1.5);

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || (b.item.reviewsCount || 0) - (a.item.reviewsCount || 0));
  return scored.slice(0, limit).map(entry => entry.item);
}

