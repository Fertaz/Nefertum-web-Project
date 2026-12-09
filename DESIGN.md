---
name: NEFERTUM
description: The god of fragrance, reborn. Dhaka, Bangladesh luxury perfume house and atelier.
colors:
  papyrus: "#f4f1ea"
  surface: "#fbfaf6"
  sand: "#eae4d8"
  sand-deep: "#dfd7c7"
  ink: "#17140f"
  ink-soft: "#3a342c"
  muted: "#665f54"
  line: "#e2dccf"
  line-strong: "#c9c1b0"
  primary: "#1a365d"
  gold: "#c59b27"
  gold-glow: "#e6c564"
  gold-text: "#785904"
  moss: "#2b5944"
  ember: "#a85012"
  lilac: "#d2c5e8"
  midnight-nile: "#0d1b2a"
  deep-canvas: "#17243b"
  danger: "#b1412a"
  success: "#2b7a4b"
  bkash: "#cf0e60"
  nagad: "#b85200"
typography:
  display:
    fontFamily: 'Cinzel, Georgia, serif'
    fontSize: "clamp(2.3rem, 1.1rem + 5.6vw, 6rem)"
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: "-0.04em"
  headline:
    fontFamily: 'Cinzel, Georgia, serif'
    fontSize: "clamp(2.25rem, 1.2rem + 3.9vw, 5rem)"
    fontWeight: 500
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  title:
    fontFamily: 'Cinzel, Georgia, serif'
    fontSize: "clamp(1.25rem, 1.05rem + 0.8vw, 1.85rem)"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: '"Schibsted Grotesk", "Hanken Grotesk", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: "clamp(1rem, 0.94rem + 0.3vw, 1.25rem)"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  label:
    fontFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: "clamp(0.75rem, 0.72rem + 0.1vw, 0.8125rem)"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.18em"
  admin:
    fontFamily: 'Urbanist, ui-sans-serif, system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  micro:
    fontFamily: 'Urbanist, sans-serif'
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.08em"
rounded:
  xs: "8px"
  sm: "14px"
  md: "20px"
  lg: "28px"
  xl: "36px"
  full: "999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "24px"
  lg: "40px"
  xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
    padding: "0 28px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "#252019"
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
    padding: "0 28px"
    height: "52px"
  button-gold:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "0 28px"
    height: "52px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "0 28px"
    height: "52px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "24px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xs}"
    padding: "0 16px"
    height: "44px"
  badge-pill:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
    padding: "0 16px"
    height: "36px"
  merchant-card:
    backgroundColor: "{colors.sand}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xs}"
    padding: "12px"
---

# Design System: NEFERTUM

## Overview

**Creative North Star: "The Sacred Scent Sanctuary"**

NEFERTUM translates the ancient Egyptian ritual of perfumery into a modern high-craft editorial digital experience. Grounded in Dhaka, Bangladesh, the visual system unites two distinct operational surfaces: an atmospheric, tactile editorial flagship storefront (`/`) with rhythmic architectural pacing, and an enterprise operations command center (`/admin`) with fluid dashboard architecture.

The aesthetic philosophy centers on reverent restraint. Rather than leaning into kitschy mythology or loud commercial retail patterns, NEFERTUM uses organic material metaphors: tactile Papyrus Ivory canvases, deep Nilotic lapis accents, obsidian soot inks, and carefully rationed Solar Crown Gold highlights. Interfaces are calm, deliberate, and immersive, allowing the scent pyramids, physical maceration vessels, and flacon craftsmanship to command attention.

**Key Characteristics:**
- **Sacred Materiality:** Warm papyrus textures, alabaster card surfaces, and sandstone borders replace cold, clinical SaaS whites.
- **Editorial Typography Pairing:** The timeless gravitas of *Cinzel* for hero headlines and royal collections, balanced against the clean, modern scanability of *Schibsted Grotesk* for prose and *IBM Plex Mono* for olfactive metadata.
- **Ceremonial Interaction:** Gentle, weighted transitions (`0.4s cubic-bezier(0.16, 1, 0.3, 1)`), tactile fan cards, and ambient golden glows that reward patron curiosity without sensory overload.
- **Dual-Surface Cohesion:** Public patron storytelling at `/` and merchant operations at `/admin` share the same olfactive color tokens, pill geometries, and typography scales while adapting density to their respective tasks.

