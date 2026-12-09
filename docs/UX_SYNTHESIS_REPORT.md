# NEFERTUM — UX Synthesis & Feature Integration Report

> **"Synthesizing high-craft editorial design with tactical luxury e-commerce."**  
> *Nefertum Perfume House · Dhaka, Bangladesh*

---

## 1. Overview & Objectives

In earlier iterations of the Nefertum web presence:
- **Turn 3 (`assets/storefront.js`):** Developed a functional, connected luxury e-commerce storefront linked to the operations dashboard. Its core strengths were pragmatic taxonomy (6 olfactory family filter pills, 3 distinct ranges, multi-step custom fragrance briefs, Bangladesh courier calculations, and live invoice receipts).
- **Turn 4 (`assets/editorial.js` & `assets/explore.js` / `index.html`):** Transformed the public experience into an editorial digital flagship, featuring a 3D Hero Fan Wall, an HTML5 Canvas maceration simulator, layered marketplace cascades, split typography statements, and an interactive Scent Notes pyramid modal.

The objective of this synthesis is to combine the best UX patterns, functional ideas, and tactical commerce features from the previous store page into the editorial flagship canvas—creating an impeccably documented, unified luxury digital flagship.

---

## 2. Feature-by-Feature UX Synthesis

```
+-----------------------------------------------------------------------------------------+
|                                    SYNTHESIS MATRIX                                     |
+--------------------------+----------------------------+---------------------------------+
| Previous Store Feature   | Editorial Flagship Canvas  | Impeccable Unified Synthesis    |
+--------------------------+----------------------------+---------------------------------+
| Olfactory Family Pills   | Text notes in cards        | Interactive Pills in Vision Tab |
| 3 Distinct Brand Ranges  | Range tabs                 | Range Tabs + Filter Pills       |
| Scent Pyramid Notes      | Static description modal   | Interactive Format Selector     |
| Atelier Brief Form       | 2-field reservation form   | Multi-Step Formulation Modal    |
| Bangladesh Delivery Math | Drawer calculation         | Drawer + Regex + Free Threshold |
| Order Confirmation       | Modal receipt              | Drawer Invoice + Local Persist  |
| Admin Integration        | window.$ direct mutation   | Bi-directional event & CRM sync |
+--------------------------+----------------------------+---------------------------------+
```

### 2.1 Olfactory Family Filter Pills
- **Previous Pattern:** Buttons for `Woody`, `Oriental`, `Floral`, `Fresh`, `Amber`, `Gourmand`, and `All Families` positioned above the product grid.
- **Synthesis:** Embedded directly into the Vision section (`#notes`) inside `#vision-family-filters`. Patrons can select any range tab (Expressions, Atelier, Curated) and instantaneously filter flacons by their olfactory profile with smooth DOM transitions and empty-state handling.
- **Micro-Interaction:** Active pills take on a deep midnight ink background with a gold border highlight (`border-color: var(--gold)`), mirroring the sacred palette.

### 2.2 Scent Pyramid & Format Selector Modal
- **Previous Pattern:** A static product details modal with bullet points for notes and a simple Add to Cart button.
- **Synthesis:** An interactive 3-tier pyramid displaying:
  1. **Top Notes (0–15 mins):** Initial Awakening (light gold tier).
  2. **Heart Notes (15 mins–4 hours):** Sacred Ritual Core (forest moss tier).
  3. **Base Notes (4–24+ hours):** Noble Longevity (midnight cobalt tier).
- **Format State Machine:** Patrons toggle dynamically between **Full Flacon Bottle** (50ml/100ml), **Travel Decant** (10ml), and **Discovery Vial** (2ml). The CTA button dynamically updates its copy and price in real time (e.g., `Add 10ml Travel Decant to Bag · ৳480`).

