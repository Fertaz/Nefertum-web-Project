# NEFERTUM — System Architecture & Technical Specification

> **Dhaka, Bangladesh · Luxury Perfume House & In-House Atelier**  
> *Primary Operating Hub: Asia/Dhaka · Currency: Bangladeshi Taka (৳ / BDT)*

---

## 1. Executive Summary & Architectural Vision

NEFERTUM is an atmospheric, high-craft luxury perfume house headquartered in Gulshan, Dhaka, Bangladesh. The digital flagship is architected to deliver a sensory, editorial-grade e-commerce experience fused with the operational power of an enterprise operations dashboard.

This document articulates the complete technical architecture, component topologies, data models, state machines, and synthesis of UX patterns originating from the connected storefront (`assets/storefront.js`) and the editorial flagship modules (`assets/editorial.js` and `assets/explore.js`).

```
+-----------------------------------------------------------------------------------------+
|                                    NEFERTUM FLAGSHIP                                    |
+--------------------------------------------+--------------------------------------------+
|        PUBLIC LUXURY STOREFRONT            |            OPERATIONS DASHBOARD            |
|         Route: / (or /#top)                |         Route: /admin                      |
|                                            |                                            |
|  - 3D Hero Fan Wall                        |  - Live Revenue in BDT (৳)                 |
|  - Marketplace Cascade Stack               |  - Order Fulfillment Pipeline              |
|  - Living Blue Lotus Maceration Studio     |  - 9-Stage Atelier Custom Series Kanban    |
|  - 6 Olfactory Family Filters              |  - Customer CRM & Scent Wardrobe Ledger    |
|  - 3 Distinct Fragrance Ranges             |  - Product Inventory & Batch Control       |
|  - Scent Pyramid Modal (Top/Heart/Base)    |  - Dispatch Analytics & Notice Center      |
|  - Scent Bag Drawer & Bangladesh Checkout  |  - Deep-link switch to Storefront (↗)      |
+--------------------------------------------+--------------------------------------------+
                                      |
                     +--------------------------------+
                     |    ZERO-DEPENDENGINE      |
                     |   - Vanilla ES6 Modules        |
                     |   - Algorithmic SVG Generator  |
                     |   - Native CSS Custom Props    |
                     |   - Pure Node.js HTTP Server   |
                     +--------------------------------+
```

---

## 2. Dual-Flagship Topology

The Nefertum repository unifies two high-craft web experiences under a single, cohesive codebase with zero Node.js server runtime frameworks (client bundles and verification scripts are managed via `package.json`):

### 2.1 Public Editorial Flagship (`/` or `index.html`)
- **Visual Standard:** High-editorial luxury design system featuring fluid typography, warm papyrus surfaces (`#f4f1ea`), deep midnight ink (`#17140f`), and royal Egyptian gold accents (`#c59b27`).
- **Interactive Layers:** 20 distinct architectural sections including 3D fan walls, cascade decks, HTML5 canvas cold maceration visualizer, brand marquees, interactive olfactory pyramid explorers, in-house custom formulation request modals, and slide-out checkout bag.
- **Header Action:** One-click `Dashboard ↗` button linking straight to `/admin`.

### 2.2 Operations & Administration Dashboard (`/admin` or `admin.html`)
- **Operational Standard:** Enterprise dashboard system featuring real-time financial tracking in BDT (`৳`), order fulfillment across Bangladesh's 64 districts, product catalog management, customer intelligence, sales analytics, and the 9-stage Atelier Custom Perfume Kanban board.
- **Header Action:** One-click `Storefront ↗` pill returning back to `/`.

---

## 3. Synthesis: Ideas from the Connected Storefront

The evolution of Nefertum synthesizes the functional strengths of the connected storefront (`assets/storefront.js`) with the editorial visual craftsmanship of the flagship architecture (`assets/editorial.js` & `assets/explore.js`):

