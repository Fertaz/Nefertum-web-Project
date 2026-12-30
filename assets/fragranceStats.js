/**
 * NEFERTUM FRAGRANCE ANALYTICS & SCENT PROFILE ENGINE (CLIENT MODULE)
 * Modeled on Fragrantica accord bar charts, olfactory pyramid, and sillage/longevity metrics.
 */

export const ACCORD_PALETTE = {
  // Classic Core (all 53 accords WCAG AA >= 4.5:1 verified)
  lavender: { bg: '#8e7cc3', text: '#17140f' },
  vanilla: { bg: '#f3e5ab', text: '#17140f' },
  aromatic: { bg: '#1f7a78', text: '#ffffff' },
  woody: { bg: '#8c6239', text: '#ffffff' },
  'fresh spicy': { bg: '#4f6b18', text: '#ffffff' },
  earthy: { bg: '#795548', text: '#ffffff' },
  powdery: { bg: '#9e9e9e', text: '#17140f' },
  sweet: { bg: '#c2185b', text: '#ffffff' },
  citrus: { bg: '#eab308', text: '#17140f' },
  amber: { bg: '#d97706', text: '#17140f' },
  oud: { bg: '#3d2314', text: '#ffffff' },
  'warm spicy': { bg: '#b45309', text: '#ffffff' },
  floral: { bg: '#d87093', text: '#17140f' },
  rose: { bg: '#b93254', text: '#ffffff' },
  'white floral': { bg: '#e2e8f0', text: '#17140f' },
  aquatic: { bg: '#0369a1', text: '#ffffff' },
  marine: { bg: '#0369a1', text: '#ffffff' },
  leather: { bg: '#5c3a21', text: '#ffffff' },
  fruity: { bg: '#f97316', text: '#17140f' },
  musky: { bg: '#9fa8da', text: '#17140f' },
  tobacco: { bg: '#78350f', text: '#ffffff' },
  smoky: { bg: '#4a5568', text: '#ffffff' },
  green: { bg: '#48bb78', text: '#17140f' },
  mineral: { bg: '#526071', text: '#ffffff' },
  balsamic: { bg: '#805ad5', text: '#ffffff' },
  honey: { bg: '#d97706', text: '#17140f' },
  cinnamon: { bg: '#9c4221', text: '#ffffff' },
  patchouli: { bg: '#4a5d4e', text: '#ffffff' },

  // Expanded Fragrantica 2026 Accords (All 53 Accords)
  aldehydic: { bg: '#b0bec5', text: '#17140f' },
  almond: { bg: '#d7ccc8', text: '#17140f' },
  animalic: { bg: '#4e342e', text: '#ffffff' },
  cacao: { bg: '#5d4037', text: '#ffffff' },
  caramel: { bg: '#c67c3b', text: '#17140f' },
  cherry: { bg: '#991b1b', text: '#ffffff' },
  chocolate: { bg: '#3e2723', text: '#ffffff' },
  coconut: { bg: '#f5f5dc', text: '#17140f' },
  coffee: { bg: '#4a2c11', text: '#ffffff' },
  fresh: { bg: '#81c784', text: '#17140f' },
  herbal: { bg: '#3f6b21', text: '#ffffff' },
  incense: { bg: '#455a64', text: '#ffffff' },
  iris: { bg: '#9575cd', text: '#17140f' },
  lactonic: { bg: '#fff8e7', text: '#17140f' },
  mossy: { bg: '#33691e', text: '#ffffff' },
  nutty: { bg: '#a1887f', text: '#17140f' },
  ozonic: { bg: '#b3e5fc', text: '#17140f' },
  rum: { bg: '#8d4925', text: '#ffffff' },
  soapy: { bg: '#cfd8dc', text: '#17140f' },
  'soft spicy': { bg: '#d48b6f', text: '#17140f' },
  tropical: { bg: '#ff8a65', text: '#17140f' },
  tuberose: { bg: '#fce4ec', text: '#17140f' },
  violet: { bg: '#7e57c2', text: '#ffffff' },
  whiskey: { bg: '#bf7b3f', text: '#17140f' },
  'yellow floral': { bg: '#fff59d', text: '#17140f' }
};