## Colors

The palette is derived from ancient Nilotic pigments, sacred resins, and organic paper materials, balanced for accessible contrast across light papyrus and dark midnight environments.

### Primary
- **Deep Lapis** (`#1a365d`): The sacred deep blue of the Nile and lapis lazuli stone. Used for editorial category hero accents, authentic niche curation badges, and deep atmospheric cards.
- **Solar Crown Gold** (`#c59b27`): A warm, burnished antique gold representing the solar crown of Nefertum and raw brass flacon caps. Strictly rationed for focal emblems, active tab underlines, price amounts, and illuminated focus states.
- **Burnished Gold Text** (`#785904`): Deep metallic gold engineered specifically for high-contrast (> 5:1) legible typography and price displays directly over light papyrus ivory and alabaster backgrounds.

### Secondary
- **Sacred Cedar Moss** (`#2b5944`): A rich botanical forest green representing natural plant extraction, incense resins, and the Nefertum Atelier in-house custom series.
- **Desert Amber Ember** (`#a85012`): A deep warm amber-ochre representing aged maceration resins, cart notification badges, and top-note citrus warmth.

### Tertiary
- **Lotus Lilac** (`#d2c5e8`): A soft, muted floral purple evoking the sacred Blue Lotus petal. Used as an editorial accent in storytelling callouts and seasonal discovery sets.

### Neutral
- **Papyrus Ivory** (`#f4f1ea`): The primary warm background canvas. Soft on the eyes, tactile, and reminiscent of unbleached Egyptian papyrus sheets.
- **Alabaster Cream** (`#fbfaf6`): The lifted card and container surface. Provides clean visual separation over papyrus without harsh contrast.
- **Desert Sand** (`#eae4d8`): Warm intermediate tone for merchant payment callouts, filter drawer groups, and chip hover states.
- **Deep Sandstone** (`#dfd7c7`): Textured border and table surface divider tone.
- **Obsidian Midnight Ink** (`#17140f`): Deep, warm soot black. Used for primary typography, solid primary action buttons, and luxury dark contrast blocks.
- **Midnight Nile** (`#0d1b2a`): Deep Egyptian midnight sky. Used for dark mode backdrops and luxury packaging mockups.
- **Deep Canvas Blue** (`#17243b`): Lapis-infused midnight tone for cinematic atelier video frames and carousel backdrops.
- **Scribe Slate** (`#665f54`): Muted silt brown-gray for secondary descriptive text, scent pyramid notes, and helper captions.
- **Papyrus Fiber Border** (`#e2dccf`): Hairline structural divider line for cards, headers, and grid containers.
- **Sandstone Border** (`#c9c1b0`): Stronger tactile border for interactive ghost buttons, hovered inputs, and active borders.

### Operational & Payment Badges
- **Status Mint / Success** (`#2b7a4b`): Positive metric growth and live Dhaka logistics confirmation.
- **Terracotta Alert / Danger** (`#b1412a`): Low stock alert and payment rejections.
- **bKash Merchant Rose** (`#cf0e60`): Official merchant badge and gateway trigger color for bKash mobile payments.
- **Nagad Merchant Amber** (`#b85200`): Official merchant badge and gateway trigger color for Nagad mobile payments (calibrated for ≥4.5:1 WCAG AA text contrast).

### Named Rules
**The Rarity of Gold Rule.** Solar Crown Gold (`#c59b27`) is never used for generic body prose or large background containers. It is strictly reserved for the royal lotus emblem, active navigation hairlines, tabular price highlights, and focused interaction glows (≤8% of any viewport). On light papyrus surfaces, Burnished Gold Text (`#785904`) is used to guarantee accessible WCAG AA contrast.

