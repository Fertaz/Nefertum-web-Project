# NEFERTUM — Operations, Logistics & Commerce Playbook

> **Dhaka, Bangladesh · Luxury Perfume House & In-House Atelier**  
> *Operations Hub: Gulshan, Dhaka · Timezone: Asia/Dhaka (GMT+6) · Currency: Bangladeshi Taka (৳ / BDT)*

---

## 1. Geographic Footprint & Operating Hub

Nefertum operates its formulation laboratory, customer concierge, and logistics dispatch hub from **Gulshan, Dhaka, Bangladesh**. All inventory maceration, packaging, wax sealing, and order dispatches originate from this facility under the official `Asia/Dhaka` timezone.

---

## 🚚 2. Bangladesh Delivery Logistics Engine

Nefertum's fulfillment infrastructure delivers across all 64 administrative districts of Bangladesh, supported by automated rate calculation and zone rules:

```
+-----------------------------------------------------------------------------------------+
|                                BANGLADESH LOGISTICS MATRIX                              |
+----------------------+--------------------+--------------------+------------------------+
| Destination Zone     | Courier Service    | Delivery Charge    | Estimated Dispatch ETA |
+----------------------+--------------------+--------------------+------------------------+
| Inside Dhaka         | Express City Van   | ৳80 (Flat rate)    | 24 – 48 Hours          |
| Outside Dhaka        | Nationwide Air/Road| ৳150 (Flat rate)   | 48 – 72 Hours          |
| Orders ৳5,000+       | Complimentary VIP  | ৳0 (FREE)          | Express Priority       |
+----------------------+--------------------+--------------------+------------------------+
```

### 2.1 Zone Rules & Free Shipping Threshold
- **Inside Dhaka Metropolitan Area:** Covered by direct express parcel couriers (Pathao, Paperfly, RedX, and Nefertum Private Concierge). Delivery fee is **৳80**.
- **Outside Dhaka (All 63 Districts):** Chittagong, Sylhet, Rajshahi, Khulna, Barisal, Rangpur, Mymensingh, Cox's Bazar, Comilla, etc. Delivery fee is **৳150**.
- **Complimentary Delivery:** Any cart totaling **৳5,000 or above** automatically qualifies for free shipping nationwide (`৳0`).

### 2.2 Mathematical Implementation
The logistics rules engine is implemented in `calculateDelivery(zone, subtotal)`:

```javascript
export function calculateDelivery(zone, subtotal) {
  if (subtotal >= 5000) return 0;
  return zone === 'outside_dhaka' ? 150 : 80;
}
```

---

## 💳 3. Payment Methods & Financial Gateways

To accommodate all perfume patrons in Bangladesh, Nefertum provides three trusted payment channels:

### 3.1 Cash on Delivery (COD)
- **Coverage:** Available throughout Dhaka and in all district sadar towns nationwide.
- **Workflow:** The customer inspects the outer wax-sealed box upon delivery and pays the exact order total in cash directly to the courier.

### 3.2 bKash Merchant Payment
- **Merchant Account:** `01712-NEFERTUM` (`01712-345678`)
- **Payment Type:** Merchant Payment (or QR scan via bKash App)
- **Reference:** Order Number (e.g., `ORDER` or `NF-DHAKA-XXXXXX`)
- **Verification:** Instant SMS verification code linked to order clearance.

### 3.3 Nagad Merchant Payment
- **Merchant Account:** `01912-NEFERTUM` (`01912-876543`)
- **Payment Type:** Merchant Payment (or Nagad App transfer)
- **Verification:** Instant invoice clearance notification.

---

## 📱 4. Telecom Mobile Number Validation

To prevent fraudulent orders and ensure courier dispatch reachability, recipient phone numbers are strictly validated against official Bangladesh telecom prefixes:

- **Grameenphone:** `017`, `013`
- **Banglalink:** `019`, `014`
- **Robi Axiata:** `018`
- **Airtel Bangladesh:** `016`
- **Teletalk:** `015`

### Regular Expression Implementation
```javascript
export function isValidBangladeshPhone(phone) {
  const clean = String(phone || '').replace(/[\s\-\(\)]/g, '');
  return /^(?:\+?880|0)?1[3-9]\d{8}$/.test(clean);
}
```

Any malformed input triggers an immediate visual validation highlight on the form and an informative toast notification.

---

## 🧾 5. Order Receipt & Anti-Tamper Identification

