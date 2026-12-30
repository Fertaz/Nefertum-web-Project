import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function createIsolatedServerEnv() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nefertum-hotcache-'));
  fs.mkdirSync(path.join(tmpRoot, 'data'), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, 'server.js'), path.join(tmpRoot, 'server.js'));
  fs.copyFileSync(path.join(REPO_ROOT, 'db.js'), path.join(tmpRoot, 'db.js'));
  fs.copyFileSync(path.join(REPO_ROOT, 'data', 'db.json'), path.join(tmpRoot, 'data', 'db.json'));

  const srcTarget = path.join(REPO_ROOT, 'src');
  if (fs.existsSync(srcTarget)) {
    fs.symlinkSync(srcTarget, path.join(tmpRoot, 'src'), 'junction');
  }
  const assetsTarget = path.join(REPO_ROOT, 'assets');
  if (fs.existsSync(assetsTarget)) {
    fs.symlinkSync(assetsTarget, path.join(tmpRoot, 'assets'), 'junction');
  }

  const req = createRequire(import.meta.url);
  const db = req(path.join(tmpRoot, 'db.js'));
  const server = req(path.join(tmpRoot, 'server.js'));

  const currentDb = db.loadDb();
  const makeSession = (userId, role, name) => {
    const token = `tok_${role}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    currentDb.sessions[token] = {
      token,
      userId,
      role,
      name,
      email: `${role}@nefertum.test`,
      expiresAt: Date.now() + 3600_000
    };
    return token;
  };

  const tokens = {
    admin: makeSession('usr_admin_1', 'admin', 'Test Admin'),
    worker: makeSession('usr_worker_1', 'worker', 'Test Worker'),
    customer: makeSession('usr_cust_1', 'customer', 'Test Customer')
  };

  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      const cleanup = () => new Promise((done) => {
        server.close(() => {
          try {
            fs.rmSync(tmpRoot, { recursive: true, force: true });
          } catch (_) {}
          done();
        });
      });
      resolve({ tmpRoot, db, server, port, tokens, cleanup });
    });
    server.on('error', reject);
  });
}

function request(port, method, reqPath, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const reqHeaders = { ...headers };
    if (payload) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = payload.length;
    }
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      method,
      path: reqPath,
      headers: reqHeaders
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          rawBuf: Buffer.concat(chunks)
        });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function decodeBody(resp) {
  const enc = resp.headers['content-encoding'];
  if (enc === 'br') return zlib.brotliDecompressSync(resp.rawBuf);
  if (enc === 'gzip') return zlib.gunzipSync(resp.rawBuf);
  return resp.rawBuf;
}

test('hot-read cache serves byte-identical hits and canonicalizes /api/catalog query keys', async () => {
  const env = await createIsolatedServerEnv();
  try {
    const cache = env.server._hotReadCache;
    cache.clear();

    const routes = [
      { path: '/api/catalog-meta', headers: {} },
      { path: '/api/brands', headers: {} },
      { path: '/api/accords', headers: {} },
      { path: '/api/config', headers: {} },
      { path: '/api/catalog?limit=16', headers: {} },
      { path: '/api/products', headers: { Authorization: `Bearer ${env.tokens.admin}` } }
    ];

    for (const r of routes) {
      const before = cache.getStats();
      const r1 = await request(env.port, 'GET', r.path, { headers: { ...r.headers, 'Accept-Encoding': 'identity' } });
      const mid = cache.getStats();
      const r2 = await request(env.port, 'GET', r.path, { headers: { ...r.headers, 'Accept-Encoding': 'identity' } });
      const after = cache.getStats();

      assert.equal(r1.status, 200, `${r.path} first call should be 200`);
      assert.equal(r2.status, 200, `${r.path} second call should be 200`);
      assert.equal(r1.headers['cache-control'], 'no-store', `${r.path} must keep Cache-Control: no-store`);
      assert.equal(r1.headers['vary'], 'Accept-Encoding', `${r.path} must set Vary: Accept-Encoding`);
      assert.ok(r1.headers['etag'], `${r.path} must emit ETag`);
      assert.equal(r1.headers['etag'], r2.headers['etag'], `${r.path} ETag must match across hit`);
      assert.ok(r1.rawBuf.equals(r2.rawBuf), `${r.path} cache hit must be byte-identical`);
      assert.equal(mid.misses, before.misses + 1, `${r.path} first call must miss`);
      assert.equal(after.hits, mid.hits + 1, `${r.path} second call must hit`);
    }

    // Canonical query order shares a single cache entry
    const c1 = await request(env.port, 'GET', '/api/catalog?limit=8&range=curated', { headers: { 'Accept-Encoding': 'identity' } });
    const afterC1 = cache.getStats();
    const c2 = await request(env.port, 'GET', '/api/catalog?range=curated&limit=8', { headers: { 'Accept-Encoding': 'identity' } });
    const afterC2 = cache.getStats();
    assert.ok(c1.rawBuf.equals(c2.rawBuf));
    assert.equal(afterC2.hits, afterC1.hits + 1, 'reordered query params must hit same cache entry');
  } finally {
    await env.cleanup();
  }
});

test('hot-read cache negotiates br/gzip/identity, respects q-values, skips <1024B, and returns 304 on If-None-Match', async () => {
  const env = await createIsolatedServerEnv();
  try {
    const cache = env.server._hotReadCache;
    cache.clear();

    // Unit checks for negotiateHotCacheEncoding & ifNoneMatchMatches
    assert.equal(cache.negotiateHotCacheEncoding(''), 'identity');
    assert.equal(cache.negotiateHotCacheEncoding('gzip, deflate, br'), 'br');
    assert.equal(cache.negotiateHotCacheEncoding('gzip;q=1.0, br;q=0.5'), 'gzip');
    assert.equal(cache.negotiateHotCacheEncoding('br;q=0, gzip;q=0.8'), 'gzip');
    assert.equal(cache.negotiateHotCacheEncoding('br;q=0, gzip;q=0'), 'identity');
    assert.equal(cache.ifNoneMatchMatches('W/"10-abc"', 'W/"10-abc"'), true);
    assert.equal(cache.ifNoneMatchMatches('"10-abc"', 'W/"10-abc"'), true);
    assert.equal(cache.ifNoneMatchMatches('W/"99-zzz", W/"10-abc"', 'W/"10-abc"'), true);
    assert.equal(cache.ifNoneMatchMatches('*', 'W/"10-abc"'), true);
    assert.equal(cache.ifNoneMatchMatches('W/"99-zzz"', 'W/"10-abc"'), false);

    // Raw identity fetch
    const rawRes = await request(env.port, 'GET', '/api/catalog-meta', { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(rawRes.status, 200);
    assert.equal(rawRes.headers['content-encoding'], undefined);
    assert.ok(rawRes.rawBuf.length >= 1024);

    // Brotli fetch
    const brRes = await request(env.port, 'GET', '/api/catalog-meta', { headers: { 'Accept-Encoding': 'br, gzip' } });
    assert.equal(brRes.status, 200);
    assert.equal(brRes.headers['content-encoding'], 'br');
    assert.equal(brRes.headers['vary'], 'Accept-Encoding');
    assert.ok(brRes.rawBuf.length < rawRes.rawBuf.length, 'brotli payload must be smaller than raw JSON');
    assert.ok(decodeBody(brRes).equals(rawRes.rawBuf), 'brotli payload must decompress byte-identically');

    // Gzip fetch (q-value preference)
    const gzRes = await request(env.port, 'GET', '/api/catalog-meta', { headers: { 'Accept-Encoding': 'br;q=0.3, gzip;q=0.9' } });
    assert.equal(gzRes.status, 200);
    assert.equal(gzRes.headers['content-encoding'], 'gzip');
    assert.ok(gzRes.rawBuf.length < rawRes.rawBuf.length, 'gzip payload must be smaller than raw JSON');
    assert.ok(decodeBody(gzRes).equals(rawRes.rawBuf), 'gzip payload must decompress byte-identically');

    // Explicit exclusion falls back to identity
    const exRes = await request(env.port, 'GET', '/api/catalog-meta', { headers: { 'Accept-Encoding': 'br;q=0, gzip;q=0' } });
    assert.equal(exRes.status, 200);
    assert.equal(exRes.headers['content-encoding'], undefined);
    assert.ok(exRes.rawBuf.equals(rawRes.rawBuf));

    // Conditional If-None-Match returns 304 Not Modified with Cache-Control: no-store
    const notMod = await request(env.port, 'GET', '/api/catalog-meta', {
      headers: { 'Accept-Encoding': 'br, gzip', 'If-None-Match': rawRes.headers['etag'] }
    });
    assert.equal(notMod.status, 304);
    assert.equal(notMod.headers['etag'], rawRes.headers['etag']);
    assert.equal(notMod.headers['cache-control'], 'no-store');
    assert.equal(notMod.headers['vary'], 'Accept-Encoding');
    assert.equal(notMod.rawBuf.length, 0);

    // Small payload (< 1024 B) stays uncompressed even when client accepts br
    const cfgRes = await request(env.port, 'GET', '/api/config', { headers: { 'Accept-Encoding': 'br, gzip' } });
    assert.equal(cfgRes.status, 200);
    assert.ok(cfgRes.rawBuf.length < 1024);
    assert.equal(cfgRes.headers['content-encoding'], undefined);
    assert.equal(cfgRes.headers['vary'], 'Accept-Encoding');
  } finally {
    await env.cleanup();
  }
});

test('auth guards run BEFORE cache lookup and admin vs worker entries are strictly isolated', async () => {
  const env = await createIsolatedServerEnv();
  try {
    const cache = env.server._hotReadCache;
    cache.clear();

    // Warm /api/products cache as admin
    const adminRes = await request(env.port, 'GET', '/api/products', {
      headers: { Authorization: `Bearer ${env.tokens.admin}`, 'Accept-Encoding': 'identity' }
    });
    assert.equal(adminRes.status, 200);
    const afterAdminWarm = cache.getStats();
    assert.ok(afterAdminWarm.keys.includes('GET:/api/products:admin:slim=0'));

    // Unauthenticated request gets 401 and does NOT touch cache hits
    const unauth = await request(env.port, 'GET', '/api/products');
    assert.equal(unauth.status, 401);
    assert.equal(cache.getStats().hits, afterAdminWarm.hits, '401 must bypass cache lookup');

    // Wrong role (customer) gets 403 and does NOT touch cache hits
    const cust = await request(env.port, 'GET', '/api/products', {
      headers: { Authorization: `Bearer ${env.tokens.customer}` }
    });
    assert.equal(cust.status, 403);
    assert.equal(cache.getStats().hits, afterAdminWarm.hits, '403 must bypass cache lookup');

    // Worker gets 200 and a separate cache key (no internal cost fields leaked)
    const workerRes = await request(env.port, 'GET', '/api/products', {
      headers: { Authorization: `Bearer ${env.tokens.worker}`, 'Accept-Encoding': 'identity' }
    });
    assert.equal(workerRes.status, 200);
    const afterWorker = cache.getStats();
    assert.ok(afterWorker.keys.includes('GET:/api/products:worker:slim=0'), 'worker must have isolated cache key');

    const workerBody = JSON.parse(workerRes.rawBuf.toString('utf8'));
    const hasInternalCost = workerBody.products.some(
      (p) => p.costs !== undefined || p.costStorePriceBdt !== undefined || p.costRegularPriceBdt !== undefined || p.costPerMlBdt !== undefined
    );
    assert.equal(hasInternalCost, false, 'worker cached /api/products must never leak admin cost fields');
  } finally {
    await env.cleanup();
  }
});

test('hot-read cache invalidates immediately on POST/PUT/DELETE mutations and ignores failed mutations', async () => {
  const env = await createIsolatedServerEnv();
  try {
    const cache = env.server._hotReadCache;
    cache.clear();
    const adminHeaders = { Authorization: `Bearer ${env.tokens.admin}`, 'Accept-Encoding': 'identity' };

    // Warm caches
    const prodWarm = await request(env.port, 'GET', '/api/products', { headers: adminHeaders });
    assert.equal(prodWarm.status, 200);
    const metaWarm = await request(env.port, 'GET', '/api/catalog-meta', { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(metaWarm.status, 200);
    const epochBeforeBad = cache.getStats().epoch;

    // Failed mutation (unauthenticated POST /api/products -> 401) must NOT bump epoch
    const badPost = await request(env.port, 'POST', '/api/products', {
      body: { id: 'BAD-1', name: 'Nope' }
    });
    assert.equal(badPost.status, 401);
    assert.equal(cache.getStats().epoch, epochBeforeBad, 'failed 401 mutation must not flush cache');

    // Failed validation mutation (400) must NOT bump epoch
    const badPost2 = await request(env.port, 'POST', '/api/products', {
      headers: adminHeaders,
      body: {}
    });
    assert.equal(badPost2.status, 400);
    assert.equal(cache.getStats().epoch, epochBeforeBad, 'failed 400 mutation must not flush cache');

    // Successful POST /api/products
    const sku = `CACHE-TEST-${Date.now()}`;
    const createRes = await request(env.port, 'POST', '/api/products', {
      headers: adminHeaders,
      body: {
        id: sku,
        sku,
        name: 'Cache Invalidation Oud V1',
        brand: 'Nefertum Atelier',
        range: 'atelier',
        sellPriceBdt: 4200,
        startingPrice: 1200,
        status: 'active'
      }
    });
    assert.equal(createRes.status, 201, `POST /api/products failed: ${createRes.rawBuf.toString()}`);
    assert.ok(cache.getStats().epoch > epochBeforeBad, 'POST 201 must bump epoch');

    const afterCreate = await request(env.port, 'GET', '/api/products', { headers: adminHeaders });
    assert.equal(afterCreate.status, 200);
    const createdItem = JSON.parse(afterCreate.rawBuf.toString('utf8')).products.find((p) => p.id === sku);
    assert.ok(createdItem, 'new product must appear immediately after POST');
    assert.equal(createdItem.name, 'Cache Invalidation Oud V1');

    // Successful PUT /api/products/:id
    const putRes = await request(env.port, 'PUT', `/api/products/${encodeURIComponent(sku)}`, {
      headers: adminHeaders,
      body: { name: 'Cache Invalidation Oud V2', sellPriceBdt: 4900 }
    });
    assert.equal(putRes.status, 200, `PUT /api/products/${sku} failed: ${putRes.rawBuf.toString()}`);

    const afterPut = await request(env.port, 'GET', '/api/products', { headers: adminHeaders });
    const updatedItem = JSON.parse(afterPut.rawBuf.toString('utf8')).products.find((p) => p.id === sku);
    assert.ok(updatedItem);
    assert.equal(updatedItem.name, 'Cache Invalidation Oud V2', 'updated product name must appear immediately after PUT');

    // Successful DELETE /api/products/:id (archives product)
    const delRes = await request(env.port, 'DELETE', `/api/products/${encodeURIComponent(sku)}`, {
      headers: adminHeaders
    });
    assert.equal(delRes.status, 200);

    const afterDel = await request(env.port, 'GET', '/api/products', { headers: adminHeaders });
    const archivedItem = JSON.parse(afterDel.rawBuf.toString('utf8')).products.find((p) => p.id === sku);
    assert.equal(archivedItem, undefined, 'archived product must disappear immediately after DELETE');
  } finally {
    await env.cleanup();
  }
});

test('hot-read cache invalidates immediately on external db.json atomic replacement and db.loadDb ref swap', async () => {
  const env = await createIsolatedServerEnv();
  try {
    const cache = env.server._hotReadCache;
    cache.clear();

    // 1. Warm /api/config
    const r1 = await request(env.port, 'GET', '/api/config', { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(r1.status, 200);
    const m1 = cache.getStats().misses;

    // Atomic external replace of temp data/db.json (new inode + mtime)
    const dbPath = path.join(env.tmpRoot, 'data', 'db.json');
    const tmpPath = dbPath + '.ext.tmp';
    const raw = fs.readFileSync(dbPath, 'utf8');
    fs.writeFileSync(tmpPath, raw, 'utf8');
    fs.renameSync(tmpPath, dbPath);

    const r2 = await request(env.port, 'GET', '/api/config', { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(r2.status, 200);
    assert.equal(cache.getStats().misses, m1 + 1, 'external db.json replace must immediately invalidate cache');

    // 2. db.loadDb ref replacement on ALREADY-WARMED /api/config
    const r2Warm = await request(env.port, 'GET', '/api/config', { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(r2Warm.status, 200);
    const origLoadDb = env.db.loadDb;
    const baseDb = origLoadDb();
    env.db.loadDb = () => ({
      ...baseDb,
      settings: { ...baseDb.settings, deliveryDhaka: 123 },
      products: [...(baseDb.products || [])],
      stock: { ...(baseDb.stock || {}) }
    });
    const m2 = cache.getStats().misses;
    const r3 = await request(env.port, 'GET', '/api/config', { headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(r3.status, 200);
    assert.equal(cache.getStats().misses, m2 + 1, 'db.loadDb ref swap must immediately invalidate warmed /api/config cache');
    env.db.loadDb = origLoadDb;
  } finally {
    await env.cleanup();
  }
});

test('hot-read cache enforces LRU entry cap (64) and total byte cap (16 MB) including compressed buffers', async () => {
  const env = await createIsolatedServerEnv();
  try {
    const cache = env.server._hotReadCache;
    cache.clear();

    // Fill 75 distinct catalog search queries
    for (let i = 0; i < 75; i++) {
      const res = await request(env.port, 'GET', `/api/catalog?limit=16&q=nomatchcache_${i}`, {
        headers: { 'Accept-Encoding': 'br, gzip' }
      });
      assert.equal(res.status, 200);
    }

    const stats = cache.getStats();
    assert.equal(stats.entries, cache.limits.maxEntries, `entries must cap at ${cache.limits.maxEntries}`);
    assert.ok(stats.evictions >= 11, `expected >= 11 evictions, got ${stats.evictions}`);
    assert.ok(stats.bytes <= cache.limits.maxBytes, `bytes (${stats.bytes}) must not exceed cap (${cache.limits.maxBytes})`);
    assert.equal(stats.keys.includes('GET:/api/catalog?limit=16&q=nomatchcache_0'), false, 'oldest LRU entry must be evicted');
    assert.equal(stats.keys.includes('GET:/api/catalog?limit=16&q=nomatchcache_74'), true, 'newest LRU entry must remain cached');

    // Verify large admin /api/products raw + br + gzip accounted within byte cap
    await request(env.port, 'GET', '/api/products', { headers: { Authorization: `Bearer ${env.tokens.admin}`, 'Accept-Encoding': 'br, gzip' } });
    await request(env.port, 'GET', '/api/products', { headers: { Authorization: `Bearer ${env.tokens.admin}`, 'Accept-Encoding': 'gzip' } });
    await request(env.port, 'GET', '/api/products', { headers: { Authorization: `Bearer ${env.tokens.worker}`, 'Accept-Encoding': 'br, gzip' } });
    await request(env.port, 'GET', '/api/products', { headers: { Authorization: `Bearer ${env.tokens.worker}`, 'Accept-Encoding': 'gzip' } });

    const finalStats = cache.getStats();
    assert.ok(finalStats.bytes <= cache.limits.maxBytes, `total cached bytes (${finalStats.bytes}) must remain <= 16 MB`);
    assert.ok(finalStats.entries <= cache.limits.maxEntries, `total cached entries (${finalStats.entries}) must remain <= 64`);
    assert.ok(finalStats.bytes > 0, 'cached byte counter must track stored buffers');
    // Confirm raw + br + gzip all accounted accurately for active entries
    assert.ok(finalStats.bytes > 3_000_000, 'bytes must include large /api/products raw + compressed buffers');
  } finally {
    await env.cleanup();
  }
});