**The Plain-Language Range Rule.** Whenever an olfactive range or custom formulation is displayed, its poetic label must always be paired with its plain-language commercial meaning: *Nefertum Expressions (Inspired)*, *Nefertum Atelier (Custom)*, or *Nefertum Curated (Authentic)*.

## Typography

The typographic hierarchy establishes clear distinction between editorial prestige, effortless reading, and tabular olfactory specifications.

**Display Font:** Cinzel (with Georgia, serif fallback)  
**Body Font:** Schibsted Grotesk (with Hanken Grotesk, -apple-system, BlinkMacSystemFont, Arial, sans-serif fallback)  
**Label/Mono Font:** IBM Plex Mono (with ui-monospace, Menlo, monospace fallback)  
**Operations/Admin Font:** Urbanist (with ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif fallback)

**Character:** Architectural Roman proportions meet modern Scandinavian clarity and technical laboratory monospace rigor.

### Hierarchy
- **Display** (weight 500, `clamp(2.3rem, 1.1rem + 5.6vw, 6rem)`, line-height 1.02, letter-spacing `-0.04em`): Used for primary hero statements ("The God of Fragrance, Reborn") and major cinematic chapter headlines. Capped at 6rem craft floor.
- **Headline** (weight 500, `clamp(2.25rem, 1.2rem + 3.9vw, 5rem)`, line-height 1.04, letter-spacing `-0.035em`): Section titles, narrative openers, and gallery centerpiece introductions.
- **Title** (weight 600, `clamp(1.25rem, 1.05rem + 0.8vw, 1.85rem)`, line-height 1.2, letter-spacing `-0.02em`): Fragrance names, drawer headers, and bento card titles.
- **Body** (weight 400, `clamp(1rem, 0.94rem + 0.3vw, 1.25rem)`, line-height 1.55, reading measure 46–56ch): Narrative descriptions, atelier custom formulation briefs, and customer assistance guides. Measures: 56ch prose, 46ch narrow columns, 65ch wide callouts.
- **Label** (weight 500, `clamp(0.75rem, 0.72rem + 0.1vw, 0.8125rem)`, letter-spacing `0.18em`, uppercase): Eyebrows, concentration badges, scent pyramid tier headers, and city courier status badges.
- **Admin Title** (weight 600, `28px`, line-height 1.2, letter-spacing `-0.02em`): Operations dashboard page headers and view titles.
- **Admin Head** (weight 700, `18px`, line-height 1.25, letter-spacing `-0.015em`): Sheet headers, modal heads, and kanban column titles.
- **Micro** (weight 700, `11px`, line-height 1.4, letter-spacing `0.08em`, uppercase): Table column headers, card labels, metric eyebrows, and status tags.

### Named Rules
**The Tabular Wealth Rule.** All currency amounts in Bangladeshi Taka (`৳` / `BDT`), order timestamps, phone numbers, and scent pyramid evaporation durations (e.g. 0–15m, 15m–4h, 4–24h+) must be formatted using `IBM Plex Mono` with `font-variant-numeric: tabular-nums lining-nums` to maintain pristine vertical alignment across cards and administrative tables.

**The Butterick Line-Wrap Rule.** Headings and short centered statements must declare `text-wrap: balance` to prevent awkward line breaks and orphaned words. Body paragraphs, story copy, and notes declare `text-wrap: pretty` to pull down adjacent words beside lone trailing tails.

**The 11px Legibility Floor Rule.** Under no circumstances may functional text, interactive buttons, badges, or accord labels fall below `11px`.

## Layout

NEFERTUM utilizes a fluid spatial grid bounded by a maximum container width of `1840px` (`--max: 1840px`) and responsive margins (`clamp(16px, 4vw, 72px)`). Pacing alternates between expansive, breathable storytelling viewports and high-density operational data cards.

