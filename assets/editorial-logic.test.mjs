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
  matchFragrances,
  toLocalWebpUrl
} from './editorial-logic.js';

test('formatBdt formats Taka values cleanly with Indian/BD grouping', () => {
  assert.equal(formatBdt(2450), '৳2,450');
  assert.equal(formatBdt(38500), '৳38,500');
  assert.equal(formatBdt(0), '৳0');
  for (const val of [0, -0, -0.1, -0.6, 0.4, 0.5, 1234567, -1234567, NaN, null, undefined, '', '2450', Infinity, -Infinity]) {
    const expected = '৳' + Math.round(Number(val) || 0).toLocaleString('en-BD');
    assert.equal(formatBdt(val), expected, `formatBdt parity mismatch for ${String(val)}`);
  }
});

test('matchFragrances returns empty array without catalog and invalidates cached corpus on mutation', () => {
  assert.deepEqual(matchFragrances({ vibe: 'sovereign', occasion: 'evening', format: 'bottle' }), []);

  const items = [
    { id: 'T1', name: 'Calm Mist', family: 'Floral', top: 'lotus', prices: { bottle: 2000 } },
    { id: 'T2', name: 'Plain Water', family: 'Fresh', top: 'water', prices: { bottle: 2100 } },
    { id: 'T3', name: 'Cedar Echo', family: 'Fresh', top: 'cedar', prices: { bottle: 1900 } }
  ];
  const first = matchFragrances(items, { vibe: 'sovereign', occasion: 'evening', format: 'bottle' });
  assert.equal(first[0].fragrance.id, 'T2');

  // Mutate T3 in place so cached corpus must invalidate and boost T3 to #1
  items[2].top = 'oud agarwood ambergris resin frankincense';
  items[2].season = 'evening winter commanding';
  const second = matchFragrances(items, { vibe: 'sovereign', occasion: 'evening', format: 'bottle' });
  assert.equal(second[0].fragrance.id, 'T3');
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

test('calculateBagTotals applies COMBO-DUO, COMBO-TRIO, and legacy isCombo pair discounts before DECANT8 coupon threshold', () => {
  const decant8 = { code: 'DECANT8', type: 'percent', value: 8, minOrder: 3499, maxDiscount: 5000 };

  // 1) COMBO-DUO (-৳400): 5300 -> 4900 after combo; DECANT8 applies on 4900 -> 392 off -> 4508 + 80 = 4588
  const duoTotals = calculateBagTotals([
    {
      id: 'COMBO-DUO-A1-A2',
      name: "The Collector's Duet",
      format: '2x 50ml Flacons',
      price: 5300,
      qty: 1,
      isCombo: true,
      comboType: 'duo',
      comboIds: ['A1', 'A2']
    }
  ], { zone: 'inside_dhaka', appliedCoupon: decant8 });
  assert.equal(duoTotals.rawSubtotal, 5300);
  assert.equal(duoTotals.comboDiscount, 400);
  assert.equal(duoTotals.subtotalAfterCombo, 4900);
  assert.equal(duoTotals.couponValid, true);
  assert.equal(duoTotals.couponDiscount, 392);
  assert.equal(duoTotals.subtotal, 4508);
  assert.equal(duoTotals.deliveryCost, 80);
  assert.equal(duoTotals.finalTotal, 4588);

  // 2) COMBO-TRIO (৳1,250 cap): 1470 -> 1250 (-220). With 2200 item: raw=3670 >= 3499, subtotalAfterCombo=3450 < 3499 -> DECANT8 invalid
  const trioTotals = calculateBagTotals([
    {
      id: 'COMBO-TRIO-A1-A2-A3',
      name: 'The Discovery Triptych',
      format: '3x 10ml Travel Decants',
      price: 1470,
      qty: 1,
      isCombo: true,
      comboType: 'trio',
      comboIds: ['A1', 'A2', 'A3']
    },
    { id: 'B6', name: 'Dhaka Monsoon Petrichor', format: '30ml Flacon', price: 2200, qty: 1 }
  ], { zone: 'inside_dhaka', appliedCoupon: decant8 });
  assert.equal(trioTotals.rawSubtotal, 3670);
  assert.equal(trioTotals.comboDiscount, 220);
  assert.equal(trioTotals.subtotalAfterCombo, 3450);
  assert.equal(trioTotals.couponValid, false);
  assert.equal(trioTotals.couponDiscount, 0);
  assert.equal(trioTotals.subtotal, 3450);
  assert.equal(trioTotals.deliveryCost, 80);
  assert.equal(trioTotals.finalTotal, 3530);

  // 3) Legacy isCombo pairs: 2 items -> -৳400, 1 odd item -> 0 extra discount
  const legacyPairTotals = calculateBagTotals([
    { id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', price: 2450, qty: 1, isCombo: true },
    { id: 'A2', name: 'Smoked Agarwood 1984', format: '50ml Flacon', price: 2850, qty: 1, isCombo: true },
    { id: 'A3', name: 'Nile Iris', format: '50ml Flacon', price: 2350, qty: 1, isCombo: true }
  ], { zone: 'outside_dhaka', appliedCoupon: decant8 });
  assert.equal(legacyPairTotals.rawSubtotal, 7650);
  assert.equal(legacyPairTotals.comboDiscount, 400);
  assert.equal(legacyPairTotals.subtotalAfterCombo, 7250);
  assert.equal(legacyPairTotals.couponValid, true);
  assert.equal(legacyPairTotals.couponDiscount, 580);
  assert.equal(legacyPairTotals.subtotal, 6670);
  assert.equal(legacyPairTotals.deliveryCost, 0);
  assert.equal(legacyPairTotals.finalTotal, 6670);
});

test('toLocalWebpUrl maps local JPG assets to WebP and thumb variants safely', () => {
  assert.equal(
    toLocalWebpUrl('/src/assets/images/nefertum_hero_sanctuary_1795070136056.jpg'),
    '/src/assets/images/nefertum_hero_sanctuary_1795070136056.webp'
  );
  assert.equal(
    toLocalWebpUrl('/src/assets/images/nefertum_flacon_lotus_1795070135671.jpg', { thumb: true }),
    '/src/assets/images/nefertum_flacon_lotus_1795070135671-thumb.webp'
  );
  // Leaves external, non-JPG, already-WebP, traversal, and malformed URLs untouched
  assert.equal(toLocalWebpUrl('https://evil.test/foo.jpg'), 'https://evil.test/foo.jpg');
  assert.equal(toLocalWebpUrl('/src/assets/images/../secret.jpg'), '/src/assets/images/../secret.jpg');
  assert.equal(toLocalWebpUrl('/src/assets/images/foo.svg'), '/src/assets/images/foo.svg');
  assert.equal(toLocalWebpUrl('/src/assets/images/foo.webp'), '/src/assets/images/foo.webp');
  assert.equal(toLocalWebpUrl('/src/assets/images/foo.jpg?x=1'), '/src/assets/images/foo.jpg?x=1');
  assert.equal(toLocalWebpUrl('javascript:alert(1)'), 'javascript:alert(1)');
  assert.equal(toLocalWebpUrl(''), '');
});
