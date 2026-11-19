const http = require('http');
const assert = require('assert');
const server = require('../server.js');

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  console.log(`Verifying catalog endpoints on port ${port}...`);

  function get(url) {
    return new Promise((res, rej) => {
      http.get(`http://127.0.0.1:${port}${url}`, r => {
        let data = '';
        r.on('data', chunk => data += chunk);
        r.on('end', () => {
          let json = null;
          try { json = JSON.parse(data); } catch (_) {}
          res({ status: r.statusCode, headers: r.headers, body: data, json });
        });
      }).on('error', rej);
    });
  }

  try {
    // 1. GET /api/catalog
    const rAll = await get('/api/catalog?limit=10');
    assert.strictEqual(rAll.status, 200, '/api/catalog should return 200');
    assert.strictEqual(rAll.json.ok, true, 'response ok should be true');
    assert.strictEqual(rAll.json.total, 2078, `Total should be 2078, found ${rAll.json.total}`);
    assert(rAll.json.items.length === 10, 'limit should return 10 items');
    console.log(`✔ /api/catalog returns 200 OK with total: ${rAll.json.total} SKUs`);

    // 2. GET /api/catalog?range=expressions
    const rExp = await get('/api/catalog?range=expressions&limit=5');
    assert.strictEqual(rExp.status, 200);
    assert.strictEqual(rExp.json.total, 564, `Expressions should have 564 SKUs, found ${rExp.json.total}`);
    assert(rExp.json.items[0].inspiredBy, 'Expressions product must have inspiredBy');
    console.log(`✔ /api/catalog?range=expressions returns exactly 564 SKUs`);

    // 3. GET /api/catalog?range=atelier
    const rAt = await get('/api/catalog?range=atelier&limit=5');
    assert.strictEqual(rAt.status, 200);
    assert.strictEqual(rAt.json.total, 75, `Atelier should have 75 SKUs, found ${rAt.json.total}`);
    assert(!rAt.json.items[0].brand.includes('Farhan'), 'Brand must not mention Farhan');
    assert.strictEqual(rAt.json.items[0].brand, 'Nerfertum Atelier', 'Atelier house brand must be Nerfertum Atelier');
    console.log(`✔ /api/catalog?range=atelier returns exactly 75 SKUs under Nerfertum Atelier`);

    // 4. GET /api/catalog?range=curated
    const rCu = await get('/api/catalog?range=curated&limit=5');
    assert.strictEqual(rCu.status, 200);
    assert.strictEqual(rCu.json.total, 1439, `Curated should have 1439 SKUs, found ${rCu.json.total}`);
    console.log(`✔ /api/catalog?range=curated returns exactly 1439 SKUs`);

    // 5. GET /api/catalog/:id
    const sampleId = rExp.json.items[0].id;
    const rItem = await get(`/api/catalog/${sampleId}`);
    assert.strictEqual(rItem.status, 200);
    assert.strictEqual(rItem.json.product.id, sampleId);
    assert(rItem.json.product.sellPrices['6ml'] > 0, 'sellPrices for 6ml must exist');
    assert.strictEqual(rItem.json.product.sellPrices['6ml'] % 50, 0, '6ml sellPrice must be multiple of 50');
    assert.strictEqual(rItem.json.product.sellPrices['30ml'] % 50, 0, '30ml sellPrice must be multiple of 50');
    assert.strictEqual(rItem.json.product.sellPrices['50ml'] % 50, 0, '50ml sellPrice must be multiple of 50');
    assert.strictEqual(rItem.json.product.sellPrices['100ml'] % 50, 0, '100ml sellPrice must be multiple of 50');
    assert.strictEqual('costs' in rItem.json.product, false, 'Product API must not leak costs');
    console.log(`✔ /api/catalog/:id returns product details with dynamic sellPrices (all multiples of ৳ 50, zero costs leaked)`);

    // 6. GET /api/fragrance-stats?q=born-in-roma
    const rStats = await get('/api/fragrance-stats?q=born-in-roma');
    assert.strictEqual(rStats.status, 200);
    assert(rStats.json.stats.accords.length > 0, 'accords must be returned');
    assert.strictEqual(rStats.json.stats.accords[0].name.toLowerCase(), 'mineral');
    assert.strictEqual(rStats.json.stats.accords[0].weight, 100);
    console.log(`✔ /api/fragrance-stats returns Fragrantica-style stacked accords for Valentino Born in Roma (top: ${rStats.json.stats.accords[0].name})`);

    // 7. GET /api/catalog-meta
    const rMeta = await get('/api/catalog-meta');
    assert.strictEqual(rMeta.status, 200);
    assert(rMeta.json.counts.all === 2078);
    assert.strictEqual(rMeta.json.counts.bdInspired, 564, 'Meta bdInspired count must be 564');
    assert.strictEqual(rMeta.json.counts.importedClone, 572, 'Meta importedClone count must be 572');
    assert.strictEqual(rMeta.json.counts.authenticOriginal, 942, 'Meta authenticOriginal count must be 942');
    assert.strictEqual(rMeta.json.counts.inspiredAll, 1136, 'Meta inspiredAll count must be 1136');
    assert(rMeta.json.brands.length > 50);
    assert(rMeta.json.accords.length >= 15);
    console.log(`✔ /api/catalog-meta returns meta counts (1136 Inspired: 564 BD + 572 Imported Clones; 942 Originals), ${rMeta.json.brands.length} brands, and ${rMeta.json.accords.length} accords`);

    // 8. GET /api/catalog?inspired=yes & inspired=no
    const rInspYes = await get('/api/catalog?inspired=yes&limit=1');
    assert.strictEqual(rInspYes.json.total, 1136, `Total inspired should be 1136, got ${rInspYes.json.total}`);
    const rInspNo = await get('/api/catalog?inspired=no&limit=1');
    assert.strictEqual(rInspNo.json.total, 942, `Total non-inspired should be 942, got ${rInspNo.json.total}`);
    console.log(`✔ /api/catalog?inspired=yes returns 1,136 SKUs and ?inspired=no returns 942 SKUs`);

    // 9. GET /api/catalog?inspiredType=bd_inspired & imported_clone
    const rBdInsp = await get('/api/catalog?inspiredType=bd_inspired&limit=1');
    assert.strictEqual(rBdInsp.json.total, 564, `Total bd_inspired should be 564, got ${rBdInsp.json.total}`);
    const rImpClone = await get('/api/catalog?inspiredType=imported_clone&limit=1');
    assert.strictEqual(rImpClone.json.total, 572, `Total imported_clone should be 572, got ${rImpClone.json.total}`);
    console.log(`✔ /api/catalog?inspiredType=bd_inspired (564) and imported_clone (572) verified`);

    // 10. GET /api/catalog?origin=bangladesh & origin=imported
    const rBdOrigin = await get('/api/catalog?origin=bangladesh&limit=1');
    assert.strictEqual(rBdOrigin.json.total, 639, `Total BD origin should be 639, got ${rBdOrigin.json.total}`);
    const rImpOrigin = await get('/api/catalog?origin=imported&limit=1');
    assert.strictEqual(rImpOrigin.json.total, 1439, `Total Imported origin should be 1439, got ${rImpOrigin.json.total}`);
    console.log(`✔ /api/catalog?origin=bangladesh (639) and origin=imported (1439) verified`);

    console.log('\n--- ALL CATALOG API ENDPOINTS VERIFIED SUCCESSFULLY ---');
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Failed verification:', err);
    server.close();
    process.exit(1);
  }
});
