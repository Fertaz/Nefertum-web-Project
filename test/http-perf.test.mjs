import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

function httpReq(port, method, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, method, path: urlPath, headers }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('HTTP compression, caching/304, stream cleanup & rate-limit bounds', () => {
  let server;
  let port;
  const origCreateReadStream = fs.createReadStream.bind(fs);
  let activeStreams = 0;
  let createdStreams = 0;

  before(async () => {
    fs.createReadStream = (...args) => {
      const s = origCreateReadStream(...args);
      createdStreams++;
      activeStreams++;
      let done = false;
      const onDone = () => {
        if (!done) {
          done = true;
          activeStreams--;
        }
      };
      s.once('close', onDone);
      return s;
    };
    server = require(path.join(ROOT, 'server.js'));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  after(async () => {
    fs.createReadStream = origCreateReadStream;
    if (server) {
      await new Promise(resolve => server.close(resolve));
    }
  });

  it('negotiates Brotli over Gzip, respects q=0/q-values, and skips < 1024 B assets', async () => {
    // br preferred over gzip when tied
    const brRes = await httpReq(port, 'GET', '/assets/publicCatalog.json', { 'Accept-Encoding': 'gzip, deflate, br' });
    assert.equal(brRes.status, 200);
    assert.equal(brRes.headers['content-encoding'], 'br');
    assert.match(String(brRes.headers['vary'] || ''), /accept-encoding/i);
    assert.equal(brRes.headers['cache-control'], 'no-cache');
    assert.ok(brRes.headers['etag']);
    assert.ok(brRes.headers['last-modified']);
    assert.equal(Number(brRes.headers['content-length']), brRes.body.length);
    const decodedBr = zlib.brotliDecompressSync(brRes.body);
    const expectedCatalogBytes = fs.statSync(path.join(ROOT, 'assets', 'publicCatalog.json')).size;
    assert.strictEqual(decodedBr.length, expectedCatalogBytes);
    assert.ok(brRes.body.length < decodedBr.length / 4, `Expected >4x br ratio on columnar publicCatalog.json, got ${decodedBr.length}/${brRes.body.length}`);
    assert.ok(brRes.body.length < 55_000, `Expected brotli-compressed columnar publicCatalog.json < 55 KB, got ${brRes.body.length} bytes`);

    // gzip fallback when br disabled
    const gzRes = await httpReq(port, 'GET', '/assets/publicCatalog.json', { 'Accept-Encoding': 'gzip;q=1.0, br;q=0' });
    assert.equal(gzRes.status, 200);
    assert.equal(gzRes.headers['content-encoding'], 'gzip');
    assert.equal(zlib.gunzipSync(gzRes.body).length, decodedBr.length);

    // higher q-value wins
    const qRes = await httpReq(port, 'GET', '/assets/explore.js', { 'Accept-Encoding': 'br;q=0.4, gzip;q=0.9' });
    assert.equal(qRes.status, 200);
    assert.equal(qRes.headers['content-encoding'], 'gzip');
    assert.ok(zlib.gunzipSync(qRes.body).length > 100_000);

    // q=0 for both -> identity
    const idRes = await httpReq(port, 'GET', '/assets/explore.js', { 'Accept-Encoding': 'br;q=0, gzip;q=0' });
    assert.equal(idRes.status, 200);
    assert.equal(idRes.headers['content-encoding'], undefined);
    assert.match(String(idRes.headers['vary'] || ''), /accept-encoding/i);

    // Small file (< 1024 B) is not compressed
    const favRes = await httpReq(port, 'GET', '/assets/favicon.svg', { 'Accept-Encoding': 'br, gzip' });
    assert.equal(favRes.status, 200);
    assert.equal(favRes.headers['content-encoding'], undefined);
    assert.equal(favRes.headers['cache-control'], 'public, max-age=3600');
  });

  it('compresses dynamic API JSON while preserving Cache-Control: no-store and handles HEAD', async () => {
    const apiRes = await httpReq(port, 'GET', '/api/catalog?limit=50', { 'Accept-Encoding': 'br, gzip' });
    assert.equal(apiRes.status, 200);
    assert.equal(apiRes.headers['cache-control'], 'no-store');
    assert.equal(apiRes.headers['content-encoding'], 'br');
    assert.match(String(apiRes.headers['vary'] || ''), /accept-encoding/i);
    const parsed = JSON.parse(zlib.brotliDecompressSync(apiRes.body).toString('utf8'));
    assert.equal(parsed.ok, true);
    assert.ok(Array.isArray(parsed.items) && parsed.items.length === 50);

    const headRes = await httpReq(port, 'HEAD', '/assets/explore.js', { 'Accept-Encoding': 'br, gzip' });
    assert.equal(headRes.status, 200);
    assert.equal(headRes.body.length, 0);
    assert.equal(headRes.headers['content-encoding'], 'br');
    assert.ok(Number(headRes.headers['content-length']) > 10_000);
  });

  it('returns 304 Not Modified for weak/multi/wildcard If-None-Match and If-Modified-Since, never on /admin', async () => {
    const r1 = await httpReq(port, 'GET', '/assets/editorial.js', { 'Accept-Encoding': 'br, gzip' });
    assert.equal(r1.status, 200);
    const etag = r1.headers['etag'];
    const strongEquivalent = etag.replace(/^W\//, '');
    const lastMod = r1.headers['last-modified'];
    assert.ok(etag && lastMod);

    // Exact weak ETag match
    const r304a = await httpReq(port, 'GET', '/assets/editorial.js', { 'If-None-Match': etag, 'Accept-Encoding': 'br, gzip' });
    assert.equal(r304a.status, 304);
    assert.equal(r304a.body.length, 0);
    assert.equal(r304a.headers['etag'], etag);
    assert.equal(r304a.headers['cache-control'], 'no-cache');
    assert.equal(r304a.headers['x-content-type-options'], 'nosniff');
    assert.match(String(r304a.headers['vary'] || ''), /accept-encoding/i);

    // Comma-separated list with strong tag form
    const r304b = await httpReq(port, 'GET', '/assets/editorial.js', { 'If-None-Match': `"other", ${strongEquivalent}` });
    assert.equal(r304b.status, 304);

    // If-None-Match mismatch takes precedence over matching If-Modified-Since (RFC 9110)
    const r200 = await httpReq(port, 'GET', '/assets/editorial.js', { 'If-None-Match': '"nope"', 'If-Modified-Since': lastMod });
    assert.equal(r200.status, 200);

    // If-Modified-Since without If-None-Match -> 304
    const r304c = await httpReq(port, 'GET', '/assets/editorial.js', { 'If-Modified-Since': lastMod });
    assert.equal(r304c.status, 304);

    // /admin must stay no-store with no ETag and never return 304
    const adminRes = await httpReq(port, 'GET', '/admin', { 'Accept-Encoding': 'br, gzip', 'If-None-Match': '*' });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.headers['cache-control'], 'no-store');
    assert.equal(adminRes.headers['etag'], undefined);
    assert.equal(adminRes.headers['x-robots-tag'], 'noindex, nofollow');
    assert.equal(adminRes.headers['content-encoding'], 'br');
  });

  it('destroys fs.ReadStream immediately on aborted TCP downloads', async () => {
    createdStreams = 0;
    activeStreams = 0;
    const targets = [
      '/assets/publicCatalog.json',
      '/assets/publicCatalog.json',
      '/src/assets/images/nefertum_atelier_wall_1795070135504.jpg',
      '/src/assets/images/nefertum_atelier_wall_1795070135504.jpg'
    ];
    for (const target of targets) {
      await new Promise((resolve) => {
        const socket = net.connect(port, '127.0.0.1', () => {
          socket.write(`GET ${target} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`);
        });
        let got = 0;
        socket.on('data', (chunk) => {
          got += chunk.length;
          if (got >= 512) {
            socket.resetAndDestroy ? socket.resetAndDestroy() : socket.destroy();
            resolve();
          }
        });
        socket.on('error', resolve);
        socket.on('close', resolve);
      });
    }
    await new Promise(r => setTimeout(r, 250));
    assert.equal(createdStreams, targets.length, 'Expected identity downloads to open ReadStreams');
    assert.equal(activeStreams, 0, `Expected 0 leaked ReadStreams after TCP resets, got ${activeStreams}`);
  });

  it('caps rateLimitBuckets at 10,000 entries and avoids O(N) sweep per request', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
    const start = src.indexOf('const RATE_LIMIT_WINDOW_MS');
    const end = src.indexOf('function escapeHtml');
    const snippet = src.slice(start, end) + '\nmodule.exports = { rateLimitBuckets, checkRateLimit, RATE_LIMIT_MAX_ENTRIES };';
    const mod = { exports: {} };
    vm.runInNewContext(snippet, { module: mod, exports: mod.exports, Map, WeakMap, Date, Math, console });
    const { rateLimitBuckets, checkRateLimit, RATE_LIMIT_MAX_ENTRIES } = mod.exports;

    const t0 = performance.now();
    for (let i = 0; i < 20000; i++) {
      checkRateLimit(rateLimitBuckets.loginIp, `10.0.${(i >> 8) & 255}.${i & 255}`, 5);
    }
    const elapsedMs = performance.now() - t0;
    assert.equal(rateLimitBuckets.loginIp.size, RATE_LIMIT_MAX_ENTRIES);
    assert.ok(elapsedMs < 1000, `Expected 20k distinct IP inserts in <1000ms, got ${elapsedMs.toFixed(1)}ms`);
  });
});
