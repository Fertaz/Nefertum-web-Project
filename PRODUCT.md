# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary patrons are discerning fragrance collectors, luxury gift seekers, and perfume enthusiasts in Bangladesh (headquartered in Dhaka with nationwide reach).

- **Occasions & Situations:** Curating signature olfactory identities, sourcing genuine hard-to-find niche bottles, purchasing long-lasting Extrait formulations suited to Bangladesh's climate, and acquiring exclusive in-house custom series formulations.
- **Jobs to be Done:** Explore scent pyramids, understand fragrance notes and concentrations, place orders with native Bangladesh payment methods (COD, bKash, Nagad), receive reliable door-to-door courier delivery, and reserve exclusive in-house custom atelier series formulations.

## Product Purpose

NEFERTUM exists to resurrect the ancient ritual of fragrance as an authentic, high-craft luxury perfume house and atelier based in Dhaka, Bangladesh. Success means establishing enduring patron trust through uncompromised product authenticity, transparent range categorization, atmospheric sensory storytelling, and seamless order fulfillment.

## Positioning

Unlike mass-market perfume retailers or opaque clone sellers, NEFERTUM positions itself as an authentic artisanal luxury fragrance house with three clear, transparent tiers:

1. **Nefertum Expressions (Inspired Perfumes):** Transparently disclosed Nefertum-branded formulations paying tribute to classic accords, compounded at 25–30% Extrait de Parfum concentration for profound sillage.
2. **Nefertum Atelier (Custom Perfumes):** Proprietary small-batch artisanal custom series compounded in-house in Nefertum's Dhaka atelier, featuring rare natural extracts, long cold maceration, and personalized brass-engraved flacons.
3. **Nefertum Curated (Authentic Perfumes):** 100% genuine third-party niche and designer master bottles (Creed, MFK, Amouage, Nishane, Xerjoff) with verified provenance and sealed batch codes.

## Operating Context

- **Geographic & Cultural Center:** Dhaka, Bangladesh (operating timezone `Asia/Dhaka`).
- **Commercial Currency:** Bangladeshi Taka (`৳` / `BDT`), formatted with tabular numerals.
- **Logistics & Delivery:** Inside Dhaka express delivery (৳80, 24–48h), Outside Dhaka nationwide delivery (৳150, 48–72h), with complimentary shipping on orders ৳5,000 and above.
- **Payment Infrastructure:** Cash on Delivery (COD) nationwide, bKash Merchant Wallet, Nagad Merchant Wallet, and credit card processing.
- **Operations Infrastructure:** Real-time bi-directional sync (`BroadcastChannel` & local storage) between storefront patron transactions and the operations dashboard at `/admin`.

## Capabilities and Constraints

- **Dual-Surface Architecture:** Single unified repository serving the public editorial luxury flagship (at `/`) and the operations administration dashboard (at `/admin`).
- **Zero Server Runtime Dependencies:** The Node.js server (`server.js`, `db.js`) runs strictly on standard built-ins without Express or middleware frameworks; client bundles and verification gates use `package.json` tooling (`esbuild`, `eslint`, `typescript`, `react`, `firebase`, `motion`) via `npm run build`.
- **Olfactory Taxonomy:** 3-tier scent pyramid (Top Notes: 0–15m, Heart Notes: 15m–4h, Base Notes: 4–24h+), concentration descriptors, format options (Full Flacon Bottle, 10ml Travel Decant, 2ml Discovery Sample), and 6 olfactory families (`Woody`, `Oriental`, `Floral`, `Fresh`, `Amber`, `Gourmand`).
- **Form & Contact Validation:** Bangladesh phone number regex enforcement (`^(?:\+?880|0)?1[3-9]\d{8}$`).
- **Order Security:** Tamper-proof alphanumeric receipt generation (`NF-DHAKA-XXXXXX`).
- **Ethical Integrity:** Egyptian temple-of-scent narrative treated strictly as poetic brand storytelling; no unsubstantiated health, medical, or psychological guarantees.

## Brand Commitments

- **Brand Wordmark:** `NEFERTUM` (exact spelling: `N-E-F-E-R-T-U-M`).
- **Tagline:** *"The god of fragrance, reborn."*
- **Five Sacred Pillars:** *Ritual, Awakening, Craft, Heritage, and Emotional Renewal*.
- **Brand Personality:** Refined, atmospheric, trustworthy, contemporary, and effortless to navigate.
- **Provisional Palette:** Midnight Nile (`#0D1B2A`), Deep Lapis (`#1B3157`), Papyrus Ivory (`#F4EBDD`), Obsidian (`#181818`), Antique Gold (`#B08D57`), Nile Teal (`#234D4A`), Muted Lotus (`#A88AA5`), Sandstone (`#D4C5A9`).
- **Sacred Emblem:** Royal Blue Lotus geometric vector motif.

## Evidence on Hand

- **Production Codebase:** Zero-framework Node.js server in [`server.js`](server.js).
- **Catalog Dataset:** 2,078 structured luxury fragrance SKUs in [`assets/publicCatalog.json`](assets/publicCatalog.json) with curated fallback profiles in [`assets/art.js`](assets/art.js).
- **Editorial Storefront:** Interactive architectural sections and full Explore/PDP overlay in [`index.html`](index.html).
- **Operations Dashboard:** Enterprise operations dashboard in [`admin.html`](admin.html).
- **Automated Verification:** Passing unit integrity suite [`test.js`](test.js) (`npm test` / `npm run test:all`) and Playwright Chromium E2E suite [`test/e2e/run-e2e.mjs`](test/e2e/run-e2e.mjs) (`node test/e2e/run-e2e.mjs --tier=all`).
- **Remote Source:** Version-controlled GitHub repository at [https://github.com/Fertaz/Nefertum-web-Project](https://github.com/Fertaz/Nefertum-web-Project).

## Product Principles

1. **Radical Transparency & Provenance:** Never obfuscate or mislead on product origins. Third-party niche bottles, inspired tribute formulations, and in-house custom series orders remain distinctly identified across every view.
2. **Atmospheric Sensory Immersion:** Visual, tactile, and typographic design must honor the sacred ritual of scent—utilizing natural papyrus textures, midnight inks, warm golds, and deliberate motion.
3. **Frictionless Bangladesh Operations:** Remove friction for Bangladeshi patrons through native BDT (`৳`) pricing, local courier calculations, familiar mobile payment options (bKash, Nagad), and real-time order confirmation receipts.
4. **Architectural Purity & Zero Server Bloat:** Maintain peak speed, resilience, and maintainability by using clean web standards, zero Node.js server runtime frameworks, and deterministic `npm run build` client bundles.

## Accessibility & Inclusion

- Conforms to WCAG 2.1 AA standards for color contrast across both light Papyrus and dark Midnight Nile themes.
- Comprehensive keyboard accessibility: `Arrow` keys for category tabs, `Tab` focus management, and global `Escape` key dismissal for all modals and flyout drawers.
- Reduced-motion queries (`prefers-reduced-motion: reduce`) automatically pause canvas maceration particle physics and 3D card perspective hover tilts.
