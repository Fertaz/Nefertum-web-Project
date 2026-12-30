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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ACCORD_PALETTE,
    getAccessibleAccordStyle,
    parseAccordsFromPipedString,
    hydrateCatalogItem,
    hydrateCatalogData,
    dehydrateCatalogItem,
    dehydrateCatalogData
  };
}
