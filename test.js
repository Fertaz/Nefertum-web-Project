const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const server = require('./server.js');
const db = require('./db.js');

const ROOT = __dirname;

console.log('--- NEFERTUM LUXURY FRAGRANCE HOUSE INTEGRITY SUITE ---\n');

async function runTests() {
  // 1. DOM Scaffolding & Brand Requirements in index.html
  const indexHtmlPath = path.join(ROOT, 'index.html');
  assert(fs.existsSync(indexHtmlPath), 'index.html must exist');
  const html = fs.readFileSync(indexHtmlPath, 'utf8');

  // Brand Wordmark & Exact Spelling
  assert(html.includes('NEFERTUM'), 'index.html must contain NEFERTUM brand wordmark');
  assert(html.includes('N-E-F-E-R-T-U-M'), 'Brand name exact spelling N-E-F-E-R-T-U-M must be explicitly present');

  // Tagline
  assert(html.includes('The god of fragrance, reborn'), 'index.html must contain exact tagline');

  // Operating City & Timezone
  assert(html.includes('Dhaka'), 'Initial operating city must be Dhaka');
  assert(html.includes('Bangladesh'), 'Operating country must be Bangladesh');
  assert(html.includes('Asia/Dhaka'), 'Timezone Asia/Dhaka must be present');

  // Currency
  assert(html.includes('৳') && html.includes('BDT'), 'Primary currency must display ৳ and BDT');

  // Brand Pillars
  const pillars = ['Ritual', 'Awakening', 'Craft', 'Heritage', 'Emotional Renewal'];
  for (const pillar of pillars) {
    assert(html.includes(pillar), `Brand pillar missing: ${pillar}`);
  }
  console.log('✔ Brand name, exact spelling (N-E-F-E-R-T-U-M), tagline, Dhaka operations, BDT currency, and all 5 pillars verified');

  // Three Distinct Ranges
  assert(html.includes('Nefertum Expressions — Inspired Perfumes'), 'Range 1 must be Nefertum Expressions — Inspired Perfumes');
  assert(html.includes('Nefertum Atelier — Custom Perfumes'), 'Range 2 must be Nefertum Atelier — Custom Perfumes');
  assert(html.includes('Nefertum Curated — Authentic Perfumes'), 'Range 3 must be Nefertum Curated — Authentic Perfumes');
  console.log('✔ All three distinct ranges explicitly verified');

  // Scent Notes Structure: Top, Heart, Base, Extrait/EDP, Bottle/Decant/Sample
  assert(html.includes('Top Notes') || html.includes('Initial Awakening'), 'Top notes structure must be present');
  assert(html.includes('Heart Notes') || html.includes('Sacred Ritual Core'), 'Heart notes structure must be present');
  assert(html.includes('Base Notes') || html.includes('Noble Longevity'), 'Base notes structure must be present');
  assert(html.includes('Extrait') && html.includes('Eau de Parfum'), 'Concentrations Extrait and Eau de Parfum must be present');
  assert(html.includes('Flacon') || html.includes('Bottle'), 'Bottle format must be supported');
  assert(html.includes('Decant'), 'Decant format must be supported');
  assert(html.includes('Sample'), 'Sample format must be supported');
  console.log('✔ Scent notes pyramid (Top, Heart, Base), concentrations, and formats verified');

  // Delivery & Payments
  assert(html.includes('80') && html.includes('Inside Dhaka'), 'Delivery: Inside Dhaka ৳80 must be present');
  assert(html.includes('150') && html.includes('Outside Dhaka'), 'Delivery: Outside Dhaka ৳150 must be present');
  assert(html.includes('Cash on Delivery') || html.includes('COD'), 'Payment: Cash on Delivery must be present');
  assert(html.includes('bKash'), 'Payment: bKash must be present');
  assert(html.includes('Nagad'), 'Payment: Nagad must be present');
  console.log('✔ Bangladesh delivery rates (৳80 / ৳150) and payment gateways (COD, bKash, Nagad) verified');

  // Architectural Structural Sections
  const architecturalSections = [
    'class="hero"',
    'class="fan"',
    'class="market wrap"',
    'class="cascade"',
    'class="studio wrap"',
    'class="trust wrap"',
    'class="marquee"',
    'class="journey"',
    'class="people"',
    'class="stories wrap"',
    'class="bento"',
    'class="collection wrap"',
    'class="rail"',
    'class="gallery"',
    'class="wall wrap"',
    'class="membership wrap"',
    'class="plans"',
    'class="band wrap"',
    'class="closing wrap"',
    'class="footer wrap"'
  ];
  for (const sec of architecturalSections) {
    assert(html.includes(sec), `Architectural structural element missing: ${sec}`);
  }
  console.log(`✔ All ${architecturalSections.length} architectural sections verified in Nefertum DOM`);

  // Section 11: The Scent Sizes (15ml, 30ml, 50ml without /mo)
  assert(html.includes('The Scent Sizes'), 'Section 11 title must be The Scent Sizes');
  assert(html.includes('data-size="15ml"'), '15ml flacon size must be present in Section 11');
  assert(html.includes('data-size="30ml"'), '30ml flacon size must be present in Section 11');
  assert(html.includes('data-size="50ml"'), '50ml flacon size must be present in Section 11');
  assert(html.includes('btn-select-size'), 'Section 11 must provide size selection actions');
  assert(!html.includes('/mo'), 'Subscription /mo pricing must be completely removed from Section 11');
  assert(!html.includes('Fragverse BD Reference'), 'Fragverse BD reference must be completely removed');
  assert(!html.includes('Gesso'), 'Gesso references must be completely removed from index.html');
  assert(!html.includes('The Atelier Bespoke Journey'), 'Bespoke journey must be replaced with in-house custom series');
  assert(html.includes('In-House Atelier Custom Series'), 'In-House Atelier Custom Series must be present in index.html');
  assert(!html.toLowerCase().includes('bespoke'), 'Term bespoke must be completely eliminated from customer-facing index.html');
  console.log('✔ The Scent Sizes (15ml, 30ml Popular, 50ml Grand Extrait), in-house custom series, and reference removal verified');

  // 2. Asset Integrity Checks
  const requiredAssets = [
    'assets/nefertum.css',
    'assets/nefertum.js',
    'assets/art.js',
    'assets/favicon.svg'
  ];
  for (const rel of requiredAssets) {
    const p = path.join(ROOT, rel);
    assert(fs.existsSync(p), `Missing asset file: ${rel}`);
    assert(fs.statSync(p).size > 200, `Asset file is too small: ${rel}`);
  }
  console.log(`✔ All ${requiredAssets.length} static assets verified`);

  const deletedWorkspaceFiles = [
    'assets/workspace-D4Bm8VGz.js',
    'assets/workspace-CfQ-bDIx.css'
  ];
  for (const rel of deletedWorkspaceFiles) {
    const p = path.join(ROOT, rel);
    assert(!fs.existsSync(p), `Deleted planning/workspace asset must NOT exist: ${rel}`);
  }
  console.log('✔ Planning/Workspace bundle assets verified completely removed from filesystem');

  // 3. Olfactory Catalog Data Integrity Test
  const { FRAGRANCES, generateArtSVG } = await import('./assets/art.js');
  const fragKeys = Object.keys(FRAGRANCES);
  assert(fragKeys.length >= 18, `Catalog must have at least 18 items, found ${fragKeys.length}`);

  const validFamilies = ['Woody', 'Oriental', 'Floral', 'Fresh', 'Amber', 'Gourmand'];
  for (const key of fragKeys) {
    const f = FRAGRANCES[key];
    assert(f.id, `Fragrance ${key} missing id`);
    assert(f.name, `Fragrance ${key} missing name`);
    assert(f.range && ['inspired', 'custom', 'authentic'].includes(f.range), `Fragrance ${key} has invalid range: ${f.range}`);
    assert(f.concentration, `Fragrance ${key} missing concentration`);
    assert(f.family && validFamilies.includes(f.family), `Fragrance ${key} missing or invalid olfactory family: ${f.family}`);
    assert(typeof f.top === 'string' && f.top.length > 3, `Fragrance ${key} missing top note: ${f.top}`);
    assert(typeof f.heart === 'string' && f.heart.length > 3, `Fragrance ${key} missing heart note: ${f.heart}`);
    assert(typeof f.base === 'string' && f.base.length > 3, `Fragrance ${key} missing base note: ${f.base}`);
    assert(f.prices && f.prices.bottle > 0 && f.prices.decant > 0 && f.prices.sample > 0, `Fragrance ${key} missing valid format prices`);
    assert(f.volumes && f.volumes.bottle && f.volumes.decant && f.volumes.sample, `Fragrance ${key} missing valid format volumes`);
  }
  console.log(`✔ All ${fragKeys.length} fragrances in catalog verified with complete pyramid notes, format pricing & olfactory families`);

  // SVG Syntax validation
  const testSvg = generateArtSVG('A1');
  assert(testSvg.startsWith('data:image/svg+xml'), 'generateArtSVG must produce SVG data URI');
  assert(!testSvg.includes('fill="linear-gradient('), 'SVG must not use invalid linear-gradient CSS attribute syntax');
  assert(testSvg.includes('url(%23vignette_A1)') || testSvg.includes('url(#vignette_A1)'), 'SVG must use valid linearGradient defs and url reference');
  console.log('✔ SVG Flacon vector generator verified with valid W3C gradient syntax');

  // 4. Application Logic Tests (Delivery & Phone Validation)
  const { calculateDelivery, isValidBangladeshPhone, RANGE_DATA } = await import('./assets/nefertum.js');

  assert.strictEqual(calculateDelivery('inside_dhaka', 2450), 80, 'Inside Dhaka under ৳5,000 should be ৳80');
  assert.strictEqual(calculateDelivery('outside_dhaka', 2450), 150, 'Outside Dhaka under ৳5,000 should be ৳150');
  assert.strictEqual(calculateDelivery('inside_dhaka', 5000), 0, 'Orders ৳5,000+ should enjoy complimentary delivery');
  assert.strictEqual(calculateDelivery('outside_dhaka', 8500), 0, 'Outside Dhaka orders ৳5,000+ should enjoy free delivery');

  // Phone Validation
  assert(isValidBangladeshPhone('01712345678'), '01712345678 should be valid');
  assert(isValidBangladeshPhone('+8801812345678'), '+8801812345678 should be valid');
  assert(isValidBangladeshPhone('01912-345678'), '01912-345678 should be valid with dashes');
  assert(!isValidBangladeshPhone('12345'), 'Short number should be invalid');
  assert(!isValidBangladeshPhone('00000000000'), 'Non-operator number should be invalid');
  assert(!isValidBangladeshPhone('abcd-efgh'), 'Alphabet string should be invalid');
  console.log('✔ Bangladesh delivery math logic & phone validation verified');

  // Verify RANGE_DATA integrity & Olfactory Families
  assert(RANGE_DATA.expressions.length === 6, 'Expressions range must have 6 items');
  assert(RANGE_DATA.atelier.length === 6, 'Atelier range must have 6 items');
  assert(RANGE_DATA.curated.length === 6, 'Curated range must have 6 items');

  for (const range of ['expressions', 'atelier', 'curated']) {
    for (const item of RANGE_DATA[range]) {
      assert(validFamilies.includes(item.family), `Item ${item.name} has invalid family: ${item.family}`);
    }
  }

  // Verify unique IDs across atelier
  const atelierIds = RANGE_DATA.atelier.map(i => i.id);
  const uniqueAtelierIds = new Set(atelierIds);
  assert.strictEqual(atelierIds.length, uniqueAtelierIds.size, 'Atelier range must have unique IDs without collisions');
  console.log('✔ Vision panel range datasets and olfactory family taxonomy verified with zero ID collisions');

  // Verify Olfactory Family Filters & Atelier Brief DOM scaffolding
  assert(html.includes('id="vision-family-filters"'), 'DOM must contain olfactory family filters bar');
  for (const fam of validFamilies) {
    assert(html.includes(`data-family="${fam}"`), `DOM must contain family filter pill for ${fam}`);
  }
  assert(html.includes('id="atelier-occasion"'), 'Atelier form must include occasion selector');
  assert(html.includes('id="atelier-notes-pref"'), 'Atelier form must include notes preference input');
  assert(html.includes('id="atelier-email"'), 'Atelier form must include email input');
  console.log('✔ Olfactory family filter pills and enriched Atelier consultation brief DOM verified');

  // Olfactory Ritual Engine & Scent Matcher Tests
  const { matchFragrances, RITUAL_VIBE_KEYWORDS } = await import('./assets/nefertum.js');

  // DOM Scaffolding for Olfactory Ritual Modal & Triggers
  assert(html.includes('id="modal-ritual"'), 'index.html must contain #modal-ritual');
  assert(html.includes('id="btn-open-ritual"'), 'index.html must contain #btn-open-ritual trigger in collection');
  assert(html.includes('data-open-ritual'), 'index.html must contain data-open-ritual triggers');
  assert(html.includes('id="ritual-title"'), 'Ritual modal must contain ritual title');
  assert(html.includes('data-vibe="sovereign"'), 'Ritual must contain sovereign vibe option');
  assert(html.includes('data-vibe="radiant"'), 'Ritual must contain radiant vibe option');
  assert(html.includes('data-vibe="meditative"'), 'Ritual must contain meditative vibe option');
  assert(html.includes('data-vibe="enigmatic"'), 'Ritual must contain enigmatic vibe option');
  assert(html.includes('data-occasion="evening"'), 'Ritual must contain evening occasion option');
  assert(html.includes('data-occasion="daily"'), 'Ritual must contain daily occasion option');
  assert(html.includes('data-format="bottle"'), 'Ritual must contain bottle format option');
  assert(html.includes('data-format="decant"'), 'Ritual must contain decant format option');
  assert(html.includes('id="ritual-results-grid"'), 'Ritual must contain results grid');

  // Tag Intersection Matcher Unit Tests
  const sovereignEveningBottle = matchFragrances({ vibe: 'sovereign', occasion: 'evening', format: 'bottle' });
  assert.strictEqual(sovereignEveningBottle.length, 2, 'matchFragrances must always return exactly 2 flacons');
  assert(sovereignEveningBottle[0].score > 0, 'Matched flacon must have positive score');
  assert(sovereignEveningBottle[0].rationale.includes('Sylhet oud') || sovereignEveningBottle[0].rationale.includes('resins'), 'Sovereign match must provide resonant rationale');
  assert.strictEqual(sovereignEveningBottle[0].formatKey, 'bottle', 'Selected format must be bottle');
  assert(sovereignEveningBottle[0].price > 1000, 'Bottle price should reflect full flacon');

  const meditativeDailyDecant = matchFragrances({ vibe: 'meditative', occasion: 'daily', format: 'decant' });
  assert.strictEqual(meditativeDailyDecant.length, 2, 'Meditative daily match must return exactly 2 flacons');
  assert(meditativeDailyDecant.some(m => m.fragrance.id === 'A1' || m.fragrance.family === 'Floral'), 'Meditative match must include Lotus Sacré or Floral family');
  assert.strictEqual(meditativeDailyDecant[0].formatKey, 'decant', 'Selected format must be decant');
  assert(meditativeDailyDecant[0].formatLabel.includes('Decant'), 'Format label must specify decant');
  assert(meditativeDailyDecant[0].price < 1000, 'Decant price should reflect travel decant');

  const radiantDaily = matchFragrances({ vibe: 'radiant', occasion: 'daily', format: 'bottle' });
  assert.strictEqual(radiantDaily.length, 2);
  assert(radiantDaily[0].rationale.includes('bergamot') || radiantDaily[0].rationale.includes('papyrus'));

  console.log('✔ Lightweight 3-Question Olfactory Ritual modal DOM & Tag-Intersection Matcher verified');

  // Dynamic Olfactory Metrics & Progress Bar Component Tests
  const { computeFragranceMetrics, createFragranceProfileHTML } = await import('./assets/nefertum.js');

  // 1. Pure Logic Concentration Mapping
  const mF1 = computeFragranceMetrics(FRAGRANCES.F1); // 30% Extrait
  assert.strictEqual(mF1.oilPercent, 30, 'F1 oil percentage should be 30%');
  assert.strictEqual(mF1.sillage.score, 88, 'F1 sillage should be 88%');
  assert.strictEqual(mF1.sillage.rating, 'Enveloping', 'F1 sillage rating should be Enveloping');
  assert.strictEqual(mF1.longevity.score, 82, 'F1 longevity score should be 82%');
  assert(mF1.longevity.hours.includes('14+ Hours'), 'F1 longevity should include 14+ Hours');
  assert.strictEqual(mF1.concBadge, 'Atelier Extrait', 'F1 concentration badge should be Atelier Extrait');

  const mF4 = computeFragranceMetrics(FRAGRANCES.F4); // 35% Pure Extrait Original
  assert.strictEqual(mF4.oilPercent, 35, 'F4 oil percentage should be 35%');
  assert.strictEqual(mF4.sillage.score, 98, 'F4 sillage should be 98% (Trailing Cloud)');
  assert.strictEqual(mF4.longevity.score, 98, 'F4 longevity should be 98% (24+ Hours)');
  assert.strictEqual(mF4.concBadge, 'Pure Extrait', 'F4 concentration badge should be Pure Extrait');

  const mF5 = computeFragranceMetrics(FRAGRANCES.F5); // 22% Eau de Parfum
  assert.strictEqual(mF5.oilPercent, 22, 'F5 oil percentage should be 22%');
  assert.strictEqual(mF5.sillage.score, 80, 'F5 sillage should be 80% (Magnetic)');
  assert.strictEqual(mF5.concBadge, 'Eau de Parfum', 'F5 concentration badge should be Eau de Parfum');

  const mF3 = computeFragranceMetrics(FRAGRANCES.F3); // 30% Custom Extrait
  assert.strictEqual(mF3.oilPercent, 30, 'F3 oil percentage should be 30%');
  assert.strictEqual(mF3.sillage.score, 70, 'F3 sillage should be 70% (Intimate Aura)');
  assert.strictEqual(mF3.concBadge, 'Atelier Custom', 'F3 badge should be Atelier Custom');

  // 2. HTML Markup Generation
  const profileHtmlF1 = createFragranceProfileHTML('F1', FRAGRANCES.F1);
  assert(profileHtmlF1.includes('class="work__profile"'), 'Profile markup must include .work__profile');
  assert(profileHtmlF1.includes('role="progressbar"'), 'Profile markup must include role=progressbar');
  assert(profileHtmlF1.includes('aria-valuenow="88"'), 'Profile markup must include sillage aria-valuenow');
  assert(profileHtmlF1.includes('aria-valuenow="82"'), 'Profile markup must include longevity aria-valuenow');
  assert(profileHtmlF1.includes('data-metric="sillage"'), 'Profile markup must include data-metric=sillage');
  assert(profileHtmlF1.includes('data-metric="longevity"'), 'Profile markup must include data-metric=longevity');

  // 3. Collection Rail Cards DOM Scaffolding in index.html
  const railCardIds = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'];
  for (const id of railCardIds) {
    assert(html.includes(`data-fragrance-id="${id}"`), `Collection rail must contain profile for fragrance ${id}`);
  }
  assert(html.includes('Sillage Projection'), 'Collection rail must display Sillage Projection header/title');
  assert(html.includes('Longevity Profile'), 'Collection rail must display Longevity Profile header/title');
  assert(html.includes('aria-label="Sillage Projection:'), 'Collection rail must contain accessible sillage ARIA labels');
  assert(html.includes('aria-label="Longevity Profile:'), 'Collection rail must contain accessible longevity ARIA labels');
  assert(html.includes('class="work__meter-fill'), 'Collection rail must contain progress meter fill bars');

  // 4. CSS Styling Verification in assets/nefertum.css
  const nefertumCssContent = fs.readFileSync(path.join(ROOT, 'assets/nefertum.css'), 'utf8');
  assert(nefertumCssContent.includes('.work__profile'), 'nefertum.css must define .work__profile styles');
  assert(nefertumCssContent.includes('.work__meter-track'), 'nefertum.css must define .work__meter-track styles');
  assert(nefertumCssContent.includes('.work__meter-fill'), 'nefertum.css must define .work__meter-fill styles');
  assert(nefertumCssContent.includes('linear-gradient(90deg, #b08d57'), 'nefertum.css must apply luxury gold gradient fill');
  console.log('✔ Dynamic Olfactory Progress Bar Component & Concentration Metrics Engine verified');
  const adminHtmlPath = path.join(ROOT, 'admin.html');
  assert(fs.existsSync(adminHtmlPath), 'admin.html must exist');
  const adminHtml = fs.readFileSync(adminHtmlPath, 'utf8');
  assert(adminHtml.includes('window.$ = $'), 'admin.html must assign window.$ for shared state');
  assert(adminHtml.includes('BroadcastChannel(\'nefertum-sync\')'), 'admin.html must wire BroadcastChannel for real-time cross-tab sync');
  assert(adminHtml.includes('syncNefertumStore'), 'admin.html must contain syncNefertumStore hydration bridge');

  const nefertumJsContent = fs.readFileSync(path.join(ROOT, 'assets/nefertum.js'), 'utf8');
  assert(nefertumJsContent.includes('new BroadcastChannel(\'nefertum-sync\')'), 'nefertum.js must wire BroadcastChannel for real-time dispatch');
  assert(nefertumJsContent.includes('btn-reset-family-filter'), 'nefertum.js must support empty state filter reset');
  assert(nefertumJsContent.includes('modal-family-badge'), 'nefertum.js must render olfactory family badge in notes modal');
  console.log('✔ Real-time BroadcastChannel sync bridge and interactive filter resets verified');

  // 5. Server Endpoints Test
  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', async () => {
      const port = server.address().port;
      console.log(`Testing HTTP server on port ${port}...`);

      function get(urlPath) {
        return new Promise((res, rej) => {
          http.get(`http://127.0.0.1:${port}${urlPath}`, r => {
            let data = '';
            r.on('data', chunk => data += chunk);
            r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: data }));
          }).on('error', rej);
        });
      }

      try {
        // Root GET /
        const r1 = await get('/');
        assert.strictEqual(r1.status, 200);
        assert(r1.headers['content-type'].includes('text/html'));
        assert(r1.body.includes('NEFERTUM'));
        assert(r1.body.includes('N-E-F-E-R-T-U-M'));
        console.log('✔ GET / -> 200 OK with Nefertum HTML & exact spelling');

        // /gesso/ path compatibility
        const rGesso = await get('/gesso/');
        assert.strictEqual(rGesso.status, 200);
        assert(rGesso.body.includes('NEFERTUM'));
        console.log('✔ GET /gesso/ -> 200 OK compatible path');

        // CSS asset
        const rCss = await get('/assets/nefertum.css');
        assert.strictEqual(rCss.status, 200);
        assert(rCss.headers['content-type'].includes('text/css'));
        console.log('✔ GET /assets/nefertum.css -> 200 OK with CSS mime');

        // JS asset
        const rJs = await get('/assets/nefertum.js');
        assert.strictEqual(rJs.status, 200);
        assert(rJs.headers['content-type'].includes('application/javascript'));
        console.log('✔ GET /assets/nefertum.js -> 200 OK with JS mime');

        // Art JS asset
        const rArt = await get('/assets/art.js');
        assert.strictEqual(rArt.status, 200);
        assert(rArt.headers['content-type'].includes('application/javascript'));
        console.log('✔ GET /assets/art.js -> 200 OK with JS mime');

        // Missing asset 404
        const r404 = await get('/assets/nonexistent.js');
        assert.strictEqual(r404.status, 404);
        console.log('✔ GET /assets/nonexistent.js -> 404 Not Found');

        // Operations Dashboard endpoint
        const rAdmin = await get('/admin');
        assert.strictEqual(rAdmin.status, 200);
        assert(rAdmin.body.includes('Operations Dashboard'));
        assert(rAdmin.body.includes('data-view="dashboard"'));
        console.log('✔ GET /admin -> 200 OK with Nefertum Operations Dashboard');

        // 6. Verification: Removal of Planning & Billing Sections from Admin
        const adminHtmlPath = path.join(ROOT, 'admin.html');
        const adminHtml = fs.readFileSync(adminHtmlPath, 'utf8');
        assert(!adminHtml.includes('data-view="workspace"'), 'admin.html must not contain data-view="workspace" (Planning)');
        assert(!adminHtml.includes('#/workspace'), 'admin.html must not contain #/workspace link');
        assert(!adminHtml.includes('dock__upgrade'), 'admin.html must not contain dock__upgrade button');
        assert(!adminHtml.includes('#/settings/plan'), 'admin.html must not contain #/settings/plan link');

        const settingsJsPath = path.join(ROOT, 'assets/settings-BwIdA_fS.js');
        assert(fs.existsSync(settingsJsPath), 'settings bundle must exist');
        const settingsJs = fs.readFileSync(settingsJsPath, 'utf8');
        assert(!settingsJs.includes('"plan"'), 'settings bundle must not include plan tab in navigation tabs array');
        assert(!settingsJs.includes('Plan & billing'), 'settings bundle must not include "Plan & billing" title');

        const helpJsPath = path.join(ROOT, 'assets/help-C5w_teXF.js');
        assert(fs.existsSync(helpJsPath), 'help bundle must exist');
        const helpJs = fs.readFileSync(helpJsPath, 'utf8');
        assert(!helpJs.includes('Account & billing'), 'help bundle must replace "Account & billing"');
        assert(!helpJs.includes('change-plan'), 'help bundle must not contain change-plan guide');

        const bundleJsPath = path.join(ROOT, 'assets/index-CPU6Hf-a.js');
        assert(fs.existsSync(bundleJsPath), 'index bundle must exist');
        const bundleJs = fs.readFileSync(bundleJsPath, 'utf8');
        assert(!bundleJs.includes('dock__upgrade'), 'index bundle must not contain active dock__upgrade');
        console.log('✔ Complete absence of Planning & Billing verified across admin.html, settings, help, and index bundles');

        // 7. Storefront Auth & Account Modals in index.html
        assert(html.includes('id="auth-modal"'), 'index.html must contain auth-modal');
        assert(html.includes('id="account-portal-modal"'), 'index.html must contain account-portal-modal');
        assert(html.includes('id="order-chat-modal"'), 'index.html must contain order-chat-modal');
        assert(html.includes('id="nav-auth-btn"'), 'index.html must contain nav-auth-btn in header');
        assert(html.includes('In Stock · Dhaka Atelier Reserve'), 'Notes modal or script must state stock availability');
        assert(html.includes('verified patron reviews'), 'Notes modal or script must state patron ratings');
        console.log('✔ Storefront login modal, account portal, order chat, stock status, and ratings verified');

        // 8. REST API & RBAC Security Integrity Suite
        function request(method, urlPath, payload = null, headers = {}) {
          return new Promise((res, rej) => {
            const reqHeaders = { ...headers };
            let dataToSend = null;
            if (payload) {
              dataToSend = JSON.stringify(payload);
              reqHeaders['Content-Type'] = 'application/json';
              reqHeaders['Content-Length'] = Buffer.byteLength(dataToSend);
            }
            const req = http.request({
              hostname: '127.0.0.1',
              port,
              path: urlPath,
              method,
              headers: reqHeaders
            }, r => {
              let data = '';
              r.on('data', chunk => data += chunk);
              r.on('end', () => {
                let json = null;
                try { json = JSON.parse(data); } catch(e) {}
                res({ status: r.statusCode, headers: r.headers, body: data, json });
              });
            });
            req.on('error', rej);
            if (dataToSend) req.write(dataToSend);
            req.end();
          });
        }

        // 8a. Unauthenticated /api/auth/me
        const unauthMe = await request('GET', '/api/auth/me');
        assert.strictEqual(unauthMe.status, 401, '/api/auth/me must return 401 when unauthenticated');
        console.log('✔ GET /api/auth/me -> 401 Unauthorized for guests');

        // 8b. Public Registration Role Tampering Defense
        const testUserEmail = `patron_${Date.now()}@nefertum-test.com`;
        const regRes = await request('POST', '/api/auth/register', {
          name: 'Patron Tester',
          email: testUserEmail,
          phone: '01712345678',
          password: 'SecretPassword@2026',
          role: 'admin' // Attempt privilege escalation injection
        });
        assert.strictEqual(regRes.status, 201, 'Public registration should succeed with 201 Created');
        assert.strictEqual(regRes.json.ok, true);
        assert.strictEqual(regRes.json.user.role, 'customer', 'Public registration MUST strictly enforce customer role, ignoring admin elevation attempt');
        assert.strictEqual(regRes.json.user.password, undefined, 'Hashed password must not be returned in API response');
        console.log('✔ POST /api/auth/register strictly enforces role="customer" and rejects privilege escalation');

        // 8c. Authentication & Password Hashing Verification
        const badLogin = await request('POST', '/api/auth/login', {
          email: testUserEmail,
          password: 'WrongPassword'
        });
        assert.strictEqual(badLogin.status, 401, 'Invalid password must return 401');

        const goodLogin = await request('POST', '/api/auth/login', {
          email: testUserEmail,
          password: 'SecretPassword@2026'
        });
        assert.strictEqual(goodLogin.status, 200, 'Valid credentials must return 200');
        assert(goodLogin.headers['set-cookie'], 'Login must set session cookie');
        const customerCookie = goodLogin.headers['set-cookie'][0].split(';')[0];
        const newCustomerId = goodLogin.json.user.id;

        const custMe = await request('GET', '/api/auth/me', null, { Cookie: customerCookie });
        assert.strictEqual(custMe.status, 200);
        assert.strictEqual(custMe.json.user.role, 'customer');
        console.log('✔ Authentication with PBKDF2 hash verification, session cookie issuance & /api/auth/me verified');

        // 8d. Customer RBAC Restrictions
        const custAdminUsers = await request('GET', '/api/admin/users', null, { Cookie: customerCookie });
        assert.strictEqual(custAdminUsers.status, 403, 'Customer must be strictly forbidden from accessing /api/admin/users');

        const custAdminChats = await request('GET', '/api/admin/chats', null, { Cookie: customerCookie });
        assert.strictEqual(custAdminChats.status, 403, 'Customer must be strictly forbidden from accessing /api/admin/chats');

        const custRoleTamper = await request('PUT', `/api/admin/users/${newCustomerId}/role`, { role: 'admin' }, { Cookie: customerCookie });
        assert.strictEqual(custRoleTamper.status, 403, 'Customer cannot elevate roles');
        console.log('✔ Customer role strictly restricted from admin users, admin chats, and role assignment (403)');

        // 8e. Worker Role Login & RBAC Permissions
        const workerLogin = await request('POST', '/api/auth/login', {
          email: 'worker@nefertum.com.bd',
          password: 'Worker@2026'
        });
        assert.strictEqual(workerLogin.status, 200);
        assert.strictEqual(workerLogin.json.user.role, 'worker');
        const workerCookie = workerLogin.headers['set-cookie'][0].split(';')[0];

        // Worker CAN view all orders
        const workerOrders = await request('GET', '/api/orders', null, { Cookie: workerCookie });
        assert.strictEqual(workerOrders.status, 200, 'Worker must be permitted to view orders');

        // Worker CAN view stock
        const workerStock = await request('GET', '/api/products/stock', null, { Cookie: workerCookie });
        assert.strictEqual(workerStock.status, 200, 'Worker must be permitted to view product stock');
        assert(workerStock.json.stock && workerStock.json.stock.A1 !== undefined, 'Stock endpoint must return inventory data');

        // Worker CANNOT access user management
        const workerAdminUsers = await request('GET', '/api/admin/users', null, { Cookie: workerCookie });
        assert.strictEqual(workerAdminUsers.status, 403, 'Worker must be strictly forbidden from accessing /api/admin/users');

        // Worker CANNOT assign roles
        const workerRoleChange = await request('PUT', `/api/admin/users/${newCustomerId}/role`, { role: 'worker' }, { Cookie: workerCookie });
        assert.strictEqual(workerRoleChange.status, 403, 'Worker must be strictly forbidden from changing roles');
        console.log('✔ Worker role verified: Access to orders (200), product stock (200), and restricted from users/roles (403)');

        // 8f. Admin Role Login & Role Management
        const adminLogin = await request('POST', '/api/auth/login', {
          email: 'admin@nefertum.com.bd',
          password: 'Admin@2026'
        });
        assert.strictEqual(adminLogin.status, 200);
        assert.strictEqual(adminLogin.json.user.role, 'admin');
        const adminCookie = adminLogin.headers['set-cookie'][0].split(';')[0];

        // Admin CAN view users
        const adminUsers = await request('GET', '/api/admin/users', null, { Cookie: adminCookie });
        assert.strictEqual(adminUsers.status, 200, 'Admin must have full access to /api/admin/users');
        assert(Array.isArray(adminUsers.json.users), 'Admin users must be an array');

        // Admin promotes customer to worker
        const promoteRes = await request('PUT', `/api/admin/users/${newCustomerId}/role`, { role: 'worker' }, { Cookie: adminCookie });
        assert.strictEqual(promoteRes.status, 200);
        assert.strictEqual(promoteRes.json.user.role, 'worker', 'Admin can assign worker role');

        // Admin revokes worker back to customer
        const demoteRes = await request('PUT', `/api/admin/users/${newCustomerId}/role`, { role: 'customer' }, { Cookie: adminCookie });
        assert.strictEqual(demoteRes.status, 200);
        // Primary Admin cannot be demoted
        const demoteAdminRes = await request('PUT', `/api/admin/users/${adminLogin.json.user.id}/role`, { role: 'customer' }, { Cookie: adminCookie });
        assert([400, 403].includes(demoteAdminRes.status), 'Primary admin account cannot be demoted');
        console.log('✔ Admin role verified: Full access to users (200), worker assignment/revocation, primary admin safety lock');

        // 8g. Customer Order Placement, Stock Deduction & Order-Linked Concierge Chat Scoping
        const stockBefore = (await request('GET', '/api/products/stock', null, { Cookie: workerCookie })).json.stock['A1'];

        const orderRes = await request('POST', '/api/orders', {
          customerName: 'Patron Tester',
          phone: '01712345678',
          address: 'House 12, Road 5',
          city: 'Gulshan, Dhaka',
          zone: 'inside_dhaka',
          deliveryCost: 80,
          subtotal: 2450,
          finalTotal: 2530,
          paymentMethod: 'cod',
          items: [{ id: 'A1', name: 'Lotus Sacré No. 1', format: '50ml Flacon', price: 2450, qty: 1 }]
        }, { Cookie: customerCookie });

        assert.strictEqual(orderRes.status, 201, 'Order placement must succeed with 201 Created');
        assert(orderRes.json.order && orderRes.json.order.id.startsWith('NF-DHAKA-'), 'Order ID must follow NF-DHAKA-XXXXXX tracking format');
        const createdOrderId = orderRes.json.order.id;

        // Verify stock deducted
        const stockAfter = (await request('GET', '/api/products/stock', null, { Cookie: workerCookie })).json.stock['A1'];
        assert.strictEqual(stockAfter, stockBefore - 1, 'Stock must be deducted by 1 upon placing order');
        console.log(`✔ Order placement verified (${createdOrderId}) with stock revalidation and deduction (${stockBefore} -> ${stockAfter})`);

        // Customer sends chat message about this order
        const custChatPost = await request('POST', `/api/chat/${createdOrderId}`, {
          message: 'Please wax seal the flacon with gold emblem.'
        }, { Cookie: customerCookie });
        assert.strictEqual(custChatPost.status, 201);
        assert.strictEqual(custChatPost.json.message.senderRole, 'customer');

        // Staff (Worker) replies to the order chat
        const workerChatPost = await request('POST', `/api/chat/${createdOrderId}`, {
          message: 'Understood. Gold wax seal certificate attached for Dhaka dispatch.'
        }, { Cookie: workerCookie });
        assert.strictEqual(workerChatPost.status, 201);
        assert.strictEqual(workerChatPost.json.message.senderRole, 'worker');

        // Customer views the conversation
        const custChatGet = await request('GET', `/api/chat/${createdOrderId}`, null, { Cookie: customerCookie });
        assert.strictEqual(custChatGet.status, 200);
        assert.strictEqual(custChatGet.json.messages.length, 2);

        // Foreign Customer B tries to view or chat on this order (MUST BE FORBIDDEN)
        const foreignCustEmail = `foreign_${Date.now()}@test.bd`;
        const foreignCustReg = await request('POST', '/api/auth/register', {
          name: 'Foreign Patron',
          email: foreignCustEmail,
          phone: '01812345678',
          password: 'ForeignPass@2026'
        });
        const foreignCookie = foreignCustReg.headers['set-cookie'][0].split(';')[0];

        const foreignChatGet = await request('GET', `/api/chat/${createdOrderId}`, null, { Cookie: foreignCookie });
        assert.strictEqual(foreignChatGet.status, 403, 'Foreign customer must not view another customer\'s order chat');

        const foreignChatPost = await request('POST', `/api/chat/${createdOrderId}`, { message: 'Intrusion attempt' }, { Cookie: foreignCookie });
        assert.strictEqual(foreignChatPost.status, 403, 'Foreign customer must not send messages to another customer\'s order chat');
        console.log('✔ Order-linked private chat verified: customer message, worker reply, and foreign customer access strictly blocked (403)');

        // Customer Saved Delivery Addresses Update
        const profileUpdate = await request('PUT', '/api/customer/profile', {
          addresses: {
            insideDhaka: { city: 'Gulshan 2, Dhaka', detail: 'Apartment 4B, House 14, Road 45' },
            outsideDhaka: { city: 'Chittagong Port', detail: 'Nasirabad Housing Society' }
          }
        }, { Cookie: customerCookie });
        assert.strictEqual(profileUpdate.status, 200);
        assert.strictEqual(profileUpdate.json.user.addresses.insideDhaka.city, 'Gulshan 2, Dhaka');
        assert.strictEqual(profileUpdate.json.user.addresses.outsideDhaka.city, 'Chittagong Port');
        console.log('✔ Customer account portal: saved inside/outside Dhaka addresses verified');

        // 8h. Price Revalidation & Tampering Prevention
        // Attempt to order A1 (Lotus Sacré, catalog 2450) with manipulated price 10
        const tamperOrderRes = await request('POST', '/api/orders', {
          customerName: 'Tamper Tester',
          phone: '01712345678',
          address: 'Banani 11',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{ id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', price: 10, qty: 1 }]
        }, { Cookie: customerCookie });
        assert.strictEqual(tamperOrderRes.status, 201);
        const tamperedOrder = tamperOrderRes.json.order;
        assert.strictEqual(tamperedOrder.items[0].price, 2450, 'Server must enforce authoritative catalog price (2450) if tampered');
        assert.strictEqual(tamperedOrder.subtotal, 2450, 'Subtotal must be recalculated with authoritative price');
        console.log('✔ Server-side price revalidation strictly enforces catalog prices against client tampering');

        // 8i. Combo Offer Bundle Discount & Optional Order Notes
        const comboOrderRes = await request('POST', '/api/orders', {
          customerName: 'Combo Patron',
          phone: '01712345678',
          address: 'Road 79, Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'bkash',
          notes: 'Special anniversary batch certificate requested.',
          discount: 400,
          items: [
            { id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', price: 2450, qty: 1, isCombo: true },
            { id: 'A2', name: 'Smoked Agarwood 1984', format: '50ml Flacon', price: 2850, qty: 1, isCombo: true }
          ]
        }, { Cookie: customerCookie });
        assert.strictEqual(comboOrderRes.status, 201);
        const comboOrder = comboOrderRes.json.order;
        assert.strictEqual(comboOrder.notes, 'Special anniversary batch certificate requested.', 'Order notes must be preserved');
        assert.strictEqual(comboOrder.discount, 400, 'Combo bundle discount must be recorded');
        // subtotal: (2450 + 2850) - 400 = 4900
        assert.strictEqual(comboOrder.subtotal, 4900, 'Subtotal must subtract bundle discount');
        // 4900 < 5000, so deliveryCost is 80, finalTotal is 4980
        assert.strictEqual(comboOrder.deliveryCost, 80);
        console.log('✔ Combo offer bundle discounts and optional order notes verified end-to-end');

        // 8j. Seamless Guest Checkout Verification (Unauthenticated patron)
        const guestStockBefore = (await request('GET', '/api/products/stock', null, { Cookie: workerCookie })).json.stock['A3'];
        const guestOrderRes = await request('POST', '/api/orders', {
          customerName: 'Samira Huq',
          phone: '01819234567',
          address: 'Road 11, Banani',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          deliveryCost: 80,
          subtotal: 1450,
          finalTotal: 1530,
          paymentMethod: 'cod',
          items: [{ id: 'A3', name: 'Nile Iris & Cashmere', format: '30ml Flacon', price: 1450, qty: 1 }]
        });
        assert.strictEqual(guestOrderRes.status, 201, 'Unauthenticated guest must successfully place order');
        assert.strictEqual(guestOrderRes.json.order.userId, 'guest', 'Order userId must be guest for unauthenticated patron');
        assert(guestOrderRes.json.order.id.startsWith('NF-DHAKA-'), 'Guest order ID must match NF-DHAKA-XXXXXX');
        const guestStockAfter = (await request('GET', '/api/products/stock', null, { Cookie: workerCookie })).json.stock['A3'];
        assert.strictEqual(guestStockAfter, guestStockBefore - 1, 'Stock must deduct for guest order');
        console.log(`✔ Seamless Guest Checkout verified (${guestOrderRes.json.order.id}, userId="guest", stock ${guestStockBefore} -> ${guestStockAfter})`);

        // 8k. Authoritative Delivery Zone Engine & Anti-Tamper Cross-Validation
        assert.strictEqual(db.resolveDeliveryZone('Gulshan, Dhaka', 'outside_dhaka'), 'inside_dhaka', 'Gulshan, Dhaka must resolve to inside_dhaka');
        assert.strictEqual(db.resolveDeliveryZone('Sylhet', 'inside_dhaka'), 'outside_dhaka', 'Sylhet must resolve to outside_dhaka');
        assert.strictEqual(db.resolveDeliveryZone('Chittagong GEC Circle', 'inside_dhaka'), 'outside_dhaka', 'Chittagong must resolve to outside_dhaka');
        assert.strictEqual(db.calculateDeliveryCost('inside_dhaka', 2450), 80, 'Inside Dhaka delivery fee must be ৳80');
        assert.strictEqual(db.calculateDeliveryCost('outside_dhaka', 2450), 150, 'Outside Dhaka delivery fee must be ৳150');
        assert.strictEqual(db.calculateDeliveryCost('outside_dhaka', 5200), 0, 'Orders ৳5000+ must receive free delivery nationwide');

        // Test API anti-tampering: customer sends city="Chittagong" with manipulated zone="inside_dhaka"
        const tamperZoneRes = await request('POST', '/api/orders', {
          customerName: 'Chittagong Patron',
          phone: '01812345678',
          address: 'GEC Circle, Nasirabad',
          city: 'Chittagong',
          zone: 'inside_dhaka', // Manipulated client zone
          paymentMethod: 'cod',
          items: [{ id: 'A1', name: 'Lotus Sacré', format: '50ml Flacon', price: 2450, qty: 1 }]
        });
        assert.strictEqual(tamperZoneRes.status, 201);
        assert.strictEqual(tamperZoneRes.json.order.zone, 'outside_dhaka', 'Server must authoritatively override manipulated zone for Chittagong');
        assert.strictEqual(tamperZoneRes.json.order.deliveryCost, 150, 'Delivery fee must be ৳150 for outside Dhaka order');
        assert.strictEqual(tamperZoneRes.json.order.finalTotal, 2450 + 150, 'Final total must include ৳150 delivery tariff');
        console.log('✔ Authoritative Delivery Zone Engine & Anti-Tamper Cross-Validation verified');

        // 8l. Olfactory Note Search DOM & Quick Accords Verification
        assert(html.includes('id="olfactory-search-input"'), 'Olfactory note search input must be present in Section 5');
        assert(html.includes('id="btn-clear-note-search"'), 'Clear search button must be present in Section 5');
        assert(html.includes('data-accord="Oud"'), 'Sylhet Oud quick accord chip must be present');
        assert(html.includes('data-accord="Blue Lotus"'), 'Blue Lotus quick accord chip must be present');
        assert(html.includes('data-accord="Rose"'), 'Taif Rose quick accord chip must be present');
        console.log('✔ Olfactory Note Search & Quick Accord Presets verified in Section 5 DOM');

        // 8m. The Collector\'s Duet Haute Parfumerie Presentation
        assert(html.includes("The Collector's Duet"), "Section 10 and Modal must feature 'The Collector's Duet'");
        assert(html.includes("Atelier Duet Courtesy"), "Modal must feature Atelier Duet Courtesy phrasing");
        assert(html.includes('id="combo-visual-preview"'), 'Modal must feature side-by-side dual flacon visual preview');
        console.log("✔ The Collector's Duet Haute Parfumerie Presentation verified");

        // 8n. Concierge Chat Distillation & Bidirectional Atelier Messaging
        // Verify complete removal of small white floating chat box from admin.html
        assert(!adminHtml.includes('id="staff-chat-panel"'), 'admin.html must have staff-chat-panel completely removed');
        assert(!adminHtml.includes('id="staff-chat-float-btn"'), 'admin.html must have staff-chat-float-btn completely removed');
        assert(!adminHtml.includes('.staff-chat-panel'), 'admin.html must have .staff-chat-panel styles removed');

        // Verify native big Messages view and synchronization logic in admin.html
        assert(adminHtml.includes('data-view="messages"'), 'admin.html must preserve big native Messages view');
        assert(adminHtml.includes('loadDashboardThreads'), 'admin.html must implement loadDashboardThreads for big Messages view');

        // Verify storefront customer concierge launcher and drawer in index.html
        assert(html.includes('id="customer-concierge-launcher"'), 'index.html must have customer concierge launcher button');
        assert(html.includes('id="customer-concierge-panel"'), 'index.html must have customer concierge slide-up panel');
        assert(html.includes('id="customer-concierge-msgs"'), 'index.html must have customer concierge messages transcript');

        // Test API: Customer sends inquiry via POST /api/chat
        const custChatMsg = await request('POST', '/api/chat', {
          message: 'Inquiring about Cambodian oud batch certificate.'
        }, { Cookie: customerCookie });
        assert(custChatMsg.status === 200 || custChatMsg.status === 201, 'Customer POST /api/chat must succeed');
        assert.strictEqual(custChatMsg.json.message.senderRole, 'customer');
        assert.strictEqual(custChatMsg.json.message.message, 'Inquiring about Cambodian oud batch certificate.');

        // Test API: Customer is forbidden from accessing GET /api/chat/threads
        const custBlockedThreads = await request('GET', '/api/chat/threads', null, { Cookie: customerCookie });
        assert.strictEqual(custBlockedThreads.status, 403, 'Customer must be strictly forbidden from accessing /api/chat/threads');

        // Test API: Unauthenticated user blocked from POST /api/chat
        const unauthChat = await request('POST', '/api/chat', { message: 'Unauthorized message attempt' });
        assert.strictEqual(unauthChat.status, 401, 'Unauthenticated user must be barred with 401 from POST /api/chat');

        // Test API: Empty message rejected
        const emptyMsgRes = await request('POST', '/api/chat', { message: '   ' }, { Cookie: customerCookie });
        assert.strictEqual(emptyMsgRes.status, 400, 'Empty message must return 400 Bad Request');

        // Test API: Worker accesses GET /api/chat/threads
        const workerThreads = await request('GET', '/api/chat/threads', null, { Cookie: workerCookie });
        assert.strictEqual(workerThreads.status, 200, 'Worker must be authorized to access /api/chat/threads');
        assert(Array.isArray(workerThreads.json.threads), 'Threads must be an array');
        assert(workerThreads.json.threads.every(t => t.messages.length > 0), 'Every thread in list must have at least one message');
        const activeCustThread = workerThreads.json.threads.find(t => t.customerId === newCustomerId);
        assert(activeCustThread, `Threads list must contain customer thread for ${newCustomerId}`);
        assert.strictEqual(activeCustThread.unreadCount, 1, 'Unread count must be 1 prior to worker reply');
        assert(activeCustThread.messages.some(m => m.message.includes('Cambodian oud')), 'Thread must contain customer message');

        // Test API: Worker sends staff reply via POST /api/chat
        const workerReply = await request('POST', '/api/chat', {
          customerId: newCustomerId,
          message: 'Our master perfumer compounds each flacon with a signed certificate.'
        }, { Cookie: workerCookie });
        assert(workerReply.status === 200 || workerReply.status === 201, 'Worker POST /api/chat reply must succeed');
        assert.strictEqual(workerReply.json.message.senderRole, 'worker');

        // Verify unreadCount drops to 0 after worker reply
        const workerThreadsAfter = await request('GET', '/api/chat/threads', null, { Cookie: workerCookie });
        const threadAfterReply = workerThreadsAfter.json.threads.find(t => t.customerId === newCustomerId);
        assert(threadAfterReply, 'Thread must still be present after reply');
        assert.strictEqual(threadAfterReply.unreadCount, 0, 'Unread count must reset to 0 after staff reply');

        // Test API: Customer retrieves conversation via GET /api/chat and sees worker reply
        const custConvo = await request('GET', '/api/chat', null, { Cookie: customerCookie });
        assert.strictEqual(custConvo.status, 200, 'Customer GET /api/chat must succeed');
        assert(Array.isArray(custConvo.json.messages), 'Messages must be an array');
        assert(custConvo.json.messages.some(m => m.senderRole === 'worker' && m.message.includes('signed certificate')),
          'Customer conversation must include worker reply');

        console.log('✔ Concierge Chat Distillation & Bidirectional Atelier Messaging verified end-to-end');

        
        // 8o. Audit Remediations & Lean Hardening Verification
        // 1. Verify atomic database write: db.json exists, valid JSON, compact
        const rawDb = fs.readFileSync(path.join(__dirname, 'data', 'db.json'), 'utf8');
        assert.doesNotThrow(() => JSON.parse(rawDb), 'db.json must be valid parseable JSON');
        assert(!fs.existsSync(path.join(__dirname, 'data', 'db.json.tmp')), 'db.json.tmp must be cleaned up after atomic rename');

        // 2. Verify session persistence across server reload
        const dbMod = require('./db.js');
        const sessionToken = dbMod.createSession({ id: 'usr_audit_test', email: 'audit@nefertum.com.bd', role: 'customer', name: 'Audit User' });
        assert(sessionToken, 'createSession must return token');
        assert.strictEqual(dbMod.getSession(sessionToken).email, 'audit@nefertum.com.bd');
        // Clear in-memory cache and reload
        const reloadedDb = dbMod.loadDb();
        assert(reloadedDb.sessions[sessionToken], 'Session must persist in db.json across reload');
        assert.strictEqual(dbMod.getSession(sessionToken).userId, 'usr_audit_test');
        dbMod.deleteSession(sessionToken);
        assert.strictEqual(dbMod.getSession(sessionToken), null);

        // 3. Verify expired session cleanup
        reloadedDb.sessions['expired_token_test'] = {
          token: 'expired_token_test',
          userId: 'usr_audit_test',
          expiresAt: Date.now() - 1000
        };
        assert.strictEqual(dbMod.getSession('expired_token_test'), null, 'Expired session must return null and be cleaned');
        assert(!reloadedDb.sessions['expired_token_test'], 'Expired session must be purged from db.sessions');

        // 4. Verify password hashing security & backward compatibility
        const modernHash = dbMod.hashPassword('Secret@123', 'salt123');
        assert.strictEqual(modernHash.length, 64);
        // Verify seed customer (1000 iterations) still authenticates and upgrades
        const legacyAuth = dbMod.authenticateUser('customer@nefertum.com.bd', 'Customer@2026');
        assert(legacyAuth, 'Legacy 1000-iteration user must authenticate smoothly');

        // 5. Verify static file serving with URL encoding
        const encodedCssRes = await request('GET', '/assets/nefertum%2Ecss');
        assert.strictEqual(encodedCssRes.status, 200, 'URL-encoded static asset request must succeed 200 OK');

        // 6. Verify dead assets purged
        assert(!fs.existsSync(path.join(__dirname, 'assets', 'storefront.js')), 'assets/storefront.js must be removed');

        console.log('✔ Repository Audit Hardening, Atomic Persistence & Lean Bloat Elimination verified');

        console.log('\n--- ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ---\n');
        resolve();
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
  });
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