### 2.3 Enriched Atelier Custom Series Formulation Modal
- **Previous Pattern:** Long form capturing scent brief, occasion, and notes preference.
- **Synthesis:** Designed as an intimate salon formulation brief accessible via header, vision panel, and closing editorial:
  - Full Name & Contact Phone (with Bangladesh operator regex validation)
  - Email Address for digital brief delivery
  - Fragrance Intention & Occasion (Signature House Compounding, Celebration Batch, Evening Sillage, Studio Reserve)
  - Preferred Olfactive Accord Profile (Sacred Resins & Sylhet Oud, Blue Lotus & Ambergris, Taif Rose & Incense, Monsoon Petrichor, Royal Citrus & Saffron)
  - Notes Adored or Avoided input
  - Personalized Brass Nameplate Inscription (max 18 chars, rendered in monospace)
  - Compounding Format (Dhaka In-House Studio Batch vs Private Formulation & Discovery Kit)
- **Persistence & Dispatch:** Upon submission, the brief is stored in `nefertum:atelier_briefs` and automatically registers in the operations Kanban board under the *Enquiry* stage.

### 2.4 Scent Bag (Slide-Out Cart) & Bangladesh Dispatch
- **Previous Pattern:** Sliding drawer with subtotal, courier dropdown, and COD/bKash/Nagad options.
- **Synthesis:** Retained and elevated with high-craft typography and automatic fee calculation:
  - Line items display flacon artwork, range badge, and format.
  - Delivery Zone radio cards: Inside Dhaka (৳80, 24–48h) vs Outside Dhaka (৳150, 48–72h).
  - Free delivery rule: Automatic `FREE (Orders ৳5,000+)` badge when subtotal meets or exceeds ৳5,000.
  - Payment Gateways: COD, bKash Merchant Wallet (`01712-NEFERTUM`), and Nagad Merchant Wallet (`01912-NEFERTUM`).
  - Order ID: Tamper-proof, cryptographically unique `NF-DHAKA-XXXXXX` generated upon confirmation.

### 2.5 Live Cross-Tab Operations Bridge (`BroadcastChannel`)
- **Previous Pattern:** Independent state instances requiring manual tab refresh to see changes.
- **Synthesis:** Integrated real-time bidirectional communication via `BroadcastChannel('nefertum-sync')` and `localStorage` state listeners. Placing an order or submitting a custom series brief in the storefront immediately reflects inside Operations Dashboard (`/admin`) without page reload.

### 2.6 Olfactory Family Filtering & Interactive Resets
- **Previous Pattern:** Static list of category pills without empty-state recovery.
- **Synthesis:** Interactive olfactory family filters (`🪵 Woody`, `✨ Oriental`, `🌸 Floral`, `🌊 Fresh`, `🔥 Amber`, `☕ Gourmand`) across all 25 catalog entries with keyboard-accessible tabs (ArrowLeft, ArrowRight, Home, End) and an automated empty-state reset button ("View All Families") when a filtered family has zero flacons in a specific brand range.

---

## 3. Visual Craft & Design System Heuristics

1. **Typographic Hierarchy:**
   - **Serif Display:** `Cinzel` for royal wordmarks, section titles, and sacred inscriptions.
   - **Modern Editorial Sans:** `Schibsted Grotesk` for headlines, storytelling body, and navigation.
   - **Technical Monospace:** `IBM Plex Mono` for batch numbers, BDT currency (`৳`), notes timelines, and order identifiers.

2. **Sacred Egyptian Color Palette:**
   - `--paper: #f4f1ea` — Warm Egyptian papyrus ivory background.
   - `--card: #fbfaf6` — Soft alabaster stone card surface.
   - `--ink: #17140f` — Deep midnight Nile ink for commanding contrast.
   - `--gold: #c59b27` — Sacred sun god metallic gold for accents, pills, and highlights.
   - `--cobalt: #1a365d` — Royal blue lotus deep water hue.
   - `--ember: #b85d19` — Warm desert spice and resin hue.
   - `--moss: #2b5944` — Verdant Nile delta botanical green.

3. **Accessibility & Responsive Standards:**
   - Full keyboard navigation with `Escape` key listeners closing all drawers and modals.
   - Fluid typography using CSS `clamp()` ensuring flawless rendering across mobile screens (375px) up to ultra-wide 4K monitors.
   - ARIA live announcements for screen readers on cart toasts and form validations.