- **Hero Fan Wall:** A dynamic card fan with calibrated radial translation and rotational offsets (`calc(var(--r) * 1deg)`), giving patrons a tactile sense of shuffling through master flacons.
- **The Cascade:** Asymmetric staggered grid (`minmax(0, 0.85fr)` to `minmax(0, 1.15fr)`) illustrating the three core product ranges with floating interactive badge chips.
- **Bento Stories Grid:** Two-column staggered narrative containers (`gap: clamp(16px, 1.6vw, 28px)`) celebrating artisanal perfumery, brass engraving, and maceration science.
- **Canonical PDP Overlay:** Dedicated fullscreen overlay (`.nf-pdp-overlay`) featuring sticky gallery viewport, Fragrantica accord bar charts, 3-tier pyramid notes, decant size ladder, and verified review submissions.
- **Responsive Adaptation:** Breakpoints at `820px` (collapsing navigation to mobile pill dock, transforming grids to single-column feeds, and reducing fan spread) and `560px` (stacking checkout forms and switching membership cards into vertical carousels).

## Elevation & Depth

NEFERTUM adopts a **Warm Papyrus Layering with Ambient Glow** philosophy. The interface is flat and grounded at rest, avoiding distracting drop shadows on passive content. Elevation represents physical user presence and state change.

### Shadow Vocabulary
- **Card Rest:** Flat with a subtle 1px sandstone border (`border: 1px solid var(--line)`).
- **Card Elevation / Hover:** `box-shadow: 0 14px 36px -14px rgba(23, 20, 15, 0.24)`. The element lifts 2–4px on the Y-axis.
- **Solar Gold Glow:** `box-shadow: 0 4px 20px rgba(197, 155, 39, 0.22)`. Applied to active gold CTA buttons and selected scent pyramid filters.
- **Drawer & Modal Shadow:** `box-shadow: -10px 0 40px rgba(0,0,0,0.3)` and backdrop blur `12px` (`background: rgba(18, 16, 12, 0.65)`).

### Named Rules
**The Rest-at-Peace Rule.** Elements sit peacefully on the papyrus surface at rest. Depth, shadows, and 3D rotational perspective engage only in response to deliberate patron intention (cursor hover, keyboard focus, or modal invocation).

## Shapes

The geometric vocabulary balances the timeless discipline of classical architecture with the soft, tactile ergonomics of modern capsules.

- **Capsules & Full Radii (`999px`):** Used for interactive buttons (`.btn`), category filter pills (`.family-pill`), city logistics tags, and floating annotation chips.
- **Structural Radii:**
  - `8px` (`--r-xs`): Thumbnail frames, radio option selectors, and internal metric pills.
  - `14px` (`--r-sm`): Scent cards, frame thumbnails, and cart line items.
  - `20px` (`--r-md`): Feature banners, floating navigation docks, and interactive panels.
  - `28px` (`--r-lg`): Bento narrative cards, cinema studio frames, modals, and footer containers.
  - `36px` (`--r-xl`): Monumental statement frames and hero display containers.
- **Hairline Borders:** Consistent `1px solid var(--line)` borders provide structural separation without visual weight.

## Components

### Buttons
- **Shape:** Pill capsule (`border-radius: 999px`, height `clamp(44px, 2.6vw + 22px, 54px)`).
- **Primary Ink (`.btn--ink`):** Solid Obsidian Midnight (`#17140f`) fill with Alabaster Cream text. Hover elevates 2px with `background: #252019`.
- **Solar Gold (`.btn--gold`):** Solar Crown Gold (`#c59b27`) fill with Obsidian text, 600 font weight. Hover applies ambient gold glow.
- **Ghost (`.btn--ghost`):** Transparent background with Sandstone border (`1px solid #c9c1b0`). Hover fills with `rgba(23, 20, 15, 0.05)`.
- **Icon Button (`.icon-btn`):** Circular `42px` button with centered vector icon, scaling to `1.04` on hover.

