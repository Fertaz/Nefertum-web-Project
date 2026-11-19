import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

import db from '../db.js';
import catalogService from '../src/catalogService.js';
import { roundToNearest, roundToNearest50 } from '../src/data/pricingConfig.js';

console.log('\n======================================================');
console.log('RUNNING COMPREHENSIVE REGRESSION & SECURITY AUDIT SUITE');
console.log('======================================================\n');

// 1. Anti-Tampering on Atelier Bespoke Blends
console.log('--- 1. Testing Bespoke Blend Anti-Tampering & Stock Deduction ---');
const tamperedBlendOrder = db.createOrder('guest', {
  customerName: 'Test Tamperer',
  phone: '01719999999',
  address: 'Gulshan 2, Dhaka',
  city: 'Dhaka',
  items: [{
    id: 'NAT-234-blend',
    name: 'Apple Musk Custom Blend (Apple Musk + Black Oud)',
    format: 'Flacon (50ml)',
    range: 'atelier',
    sizeMl: 50,
    price: 1, // Tampered price
    qty: 1
  }],
  paymentMethod: 'cod'
});

assert.strictEqual(tamperedBlendOrder.subtotal, 1000, `Expected subtotal ৳ 1000 (750 base + 250 fee), got ${tamperedBlendOrder.subtotal}`);
assert.strictEqual(tamperedBlendOrder.items[0].price, 1000, `Item price must be overridden to 1000, got ${tamperedBlendOrder.items[0].price}`);
assert.strictEqual(tamperedBlendOrder.items[0].range, 'atelier', `Item range must be atelier, got ${tamperedBlendOrder.items[0].range}`);
assert.strictEqual(tamperedBlendOrder.items[0].sizeMl, 50, `Item sizeMl must be 50, got ${tamperedBlendOrder.items[0].sizeMl}`);
console.log('✔ Bespoke blend tampered price ৳1 safely overridden with authoritative ৳1000 and metadata preserved');

// 2. Authoritative Price Resilience Across ID Variations
console.log('\n--- 2. Testing ID Normalization & Authoritative Lookups ---');
assert.strictEqual(db.getAuthoritativePrice('NAT-234', 'Flacon (50ml)'), 750);
assert.strictEqual(db.getAuthoritativePrice('NAT-0234', 'Flacon (50ml)'), 750);
assert.strictEqual(db.getAuthoritativePrice('NAT-234-blend', 'Flacon (50ml)'), 1000);
assert.strictEqual(db.getAuthoritativePrice('NAT-0234-blend', 'Flacon (50ml)'), 1000);
assert.strictEqual(db.getAuthoritativePrice('NEX-001', '50ml Extrait'), 900);
assert.strictEqual(db.getAuthoritativePrice('NEX-0001', '50ml Extrait'), 900);
assert.strictEqual(db.getAuthoritativePrice('NCU-0001', '100ML Full Presentation'), 5100);
console.log('✔ All ID variations (3-digit, 4-digit, -blend) authoritatively resolved');

// 3. Generic Rounding with Arbitrary Step
console.log('\n--- 3. Testing Rounding Mathematics ---');
assert.strictEqual(roundToNearest(124, 10), 120, 'roundToNearest(124, 10) must be 120');
assert.strictEqual(roundToNearest(126, 10), 130, 'roundToNearest(126, 10) must be 130');
assert.strictEqual(roundToNearest(124, 50), 100, 'roundToNearest(124, 50) must be 100');
assert.strictEqual(roundToNearest(126, 50), 150, 'roundToNearest(126, 50) must be 150');
assert.strictEqual(roundToNearest(175, 50), 200, 'roundToNearest(175, 50) must be 200');
console.log('✔ Rounding step parameter correctly supports nearest-৳ 10 and nearest-৳ 50');

// 4. Verification of Filter Drawer & Wholesale Modal DOM
console.log('\n--- 4. Testing Filter Drawer & Wholesale Modal in index.html ---');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

assert(indexHtml.includes('id="fitlo-filter-range"'), 'Filter Drawer must include #fitlo-filter-range');
assert(indexHtml.includes('id="fitlo-filter-accord"'), 'Filter Drawer must include #fitlo-filter-accord');
assert(indexHtml.includes('id="fitlo-price-slider"'), 'Filter Drawer must include #fitlo-price-slider');
assert(indexHtml.includes('id="fitlo-brand-search"'), 'Filter Drawer must include #fitlo-brand-search');
assert(indexHtml.includes('id="fitlo-wholesale-modal"'), 'index.html must include #fitlo-wholesale-modal');
assert(indexHtml.includes('id="fitlo-ws-name"'), 'Wholesale modal must include #fitlo-ws-name');
assert(indexHtml.includes('id="fitlo-ws-quote"'), 'Wholesale modal must include #fitlo-ws-quote');
assert(indexHtml.includes('id="fitlo-ws-whatsapp"'), 'Wholesale modal must include #fitlo-ws-whatsapp');
console.log('✔ All Advanced Filter Drawer elements and B2B Wholesale Modal verified in DOM');

// 5. Verification of explore.css Selectors
console.log('\n--- 5. Testing CSS Selectors in explore.css ---');
const exploreCss = fs.readFileSync(path.join(ROOT, 'assets', 'explore.css'), 'utf8');
assert(exploreCss.includes('.fitlo-blend-pill'), 'explore.css must style .fitlo-blend-pill');
assert(exploreCss.includes('.fitlo-blend-chip'), 'explore.css must style .fitlo-blend-chip');
assert(exploreCss.includes('.fitlo-wholesale-box'), 'explore.css must style .fitlo-wholesale-box');
assert(exploreCss.includes('.fitlo-range-slider'), 'explore.css must style .fitlo-range-slider');
console.log('✔ All CSS selectors (.fitlo-blend-pill, .fitlo-wholesale-box, .fitlo-range-slider) verified in explore.css');

// 6. Verification of Confidentiality
console.log('\n--- 6. Testing Data Confidentiality ---');
const publicCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'publicCatalog.json'), 'utf8'));
const allItems = [...publicCatalog.atelier, ...publicCatalog.expressions, ...publicCatalog.curated];
for (const item of allItems) {
  assert.strictEqual(item.costPriceBdt, undefined, `SKU ${item.id} must not contain costPriceBdt`);
  assert.strictEqual(item.costs, undefined, `SKU ${item.id} must not contain costs`);
  assert.strictEqual(item.regularCostBdt, undefined, `SKU ${item.id} must not contain regularCostBdt`);
  if (item.brand) {
    assert(!item.brand.toLowerCase().includes('farhan'), `SKU ${item.id} must not leak Farhan brand`);
    assert(!item.brand.toLowerCase().includes('fragrantica bangladesh'), `SKU ${item.id} must not leak Fragrantica BD`);
  }
}
console.log(`✔ Confidentiality verified across all ${allItems.length} SKUs in public catalog`);

console.log('\n======================================================');
console.log('✔ ALL AUDIT & REGRESSION TESTS PASSED WITH ZERO ERRORS');
console.log('======================================================\n');
