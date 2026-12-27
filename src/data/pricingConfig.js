/**
 * NEFERTUM LUXURY COMMERCE — CENTRALIZED PRICING CONFIGURATION & RETAIL MARKUP ENGINE
 * 
 * CRITICAL CONFIDENTIALITY RULE:
 * This module and all cost calculations reside strictly in the internal data layer.
 * Raw supplier cost prices and supplier names (Farhan Perfumes, Fragrantica Bangladesh)
 * must NEVER be sent or displayed on the public customer storefront.
 */

export const pricingConfig = {
  // Farhan-sourced perfumes: Expressions (Inspired) & Atelier (Custom)
  farhan: {
    baseMarkupRates: {
      '6ml': 0.55,   // 55% markup on 6ml entry sizes
      '30ml': 0.50,  // 50% markup on 30ml
      '50ml': 0.50,  // 50% markup on 50ml
      '100ml': 0.45, // 45% markup on 100ml (configurable up to 0.50)
      default: 0.50  // Fallback / wholesale / bulk
    },
    anchors: {
      '6ml': 250,    // Target anchor for 6ml entry flacons
      '30ml': 650,   // Target anchor for 30ml travel flacons
      '50ml': 850,   // Target anchor for 50ml standard flacons
      '100ml': 1500  // Target anchor for 100ml grand flacons (configurable, e.g. 1500–1650)
    },
    compressionFactor: 0.30,          // Tunable soft compression (default 0.30)
    minMarkupFloor: 0.45,             // 45% minimum margin floor
    outlierThresholdMultiplier: 2.0,  // Luxury pure oils (cost/base > 2.0x anchor) skip compression
    rounding: 50,                     // Strict nearest-৳ 50 rounding (never nearest 10)
    wholesaleMarkup: 0.15,            // Bulk 1kg wholesale margin
    customBlendSurcharge: 250         // Atelier bespoke compounding fee
  },

  // Range aliases routing through the central Farhan settings
  get expressions() {
    return this.farhan;
  },

  get atelier() {
    return this.farhan;
  },

  // Curated (Authentic) retail markup: 10% - 20% over cost with light within-tier clustering
  curated: {
    baseMarkupRate: 0.15,      // ~15% base markup
    minMarkupRate: 0.10,       // 10% corridor floor
    maxMarkupRate: 0.20,       // 20% corridor ceiling
    compressionFactor: 0.20,   // Tunable light clustering within tier (0.15–0.25)
    tierAnchors: {
      'Middle Eastern Dupe / Clone Houses': 3250,
      'Arabian / UAE & Saudi Luxury': 3850,
      'Original Designer': 5850,
      'Original Niche & Luxury': 8800,
      'Miniature / Travel (<=20ml)': 1450,
      default: 4500
    },
    rounding: 50,              // Strict nearest-৳ 50 rounding (never nearest 10)
    get defaultMarkup() {
      return this.baseMarkupRate;
    },
    decant: {
      size5ml: { multiplier: 1.25, atomizerFee: 100 },
      size10ml: { multiplier: 1.20, atomizerFee: 150 }
    }
  }
};

/**
 * Nearest-৳ 50 Rounding Helper
 * Implemented as Math.round(amount / 50) * 50
 * Every retail price strictly ends in 00 or 50.
 */
export function roundToNearest50(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return null;
  return Math.round(amount / 50) * 50;
}

const BDT_FORMATTER = new Intl.NumberFormat('en-IN');

/**
 * Strict Bangladeshi Taka (৳) Formatter
 * @param {number|string|null} value - Numeric amount in BDT
 * @param {Object} [options]
 * @param {boolean} [options.perMl=false] - If true, formats as "৳XX.XX/ml"
 * @param {string} [options.fallback="Price TBA"] - Fallback string for null/NaN/unpriced items
 * @returns {string} Formatted BDT string
 */
export function formatBDT(value, { perMl = false, fallback = 'Price TBA' } = {}) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || isNaN(num) || num <= 0) return fallback;

  if (perMl) {
    return `৳${num.toFixed(2)}/ml`;
  }
  return `৳${BDT_FORMATTER.format(Math.round(num))}`;
}

/**
 * Generic rounding helper ensuring step >= 50 for Farhan & Curated items
 */
