/**
 * NEFERTUM LUXURY COMMERCE — CENTRALIZED PRICING CONFIGURATION & RETAIL MARKUP ENGINE
 * 
 * CRITICAL CONFIDENTIALITY RULE:
 * This file and all cost calculations reside strictly on the backend / internal data layer.
 * Raw supplier cost prices and supplier names (Farhan Perfumes, Fragrantica Bangladesh)
 * are NEVER sent or displayed on the public customer storefront.
 */

export const pricingConfig = {
  // Expressions (Inspired) markup: 45% - 55% over cost, default average 50%
  // 55% on 6ml, 50% on 30ml/50ml, 45% on 100ml -> average 50%
  expressions: {
    defaultMarkup: 0.50,
    sizeMarkups: {
      '6ml': 0.55,
      '30ml': 0.50,
      '50ml': 0.50,
      '100ml': 0.45
    },
    rounding: 10, // Round cleanly to nearest ৳ 10
    wholesaleMarkup: 0.15 // Bulk / 1kg trade margin
  },

  // Atelier (Custom) markup: 45% - 55% over cost, default average 50%
  // Exact same 45%-55% retail markup across 6ml, 30ml, 50ml, 100ml
  atelier: {
    defaultMarkup: 0.50,
    sizeMarkups: {
      '6ml': 0.55,
      '30ml': 0.50,
      '50ml': 0.50,
      '100ml': 0.45
    },
    rounding: 10, // Round cleanly to nearest ৳ 10
    wholesaleMarkup: 0.15,
    customBlendSurcharge: 250 // Bespoke formulation laboratory fee in BDT
  },

  // Curated (Authentic) retail markup: 10% - 20% over cost, tiered default
  // 18% for < ৳ 4,000, 15% for ৳ 4,000–৳ 10,000, and 12% for luxury/niche > ৳ 10,000
  curated: {
    defaultMarkup: 0.15,
    tieredMarkups: [
      { maxCost: 3999, markup: 0.18 },       // < ৳4,000: 18% (e.g. Afnan 9PM / Hawas entry dupes)
      { maxCost: 10000, markup: 0.15 },      // ৳4,000 - ৳10,000: 15%
      { maxCost: Infinity, markup: 0.12 }   // > ৳10,000: 12% (luxury / niche flacons)
    ],
    rounding: 50, // Round cleanly to nearest ৳ 50
    decant: {
      size5ml: { multiplier: 1.25, atomizerFee: 100 },
      size10ml: { multiplier: 1.20, atomizerFee: 150 }
    }
  }
};

/**
 * Cleanly round to nearest step (e.g. 10 or 50)
 */
export function roundToNearest(val, step) {
  if (val === null || val === undefined || isNaN(val)) return null;
  return Math.round(val / step) * step;
}

/**
 * Compute retail selling price for Expressions & Atelier (rounded to nearest ৳ 10)
 */
export function calculateExpressionSellPrice(costPriceBdt, size = '50ml') {
  if (!costPriceBdt || costPriceBdt <= 0) return null;
  const markup = pricingConfig.expressions.sizeMarkups[size] ?? pricingConfig.expressions.defaultMarkup;
  const rawSell = costPriceBdt * (1 + markup);
  return roundToNearest(rawSell, pricingConfig.expressions.rounding);
}

export function calculateAtelierSellPrice(costPriceBdt, size = '50ml') {
  if (!costPriceBdt || costPriceBdt <= 0) return null;
  const markup = pricingConfig.atelier.sizeMarkups[size] ?? pricingConfig.atelier.defaultMarkup;
  const rawSell = costPriceBdt * (1 + markup);
  return roundToNearest(rawSell, pricingConfig.atelier.rounding);
}

/**
 * Compute retail selling price for Curated Authentic bottles (rounded to nearest ৳ 50)
 */
export function calculateCuratedSellPrice(costPriceBdt) {
  if (!costPriceBdt || costPriceBdt <= 0) return null;
  let markup = pricingConfig.curated.defaultMarkup;
  for (const tier of pricingConfig.curated.tieredMarkups) {
    if (costPriceBdt <= tier.maxCost) {
      markup = tier.markup;
      break;
    }
  }
  const rawSell = costPriceBdt * (1 + markup);
  return roundToNearest(rawSell, pricingConfig.curated.rounding);
}

/**
 * Compute regular retail price when a discount exists
 */
export function calculateCuratedRegularPrice(regularCostPriceBdt) {
  if (!regularCostPriceBdt || regularCostPriceBdt <= 0) return null;
  return calculateCuratedSellPrice(regularCostPriceBdt);
}

/**
 * Calculate dynamic 5ml and 10ml decant prices from full bottle retail sell price:
 * retailPerMl = sellPriceBdt / bottleSizeMl
 * 5ml Decant = roundToNearest50(retailPerMl * 5 * 1.25 + 100)
 * 10ml Decant = roundToNearest50(retailPerMl * 10 * 1.20 + 150)
 */
export function calculateDecantPrices(sellPriceBdt, bottleSizeMl) {
  if (!sellPriceBdt || !bottleSizeMl || bottleSizeMl < 15) return null;
  const retailPerMl = sellPriceBdt / bottleSizeMl;
  const p5 = roundToNearest(retailPerMl * 5 * pricingConfig.curated.decant.size5ml.multiplier + pricingConfig.curated.decant.size5ml.atomizerFee, 50);
  const p10 = roundToNearest(retailPerMl * 10 * pricingConfig.curated.decant.size10ml.multiplier + pricingConfig.curated.decant.size10ml.atomizerFee, 50);
  return {
    '5ml': p5,
    '10ml': p10
  };
}

/**
 * Custom Blend calculator for Atelier
 */
export function calculateCustomBlendPrice(selectedOils, size = '50ml') {
  if (!Array.isArray(selectedOils) || selectedOils.length === 0) return null;
  const valid = selectedOils.filter(o => o && o.costs && o.costs[size]);
  if (valid.length === 0) return null;
  const avgCost = valid.reduce((acc, curr) => acc + curr.costs[size], 0) / valid.length;
  const baseSell = calculateAtelierSellPrice(avgCost, size);
  return (baseSell || 0) + (selectedOils.length > 1 ? pricingConfig.atelier.customBlendSurcharge : 0);
}

// CommonJS compatibility export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    pricingConfig,
    roundToNearest,
    calculateExpressionSellPrice,
    calculateAtelierSellPrice,
    calculateCuratedSellPrice,
    calculateCuratedRegularPrice,
    calculateDecantPrices,
    calculateCustomBlendPrice
  };
}
