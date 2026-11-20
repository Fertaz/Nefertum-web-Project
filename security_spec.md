# NEFERTUM Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Zero-Trust Default Deny**: Any unmatched path or operation MUST default to `PERMISSION_DENIED`.
2. **Verified Identity Enforcement**: All client-side mutations require an authenticated user with `request.auth.token.email_verified == true`.
3. **Strict PII Isolation**: `/users/{userId}`, `/orders/{orderId}`, `/commissions/{commissionId}`, and `/conciergeThreads/{userId}` contain PII (`email`, `phone`, `address`) and are strictly readable only by the owning patron (`request.auth.uid`) or a verified admin (`isAdmin()`).
4. **Master Gate Subcollection Sync**: Subcollections `/users/{userId}/wishlist/{productId}`, `/users/{userId}/cart/{itemKey}`, and `/conciergeThreads/{userId}/messages/{messageId}` require parent document existence and ownership via `get()`/`exists()` on single-document operations, while `allow list` evaluates `resource.data` directly (zero `get()`/`exists()` inside `allow list`).
5. **Anti-Update-Gap & Immutable Fields**: Every `create` and `update` calls a standalone `isValid[Entity](incoming())` validator. On `create`, exact required + allowed keys are checked (`hasAll` + `hasOnly`). On `update`, `incoming().diff(existing()).affectedKeys().hasOnly(...)` restricts writable fields per named action, preserves immutable `createdAt` and owner UIDs, and enforces `updatedAt == request.time`.
6. **Terminal State Locking**: Orders with `status` in `['delivered', 'cancelled']` and Atelier Commissions with `status` in `['completed', 'cancelled']` cannot be mutated by non-admin patrons.
7. **Admin Privilege Separation**: Normal users can never write to `/admins/{uid}` or escalate roles via shadow fields. Bootstrapped admin (`ahnaf.tahmid.pushon@gmail.com`) MUST also have `request.auth.token.email_verified == true`.
8. **Public Reviews PII-Free**: `/reviews/{reviewId}` is publicly readable (`get`, `list`), stores zero PII (`phone`, `email`, `address` forbidden by `hasOnly`), and can only be written by the verified author (`authorUid == request.auth.uid`).

---

## 2. The "Dirty Dozen" Attack Payloads (Must Return `PERMISSION_DENIED`)

