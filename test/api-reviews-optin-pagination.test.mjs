import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const WORKTREE = process.cwd();

function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function createSandbox(extraReviewsCount = 30) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nefertum-rev-optin-'));
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  for (const f of ['server.js', 'db.js', 'admin.html', 'index.html', 'package.json']) {
    fs.copyFileSync(path.join(WORKTREE, f), path.join(dir, f));
  }
  copyDir(path.join(WORKTREE, 'assets'), path.join(dir, 'assets'));
  copyDir(path.join(WORKTREE, 'src'), path.join(dir, 'src'));

  const baseDb = JSON.parse(fs.readFileSync(path.join(WORKTREE, 'data', 'db.json'), 'utf8'));
  const reviews = [...(baseDb.reviews || [])];
  const baseMs = Date.parse('2026-06-01T12:00:00.000Z');
  for (let i = 0; i < extraReviewsCount; i++) {
    reviews.push({
      id: `rev_optin_${String(i).padStart(3, '0')}`,
      productId: 'A1',
      userId: `usr_secret_${i}`,
      authorName: `Patron ${i}`,
      customerName: `Patron ${i}`,
      city: 'Dhaka',
      format: '10ml Travel Decant',
      formatPurchased: '10ml Travel Decant',
      rating: (i % 5) + 1,
      title: `Review Title ${i}`,
      comment: `Detailed fragrance impression #${i} for pagination testing.`,
      body: `Detailed fragrance impression #${i} for pagination testing.`,
      verifiedPurchase: i % 2 === 0,
      createdAt: new Date(baseMs - i * 60000).toISOString()
    });
  }
  fs.writeFileSync(path.join(dir, 'data', 'db.json'), JSON.stringify({ ...baseDb, reviews, sessions: {} }));
  return dir;
}

function startServer(cwd) {
  return new Promise((resolve, reject) => {
    const code = `
      const server = require('./server.js');
      server.listen(0, '127.0.0.1', () => console.log('READY:' + server.address().port));
    `;
    const child = spawn(process.execPath, ['-e', code], {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT: '0', TRUST_PROXY: '1' }
    });
    let stderr = '';
    child.stderr.on('data', d => { stderr += d; });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`Server start timeout: ${stderr}`));
    }, 15000);
    child.stdout.on('data', d => {
      const m = d.toString().match(/READY:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ child, port: Number(m[1]) });
      }
    });
  });
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGKILL');
  await new Promise(r => child.once('exit', r));
}