Upon checkout completion, Nefertum immediately generates a tamper-proof digital invoice receipt directly inside the slide-out drawer:

- **Order Identifier Format:** `NF-DHAKA-XXXXXX` (e.g., `NF-DHAKA-827543`).
- **Receipt Details Included:**
  - Official Order Reference Code
  - Customer Full Name and Contact Mobile
  - Delivery Destination (Street Address, City, Postal Zone)
  - Operations Hub Confirmation (`Dhaka, Bangladesh · Asia/Dhaka`)
  - Estimated Arrival Window (24–48 Hours or 48–72 Hours)
  - Selected Payment Method (COD, bKash, or Nagad)
  - Final Itemized Payable in BDT (`৳`)
- **Local & Operational Synchronization:**
  - Order records persist in browser `localStorage` under `nefertum:orders`.
  - When operations dashboard state is active (`window.$`), orders immediately push into `window.$.orders` and trigger admin notices in `window.$.notices`.

---

## 📊 6. Operations Dashboard (`/admin`)

The internal operations flagship provides real-time luxury house management:

```
+-----------------------------------------------------------------------------------------+
|                                    OPERATIONS CENTER                                    |
+-------------------+---------------------------------------------------------------------+
| Section           | Core Functions                                                      |
+-------------------+---------------------------------------------------------------------+
| Dashboard         | Revenue overview in BDT (৳), active volume, average order value     |
| Orders            | Real-time fulfillment: Pending -> Paid -> Packed -> Shipped -> Delivered / Cancelled |
| Products          | Catalog management across Inspired, Custom & Authentic ranges       |
| Customers         | Patron CRM, purchase history, and private Scent Wardrobe profiles   |
| Messages          | Concierge customer communications and custom brief inquiries        |
| Analytics         | Sillage preferences, regional district breakdown, seasonal trends   |
| Workspace         | 9-Stage Atelier Custom Series Kanban formulation workflow           |
+-------------------+---------------------------------------------------------------------+
```

### The 9-Stage Atelier Custom Perfume Kanban Workflow
Custom series formulations progress through 9 dedicated stages on the operations board:
1. **Enquiry:** Initial brief submission from storefront (hydrated in real-time via `BroadcastChannel` and `localStorage`).
2. **Consultation:** Gulshan Studio in-house formulation session or private discovery brief.
3. **Scent Brief:** Olfactory architecture sign-off (accord profile, occasion, direction).
4. **Trial Formulation:** Compounding of trial accords in Dhaka formulation room.
5. **Client Review:** Accord evaluation and sillage review.
6. **Formula Refinement:** Perfumer adjustments to base fixatives and accords.
7. **Cold Maceration:** 6-week dark maturation in temperature-controlled room.
8. **Bottling & Engraving:** Hand-crimping, wax batch sealing, and brass engraving.
9. **Handover & Archive:** Delivery to client and proprietary formula archiving.

### Real-Time Storefront to Admin Cross-Tab Bridge
Transactions and custom series formulation requests flow seamlessly across open browser tabs:
- **Zero-Latency Dispatch:** `BroadcastChannel('nefertum-sync')` sends `ORDER_PLACED` and `ATELIER_BRIEF` messages upon patron submission.
- **Operations State Ingestion:** `admin.html` imports the shared state instance (`lt as $`) and automatically populates `window.$.orders` and `window.$.boards[0].cols[0].cards`.
- **Auditable Notifications:** Instant notification pills appear in the dashboard bell icon (`window.$.notices`), alerting operators of incoming BDT revenue and new client custom series submissions.

---

## 🛠️ 7. Verification & Runbook

### Start Local Web Server
```bash
node server.js
# Serves Public Storefront at http://localhost:3000/
# Serves Operations Dashboard at http://localhost:3000/admin
```

### Build, Lint, Typecheck & Unit Test Suite
```bash
npm run build
npm run lint
npm run typecheck
npm test
npm run test:all
```
*Validates client/admin bundling, syntax/lint/types, brand spelling, Dhaka hub, BDT currency, 5 pillars, 3 ranges, olfactory notes pyramid, delivery charges, phone validation regex, SVG gradients, and HTTP server endpoints.*

### Run Playwright Chromium E2E Suite
```bash
node test/e2e/run-e2e.mjs --tier=all
```
*Spawns headless Chromium via Playwright to execute full automated verification across tiers: hero fan wall inspection, range switching, olfactory filtering, cart drawer checkout, phone validation rejection, order receipt confirmation, and admin dashboard mounting.*
