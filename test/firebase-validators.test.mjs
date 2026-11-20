import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIMITS,
  ID_PATTERN,
  BD_PHONE_PATTERN,
  truncateText,
  sanitizeId,
  makeCartItemKey,
  normalizeBdPhone,
  sanitizeRange,
  sanitizeZone,
  sanitizePaymentMethod,
  sanitizeOrderItemsList,
  clampNumber,
  isQuotaExceededError
} from '../src/firebase/validators.ts';

test('sanitizeId enforces blueprint regex and maxLength', () => {
  const dirty = '  ../weird id!! with spaces & chars  ';
  const clean = sanitizeId(dirty, LIMITS.PRODUCT_ID_MAX);
  assert.match(clean, ID_PATTERN);
  assert.ok(clean.length <= LIMITS.PRODUCT_ID_MAX);
});

test('normalizeBdPhone accepts valid Bangladesh numbers and rejects invalid ones', () => {
  assert.equal(normalizeBdPhone('017 1234-5678'), '01712345678');
  assert.equal(normalizeBdPhone('+8801812345678'), '+8801812345678');
  assert.match(normalizeBdPhone('01912345678'), BD_PHONE_PATTERN);
  assert.equal(normalizeBdPhone('12345'), '');
  assert.equal(normalizeBdPhone('not-a-phone'), '');
});

test('makeCartItemKey produces deterministic valid Firestore document IDs', () => {
  const key = makeCartItemKey('NEX-001', 'bottle', '50ml Extrait Flacon');
  assert.match(key, ID_PATTERN);
  assert.ok(key.length <= LIMITS.UID_MAX);
  assert.equal(key, 'NEX-001_bottle_50ml_Extrait_Flacon');
});

test('sanitizeOrderItemsList caps array to <= 25 non-empty truncated strings', () => {
  const huge = Array.from({ length: 40 }, (_, i) => ({
    name: `Fragrance ${i} ` + 'x'.repeat(200),
    format: '50ml'
  }));
  const clean = sanitizeOrderItemsList(huge);
  assert.equal(clean.length, LIMITS.ORDER_ITEMS_MAX);
  assert.ok(clean.every(s => typeof s === 'string' && s.length >= 1 && s.length <= LIMITS.ITEM_NAME_MAX));
  assert.deepEqual(sanitizeOrderItemsList([]), ['Nefertum Fragrance']);
});

test('enum & numeric sanitizers clamp values to blueprint boundaries', () => {
  assert.equal(sanitizeRange('atelier'), 'atelier');
  assert.equal(sanitizeRange('unknown'), 'curated');
  assert.equal(sanitizeZone('outside_dhaka'), 'outside_dhaka');
  assert.equal(sanitizeZone('mars'), 'inside_dhaka');
  assert.equal(sanitizePaymentMethod('bkash'), 'bkash');
  assert.equal(sanitizePaymentMethod('crypto'), 'cod');
  assert.equal(clampNumber(999, 1, 5, 5), 5);
  assert.equal(clampNumber(-10, 1, 5, 5), 1);
  assert.equal(clampNumber('NaN', 1, 5, 3), 3);
  assert.equal(truncateText('a'.repeat(500), 18).length, 18);
  assert.equal(isQuotaExceededError(new Error('Quota exceeded for quota metric')), true);
  assert.equal(isQuotaExceededError(new Error('Permission denied')), false);
});