function req(port, method, urlPath, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const opts = { hostname: '127.0.0.1', port, path: urlPath, method, headers: { ...headers } };
    let payload = null;
    if (body !== null) {
      payload = JSON.stringify(body);
      opts.headers['Content-Type'] = 'application/json';
      opts.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const r = http.request(opts, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}

test('reviews API opt-in pagination and summaryOnly preserve default contract', async t => {
  const sandbox = createSandbox(30);
  const { child, port } = await startServer(sandbox);
  t.after(async () => {
    await stopServer(child);
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  // 1. Default GET /api/reviews/A1 is unchanged: no pagination/summaryOnly keys, full list, no userId
  const defGet = await req(port, 'GET', '/api/reviews/A1');
  assert.equal(defGet.status, 200);
  assert.equal(defGet.json.ok, true);
  assert.equal(defGet.json.pagination, undefined);
  assert.equal(defGet.json.summaryOnly, undefined);
  assert.equal(defGet.json.summary, undefined);
  const totalCount = defGet.json.totalReviews;
  assert.ok(totalCount >= 30);
  assert.equal(defGet.json.reviews.length, totalCount);
  assert.ok(defGet.json.reviews.every(r => r.userId === undefined));

  // Explicit falsy summaryOnly=0 without pagination returns exact byte-identical body
  const falsySummary = await req(port, 'GET', '/api/reviews/A1?summaryOnly=0');
  assert.equal(falsySummary.status, 200);
  assert.equal(falsySummary.text, defGet.text);

  // 2. Opt-in ?limit=5&offset=0 and offset paging reconstruct the exact full list
  const collectedIds = [];
  let offset = 0;
  let pages = 0;
  while (true) {
    const pageRes = await req(port, 'GET', `/api/reviews/A1?limit=7&offset=${offset}`);
    assert.equal(pageRes.status, 200);
    assert.equal(pageRes.json.ok, true);
    assert.equal(pageRes.json.totalReviews, totalCount);
    assert.equal(pageRes.json.averageRating, defGet.json.averageRating);
    assert.deepEqual(pageRes.json.ratingBreakdown, defGet.json.ratingBreakdown);
    assert.equal(pageRes.json.pagination.limit, 7);
    assert.equal(pageRes.json.pagination.offset, offset);
    assert.equal(pageRes.json.pagination.total, totalCount);
    assert.equal(pageRes.json.pagination.totalPages, Math.ceil(totalCount / 7));
    assert.ok(pageRes.json.reviews.every(r => r.userId === undefined));
    collectedIds.push(...pageRes.json.reviews.map(r => r.id));
    pages++;
    if (!pageRes.json.pagination.hasMore) break;
    offset += pageRes.json.reviews.length;
    assert.ok(pages < 20, 'Pagination loop must terminate');
  }
  assert.deepEqual(collectedIds, defGet.json.reviews.map(r => r.id));

  // 3. Opt-in ?page=2&limit=5 matches offset=5
  const byPage = await req(port, 'GET', '/api/reviews/A1?page=2&limit=5');
  const byOffset = await req(port, 'GET', '/api/reviews/A1?limit=5&offset=5');
  assert.equal(byPage.status, 200);
  assert.deepEqual(byPage.json.reviews, byOffset.json.reviews);
  assert.deepEqual(byPage.json.pagination, byOffset.json.pagination);
  assert.equal(byPage.json.pagination.page, 2);

  // 4. Clamping & invalid parameter fallbacks
  const clampedLow = await req(port, 'GET', '/api/reviews/A1?limit=0&offset=-10');
  assert.equal(clampedLow.status, 200);
  assert.equal(clampedLow.json.pagination.limit, 1);
  assert.equal(clampedLow.json.pagination.offset, 0);
  assert.equal(clampedLow.json.reviews.length, 1);
  assert.equal(clampedLow.json.pagination.hasMore, true);

  const clampedHigh = await req(port, 'GET', '/api/reviews/A1?limit=99999&offset=0');
  assert.equal(clampedHigh.status, 200);
  assert.equal(clampedHigh.json.pagination.limit, 200);

  const emptyParams = await req(port, 'GET', '/api/reviews/A1?limit=&offset=');
  assert.equal(emptyParams.status, 200);
  assert.equal(emptyParams.json.pagination.limit, 50);
  assert.equal(emptyParams.json.pagination.offset, 0);

  const badParams = await req(port, 'GET', '/api/reviews/A1?limit=abc&page=NaN');
  assert.equal(badParams.status, 200);
  assert.equal(badParams.json.pagination.limit, 50);
  assert.equal(badParams.json.pagination.page, 1);
  assert.equal(badParams.json.pagination.offset, 0);

  const beyondEnd = await req(port, 'GET', '/api/reviews/A1?limit=5&offset=9999');
  assert.equal(beyondEnd.status, 200);
  assert.deepEqual(beyondEnd.json.reviews, []);
  assert.equal(beyondEnd.json.pagination.total, totalCount);
  assert.equal(beyondEnd.json.pagination.hasMore, false);

  // 5. GET ?summaryOnly=1 returns full histogram/average with empty reviews array
  const sumGet = await req(port, 'GET', '/api/reviews/A1?summaryOnly=1');
  assert.equal(sumGet.status, 200);
  assert.equal(sumGet.json.ok, true);
  assert.equal(sumGet.json.summaryOnly, true);
  assert.deepEqual(sumGet.json.reviews, []);
  assert.equal(sumGet.json.productId, defGet.json.productId);
  assert.equal(sumGet.json.averageRating, defGet.json.averageRating);
  assert.equal(sumGet.json.totalReviews, totalCount);
  assert.equal(sumGet.json.totalCount, totalCount);
  assert.deepEqual(sumGet.json.ratingBreakdown, defGet.json.ratingBreakdown);
  assert.deepEqual(sumGet.json.distribution, defGet.json.distribution);

  // Also test summaryOnly=true
  const sumGetTrue = await req(port, 'GET', '/api/reviews/A1?summaryOnly=true');
  assert.equal(sumGetTrue.status, 200);
  assert.equal(sumGetTrue.text, sumGet.text);

  // 6. POST /api/reviews default remains unchanged
  const postDefault = await req(port, 'POST', '/api/reviews', {
    headers: { 'X-Forwarded-For': '10.9.0.1' },
    body: {
      productId: 'A1',
      authorName: 'Default Poster',
      rating: 5,
      title: 'Full response check',
      comment: 'Verifying default POST returns full summary.reviews.'
    }
  });
  assert.equal(postDefault.status, 201);
  assert.equal(postDefault.json.ok, true);
  assert.equal(postDefault.json.review.userId, undefined);
  assert.equal(postDefault.json.summary.pagination, undefined);
  assert.equal(postDefault.json.summary.summaryOnly, undefined);
  assert.equal(postDefault.json.summary.totalReviews, totalCount + 1);
  assert.equal(postDefault.json.summary.reviews.length, totalCount + 1);

  // 7. POST /api/reviews?summaryOnly=1 strips summary.reviews while keeping review + stats
  const postSummary = await req(port, 'POST', '/api/reviews?summaryOnly=1', {
    headers: { 'X-Forwarded-For': '10.9.0.2' },
    body: {
      productId: 'A1',
      authorName: 'Summary Poster',
      rating: 4,
      title: 'Summary response check',
      comment: 'Verifying summaryOnly POST omits summary.reviews.'
    }
  });
  assert.equal(postSummary.status, 201);
  assert.equal(postSummary.json.ok, true);
  assert.equal(postSummary.json.review.userId, undefined);
  assert.equal(postSummary.json.review.rating, 4);
  assert.equal(postSummary.json.summary.summaryOnly, true);
  assert.deepEqual(postSummary.json.summary.reviews, []);
  assert.equal(postSummary.json.summary.totalReviews, totalCount + 2);
  assert.equal(postSummary.json.summary.totalCount, totalCount + 2);
  assert.equal(typeof postSummary.json.summary.averageRating, 'number');

  // 8. POST /api/reviews?limit=3 returns only 3 reviews including the newly created review first
  const postLimited = await req(port, 'POST', '/api/reviews?limit=3', {
    headers: { 'X-Forwarded-For': '10.9.0.3' },
    body: {
      productId: 'A1',
      authorName: 'Limited Poster',
      rating: 5,
      title: 'Limited response check',
      comment: 'Verifying limit POST returns first page of summary.reviews.'
    }
  });
  assert.equal(postLimited.status, 201);
  assert.equal(postLimited.json.ok, true);
  assert.equal(postLimited.json.review.userId, undefined);
  assert.equal(postLimited.json.summary.reviews.length, 3);
  assert.equal(postLimited.json.summary.reviews[0].id, postLimited.json.review.id);
  assert.equal(postLimited.json.summary.pagination.limit, 3);
  assert.equal(postLimited.json.summary.pagination.offset, 0);
  assert.equal(postLimited.json.summary.pagination.total, totalCount + 3);
  assert.equal(postLimited.json.summary.pagination.hasMore, true);

  // 9. Validation still rejects invalid SKU even with opt-in params
  const invalidSku = await req(port, 'POST', '/api/reviews?summaryOnly=1', {
    headers: { 'X-Forwarded-For': '10.9.0.4' },
    body: {
      productId: 'NOPE-999',
      authorName: 'Invalid Poster',
      rating: 5,
      comment: 'Should fail validation.'
    }
  });
  assert.equal(invalidSku.status, 400);
});