export function roundToNearest(val, step = 50) {
  if (val === null || val === undefined || isNaN(val)) return null;
  const safeStep = Math.max(1, step);
  return Math.round(val / safeStep) * safeStep;
}

/**
 * 4-Step Retail Selling Price Calculation Pipeline for Farhan-sourced Perfumes:
 * 1. baseMarkedUp = costPriceBdt * (1 + markupRate)
 * 2. Apply soft compression toward size anchor:
 *    blended = baseMarkedUp + compressionFactor * (anchorPriceBdt - baseMarkedUp)
 *    (Skipped for extreme luxury outliers like Dehn Al Oud Pure, Mohsin Shamama, Ruh Khus)
 * 3. Enforce minimum margin floor: Math.max(blended, costPriceBdt * (1 + minMarkupFloor))
 * 4. Pass result through roundToNearest50(...) so prices end cleanly in 00 or 50
 */
export function calculateFarhanSellPrice(costPriceBdt, size = '50ml', customConfig = null) {
  if (!costPriceBdt || costPriceBdt <= 0) return null;

  const cfg = customConfig ? { ...pricingConfig.farhan, ...customConfig } : pricingConfig.farhan;
  const markupRate = cfg.baseMarkupRates[size] ?? cfg.baseMarkupRates.default;
  const baseMarkedUp = costPriceBdt * (1 + markupRate);

  const anchorPriceBdt = cfg.anchors[size] ?? null;
  let blended = baseMarkedUp;

  // Outlier detection: if base marked-up price exceeds anchor * outlierThresholdMultiplier, skip compression
  const isOutlier = anchorPriceBdt !== null && (baseMarkedUp > anchorPriceBdt * cfg.outlierThresholdMultiplier);

  if (anchorPriceBdt !== null && !isOutlier) {
    blended = baseMarkedUp + cfg.compressionFactor * (anchorPriceBdt - baseMarkedUp);
  }

  // Enforce minimum margin floor
  const marginFloor = costPriceBdt * (1 + cfg.minMarkupFloor);
  const priceBeforeRounding = Math.max(blended, marginFloor);

  let finalPrice = roundToNearest50(priceBeforeRounding);
  // Ensure rounding never drops final retail price below the margin floor
  if (finalPrice !== null && finalPrice < marginFloor) {
    finalPrice = Math.ceil(marginFloor / 50) * 50;
  }

  return finalPrice;
}

/**
 * Compute retail selling price for Expressions (Inspired)
 */
export function calculateExpressionSellPrice(costPriceBdt, size = '50ml', customConfig = null) {
  return calculateFarhanSellPrice(costPriceBdt, size, customConfig);
}

/**
 * Compute retail selling price for Atelier (Custom)
 */
export function calculateAtelierSellPrice(costPriceBdt, size = '50ml', customConfig = null) {
  return calculateFarhanSellPrice(costPriceBdt, size, customConfig);
}

/**
 * Compute retail selling price for Curated Authentic bottles (Fragrantica Bangladesh 2026 catalog)
 * Applies 10%–20% retail markup corridor (~15% average) with light within-tier clustering,
 * clamped strictly within [costPriceBdt * (1 + minMarkupRate), costPriceBdt * (1 + maxMarkupRate)],
 * and rounded cleanly to nearest ৳ 50.
 */
