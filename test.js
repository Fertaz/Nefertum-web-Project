const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const server = require('./server.js');
const db = require('./db.js');

const ROOT = __dirname;

console.log('--- NEFERTUM LUXURY FRAGRANCE HOUSE INTEGRITY SUITE ---\n');

async function runTests() {
  const dbPath = path.join(ROOT, 'data', 'db.json');
  const dbTmpPath = path.join(ROOT, 'data', 'db.json.tmp');
  const hadDbBefore = fs.existsSync(dbPath);
  const dbBackupBytes = hadDbBefore ? fs.readFileSync(dbPath) : null;

  function restoreDbSnapshot() {
    for (let attempt = 0; attempt <= 8; attempt++) {
      try {
        if (fs.existsSync(dbTmpPath)) fs.unlinkSync(dbTmpPath);
        if (hadDbBefore && dbBackupBytes) {
          fs.writeFileSync(dbTmpPath, dbBackupBytes);
          fs.renameSync(dbTmpPath, dbPath);
        } else if (fs.existsSync(dbPath)) {
          fs.unlinkSync(dbPath);
        }
        return;
      } catch (err) {
        const transient = err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES');
        if (!transient || attempt === 8) throw err;
        const until = Date.now() + 25;
        while (Date.now() < until) {}
      }
    }
  }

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
  assert(html.includes('2ml') && html.includes('Decant'), 'Sample / Decant atomizer format (2ml–10ml) must be supported');
  console.log('✔ Scent notes pyramid (Top, Heart, Base), concentrations, and formats verified');

  // Delivery & Payments
  assert(html.includes('80') && html.includes('Inside Dhaka'), 'Delivery: Inside Dhaka ৳80 must be present');
  assert(html.includes('150') && html.includes('Outside Dhaka'), 'Delivery: Outside Dhaka ৳150 must be present');
  assert(html.includes('Cash on Delivery') || html.includes('COD'), 'Payment: Cash on Delivery must be present');
  assert(html.includes('bKash'), 'Payment: bKash must be present');
  assert(html.includes('Nagad'), 'Payment: Nagad must be present');
  console.log('✔ Bangladesh delivery rates (৳80 / ৳150) and payment gateways (COD, bKash, Nagad) verified');

  // Architectural Structural Sections (Live Editorial + Explore/PDP DOM)
  const architecturalSections = [
    'class="s-hero"',
    'id="shop"',
    'id="about"',
    'class="s-values"',
    'class="s-cats"',
    'id="best"',
    'id="atelier-feature"',
    'id="gallery"',
    'class="s-reviews"',
    'class="s-promise"',
    'class="s-footer"',
    'id="nf-explore-overlay"',
    'id="nf-pdp-overlay"'
  ];
  for (const sec of architecturalSections) {
    assert(html.includes(sec), `Architectural structural element missing: ${sec}`);
  }
  console.log(`✔ All ${architecturalSections.length} architectural sections verified in Nefertum DOM`);

  // Storefront Atelier Custom Series & PDP Vessel Sizes (6ml, 30ml, 50ml, 100ml without /mo)
  const exploreJsEarly = fs.readFileSync(path.join(ROOT, 'assets/explore.js'), 'utf8');
  assert(html.includes('id="atelier-feature"'), 'Storefront must contain #atelier-feature section');
  assert(html.includes('id="modal-atelier"'), 'Storefront must contain #modal-atelier commission modal');
  assert(html.includes('id="nf-pdp-selectors"'), 'PDP must contain #nf-pdp-selectors vessel grid');
  for (const sz of ['6ml', '30ml', '50ml', '100ml']) {
    assert(exploreJsEarly.includes(`'${sz}'`), `Explore PDP must support ${sz} flacon/oil vessel size`);
  }
  assert(!html.includes('/mo'), 'Subscription /mo pricing must be completely removed from storefront');
  assert(!html.includes('Fragverse BD Reference'), 'Fragverse BD reference must be completely removed');
  assert(!html.includes('Gesso'), 'Gesso references must be completely removed from index.html');
  assert(!html.includes('The Atelier Bespoke Journey'), 'Custom journey must not use deprecated wording');
  assert(html.includes('Atelier <em>Custom Series</em>') && html.includes('In-House Dhaka Custom Series'), 'Atelier Custom Series must be present in index.html');
  assert(!/bespoke/i.test(html), 'Term bespoke must be completely eliminated from customer-facing index.html');
  console.log('✔ Atelier Custom Series, vessel sizes (6ml, 30ml, 50ml, 100ml), and reference removal verified');

  // 2. Asset Integrity Checks
  const requiredAssets = [
    'assets/editorial.css',
    'assets/editorial.js',
    'assets/explore.css',
    'assets/explore.js',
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
  const { calculateDelivery, isValidBangladeshPhone, RANGE_DATA } = await import('./assets/editorial-logic.js');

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

  // Verify Olfactory Family Filters & Atelier Brief live DOM
  assert(html.includes('id="family-filter-select"'), 'DOM must contain #family-filter-select');
  for (const fam of validFamilies) {
    assert(html.includes(`value="${fam}"`), `DOM must contain family filter option for ${fam}`);
  }
  assert(html.includes('id="atelier-occasion"'), 'Atelier form must include occasion selector');
  assert(html.includes('id="atelier-notes"'), 'Atelier form must include notes preference textarea');
  assert(html.includes('id="atelier-email"'), 'Atelier form must include email input');
  console.log('✔ Olfactory family filter options and enriched Atelier consultation brief DOM verified');

  // Olfactory Ritual Engine & Scent Matcher Tests
  const { matchFragrances, RITUAL_VIBE_KEYWORDS } = await import('./assets/editorial-logic.js');

  // Live DOM & Renderer for Olfactory Ritual Modal & Triggers
  const editorialJsContentEarly = fs.readFileSync(path.join(ROOT, 'assets/editorial.js'), 'utf8');
  assert.strictEqual(html.split('id="modal-ritual"').length - 1, 1, 'index.html must contain unique #modal-ritual');
  assert(html.includes('id="hero-open-ritual"'), 'index.html must contain #hero-open-ritual trigger');
  assert(html.includes('id="btn-open-ritual"'), 'index.html must contain #btn-open-ritual trigger in collection');
  assert(html.includes('id="footer-open-ritual"'), 'index.html must contain #footer-open-ritual trigger in footer');
  assert(html.includes('id="ritual-modal-title"'), 'Ritual modal must contain #ritual-modal-title');
  assert(html.includes('id="ritual-body"'), 'Ritual modal must contain #ritual-body');
  for (const token of ['data-rvibe="sovereign"', 'data-rvibe="radiant"', 'data-rvibe="meditative"', 'data-rvibe="enigmatic"', 'data-rocc="evening"', 'data-rocc="daily"', 'data-rfmt="bottle"', 'data-rfmt="decant"']) {
    assert(editorialJsContentEarly.includes(token), `editorial.js must render ritual option ${token}`);
  }

  // Tag Intersection Matcher Unit Tests
  const sovereignEveningBottle = matchFragrances(Object.values(FRAGRANCES), { vibe: 'sovereign', occasion: 'evening', format: 'bottle' });
  assert.strictEqual(sovereignEveningBottle.length, 2, 'matchFragrances must always return exactly 2 flacons');
  assert(sovereignEveningBottle[0].score > 0, 'Matched flacon must have positive score');
  assert(sovereignEveningBottle[0].rationale.includes('Sylhet oud') || sovereignEveningBottle[0].rationale.includes('resins'), 'Sovereign match must provide resonant rationale');
  assert.strictEqual(sovereignEveningBottle[0].formatKey, 'bottle', 'Selected format must be bottle');
  assert(sovereignEveningBottle[0].price > 1000, 'Bottle price should reflect full flacon');

  const meditativeDailyDecant = matchFragrances(Object.values(FRAGRANCES), { vibe: 'meditative', occasion: 'daily', format: 'decant' });
  assert.strictEqual(meditativeDailyDecant.length, 2, 'Meditative daily match must return exactly 2 flacons');
  assert(meditativeDailyDecant.some(m => m.fragrance.id === 'A1' || m.fragrance.family === 'Floral'), 'Meditative match must include Lotus Sacré or Floral family');
  assert.strictEqual(meditativeDailyDecant[0].formatKey, 'decant', 'Selected format must be decant');
  assert(meditativeDailyDecant[0].formatLabel.includes('Decant'), 'Format label must specify decant');
  assert(meditativeDailyDecant[0].price < 1000, 'Decant price should reflect travel decant');

  const radiantDaily = matchFragrances(Object.values(FRAGRANCES), { vibe: 'radiant', occasion: 'daily', format: 'bottle' });
  assert.strictEqual(radiantDaily.length, 2);
  assert(radiantDaily[0].rationale.includes('bergamot') || radiantDaily[0].rationale.includes('papyrus'));

  console.log('✔ Lightweight 3-Question Olfactory Ritual modal DOM & Tag-Intersection Matcher verified');

  // Dynamic Olfactory Metrics & Progress Bar Component Tests
  const { computeFragranceMetrics, createFragranceProfileHTML } = await import('./assets/editorial-logic.js');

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

  // 3. Live PDP Dual Progress Bars in index.html & Profile HTML Generator
  for (const id of ['F1', 'F2', 'F3', 'F4', 'F5', 'F6']) {
    const pHtml = createFragranceProfileHTML(id, FRAGRANCES[id]);
    assert(pHtml.includes(`data-fragrance-id="${id}"`), `createFragranceProfileHTML must render profile for ${id}`);
    assert(pHtml.includes('class="work__meter-fill"'), `createFragranceProfileHTML must render .work__meter-fill for ${id}`);
  }
  assert(html.includes('id="nf-metric-sill-bar"'), 'PDP must contain #nf-metric-sill-bar progressbar');
  assert(html.includes('id="nf-metric-long-bar"'), 'PDP must contain #nf-metric-long-bar progressbar');
  assert(html.includes('Sillage Projection'), 'PDP must display Sillage Projection label');
  assert(html.includes('Longevity Profile'), 'PDP must display Longevity Profile label');
  assert(html.includes('aria-label="Sillage Projection"'), 'PDP must contain accessible sillage ARIA label');
  assert(html.includes('aria-label="Longevity Profile"'), 'PDP must contain accessible longevity ARIA label');

  // 4. CSS Styling Verification in assets/editorial.css
  const editorialCssContent = fs.readFileSync(path.join(ROOT, 'assets/editorial.css'), 'utf8');
  assert(editorialCssContent.includes('.work__profile'), 'editorial.css must define .work__profile styles');
  assert(editorialCssContent.includes('.work__meter-track'), 'editorial.css must define .work__meter-track styles');
  assert(editorialCssContent.includes('.work__meter-fill'), 'editorial.css must define .work__meter-fill styles');
  assert(editorialCssContent.includes('linear-gradient(90deg, #b08d57'), 'editorial.css must apply luxury gold gradient fill');
  console.log('✔ Dynamic Olfactory Progress Bar Component & Concentration Metrics Engine verified');
  const adminHtmlPath = path.join(ROOT, 'admin.html');
  assert(fs.existsSync(adminHtmlPath), 'admin.html must exist');
  const adminHtml = fs.readFileSync(adminHtmlPath, 'utf8');
  const adminShellJsPath = path.join(ROOT, 'assets', 'admin-shell.js');
  const adminShellCssPath = path.join(ROOT, 'assets', 'admin-shell.css');
  assert(fs.existsSync(adminShellJsPath), 'assets/admin-shell.js must exist');
  assert(fs.existsSync(adminShellCssPath), 'assets/admin-shell.css must exist');
  const adminShellJs = fs.readFileSync(adminShellJsPath, 'utf8');
  const adminShellCss = fs.readFileSync(adminShellCssPath, 'utf8');
  assert(adminHtml.includes('./assets/admin-shell.css'), 'admin.html must link ./assets/admin-shell.css');
  assert(adminHtml.includes('./assets/admin-shell.js'), 'admin.html must load ./assets/admin-shell.js');
  assert(Buffer.byteLength(adminHtml, 'utf8') < 25000, 'admin.html (no-store) must stay under 25KB after shell extraction');
  assert(adminHtml.includes("localStorage.getItem('nefertum:theme'"), 'admin.html must keep inline anti-FOUC theme script');
  const adminCombined = adminHtml + '\n' + adminShellJs + '\n' + adminShellCss;
  assert(adminCombined.includes('window.$ = $'), 'admin shell must assign window.$ for shared state');
  assert(adminCombined.includes('BroadcastChannel(\'nefertum-sync\')'), 'admin shell must wire BroadcastChannel for real-time cross-tab sync');
  assert(adminCombined.includes('syncNefertumStore'), 'admin shell must contain syncNefertumStore hydration bridge');
  assert(fs.readFileSync(path.join(ROOT, 'assets', 'index-CPU6Hf-a.js'), 'utf8').includes('queueMicrotask'), 'index-CPU6Hf-a.js notifyStore must coalesce via queueMicrotask');

  const editorialJsContent = fs.readFileSync(path.join(ROOT, 'assets/editorial.js'), 'utf8');
  assert(editorialJsContent.includes('new BroadcastChannel(\'nefertum-sync\')'), 'editorial.js must wire BroadcastChannel for real-time dispatch');
  assert(editorialJsContent.includes('btn-reset-filters'), 'editorial.js must support empty state filter reset');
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
        const rCss = await get('/assets/editorial.css');
        assert.strictEqual(rCss.status, 200);
        assert(rCss.headers['content-type'].includes('text/css'));
        console.log('✔ GET /assets/editorial.css -> 200 OK with CSS mime');

        // JS asset
        const rJs = await get('/assets/editorial.js');
        assert.strictEqual(rJs.status, 200);
        assert(rJs.headers['content-type'].includes('application/javascript'));
        console.log('✔ GET /assets/editorial.js -> 200 OK with JS mime');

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

        // 7. Storefront Auth & Account Modal, Stock Status & Patron Impressions in Live DOM
        assert(html.includes('id="modal-auth"'), 'index.html must contain #modal-auth');
        assert(html.includes('id="auth-modal-body"'), 'index.html must contain #auth-modal-body');
        assert(html.includes('id="nav-auth-btn"'), 'index.html must contain nav-auth-btn in header');
        assert(exploreJsEarly.includes('In Stock (Dhaka Reserve)'), 'explore.js PDP must state In Stock (Dhaka Reserve)');
        assert(html.includes('id="nf-pdp-reviews-section"'), 'index.html PDP must contain #nf-pdp-reviews-section');
        console.log('✔ Storefront auth/account modal, stock status, and patron impressions section verified');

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
          paymentDetails: { senderPhone: '01712345678', trxId: 'BK2026COMBO' },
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
        assert(html.includes('id="header-search-input"'), 'Storefront header search input must be present');
        assert(html.includes('id="nf-search-input"'), 'Explore search input must be present');
        assert(html.includes('id="nf-search-clear"'), 'Explore clear search button must be present');
        assert(html.includes('id="nf-sidebar-accords"'), 'Explore sidebar accords cloud must be present');
        assert(html.includes('data-accord="Oud"'), 'Oud quick accord chip must be present');
        assert(html.includes('data-accord="Rose"'), 'Rose quick accord chip must be present');
        console.log('✔ Olfactory Note Search & Quick Accord Presets verified in live DOM');

        // 8m. Signature Duet / Triptych & Custom Blend Presentation
        assert(editorialJsContent.includes('Signature Duet / Triptych'), 'editorial.js must feature Signature Duet / Triptych savings');
        assert(exploreJsEarly.includes('nf-blend-box'), 'explore.js PDP must feature custom blend pairing box');
        console.log('✔ Signature Duet / Triptych & Custom Blend Presentation verified');

        // 8n. Concierge Chat Distillation & Bidirectional Atelier Messaging
        // Verify complete removal of small white floating chat box from admin.html
        assert(!adminHtml.includes('id="staff-chat-panel"'), 'admin.html must have staff-chat-panel completely removed');
        assert(!adminHtml.includes('id="staff-chat-float-btn"'), 'admin.html must have staff-chat-float-btn completely removed');
        assert(!adminHtml.includes('.staff-chat-panel'), 'admin.html must have .staff-chat-panel styles removed');

        // Verify native big Messages view and synchronization logic in admin.html + admin-shell.js
        assert(adminHtml.includes('data-view="messages"'), 'admin.html must preserve big native Messages view');
        assert(adminCombined.includes('loadDashboardThreads'), 'admin shell must implement loadDashboardThreads for big Messages view');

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
        const encodedCssRes = await request('GET', '/assets/editorial%2Ecss');
        assert.strictEqual(encodedCssRes.status, 200, 'URL-encoded static asset request must succeed 200 OK');

        // 6. Verify dead assets purged
        assert(!fs.existsSync(path.join(__dirname, 'assets', 'storefront.js')), 'assets/storefront.js must be removed');

        console.log('✔ Repository Audit Hardening, Atomic Persistence & Lean Bloat Elimination verified');

        // 8p. Decantre Feature Integration Suite (All 8 Pillars, Anti-Tamper, Role Guards & XSS Escaping)
        // 1. 7-Step Decant Ladder & Vault SKUs (V1-V10) Authoritative Pricing & Static Flacon SVGs
        assert.strictEqual(dbMod.getAuthoritativePrice('A1', '50ml Flacon'), 2450);
        assert.strictEqual(dbMod.getAuthoritativePrice('A1', '30ml Eau de Parfum'), 1450);
        assert.strictEqual(dbMod.getAuthoritativePrice('A1', '15ml Travel Flacon'), 750, '15ml must not collide with 5ml');
        assert.strictEqual(dbMod.getAuthoritativePrice('A1', '10ml Travel Decant'), 480);
        assert.strictEqual(dbMod.getAuthoritativePrice('A1', '8ml Travel Decant'), 390);
        assert.strictEqual(dbMod.getAuthoritativePrice('A1', '5ml Pocket Decant'), 270);
        assert.strictEqual(dbMod.getAuthoritativePrice('A1', '2ml Sample Vial'), 180);
        assert.strictEqual(dbMod.getAuthoritativePrice('V1', '100ml Sealed Bottle'), 4200);
        assert.strictEqual(dbMod.getAuthoritativePrice('V1', '8ml Travel Decant'), 510);
        assert.strictEqual(dbMod.getAuthoritativePrice('V1', '5ml Pocket Decant'), 350);
        assert.strictEqual(dbMod.getAuthoritativePrice('V2', '105ml Sealed Bottle'), 6800, '105ml bottle must not collide with 5ml decant');
        assert.strictEqual(dbMod.getAuthoritativePrice('V2', '5ml Pocket Decant'), 490);
        assert.strictEqual(dbMod.getAuthoritativePrice('V9', '5ml Collector Miniature Dab'), 1850, 'Collector miniature dab must keep bottle tier price');
        assert.strictEqual(dbMod.getAuthoritativePrice('V9', '5ml Pocket Decant'), 650);
        assert.strictEqual(dbMod.getAuthoritativePrice('V10', '3x 8ml Travel Atomizer Set'), 1650);
        assert.strictEqual(dbMod.getAuthoritativePrice('V10', '2x 8ml Duo Atomizer Set'), 1150);
        assert.strictEqual(dbMod.getAuthoritativePrice('V10', '1x 8ml Single Atomizer'), 550);

        for (let vi = 1; vi <= 10; vi++) {
          const vSvgPath = path.join(__dirname, 'assets', 'art', `V${vi}.svg`);
          assert(fs.existsSync(vSvgPath), `Vault SVG V${vi}.svg must exist`);
          assert(fs.readFileSync(vSvgPath, 'utf8').includes('<svg'), `V${vi}.svg must contain valid SVG markup`);
        }

        const latestIndexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
        assert(latestIndexHtml.includes('DECANT8'), 'Storefront must feature DECANT8 promo privilege');
        assert(latestIndexHtml.includes('id="tab-vault"'), 'Storefront must include Decant Vault & Houses tab');
        assert(latestIndexHtml.includes('id="header-search-input"'), 'Storefront must include Instant Header Search');
        assert(latestIndexHtml.includes('id="nf-brand-list-scroll"'), 'Explore drawer must include A-Z Brand Directory');
        assert(latestIndexHtml.includes('id="nf-nav-wishlist"'), 'Explore sidebar must include Persistent Wishlist / Wardrobe');
        assert(latestIndexHtml.includes('id="modal-track"'), 'Storefront must include Public Order Tracker modal');
        assert(!latestIndexHtml.includes('id="theme-btn"') && !latestIndexHtml.includes('data-theme="dark"'), 'Storefront must strictly retain Hallmark Atelier Light default theme without dark toggle');
        console.log('✔ 7-Step Decant Size Ladder (2ml/5ml/8ml/10ml/15ml/30ml/50ml+), V1-V10 Vault SKUs & Hallmark Light theme lock verified');

        // 2. Promo Coupon Validation & Admin CRUD + Role Guards
        const lowCouponRes = await request('GET', '/api/coupons/DECANT8?subtotal=2450');
        assert.strictEqual(lowCouponRes.status, 400, 'DECANT8 below ৳3,499 minimum must return 400');
        const validCouponRes = await request('GET', '/api/coupons/decant8?subtotal=4900');
        assert.strictEqual(validCouponRes.status, 200, 'Case-insensitive DECANT8 at ৳4,900 must return 200');
        assert.strictEqual(validCouponRes.json.discountAmount, 392, '8% of 4900 must equal 392');
        const missingCouponRes = await request('GET', '/api/coupons/NOPE999?subtotal=9000');
        assert.strictEqual(missingCouponRes.status, 404, 'Unknown coupon must return 404');

        const custCouponsGuard = await request('GET', '/api/admin/coupons', null, { Cookie: customerCookie });
        assert.strictEqual(custCouponsGuard.status, 403, 'Customer must be barred from /api/admin/coupons');
        const workerCouponsGuard = await request('GET', '/api/admin/coupons', null, { Cookie: workerCookie });
        assert.strictEqual(workerCouponsGuard.status, 403, 'Worker must be barred from /api/admin/coupons');

        const createCpnRes = await request('POST', '/api/admin/coupons', {
          code: 'TEST15',
          type: 'percent',
          value: 15,
          minSubtotal: 3000,
          maxDiscount: 600,
          label: 'Test 15% Capped Privilege',
          active: true
        }, { Cookie: adminCookie });
        assert.strictEqual(createCpnRes.status, 200, 'Admin must create coupon');
        const cappedCpnCheck = await request('GET', '/api/coupons/TEST15?subtotal=10000');
        assert.strictEqual(cappedCpnCheck.status, 200);
        assert.strictEqual(cappedCpnCheck.json.discountAmount, 600, 'maxDiscount cap of ৳600 must be enforced');

        await request('POST', '/api/admin/coupons', {
          code: 'TEST15', type: 'percent', value: 15, minSubtotal: 3000, maxDiscount: 600, active: false
        }, { Cookie: adminCookie });
        const pausedCpnCheck = await request('GET', '/api/coupons/TEST15?subtotal=10000');
        assert.strictEqual(pausedCpnCheck.status, 400, 'Paused coupon must be rejected');
        const delCpnRes = await request('DELETE', '/api/admin/coupons/TEST15', null, { Cookie: adminCookie });
        assert.strictEqual(delCpnRes.status, 200, 'Admin must delete test coupon');
        console.log('✔ Promo Coupon Engine (DECANT8, min threshold, maxDiscount cap, pause/delete & RBAC guards) verified');

        // 3. Checkout Order with DECANT8 + bKash TrxID + Complimentary Gift Wrap + Anti-Tamper
        const badTrxOrder = await request('POST', '/api/orders', {
          customerName: 'Bad Trx Patron',
          phone: '01712345678',
          address: 'House 8, Road 55, Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'bkash',
          paymentDetails: { trxId: 'bad!' },
          items: [{ id: 'V5', name: 'Dior Sauvage Elixir', format: '10ml Travel Decant', price: 1350, qty: 1 }]
        }, { Cookie: customerCookie });
        assert.strictEqual(badTrxOrder.status, 400, 'Malformed wallet TrxID must be rejected with 400');

        const fullPillarOrderRes = await request('POST', '/api/orders', {
          customerName: 'Ayman Karim',
          phone: '+880 1712-345678',
          address: 'House 12, Road 90, Gulshan 2',
          city: 'Gulshan, Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'bkash',
          paymentDetails: { senderPhone: '+880 1712-345678', trxId: 'bk982734ax' },
          couponCode: 'DECANT8',
          giftWrap: true,
          giftNote: 'Eid Mubarak <script>alert(1)</script>',
          items: [{ id: 'V5', name: 'Dior Sauvage Elixir', format: '10ml Travel Decant', price: 50, qty: 3 }]
        }, { Cookie: customerCookie });
        assert.strictEqual(fullPillarOrderRes.status, 201, 'Full pillar order must succeed with 201');
        const pillarOrd = fullPillarOrderRes.json.order;
        assert.strictEqual(pillarOrd.items[0].price, 1350, 'Authoritative V5 10ml price (1350) must override tampered 50');
        assert.strictEqual(pillarOrd.couponCode, 'DECANT8');
        assert.strictEqual(pillarOrd.discountAmount, 324, '8% coupon on ৳4,050 must equal ৳324');
        assert.strictEqual(pillarOrd.subtotal, 3726, 'Net subtotal after DECANT8 must equal ৳3,726');
        assert.strictEqual(pillarOrd.deliveryCost, 80, 'Net subtotal 3726 < 5000 incurs ৳80 Dhaka delivery');
        assert.strictEqual(pillarOrd.finalTotal, 3806, 'Final total with complimentary ৳0 gift wrap must equal ৳3,806');
        assert.strictEqual(pillarOrd.giftWrap, true);
        assert.strictEqual(pillarOrd.giftWrapCost, 0, 'Atelier gift wrap must be complimentary (৳0)');
        assert.strictEqual(pillarOrd.paymentDetails.trxId, 'BK982734AX', 'TrxID must be normalized uppercase');
        console.log('✔ Order placement with DECANT8 coupon, bKash TrxID validation & complimentary ৳0 Gift Wrap verified');

        // 4. Public Order Tracker & Phone Normalization
        const trackMissing = await request('GET', '/api/orders/track');
        assert.strictEqual(trackMissing.status, 400, 'Missing tracker params must return 400');
        const trackWrongPhone = await request('GET', `/api/orders/track?orderId=${encodeURIComponent(pillarOrd.orderId)}&phone=01999999999`);
        assert.strictEqual(trackWrongPhone.status, 404, 'Mismatched phone must return 404 to prevent order enumeration');
        const trackOk = await request('GET', `/api/orders/track?orderId=${encodeURIComponent(pillarOrd.orderId)}&phone=01712345678`);
        assert.strictEqual(trackOk.status, 200, 'Local 017 phone must match +88017 phone via normalization');
        assert.strictEqual(trackOk.json.tracking.couponCode, 'DECANT8');
        assert.strictEqual(trackOk.json.tracking.giftWrap, true);
        assert.strictEqual(trackOk.json.tracking.trxId, 'BK982734AX');
        assert.strictEqual(trackOk.json.order.id, pillarOrd.orderId, 'Storefront order alias must include id');
        assert(Array.isArray(trackOk.json.tracking.stages) && trackOk.json.tracking.stages.length === 5, 'Tracker must return 5 timeline stages');
        assert(!JSON.stringify(trackOk.json.tracking).includes('House 12'), 'Public tracker must not leak street address');
        console.log('✔ Public Order Tracker & Bangladesh phone normalization (+880 vs 01X) verified');

        // 5. Printable Official HTML Invoice & XSS Protection
        const invUnauth = await request('GET', `/api/orders/${pillarOrd.orderId}/invoice`);
        assert.strictEqual(invUnauth.status, 401, 'Unauthenticated invoice request without phone must return 401');
        const invBadPhone = await request('GET', `/api/orders/${pillarOrd.orderId}/invoice?phone=01999999999`);
        assert.strictEqual(invBadPhone.status, 403, 'Wrong phone on invoice must return 403');
        const invForeign = await request('GET', `/api/orders/${pillarOrd.orderId}/invoice`, null, { Cookie: foreignCookie });
        assert.strictEqual(invForeign.status, 403, 'Foreign customer must be barred from another patron\'s invoice');

        const invGuestOk = await request('GET', `/api/orders/${pillarOrd.orderId}/invoice?phone=01712345678`);
        assert.strictEqual(invGuestOk.status, 200, 'Matching phone must unlock printable HTML invoice');
        assert((invGuestOk.headers['content-type'] || '').includes('text/html'), 'Invoice must be served as text/html');
        assert(invGuestOk.body.includes('DECANT8') && invGuestOk.body.includes('BK982734AX') && invGuestOk.body.includes('@media print'), 'Invoice HTML must render coupon, TrxID, and @media print stylesheet');
        assert(!invGuestOk.body.includes('<script>alert(1)</script>') && invGuestOk.body.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'Invoice HTML must strictly escape XSS payloads in giftNote');

        const invWorkerOk = await request('GET', `/api/orders/${pillarOrd.orderId}/invoice`, null, { Cookie: workerCookie });
        assert.strictEqual(invWorkerOk.status, 200, 'Staff worker must access printable order invoice directly');
        console.log('✔ Printable Atelier Invoice HTML, @media print layout, access control & XSS escaping verified');

        // 6. Verified Patron Reviews, 5-Star Histogram & Moderation
        const getRevA1 = await request('GET', '/api/reviews/A1');
        assert.strictEqual(getRevA1.status, 200);
        assert(getRevA1.json.totalCount >= 2 && getRevA1.json.averageRating >= 4.5, 'Seeded A1 reviews & averageRating must be returned');
        assert.strictEqual(typeof getRevA1.json.distribution['5'], 'number', '5-star distribution histogram must be returned');

        const badRev = await request('POST', '/api/reviews', {
          productId: 'V5', customerName: 'Test', rating: 9, comment: 'Too high'
        });
        assert.strictEqual(badRev.status, 400, 'Out-of-range rating must return 400');

        const verifiedRevRes = await request('POST', '/api/reviews', {
          productId: 'V5',
          customerName: 'Ayman Karim',
          city: 'Dhaka',
          rating: 5,
          formatPurchased: '10ml Travel Decant',
          title: 'Nuclear projection in Dhaka evenings',
          comment: 'Authentic Sauvage Elixir decant with crisp atomizer mist and 12-hour longevity.'
        }, { Cookie: customerCookie });
        assert.strictEqual(verifiedRevRes.status, 201, 'Valid patron review must return 201');
        assert.strictEqual(verifiedRevRes.json.review.verifiedPurchase, true, 'Review by patron who ordered V5 must be marked verifiedPurchase=true');

        const workerRevList = await request('GET', '/api/admin/reviews', null, { Cookie: workerCookie });
        assert.strictEqual(workerRevList.status, 200, 'Worker must view review moderation feed');
        const workerRevDel = await request('DELETE', `/api/admin/reviews/${verifiedRevRes.json.review.id}`, null, { Cookie: workerCookie });
        assert.strictEqual(workerRevDel.status, 403, 'Worker must not delete reviews (Admin only)');
        const adminRevDel = await request('DELETE', `/api/admin/reviews/${verifiedRevRes.json.review.id}`, null, { Cookie: adminCookie });
        assert.strictEqual(adminRevDel.status, 200, 'Admin must delete review cleanly');
        console.log('✔ Verified Patron Reviews, 5-Star Histogram & Admin Moderation verified end-to-end');

        // 8q. Regression Suite: Bundles (COMBO-DUO/TRIO), Post-Coupon Delivery Boundary, Uncapped Coupons, Tracker Stages & Wardrobe Account Sync
        // 1) COMBO-DUO single-item storefront payload revalidates constituent SKUs & applies -৳400
        const duoOrderRes = await request('POST', '/api/orders', {
          customerName: 'Nadia Chowdhury',
          phone: '01812345678',
          address: 'Road 11, Banani',
          city: 'Banani, Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{
            id: 'COMBO-DUO-TEST',
            name: "The Collector's Duet (Lotus Sacré + Smoked Agarwood 1984)",
            format: '2x 50ml Flacons',
            price: 99, // tampered low price — server must override to 2450 + 2850 = 5300
            qty: 1,
            isCombo: true,
            comboType: 'duo',
            comboIds: ['A1', 'A2']
          }]
        });
        assert.strictEqual(duoOrderRes.status, 201, 'COMBO-DUO order must succeed');
        assert.strictEqual(duoOrderRes.json.order.rawSubtotal, 5300, 'COMBO-DUO rawSubtotal must equal authoritative 2450 + 2850 = 5300');
        assert.strictEqual(duoOrderRes.json.order.comboDiscount, 400, 'COMBO-DUO single-item bundle must receive authoritative ৳400 discount');
        assert.strictEqual(duoOrderRes.json.order.subtotal, 4900, 'COMBO-DUO post-bundle subtotal must equal 4900 (< 5000)');
        assert.strictEqual(duoOrderRes.json.order.deliveryCost, 80, 'COMBO-DUO 4900 subtotal must charge ৳80 Inside Dhaka delivery');
        assert.strictEqual(duoOrderRes.json.order.finalTotal, 4980, 'COMBO-DUO finalTotal must equal 4980');

        // 2) Pending COD order in public tracker must ONLY mark stage 0 done, then advance through paid -> packed -> shipped
        const trackCodPending = await request('GET', `/api/orders/track?orderId=${encodeURIComponent(duoOrderRes.json.order.orderId)}&phone=01812345678`);
        assert.strictEqual(trackCodPending.status, 200);
        assert.strictEqual(trackCodPending.json.tracking.stageIndex, 0);
        assert.strictEqual(trackCodPending.json.tracking.stages[0].done, true);
        assert.strictEqual(trackCodPending.json.tracking.stages[1].done, false, 'Pending COD order must NOT mark stage 1 (paid/compounding) done prematurely');

        await request('PUT', `/api/orders/${duoOrderRes.json.order.orderId}/status`, { status: 'packed' }, { Cookie: workerCookie });
        const trackPacked = await request('GET', `/api/orders/track?orderId=${encodeURIComponent(duoOrderRes.json.order.orderId)}&phone=01812345678`);
        assert.strictEqual(trackPacked.json.tracking.stageIndex, 2);
        assert.strictEqual(trackPacked.json.tracking.stages[2].done, true, 'Packed order must mark stage 2 done');
        assert.strictEqual(trackPacked.json.tracking.stages[3].done, false, 'Packed order must not mark stage 3 done yet');

        // 3) COMBO-TRIO + DECANT8 post-bundle threshold boundary (rawSubtotal 3670 >= 3499, subtotalAfterCombo 3450 < 3499)
        const trioBoundaryReject = await request('POST', '/api/orders', {
          customerName: 'Nadia Chowdhury',
          phone: '01812345678',
          address: 'Road 11, Banani',
          city: 'Banani, Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          couponCode: 'DECANT8',
          items: [
            {
              id: 'COMBO-TRIO-TEST',
              name: 'The Discovery Triptych',
              format: '3x 10ml Travel Decants',
              price: 1470,
              qty: 1,
              isCombo: true,
              comboType: 'trio',
              comboIds: ['A1', 'A2', 'A3'] // 480 + 540 + 450 = 1470 -> 1250 (-220)
            },
            { id: 'B6', name: 'Dhaka Monsoon Petrichor', format: '30ml Flacon', price: 2200, qty: 1 }
          ]
        });
        assert.strictEqual(trioBoundaryReject.status, 400, 'DECANT8 must be rejected when COMBO-TRIO discount brings subtotal from 3670 down to 3450 (< 3499)');

        // 4) Post-coupon ৳5,000 Free-Delivery boundary (5070 pre-coupon -> NEFERTUM10 -507 -> 4563 < 5000 -> +80 delivery = 4643)
        const postCouponDeliveryOrder = await request('POST', '/api/orders', {
          customerName: 'Nadia Chowdhury',
          phone: '01812345678',
          address: 'Road 11, Banani',
          city: 'Banani, Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          couponCode: 'NEFERTUM10',
          items: [
            { id: 'B2', name: 'Gulshan Private Formulation', format: '50ml Flacon', price: 4800, qty: 1 },
            { id: 'A1', name: 'Lotus Sacré', format: '5ml Pocket Decant', price: 270, qty: 1 }
          ]
        });
        assert.strictEqual(postCouponDeliveryOrder.status, 201);
        assert.strictEqual(postCouponDeliveryOrder.json.order.couponDiscount, 507);
        assert.strictEqual(postCouponDeliveryOrder.json.order.subtotal, 4563);
        assert.strictEqual(postCouponDeliveryOrder.json.order.deliveryCost, 80, 'Post-coupon subtotal < 5000 must charge ৳80 delivery');
        assert.strictEqual(postCouponDeliveryOrder.json.order.finalTotal, 4643);

        // 5) Admin uncapped percentage coupon (maxDiscount: null -> 0, not forced to 10000) & Wardrobe account profile sync
        const uncappedCpn = await request('POST', '/api/admin/coupons', {
          code: 'UNCAPPED20',
          type: 'percent',
          value: 20,
          minOrder: 1000,
          maxDiscount: null,
          active: true
        }, { Cookie: adminCookie });
        assert.strictEqual(uncappedCpn.status, 200);
        assert.strictEqual(uncappedCpn.json.coupon.maxDiscount, 0, 'Null maxDiscount on percent coupon must remain 0 (uncapped), not forced to 10000');
        const checkUncapped = await request('GET', '/api/coupons/UNCAPPED20?subtotal=80000');
        assert.strictEqual(checkUncapped.json.coupon.discountAmount, 16000, 'Uncapped 20% coupon on 80,000 must yield 16,000 (> 10,000)');
        await request('DELETE', '/api/admin/coupons/UNCAPPED20', null, { Cookie: adminCookie });

        const profWardrobe = await request('PUT', '/api/customer/profile', {
          wardrobe: ['V1', 'V5', 'INVALID_SKU'],
          wardrobeFormats: { V1: 'decant8', V5: 'sample', INVALID_SKU: 'decant' }
        }, { Cookie: customerCookie });
        assert.strictEqual(profWardrobe.status, 200);
        assert.deepStrictEqual(profWardrobe.json.user.wardrobe, ['V1', 'V5'], 'Profile wardrobe sync must persist valid SKUs and strip unknown IDs');
        assert.strictEqual(profWardrobe.json.user.wardrobeFormats.V1, 'decant8', 'Profile wardrobeFormats must persist chosen decant size');
        await request('PUT', '/api/customer/profile', { wardrobe: [], wardrobeFormats: {} }, { Cookie: customerCookie });
        console.log('✔ Bundles (COMBO-DUO/TRIO), post-coupon delivery math, uncapped coupons, tracker stages & Wardrobe profile sync verified');

        // 8r. M1 Security Lockdown Suite (Strict Allowlist, CSP/HSTS/Permissions-Policy, Cookies, CSRF, Rate Limits, Demo Credential Removal)
        for (const blockedPath of ['/db.js', '/server.js', '/package.json', '/firestore.rules', '/src/firebase/client.ts', '/assets/editorial-logic.test.mjs', '/README.md', '/api', '/nonexistent-route']) {
          const r = await request('GET', blockedPath);
          assert.strictEqual(r.status, 404, `Non-allowlisted path ${blockedPath} must return 404, got ${r.status}`);
        }
        assert.strictEqual((await request('GET', '/assets/%2e%2e/db.js')).status, 403, 'Encoded traversal must return 403');
        assert.strictEqual((await request('GET', '/assets/.env')).status, 403, 'Hidden dotfile segment must return 403');
        assert.strictEqual((await request('GET', '/gesso')).status, 301, '/gesso must 301 redirect to /');
        assert.strictEqual((await request('GET', '/assets/publicCatalog.json')).status, 200, 'publicCatalog.json must remain allowlisted');
        assert.strictEqual((await request('GET', '/src/assets/images/nefertum_hero_sanctuary_1795070136056.jpg')).status, 200, 'Storefront images under /src/assets/images/ must remain allowlisted');

        const homeRes = await request('GET', '/');
        assert.strictEqual(homeRes.status, 200);
        assert.strictEqual(homeRes.headers['x-content-type-options'], 'nosniff');
        assert.strictEqual(homeRes.headers['x-frame-options'], 'SAMEORIGIN');
        assert(homeRes.headers['permissions-policy'], 'Permissions-Policy must be set');
        assert.strictEqual(homeRes.headers['strict-transport-security'], undefined, 'HSTS must NOT be set on plain HTTP');
        assert(homeRes.headers['content-security-policy'] && homeRes.headers['content-security-policy'].includes('https://apis.google.com') && homeRes.headers['content-security-policy'].includes('https://*.firebaseapp.com'), 'CSP frame-src must allow apis.google.com and *.firebaseapp.com');

        const adminRes = await request('GET', '/admin');
        assert.strictEqual(adminRes.status, 200);
        assert.strictEqual(adminRes.headers['cache-control'], 'no-store');
        assert.strictEqual(adminRes.headers['x-robots-tag'], 'noindex, nofollow');
        assert(!adminRes.body.includes('Admin@2026') && !adminRes.body.includes('Worker@2026') && !adminRes.body.includes('quick-login-admin'), 'admin.html must not contain demo credentials or quick-login buttons');

        const editorialJsText = fs.readFileSync(path.join(__dirname, 'assets', 'editorial.js'), 'utf8');
        assert(!editorialJsText.includes('Customer@2026') && !editorialJsText.includes('btn-demo-patron'), 'assets/editorial.js must not contain demo patron credentials or button');

        // Conditional HSTS + Cookie ; Secure over HTTPS proxy, plus logout clear attributes
        const httpsLogin = await request('POST', '/api/auth/login', {
          email: 'customer@nefertum.com.bd',
          password: 'Customer@2026'
        }, { 'X-Forwarded-Proto': 'https' });
        assert.strictEqual(httpsLogin.status, 200);
        assert(httpsLogin.headers['strict-transport-security'], 'HTTPS proxy request must include HSTS');
        assert(httpsLogin.headers['set-cookie'][0].includes('; Secure') && httpsLogin.headers['set-cookie'][0].includes('Max-Age=604800'), 'HTTPS login cookie must include ; Secure and Max-Age=604800');
        const httpsLogout = await request('POST', '/api/auth/logout', null, { 'X-Forwarded-Proto': 'https', Cookie: httpsLogin.headers['set-cookie'][0].split(';')[0] });
        assert.strictEqual(httpsLogout.status, 200);
        assert(httpsLogout.headers['set-cookie'][0].includes('HttpOnly') && httpsLogout.headers['set-cookie'][0].includes('SameSite=Lax') && httpsLogout.headers['set-cookie'][0].includes('Max-Age=0') && httpsLogout.headers['set-cookie'][0].includes('; Secure'), 'Logout cookie must clear with HttpOnly, SameSite=Lax, Max-Age=0, and conditional Secure');

        // CSRF rejections on mutating /api/*
        assert.strictEqual((await request('POST', '/api/orders', {}, { Origin: 'https://evil.example' })).status, 403, 'Cross-origin Origin header must be rejected 403');
        assert.strictEqual((await request('POST', '/api/orders', {}, { Origin: 'null' })).status, 403, 'Origin: null must be rejected 403');
        assert.strictEqual((await request('POST', '/api/orders', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403, 'Sec-Fetch-Site: cross-site must be rejected 403');

        // Rate limit on login (5/15m, 6th returns 429 with Retry-After)
        for (let i = 0; i < 5; i++) {
          const failLogin = await request('POST', '/api/auth/login', { email: 'customer@nefertum.com.bd', password: 'WrongPassword!' });
          assert.strictEqual(failLogin.status, 401);
        }
        const rateLimitedLogin = await request('POST', '/api/auth/login', { email: 'customer@nefertum.com.bd', password: 'WrongPassword!' });
        assert.strictEqual(rateLimitedLogin.status, 429, '6th failed login must return 429');
        assert(Number(rateLimitedLogin.headers['retry-after']) >= 1, '429 must include Retry-After header');
        console.log('✔ M1 Security Lockdown (strict allowlist, CSP/HSTS/Cookies, CSRF, Rate Limits, Demo Credential Removal) verified');

        // 8s. M2 Storefront, Explore, Commerce Integrity & New API Suite
        // 1) Multi-oil custom blend pricing (round50(avgSell + 250)) & atomic multi-oil stock deduction
        const stockBeforeBlend = (await request('GET', '/api/products/stock', null, { Cookie: workerCookie })).json.stock;
        const s234Before = stockBeforeBlend['NAT-234'] !== undefined ? stockBeforeBlend['NAT-234'] : 20;
        const s235Before = stockBeforeBlend['NAT-235'] !== undefined ? stockBeforeBlend['NAT-235'] : 20;
        const s236Before = stockBeforeBlend['NAT-236'] !== undefined ? stockBeforeBlend['NAT-236'] : 20;
        const s237Before = stockBeforeBlend['NAT-237'] !== undefined ? stockBeforeBlend['NAT-237'] : 20;

        const blendOrderRes = await request('POST', '/api/orders', {
          customerName: 'Blend Patron',
          phone: '01712345678',
          address: 'Road 71, Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{
            id: 'NAT-234-blend',
            name: 'Apple Musk Custom Blend',
            range: 'atelier',
            format: 'Flacon (50ml)',
            sizeMl: 50,
            price: 1, // tampered — server must compute round50((750+750+2400)/3 + 250) = 1550
            qty: 1,
            blendOilIds: ['NAT-234', 'NAT-235', 'NAT-236']
          }]
        }, { Cookie: customerCookie });
        assert.strictEqual(blendOrderRes.status, 201, `3-oil blend order must succeed, got ${blendOrderRes.status}: ${blendOrderRes.body}`);
        assert.strictEqual(blendOrderRes.json.order.items[0].price, 1550, '3-oil 50ml blend must equal round50(1300 + 250) = 1550');
        assert.deepStrictEqual(blendOrderRes.json.order.items[0].blendOilIds, ['NAT-234', 'NAT-235', 'NAT-236']);

        const stockAfterBlend = (await request('GET', '/api/products/stock', null, { Cookie: workerCookie })).json.stock;
        assert.strictEqual(stockAfterBlend['NAT-234'], s234Before - 1, 'Oil 1 stock must deduct');
        assert.strictEqual(stockAfterBlend['NAT-235'], s235Before - 1, 'Oil 2 stock must deduct');
        assert.strictEqual(stockAfterBlend['NAT-236'], s236Before - 1, 'Oil 3 stock must deduct');

        // Reject > 3 blend oils
        const tooManyBlendRes = await request('POST', '/api/orders', {
          customerName: 'Blend Patron',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{ id: 'NAT-234-blend', format: 'Flacon (50ml)', sizeMl: 50, qty: 1, blendOilIds: ['NAT-234', 'NAT-235', 'NAT-236', 'NAT-237'] }]
        });
        assert.strictEqual(tooManyBlendRes.status, 400, 'Blend with > 3 oils must return 400');

        // Partial insufficient stock on multi-oil blend must fail atomically with zero deduction on remaining oils
        const partialStockFail = await request('POST', '/api/orders', {
          customerName: 'Blend Patron',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{ id: 'NAT-237-blend', format: 'Flacon (50ml)', sizeMl: 50, qty: s237Before, blendOilIds: ['NAT-237', 'NAT-234', 'NAT-235'] }]
        });
        assert.strictEqual(partialStockFail.status, 400, 'Blend with partial insufficient stock must return 400');
        const stockAfterFail = (await request('GET', '/api/products/stock', null, { Cookie: workerCookie })).json.stock;
        assert.strictEqual(stockAfterFail['NAT-237'] !== undefined ? stockAfterFail['NAT-237'] : 20, s237Before, 'Failed blend must not deduct stock from NAT-237');

        // 2) Unknown SKU & invalid COMBO-DUO / COMBO-TRIO rejections
        const unknownSkuRes = await request('POST', '/api/orders', {
          customerName: 'Bad SKU',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{ id: 'NONEXISTENT-SKU-999', format: '50ml Flacon', price: 1, qty: 1 }]
        });
        assert.strictEqual(unknownSkuRes.status, 400, 'Unknown SKU must be rejected with 400');

        const badDuoRes = await request('POST', '/api/orders', {
          customerName: 'Bad Duo',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{ id: 'COMBO-DUO-BAD', format: '2x 50ml Flacons', isCombo: true, comboType: 'duo', comboIds: ['A1'], qty: 1 }]
        });
        assert.strictEqual(badDuoRes.status, 400, 'COMBO-DUO without 2 valid SKUs must return 400');

        const badTrioRes = await request('POST', '/api/orders', {
          customerName: 'Bad Trio',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{ id: 'COMBO-TRIO-BAD', format: '3x 10ml Travel Decants', isCombo: true, comboType: 'trio', comboIds: ['A1', 'A2', 'NOPE'], qty: 1 }]
        });
        assert.strictEqual(badTrioRes.status, 400, 'COMBO-TRIO with unknown SKU must return 400');

        // 3) Strict bKash / Nagad trxId & senderPhone validation
        const missingTrxRes = await request('POST', '/api/orders', {
          customerName: 'Wallet Tester',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'bkash',
          paymentDetails: { senderPhone: '01712345678', trxId: '' },
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }]
        });
        assert.strictEqual(missingTrxRes.status, 400, 'bKash order missing trxId must return 400');

        const badSenderPhoneRes = await request('POST', '/api/orders', {
          customerName: 'Wallet Tester',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'nagad',
          paymentDetails: { senderPhone: '12345', trxId: 'NG92834X' },
          items: [{ id: 'A1', format: '50ml Flacon', qty: 1 }]
        });
        assert.strictEqual(badSenderPhoneRes.status, 400, 'Nagad order with invalid senderPhone must return 400');

        // 4) Newsletter API & Admin Ledger
        const newsEmail = `dispatch_${Date.now()}@nefertum-test.com`;
        const newsNew = await request('POST', '/api/newsletter', { email: newsEmail, source: 'footer', consent: true });
        assert.strictEqual(newsNew.status, 201, 'New newsletter subscription must return 201');
        assert.strictEqual(newsNew.json.alreadySubscribed, false);
        const newsDup = await request('POST', '/api/newsletter', { email: newsEmail, source: 'footer', consent: true });
        assert.strictEqual(newsDup.status, 200, 'Duplicate newsletter subscription must return 200');
        assert.strictEqual(newsDup.json.alreadySubscribed, true);
        const newsBad = await request('POST', '/api/newsletter', { email: 'not-an-email' });
        assert.strictEqual(newsBad.status, 400, 'Invalid newsletter email must return 400');
        assert.strictEqual((await request('GET', '/api/admin/newsletter', null, { Cookie: customerCookie })).status, 403, 'Customer must be barred from /api/admin/newsletter');
        const adminNews = await request('GET', '/api/admin/newsletter', null, { Cookie: adminCookie });
        assert.strictEqual(adminNews.status, 200);
        assert(adminNews.json.subscribers.some(s => s.email === newsEmail), 'Admin newsletter list must contain new subscriber');

        // 5) Atelier Commissions API & Staff Workflow
        const commGuest = await request('POST', '/api/commissions', {
          patronName: 'Guest Commission',
          phone: '01712345678',
          email: 'guest.comm@nefertum-test.com',
          accordFamily: 'Woody',
          occasion: 'Evening',
          inscription: 'NILE 2026',
          notes: 'Oud and saffron balance'
        });
        assert.strictEqual(commGuest.status, 201, 'Guest commission submission must return 201');
        const commAuth = await request('POST', '/api/commissions', {
          patronName: 'Auth Patron',
          phone: '01812345678',
          accordFamily: 'Amber',
          inscription: 'LOTUS'
        }, { Cookie: customerCookie });
        assert.strictEqual(commAuth.status, 201, 'Authenticated commission submission must return 201');
        assert.strictEqual((await request('POST', '/api/commissions', { patronName: 'Bad', phone: '123' })).status, 400, 'Bad phone commission must return 400');
        assert.strictEqual((await request('POST', '/api/commissions', { patronName: 'Long', phone: '01712345678', inscription: 'THIS INSCRIPTION IS OVER 18 CHARS' })).status, 400, 'Inscription > 18 chars must return 400');
        assert.strictEqual((await request('GET', '/api/commissions')).status, 401, 'Unauthenticated GET /api/commissions must return 401');
        const custComms = await request('GET', '/api/commissions', null, { Cookie: customerCookie });
        assert.strictEqual(custComms.status, 200);
        assert(custComms.json.commissions.every(c => c.userId === newCustomerId), 'Customer GET /api/commissions must return own commissions only');
        const workerComms = await request('GET', '/api/commissions', null, { Cookie: workerCookie });
        assert.strictEqual(workerComms.status, 200);
        assert(workerComms.json.commissions.some(c => c.id === commGuest.json.commission.id), 'Worker GET /api/commissions must see all commissions');
        assert.strictEqual((await request('PUT', `/api/admin/commissions/${commGuest.json.commission.id}`, { status: 'consulting' }, { Cookie: customerCookie })).status, 403, 'Customer must be barred from updating commission status');
        const commUpd = await request('PUT', `/api/admin/commissions/${commGuest.json.commission.id}`, { status: 'consulting' }, { Cookie: workerCookie });
        assert.strictEqual(commUpd.status, 200);
        assert.strictEqual(commUpd.json.commission.status, 'consulting');
        assert.strictEqual((await request('PUT', `/api/admin/commissions/${commGuest.json.commission.id}`, { status: 'bogus_status' }, { Cookie: workerCookie })).status, 400);

        // 6) Public /api/brands, /api/accords & /api/config
        const brandsRes = await request('GET', '/api/brands?detailed=true');
        assert.strictEqual(brandsRes.status, 200);
        assert(brandsRes.json.total > 0 && Array.isArray(brandsRes.json.brands) && Array.isArray(brandsRes.json.brandCounts));
        const accordsRes = await request('GET', '/api/accords');
        assert.strictEqual(accordsRes.status, 200);
        assert(accordsRes.json.total >= 50 && Array.isArray(accordsRes.json.accords) && Array.isArray(accordsRes.json.accordStats));
        const configRes = await request('GET', '/api/config');
        assert.strictEqual(configRes.status, 200);
        assert.strictEqual(configRes.json.merchants.bkash, '01712-345678');
        assert.strictEqual(configRes.json.merchants.nagad, '01912-876543');

        // 7) Reviews PII stripping & -blend SKU boundary
        const pubRevA1 = await request('GET', '/api/reviews/A1');
        assert.strictEqual(pubRevA1.status, 200);
        assert(Array.isArray(pubRevA1.json.reviews) && pubRevA1.json.totalReviews >= 1, 'GET /api/reviews/A1 must return top-level reviews array and totalReviews >= 1');
        assert.strictEqual(pubRevA1.json.summary, undefined, 'GET /api/reviews/:productId returns top-level summary fields without .summary wrapper');
        assert(pubRevA1.json.reviews.every(r => r.userId === undefined), 'GET /api/reviews/:productId must strip userId');
        assert.strictEqual((await request('POST', '/api/reviews', { productId: 'UNKNOWN-999', customerName: 'Test', rating: 5, comment: 'Nope' })).status, 400, 'Unknown SKU review must return 400');
        const blendRev = await request('POST', '/api/reviews', {
          productId: 'NAT-234-blend',
          customerName: 'Blend Patron',
          rating: 5,
          format: 'Flacon (50ml)',
          title: 'Smooth blend',
          comment: 'Apple Musk blended cleanly with Black Oud.'
        }, { Cookie: customerCookie });
        assert.strictEqual(blendRev.status, 201, 'Review on -blend SKU must succeed with 201');
        assert.strictEqual(blendRev.json.review.userId, undefined, 'POST /api/reviews response must strip userId');
        await request('DELETE', `/api/admin/reviews/${blendRev.json.review.id}`, null, { Cookie: adminCookie });

        // 8) metadata.json & M2 Frontend DOM/Client invariants
        const metadataJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
        assert.deepStrictEqual(metadataJson.capabilities, [], 'metadata.json must have empty capabilities array');

        const countOccurrences = (str, sub) => str.split(sub).length - 1;
        assert.strictEqual(countOccurrences(latestIndexHtml, 'id="tab-vault"'), 1, 'index.html must contain #tab-vault exactly once');
        assert.strictEqual(countOccurrences(latestIndexHtml, 'id="customer-concierge-launcher"'), 1, 'index.html must contain #customer-concierge-launcher exactly once');
        assert.strictEqual(countOccurrences(latestIndexHtml, 'id="customer-concierge-panel"'), 1, 'index.html must contain #customer-concierge-panel exactly once');
        assert.strictEqual(countOccurrences(latestIndexHtml, 'id="customer-concierge-msgs"'), 1, 'index.html must contain #customer-concierge-msgs exactly once');
        for (const reqId of ['id="modal-sheets"', 'id="sheets-modal-body"', 'id="nf-btn-sheets"', 'id="nf-nav-sheets"', 'id="nf-sheets-source-banner"', 'id="nf-nav-patron"', 'id="nf-count-vault"']) {
          assert(latestIndexHtml.includes(reqId), `index.html missing ${reqId}`);
        }
        assert(!editorialJsText.includes('01711-000000') && !editorialJsText.includes('01811-000000'), 'editorial.js must not contain fake merchant wallet numbers');
        for (const fn of ['openSheetsManager', 'openOrderTracker', 'activateModalA11y', 'syncBodyScrollLock', '/api/newsletter', '/api/commissions', '/api/config']) {
          assert(editorialJsText.includes(fn), `editorial.js missing ${fn}`);
        }
        const exploreJsText = fs.readFileSync(path.join(ROOT, 'assets', 'explore.js'), 'utf8');
        for (const sym of ['itemHasTester', 'verifiedPurchase === true', 'blendOilIds', 'openOrderTracker', 'Array.isArray(data.reviews)']) {
          assert(exploreJsText.includes(sym), `explore.js missing ${sym}`);
        }
        console.log('✔ M2 Storefront, Explore, Commerce Integrity, New APIs & Frontend DOM invariants verified');

        // 9. M3 Backend APIs, Stock Persistence, Order Taxonomy, 5-Stage Tracker, Newsletter XSS & Firestore Config
        const stockAll = await request('GET', '/api/products/stock', null, { Cookie: workerCookie });
        assert.strictEqual(stockAll.status, 200);
        assert.strictEqual(typeof stockAll.json.stock['NAT-234'], 'number', 'Catalog SKU NAT-234 stock must be pre-initialized');
        assert.strictEqual(typeof stockAll.json.stock['NAT-235'], 'number', 'Catalog SKU NAT-235 stock must be pre-initialized');

        // Low stock (< 5) persistence across DB reload
        const prevNat235 = stockAll.json.stock['NAT-235'];
        const lowSetRes = await request('PUT', '/api/products/NAT-235/stock', { stock: 2 }, { Cookie: workerCookie });
        assert.strictEqual(lowSetRes.status, 200);
        assert.strictEqual(lowSetRes.json.stock, 2);
        const rawDbAfterLow = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'db.json'), 'utf8'));
        assert.strictEqual(rawDbAfterLow.stock['NAT-235'], 2, 'Low stock (< 5) must persist in data/db.json');
        // Verify loadDb() does NOT clobber < 5 stock
        db.loadDb();
        assert.strictEqual(db.getStock()['NAT-235'], 2, 'loadDb() must preserve legitimate < 5 stock');
        // Invalid stock mutations -> 400
        assert.strictEqual((await request('PUT', '/api/products/NAT-235/stock', { stock: -1 }, { Cookie: workerCookie })).status, 400);
        assert.strictEqual((await request('PUT', '/api/products/NAT-235/stock', { delta: -99 }, { Cookie: workerCookie })).status, 400);
        assert.strictEqual((await request('PUT', '/api/products/NAT-235/stock', { stock: 'abc' }, { Cookie: workerCookie })).status, 400);
        assert.strictEqual((await request('PUT', '/api/products/NAT-235/stock', {}, { Cookie: workerCookie })).status, 400);
        // Restore NAT-235 stock
        await request('PUT', '/api/products/NAT-235/stock', { stock: prevNat235 }, { Cookie: workerCookie });

        // Admin Products CRUD & RBAC
        assert.strictEqual((await request('GET', '/api/products')).status, 401);
        assert.strictEqual((await request('GET', '/api/products', null, { Cookie: customerCookie })).status, 403);
        const adminProdsRes = await request('GET', '/api/products', null, { Cookie: adminCookie });
        assert.strictEqual(adminProdsRes.status, 200);
        assert(adminProdsRes.json.products.length >= 2000, 'GET /api/products must merge CATALOG_PRICES + catalogService');
        const workerProdsRes = await request('GET', '/api/products', null, { Cookie: workerCookie });
        assert.strictEqual(workerProdsRes.status, 200);
        assert(!workerProdsRes.json.products.some(p => p.costStorePriceBdt !== undefined), 'Worker /api/products must strip supplier cost fields');

        const customSku = `NCU-M3-${Date.now()}`;
        assert.strictEqual((await request('POST', '/api/products', { id: customSku, name: 'Blocked', sellPriceBdt: 1000 }, { Cookie: workerCookie })).status, 403);
        const createdProd = await request('POST', '/api/products', {
          id: customSku,
          name: 'M3 Custom Amber',
          range: 'curated',
          sellPriceBdt: 3600,
          stock: 6
        }, { Cookie: adminCookie });
        assert.strictEqual(createdProd.status, 201);
        const customCatGet = await request('GET', `/api/catalog/${encodeURIComponent(customSku)}`);
        assert.strictEqual(customCatGet.status, 200, 'Custom product must be readable via GET /api/catalog/:id');
        assert.strictEqual(customCatGet.json.product.sellPriceBdt, 3600);
        const archiveRes = await request('DELETE', `/api/products/${encodeURIComponent(customSku)}`, null, { Cookie: adminCookie });
        assert.strictEqual(archiveRes.status, 200);
        const archivedOrder = await request('POST', '/api/orders', {
          customerName: 'Archived Check',
          phone: '01712345678',
          address: 'Gulshan 2',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [{ id: customSku, format: '50ml Flacon', price: 3600, qty: 1 }]
        });
        assert.strictEqual(archivedOrder.status, 400, 'Archived custom SKU must be rejected at checkout');

        // Legacy/House CATALOG_PRICES PDP lookup (A1, V1) & archival 404 + zero cost fields
        const a1CatalogGet = await request('GET', '/api/catalog/A1');
        assert.strictEqual(a1CatalogGet.status, 200, 'GET /api/catalog/A1 must return 200');
        assert.strictEqual(a1CatalogGet.json.product.id, 'A1');
        assert.strictEqual(a1CatalogGet.json.product.range, 'atelier');
        assert(a1CatalogGet.json.product.sellPrices && a1CatalogGet.json.product.sellPrices['50ml'] > 0, 'A1 must expose atelier sellPrices');
        for (const costField of ['costs', 'costStorePriceBdt', 'costRegularPriceBdt', 'costPerMlBdt']) {
          assert.strictEqual(a1CatalogGet.json.product[costField], undefined, `GET /api/catalog/A1 must not leak ${costField}`);
        }
        const v1CatalogGet = await request('GET', '/api/catalog/V1');
        assert.strictEqual(v1CatalogGet.status, 200, 'GET /api/catalog/V1 must return 200');
        assert.strictEqual(v1CatalogGet.json.product.range, 'curated');
        assert(v1CatalogGet.json.product.decantPrices && v1CatalogGet.json.product.decantPrices['10ml'] > 0, 'V1 must expose curated decantPrices');
        const archiveA1Res = await request('DELETE', '/api/products/A1', null, { Cookie: adminCookie });
        assert.strictEqual(archiveA1Res.status, 200);
        const archivedA1Get = await request('GET', '/api/catalog/A1');
        assert.strictEqual(archivedA1Get.status, 404, 'Archived A1 must return 404 on GET /api/catalog/A1');
        const restoreA1Res = await request('PUT', '/api/products/A1', { status: 'active' }, { Cookie: adminCookie });
        assert.strictEqual(restoreA1Res.status, 200);
        assert.strictEqual((await request('GET', '/api/catalog/A1')).status, 200);

        // 6-status order taxonomy, legacy aliases, terminal lock & idempotent stock restoration
        const b234Before = db.getStock()['NAT-234'];
        const bA1Before = db.getStock().A1;
        const cancelOrdRes = await request('POST', '/api/orders', {
          customerName: 'Cancel Taxonomy Patron',
          phone: '01799887766',
          address: 'Banani',
          city: 'Dhaka',
          zone: 'inside_dhaka',
          paymentMethod: 'cod',
          items: [
            { id: 'NAT-234-blend', blendOilIds: ['NAT-234'], format: 'Flacon (50ml)', qty: 2 },
            { id: 'COMBO-DUO-M3', comboType: 'duo', comboIds: ['A1', 'A2'], isCombo: true, format: '2x 50ml Flacons', qty: 1 }
          ]
        });
        assert.strictEqual(cancelOrdRes.status, 201);
        const cancelOrdId = cancelOrdRes.json.order.orderId;
        assert.strictEqual(db.getStock()['NAT-234'], b234Before - 2);
        assert.strictEqual(db.getStock().A1, bA1Before - 1);

        const legConfirm = await request('PUT', `/api/orders/${cancelOrdId}/status`, { status: 'confirmed' }, { Cookie: workerCookie });
        assert.strictEqual(legConfirm.status, 200);
        assert.strictEqual(legConfirm.json.order.status, 'paid');

        const cancelPut = await request('PUT', `/api/orders/${cancelOrdId}/status`, { status: 'cancelled' }, { Cookie: workerCookie });
        assert.strictEqual(cancelPut.status, 200);
        assert.strictEqual(cancelPut.json.order.status, 'cancelled');
        assert.strictEqual(cancelPut.json.order.stockRestored, true);
        assert.strictEqual(db.getStock()['NAT-234'], b234Before);
        assert.strictEqual(db.getStock().A1, bA1Before);

        // Worker terminal lock & admin idempotent re-cancel
        const workerLocked = await request('PUT', `/api/orders/${cancelOrdId}/status`, { status: 'paid' }, { Cookie: workerCookie });
        assert.strictEqual(workerLocked.status, 403, 'Worker must not mutate terminal cancelled order');
        await request('PUT', `/api/orders/${cancelOrdId}/status`, { status: 'refunded' }, { Cookie: adminCookie });
        assert.strictEqual(db.getStock()['NAT-234'], b234Before, 'Repeat cancellation must never double-restore stock');

        const trackCancelled = await request('GET', `/api/orders/track?orderId=${encodeURIComponent(cancelOrdId)}&phone=01799887766`);
        assert.strictEqual(trackCancelled.status, 200);
        assert.strictEqual(trackCancelled.json.tracking.status, 'cancelled');
        assert.strictEqual(trackCancelled.json.tracking.stages.length, 5);
        assert(/cancel/i.test(trackCancelled.json.tracking.statusLabel));

        // Customers, Analytics, Settings & Staff
        assert.strictEqual((await request('GET', '/api/customers', null, { Cookie: workerCookie })).status, 403);
        const custList = await request('GET', '/api/customers', null, { Cookie: adminCookie });
        assert.strictEqual(custList.status, 200);
        assert(Array.isArray(custList.json.customers) && custList.json.customers.length > 0);
        const newCust = await request('POST', '/api/customers', {
          name: 'M3 Collector',
          email: `m3.collector.${Date.now()}@example.com`,
          phone: '01755001122',
          notes: 'Initial note',
          tags: ['VIP']
        }, { Cookie: adminCookie });
        assert.strictEqual(newCust.status, 201);
        const updCust = await request('PUT', `/api/customers/${encodeURIComponent(newCust.json.customer.id)}`, {
          notes: 'Updated M3 note',
          tags: ['VIP', 'Oud']
        }, { Cookie: adminCookie });
        assert.strictEqual(updCust.status, 200);
        assert.strictEqual(updCust.json.customer.notes, 'Updated M3 note');

        const analyticsOk = await request('GET', '/api/analytics?range=30D&channel=all', null, { Cookie: adminCookie });
        assert.strictEqual(analyticsOk.status, 200);
        assert.strictEqual(typeof analyticsOk.json.totalRevenue, 'number');
        assert.strictEqual(typeof analyticsOk.json.totalOrders, 'number');
        assert(!JSON.stringify(analyticsOk.json).includes('Beacon, NY'));
        const analyticsWeird = await request('GET', '/api/analytics?range=BOGUS&channel=weird', null, { Cookie: adminCookie });
        assert.strictEqual(analyticsWeird.status, 200);

        const settingsGet = await request('GET', '/api/admin/settings', null, { Cookie: adminCookie });
        assert.strictEqual(settingsGet.status, 200);
        assert.strictEqual(settingsGet.json.settings.currency, 'BDT');
        assert.strictEqual(settingsGet.json.settings.timezone, 'Asia/Dhaka');
        const settingsPut = await request('PUT', '/api/admin/settings', { storeName: 'Nefertum Atelier Gulshan' }, { Cookie: adminCookie });
        assert.strictEqual(settingsPut.status, 200);
        assert.strictEqual(settingsPut.json.settings.storeName, 'Nefertum Atelier Gulshan');

        const staffRes = await request('GET', '/api/admin/staff', null, { Cookie: workerCookie });
        assert.strictEqual(staffRes.status, 200);
        assert(staffRes.json.staff.some(s => s.role === 'admin') && staffRes.json.staff.some(s => s.role === 'worker'));

        // [F5-T2-02] Newsletter source XSS sanitization
        const xssNewsEmail = `xss.m3.${Date.now()}@example.com`;
        const xssNews = await request('POST', '/api/newsletter', {
          email: xssNewsEmail,
          source: '<script>alert(1)</script>footer',
          consent: true
        });
        assert.strictEqual(xssNews.status, 201);
        assert(!String(xssNews.json.subscriber.source || '').includes('<script>'), 'Newsletter source must strip HTML tags');

        // M3 Frontend tracker & Firebase config assertions
        assert(editorialJsText.includes("'delivered'") && editorialJsText.includes("normStatus === 'cancelled'"), 'editorial.js tracker must support 5 stages + cancelled');
        const editorialCssText = fs.readFileSync(path.join(ROOT, 'assets', 'editorial.css'), 'utf8');
        assert(editorialCssText.includes('repeat(5, 1fr)'), 'editorial.css .s-steps must use 5 columns');
        const fbCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8'));
        assert.strictEqual(fbCfg.firestoreDatabaseId, 'ai-studio-nerfertum-91db7763-faeb-4364-94f7-6580914789eb');
        const fbBlueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'));
        assert.deepStrictEqual(fbBlueprint.entities.Order.properties.status.enum, ['pending', 'paid', 'packed', 'shipped', 'delivered', 'cancelled']);
        const fbClientTs = fs.readFileSync(path.join(ROOT, 'src', 'firebase', 'client.ts'), 'utf8');
        assert(!fbClientTs.includes("'test', 'connection'"), 'src/firebase/client.ts must remove test/connection probe');
        console.log('✔ M3 Backend APIs, Stock Persistence, Order Taxonomy, 5-Stage Tracker, Newsletter XSS & Firestore Config verified');

        // 10. M4 Design Tokens, Accessibility, Brand Consistency, Repo Hygiene & M3-Follow-up Regressions
        const idMatches = [...latestIndexHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
        const seenIds = new Set();
        const duplicateIds = [];
        for (const idVal of idMatches) {
          if (seenIds.has(idVal)) duplicateIds.push(idVal);
          seenIds.add(idVal);
        }
        assert.deepStrictEqual(duplicateIds, [], `index.html must have zero duplicate DOM IDs, found: ${duplicateIds.join(', ')}`);
        assert(!latestIndexHtml.includes('hidden style="display:none"'), 'index.html must not contain hidden continuity scaffolding blocks');

        const publicCatalogRaw = fs.readFileSync(path.join(ROOT, 'assets', 'publicCatalog.json'), 'utf8');
        const exploreCssText = fs.readFileSync(path.join(ROOT, 'assets', 'explore.css'), 'utf8');
        const fragranceStatsText = fs.readFileSync(path.join(ROOT, 'src', 'data', 'fragranceStats.js'), 'utf8');
        assert(!/nerfertum/i.test(latestIndexHtml), 'index.html must contain zero Nerfertum brand typos');
        assert(!/nerfertum/i.test(publicCatalogRaw), 'publicCatalog.json must contain zero Nerfertum brand typos');
        assert(!/nerfertum/i.test(exploreCssText), 'explore.css must contain zero Nerfertum brand typos');
        assert(!/nerfertum/i.test(fragranceStatsText), 'fragranceStats.js must contain zero Nerfertum brand typos');
        assert(!/bespoke/i.test(latestIndexHtml), 'index.html must contain zero bespoke occurrences');
        assert(!/bespoke/i.test(exploreJsText), 'explore.js must contain zero bespoke occurrences');

        assert(/Schibsted\+Grotesk/.test(latestIndexHtml), 'index.html must load Schibsted Grotesk font');
        assert(!/var\(--font-mono/.test(latestIndexHtml), 'index.html must not use undefined var(--font-mono)');
        assert(/--sans:\s*'Schibsted Grotesk'/.test(editorialCssText), 'editorial.css --sans must prioritize Schibsted Grotesk');
        assert(!/\.s-pdp-/.test(editorialCssText), 'editorial.css must remove dead .s-pdp-* rules');
        assert(!/var\(--mono,\s*monospace\)/.test(exploreCssText), 'explore.css must not use var(--mono, monospace)');
        assert(!/#b08d57/i.test(exploreCssText), 'explore.css must not use #b08d57');
        assert(!/\.nf-cost-|\.nf-pdp-cost-box/.test(exploreCssText), 'explore.css must remove dead cost CSS rules');
        const editorialMotionText = fs.readFileSync(path.join(ROOT, 'assets', 'editorial-motion.js'), 'utf8');
        assert(!/initVelocityMarquee|easeOutBack/.test(editorialMotionText), 'editorial-motion.js must remove dead initVelocityMarquee and unused easeOutBack');
        assert(!/'en-IN'|'en-GB'/.test(exploreJsText), 'explore.js must use en-BD instead of en-IN/en-GB');
        assert(!/'en-IN'/.test(fs.readFileSync(path.join(ROOT, 'assets', 'sheets-manager.js'), 'utf8')), 'sheets-manager.js must use en-BD');
        assert(editorialJsText.includes("document.addEventListener('nefertum:intro-complete', syncBodyScrollLock)"), 'editorial.js must clear scroll lock on intro completion');

        // M3 follow-up API regressions
        const archNcuRes = await request('DELETE', '/api/products/NCU-0001', null, { Cookie: adminCookie });
        assert.strictEqual(archNcuRes.status, 200);
        assert.strictEqual((await request('GET', '/api/catalog/NCU-0001')).status, 404, 'Archived NCU-0001 must return 404 on GET /api/catalog/NCU-0001');
        const restNcuRes = await request('PUT', '/api/products/NCU-0001', { status: 'active' }, { Cookie: adminCookie });
        assert.strictEqual(restNcuRes.status, 200);
        assert.strictEqual((await request('GET', '/api/catalog/NCU-0001')).status, 200, 'Restored NCU-0001 must return 200 on GET /api/catalog/NCU-0001');

        const updA1Price = await request('PUT', '/api/products/A1', { sellPriceBdt: 3100 }, { Cookie: adminCookie });
        assert.strictEqual(updA1Price.status, 200);
        const a1AfterPrice = await request('GET', '/api/catalog/A1');
        assert.strictEqual(a1AfterPrice.status, 200);
        assert.strictEqual(a1AfterPrice.json.product.sellPrices['50ml'], 3100, "Updating A1 sellPriceBdt must sync sellPrices['50ml']");
        await request('PUT', '/api/products/A1', { sellPriceBdt: 2450 }, { Cookie: adminCookie });

        const xssEmailRes = await request('POST', '/api/newsletter', { email: '<xss>@example.com', consent: true });
        assert.strictEqual(xssEmailRes.status, 400, 'Newsletter email with angle brackets must return 400');
        console.log('✔ M4 Design Tokens, Accessibility, Brand Hygiene & M3-Follow-up API Regressions verified');

        console.log('\n--- ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ---\n');
        resolve();
      } catch (err) {
        reject(err);
      } finally {
        server.closeAllConnections?.();
        server.close();
        restoreDbSnapshot();
      }
    });
  });
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
