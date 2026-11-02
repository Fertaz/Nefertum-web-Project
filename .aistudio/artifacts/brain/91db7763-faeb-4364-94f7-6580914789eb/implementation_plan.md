# Implementation Plan: Lightweight 3-Question Olfactory Ritual Modal

A refined, non-intrusive discovery experience inspired by luxury fragrance houses (Le Labo, Byredo, Penhaligon's). Eliminates homepage scroll roadblocks and heavy mathematical abstractions, replacing them with a subtle trigger in the `#collection` toolbar, a lightweight 3-step modal dialog, a clean vanilla JS tag-matching algorithm, and immediate 2-flacon conversion payoff.

---

## User Review Required

> [!NOTE]
> **Summary of Pivots Based on Feedback**:
> 1. **No Homepage Roadblock**: No inline sections inserted above `#collection`. The product catalog remains immediately accessible at its original scroll position.
> 2. **Subtle Trigger**: A tasteful luxury CTA button (`"Not sure which flacon suits your skin? Take the 3-question Olfactory Ritual"`) placed directly into the `#collection` filter bar.
> 3. **Modal Dialog (`<dialog>`)**: Opens on demand with backdrop blur and smooth fade; closes via `ESC`, backdrop click, or `×` button without reloading or shifting the page.
> 4. **3 Questions Max**: Vibe (Oud/Resin vs Citrus/Papyrus vs Lotus/Floral vs Leather/Incense) &rarr; Occasion (Evening Assembly vs Daily Aura) &rarr; Format (Full Extrait Flacon vs 10ml Decant).
> 5. **Simple Tag-Intersection Algorithm**: Replaced vector math with a ~35-line standard array filter/scoring routine using Nefertum's existing `FRAGRANCES` array in `assets/art.js`.
> 6. **Immediate Payoff**: Presents exactly the top 2 matched flacons with:
>    - Primary match rationale (`"Matches your preference for Sovereign Woods & Grand Evening Assemblies"`)
>    - Direct **"Add 10ml Decant / 50ml Flacon"** action (injects into `cart`)
>    - Direct **"Ask Concierge"** button (pre-populates the live Concierge chat drawer)
>    - Direct **"Highlight in Catalog"** link

---

## Proposed Changes

### 1. Storefront Markup (`index.html`)

- **Subtle Trigger in Collection Header / Toolbar**:
  - Located within `.collection-bar` or `.collection-header` in `<section id="collection">`:
    ```html
    <button id="btn-open-ritual" class="btn-ritual-trigger" type="button" aria-haspopup="dialog" aria-controls="modal-ritual">
      <svg class="icon icon-sm" aria-hidden="true"><use href="#i-dropper"/></svg>
      <span>Unsure where to start? <em>Take the 3-Question Olfactory Ritual</em></span>
      <svg class="icon icon-xs" aria-hidden="true"><use href="#i-arrow"/></svg>
    </button>
    ```

- **Lightweight Modal Dialog (`<dialog id="modal-ritual">`)**:
  - Placed at the bottom of `index.html` alongside existing modals/drawers (`#quick-view`, `#concierge-drawer`).
  - Native accessible `<dialog>` element with:
    - Modal Header: Sacred lotus mark, title (*"The Olfactory Ritual"*), step counter (*"Question 1 of 3"*), and close button (`#btn-close-ritual`).
    - **Question 1 (The Vibe / Mood)**:
      - *Sovereign & Commanding* (Oud, Amber, Rare Resins, Royal Woods)
      - *Radiant & Sunlit* (Citrus, Bergamot, Spiced Egyptian Papyrus)
      - *Meditative & Sacred* (Blue Lotus, Incense, White Flowers, Kyphi)
      - *Enigmatic & Deep* (Smoked Leather, Dark Spices, Black Tea, Tobacco)
    - **Question 2 (The Setting / Occasion)**:
      - *Grand Evening Assembly* (Intense projection, lingering sillage, night warmth)
      - *Daily Signature Aura* (Refined intimate trail, versatile, year-round comfort)
    - **Question 3 (The Format & Concentration)**:
      - *Bespoke Extrait Flacon (50ml / 100ml)* (High concentration 30–40%, maximum longevity)
      - *Discovery Travel Decant (10ml)* (Intimate exploration before commissioning full bottle)
    - **Results Stage (`#ritual-results`)**:
      - Displays the top 2 matched flacons side-by-side.
      - Displays clear reason: e.g., *"Matched on Royal Lotus + Evening Projection"*.
      - CTA 1: **"Add to Bag (10ml Decant / 50ml Flacon)"** &rarr; updates live cart badge and opens bag preview.
      - CTA 2: **"Inquire via Concierge"** &rarr; opens the Atelier Concierge drawer pre-seeded with: *"I was matched with [Perfume Name] during the Olfactory Ritual and would love to consult before ordering."*
      - CTA 3: **"Restart Ritual"** or **"Close & Browse All"**.

### 2. Client-Side Tag Matching & Modal Engine (`assets/nefertum.js`)

- **Modal Controller**:
  - Native `.showModal()` and `.close()` methods.
  - Traps keyboard focus; handles `Escape` key naturally.
  - Step progression state (`currentStep: 1..3`). "Back" and "Restart" actions without page reload.
- **Tag Intersection Matcher (~35 lines)**:
  ```javascript
  function matchFragrances(answers) {
    const { vibeTags, occasion, format } = answers;
    return FRAGRANCES.map(f => {
      let score = 0;
      // 1. Tag & accord intersections
      const matches = f.accords.filter(a => vibeTags.includes(a.toLowerCase())).length;
      score += matches * 3;
      if (vibeTags.some(v => f.description.toLowerCase().includes(v) || f.family.toLowerCase().includes(v))) {
        score += 2;
      }
      // 2. Occasion alignment
      if (occasion === 'evening' && (f.concentration.includes('35%') || f.accords.includes('Amber') || f.accords.includes('Oud'))) score += 2;
      if (occasion === 'daily' && (f.family.includes('Fresh') || f.family.includes('Floral') || f.concentration.includes('25%') || f.concentration.includes('30%'))) score += 2;
      // 3. Rating & popularity tie-breaker
      score += (f.rating || 4.5) * 0.5;
      return { fragrance: f, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(res => res.fragrance);
  }
  ```
- **Cart & Concierge Glue**:
  - Connects matched cards directly to `window.nefertumCart.add(id, size, price)`.
  - Seamlessly bridges to `window.openConciergeWithPrompt(text)` or existing concierge drawer triggering.

### 3. Luxury Modal & Trigger Styling (`assets/nefertum.css`)

- **Trigger Button**:
  - Elegant, understated gold-bordered chip in `.collection-bar`:
  - Hover state with subtle gold shimmer and micro-translation.
  - Respects responsive widths: compact on mobile screens (`<640px`), full elegant text on desktop.
- **Modal Aesthetic**:
  - Egyptian papyrus background (`#f4f1ea`) with warm obsidian text (`#0c0b09`) and fine antique gold borders (`#c99a3e`).
  - Backdrop blur (`backdrop-filter: blur(8px); background: rgba(12, 11, 9, 0.65)`).
  - Smooth scale-and-fade entry animation (`transform: scale(0.97) translateY(8px) -> scale(1) translateY(0)` in 200ms).
  - Zero-pill discipline: choices are presented as crisp, gold-edged tactile rectangular cards with royal Egyptian lotus icons.
  - Fully accessible with high-contrast text conforming to WCAG AA.

---

## Verification Plan

### Automated Tests
1. **Matching Logic Assertions (`test.js`)**:
   - Unit test `matchFragrances()` with diverse choices:
     - Selecting "Sovereign Oud" &rarr; verifies Oud/Amber heavy flacons (e.g., *Oud Royale*, *The Pharaoh's Elixir*) are in top 2.
     - Selecting "Radiant Citrus" &rarr; verifies Citrus/Fresh flacons (e.g., *Alexandria Dawn*, *Nile Breeze*) are in top 2.
     - Selecting "Meditative Lotus" &rarr; verifies Sacred Lotus/Floral flacons are in top 2.
   - Assert the return value is always an array of exactly 2 valid fragrance objects.
2. **DOM & Interaction Tests (`test-e2e.js`)**:
   - Verify `#btn-open-ritual` is present in the DOM within `#collection`.
   - Verify `#modal-ritual` is initially closed.
   - Simulate click on `#btn-open-ritual` &rarr; modal opens.
   - Step through Q1, Q2, Q3 &rarr; results container is displayed with 2 fragrance cards.
   - Click "Add to Bag" on result card &rarr; item count in cart increases.
   - Verify modal closes upon clicking close button or pressing `Escape`.
   - Run `node test.js` and `node test-e2e.js` (ensuring 100% test pass rate).

### Manual / Browser Verification (`playwright-cli`)
1. Open `http://localhost:3000/` and scroll to `#collection`.
2. Inspect the trigger button visually in both desktop (1440px) and mobile viewport (375px).
3. Click trigger, advance through the 3 ritual questions, verify transitions and responsive layout.
4. Test "Add Decant to Bag" and verify that the cart drawer opens or counter increments.
5. Test "Ask Concierge" and verify that the concierge drawer opens with the pre-filled question.
6. Verify browser console reports 0 errors or warnings.