| Feature / Domain | Connected Storefront (`storefront.js`) | Editorial Flagship (`editorial.js` / `explore.js`) | Impeccable Unified Architecture |
| :--- | :--- | :--- | :--- |
| **Brand Ranges** | 3 Ranges: Expressions, Atelier, Curated | Visual tabs in Vision section | Fully integrated across Fan Wall, Cascade, Vision tabs, and Modal inspection |
| **Olfactory Families** | 6 Filter pills (Woody, Oriental, Floral, Fresh, Amber, Gourmand) | Mentioned in notes copy | Live reactive filter pills in `#vision-family-filters` with dynamic catalog reflow |
| **Scent Pyramid Explorer** | Static text block in modal | 3-Tier visual pyramid (Top, Heart, Base) | Interactive Scent Pyramid with real-time format/concentration switching (Bottle, Decant, Sample) |
| **Atelier Custom Series** | Multi-step client brief form | Modal with name, phone, inscription | Enriched multi-step brief: Occasion, Adored/Avoided notes, Email, Inscription, Dhaka Studio Batch |
| **Bangladesh Logistics** | Inside Dhaka (৳80), Outside Dhaka (৳150), Free > ৳5,000 | Matching rates in drawer | Strict validation regex (`+8801...`), zone select, automatic free shipping math, live receipt |
| **Order Confirmation** | Pop-up receipt with order number | Modal invoice breakdown | Tamper-proof `NF-DHAKA-XXXXXX` invoice receipt, local persistence, and operations sync |
| **Operations Integration** | Direct in-memory `window.$` mutation | Standalone store module | Bi-directional synchronization: orders & atelier briefs persist to `localStorage` and sync to `window.$` |

---

## 4. Component Architecture & Data Model

### 4.1 Scent Architecture & Pyramid Model
Every fragrance in Nefertum is represented by an immutable olfactory specification:

```typescript
interface Fragrance {
  id: string;                     // e.g. "A1", "B2", "C3"
  name: string;                   // e.g. "Lotus Sacré"
  sub: string;                    // Range classification
  range: 'inspired' | 'custom' | 'authentic';
  rangeLabel: string;             // User-facing range title
  concentration: string;          // e.g. "Extrait de Parfum (30%)"
  family: 'Woody' | 'Oriental' | 'Floral' | 'Fresh' | 'Amber' | 'Gourmand';
  top: string;                    // Volatile notes (0-15 mins)
  heart: string;                  // Resonance core (15 mins - 4 hrs)
  base: string;                   // Fixative trail (4-24+ hrs)
  prices: {
    bottle: number;               // 50ml or 100ml flacon in BDT (৳)
    decant: number;               // 10ml travel decant in BDT (৳)
    sample: number;               // 2ml discovery vial in BDT (৳)
  };
  volumes: {
    bottle: string;
    decant: string;
    sample: string;
  };
  accord: string;                 // Dominant olfactive accord
  season: string;                 // Seasonal recommendation for Bangladesh
  longevity: string;              // e.g. "14+ Hours"
  sillage: string;                // e.g. "Enveloping & Radiant"
  color: string;                  // Primary chromatic flacon hue
  accent: string;                 // Secondary metallic accent hue
  desc: string;                   // Editorial lore and description
}
```

### 4.2 Application Reactive State (`STATE`)
The client-side flagship maintains a reactive state store:

```javascript
export const STATE = {
  cart: [],                       // Active shopping bag line items
  wardrobe: new Set(),            // Favorited flacons saved to Scent Wardrobe
  deliveryZone: 'inside_dhaka',   // 'inside_dhaka' (৳80) or 'outside_dhaka' (৳150)
  deliveryFee: 80,                // Calculated shipping cost in BDT
  paymentMethod: 'cod',           // 'cod', 'bkash', 'nagad'
  activeRangeTab: 'expressions',  // 'expressions', 'atelier', 'curated'
  activeFamilyFilter: 'all',      // 'all', 'Woody', 'Oriental', 'Floral', 'Fresh', 'Amber', 'Gourmand'
  isStudioPlaying: true           // Maceration canvas animation flag
};
```

