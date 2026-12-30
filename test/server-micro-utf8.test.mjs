import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const server = require('../server.js');
const {
  getValidatedHost,
  getConfiguredAllowedHosts,
  isAllowedHost,
  isAllowedOriginHeader,
  isCrossOriginMutationRejected,
  parseCookies,
  readBody,
  formatBdt,
  VALIDATED_HOST_CACHE_MAX
} = server.__testHelpers;

function makeReqFromChunks(chunks) {
  const req = new EventEmitter();
  let destroyed = false;
  req.destroy = () => {
    destroyed = true;
  };
  req.isDestroyed = () => destroyed;
  queueMicrotask(() => {
    for (const c of chunks) {
      req.emit('data', c);
    }
    req.emit('end');
  });
  return req;
}

function referenceParseCookies(rc) {
  const list = {};
  if (rc) {
    rc.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      const key = parts.shift().trim();
      try {
        list[key] = decodeURIComponent(parts.join('='));
      } catch (_) {
        list[key] = parts.join('=');
      }
    });
  }
  return list;
}

function withEnvSnapshot(fn) {
  const keys = ['ALLOWED_HOSTS', 'PUBLIC_HOST', 'HOST', 'ALLOWED_ORIGINS', 'TRUST_PROXY'];
  const snapshot = {};
  for (const k of keys) snapshot[k] = process.env[k];
  const restore = () => {
    for (const k of keys) {
      if (snapshot[k] === undefined) delete process.env[k];
      else process.env[k] = snapshot[k];
    }
  };
  try {
    const res = fn();
    if (res && typeof res.finally === 'function') {
      return res.finally(restore);
    }
    restore();
    return res;
  } catch (err) {
    restore();
    throw err;
  }
}

test('readBody preserves split 3-byte Taka symbol (৳), Bengali text, and 4-byte emoji across chunk boundaries', async () => {
  const payload = {
    price: '৳2,500',
    label: 'Attar Al Kaba — ৳12,500 বাংলা',
    emoji: '🧴✨'
  };
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  const takaIdx = buf.indexOf(Buffer.from('৳', 'utf8'));
  const emojiIdx = buf.indexOf(Buffer.from('🧴', 'utf8'));
  assert.ok(takaIdx >= 0);
  assert.ok(emojiIdx > takaIdx);

  // Split right inside E0 | A7 | B3 AND inside the 4-byte emoji F0 | 9F | A7 | B4
  const splitVariants = [
    [buf.subarray(0, takaIdx + 1), buf.subarray(takaIdx + 1)],
    [buf.subarray(0, takaIdx + 2), buf.subarray(takaIdx + 2)],
    [buf.subarray(0, takaIdx + 1), buf.subarray(takaIdx + 1, takaIdx + 2), buf.subarray(takaIdx + 2)],
    [
      buf.subarray(0, emojiIdx + 1),
      buf.subarray(emojiIdx + 1, emojiIdx + 2),
      buf.subarray(emojiIdx + 2, emojiIdx + 3),
      buf.subarray(emojiIdx + 3)
    ],
    // Every single byte as its own chunk
    Array.from(buf, b => Buffer.from([b]))
  ];

  for (const chunks of splitVariants) {
    const parsed = await readBody(makeReqFromChunks(chunks));
    assert.deepEqual(parsed, payload);
  }
});

test('readBody preserves split 3-byte Taka symbol over a real HTTP TCP connection', async () => {
  const payload = { note: 'Gift wrap tag: ৳3,900', item: 'NEX-001' };
  const fullBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  const takaPos = fullBuf.indexOf(Buffer.from('৳', 'utf8'));
  assert.ok(takaPos >= 0);

  const testServer = http.createServer(async (req, res) => {
    try {
      const body = await readBody(req);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, body }));
    } catch (err) {
      res.writeHead(err.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  });

  await new Promise(resolve => testServer.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = testServer.address();
    const resText = await new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1',
        port,
        path: '/split-utf8',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': fullBuf.length
        }
      }, res => {
        const bufs = [];
        res.on('data', c => bufs.push(c));
        res.on('end', () => resolve(Buffer.concat(bufs).toString('utf8')));
      });
      req.on('error', reject);
      req.write(fullBuf.subarray(0, takaPos + 1));
      setTimeout(() => {
        req.write(fullBuf.subarray(takaPos + 1, takaPos + 2));
        setTimeout(() => {
          req.write(fullBuf.subarray(takaPos + 2));
          req.end();
        }, 10);
      }, 10);
    });
    const resJson = JSON.parse(resText);
    assert.equal(resJson.ok, true);
    assert.deepEqual(resJson.body, payload);
  } finally {
    await new Promise(resolve => testServer.close(resolve));
  }
});

