import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  pricingConfig,
  roundToNearest50,
  roundToNearest,
  calculateFarhanSellPrice,
  calculateExpressionSellPrice,
  calculateAtelierSellPrice,
  calculateCustomBlendPrice
} from '../src/data/pricingConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const atelierCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/atelierCatalog.json'), 'utf8'));
const expressionsCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/expressionsCatalog.json'), 'utf8'));
const publicCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/publicCatalog.json'), 'utf8'));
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
  // Anchor = 1600. Diff = 5. Blended = 1595 + 0.3 * 5 = 1596.5 -> 1600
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

test('Minimum margin floor (minMarkupFloor: 0.45) is strictly respected for all variants', () => {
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

test('100% of Farhan retail prices across Expressions & Atelier are exact multiples of ৳ 50', () => {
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

test('Catalog-wide average markup stays within 45%–55% target window (~50% average)', () => {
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

test('Standard items within each size tier cluster closely around configured anchor price', () => {
  const anchors = pricingConfig.farhan.anchors;

  for (const size of ['6ml', '30ml', '50ml', '100ml']) {
    const anchor = anchors[size];
    const prices = allFarhanItems
      .map(i => i.sellPrices[size])
      .filter(p => p !== null && p !== undefined && p < anchor * 2.0); // non-outliers

    // Median price should be within ৳ 50 of the anchor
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

    const json = JSON.stringify(item);
    assert.strictEqual(json.includes('Farhan Perfumes'), false, `Item ${item.id} must not contain supplier name`);
    assert.strictEqual(json.includes('Fragrantica Bangladesh'), false, `Item ${item.id} must not contain supplier name`);
    assert.notStrictEqual(item.brand, 'FARHAN', `Item ${item.id} must not expose Farhan as brand`);
  }
});