---

## 5. Operations & Logistics Rules Engine

### 5.1 Bangladesh Delivery Math
The delivery algorithm enforces nationwide courier policies tailored for Dhaka and the remaining 63 districts of Bangladesh:

$$\text{DeliveryFee}(\text{zone}, \text{subtotal}) = \begin{cases} 0 & \text{if } \text{subtotal} \ge 5000 \\ 80 & \text{if } \text{zone} = \text{'inside\_dhaka'} \land \text{subtotal} < 5000 \\ 150 & \text{if } \text{zone} = \text{'outside\_dhaka'} \land \text{subtotal} < 5000 \end{cases}$$

### 5.2 Telecom Mobile Validation
Bangladesh mobile numbers are validated against official operator prefixes (013, 014, 015, 016, 017, 018, 019) supporting international `+880` or domestic `0` prefixes:

```regex
^(?:\+?880|0)?1[3-9]\d{8}$
```

### 5.3 Real-Time Cross-Tab Synchronization Bridge (`BroadcastChannel`)
The public storefront (`/`) and the Operations Dashboard (`/admin`) communicate across browser tabs and windows in real-time via the native `BroadcastChannel` Web API and `StorageEvent` listeners:
- **Channel Identifier:** `'nefertum-sync'`
- **Order Placement Event:** When a patron submits an order via the storefront slide-out bag drawer, an `ORDER_PLACED` message is posted. The operations admin listener instantly consumes this event and unshifts the order into `window.$.orders` and triggers an unread notification in `window.$.notices`.
- **Atelier Brief Event:** When a patron submits an in-house custom series formulation request, an `ATELIER_BRIEF` message is posted. The operations board injects a new Kanban ticket into `window.$.boards[0].cols[0].cards` (the Enquiry column) and generates an alert for the master perfumer.
- **Offline & Cross-Window Persistence:** In addition to active channels, records are stored in `localStorage` keys `nefertum:orders` and `nefertum:atelier_briefs`. On dashboard load or tab refocus, `syncNefertumStore()` hydrates `window.$` state automatically.

---

## 6. Algorithmic SVG Flacon Vector Art Engine (`assets/art.js`)

To guarantee instant load times and zero network image requests, all flacon visuals are dynamically rendered by an algorithmic SVG vector generator:
- **W3C Standards Compliance:** Gradients are encapsulated inside `<defs>` with unique ID references (`url(#vignette_ID)`), completely avoiding invalid inline CSS gradient attribute syntax.
- **Volumetric Shading:** Multi-stop linear gradients create the optical illusion of hand-cut heavy crystal flacons with curved shoulders, golden collar crimps, faceted caps, and shimmering perfume juice.
- **Egyptian Alchemy Glyphs:** Every card embeds authentic vector iconography (lotus buds, ankhs, sacred solar discs, and precision alchemical scales).

---

## 7. Performance & Zero-Dependency Model

1. **Zero Server Runtime Dependencies:** The public storefront and operations surface run on native web standards and bundled ES modules (`npm run build`), while `server.js` and `db.js` use zero external server frameworks.
2. **Native Node.js HTTP Server (`server.js`):** Built strictly with `http`, `fs`, `path`, and `url` standard libraries. No Express, Fastify, or external middleware.
3. **Automated Verification Harness:**
   - Build, Lint & Typecheck (`npm run build`, `npm run lint`, `npm run typecheck`): Compiles client/admin bundles and validates syntax, Firestore rules, and TypeScript types.
   - Unit & Integrity Suite (`test.js`, `npm test`, `npm run test:all`): Validates brand spellings, currency symbols, delivery math, catalog integrity, gradient syntax, and HTTP routes.
   - Playwright Chromium E2E Suite (`node test/e2e/run-e2e.mjs --tier=all`): Drives headless Chromium browser sessions across tiers, verifying DOM rendering, interactive flows, drawer animations, modal interactions, and admin routing.
