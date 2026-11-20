/**
 * Pure payload sanitization & validation utilities synchronized verbatim
 * with firebase-blueprint.json maxLength and pattern constraints.
 */

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const BD_PHONE_PATTERN = /^(\+?8801[3-9][0-9]{8}|01[3-9][0-9]{8})$/;
export const OPTIONAL_BD_PHONE_PATTERN = /^(|\+?8801[3-9][0-9]{8}|01[3-9][0-9]{8})$/;

export const LIMITS = {
  UID_MAX: 128,
  PRODUCT_ID_MAX: 64,
  ORDER_ID_MAX: 64,
  DISPLAY_NAME_MAX: 80,
  CUSTOMER_NAME_MAX: 100,
  EMAIL_MAX: 160,
  PHOTO_URL_MAX: 500,
  PHONE_MAX: 24,
  CITY_MAX: 80,
  ADDRESS_MAX: 260,
  PREF_ADDRESS_MAX: 240,
  PRODUCT_NAME_MAX: 140,
  BRAND_MAX: 100,
  FORMAT_KEY_MAX: 40,
  FORMAT_MAX: 60,
  CONCENTRATION_MAX: 80,
  COUPON_MAX: 32,
  GIFT_NOTE_MAX: 200,
  REVIEW_TITLE_MAX: 120,
  REVIEW_COMMENT_MAX: 1000,
  ACCORD_FAMILY_MAX: 100,
  OCCASION_MAX: 80,
  INSCRIPTION_MAX: 18,
  NOTES_MAX: 1000,
  PREVIEW_MAX: 200,
  MESSAGE_MAX: 1000,
  ORDER_ITEMS_MAX: 25,
  ITEM_NAME_MAX: 160
} as const;

export function truncateText(value: unknown, maxLength: number): string {
  return String(value ?? '').trim().slice(0, maxLength);
}

export function sanitizeId(value: unknown, maxLength: number = LIMITS.UID_MAX): string {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength);
  return cleaned || `id_${Date.now()}`;
}

export function makeCartItemKey(productId: string, formatKey: string, format: string): string {
  const raw = `${productId}_${formatKey}_${format}`.replace(/[^a-zA-Z0-9_\-]+/g, '_');
  return sanitizeId(raw, LIMITS.UID_MAX);
}

export function normalizeBdPhone(value: unknown): string {
  const stripped = String(value ?? '').replace(/[\s\-()]/g, '').trim().slice(0, LIMITS.PHONE_MAX);
  return BD_PHONE_PATTERN.test(stripped) ? stripped : '';
}

export function sanitizeRange(value: unknown): 'curated' | 'expressions' | 'atelier' {
  const v = String(value ?? '').toLowerCase().trim();
  if (v === 'expressions' || v === 'atelier') return v;
  return 'curated';
}

export function sanitizeZone(value: unknown): 'inside_dhaka' | 'outside_dhaka' {
  return String(value ?? '') === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka';
}

export function sanitizePaymentMethod(value: unknown): 'cod' | 'bkash' | 'nagad' {
  const v = String(value ?? '').toLowerCase().trim();
  if (v === 'bkash' || v === 'nagad') return v;
  return 'cod';
}

export function sanitizeOrderItemsList(items: Array<{ name?: string; format?: string }>): string[] {
  const safe = (Array.isArray(items) ? items : [])
    .slice(0, LIMITS.ORDER_ITEMS_MAX)
    .map(item => truncateText(`${item?.name || 'Fragrance'}${item?.format ? ` (${item.format})` : ''}`, LIMITS.ITEM_NAME_MAX))
    .filter(Boolean);
  return safe.length > 0 ? safe : ['Nefertum Fragrance'];
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return /quota exceeded/i.test(msg);
}
