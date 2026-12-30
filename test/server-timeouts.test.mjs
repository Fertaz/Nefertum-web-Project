import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const server = require('../server.js');

function countActiveTimers() {
  if (typeof process.getActiveResourcesInfo !== 'function') return null;
  return process.getActiveResourcesInfo().filter((r) => r === 'Timeout').length;
}

class MockReq extends EventEmitter {
  constructor() {
    super();
    this.complete = false;
    this.destroyed = false;
    this.paused = false;
  }
  pause() {
    this.paused = true;
  }
  destroy() {
    this.destroyed = true;
    this.emit('close');
  }
}

test('server configures strict Slowloris HTTP timeout constants', () => {
  assert.equal(server.headersTimeout, 10_000, 'headersTimeout must be 10_000 ms');
  assert.equal(server.requestTimeout, 30_000, 'requestTimeout must be 30_000 ms');
  assert.equal(server.keepAliveTimeout, 5_000, 'keepAliveTimeout must be 5_000 ms');
  assert.ok(
    server.headersTimeout < server.requestTimeout,
    'headersTimeout must be strictly less than requestTimeout'
  );
  assert.ok(
    server.connectionsCheckingInterval > 0 && server.connectionsCheckingInterval <= 5_000,
    `connectionsCheckingInterval must be <= 5_000 ms (got ${server.connectionsCheckingInterval})`
  );
  assert.equal(server.bodyTimeoutMs, 15_000, 'bodyTimeoutMs must default to 15_000 ms');
  assert.equal(typeof server.readBody, 'function', 'server.readBody must be exposed for testing');
});

test('readBody rejects slow-body trickle with 408 and cleans up timer', async () => {
  const beforeTimers = countActiveTimers();
  const req = new MockReq();
  const promise = server.readBody(req, { timeoutMs: 120 });

  const iv = setInterval(() => {
    if (!req.destroyed) req.emit('data', Buffer.from(' '));
  }, 35);

  try {
    await assert.rejects(
      promise,
      (err) => err && err.statusCode === 408 && /timeout/i.test(err.message)
    );
    assert.equal(req.destroyed, true, 'MockReq without res must be destroyed on timeout');
  } finally {
    clearInterval(iv);
  }

  const afterTimers = countActiveTimers();
  if (beforeTimers !== null && afterTimers !== null) {
    assert.ok(afterTimers <= beforeTimers, `Expected no leaked timers (${beforeTimers} -> ${afterTimers})`);
  }
});

test('readBody rejects stalled 0 B/s body with 408 and clears timer', async () => {
  const beforeTimers = countActiveTimers();
  const req = new MockReq();
  const promise = server.readBody(req, { timeoutMs: 90 });

  await assert.rejects(
    promise,
    (err) => err && err.statusCode === 408
  );
  assert.equal(req.destroyed, true);

  const afterTimers = countActiveTimers();
  if (beforeTimers !== null && afterTimers !== null) {
    assert.ok(afterTimers <= beforeTimers, `Expected no leaked timers (${beforeTimers} -> ${afterTimers})`);
  }
});

test('readBody clears timer on normal JSON, premature close, 413, and 400 errors', async () => {
  const beforeTimers = countActiveTimers();

  // Normal JSON object
  const okReq = new MockReq();
  const okPromise = server.readBody(okReq, { timeoutMs: 2_000 });
  okReq.emit('data', Buffer.from('{"hello":"world"}'));
  okReq.complete = true;
  okReq.emit('end');
  assert.deepEqual(await okPromise, { hello: 'world' });

  // allowString: true
  const strReq = new MockReq();
  const strPromise = server.readBody(strReq, { allowString: true, timeoutMs: 2_000 });
  strReq.emit('data', Buffer.from('"patron@nefertum.com.bd"'));
  strReq.complete = true;
  strReq.emit('end');
  assert.equal(await strPromise, 'patron@nefertum.com.bd');

  // Premature close before end
  const abortReq = new MockReq();
  const abortPromise = server.readBody(abortReq, { timeoutMs: 2_000 });
  abortReq.emit('close');
  await assert.rejects(abortPromise, (err) => err && err.statusCode === 400);

  // Oversized payload (413)
  const bigReq = new MockReq();
  const bigPromise = server.readBody(bigReq, { timeoutMs: 2_000 });
  bigReq.emit('data', Buffer.alloc(2_000_001, 0x61));
  await assert.rejects(bigPromise, (err) => err && err.statusCode === 413);
  assert.equal(bigReq.destroyed, true);

  // Reserved prototype key (400)
  const protoReq = new MockReq();
  const protoPromise = server.readBody(protoReq, { timeoutMs: 2_000 });
  protoReq.emit('data', Buffer.from('{"__proto__":{"polluted":true}}'));
  protoReq.complete = true;
  protoReq.emit('end');
  await assert.rejects(protoPromise, (err) => err && err.statusCode === 400);

  // Invalid JSON (400)
  const badReq = new MockReq();
  const badPromise = server.readBody(badReq, { timeoutMs: 2_000 });
  badReq.emit('data', Buffer.from('{not-json'));
  badReq.complete = true;
  badReq.emit('end');
  await assert.rejects(badPromise, (err) => err && err.statusCode === 400);

  const afterTimers = countActiveTimers();
  if (beforeTimers !== null && afterTimers !== null) {
    assert.ok(afterTimers <= beforeTimers, `Expected no leaked timers (${beforeTimers} -> ${afterTimers})`);
  }
});

