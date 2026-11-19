// NEFERTUM — Pure Commerce, Catalog & Olfactory Logic Module
// Decoupled pure helpers shared by the Sorrel storefront and node:test suite.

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

export function formatBdt(amount) {
  const n = Math.round(Number(amount) || 0);
  return '৳' + n.toLocaleString('en-IN');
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

export function calculateDelivery(zone, subtotal) {
  const cleanSub = Math.max(0, Number(subtotal) || 0);
  if (cleanSub >= 5000) return 0;
  return zone === 'outside_dhaka' ? 150 : 80;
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

// Curated deduplicated catalog ordering for the Sorrel storefront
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

export function calculateBagTotals(cartItems, { zone = 'inside_dhaka', appliedCoupon = null } = {}) {
  const rawSubtotal = (cartItems || []).reduce((sum, item) => {
    return sum + (Math.max(0, Number(item.price) || 0) * Math.max(1, Number(item.qty) || 1));
  }, 0);

  let couponDiscount = 0;
  let couponValid = false;
  if (appliedCoupon && rawSubtotal >= (Number(appliedCoupon.minOrder ?? appliedCoupon.minSubtotal) || 0)) {
    couponValid = true;
    if (appliedCoupon.type === 'percent') {
      couponDiscount = Math.round(rawSubtotal * ((Number(appliedCoupon.value) || 0) / 100));
    } else {
      couponDiscount = Math.round(Number(appliedCoupon.value) || 0);
    }
    if (appliedCoupon.maxDiscount && Number(appliedCoupon.maxDiscount) > 0) {
      couponDiscount = Math.min(couponDiscount, Math.round(Number(appliedCoupon.maxDiscount)));
    }
    couponDiscount = Math.min(couponDiscount, rawSubtotal);
  }

  const subtotal = Math.max(0, rawSubtotal - couponDiscount);
  const deliveryCost = rawSubtotal > 0 ? calculateDelivery(zone, subtotal) : 0;
  const freeShippingRemaining = Math.max(0, 5000 - subtotal);
  const freeShippingPct = Math.min(100, Math.round((subtotal / 5000) * 100));
  const finalTotal = subtotal + deliveryCost;
  const itemCount = (cartItems || []).reduce((sum, item) => sum + Math.max(1, Number(item.qty) || 1), 0);

  return {
    itemCount,
    rawSubtotal,
    couponDiscount,
    couponValid,
    subtotal,
    deliveryCost,
    freeShippingRemaining,
    freeShippingPct,
    finalTotal
  };
}

export function computeFragranceMetrics(frag) {
  const conc = String(frag?.concentration || '');
  let oilPercent = 28;
  const pctMatch = conc.match(/(\d{2})%/);
  if (pctMatch) {
    oilPercent = Number(pctMatch[1]);
  } else if (/pure extrait|elixir|attar/i.test(conc)) {
    oilPercent = 35;
  } else if (/extrait/i.test(conc)) {
    oilPercent = 30;
  } else if (/eau de parfum|parfum/i.test(conc)) {
    oilPercent = 22;
  }

  const sillageText = String(frag?.sillage || 'Radiant');
  let sillageScore = 82;
  if (/enormous|nuclear|trailing cloud|majestic/i.test(sillageText)) sillageScore = 96;
  else if (/commanding|potent|opulent/i.test(sillageText)) sillageScore = 90;
  else if (/enveloping|magnetic|radiant/i.test(sillageText)) sillageScore = 85;
  else if (/intimate|subtle|translucent/i.test(sillageText)) sillageScore = 72;

  const lonText = String(frag?.longevity || '14+ Hours');
  const hrsMatch = lonText.match(/(\d+)/);
  const hrs = hrsMatch ? Number(hrsMatch[1]) : 14;
  const longevityScore = Math.min(98, Math.max(65, Math.round((hrs / 24) * 100)));

  return {
    oilPercent,
    sillageScore,
    sillageLabel: sillageText,
    longevityScore,
    longevityLabel: lonText
  };
}

export function matchFragrances(catalogItems, { vibe = 'sovereign', occasion = 'evening', format = 'bottle' } = {}) {
  const vibeMap = {
    sovereign: { families: ['Woody', 'Amber'], words: ['oud', 'agarwood', 'saffron', 'leather', 'royal', 'ambergris'], reason: 'Rich Sylhet oud, saffron, and aged amber resins engineered for regal evening presence.' },
    radiant: { families: ['Fresh', 'Floral'], words: ['bergamot', 'lotus', 'citrus', 'grapefruit', 'pineapple', 'marine'], reason: 'Crisp Calabrian bergamot, lotus dew, and luminous woods tailored for Dhaka warmth.' },
    meditative: { families: ['Floral', 'Fresh'], words: ['lotus', 'frankincense', 'papyrus', 'petrichor', 'vetiver', 'iris'], reason: 'Serene Egyptian blue lotus, frankincense tears, and tranquil papyrus undertones.' },
    enigmatic: { families: ['Oriental', 'Gourmand'], words: ['iris', 'rose', 'incense', 'honey', 'tobacco', 'vanilla', 'dates'], reason: 'Smoked Taif rose, dark iris, and velvet resinous depth for intimate occasions.' }
  };

  const spec = vibeMap[vibe] || vibeMap.sovereign;
  const formatKey = format === 'decant' ? 'decant' : 'bottle';

  const scored = catalogItems.map(item => {
    let score = 10;
    if (spec.families.includes(item.family)) score += 30;
    const text = `${item.name} ${item.accord} ${item.top} ${item.heart} ${item.base} ${item.season}`.toLowerCase();
    for (const kw of spec.words) {
      if (text.includes(kw)) score += 12;
    }
    if (occasion === 'evening' && /evening|winter|gala|banquet|night/i.test(text)) score += 15;
    if (occasion === 'daily' && /summer|day|year-round|monsoon|office/i.test(text)) score += 15;
    if (occasion === 'celebration' && /royal|festive|wedding|gala|banquet|eid/i.test(text)) score += 18;
    return {
      fragrance: item,
      score,
      formatKey,
      formatLabel: item.volumes?.[formatKey] || (formatKey === 'decant' ? '10ml Travel Decant' : '50ml Flacon'),
      price: item.prices?.[formatKey] || item.prices?.bottle || 2450,
      rationale: spec.reason
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 2);
}
