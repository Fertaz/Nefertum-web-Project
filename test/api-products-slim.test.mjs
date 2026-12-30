import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function createSandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nefertum-api-products-slim-'));
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, 'db.js'), path.join(dir, 'db.js'));
  fs.copyFileSync(path.join(REPO_ROOT, 'server.js'), path.join(dir, 'server.js'));
  fs.cpSync(path.join(REPO_ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, 'assets', 'publicCatalog.json'), path.join(dir, 'assets', 'publicCatalog.json'));
  fs.copyFileSync(path.join(REPO_ROOT, 'assets', 'fragranceStats.js'), path.join(dir, 'assets', 'fragranceStats.js'));
  fs.copyFileSync(path.join(REPO_ROOT, 'data', 'db.json'), path.join(dir, 'data', 'db.json'));
  return dir;
}

function httpRequest(baseUrl, method, urlPath, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(`${baseUrl}${urlPath}`, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(raw); } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, raw, json });
      });
    });
    req.on('error', reject);
    if (body !== null) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

test('GET /api/products?slim=1 projection, auth, cost isolation, default byte-identity, and epoch invalidation', async (t) => {
  const sandboxDir = createSandbox();
  const req = createRequire(import.meta.url);
  const db = req(path.join(sandboxDir, 'db.js'));
  const server = req(path.join(sandboxDir, 'server.js'));

  const dbObj = db.loadDb();
  const adminUser = dbObj.users.find(u => u.role === 'admin');
  const workerUser = dbObj.users.find(u => u.role === 'worker');
  const customerUser = dbObj.users.find(u => u.role === 'customer') || db.registerUser({
    name: 'Slim Test Customer',
    email: 'slim-cust@example.com',
    password: 'CustomerPassword123!',
    phone: '01799000111'
  });

  assert.ok(adminUser, 'Sandbox must contain an admin user');
  assert.ok(workerUser, 'Sandbox must contain a worker user');
  assert.ok(customerUser, 'Sandbox must contain a customer user');

  const adminToken = db.createSession(adminUser);
  const workerToken = db.createSession(workerUser);
  const customerToken = db.createSession(customerUser);

  const adminHdr = { Authorization: `Bearer ${adminToken}` };
  const workerHdr = { Authorization: `Bearer ${workerToken}` };
  const custHdr = { Authorization: `Bearer ${customerToken}` };

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  });

  await t.test('auth runs before cache and blocks unauthenticated/customer requests', async () => {
    // Warm both admin & worker caches first
    const warmAdmin = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    assert.equal(warmAdmin.status, 200);
    const warmWorker = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: workerHdr });
    assert.equal(warmWorker.status, 200);

    // Unauth must always be 401
    for (const p of ['/api/products', '/api/products?slim=1', '/api/products?slim=true', '/api/products?fields=admin']) {
      const rUnauth = await httpRequest(baseUrl, 'GET', p);
      assert.equal(rUnauth.status, 401, `Expected 401 for unauthenticated ${p}`);
      assert.equal(rUnauth.json?.products, undefined);
      const rCust = await httpRequest(baseUrl, 'GET', p, { headers: custHdr });
      assert.equal(rCust.status, 403, `Expected 403 for customer ${p}`);
      assert.equal(rCust.json?.products, undefined);
    }
  });

  await t.test('default response is 100% byte-identical and unknown flags fall back to default', async () => {
    const def1 = await httpRequest(baseUrl, 'GET', '/api/products', { headers: adminHdr });
    const def2 = await httpRequest(baseUrl, 'GET', '/api/products?slim=0', { headers: adminHdr });
    const def3 = await httpRequest(baseUrl, 'GET', '/api/products?fields=other', { headers: adminHdr });
    const def4 = await httpRequest(baseUrl, 'GET', '/api/products?slim=false', { headers: adminHdr });

    assert.equal(def1.status, 200);
    assert.equal(def2.raw, def1.raw, '?slim=0 must stay byte-identical to default');
    assert.equal(def3.raw, def1.raw, '?fields=other must stay byte-identical to default');
    assert.equal(def4.raw, def1.raw, '?slim=false must stay byte-identical to default');

    const firstCatalogItem = def1.json.products.find(p => p.id === 'NCU-0001');
    assert.ok(firstCatalogItem, 'NCU-0001 must exist in default response');
    assert.ok(firstCatalogItem.stats, 'Default response must retain stats');
    assert.ok(firstCatalogItem.description, 'Default response must retain description');
    assert.ok(Array.isArray(firstCatalogItem.variants), 'Default response must retain variants');
  });

  await t.test('slim projection drops heavy fields, achieves >5x raw reduction, and keeps all mapProduct fields', async () => {
    const defRes = await httpRequest(baseUrl, 'GET', '/api/products', { headers: adminHdr });
    const slim1 = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    const slimTrue = await httpRequest(baseUrl, 'GET', '/api/products?slim=true', { headers: adminHdr });
    const fieldsAdmin = await httpRequest(baseUrl, 'GET', '/api/products?fields=admin', { headers: adminHdr });

    assert.equal(slim1.status, 200);
    assert.equal(slimTrue.raw, slim1.raw, '?slim=true must match ?slim=1');
    assert.equal(fieldsAdmin.raw, slim1.raw, '?fields=admin must match ?slim=1');
    assert.equal(slim1.json.products.length, defRes.json.products.length);

    const ratio = defRes.raw.length / slim1.raw.length;
    assert.ok(ratio >= 5.0, `Expected >=5x raw byte reduction, got ${ratio.toFixed(2)}x (${defRes.raw.length} -> ${slim1.raw.length})`);

    const droppedFields = ['stats', 'description', 'variants', 'originTier', 'rangeLabel', 'familyKey', 'inspiredType', 'originRegion', 'categoryOrigin', 'rawName'];
    for (const p of slim1.json.products) {
      for (const f of droppedFields) {
        assert.equal(f in p, false, `Slim product ${p.id} must not include dropped field '${f}'`);
      }
      // Every field required by mapProduct / admin shell / edit sheet
      assert.ok(p.id, 'id required');
      assert.ok(p.sku, 'sku required');
      assert.ok(p.name, 'name required');
      assert.ok(p.brand, 'brand required');
      assert.ok(p.range, 'range required');
      assert.ok(p.category, 'category required');
      assert.equal(typeof p.sellPriceBdt, 'number', `sellPriceBdt must be number for ${p.id}`);
      assert.ok(p.startingPrice === null || typeof p.startingPrice === 'number', `startingPrice must be number or null for ${p.id}`);
      assert.equal(typeof p.stock, 'number', `stock must be number for ${p.id}`);
      assert.equal(typeof p.reorderAt, 'number', `reorderAt must be number for ${p.id}`);
      assert.equal(typeof p.sold30, 'number', `sold30 must be number for ${p.id}`);
      assert.equal(typeof p.reviews, 'number', `reviews must be number for ${p.id}`);
      assert.equal(typeof p.rating, 'number', `rating must be number for ${p.id}`);
      assert.ok(p.status, 'status required');
    }

    // Verify rating parity (catalog items keep stats.metrics.rating fallback when no DB reviews!)
    const defById = new Map(defRes.json.products.map(p => [p.id, p]));
    for (const p of slim1.json.products) {
      const full = defById.get(p.id);
      assert.equal(p.rating, full.rating, `rating mismatch on ${p.id}`);
      assert.equal(p.reviews, full.reviews, `reviews mismatch on ${p.id}`);
      assert.equal(p.sold30, full.sold30, `sold30 mismatch on ${p.id}`);
      assert.equal(p.stock, full.stock, `stock mismatch on ${p.id}`);
      assert.equal(p.sellPriceBdt, full.sellPriceBdt, `sellPriceBdt mismatch on ${p.id}`);
      assert.equal(p.startingPrice, full.startingPrice, `startingPrice mismatch on ${p.id}`);
      assert.equal(p.size || (p.bottleSizeMl ? `${p.bottleSizeMl}ml` : '50ML'), full.size || (full.bottleSizeMl ? `${full.bottleSizeMl}ml` : '50ML'));
    }
  });

  await t.test('worker role never receives internal cost fields while admin retains them when present', async () => {
    // Inject a custom product with cost fields via direct DB override (simulating legacy/imported cost fields)
    const curDb = db.loadDb();
    curDb.products.push({
      id: 'SLIM-COST-TEST',
      sku: 'SLIM-COST-TEST',
      name: 'Cost Check Extrait',
      brand: 'Nefertum Atelier',
      range: 'atelier',
      category: 'Atelier',
      sellPriceBdt: 3000,
      startingPrice: 3000,
      costStorePriceBdt: 1234,
      costPrice100mlBdt: 2345,
      costs: { oil: 900 },
      costRegularPriceBdt: 1500,
      costPerMlBdt: 15,
      status: 'active'
    });
    // Force invalidation by verifying create/update or array mutation check
    const adminSlim = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    const workerSlim = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: workerHdr });
    const workerFull = await httpRequest(baseUrl, 'GET', '/api/products', { headers: workerHdr });

    const adminItem = adminSlim.json.products.find(p => p.id === 'SLIM-COST-TEST');
    assert.ok(adminItem, 'Admin slim must include SLIM-COST-TEST');
    assert.equal(adminItem.costStorePriceBdt, 1234);
    assert.equal(adminItem.costPrice100mlBdt, 2345);
    assert.equal('costs' in adminItem, false, 'Slim projection omits raw costs object');

    const forbidden = ['costs', 'costStorePriceBdt', 'costRegularPriceBdt', 'costPerMlBdt', 'costPrice100mlBdt'];
    for (const resp of [workerSlim, workerFull]) {
      for (const p of resp.json.products) {
        for (const f of forbidden) {
          assert.equal(p[f], undefined, `Worker response must never expose ${f} on ${p.id}`);
        }
      }
    }
  });

  await t.test('epoch invalidation updates cached slim & full lists on stock, product, order, and review mutations', async () => {
    // 1. Stock update
    const stockRes = await httpRequest(baseUrl, 'PUT', '/api/products/A1/stock', {
      headers: { ...adminHdr, 'Content-Type': 'application/json' },
      body: { stock: 77 }
    });
    assert.equal(stockRes.status, 200);
    const afterStock = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    assert.equal(afterStock.json.products.find(p => p.id === 'A1').stock, 77);
    const afterStockFull = await httpRequest(baseUrl, 'GET', '/api/products', { headers: workerHdr });
    assert.equal(afterStockFull.json.products.find(p => p.id === 'A1').stock, 77);

    // 2. Create product
    const createRes = await httpRequest(baseUrl, 'POST', '/api/products', {
      headers: { ...adminHdr, 'Content-Type': 'application/json' },
      body: { id: 'SLIM-NEW-1', name: 'Slim New One', range: 'atelier', sellPriceBdt: 2800, stock: 12 }
    });
    assert.equal(createRes.status, 201);
    const afterCreate = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    assert.equal(afterCreate.json.products.find(p => p.id === 'SLIM-NEW-1')?.sellPriceBdt, 2800);

    // 3. Update product
    const updRes = await httpRequest(baseUrl, 'PUT', '/api/products/SLIM-NEW-1', {
      headers: { ...adminHdr, 'Content-Type': 'application/json' },
      body: { name: 'Slim Updated One', sellPriceBdt: 3150, reorderAt: 8 }
    });
    assert.equal(updRes.status, 200);
    const afterUpd = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    const updItem = afterUpd.json.products.find(p => p.id === 'SLIM-NEW-1');
    assert.equal(updItem?.name, 'Slim Updated One');
    assert.equal(updItem?.sellPriceBdt, 3150);
    assert.equal(updItem?.reorderAt, 8);

    // 4. Order creation increments sold30 and deducts stock
    const beforeOrdItem = afterUpd.json.products.find(p => p.id === 'A1');
    const ordRes = db.createOrder('guest', {
      customerName: 'Slim Buyer',
      phone: '01712345678',
      address: 'Road 10, Gulshan',
      city: 'Dhaka',
      zone: 'inside_dhaka',
      paymentMethod: 'cod',
      items: [{ id: 'A1', format: '50ml Flacon', qty: 2 }]
    });
    const afterOrd = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    const afterOrdItem = afterOrd.json.products.find(p => p.id === 'A1');
    assert.equal(afterOrdItem.stock, beforeOrdItem.stock - 2);
    assert.equal(afterOrdItem.sold30, beforeOrdItem.sold30 + 2);

    // 5. Order cancellation restores stock and decrements sold30
    db.updateOrderStatus(ordRes.orderId, 'cancelled', 'admin');
    const afterCancel = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    const afterCancelItem = afterCancel.json.products.find(p => p.id === 'A1');
    assert.equal(afterCancelItem.stock, beforeOrdItem.stock);
    assert.equal(afterCancelItem.sold30, beforeOrdItem.sold30);

    // 6. Review add & delete updates reviews count
    const beforeRevCount = afterCancelItem.reviews;
    const revOut = db.addProductReview({
      productId: 'A1',
      userId: 'guest',
      authorName: 'Slim Reviewer',
      rating: 4,
      comment: 'Crisp and lasting.'
    });
    const afterAddRev = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    assert.equal(afterAddRev.json.products.find(p => p.id === 'A1').reviews, beforeRevCount + 1);

    db.deleteReview(adminUser.id, revOut.review.id);
    const afterDelRev = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    assert.equal(afterDelRev.json.products.find(p => p.id === 'A1').reviews, beforeRevCount);

    // 7. Archive removes SKU from list
    const delRes = await httpRequest(baseUrl, 'DELETE', '/api/products/SLIM-NEW-1', { headers: adminHdr });
    assert.equal(delRes.status, 200);
    const afterDel = await httpRequest(baseUrl, 'GET', '/api/products?slim=1', { headers: adminHdr });
    assert.equal(afterDel.json.products.find(p => p.id === 'SLIM-NEW-1'), undefined);
  });

  await t.test('returned arrays are shallow copies so caller mutation cannot corrupt cache', () => {
    const a = db.listAdminProducts('admin', { slim: true });
    const origLen = a.length;
    a.pop();
    const b = db.listAdminProducts('admin', { slim: true });
    assert.equal(b.length, origLen, 'Mutating returned array must not corrupt internal cache');
  });
});