test('readBody enforces 2 MB UTF-8 byte limit (413) and preserves payload contracts', async () => {
  // 700,000 x 3-byte '৳' = 2,100,000 bytes (only ~700k UTF-16 code units!)
  const multiByteOver2Mb = Buffer.from(`{"s":"${'৳'.repeat(700000)}"}`, 'utf8');
  assert.ok(multiByteOver2Mb.length > 2e6);
  const mbChunks = [];
  for (let i = 0; i < multiByteOver2Mb.length; i += 65536) {
    mbChunks.push(multiByteOver2Mb.subarray(i, Math.min(i + 65536, multiByteOver2Mb.length)));
  }
  const req1 = makeReqFromChunks(mbChunks);
  await assert.rejects(() => readBody(req1), err => err.statusCode === 413 && err.message === 'Payload too large');
  assert.equal(req1.isDestroyed(), true);

  // String chunks (simulating setEncoding('utf8')) are also measured in bytes
  const strOver2Mb = `{"s":"${'৳'.repeat(700000)}"}`;
  const reqStr = makeReqFromChunks([strOver2Mb]);
  await assert.rejects(() => readBody(reqStr), err => err.statusCode === 413);

  // Empty body resolves to {}
  assert.deepEqual(await readBody(makeReqFromChunks([])), {});

  // allowString option
  assert.equal(await readBody(makeReqFromChunks([Buffer.from('"hello ৳"')]), { allowString: true }), 'hello ৳');
  await assert.rejects(() => readBody(makeReqFromChunks([Buffer.from('"hello"')])), err => err.statusCode === 400);

  // Reserved prototype key rejection
  await assert.rejects(
    () => readBody(makeReqFromChunks([Buffer.from('{"__proto__":{"polluted":true}}')])),
    err => err.statusCode === 400
  );

  // Invalid JSON rejection
  await assert.rejects(() => readBody(makeReqFromChunks([Buffer.from('{bad')])), err => err.statusCode === 400);
});

test('getValidatedHost caches valid hosts with bounded size and never caches invalid hosts', () => {
  assert.deepEqual(getValidatedHost({ headers: {} }), { ok: true, host: 'localhost' });
  assert.deepEqual(getValidatedHost({ headers: { host: '   ' } }), { ok: true, host: 'localhost' });

  const first = getValidatedHost({ headers: { host: 'localhost:3000' } });
  const second = getValidatedHost({ headers: { host: 'localhost:3000' } });
  assert.deepEqual(first, { ok: true, host: 'localhost:3000' });
  assert.equal(first, second, 'valid host should be served from cache');
  assert.equal(Object.isFrozen(first), true);

  // Flood of invalid hosts must all fail and must NOT evict localhost:3000
  for (let i = 0; i < 500; i++) {
    const bad = getValidatedHost({ headers: { host: `evil-${i}.example/path?a=1` } });
    assert.equal(bad.ok, false);
    assert.equal(bad.error, 'Invalid Host header');
  }
  assert.equal(getValidatedHost({ headers: { host: 'localhost:3000' } }), first);

  // Additional header injection rejections
  for (const badHost of ['user:pass@localhost', 'localhost#frag', 'localhost\r\nX-Injected: 1', '999.999.999.999:999999']) {
    assert.equal(getValidatedHost({ headers: { host: badHost } }).ok, false, badHost);
  }

  // Flood of > VALIDATED_HOST_CACHE_MAX distinct valid hosts evicts oldest entry
  const evictProbe = getValidatedHost({ headers: { host: 'evict-probe.example' } });
  for (let i = 0; i < VALIDATED_HOST_CACHE_MAX + 10; i++) {
    const res = getValidatedHost({ headers: { host: `valid-${i}.example` } });
    assert.equal(res.ok, true);
  }
  const afterEvict = getValidatedHost({ headers: { host: 'evict-probe.example' } });
  assert.deepEqual(afterEvict, evictProbe);
  assert.notEqual(afterEvict, evictProbe, 'cache must remain bounded and evict oldest entries');
});