function getRelativeLuminance(hex) {
  if (!hex || typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const toLin = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function getAccessibleAccordStyle(accordName, fallbackBg = '#8c6239', fallbackText = '#ffffff') {
  const key = String(accordName || '').trim().toLowerCase();
  const pal = ACCORD_PALETTE[key];
  if (pal) return { bg: pal.bg, text: pal.text };
  const bg = fallbackBg || '#8c6239';
  const lum = getRelativeLuminance(bg);
  if (lum === null) return { bg, text: fallbackText || '#ffffff' };
  const contrastWhite = (1.05) / (lum + 0.05);
  const contrastInk = (lum + 0.05) / (0.0085 + 0.05); // #17140f luminance ≈ 0.0085
  return { bg, text: contrastWhite >= contrastInk ? '#ffffff' : '#17140f' };
}

export function parseAccordsFromPipedString(pipedStr) {
  if (!pipedStr || typeof pipedStr !== 'string') return [];
  const parts = pipedStr.split('|').map(p => p.trim().toLowerCase()).filter(Boolean);
  const baseWeights = [100, 85, 70, 55, 40, 25];
  return parts.slice(0, 6).map((name, idx) => {
    const pal = ACCORD_PALETTE[name] || { bg: '#8c6239', text: '#ffffff' };
    return {
      name,
      weight: baseWeights[idx] !== undefined ? baseWeights[idx] : Math.max(10, 100 - idx * 15),
      color: pal.bg,
      textColor: pal.text
    };
  });
}

const CATALOG_RANGE_LABELS = {
  atelier: 'Atelier (Custom)',
  expressions: 'Expressions (Inspired)',
  curated: 'Curated (Authentic)'
};

const CATALOG_DEFAULT_CONCENTRATION = {
  atelier: 'Pure Perfume Oil / Attar',
  expressions: 'Extrait de Parfum (30% Concentration)',
  curated: 'EDP'
};

const CATALOG_DEFAULT_ORIGIN_TIER = {
  atelier: 'Nefertum Atelier',
  expressions: 'Inspired Expression'
};

function defaultCatalogDescription(item) {
  if (item.range === 'atelier') {
    return `Handcrafted in our Gulshan salon in Dhaka. Pure artisanal oil formulation featuring raw ${item.name} essence cold-macerated for exceptional longevity.`;
  }
  if (item.range === 'expressions') {
    return `Nefertum Expressions high-fidelity artisanal interpretation inspired by ${item.brand}'s classic ${item.name}. Compounded with 30% pure perfume oil in Dhaka.`;
  }
  if (item.isInspired) {
    return `Authentic factory-sealed imported presentation from ${item.brand}. Acclaimed international interpretation inspired by ${item.inspiredBy}. Sourced from authorized distributors.`;
  }
  return `100% genuine factory sealed ${item.name} by ${item.brand}. Sourced from authorized international distributors with authenticity guarantee.`;
}

function defaultCatalogPyramid(accords) {
  if (!Array.isArray(accords) || accords.length === 0) return null;
  const a0 = typeof accords[0] === 'string' ? accords[0] : accords[0]?.name;
  if (!a0) return null;
  const a1 = accords[1] ? (typeof accords[1] === 'string' ? accords[1] : accords[1]?.name) : a0;
  const a2 = accords[2] ? (typeof accords[2] === 'string' ? accords[2] : accords[2]?.name) : a0;
  return {
    top: `${a0.toUpperCase()} chords & fresh accords`,
    heart: `Distilled ${a1 || a0} Heart with Precious Accords`,
    base: `${a2 || a0} Essence with Aged Woods & Enduring Musks`
  };
}

function isCatalogExtraitOrOil(item) {
  return /extrait|attar|oil/i.test(item.concentration || '') || item.range === 'atelier';
}

function defaultCatalogMetricsFields(item) {
  const high = isCatalogExtraitOrOil(item);
  return {
    longevity: { rating: high ? 'Exceptional (14–18+ Hours)' : 'Long Lasting (8–10 Hours)', score: high ? 92 : 84 },
    sillage: { rating: high ? 'Intense Enveloping Sillage' : 'Moderate to Strong Aura', score: high ? 88 : 82 },
    season: high ? 'Fall / Winter / Evening Sanctuary' : 'Versatile All-Season Signature',
    dayNight: high ? 'Special Occasions & Night' : 'Day & Evening Transition'
  };
}

function isEqualMetricsTemplate(metrics, template) {
  return (
    metrics.longevity &&
    metrics.sillage &&
    metrics.longevity.rating === template.longevity.rating &&
    metrics.longevity.score === template.longevity.score &&
    metrics.sillage.rating === template.sillage.rating &&
    metrics.sillage.score === template.sillage.score &&
    metrics.season === template.season &&
    metrics.dayNight === template.dayNight
  );
}

export function hydrateCatalogItem(item) {
  if (!item || typeof item !== 'object') return item;
  const range = item.range || 'curated';
  const out = { ...item };

  if (out.rangeLabel === undefined && CATALOG_RANGE_LABELS[range]) {
    out.rangeLabel = CATALOG_RANGE_LABELS[range];
  }
  if (out.originRegion === undefined) {
    out.originRegion = range === 'curated' ? 'Imported' : 'Bangladesh';
  }
  if (out.isInspired === undefined) {
    out.isInspired = range === 'expressions';
  }
  if (out.inspiredType === undefined) {
    out.inspiredType = range === 'expressions'
      ? 'bd_inspired'
      : (range === 'curated' && out.isInspired ? 'imported_clone' : 'none');
  }
  if (out.concentration === undefined && CATALOG_DEFAULT_CONCENTRATION[range]) {
    out.concentration = CATALOG_DEFAULT_CONCENTRATION[range];
  }
  if (range !== 'curated' && out.originTier === undefined && CATALOG_DEFAULT_ORIGIN_TIER[range]) {
    out.originTier = CATALOG_DEFAULT_ORIGIN_TIER[range];
  }

  if (range === 'curated') {
    if (out.rawName === undefined && out.name !== undefined) out.rawName = out.name;
    if (out.inspiredBy === undefined) out.inspiredBy = '';
    if (out.hasTester === undefined) out.hasTester = false;
    if (out.hasTesterAvailable === undefined) out.hasTesterAvailable = false;
    if (out.priceOnRequest === undefined) out.priceOnRequest = false;
    if (out.regularPriceBdt === undefined) out.regularPriceBdt = null;
    if (out.decantPrices === undefined) out.decantPrices = null;
    if (out.size === undefined && out.bottleSizeMl != null) {
      out.size = `${out.bottleSizeMl}ML`;
    }
    if (out.edition === undefined) {
      out.edition = out.hasTester
        ? 'Tester Bottle'
        : (out.bottleSizeMl <= 20 ? 'Miniature Dab / Travel' : 'Full Presentation');
    }
    if (out.variants === undefined && out.id !== undefined) {
      out.variants = [{
        id: out.id,
        edition: out.edition,
        size: out.size,
        bottleSizeMl: out.bottleSizeMl,
        concentration: out.concentration,
        price: out.sellPriceBdt,
        regularPrice: out.regularPriceBdt,
        hasDecants: Boolean(out.decantPrices)
      }];
    }
  }

  if (out.description === undefined && out.name !== undefined && out.brand !== undefined) {
    out.description = defaultCatalogDescription(out);
  }

  if (out.stats && typeof out.stats === 'object') {
    const s = { ...out.stats };
    if (s.brand === undefined && out.brand !== undefined) s.brand = out.brand;
    if (s.perfumeName === undefined && out.name !== undefined) s.perfumeName = out.name;
    if (Array.isArray(s.accords)) {
      s.accords = s.accords.map((a, idx) => {
        if (typeof a === 'string') {
          const pal = ACCORD_PALETTE[a] || { bg: '#8c6239', text: '#ffffff' };
          return {
            name: a,
            weight: Math.max(10, 100 - idx * 15),
            color: pal.bg,
            textColor: pal.text
          };
        }
        if (a && typeof a === 'object' && (!a.color || !a.textColor)) {
          const pal = ACCORD_PALETTE[a.name] || { bg: '#8c6239', text: '#ffffff' };
          return { ...a, color: a.color || pal.bg, textColor: a.textColor || pal.text };
        }
        return a;
      });
    }
    if (s.pyramid === undefined) {
      const expPyramid = defaultCatalogPyramid(s.accords);
      if (expPyramid) s.pyramid = expPyramid;
    }
    if (s.metrics && typeof s.metrics === 'object' && s.metrics.longevity === undefined) {
      s.metrics = { ...defaultCatalogMetricsFields(out), ...s.metrics };
    }
    out.stats = s;
  }

  return out;
}

export function hydrateCatalogData(data) {
  if (!data || typeof data !== 'object') return data;
  if (isColumnarCatalog(data)) return hydrateColumnarCatalogData(data);
  return {
    ...data,
    atelier: Array.isArray(data.atelier) ? data.atelier.map(hydrateCatalogItem) : [],
    expressions: Array.isArray(data.expressions) ? data.expressions.map(hydrateCatalogItem) : [],
    curated: Array.isArray(data.curated) ? data.curated.map(hydrateCatalogItem) : []
  };
}

export function dehydrateCatalogItem(item) {
  if (!item || typeof item !== 'object') return item;
  const range = item.range || 'curated';
  const out = { ...item };

  if (out.rangeLabel === CATALOG_RANGE_LABELS[range]) delete out.rangeLabel;
  if (out.originRegion === (range === 'curated' ? 'Imported' : 'Bangladesh')) delete out.originRegion;
  const expInspiredType = range === 'expressions'
    ? 'bd_inspired'
    : (range === 'curated' && item.isInspired ? 'imported_clone' : 'none');
  if (out.inspiredType === expInspiredType) delete out.inspiredType;
  if (out.concentration === CATALOG_DEFAULT_CONCENTRATION[range]) delete out.concentration;
  if (range !== 'curated' && out.originTier === CATALOG_DEFAULT_ORIGIN_TIER[range]) delete out.originTier;

  if (out.description === defaultCatalogDescription(item)) delete out.description;

  if (range === 'curated') {
    if (out.rawName === out.name) delete out.rawName;
    if (out.isInspired === false) delete out.isInspired;
    if (out.inspiredBy === '') delete out.inspiredBy;
    if (out.hasTester === false) delete out.hasTester;
    if (out.hasTesterAvailable === false) delete out.hasTesterAvailable;
    if (out.priceOnRequest === false) delete out.priceOnRequest;
    if (out.regularPriceBdt === null) delete out.regularPriceBdt;
    if (out.decantPrices === null) delete out.decantPrices;
    if (out.bottleSizeMl != null && out.size === `${out.bottleSizeMl}ML`) delete out.size;
    const expEdition = item.hasTester
      ? 'Tester Bottle'
      : (item.bottleSizeMl <= 20 ? 'Miniature Dab / Travel' : 'Full Presentation');
    if (out.edition === expEdition) delete out.edition;
    if (Array.isArray(out.variants) && out.variants.length === 1) {
      const v = out.variants[0];
      if (
        v &&
        v.id === item.id &&
        v.edition === item.edition &&
        v.size === item.size &&
        v.bottleSizeMl === item.bottleSizeMl &&
        v.concentration === item.concentration &&
        v.price === item.sellPriceBdt &&
        v.regularPrice === item.regularPriceBdt &&
        v.hasDecants === Boolean(item.decantPrices)
      ) {
        delete out.variants;
      }
    }
  } else {
    if (range === 'atelier' && out.isInspired === false) delete out.isInspired;
    if (range === 'expressions' && out.isInspired === true) delete out.isInspired;
  }

  if (out.stats && typeof out.stats === 'object') {
    const s = { ...out.stats };
    if (s.brand === item.brand) delete s.brand;
    if (s.perfumeName === item.name) delete s.perfumeName;
    if (Array.isArray(s.accords)) {
      const allCompactStrings = s.accords.every((a, idx) => {
        if (typeof a === 'string') return Boolean(ACCORD_PALETTE[a]);
        if (!a || typeof a !== 'object' || !ACCORD_PALETTE[a.name]) return false;
        const allowedKeys = Object.keys(a).every(k => k === 'name' || k === 'weight' || k === 'color' || k === 'textColor');
        return allowedKeys && a.weight === Math.max(10, 100 - idx * 15);
      });
      if (allCompactStrings) {
        s.accords = s.accords.map(a => (typeof a === 'string' ? a : a.name));
      } else {
        s.accords = s.accords.map(a => {
          if (a && typeof a === 'object' && ACCORD_PALETTE[a.name]) {
            const { color, textColor, ...rest } = a;
            return rest;
          }
          return a;
        });
      }
    }
    if (s.pyramid && typeof s.pyramid === 'object') {
      const expPyramid = defaultCatalogPyramid(item.stats.accords);
      if (
        expPyramid &&
        Object.keys(s.pyramid).length === 3 &&
        s.pyramid.top === expPyramid.top &&
        s.pyramid.heart === expPyramid.heart &&
        s.pyramid.base === expPyramid.base
      ) {
        delete s.pyramid;
      }
    }
    if (s.metrics && typeof s.metrics === 'object') {
      const defM = defaultCatalogMetricsFields(item);
      if (isEqualMetricsTemplate(s.metrics, defM)) {
        const { longevity, sillage, season, dayNight, ...rest } = s.metrics;
        s.metrics = rest;
      }
    }
    out.stats = s;
  }

  return out;
}

export function dehydrateCatalogData(data) {
  if (!data || typeof data !== 'object') return data;
  return {
    ...data,
    atelier: Array.isArray(data.atelier) ? data.atelier.map(dehydrateCatalogItem) : [],
    expressions: Array.isArray(data.expressions) ? data.expressions.map(dehydrateCatalogItem) : [],
    curated: Array.isArray(data.curated) ? data.curated.map(dehydrateCatalogItem) : []
  };
}

export const CATALOG_COLUMNAR_FORMAT = 'nefertum-catalog-col-v1';

const ACCORD_WEIGHTS = [100, 85, 70, 55, 40, 25];
const COL_SPEC = {
  a: ['id', 'name', 'brand', 'gender', 'concentration', 'sellPrices', 'wholesalePriceBdt', 'accords', 'top', 'heart', 'base', 'metricsProfile', 'rating10', 'reviewsCount'],
  e: ['id', 'name', 'brand', 'inspiredBy', 'gender', 'concentration', 'sellPrices', 'wholesalePriceBdt', 'accords', 'top', 'heart', 'base', 'metricsProfile', 'rating10', 'reviewsCount'],
  c: ['id', 'name', 'brand', 'inspiredBy', 'isInspired', 'categoryOrigin', 'originTier', 'bottleSizeMl', 'concentration', 'edition', 'gender', 'sellPriceBdt', 'regularPriceBdt', 'decantPrices', 'accords', 'top', 'heart', 'base', 'metricsProfile', 'rating10', 'reviewsCount']
};
const RANGE_META = {
  a: { key: 'atelier', range: 'atelier', label: 'Atelier (Custom)', region: 'Bangladesh', inspired: false, inspiredType: 'none' },
  e: { key: 'expressions', range: 'expressions', label: 'Expressions (Inspired)', region: 'Bangladesh', inspired: true, inspiredType: 'bd_inspired' },
  c: { key: 'curated', range: 'curated', label: 'Curated (Authentic)', region: 'Imported' }
};
const HAS_OWN = Object.prototype.hasOwnProperty;

function computeCatalogFamilyKey(brand, name) {
  const baseTitle = String(name || '')
    .replace(/\b(100ML|50ML|60ML|75ML|80ML|90ML|110ML|120ML|125ML|150ML|200ML|EDP|EDT|PARFUM|EXTRAIT DE PARFUM|EXTRAIT|TESTER|SET BOX|MINIATURE)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || String(name || '');
  return (String(brand || '') + '::' + baseTitle).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildTemplateDescription(range, isInspired, name, brand, inspiredBy) {
  if (range === 'atelier') {
    return `Handcrafted in our Gulshan salon in Dhaka. Pure artisanal oil formulation featuring raw ${name} essence cold-macerated for exceptional longevity.`;
  }
  if (range === 'expressions') {
    return `Nefertum Expressions high-fidelity artisanal interpretation inspired by ${brand}'s classic ${name}. Compounded with 30% pure perfume oil in Dhaka.`;
  }
  if (isInspired) {
    return `Authentic factory-sealed imported presentation from ${brand}. Acclaimed international interpretation inspired by ${inspiredBy}. Sourced from authorized distributors.`;
  }
  return `100% genuine factory sealed ${name} by ${brand}. Sourced from authorized international distributors with authenticity guarantee.`;
}

function deepEqualExact(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  const aIsArr = Array.isArray(a);
  if (aIsArr !== Array.isArray(b)) return false;
  if (aIsArr) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualExact(a[i], b[i])) return false;
    }
    return true;
  }
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  for (let i = 0; i < ak.length; i++) {
    const k = ak[i];
    if (!HAS_OWN.call(b, k) || !deepEqualExact(a[k], b[k])) return false;
  }
  return true;
}

function cloneVal(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(cloneVal);
  const out = {};
  for (const k of Object.keys(v)) out[k] = cloneVal(v[k]);
  return out;
}

function isExactSellPricesShape(sp) {
  if (!sp || typeof sp !== 'object' || Array.isArray(sp)) return false;
  const ks = Object.keys(sp);
  return ks.length === 4 && ks[0] === '6ml' && ks[1] === '30ml' && ks[2] === '50ml' && ks[3] === '100ml';
}

function isExactDecantPricesShape(dp) {
  if (!dp || typeof dp !== 'object' || Array.isArray(dp)) return false;
  const ks = Object.keys(dp);
  return ks.length === 2 && ks[0] === '5ml' && ks[1] === '10ml';
}

function isExactAccordShape(acc, pos) {
  if (!acc || typeof acc !== 'object' || Array.isArray(acc)) return false;
  const ks = Object.keys(acc);
  if (ks.length !== 4 || !HAS_OWN.call(acc, 'name') || !HAS_OWN.call(acc, 'weight') || !HAS_OWN.call(acc, 'color') || !HAS_OWN.call(acc, 'textColor')) {
    return false;
  }
  const expW = ACCORD_WEIGHTS[pos] !== undefined ? ACCORD_WEIGHTS[pos] : Math.max(10, 100 - pos * 15);
  return acc.weight === expW && typeof acc.name === 'string' && typeof acc.color === 'string' && typeof acc.textColor === 'string';
}

function isExactPyramidShape(pyr) {
  if (!pyr || typeof pyr !== 'object' || Array.isArray(pyr)) return false;
  const ks = Object.keys(pyr);
  return ks.length === 3 && typeof pyr.top === 'string' && typeof pyr.heart === 'string' && typeof pyr.base === 'string';
}

function isExactMetricsShape(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
  const ks = Object.keys(m);
  if (ks.length !== 6) return false;
  if (!m.longevity || typeof m.longevity !== 'object' || Object.keys(m.longevity).length !== 2) return false;
  if (!m.sillage || typeof m.sillage !== 'object' || Object.keys(m.sillage).length !== 2) return false;
  if (typeof m.longevity.rating !== 'string' || typeof m.longevity.score !== 'number') return false;
  if (typeof m.sillage.rating !== 'string' || typeof m.sillage.score !== 'number') return false;
  if (typeof m.season !== 'string' || typeof m.dayNight !== 'string') return false;
  if (typeof m.rating !== 'number' || !Number.isFinite(m.rating) || Math.round(m.rating * 10) / 10 !== m.rating) return false;
  if (typeof m.reviewsCount !== 'number' || !Number.isFinite(m.reviewsCount)) return false;
  return true;
}

function makeInternTable() {
  const arr = [];
  const map = new Map();
  return {
    arr,
    add(val) {
      const k = typeof val === 'string' ? `s:${val}` : JSON.stringify(val);
      let idx = map.get(k);
      if (idx === undefined) {
        idx = arr.length;
        arr.push(val);
        map.set(k, idx);
      }
      return idx;
    }
  };
}

export function isColumnarCatalog(data) {
  return Boolean(
    data &&
    typeof data === 'object' &&
    data.format === CATALOG_COLUMNAR_FORMAT &&
    data.tables &&
    Array.isArray(data.atelier) &&
    Array.isArray(data.expressions) &&
    Array.isArray(data.curated)
  );
}

export function encodeCatalogColumnar(catalog) {
  if (isColumnarCatalog(catalog)) return cloneVal(catalog);
  const src = catalog && typeof catalog === 'object' ? catalog : {};
  const br = makeInternTable();
  const ib = makeInternTable();
  const gn = makeInternTable();
  const cn = makeInternTable();
  const ot = makeInternTable();
  const co = makeInternTable();
  const ed = makeInternTable();
  const ac = makeInternTable();
  const tp = makeInternTable();
  const ht = makeInternTable();
  const bs = makeInternTable();
  const sp = makeInternTable();
  const dp = makeInternTable();
  const mp = makeInternTable();

  const overrides = {};
  const setOvField = (ovKey, field, val) => {
    const entry = overrides[ovKey] || (overrides[ovKey] = {});
    const f = entry.f || (entry.f = {});
    f[field] = cloneVal(val);
  };
  const addOvDel = (ovKey, field) => {
    const entry = overrides[ovKey] || (overrides[ovKey] = {});
    const d = entry.d || (entry.d = []);
    d.push(field);
  };
  const setOvStat = (ovKey, field, val) => {
    const entry = overrides[ovKey] || (overrides[ovKey] = {});
    const s = entry.s || (entry.s = {});
    s[field] = cloneVal(val);
  };
  const addOvStatDel = (ovKey, field) => {
    const entry = overrides[ovKey] || (overrides[ovKey] = {});
    const sd = entry.sd || (entry.sd = []);
    sd.push(field);
  };

  function encodeStats(item, cols, ovKey) {
    const st = item.stats;
    if (!st || typeof st !== 'object' || Array.isArray(st)) {
      cols.ac.push([]);
      cols.tp.push(-1);
      cols.ht.push(-1);
      cols.bs.push(-1);
      cols.mp.push(-1);
      cols.rt.push(0);
      cols.rv.push(0);
      if (HAS_OWN.call(item, 'stats')) setOvField(ovKey, 'stats', st);
      else addOvDel(ovKey, 'stats');
      return;
    }

    if (Array.isArray(st.accords) && st.accords.every(isExactAccordShape)) {
      cols.ac.push(st.accords.map(a => ac.add([a.name, a.color, a.textColor])));
    } else {
      cols.ac.push([]);
      if (HAS_OWN.call(st, 'accords')) setOvStat(ovKey, 'accords', st.accords);
      else addOvStatDel(ovKey, 'accords');
    }

    if (isExactPyramidShape(st.pyramid)) {
      cols.tp.push(tp.add(st.pyramid.top));
      cols.ht.push(ht.add(st.pyramid.heart));
      cols.bs.push(bs.add(st.pyramid.base));
    } else {
      cols.tp.push(-1);
      cols.ht.push(-1);
      cols.bs.push(-1);
      if (HAS_OWN.call(st, 'pyramid')) setOvStat(ovKey, 'pyramid', st.pyramid);
      else addOvStatDel(ovKey, 'pyramid');
    }

    if (isExactMetricsShape(st.metrics)) {
      const m = st.metrics;
      cols.mp.push(mp.add([m.longevity.rating, m.longevity.score, m.sillage.rating, m.sillage.score, m.season, m.dayNight]));
      cols.rt.push(Math.round(m.rating * 10));
      cols.rv.push(m.reviewsCount);
    } else {
      cols.mp.push(-1);
      cols.rt.push(0);
      cols.rv.push(0);
      if (HAS_OWN.call(st, 'metrics')) setOvStat(ovKey, 'metrics', st.metrics);
      else addOvStatDel(ovKey, 'metrics');
    }

    if (!HAS_OWN.call(st, 'brand')) addOvStatDel(ovKey, 'brand');
    else if (st.brand !== item.brand) setOvStat(ovKey, 'brand', st.brand);

    if (!HAS_OWN.call(st, 'perfumeName')) addOvStatDel(ovKey, 'perfumeName');
    else if (st.perfumeName !== item.name) setOvStat(ovKey, 'perfumeName', st.perfumeName);

    for (const k of Object.keys(st)) {
      if (k !== 'brand' && k !== 'perfumeName' && k !== 'accords' && k !== 'pyramid' && k !== 'metrics') {
        setOvStat(ovKey, k, st[k]);
      }
    }
  }

  function encodeDerivedCheck(item, ovKey, stdDefaults, extraIgnoreKeys) {
    for (const [k, defVal] of Object.entries(stdDefaults)) {
      if (!HAS_OWN.call(item, k)) {
        addOvDel(ovKey, k);
      } else if (!deepEqualExact(item[k], defVal)) {
        setOvField(ovKey, k, item[k]);
      }
    }
    for (const k of Object.keys(item)) {
      if (!HAS_OWN.call(stdDefaults, k) && !extraIgnoreKeys.has(k)) {
        setOvField(ovKey, k, item[k]);
      }
    }
  }

  function encodeOilRange(items, code) {
    const meta = RANGE_META[code];
    const hasIb = code === 'e';
    const cols = { id: [], nm: [], br: [], gn: [], cn: [], sp: [], wp: [], ac: [], tp: [], ht: [], bs: [], mp: [], rt: [], rv: [] };
    if (hasIb) cols.ib = [];
    const directKeys = new Set(['id', 'name', 'brand', 'gender', 'concentration', 'sellPrices', 'wholesalePriceBdt', 'stats']);
    if (hasIb) directKeys.add('inspiredBy');

    for (let i = 0; i < items.length; i++) {
      const x = items[i];
      const ovKey = `${code}:${i}`;
      cols.id.push(x.id);
      cols.nm.push(x.name);
      cols.br.push(typeof x.brand === 'string' ? br.add(x.brand) : -1);
      if (typeof x.brand !== 'string') {
        if (HAS_OWN.call(x, 'brand')) setOvField(ovKey, 'brand', x.brand);
        else addOvDel(ovKey, 'brand');
      }
      if (hasIb) {
        if (typeof x.inspiredBy === 'string') cols.ib.push(ib.add(x.inspiredBy));
        else {
          cols.ib.push(-1);
          if (HAS_OWN.call(x, 'inspiredBy')) setOvField(ovKey, 'inspiredBy', x.inspiredBy);
          else addOvDel(ovKey, 'inspiredBy');
        }
      }
      if (typeof x.gender === 'string') cols.gn.push(gn.add(x.gender));
      else {
        cols.gn.push(-1);
        if (HAS_OWN.call(x, 'gender')) setOvField(ovKey, 'gender', x.gender);
        else addOvDel(ovKey, 'gender');
      }
      if (typeof x.concentration === 'string') cols.cn.push(cn.add(x.concentration));
      else {
        cols.cn.push(-1);
        if (HAS_OWN.call(x, 'concentration')) setOvField(ovKey, 'concentration', x.concentration);
        else addOvDel(ovKey, 'concentration');
      }
      const hasExactSp = isExactSellPricesShape(x.sellPrices);
      if (hasExactSp) {
        cols.sp.push(sp.add([x.sellPrices['6ml'], x.sellPrices['30ml'], x.sellPrices['50ml'], x.sellPrices['100ml']]));
      } else {
        cols.sp.push(-1);
        if (HAS_OWN.call(x, 'sellPrices')) setOvField(ovKey, 'sellPrices', x.sellPrices);
        else addOvDel(ovKey, 'sellPrices');
      }
      if (x.wholesalePriceBdt === null || typeof x.wholesalePriceBdt === 'number') {
        cols.wp.push(x.wholesalePriceBdt);
      } else {
        cols.wp.push(null);
        if (HAS_OWN.call(x, 'wholesalePriceBdt')) setOvField(ovKey, 'wholesalePriceBdt', x.wholesalePriceBdt);
        else addOvDel(ovKey, 'wholesalePriceBdt');
      }
      if (!HAS_OWN.call(x, 'wholesalePriceBdt')) addOvDel(ovKey, 'wholesalePriceBdt');
      if (!HAS_OWN.call(x, 'id')) addOvDel(ovKey, 'id');
      if (!HAS_OWN.call(x, 'name')) addOvDel(ovKey, 'name');

      encodeStats(x, cols, ovKey);

      const defaultStarting = hasExactSp ? (x.sellPrices['6ml'] || x.sellPrices['30ml'] || x.sellPrices['50ml']) : null;
      const defaultOriginTier = code === 'a' ? 'Nefertum Atelier' : 'Inspired Expression';
      encodeDerivedCheck(x, ovKey, {
        range: meta.range,
        rangeLabel: meta.label,
        isInspired: meta.inspired,
        inspiredType: meta.inspiredType,
        originRegion: meta.region,
        originTier: defaultOriginTier,
        startingPrice: defaultStarting,
        description: buildTemplateDescription(meta.range, meta.inspired, x.name, x.brand, x.inspiredBy)
      }, directKeys);
    }

    const keys = hasIb
      ? ['id', 'nm', 'br', 'ib', 'gn', 'cn', 'sp', 'wp', 'ac', 'tp', 'ht', 'bs', 'mp', 'rt', 'rv']
      : ['id', 'nm', 'br', 'gn', 'cn', 'sp', 'wp', 'ac', 'tp', 'ht', 'bs', 'mp', 'rt', 'rv'];
    return keys.map(k => cols[k]);
  }

  function encodeCurated(items) {
    const cols = {
      id: [], nm: [], br: [], ib: [], is: [], co: [], ot: [], bm: [], cn: [], ed: [], gn: [],
      pr: [], rp: [], dp: [], ac: [], tp: [], ht: [], bs: [], mp: [], rt: [], rv: []
    };
    const directKeys = new Set([
      'id', 'name', 'brand', 'inspiredBy', 'isInspired', 'categoryOrigin', 'originTier',
      'bottleSizeMl', 'concentration', 'edition', 'gender', 'sellPriceBdt', 'regularPriceBdt',
      'decantPrices', 'stats', 'variants', 'hasTesterAvailable'
    ]);

    const familyMap = new Map();
    for (let i = 0; i < items.length; i++) {
      const x = items[i];
      const fk = HAS_OWN.call(x, 'familyKey') ? x.familyKey : computeCatalogFamilyKey(x.brand, x.name);
      if (!familyMap.has(fk)) familyMap.set(fk, []);
      familyMap.get(fk).push(x);
    }

    for (let i = 0; i < items.length; i++) {
      const x = items[i];
      const ovKey = `c:${i}`;
      cols.id.push(x.id);
      cols.nm.push(x.name);
      cols.br.push(typeof x.brand === 'string' ? br.add(x.brand) : -1);
      if (typeof x.brand !== 'string') {
        if (HAS_OWN.call(x, 'brand')) setOvField(ovKey, 'brand', x.brand);
        else addOvDel(ovKey, 'brand');
      }
      if (typeof x.inspiredBy === 'string') {
        cols.ib.push(x.inspiredBy === '' ? -1 : ib.add(x.inspiredBy));
      } else {
        cols.ib.push(-1);
        if (HAS_OWN.call(x, 'inspiredBy')) setOvField(ovKey, 'inspiredBy', x.inspiredBy);
        else addOvDel(ovKey, 'inspiredBy');
      }
      const isInsp = Boolean(x.isInspired);
      cols.is.push(isInsp ? 1 : 0);
      if (HAS_OWN.call(x, 'isInspired') && typeof x.isInspired !== 'boolean') {
        setOvField(ovKey, 'isInspired', x.isInspired);
      } else if (!HAS_OWN.call(x, 'isInspired')) {
        addOvDel(ovKey, 'isInspired');
      }
      if (typeof x.categoryOrigin === 'string') cols.co.push(co.add(x.categoryOrigin));
      else {
        cols.co.push(-1);
        if (HAS_OWN.call(x, 'categoryOrigin')) setOvField(ovKey, 'categoryOrigin', x.categoryOrigin);
        else addOvDel(ovKey, 'categoryOrigin');
      }
      if (typeof x.originTier === 'string') cols.ot.push(ot.add(x.originTier));
      else {
        cols.ot.push(-1);
        if (HAS_OWN.call(x, 'originTier')) setOvField(ovKey, 'originTier', x.originTier);
        else addOvDel(ovKey, 'originTier');
      }
      cols.bm.push(x.bottleSizeMl === null || typeof x.bottleSizeMl === 'number' ? x.bottleSizeMl : null);
      if (!HAS_OWN.call(x, 'bottleSizeMl')) addOvDel(ovKey, 'bottleSizeMl');
      else if (x.bottleSizeMl !== null && typeof x.bottleSizeMl !== 'number') setOvField(ovKey, 'bottleSizeMl', x.bottleSizeMl);

      if (typeof x.concentration === 'string') cols.cn.push(cn.add(x.concentration));
      else {
        cols.cn.push(-1);
        if (HAS_OWN.call(x, 'concentration')) setOvField(ovKey, 'concentration', x.concentration);
        else addOvDel(ovKey, 'concentration');
      }
      if (typeof x.edition === 'string') cols.ed.push(ed.add(x.edition));
      else {
        cols.ed.push(-1);
        if (HAS_OWN.call(x, 'edition')) setOvField(ovKey, 'edition', x.edition);
        else addOvDel(ovKey, 'edition');
      }
      if (typeof x.gender === 'string') cols.gn.push(gn.add(x.gender));
      else {
        cols.gn.push(-1);
        if (HAS_OWN.call(x, 'gender')) setOvField(ovKey, 'gender', x.gender);
        else addOvDel(ovKey, 'gender');
      }
      cols.pr.push(x.sellPriceBdt === null || typeof x.sellPriceBdt === 'number' ? x.sellPriceBdt : null);
      if (!HAS_OWN.call(x, 'sellPriceBdt')) addOvDel(ovKey, 'sellPriceBdt');
      else if (x.sellPriceBdt !== null && typeof x.sellPriceBdt !== 'number') setOvField(ovKey, 'sellPriceBdt', x.sellPriceBdt);

      cols.rp.push(x.regularPriceBdt === null || typeof x.regularPriceBdt === 'number' ? x.regularPriceBdt : null);
      if (!HAS_OWN.call(x, 'regularPriceBdt')) addOvDel(ovKey, 'regularPriceBdt');
      else if (x.regularPriceBdt !== null && typeof x.regularPriceBdt !== 'number') setOvField(ovKey, 'regularPriceBdt', x.regularPriceBdt);

      const hasExactDp = isExactDecantPricesShape(x.decantPrices);
      if (x.decantPrices === null) {
        cols.dp.push(-1);
      } else if (hasExactDp) {
        cols.dp.push(dp.add([x.decantPrices['5ml'], x.decantPrices['10ml']]));
      } else {
        cols.dp.push(-1);
        if (HAS_OWN.call(x, 'decantPrices')) setOvField(ovKey, 'decantPrices', x.decantPrices);
        else addOvDel(ovKey, 'decantPrices');
      }
      if (!HAS_OWN.call(x, 'id')) addOvDel(ovKey, 'id');
      if (!HAS_OWN.call(x, 'name')) addOvDel(ovKey, 'name');

      encodeStats(x, cols, ovKey);

      const defaultFk = computeCatalogFamilyKey(x.brand, x.name);
      const defaultSize = `${x.bottleSizeMl}ML`;
      const defaultStarting = hasExactDp ? x.decantPrices['5ml'] : x.sellPriceBdt;
      encodeDerivedCheck(x, ovKey, {
        familyKey: defaultFk,
        rawName: x.name,
        inspiredType: isInsp ? 'imported_clone' : 'none',
        originRegion: 'Imported',
        size: defaultSize,
        hasTester: x.edition === 'Tester Bottle',
        range: 'curated',
        rangeLabel: 'Curated (Authentic)',
        priceOnRequest: x.sellPriceBdt === null,
        startingPrice: defaultStarting,
        description: buildTemplateDescription('curated', isInsp, x.name, x.brand, x.inspiredBy)
      }, directKeys);

      const actualFk = HAS_OWN.call(x, 'familyKey') ? x.familyKey : defaultFk;
      const siblings = familyMap.get(actualFk) || [x];
      const expectedVariants = siblings.map(s => ({
        id: s.id,
        edition: s.edition,
        size: HAS_OWN.call(s, 'size') ? s.size : `${s.bottleSizeMl}ML`,
        bottleSizeMl: s.bottleSizeMl,
        concentration: s.concentration,
        price: s.sellPriceBdt,
        regularPrice: s.regularPriceBdt,
        hasDecants: Boolean(s.decantPrices)
      }));
      const expectedHasTesterAvail = siblings.some(s => (HAS_OWN.call(s, 'hasTester') ? Boolean(s.hasTester) : s.edition === 'Tester Bottle'));

      if (!HAS_OWN.call(x, 'variants')) addOvDel(ovKey, 'variants');
      else if (!deepEqualExact(x.variants, expectedVariants)) setOvField(ovKey, 'variants', x.variants);

      if (!HAS_OWN.call(x, 'hasTesterAvailable')) addOvDel(ovKey, 'hasTesterAvailable');
      else if (x.hasTesterAvailable !== expectedHasTesterAvail) setOvField(ovKey, 'hasTesterAvailable', x.hasTesterAvailable);
    }

    const keys = [
      'id', 'nm', 'br', 'ib', 'is', 'co', 'ot', 'bm', 'cn', 'ed', 'gn',
      'pr', 'rp', 'dp', 'ac', 'tp', 'ht', 'bs', 'mp', 'rt', 'rv'
    ];
    return keys.map(k => cols[k]);
  }

  const atelierCols = encodeOilRange(Array.isArray(src.atelier) ? src.atelier : [], 'a');
  const expressionsCols = encodeOilRange(Array.isArray(src.expressions) ? src.expressions : [], 'e');
  const curatedCols = encodeCurated(Array.isArray(src.curated) ? src.curated : []);

  const out = {
    format: CATALOG_COLUMNAR_FORMAT,
    cols: COL_SPEC,
    tables: {
      br: br.arr,
      ib: ib.arr,
      gn: gn.arr,
      cn: cn.arr,
      ot: ot.arr,
      co: co.arr,
      ed: ed.arr,
      ac: ac.arr,
      tp: tp.arr,
      ht: ht.arr,
      bs: bs.arr,
      sp: sp.arr,
      dp: dp.arr,
      mp: mp.arr
    },
    atelier: atelierCols,
    expressions: expressionsCols,
    curated: curatedCols
  };
  if (Object.keys(overrides).length > 0) out.overrides = overrides;
  return out;
}

function hydrateColumnarCatalogData(data) {
  if (!isColumnarCatalog(data)) return data;
  const t = data.tables;
  const overrides = data.overrides || null;

  function hydrateStats(name, brand, acIdxArr, tpIdx, htIdx, bsIdx, mpIdx, rt10, rv, ov) {
    const accords = new Array(acIdxArr.length);
    for (let j = 0; j < acIdxArr.length; j++) {
      const tuple = t.ac[acIdxArr[j]];
      accords[j] = {
        name: tuple[0],
        weight: ACCORD_WEIGHTS[j] !== undefined ? ACCORD_WEIGHTS[j] : Math.max(10, 100 - j * 15),
        color: tuple[1],
        textColor: tuple[2]
      };
    }
    const mpTuple = mpIdx >= 0 ? t.mp[mpIdx] : null;
    const stats = {
      brand,
      perfumeName: name,
      accords,
      pyramid: tpIdx >= 0 ? { top: t.tp[tpIdx], heart: t.ht[htIdx], base: t.bs[bsIdx] } : null,
      metrics: mpTuple ? {
        longevity: { rating: mpTuple[0], score: mpTuple[1] },
        sillage: { rating: mpTuple[2], score: mpTuple[3] },
        season: mpTuple[4],
        dayNight: mpTuple[5],
        rating: rt10 / 10,
        reviewsCount: rv
      } : null
    };
    if (ov) {
      if (ov.s) {
        for (const k of Object.keys(ov.s)) stats[k] = cloneVal(ov.s[k]);
      }
      if (ov.sd) {
        for (const k of ov.sd) delete stats[k];
      }
    }
    return stats;
  }

  function applyOverrides(item, ov, skipKeys) {
    if (!ov) return;
    if (ov.f) {
      for (const k of Object.keys(ov.f)) {
        if (skipKeys && skipKeys.has(k)) continue;
        item[k] = cloneVal(ov.f[k]);
      }
    }
    if (ov.d) {
      for (const k of ov.d) {
        if (skipKeys && skipKeys.has(k)) continue;
        delete item[k];
      }
    }
  }

  function hydrateOilRange(cols, code) {
    const meta = RANGE_META[code];
    const hasIb = code === 'e';
    const n = cols[0].length;
    const items = new Array(n);
    const base = hasIb ? 1 : 0;
    const defaultTier = code === 'a' ? 'Nefertum Atelier' : 'Inspired Expression';

    for (let i = 0; i < n; i++) {
      const ov = overrides ? overrides[`${code}:${i}`] : null;
      const id = cols[0][i];
      const name = cols[1][i];
      const brand = cols[2][i] >= 0 ? t.br[cols[2][i]] : undefined;
      const inspiredBy = hasIb ? (cols[3][i] >= 0 ? t.ib[cols[3][i]] : undefined) : undefined;
      const gender = cols[3 + base][i] >= 0 ? t.gn[cols[3 + base][i]] : undefined;
      const concentration = cols[4 + base][i] >= 0 ? t.cn[cols[4 + base][i]] : undefined;
      const spIdx = cols[5 + base][i];
      const sellPrices = spIdx >= 0 ? (() => {
        const s = t.sp[spIdx];
        return { '6ml': s[0], '30ml': s[1], '50ml': s[2], '100ml': s[3] };
      })() : null;
      const wholesalePriceBdt = cols[6 + base][i];

      const item = {
        id,
        name,
        brand
      };
      if (hasIb) item.inspiredBy = inspiredBy;
      item.range = meta.range;
      item.rangeLabel = meta.label;
      item.isInspired = meta.inspired;
      item.inspiredType = meta.inspiredType;
      item.originRegion = meta.region;
      item.gender = gender;
      item.concentration = concentration;
      item.originTier = defaultTier;
      item.sellPrices = sellPrices;
      item.wholesalePriceBdt = wholesalePriceBdt;
      item.startingPrice = sellPrices ? (sellPrices['6ml'] || sellPrices['30ml'] || sellPrices['50ml']) : null;
      item.stats = hydrateStats(
        name,
        brand,
        cols[7 + base][i],
        cols[8 + base][i],
        cols[9 + base][i],
        cols[10 + base][i],
        cols[11 + base][i],
        cols[12 + base][i],
        cols[13 + base][i],
        ov
      );
      item.description = buildTemplateDescription(meta.range, meta.inspired, name, brand, inspiredBy);
      applyOverrides(item, ov, null);
      items[i] = item;
    }
    return items;
  }

  function hydrateCurated(cols) {
    const n = cols[0].length;
    const items = new Array(n);
    const familyMap = new Map();
    const lateKeys = new Set(['variants', 'hasTesterAvailable']);

    for (let i = 0; i < n; i++) {
      const ov = overrides ? overrides[`c:${i}`] : null;
      const id = cols[0][i];
      const name = cols[1][i];
      const brand = cols[2][i] >= 0 ? t.br[cols[2][i]] : undefined;
      const ibIdx = cols[3][i];
      const inspiredBy = ibIdx >= 0 ? t.ib[ibIdx] : '';
      const isInspired = cols[4][i] === 1;
      const categoryOrigin = cols[5][i] >= 0 ? t.co[cols[5][i]] : undefined;
      const originTier = cols[6][i] >= 0 ? t.ot[cols[6][i]] : undefined;
      const bottleSizeMl = cols[7][i];
      const concentration = cols[8][i] >= 0 ? t.cn[cols[8][i]] : undefined;
      const edition = cols[9][i] >= 0 ? t.ed[cols[9][i]] : undefined;
      const gender = cols[10][i] >= 0 ? t.gn[cols[10][i]] : undefined;
      const sellPriceBdt = cols[11][i];
      const regularPriceBdt = cols[12][i];
      const dpIdx = cols[13][i];
      const decantPrices = dpIdx >= 0 ? (() => {
        const d = t.dp[dpIdx];
        return { '5ml': d[0], '10ml': d[1] };
      })() : null;

      const item = {
        id,
        familyKey: computeCatalogFamilyKey(brand, name),
        rawName: name,
        name,
        brand,
        inspiredBy,
        isInspired,
        inspiredType: isInspired ? 'imported_clone' : 'none',
        originRegion: 'Imported',
        categoryOrigin,
        originTier,
        size: `${bottleSizeMl}ML`,
        bottleSizeMl,
        concentration,
        edition,
        hasTester: edition === 'Tester Bottle',
        gender,
        range: 'curated',
        rangeLabel: 'Curated (Authentic)',
        sellPriceBdt,
        regularPriceBdt,
        priceOnRequest: sellPriceBdt === null,
        decantPrices,
        startingPrice: decantPrices ? decantPrices['5ml'] : sellPriceBdt,
        stats: hydrateStats(
          name,
          brand,
          cols[14][i],
          cols[15][i],
          cols[16][i],
          cols[17][i],
          cols[18][i],
          cols[19][i],
          cols[20][i],
          ov
        ),
        description: buildTemplateDescription('curated', isInspired, name, brand, inspiredBy)
      };
      applyOverrides(item, ov, lateKeys);
      items[i] = item;

      const fk = item.familyKey;
      let fam = familyMap.get(fk);
      if (!fam) {
        fam = [];
        familyMap.set(fk, fam);
      }
      fam.push(item);
    }

    for (let i = 0; i < n; i++) {
      const item = items[i];
      const siblings = familyMap.get(item.familyKey) || [item];
      item.variants = siblings.map(s => ({
        id: s.id,
        edition: s.edition,
        size: s.size,
        bottleSizeMl: s.bottleSizeMl,
        concentration: s.concentration,
        price: s.sellPriceBdt,
        regularPrice: s.regularPriceBdt,
        hasDecants: Boolean(s.decantPrices)
      }));
      item.hasTesterAvailable = siblings.some(s => Boolean(s.hasTester));
      const ov = overrides ? overrides[`c:${i}`] : null;
      if (ov) {
        if (ov.f) {
          if (HAS_OWN.call(ov.f, 'variants')) item.variants = cloneVal(ov.f.variants);
          if (HAS_OWN.call(ov.f, 'hasTesterAvailable')) item.hasTesterAvailable = cloneVal(ov.f.hasTesterAvailable);
        }
        if (ov.d) {
          if (ov.d.includes('variants')) delete item.variants;
          if (ov.d.includes('hasTesterAvailable')) delete item.hasTesterAvailable;
        }
      }
    }

    return items;
  }

  return {
    atelier: hydrateOilRange(data.atelier, 'a'),
    expressions: hydrateOilRange(data.expressions, 'e'),
    curated: hydrateCurated(data.curated)
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ACCORD_PALETTE,
    getAccessibleAccordStyle,
    parseAccordsFromPipedString,
    hydrateCatalogItem,
    hydrateCatalogData,
    dehydrateCatalogItem,
    dehydrateCatalogData,
    CATALOG_COLUMNAR_FORMAT,
    isColumnarCatalog,
    encodeCatalogColumnar
  };
}
