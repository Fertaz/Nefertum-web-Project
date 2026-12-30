import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  pricingConfig,
  roundToNearest50,
  roundToNearest,
  formatBDT,
  calculateFarhanSellPrice,
  calculateExpressionSellPrice,
  calculateAtelierSellPrice,
  calculateCustomBlendPrice,
  calculateCuratedSellPrice,
  calculateCuratedRegularPrice,
  calculateDecantPrices
} from '../src/data/pricingConfig.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const catalogService = require('../src/catalogService.js');
const { hydrateCatalogData } = require('../assets/fragranceStats.js');
const { parseCSV } = catalogService;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const CSV_PATH = path.join(ROOT, 'data/nerfertum_catalog_2026_unified.csv');
const HAS_MASTER_CSV = fs.existsSync(CSV_PATH);
const CSV_SKIP_REASON = HAS_MASTER_CSV ? false : 'Private master catalog CSV absent (data/nerfertum_catalog_2026_unified.csv)';

const atelierCatalog = [];
const expressionsCatalog = [];
const curatedCatalog = [];

function classifyOriginTier(brand, rawCategory = '') {
  const b = (brand || '').toUpperCase();
  const c = (rawCategory || '').toUpperCase();

  if (c.includes('DESIGNER') || c.includes('HIGH-STREET') || c.includes('CELEBRITY')) return 'Original Designer';
  if (c.includes('NICHE') || c.includes('ORIGINAL LUXURY')) return 'Original Niche & Luxury';
  if (c.includes('DUPE') || c.includes('CLONE')) return 'Middle Eastern Dupe / Clone Houses';
  if (c.includes('ARABIAN') || c.includes('SAUDI') || c.includes('UAE') || c.includes('KUWAIT')) return 'Arabian / UAE & Saudi Luxury';

  const designerBrands = [
    'DIOR', 'CHRISTIAN DIOR', 'CHANEL', 'GUCCI', 'VERSACE', 'YVES SAINT LAURENT', 'YSL', 'GIORGIO ARMANI',
    'PRADA', 'AZZARO', 'BVLGARI', 'BURBERRY', 'CALVIN KLEIN', 'CAROLINA HERRERA', 'DAVIDOFF', 'DOLCE & GABBANA',
    'HUGO BOSS', 'ISSEY MIYAKE', 'JEAN PAUL GAULTIER', 'PACO RABANNE', 'SALVATORE FERRAGAMO', 'VIKTOR & ROLF',
    'HERMES', 'TOM FORD', 'CARTIER', 'COACH', 'RALPH LAUREN', 'LACOSTE', 'NARCISO RODRIGUEZ', 'MONTBLANC',
    'GIVENCHY', 'CHOPARD', 'VALENTINO', 'KENZO', 'MOSCHINO', 'MUGLER', 'DUNHILL', 'FERRARI', 'ZARA'
  ];
  if (designerBrands.some(db => b.includes(db))) return 'Original Designer';

  const nicheBrands = [
    'AMOUAGE', 'CREED', 'GUERLAIN', 'KILIAN', 'BY KILIAN', 'LALIQUE', 'MAISON FRANCIS KURKDJIAN', 'MANCERA',
    'MONTALE', 'NISHANE', 'ORTO PARISI', 'PARFUMS DE MARLY', 'ROJA', 'ROJA DOVE', 'ROJA PARFUMS', 'SERGE LUTENS',
    'THEODOROS KALOTINIS', 'UNIQUE\'E LUXURY', 'VAN CLEEF & ARPELS', 'XERJOFF', 'BYREDO', 'DIPTYQUE',
    'INITIO', 'PENHALIGON', 'SOSPIRO', 'NASOMATTO', 'FREDERIC MALLE', 'TIZIANA TERENZI', 'ESSENTIAL PARFUMS',
    'BOTANICAE', 'ATTAR COLLECTION'
  ];
  if (nicheBrands.some(nb => b.includes(nb))) return 'Original Niche & Luxury';

  const saudiOrArabian = [
    'AHMED AL MAGHRIBI', 'AL HARAMAIN', 'AJMAL', 'ARABIAN OUD', 'IBRAHIM AL QURASHI', 'GISSAH',
    'KHADLAJ', 'RASASI', 'RAYHAAN', 'SWISS ARABIAN', 'YUSUF BHAI', 'REEF PERFUMES', 'LAVERNE',
    'GHAWALI', 'GULF ORCHID', 'RIIFFS', 'ALEZZ OUD', 'SAATTCO', 'SURATTI'
  ];
  if (saudiOrArabian.some(ab => b.includes(ab))) return 'Arabian / UAE & Saudi Luxury';

  return 'Middle Eastern Dupe / Clone Houses';
}