test('parseCookies indexOf loop matches legacy split implementation across edge cases', () => {
  const cases = [
    undefined,
    '',
    'nefertum_session=abc123def456',
    'a=1; b=2; c=3',
    'token=a=b=c; b64=YWJj==; empty=; flag',
    'name=Attar%20Al%20Kaba; taka=%E0%A7%B32500',
    'bad=%ZZ; partial=%E0%A4%A; ok=yes',
    '  spaced = value  ; ; trailing=1;',
    'dup=first; other=x; dup=second',
    ';;;'
  ];

  for (const header of cases) {
    const req = { headers: header === undefined ? {} : { cookie: header } };
    assert.deepEqual(parseCookies(req), referenceParseCookies(header), `mismatch for cookie header: ${JSON.stringify(header)}`);
  }
});

test('allowed hosts & CORS origin cache invalidate dynamically on env changes without mutating cache', () => {
  withEnvSnapshot(() => {
    delete process.env.ALLOWED_HOSTS;
    delete process.env.PUBLIC_HOST;
    delete process.env.HOST;
    delete process.env.ALLOWED_ORIGINS;
    delete process.env.TRUST_PROXY;

    const baseSet = getConfiguredAllowedHosts();
    assert.equal(baseSet.has('localhost'), true);
    assert.equal(baseSet.has('10.20.30.40'), false);

    // Calling isAllowedHost with a socket localAddress must NOT mutate the cached Set
    assert.equal(
      isAllowedHost('10.20.30.40:3000', { socket: { localAddress: '10.20.30.40', localPort: 3000 } }),
      true
    );
    assert.equal(getConfiguredAllowedHosts().has('10.20.30.40'), false);

    // Default CORS checks
    const sameOriginReq = {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
      socket: { encrypted: false, localAddress: '127.0.0.1', localPort: 3000 }
    };
    const evilOriginReq = {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example' },
      socket: { encrypted: false, localAddress: '127.0.0.1', localPort: 3000 }
    };
    assert.equal(isCrossOriginMutationRejected(sameOriginReq), false);
    assert.equal(isCrossOriginMutationRejected(evilOriginReq), true);
    assert.equal(isCrossOriginMutationRejected({ method: 'GET', headers: { host: 'localhost:3000', origin: 'https://evil.example' } }), false);
    assert.equal(isCrossOriginMutationRejected({ method: 'POST', headers: { host: 'localhost:3000', 'sec-fetch-site': 'cross-site' } }), true);

    // Dynamically update ALLOWED_ORIGINS
    process.env.ALLOWED_ORIGINS = 'https://alpha.example';
    assert.equal(isAllowedOriginHeader('https://alpha.example', 'alpha.example'), true);
    assert.equal(isAllowedOriginHeader('https://beta.example', 'beta.example'), false);

    // Dynamically change ALLOWED_ORIGINS again (including bare host entry)
    process.env.ALLOWED_ORIGINS = 'https://beta.example, app.local:8080';
    assert.equal(isAllowedOriginHeader('https://alpha.example', 'alpha.example'), false);
    assert.equal(isAllowedOriginHeader('https://beta.example', 'beta.example'), true);
    assert.equal(isAllowedOriginHeader('http://app.local:8080', 'app.local:8080'), true);
    assert.equal(isAllowedOriginHeader('https://app.local:8080', 'app.local:8080'), false);

    // Dynamically update ALLOWED_HOSTS
    process.env.ALLOWED_HOSTS = 'shop.nefertum.test';
    assert.equal(getConfiguredAllowedHosts().has('shop.nefertum.test'), true);

    // Clearing env restores defaults immediately
    delete process.env.ALLOWED_ORIGINS;
    delete process.env.ALLOWED_HOSTS;
    assert.equal(getConfiguredAllowedHosts().has('shop.nefertum.test'), false);
    assert.equal(isAllowedOriginHeader('https://beta.example', 'beta.example'), false);
    assert.equal(isCrossOriginMutationRejected(sameOriginReq), false);
  });
});

test('formatBdt hoisted Intl.NumberFormat(en-BD) matches toLocaleString(en-BD)', () => {
  const samples = [0, -0, NaN, null, undefined, '', '2500', 999, 1234.4, 1234.6, -550, 125000, 12345678];
  for (const val of samples) {
    const expected = '৳' + Math.round(Number(val) || 0).toLocaleString('en-BD');
    assert.equal(formatBdt(val), expected, `formatBdt mismatch for ${String(val)}`);
  }
});