test('live HTTP server cuts off slow-body and slow-header trickles with 408 and keeps normal requests fast', async () => {
  const saved = {
    headersTimeout: server.headersTimeout,
    requestTimeout: server.requestTimeout,
    keepAliveTimeout: server.keepAliveTimeout,
    connectionsCheckingInterval: server.connectionsCheckingInterval,
    bodyTimeoutMs: server.bodyTimeoutMs
  };

  server.headersTimeout = 250;
  server.requestTimeout = 1_000;
  server.connectionsCheckingInterval = 100;
  server.bodyTimeoutMs = 250;

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    // 1. Healthy GET /api/config
    const getStart = Date.now();
    const getRes = await new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, method: 'GET', path: '/api/config', headers: { Host: 'localhost' }, agent: false }, (res) => {
        res.resume();
        res.on('end', () => resolve({ statusCode: res.statusCode }));
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(getRes.statusCode, 200);
    assert.ok(Date.now() - getStart < 1_000, 'Healthy GET should respond fast');

    // 2. Healthy POST /api/orders with empty body (returns 400 validation, no DB write)
    const postStart = Date.now();
    const postRes = await new Promise((resolve, reject) => {
      const payload = '{}';
      const req = http.request({
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/api/orders',
        headers: {
          Host: 'localhost',
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        },
        agent: false
      }, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve({ statusCode: res.statusCode, body }));
      });
      req.on('error', reject);
      req.write(payload);
      req.end();
    });
    assert.equal(postRes.statusCode, 400);
    assert.ok(Date.now() - postStart < 1_000, 'Healthy POST should respond fast');

    // 3. Slow-body trickle -> 408 Request Timeout JSON + Connection: close
    const slowBody = await new Promise((resolve) => {
      const t0 = Date.now();
      let buf = '';
      const sock = net.connect(port, '127.0.0.1', () => {
        sock.write(
          'POST /api/orders HTTP/1.1\r\n' +
          'Host: localhost\r\n' +
          'Content-Type: application/json\r\n' +
          'Content-Length: 500\r\n' +
          '\r\n{'
        );
      });
      const iv = setInterval(() => {
        if (!sock.destroyed && sock.writable) sock.write(' ');
      }, 50);
      const kill = setTimeout(() => sock.destroy(), 2_000);
      sock.on('data', (c) => { buf += c.toString('utf8'); });
      sock.on('error', () => {});
      sock.on('close', () => {
        clearInterval(iv);
        clearTimeout(kill);
        resolve({ elapsedMs: Date.now() - t0, buf });
      });
    });
    assert.match(slowBody.buf, /^HTTP\/1\.1 408 Request Timeout\r\n/);
    assert.match(slowBody.buf, /Connection: close/i);
    assert.match(slowBody.buf, /"ok":false/);
    assert.ok(slowBody.elapsedMs < 1_500, `Slow body should time out promptly (got ${slowBody.elapsedMs}ms)`);

    // 4. Slow-header trickle -> 408 Request Timeout + socket closed
    const slowHeader = await new Promise((resolve) => {
      const t0 = Date.now();
      let buf = '';
      let n = 0;
      const sock = net.connect(port, '127.0.0.1', () => {
        sock.write('GET /api/config HTTP/1.1\r\nHost: localhost\r\n');
      });
      const iv = setInterval(() => {
        if (!sock.destroyed && sock.writable) sock.write(`X-Trickle-${n++}: 1\r\n`);
      }, 50);
      const kill = setTimeout(() => sock.destroy(), 2_000);
      sock.on('data', (c) => { buf += c.toString('utf8'); });
      sock.on('error', () => {});
      sock.on('close', () => {
        clearInterval(iv);
        clearTimeout(kill);
        resolve({ elapsedMs: Date.now() - t0, buf });
      });
    });
    assert.match(slowHeader.buf, /^HTTP\/1\.1 408 Request Timeout\r\n/);
    assert.ok(slowHeader.elapsedMs < 1_500, `Slow headers should time out promptly (got ${slowHeader.elapsedMs}ms)`);
  } finally {
    Object.assign(server, saved);
    await new Promise((resolve) => server.close(resolve));
  }
});
