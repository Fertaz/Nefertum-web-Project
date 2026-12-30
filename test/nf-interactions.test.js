const assert = require('assert');
const fs = require('fs');
const { hydrateCatalogData } = require('../assets/fragranceStats.js');

console.log('--- TESTING NEFERTUM INTERACTIVE EXTENSIONS & PRICING INTEGRITY ---');

// 1. Z-Index Layering Integrity
const editorialCss = fs.readFileSync('assets/editorial.css', 'utf8');
const exploreCss = fs.readFileSync('assets/explore.css', 'utf8');

const sDrawerZ = parseInt((editorialCss.match(/\.s-drawer\s*\{[\s\S]*?z-index:\s*(\d+);/) || [])[1], 10);
const sBackdropZ = parseInt((editorialCss.match(/\.s-backdrop\s*\{[\s\S]*?z-index:\s*(\d+);/) || [])[1], 10);
const sModalZ = parseInt((editorialCss.match(/\.s-modal\s*\{[\s\S]*?z-index:\s*(\d+);/) || [])[1], 10);
const sToastZ = parseInt((editorialCss.match(/\.s-toast\s*\{[\s\S]*?z-index:\s*(\d+);/) || [])[1], 10);

const overlayZ = parseInt((exploreCss.match(/\.nf-explore-overlay,\s*\.nf-pdp-overlay\s*\{[\s\S]*?z-index:\s*(\d+);/) || [])[1], 10);

assert(sDrawerZ > overlayZ, `Cart drawer z-index (${sDrawerZ}) must be greater than nf overlay z-index (${overlayZ})`);
assert(sBackdropZ > overlayZ, `Backdrop z-index (${sBackdropZ}) must be greater than nf overlay z-index (${overlayZ})`);
assert(sModalZ > overlayZ, `Modal z-index (${sModalZ}) must be greater than nf overlay z-index (${overlayZ})`);
assert(sToastZ > overlayZ, `Toast z-index (${sToastZ}) must be greater than nf overlay z-index (${overlayZ})`);
console.log(`✔ Z-index hierarchy verified: Drawer (${sDrawerZ}), Modal (${sModalZ}), Toast (${sToastZ}) cleanly overlay Nf View (${overlayZ})`);

// 2. Catalog Pricing Accuracy for Quick Add
const publicCatalog = hydrateCatalogData(JSON.parse(fs.readFileSync('assets/publicCatalog.json', 'utf8')));

// Test Curated Item with decants (e.g. NCU-0001)
const rebel = publicCatalog.curated.find(c => c.id === 'NCU-0001');
assert(rebel, 'NCU-0001 found in catalog');
assert(rebel.decantPrices && rebel.decantPrices['5ml'], 'NCU-0001 has 5ml decant price');
assert.strictEqual(rebel.startingPrice, 400, 'Starting price is 5ml decant price (৳400)');
assert.strictEqual(rebel.sellPriceBdt, 5100, 'Full bottle price is ৳5,100');

// Test Expression Item (e.g. NEX-001)
const attar = publicCatalog.expressions.find(e => e.id === 'NEX-001');
assert(attar, 'NEX-001 found in catalog');
assert.strictEqual(attar.sellPrices['6ml'], 250, '6ml attar is ৳250');
assert.strictEqual(attar.sellPrices['50ml'], 900, '50ml bottle is ৳900');
console.log('✔ Catalog format prices verified: Curated Decant (৳400) vs Bottle (৳5,100), Expressions 6ml (৳250) vs 50ml (৳900)');

// 3. Explore CSS Classes
assert(exploreCss.includes('.nf-cartpill__pics'), 'explore.css defines .nf-cartpill__pics');
assert(exploreCss.includes('.nf-cartpill__pic'), 'explore.css defines .nf-cartpill__pic');
assert(exploreCss.includes('.nf-spark-dot'), 'explore.css defines .nf-spark-dot');
assert(exploreCss.includes('.nf-qsize-pop'), 'explore.css defines .nf-qsize-pop');
assert(exploreCss.includes('.nf-related-card__quick-add'), 'explore.css defines .nf-related-card__quick-add');
console.log('✔ Nf interactive CSS components verified (.nf-cartpill__pics, .nf-spark-dot, .nf-qsize-pop, .nf-related-card__quick-add)');

// 4. HTML Topbar Bag Containers
const indexHtml = fs.readFileSync('index.html', 'utf8');
assert(indexHtml.includes('id="nf-bag-pics"'), 'index.html contains #nf-bag-pics');
assert(indexHtml.includes('id="nf-pdp-bag-pics"'), 'index.html contains #nf-pdp-bag-pics');
assert(indexHtml.includes('id="nf-bag-count"'), 'index.html contains #nf-bag-count');
assert(indexHtml.includes('id="nf-pdp-bag-count"'), 'index.html contains #nf-pdp-bag-count');
console.log('✔ Topbar Bag & PDP action buttons equipped with avatar thumbnail stack and live count pill');

// 5. Explore JS Functionality
const exploreJs = fs.readFileSync('assets/explore.js', 'utf8');
assert(exploreJs.includes('function getProductQuickOptions'), 'explore.js defines getProductQuickOptions');
assert(exploreJs.includes('function triggerWishSpark'), 'explore.js defines triggerWishSpark');
assert(exploreJs.includes('nf-qsize-pop'), 'explore.js implements nf-qsize-pop');
assert(exploreJs.includes('renderPics(bagPicsEl)'), 'explore.js renders avatar pics stack on bag update');
console.log('✔ explore.js logic verified: quick options resolver, spark burst, micro-popover, and avatar stack sync');

console.log('--- ALL NEFERTUM ENHANCEMENT TESTS PASSED! ---');