export function calculateCuratedSellPrice(costPriceBdt, optionsOrTier = null, customConfig = null) {
  if (!costPriceBdt || costPriceBdt <= 0) return null;

  const cfg = customConfig ? { ...pricingConfig.curated, ...customConfig } : pricingConfig.curated;

  let tier = 'default';
  if (typeof optionsOrTier === 'string') {
    tier = optionsOrTier;
  } else if (optionsOrTier && typeof optionsOrTier === 'object') {
    if (optionsOrTier.tier) {
      tier = optionsOrTier.tier;
    } else if (optionsOrTier.bottleSizeMl && optionsOrTier.bottleSizeMl <= 20) {
      tier = 'Miniature / Travel (<=20ml)';
    }
  }

  // Infer tier from cost if not explicitly provided or recognized
  if (!cfg.tierAnchors || !cfg.tierAnchors[tier]) {
    if (costPriceBdt <= 1500) tier = 'Miniature / Travel (<=20ml)';
    else if (costPriceBdt <= 3000) tier = 'Middle Eastern Dupe / Clone Houses';
    else if (costPriceBdt <= 4500) tier = 'Arabian / UAE & Saudi Luxury';
    else if (costPriceBdt <= 7000) tier = 'Original Designer';
    else tier = 'Original Niche & Luxury';
  }

  const anchor = (cfg.tierAnchors && cfg.tierAnchors[tier]) ?? cfg.tierAnchors?.default ?? 4500;
  const baseMarkupRate = cfg.baseMarkupRate ?? 0.15;
  const minMarkupRate = cfg.minMarkupRate ?? 0.10;
  const maxMarkupRate = cfg.maxMarkupRate ?? 0.20;
  const compressionFactor = cfg.compressionFactor ?? 0.20;

  // 1. Base markup (~15%)
  const baseMarkedUp = costPriceBdt * (1 + baseMarkupRate);

  // 2. Light within-tier clustering
  const blended = baseMarkedUp + compressionFactor * (anchor - baseMarkedUp);

  // 3. Strict 10%–20% corridor clamping before rounding
  const minBound = costPriceBdt * (1 + minMarkupRate);
  const maxBound = costPriceBdt * (1 + maxMarkupRate);
  const clamped = Math.min(Math.max(blended, minBound), maxBound);

  // 4. Pass through roundToNearest50(...)
  let finalPrice = roundToNearest50(clamped);

  // 5. Ensure rounded price strictly stays within [cost * (1 + minMarkupRate), cost * (1 + maxMarkupRate)]
  const min50 = Math.ceil(minBound / 50) * 50;
  const max50 = Math.floor(maxBound / 50) * 50;
  if (finalPrice !== null) {
    if (finalPrice < min50) finalPrice = min50;
    if (finalPrice > max50) finalPrice = max50;
  }

  return finalPrice;
}

/**
 * Compute regular retail price when a discount exists
 */
export function calculateCuratedRegularPrice(regularCostPriceBdt, optionsOrTier = null, customConfig = null) {
  if (!regularCostPriceBdt || regularCostPriceBdt <= 0) return null;
  return calculateCuratedSellPrice(regularCostPriceBdt, optionsOrTier, customConfig);
}

/**
 * Calculate dynamic 5ml and 10ml decant prices from full bottle retail sell price
 */
export function calculateDecantPrices(sellPriceBdt, bottleSizeMl) {
  if (!sellPriceBdt || !bottleSizeMl || bottleSizeMl < 15) return null;
  const retailPerMl = sellPriceBdt / bottleSizeMl;
  const p5 = roundToNearest50(retailPerMl * 5 * pricingConfig.curated.decant.size5ml.multiplier + pricingConfig.curated.decant.size5ml.atomizerFee);
  const p10 = roundToNearest50(retailPerMl * 10 * pricingConfig.curated.decant.size10ml.multiplier + pricingConfig.curated.decant.size10ml.atomizerFee);
  return {
    '5ml': p5 || 0,
    '10ml': p10 || 0
  };
}

/**
 * Custom Blend calculator for Atelier combinations
 */
export function calculateCustomBlendPrice(selectedOils, size = '30ml') {
  if (!Array.isArray(selectedOils) || selectedOils.length === 0) return null;
  const valid = selectedOils.filter(o => o && o.costs && o.costs[size]);
  if (valid.length === 0) return null;
  const avgCost = valid.reduce((acc, curr) => acc + curr.costs[size], 0) / valid.length;
  const baseSell = calculateAtelierSellPrice(avgCost, size);
  if (!baseSell) return null;
  return roundToNearest50(baseSell + (pricingConfig.atelier.customBlendSurcharge || 250));
}

// CommonJS compatibility export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    pricingConfig,
    roundToNearest50,
    roundToNearest,
    formatBDT,
    calculateFarhanSellPrice,
    calculateExpressionSellPrice,
    calculateAtelierSellPrice,
    calculateCuratedSellPrice,
    calculateCuratedRegularPrice,
    calculateDecantPrices,
    calculateCustomBlendPrice
  };
}
