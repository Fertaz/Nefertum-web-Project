import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

function httpGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body,
          text: body.toString('utf8')
        });
      });
    });
    req.on('error', reject);
  });
}

function httpPostJson(url, payload, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const u = new URL(url);
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...headers
      }
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, headers: res.headers, body });
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function makeSandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-meta-test-'));
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  for (const f of ['db.js', 'server.js', 'index.html', 'admin.html']) {
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  fs.cpSync(path.join(ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'assets'), path.join(dir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data', 'db.json'), JSON.stringify({
    users: [],
    sessions: {},
    orders: [],
    chats: [],
    stock: {},
    products: [],
    coupons: [],
    reviews: [],
    newsletter: [],
    commissions: [],
    settings: {}
  }, null, 2));
  return dir;
}

describe('GET /api/chat/threads?metaOnly=1 & ETag/304', () => {
  let sandbox;
  let srvProc;
  let baseUrl;
  let adminToken;
  let workerToken;
  let customerToken;
  let customerId;

  before(async () => {
    sandbox = makeSandbox();
    const bootstrap = `
      const server = require(${JSON.stringify(path.join(sandbox, 'server.js'))});
      const db = require(${JSON.stringify(path.join(sandbox, 'db.js'))});
      const dbObj = db.loadDb();
      const admin = db.registerUser({ name: 'Meta Admin', email: 'meta-admin@test.local', password: 'TestPassword123!' });
      const worker = db.registerUser({ name: 'Meta Worker', email: 'meta-worker@test.local', password: 'TestPassword123!' });
      const customer = db.registerUser({ name: 'Meta Customer', email: 'meta-cust@test.local', password: 'TestPassword123!' });
      dbObj.users.find(u => u.id === admin.id).role = 'admin';
      dbObj.users.find(u => u.id === worker.id).role = 'worker';
      db.saveDb();
      const adminToken = db.createSession(dbObj.users.find(u => u.id === admin.id));
      const workerToken = db.createSession(dbObj.users.find(u => u.id === worker.id));
      const customerToken = db.createSession(dbObj.users.find(u => u.id === customer.id));
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        console.log(JSON.stringify({ port, adminToken, workerToken, customerToken, customerId: customer.id }));
      });
    `;
    srvProc = spawn(process.execPath, ['-e', bootstrap], {
      cwd: sandbox,
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const info = await new Promise((resolve, reject) => {
      let out = '', err = '';
      const timer = setTimeout(() => reject(new Error('Sandbox server timeout: ' + err)), 15000);
      srvProc.stdout.on('data', d => {
        out += d.toString();
        const line = out.split(/\r?\n/).find(l => l.startsWith('{'));
        if (line) {
          clearTimeout(timer);
          resolve(JSON.parse(line));
        }
      });
      srvProc.stderr.on('data', d => { err += d.toString(); });
      srvProc.once('exit', code => { clearTimeout(timer); reject(new Error(`Server exited ${code}: ${err}`)); });
    });
    baseUrl = `http://127.0.0.1:${info.port}`;
    adminToken = info.adminToken;
    workerToken = info.workerToken;
    customerToken = info.customerToken;
    customerId = info.customerId;
  });

  after(() => {
    if (srvProc) {
      try { srvProc.kill('SIGKILL'); } catch (_) {}
    }
    if (sandbox) {
      try { fs.rmSync(sandbox, { recursive: true, force: true }); } catch (_) {}
    }
  });

  it('enforces empty metaOnly contract, headers, and 304 on matching ETag', async () => {
    const defRes = await httpGet(`${baseUrl}/api/chat/threads`, { Authorization: `Bearer ${adminToken}` });
    assert.equal(defRes.status, 200);
    assert.equal(defRes.headers['cache-control'], 'no-store');
    assert.equal(defRes.headers.etag, undefined);
    assert.equal(defRes.text, JSON.stringify({ ok: true, threads: [] }));

    const metaRes = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, { Authorization: `Bearer ${adminToken}` });
    assert.equal(metaRes.status, 200);
    assert.equal(metaRes.headers['cache-control'], 'private, no-cache');
    assert.equal(metaRes.headers.vary, 'Authorization, Cookie');
    assert.match(metaRes.headers.etag || '', /^W\/"[^"]+"$/);
    assert.deepEqual(JSON.parse(metaRes.text), { ok: true, threads: [] });

    const notMod = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      Authorization: `Bearer ${adminToken}`,
      'If-None-Match': metaRes.headers.etag
    });
    assert.equal(notMod.status, 304);
    assert.equal(notMod.body.length, 0);
    assert.equal(notMod.headers.etag, metaRes.headers.etag);
    assert.equal(notMod.headers['cache-control'], 'private, no-cache');
  });

  it('enforces auth/role BEFORE evaluating If-None-Match / returning 304', async () => {
    const metaRes = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, { Authorization: `Bearer ${adminToken}` });
    assert.equal(metaRes.status, 200);
    const etag = metaRes.headers.etag;
    assert.ok(etag);

    const unauth = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      'If-None-Match': etag
    });
    assert.equal(unauth.status, 401);

    const unauthWildcard = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      'If-None-Match': '*'
    });
    assert.equal(unauthWildcard.status, 401);

    const cust = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      Authorization: `Bearer ${customerToken}`,
      'If-None-Match': etag
    });
    assert.equal(cust.status, 403);

    const custWildcard = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      Authorization: `Bearer ${customerToken}`,
      'If-None-Match': '*'
    });
    assert.equal(custWildcard.status, 403);
  });

  it('returns accurate schema and updates ETag/signature on new message and staff reply', async () => {
    const emptyMeta = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, { Authorization: `Bearer ${adminToken}` });
    const etag0 = emptyMeta.headers.etag;

    // Customer sends message #1
    const msg1 = await httpPostJson(
      `${baseUrl}/api/chat`,
      { message: 'Hello Nefertum concierge!' },
      { Authorization: `Bearer ${customerToken}`, Origin: baseUrl }
    );
    assert.equal(msg1.status, 201);

    // Default endpoint stays byte-compatible with full payload
    const defRes = await httpGet(`${baseUrl}/api/chat/threads`, { Authorization: `Bearer ${adminToken}` });
    assert.equal(defRes.status, 200);
    assert.equal(defRes.headers['cache-control'], 'no-store');
    assert.equal(defRes.headers.etag, undefined);
    const defData = JSON.parse(defRes.text);
    assert.equal(defData.ok, true);
    assert.equal(defData.threads.length, 1);
    assert.equal(defData.threads[0].customerId, customerId);
    assert.equal(defData.threads[0].messages.length, 1);
    assert.equal(defData.threads[0].unreadCount, 1);

    // Stale ETag MUST return 200 with updated metadata
    const meta1 = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      Authorization: `Bearer ${adminToken}`,
      'If-None-Match': etag0
    });
    assert.equal(meta1.status, 200);
    const etag1 = meta1.headers.etag;
    assert.notEqual(etag1, etag0);
    const meta1Data = JSON.parse(meta1.text);
    assert.deepEqual(Object.keys(meta1Data.threads[0]).sort(), ['customerId', 'latestTimestamp', 'messageCount', 'unreadCount']);
    assert.equal(meta1Data.threads[0].customerId, customerId);
    assert.equal(meta1Data.threads[0].unreadCount, 1);
    assert.equal(meta1Data.threads[0].messageCount, 1);
    assert.equal(meta1Data.threads[0].latestTimestamp, defData.threads[0].latestTimestamp);

    // Matching ETag (exact, strong-stripped, and comma-separated) returns 304 with 0 B
    const strongTag = etag1.slice(2);
    for (const inm of [etag1, strongTag, `W/"other", ${etag1}`]) {
      const r304 = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
        Authorization: `Bearer ${adminToken}`,
        'If-None-Match': inm
      });
      assert.equal(r304.status, 304, `Expected 304 for If-None-Match: ${inm}`);
      assert.equal(r304.body.length, 0);
    }

    // Worker ETag is domain-separated from Admin ETag
    const workerMeta = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      Authorization: `Bearer ${workerToken}`,
      'If-None-Match': etag1
    });
    assert.equal(workerMeta.status, 200);
    assert.notEqual(workerMeta.headers.etag, etag1);

    // Staff reply resets unreadCount to 0 and increments messageCount to 2
    const reply = await httpPostJson(
      `${baseUrl}/api/chat`,
      { customerId, message: 'We are delighted to assist you.' },
      { Authorization: `Bearer ${workerToken}`, Origin: baseUrl }
    );
    assert.equal(reply.status, 201);

    const meta2 = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      Authorization: `Bearer ${adminToken}`,
      'If-None-Match': etag1
    });
    assert.equal(meta2.status, 200);
    assert.notEqual(meta2.headers.etag, etag1);
    const meta2Data = JSON.parse(meta2.text);
    assert.equal(meta2Data.threads[0].unreadCount, 0);
    assert.equal(meta2Data.threads[0].messageCount, 2);

    // Confirm query flag without truthy value (metaOnly=0) stays full byte-identical
    const metaOff = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=0`, { Authorization: `Bearer ${adminToken}` });
    assert.equal(metaOff.status, 200);
    assert.equal(metaOff.headers['cache-control'], 'no-store');
    assert.equal(metaOff.headers.etag, undefined);
    assert.equal(JSON.parse(metaOff.text).threads[0].messages.length, 2);
  });

  it('returns 200 on stale/unknown ETag value', async () => {
    const res = await httpGet(`${baseUrl}/api/chat/threads?metaOnly=1`, {
      Authorization: `Bearer ${adminToken}`,
      'If-None-Match': 'W/"stale-tag-does-not-match"'
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.length > 0);
  });
});
