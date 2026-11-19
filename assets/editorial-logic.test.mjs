import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAGRANCES } from './art.js';
import {
  formatBdt,
  predictDeliveryZone,
  calculateDelivery,
  isValidBangladeshPhone,
  buildStorefrontCatalog,
  filterCatalog,
  calculateBagTotals,
  computeFragranceMetrics,
  matchFragrances
} from './editorial-logic.js';

test('formatBdt formats Taka values cleanly with Indian/BD grouping', () => {
  assert.equal(formatBdt(2450), '৳2,450');
  assert.equal(formatBdt(38500), '৳38,500');
  assert.equal(formatBdt(0), '৳0');
});

test('predictDeliveryZone accurately separates Dhaka metro and outside Dhaka districts', () => {
  assert.equal(predictDeliveryZone('Gulshan 2, Dhaka'), 'inside_dhaka');
  assert.equal(predictDeliveryZone('Banani'), 'inside_dhaka');
  assert.equal(predictDeliveryZone('Chattogram GEC Circle'), 'outside_dhaka');
  assert.equal(predictDeliveryZone('Sylhet Zindabazar'), 'outside_dhaka');
  assert.equal(predictDeliveryZone(''), null);
});

test('calculateDelivery applies ৳80 Dhaka, ৳150 Outside Dhaka, and free shipping at ৳5,000+', () => {
  assert.equal(calculateDelivery('inside_dhaka', 2450), 80);
  assert.equal(calculateDelivery('outside_dhaka', 2450), 150);
  assert.equal(calculateDelivery('inside_dhaka', 5000), 0);
  assert.equal(calculateDelivery('outside_dhaka', 6200), 0);
});

test('isValidBangladeshPhone validates BD mobile prefixes strictly', () => {
  assert.equal(isValidBangladeshPhone('01712345678'), true);
  assert.equal(isValidBangladeshPhone('+8801812345678'), true);
  assert.equal(isValidBangladeshPhone('01912-345678'), true);
  assert.equal(isValidBangladeshPhone('01234567890'), false);
  assert.equal(isValidBangladeshPhone('12345'), false);
});

test('buildStorefrontCatalog and filterCatalog filter by range, olfactory family, and scent notes', () => {
  const catalog = buildStorefrontCatalog(FRAGRANCES);
  assert.ok(catalog.length >= 20);

  const atelierItems = filterCatalog(catalog, { range: 'atelier' });
  assert.ok(atelierItems.length >= 4);
  assert.ok(atelierItems.every(i => i.range === 'custom'));

  const oudMatches = filterCatalog(catalog, { query: 'Sylhet' });
  assert.ok(oudMatches.length >= 2);
  assert.ok(oudMatches.some(i => i.id === 'A2'));

  const woodyItems = filterCatalog(catalog, { family: 'Woody' });
  assert.ok(woodyItems.length >= 3);
  assert.ok(woodyItems.every(i => i.family === 'Woody'));
});

test('calculateBagTotals computes raw subtotal, DECANT8 coupon discount, free shipping progress, and final total', () => {
  const cart = [
    { id: 'A1', name: 'Lotus Sacré', price: 2450, qty: 1 },
    { id: 'A2', name: 'Smoked Agarwood 1984', price: 2850, qty: 1 }
  ];
  const coupon = { code: 'DECANT8', type: 'percent', value: 8, minOrder: 3499, maxDiscount: 5000 };
  const totals = calculateBagTotals(cart, { zone: 'inside_dhaka', appliedCoupon: coupon });

  assert.equal(totals.itemCount, 2);
  assert.equal(totals.rawSubtotal, 5300);
  assert.equal(totals.couponValid, true);
  assert.equal(totals.couponDiscount, 424); // Math.round(5300 * 0.08)
  assert.equal(totals.subtotal, 4876);
  assert.equal(totals.deliveryCost, 80); // 4876 < 5000 -> Dhaka ৳80
  assert.equal(totals.finalTotal, 4956);
});

test('computeFragranceMetrics and matchFragrances return calibrated olfactory profiles and recommendations', () => {
  const m = computeFragranceMetrics(FRAGRANCES.A1);
  assert.equal(m.oilPercent, 30);
  assert.ok(m.sillageScore >= 80 && m.longevityScore >= 55);

  const catalog = buildStorefrontCatalog(FRAGRANCES);
  const picks = matchFragrances(catalog, { vibe: 'sovereign', occasion: 'evening', format: 'decant' });
  assert.equal(picks.length, 2);
  assert.equal(picks[0].formatKey, 'decant');
  assert.ok(picks[0].price > 0 && picks[0].price < 2000);
});