if (HAS_MASTER_CSV) {
  const csvRows = parseCSV(fs.readFileSync(CSV_PATH, 'utf8'));
  const csvHeader = csvRows[0];

  for (let i = 1; i < csvRows.length; i++) {
    const r = csvRows[i];
    const obj = {};
    csvHeader.forEach((k, idx) => obj[k] = r[idx]);

    if (obj.range === 'atelier') {
      atelierCatalog.push({
        id: obj.catalog_id,
        name: obj.product_name,
        costs: {
          '6ml': obj.cost_price_6ml ? Number(obj.cost_price_6ml) : null,
          '30ml': obj.cost_price_30ml ? Number(obj.cost_price_30ml) : null,
          '50ml': obj.cost_price_50ml ? Number(obj.cost_price_50ml) : null,
          '100ml': obj.cost_price_100ml ? Number(obj.cost_price_100ml) : null,
        },
        sellPrices: {
          '6ml': obj.sell_price_6ml ? Number(obj.sell_price_6ml) : null,
          '30ml': obj.sell_price_30ml ? Number(obj.sell_price_30ml) : null,
          '50ml': obj.sell_price_50ml ? Number(obj.sell_price_50ml) : null,
          '100ml': obj.sell_price_100ml ? Number(obj.sell_price_100ml) : null,
        }
      });
    } else if (obj.range === 'expressions') {
      expressionsCatalog.push({
        id: obj.catalog_id,
        name: obj.product_name,
        costs: {
          '6ml': obj.cost_price_6ml ? Number(obj.cost_price_6ml) : null,
          '30ml': obj.cost_price_30ml ? Number(obj.cost_price_30ml) : null,
          '50ml': obj.cost_price_50ml ? Number(obj.cost_price_50ml) : null,
          '100ml': obj.cost_price_100ml ? Number(obj.cost_price_100ml) : null,
        },
        sellPrices: {
          '6ml': obj.sell_price_6ml ? Number(obj.sell_price_6ml) : null,
          '30ml': obj.sell_price_30ml ? Number(obj.sell_price_30ml) : null,
          '50ml': obj.sell_price_50ml ? Number(obj.sell_price_50ml) : null,
          '100ml': obj.sell_price_100ml ? Number(obj.sell_price_100ml) : null,
        }
      });
    } else if (obj.range === 'curated') {
      const bottleSizeMl = parseInt(obj.size_ml, 10) || 100;
      const isMiniature = bottleSizeMl <= 20;
      const originTier = classifyOriginTier(obj.brand, obj.category_origin);
      const tierKey = isMiniature ? 'Miniature / Travel (<=20ml)' : originTier;

      curatedCatalog.push({
        id: obj.catalog_id,
        name: obj.product_name,
        brand: obj.brand,
        size: `${bottleSizeMl}ML`,
        bottleSizeMl,
        categoryOrigin: obj.category_origin,
        originTier,
        tierKey,
        costPriceBdt: obj.cost_store_price_bdt ? Number(obj.cost_store_price_bdt) : null,
        regularCostBdt: obj.cost_regular_price_bdt ? Number(obj.cost_regular_price_bdt) : null,
        sellPriceBdt: obj.sell_price_bdt ? Number(obj.sell_price_bdt) : null,
        regularPriceBdt: obj.regular_sell_price_bdt ? Number(obj.regular_sell_price_bdt) : null,
        decantPrices: obj.decant_5ml_bdt ? { '5ml': Number(obj.decant_5ml_bdt), '10ml': Number(obj.decant_10ml_bdt) } : null
      });
    }
  }
}