### Olfactory Accord & Family Pills
- **Style:** Capsule pill with transparent background and 1px border.
- **Active State (`.is-active`):** Solid Obsidian Midnight fill, Solar Gold border, Alabaster Cream text, and ambient drop shadow.
- **Palette:** 53 data-visualization colors mapping to the Michael Edwards Fragrance Wheel taxonomy.

### Scent Product Cards (`.s-card` / `.nf-card`)
- **Corner Style:** `14px` rounded corners.
- **Media Frame:** Fixed aspect ratios (`3/4` for portrait flacons, `1/1` for fans, `4/3` for workshop bento).
- **Provenance Pill:** Discrete badge indicating compounding origin (*"DHAKA ATELIER MACERATION"*, *"GULSHAN STUDIO"*).
- **Quick Decant Popover:** Micro-popover attached to "+ Bag" action offering 2ml, 5ml, 10ml, 30ml, 50ml, 100ml options.

### bKash & Nagad Official Merchant Card
- **Style:** Distinct sand card (`#eae4d8`) inside checkout drawer with official merchant numbers (`01712-345678` / `01912-876543`).
- **Interactive Action:** 1-click "Copy Number" button with robust clipboard fallback (`document.execCommand`), QR indicator, and 3-step payment guide.

### Navigation & Command Center
- **Storefront Navigation (`.s-nav`):** Fixed top glass bar (`height: clamp(64px, 4.2vw, 80px)`), `backdrop-filter: blur(14px)`, featuring royal Blue Lotus emblem, city logistics indicator (`Dhaka Express 24h`), and bag counter pill.
- **Operations Dock (`/admin`):** Floating bottom icon dock (`[ 🔍 ⚙️ ❓ 🌙 ]`) with `padding-bottom: 104px` container clearance ensuring zero visual occlusion.

### Canonical Overlays & Drawers
- **Canonical PDP Overlay (`#nf-pdp-overlay`):** Fullscreen layered detail view displaying sticky flacon gallery, accord bars, 3-tier scent pyramid (Opening 0–15m, Heart 15m–4h, Drydown 4–24h+), 7-step decant size ladder, and patron review form.
- **Cart & Checkout Drawer (`#cart-drawer`):** Right-hand slide-over with delivery progress bar, bKash/Nagad merchant verification, and wax-seal gift checkbox.
- **B2B Wholesale Trade Modal (`#nf-wholesale-modal`):** Dedicated trade inquiry card with 1kg drum quotes and direct WhatsApp concierge integration.

## Do's and Don'ts

### Do:
- **Do** maintain the exact brand wordmark spelling `NEFERTUM` and tagline *"The god of fragrance, reborn."*
- **Do** format all currency in Bangladeshi Taka (`৳` or `BDT`) using `IBM Plex Mono` with tabular numerals.
- **Do** clearly distinguish between *Nefertum Expressions (Inspired)*, *Nefertum Atelier (Custom)*, and *Nefertum Curated (Authentic)* across every product view.
- **Do** pair every Egyptian poetic narrative with verified olfactive pyramid breakdowns (Top, Heart, Base).
- **Do** respect patrons' motion preferences by pausing canvas maceration animations under `prefers-reduced-motion: reduce`.
- **Do** preserve the ceremonial 2.2-second Obsidian intro curtain on initial visits to build authentic sensory anticipation.

### Don't:
- **Don't** use faux-Egyptian clip art, cartoon pharaoh illustrations, or kitschy pseudo-hieroglyphic fonts.
- **Don't** use garish neon checkout buttons, flash-sale countdown timers, or fake social proof notification popups.
- **Don't** use Solar Crown Gold for generic long-form body text or large background fills (violates The Rarity of Gold Rule).
- **Don't** expose internal merchant cost prices or B2B drum wholesale quotes in the consumer catalog filter drawer.
- **Don't** introduce Node.js server runtime frameworks or heavy third-party UI component libraries beyond the lightweight `package.json` build/lint/typecheck/test tooling (`npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:all`).
