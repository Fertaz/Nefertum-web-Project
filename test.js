const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const server = require('./server.js');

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

  // Gesso Structural Sections
  const gessoSections = [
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
  for (const sec of gessoSections) {
    assert(html.includes(sec), `Gesso structural element missing: ${sec}`);
  }
  console.log(`✔ All ${gessoSections.length} Gesso architectural sections verified in Nefertum DOM`);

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

  // Verify Corbel Operations Dashboard Real-time Cross-tab Sync Bridge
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
  console.log('✔ Corbel real-time BroadcastChannel sync bridge and interactive filter resets verified');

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
        console.log('✔ GET /admin -> 200 OK with Corbel Operations Dashboard');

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