const publicCatalog = hydrateCatalogData(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/publicCatalog.json'), 'utf8')));
const allFarhanItems = [...atelierCatalog, ...expressionsCatalog];

test('roundToNearest50 helper produces exact multiples of ৳ 50 and handles null/undefined', () => {
  assert.strictEqual(roundToNearest50(0), 0);
  assert.strictEqual(roundToNearest50(24), 0);
  assert.strictEqual(roundToNearest50(25), 50);
  assert.strictEqual(roundToNearest50(74), 50);
  assert.strictEqual(roundToNearest50(75), 100);
  assert.strictEqual(roundToNearest50(183.5), 200);
  assert.strictEqual(roundToNearest50(237.75), 250);
  assert.strictEqual(roundToNearest50(667.5), 650);
  assert.strictEqual(roundToNearest50(832.5), 850);
  assert.strictEqual(roundToNearest50(1611.5), 1600);
  assert.strictEqual(roundToNearest50(null), null);
  assert.strictEqual(roundToNearest50(undefined), null);
  assert.strictEqual(roundToNearest50(NaN), null);
});

test('calculateFarhanSellPrice adheres to 4-step pipeline and enforces floor and ৳ 50 rounding', () => {
  // Step 1: Base markup
  // Standard 6ml (cost 100): baseMarkedUp = 100 * 1.55 = 155
  // Anchor = 250. Diff = 95. Blended = 155 + 0.3 * 95 = 183.5 -> 200
  const p6_100 = calculateFarhanSellPrice(100, '6ml');
  assert.strictEqual(p6_100, 200);
  assert.strictEqual(p6_100 % 50, 0);

  // Standard 6ml (cost 150): baseMarkedUp = 150 * 1.55 = 232.5
  // Anchor = 250. Diff = 17.5. Blended = 232.5 + 0.3 * 17.5 = 237.75 -> 250
  const p6_150 = calculateFarhanSellPrice(150, '6ml');
  assert.strictEqual(p6_150, 250);
  assert.strictEqual(p6_150 % 50, 0);

  // Standard 30ml (cost 400): baseMarkedUp = 400 * 1.50 = 600
  // Anchor = 650. Diff = 50. Blended = 600 + 0.3 * 50 = 615 -> 600
  const p30_400 = calculateFarhanSellPrice(400, '30ml');
  assert.strictEqual(p30_400, 600);
  assert.strictEqual(p30_400 % 50, 0);

  // Standard 50ml (cost 550): baseMarkedUp = 550 * 1.50 = 825
  // Anchor = 850. Diff = 25. Blended = 825 + 0.3 * 25 = 832.5 -> 850
  const p50_550 = calculateFarhanSellPrice(550, '50ml');
  assert.strictEqual(p50_550, 850);
  assert.strictEqual(p50_550 % 50, 0);

  // Standard 100ml (cost 1100): baseMarkedUp = 1100 * 1.45 = 1595
  // Anchor = 1500. Diff = -95. Blended = 1595 - 0.3 * 95 = 1566.5.
  // Margin floor = 1100 * 1.45 = 1595. Enforced floor before rounding = max(1566.5, 1595) = 1595.
  // roundToNearest50(1595) with floor protection = 1600.
  const p100_1100 = calculateFarhanSellPrice(1100, '100ml');
  assert.strictEqual(p100_1100, 1600);
  assert.strictEqual(p100_1100 % 50, 0);
});

test('Ultra-rare pure luxury oil outliers skip compression and preserve natural luxury tiering', () => {
  // Dehn Al Oud Pure (6ml cost 3000): baseMarkedUp = 3000 * 1.55 = 4650.
  // 4650 > 250 * 2.0 (500), so it is flagged as outlier and skips compression
  const pDehn6 = calculateFarhanSellPrice(3000, '6ml');
  assert.strictEqual(pDehn6, 4650);
  assert.strictEqual(pDehn6 % 50, 0);
  assert.strictEqual((pDehn6 - 3000) / 3000, 0.55); // exactly 55%

  // Mohsin Shamama (30ml cost 8000): baseMarkedUp = 8000 * 1.50 = 12000.
  const pSham30 = calculateFarhanSellPrice(8000, '30ml');
  assert.strictEqual(pSham30, 12000);
  assert.strictEqual(pSham30 % 50, 0);
  assert.strictEqual((pSham30 - 8000) / 8000, 0.50); // exactly 50%

  // Ruh Khus (50ml cost 8500): baseMarkedUp = 8500 * 1.50 = 12750.
  const pKhus50 = calculateFarhanSellPrice(8500, '50ml');
  assert.strictEqual(pKhus50, 12750);
  assert.strictEqual(pKhus50 % 50, 0);
  assert.strictEqual((pKhus50 - 8500) / 8500, 0.50); // exactly 50%
});

test('Minimum margin floor (minMarkupFloor: 0.45) is strictly respected for all Farhan variants', { skip: CSV_SKIP_REASON }, () => {
  for (const item of allFarhanItems) {
    for (const size of ['6ml', '30ml', '50ml', '100ml']) {
      const cost = item.costs[size];
      const price = item.sellPrices[size];
      if (cost && cost > 0 && price !== null && price !== undefined) {
        const floor = cost * (1 + pricingConfig.farhan.minMarkupFloor);
        assert(
          price >= floor,
          `Margin floor violated for ${item.id} (${item.name}) ${size}: price ${price} < floor ${floor} (cost: ${cost})`
        );
      }
    }
  }
});

test('100% of Farhan retail prices across Expressions & Atelier are exact multiples of ৳ 50', { skip: CSV_SKIP_REASON }, () => {
  let count = 0;
  for (const item of allFarhanItems) {
    for (const size of ['6ml', '30ml', '50ml', '100ml']) {
      const price = item.sellPrices[size];
      if (price !== null && price !== undefined) {
        assert.strictEqual(
          price % 50,
          0,
          `Price for ${item.id} ${size} (${price}) must be exact multiple of 50`
        );
        count++;
      }
    }
  }
  // 639 items * 4 sizes = 2,556 total variant prices
  assert.strictEqual(count, 2556, `Expected 2556 variant prices, checked ${count}`);
});

test('Farhan catalog-wide average markup stays within 45%–55% target window (~50% average)', { skip: CSV_SKIP_REASON }, () => {
  let totalCost = 0;
  let totalRevenue = 0;

  for (const item of allFarhanItems) {
    for (const size of ['6ml', '30ml', '50ml', '100ml']) {
      const cost = item.costs[size];
      const price = item.sellPrices[size];
      if (cost && cost > 0 && price !== null && price !== undefined) {
        totalCost += cost;
        totalRevenue += price;
      }
    }
  }

  // Catalog-wide portfolio markup: (Total Revenue - Total Cost) / Total Cost
  const portfolioMarkup = (totalRevenue - totalCost) / totalCost;
  assert(
    portfolioMarkup >= 0.45 && portfolioMarkup <= 0.55,
    `Portfolio markup must be between 45% and 55%, found: ${(portfolioMarkup * 100).toFixed(2)}%`
  );

  // Base markup rates configured average exactly 50%
  const baseRates = pricingConfig.farhan.baseMarkupRates;
  const avgBaseRate = (baseRates['6ml'] + baseRates['30ml'] + baseRates['50ml'] + baseRates['100ml']) / 4;
  assert.strictEqual(avgBaseRate, 0.50, `Average of base markup rates must be exactly 0.50, found: ${avgBaseRate}`);
});

test('Standard Farhan items within each size tier cluster closely around configured anchor price', { skip: CSV_SKIP_REASON }, () => {
  const anchors = pricingConfig.farhan.anchors;

  for (const size of ['6ml', '30ml', '50ml', '100ml']) {
    const anchor = anchors[size];
    const prices = allFarhanItems
      .map(i => i.sellPrices[size])
      .filter(p => p !== null && p !== undefined && p < anchor * 2.0); // non-outliers

    // Median price should be within ৳ 100 of the anchor
    prices.sort((a, b) => a - b);
    const median = prices[Math.floor(prices.length / 2)];
    assert(
      Math.abs(median - anchor) <= 100,
      `Median price for ${size} (${median}) should cluster near anchor (${anchor})`
    );
  }
});

test('Atelier custom blend price calculation rounds to nearest ৳ 50', () => {
  const sampleOils = [
    { costs: { '30ml': 350 } },
    { costs: { '30ml': 450 } }
  ];
  const blendPrice = calculateCustomBlendPrice(sampleOils, '30ml');
  assert.strictEqual(typeof blendPrice, 'number');
  assert.strictEqual(blendPrice % 50, 0);
  assert(blendPrice > 600, 'Blend price should include base price + ৳250 surcharge');
});

// ================= CURATED (AUTHENTIC) — FRAGRANTICA BANGLADESH 2026 TESTS =================

test('calculateCuratedSellPrice applies ~15% base markup, light within-tier clustering, and strict 10%–20% corridor', () => {
  // 1. Standard Middle Eastern Dupe (cost 2800, tier 'Middle Eastern Dupe / Clone Houses', anchor 3250)
  // base = 2800 * 1.15 = 3220. diff = 30. blended = 3220 + 0.2 * 30 = 3226.
  // corridor: [2800 * 1.10 = 3080, 2800 * 1.20 = 3360].
  // roundToNearest50(3226) = 3250.
  const pDupe = calculateCuratedSellPrice(2800, 'Middle Eastern Dupe / Clone Houses');
  assert.strictEqual(pDupe, 3250);
  assert.strictEqual(pDupe % 50, 0);
  const markupDupe = (pDupe - 2800) / 2800;
  assert(markupDupe >= 0.10 && markupDupe <= 0.20, `Dupe markup ${markupDupe} must be in 10%–20%`);

  // 2. Original Designer (cost 4800, tier 'Original Designer', anchor 5850)
  // base = 4800 * 1.15 = 5520. diff = 330. blended = 5520 + 0.2 * 330 = 5586.
  // corridor: [5280, 5760]. roundToNearest50(5586) = 5600.
  const pDesigner = calculateCuratedSellPrice(4800, 'Original Designer');
  assert.strictEqual(pDesigner, 5600);
  assert.strictEqual(pDesigner % 50, 0);
  const markupDesigner = (pDesigner - 4800) / 4800;
  assert(markupDesigner >= 0.10 && markupDesigner <= 0.20, `Designer markup ${markupDesigner} must be in 10%–20%`);

  // 3. Cheap Miniature (cost 800, tier 'Miniature / Travel (<=20ml)', anchor 1450)
  // base = 800 * 1.15 = 920. diff = 530. blended = 920 + 0.2 * 530 = 1026.
  // corridor: [800 * 1.10 = 880, 800 * 1.20 = 960].
  // blended 1026 clamped to maxBound 960!
  // roundToNearest50(960) = 950.
  const pMini = calculateCuratedSellPrice(800, 'Miniature / Travel (<=20ml)');
  assert.strictEqual(pMini, 950);
  assert.strictEqual(pMini % 50, 0);
  const markupMini = (pMini - 800) / 800;
  assert(markupMini >= 0.10 && markupMini <= 0.20, `Mini markup ${markupMini} must be in 10%–20%`);

  // 4. Ultra-luxury Niche Flacon (cost 16000, tier 'Original Niche & Luxury', anchor 8800)
  // base = 16000 * 1.15 = 18400. diff = -9600. blended = 18400 - 1920 = 16480.
  // corridor: [16000 * 1.10 = 17600, 16000 * 1.20 = 19200].
  // blended 16480 clamped to minBound 17600!
  // roundToNearest50(17600) = 17600.
  const pNiche = calculateCuratedSellPrice(16000, 'Original Niche & Luxury');
  assert.strictEqual(pNiche, 17600);
  assert.strictEqual(pNiche % 50, 0);
  const markupNiche = (pNiche - 16000) / 16000;
  assert(markupNiche >= 0.10 && markupNiche <= 0.20, `Niche markup ${markupNiche} must be in 10%–20%`);

  // 5. Handles null/undefined/0 safely
  assert.strictEqual(calculateCuratedSellPrice(null), null);
  assert.strictEqual(calculateCuratedSellPrice(undefined), null);
  assert.strictEqual(calculateCuratedSellPrice(0), null);
});

test('100% of non-decant Curated authentic retail prices are exact multiples of ৳ 50', { skip: CSV_SKIP_REASON }, () => {
  let pricedCount = 0;
  for (const item of curatedCatalog) {
    if (item.sellPriceBdt !== null && item.sellPriceBdt !== undefined) {
      assert.strictEqual(
        item.sellPriceBdt % 50,
        0,
        `Item ${item.id} (${item.name}) price ${item.sellPriceBdt} must be exact multiple of ৳ 50`
      );
      pricedCount++;
    }
  }
  // Exactly 1,434 items have valid cost prices; 5 are blank / "Price on Request"
  assert.strictEqual(pricedCount, 1434, `Expected 1434 priced items, verified ${pricedCount}`);
});

test('100% of Curated authentic retail prices strictly satisfy the 10%–20% retail markup bounds', { skip: CSV_SKIP_REASON }, () => {
  let checked = 0;
  for (const item of curatedCatalog) {
    const cost = item.costPriceBdt;
    const price = item.sellPriceBdt;
    if (cost && cost > 0 && price !== null && price !== undefined) {
      const markup = (price - cost) / cost;
      assert(
        markup >= 0.10 - 1e-6,
        `Item ${item.id} (${item.name}) markup ${(markup * 100).toFixed(2)}% below 10% floor (cost: ${cost}, price: ${price})`
      );
      assert(
        markup <= 0.20 + 1e-6,
        `Item ${item.id} (${item.name}) markup ${(markup * 100).toFixed(2)}% above 20% ceiling (cost: ${cost}, price: ${price})`
      );
      checked++;
    }
  }
  assert.strictEqual(checked, 1434, `Expected 1434 checked items, got ${checked}`);
});

test('Curated catalog-wide average markup stays around ~15% (14%–17% window)', { skip: CSV_SKIP_REASON }, () => {
  let totalCost = 0;
  let totalRevenue = 0;
  let markupSum = 0;
  let count = 0;

  for (const item of curatedCatalog) {
    const cost = item.costPriceBdt;
    const price = item.sellPriceBdt;
    if (cost && cost > 0 && price !== null && price !== undefined) {
      totalCost += cost;
      totalRevenue += price;
      markupSum += (price - cost) / cost;
      count++;
    }
  }

  const unweightedAvgMarkup = markupSum / count;
  const portfolioMarkup = (totalRevenue - totalCost) / totalCost;

  assert(
    unweightedAvgMarkup >= 0.14 && unweightedAvgMarkup <= 0.17,
    `Curated unweighted average markup must be around ~15%, found: ${(unweightedAvgMarkup * 100).toFixed(2)}%`
  );
  assert(
    portfolioMarkup >= 0.13 && portfolioMarkup <= 0.17,
    `Curated portfolio markup must be around ~15%, found: ${(portfolioMarkup * 100).toFixed(2)}%`
  );
});

test('Light within-tier clustering preserves wide price gaps across minis, dupes, designers, and niche tiers', { skip: CSV_SKIP_REASON }, () => {
  const tierMedians = {};

  for (const tier of [
    'Miniature / Travel (<=20ml)',
    'Middle Eastern Dupe / Clone Houses',
    'Arabian / UAE & Saudi Luxury',
    'Original Designer',
    'Original Niche & Luxury'
  ]) {
    const prices = curatedCatalog
      .filter(i => {
        const isMini = i.bottleSizeMl <= 20 || /mini/i.test(i.size);
        const actualTier = isMini ? 'Miniature / Travel (<=20ml)' : i.originTier;
        return actualTier === tier && i.sellPriceBdt > 0;
      })
      .map(i => i.sellPriceBdt)
      .sort((a, b) => a - b);

    assert(prices.length > 0, `Tier ${tier} should have items`);
    tierMedians[tier] = prices[Math.floor(prices.length / 2)];
  }

  // Verify wide, natural price tiers are preserved without forcing all items together:
  // Miniature (< ৳1,500) < Middle Eastern Dupe (~৳3,250) < Arabian Luxury (~৳3,550) < Designer (~৳5,600) < Niche (~৳8,200)
  assert(tierMedians['Miniature / Travel (<=20ml)'] < 2000, 'Miniatures must not be pulled up');
  assert(tierMedians['Middle Eastern Dupe / Clone Houses'] > 2500, 'Dupes sit in expected range');
  assert(tierMedians['Middle Eastern Dupe / Clone Houses'] < tierMedians['Original Designer'], 'Dupes cheaper than designers');
  assert(tierMedians['Original Designer'] < tierMedians['Original Niche & Luxury'], 'Designers cheaper than niche');
  assert(tierMedians['Original Niche & Luxury'] > 7500, 'Niche bottles not pulled down');
});

test('Curated decant pricing automatically generates multiples of ৳ 50 from full bottle price', () => {
  const decants = calculateDecantPrices(5000, 100);
  assert(decants !== null);
  assert.strictEqual(decants['5ml'] % 50, 0);
  assert.strictEqual(decants['10ml'] % 50, 0);
  // retailPerMl = 50. 5ml = 50 * 5 * 1.25 + 100 = 412.5 -> 400.
  assert.strictEqual(decants['5ml'], 400);
  // 10ml = 50 * 10 * 1.20 + 150 = 750 -> 750.
  assert.strictEqual(decants['10ml'], 750);
});

test('Confidentiality: raw costPriceBdt and supplier names are NEVER exposed in public catalog data', () => {
  const allPublic = [
    ...(publicCatalog.atelier || []),
    ...(publicCatalog.expressions || []),
    ...(publicCatalog.curated || [])
  ];

  for (const item of allPublic) {
    assert.strictEqual('costs' in item, false, `Item ${item.id} must not leak costs object`);
    assert.strictEqual('cost' in item, false, `Item ${item.id} must not leak cost`);
    assert.strictEqual('costPriceBdt' in item, false, `Item ${item.id} must not leak costPriceBdt`);
    assert.strictEqual('regularCostBdt' in item, false, `Item ${item.id} must not leak regularCostBdt`);

    const json = JSON.stringify(item);
    assert.strictEqual(json.includes('Farhan Perfumes'), false, `Item ${item.id} must not contain supplier name`);
    assert.strictEqual(json.includes('Fragrantica Bangladesh'), false, `Item ${item.id} must not contain supplier name`);
    assert.notStrictEqual(item.brand, 'FARHAN', `Item ${item.id} must not expose Farhan as brand`);
  }
});

// ============================================================================
// BDT CURRENCY STANDARDIZATION & PER-ML COST DERIVATION TESTS
// ============================================================================

test('formatBDT: standardizes Bangladeshi Taka formatting, per-mL rates and fallbacks', () => {
  assert.strictEqual(formatBDT(1250), '৳1,250');
  assert.strictEqual(formatBDT(125000), '৳1,25,000');
  assert.strictEqual(formatBDT(46, { perMl: true }), '৳46.00/ml');
  assert.strictEqual(formatBDT(25.5555, { perMl: true }), '৳25.56/ml');
  assert.strictEqual(formatBDT(null), 'Price TBA');
  assert.strictEqual(formatBDT(undefined), 'Price TBA');
  assert.strictEqual(formatBDT(NaN), 'Price TBA');
  assert.strictEqual(formatBDT(''), 'Price TBA');
  assert.strictEqual(formatBDT(null, { fallback: 'Price on Request' }), 'Price on Request');
});

test('Expressions row: explicit cost values are preserved verbatim (NEX-001)', { skip: CSV_SKIP_REASON }, () => {
  const nex1 = catalogService.getProductById('NEX-001');
  assert(nex1, 'NEX-001 must exist');
  assert.strictEqual(nex1.costs['6ml'], 150);
  assert.strictEqual(nex1.costs['30ml'], 400);
  assert.strictEqual(nex1.costs['50ml'], 600);
  assert.strictEqual(nex1.costs['100ml'], 1040);
  assert.strictEqual(nex1.costSource, 'explicit');
  assert.strictEqual(nex1.isMiniatureExtrapolation, false);
});

test('Standard 100ml Curated row: per-mL cost derivation is exact (NCU-0001)', { skip: CSV_SKIP_REASON }, () => {
  const ncu1 = catalogService.getProductById('NCU-0001');
  assert(ncu1, 'NCU-0001 must exist');
  assert.strictEqual(ncu1.costStorePriceBdt, 4600);
  assert.strictEqual(ncu1.bottleSizeMl, 100);
  assert.strictEqual(ncu1.costPerMlBdt, 46.00);
  assert.strictEqual(ncu1.costs['6ml'], 276);    // 46 * 6
  assert.strictEqual(ncu1.costs['30ml'], 1380);  // 46 * 30
  assert.strictEqual(ncu1.costs['50ml'], 2300);  // 46 * 50
  assert.strictEqual(ncu1.costs['100ml'], 4600); // 46 * 100
  assert.strictEqual(ncu1.costs['5ml'], 230);    // 46 * 5
  assert.strictEqual(ncu1.costs['10ml'], 460);   // 46 * 10
  assert.strictEqual(ncu1.costSource, 'derived_per_ml');
  assert.strictEqual(ncu1.isMiniatureExtrapolation, false);
});

test('Non-100ml Curated row: 90ml flacon cost derivation (NCU-0024)', { skip: CSV_SKIP_REASON }, () => {
  const ncu24 = catalogService.getProductById('NCU-0024');
  assert(ncu24, 'NCU-0024 must exist');
  assert.strictEqual(ncu24.costStorePriceBdt, 2300);
  assert.strictEqual(ncu24.bottleSizeMl, 90);
  assert.strictEqual(ncu24.costPerMlBdt, 25.56);
  assert.strictEqual(ncu24.costs['6ml'], 153);   // round(2300/90 * 6)
  assert.strictEqual(ncu24.costs['30ml'], 767);  // round(2300/90 * 30)
  assert.strictEqual(ncu24.costs['50ml'], 1278); // round(2300/90 * 50)
  assert.strictEqual(ncu24.costs['100ml'], 2556);// round(2300/90 * 100)
  assert.strictEqual(ncu24.costSource, 'derived_per_ml');
});

test('Non-numeric size row: "Set Box" handled gracefully without NaN (NCU-0028)', { skip: CSV_SKIP_REASON }, () => {
  const ncu28 = catalogService.getProductById('NCU-0028');
  assert(ncu28, 'NCU-0028 must exist');
  assert.strictEqual(ncu28.costStorePriceBdt, 8500);
  assert.strictEqual(ncu28.bottleSizeMl, null);
  assert.strictEqual(ncu28.costPerMlBdt, null);
  assert.strictEqual(ncu28.costs['50ml'], null);
  assert.strictEqual(ncu28.costSource, 'full_unit_only');
  assert.strictEqual(Number.isNaN(ncu28.costPerMlBdt), false);
});

test('Completely unpriced rows: costSource="missing" and fallback label (NCU-0386)', { skip: CSV_SKIP_REASON }, () => {
  const ncu386 = catalogService.getProductById('NCU-0386');
  assert(ncu386, 'NCU-0386 must exist');
  assert.strictEqual(ncu386.costSource, 'missing');
  assert.strictEqual(ncu386.costStorePriceBdt, null);
  assert.strictEqual(ncu386.startingPrice, null);
  assert.strictEqual(ncu386.sellPriceBdt, null);
  assert.strictEqual(formatBDT(ncu386.startingPrice), 'Price TBA');
});

test('Missing product name row: safe fallback avoids runtime crashes (NCU-0669)', { skip: CSV_SKIP_REASON }, () => {
  const ncu669 = catalogService.getProductById('NCU-0669');
  assert(ncu669, 'NCU-0669 must exist');
  assert.strictEqual(ncu669.name, 'NCU-0669');
  // Verify alphabetical query sorting does not throw
  const queryRes = catalogService.queryCatalog({ sort: 'alpha', limit: 10 });
  assert(queryRes.items.length > 0);
});

test('Miniature extrapolation flag: 2ml mini sets flagged (NCU-0988)', { skip: CSV_SKIP_REASON }, () => {
  const ncu988 = catalogService.getProductById('NCU-0988');
  assert(ncu988, 'NCU-0988 must exist');
  assert.strictEqual(ncu988.bottleSizeMl, 2);
  assert.strictEqual(ncu988.costStorePriceBdt, 2500);
  assert.strictEqual(ncu988.costPerMlBdt, 1250.00);
  assert.strictEqual(ncu988.costs['100ml'], 125000);
  assert.strictEqual(ncu988.isMiniatureExtrapolation, true);
});

test('Dual Cost & Sell Price Filtering: simultaneous AND filtering across volume tiers', { skip: CSV_SKIP_REASON }, () => {
  // Query 50ml tier with both Cost Price and Sell Price bounds
  const dualResult = catalogService.queryCatalog({
    pricingTier: '50ml',
    costMin: 500,
    costMax: 1500,
    sellMin: 900,
    sellMax: 2500,
    limit: 100
  });

  assert(dualResult.total > 0, 'Should find products matching dual filter');
  for (const item of dualResult.items) {
    const cost50 = item.costs?.['50ml'];
    const sell50 = item.sellPrices?.['50ml'] || (item.bottleSizeMl === 50 ? item.sellPriceBdt : null);
    assert(cost50 !== null && cost50 >= 500 && cost50 <= 1500, `Cost ${cost50} must be in [500, 1500]`);
    assert(sell50 !== null && sell50 >= 900 && sell50 <= 2500, `Sell ${sell50} must be in [900, 2500]`);
  }

  // Reset filter returns full catalog
  const fullResult = catalogService.queryCatalog({ limit: 10 });
  assert.strictEqual(fullResult.total, 2078, 'Unfiltered catalog must return all 2,078 items');
});