### Attack 1 — Shadow Field Injection on User Profile Create
```json
{
  "path": "/users/patron_123",
  "op": "create",
  "auth": { "uid": "patron_123", "email_verified": true },
  "payload": {
    "uid": "patron_123",
    "displayName": "Navid",
    "email": "navid@example.com",
    "isAdmin": true,
    "createdAt": "<request.time>",
    "updatedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (blocked by `hasOnly` — `isAdmin` is a ghost field).

### Attack 2 — Identity Spoofing on Order Creation
```json
{
  "path": "/orders/NF-2026-SPOOF",
  "op": "create",
  "auth": { "uid": "attacker_999", "email_verified": true },
  "payload": {
    "orderId": "NF-2026-SPOOF",
    "userId": "victim_123",
    "customerName": "Attacker",
    "phone": "01712345678",
    "address": "House 1, Road 1, Gulshan",
    "city": "Dhaka",
    "zone": "inside_dhaka",
    "paymentMethod": "cod",
    "status": "pending",
    "subtotal": 2000,
    "discount": 0,
    "deliveryCost": 80,
    "finalTotal": 2080,
    "itemCount": 1,
    "itemNames": ["Attar Al Kaba"],
    "createdAt": "<request.time>",
    "updatedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (`userId != request.auth.uid`).

### Attack 3 — Admin Email Spoofing Without `email_verified`
```json
{
  "path": "/orders/NF-2026-001",
  "op": "get",
  "auth": { "uid": "spoof_uid", "email": "ahnaf.tahmid.pushon@gmail.com", "email_verified": false },
  "payload": null
}
```
**Expected:** `PERMISSION_DENIED` (`email_verified == true` is mandatory for bootstrapped admin).

### Attack 4 — Cross-User PII Read on User Profile
```json
{
  "path": "/users/victim_123",
  "op": "get",
  "auth": { "uid": "patron_456", "email_verified": true },
  "payload": null
}
```
**Expected:** `PERMISSION_DENIED` (strict owner/admin PII isolation).

### Attack 5 — Unscoped Collection Scraping (`list` on `/orders`)
```json
{
  "path": "/orders",
  "op": "list",
  "auth": { "uid": "patron_456", "email_verified": true },
  "query": "where('userId', '==', 'victim_123')"
}
```
**Expected:** `PERMISSION_DENIED` (`allow list` requires `resource.data.userId == request.auth.uid || isAdmin()`).

### Attack 6 — Resource Poisoning (Oversized Document ID > 128 chars / Invalid Chars)
```json
{
  "path": "/reviews/../../poison_id_with_invalid_chars_and_huge_length",
  "op": "create",
  "auth": { "uid": "patron_123", "email_verified": true },
  "payload": {
    "productId": "NEX-001",
    "authorUid": "patron_123",
    "authorName": "Navid",
    "rating": 5,
    "title": "Great",
    "comment": "Long lasting oud",
    "createdAt": "<request.time>",
    "updatedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (`isValidId(reviewId)` regex & length guard).

### Attack 7 — Value Poisoning on Review Update (Out-of-Range Rating / Wrong Type)
```json
{
  "path": "/reviews/rev_001",
  "op": "update",
  "auth": { "uid": "patron_123", "email_verified": true },
  "payload": {
    "rating": 999,
    "updatedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (`isValidProductReview(incoming())` enforces `rating >= 1 && rating <= 5`).

### Attack 8 — Terminal State Tampering (Mutating Delivered Order)
```json
{
  "path": "/orders/NF-2026-DELIVERED",
  "op": "update",
  "auth": { "uid": "patron_123", "email_verified": true },
  "existing": { "userId": "patron_123", "status": "delivered" },
  "payload": {
    "status": "cancelled",
    "updatedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (Terminal State Lock blocks non-admin mutation once `delivered` or `cancelled`).

### Attack 9 — State Shortcutting on Order Create (Pre-setting `status: "delivered"` or Zeroing `finalTotal`)
```json
{
  "path": "/orders/NF-2026-FREE",
  "op": "create",
  "auth": { "uid": "patron_123", "email_verified": true },
  "payload": {
    "orderId": "NF-2026-FREE",
    "userId": "patron_123",
    "customerName": "Navid",
    "phone": "01712345678",
    "address": "House 14, Gulshan",
    "city": "Dhaka",
    "zone": "inside_dhaka",
    "paymentMethod": "cod",
    "status": "delivered",
    "subtotal": 2500,
    "discount": 0,
    "deliveryCost": 80,
    "finalTotal": 2580,
    "itemCount": 1,
    "itemNames": ["Attar Al Kaba"],
    "createdAt": "<request.time>",
    "updatedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (patron order creation requires `incoming().status == 'pending'`).

### Attack 10 — Unbounded Array & Type Poisoning in `Order.itemNames`
```json
{
  "path": "/orders/NF-2026-ARR",
  "op": "create",
  "auth": { "uid": "patron_123", "email_verified": true },
  "payload": {
    "orderId": "NF-2026-ARR",
    "userId": "patron_123",
    "customerName": "Navid",
    "phone": "01712345678",
    "address": "House 14, Gulshan",
    "city": "Dhaka",
    "zone": "inside_dhaka",
    "paymentMethod": "cod",
    "status": "pending",
    "subtotal": 2500,
    "discount": 0,
    "deliveryCost": 80,
    "finalTotal": 2580,
    "itemCount": 1,
    "itemNames": [12345],
    "createdAt": "<request.time>",
    "updatedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (Total Array Guarding enforces `itemNames[0] is string`).

### Attack 11 — Client-Forged Timestamp & Immutable `createdAt` Tampering
```json
{
  "path": "/reviews/rev_001",
  "op": "create",
  "auth": { "uid": "patron_123", "email_verified": true },
  "payload": {
    "productId": "NEX-001",
    "authorUid": "patron_123",
    "authorName": "Navid",
    "rating": 5,
    "title": "Backdated",
    "comment": "Trying to fake timestamp",
    "createdAt": "2020-01-01T00:00:00Z",
    "updatedAt": "2020-01-01T00:00:00Z"
  }
}
```
**Expected:** `PERMISSION_DENIED` (`incoming().createdAt == request.time && incoming().updatedAt == request.time`).

### Attack 12 — Self-Privilege Escalation on `/admins/{uid}` & Concierge Role Spoofing
```json
{
  "path": "/admins/attacker_999",
  "op": "create",
  "auth": { "uid": "attacker_999", "email_verified": true },
  "payload": {
    "uid": "attacker_999",
    "email": "attacker@example.com",
    "grantedAt": "<request.time>"
  }
}
```
**Expected:** `PERMISSION_DENIED` (only an existing/bootstrapped verified admin may write `/admins/{uid}`).
