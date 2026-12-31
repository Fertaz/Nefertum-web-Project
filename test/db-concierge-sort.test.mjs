import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Exact pre-optimization reference implementation for 100% parity verification
function referenceGetConciergeThreads(dbData, requestingRole) {
  if (!['worker', 'admin'].includes(requestingRole)) {
    throw new Error('Unauthorized: Staff access required');
  }

  const threadsMap = new Map();
  function ensureThread(custUser, fallbackId) {
    const cId = custUser ? custUser.id : fallbackId;
    if (!threadsMap.has(cId)) {
      const city = custUser?.addresses?.insideDhaka?.city || custUser?.addresses?.outsideDhaka?.city || 'Dhaka';
      threadsMap.set(cId, {
        customerId: cId,
        customerName: custUser?.name || 'Valued Patron',
        customerEmail: custUser?.email || '',
        customerCity: city,
        customerPhone: custUser?.phone || '',
        latestMessage: '',
        latestTimestamp: '',
        unreadCount: 0,
        messages: []
      });
    }
    return threadsMap.get(cId);
  }

  for (const c of dbData.chats) {
    let cId = c.customerId;
    if (!cId && c.orderId) {
      const order = dbData.orders.find(o => o.orderId === c.orderId || o.id === c.orderId);
      if (order && order.userId && order.userId !== 'guest') cId = order.userId;
    }
    if (!cId && c.senderRole === 'customer') {
      cId = c.userId || c.senderId;
    }
    if (!cId) continue;

    const user = dbData.users.find(u => u.id === cId);
    const thread = ensureThread(user, cId);
    thread.messages.push(c);
  }

  const result = [];
  for (const thread of threadsMap.values()) {
    if (thread.messages.length === 0) continue;
    thread.messages.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    const latest = thread.messages[thread.messages.length - 1];
    thread.latestMessage = latest.message;
    thread.latestTimestamp = latest.timestamp;

    let unread = 0;
    for (let i = thread.messages.length - 1; i >= 0; i--) {
      if (thread.messages[i].senderRole === 'customer') {
        unread++;
      } else {
        break;
      }
    }
    thread.unreadCount = unread;
    result.push(thread);
  }

  result.sort((a, b) => {
    if (!a.latestTimestamp && !b.latestTimestamp) return 0;
    if (!a.latestTimestamp) return 1;
    if (!b.latestTimestamp) return -1;
    return new Date(b.latestTimestamp) - new Date(a.latestTimestamp);
  });

  return result;
}

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirSync(s, d);
    else fs.copyFileSync(s, d);
  }
}

function withIsolatedDb(dbData, fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nefertum-concierge-test-'));
  const dbJsPath = path.join(tmpDir, 'db.js');
  try {
    fs.copyFileSync(path.join(REPO_ROOT, 'db.js'), dbJsPath);
    copyDirSync(path.join(REPO_ROOT, 'src'), path.join(tmpDir, 'src'));
    fs.mkdirSync(path.join(tmpDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'data', 'db.json'), JSON.stringify(dbData));
    const db = require(dbJsPath);
    return fn(db, db.loadDb());
  } finally {
    delete require.cache[require.resolve(dbJsPath)];
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function baseDb(overrides = {}) {
  return {
    users: [
      { id: 'usr_admin_1', name: 'Admin', email: 'admin@nefertum.test', role: 'admin', phone: '', addresses: {} },
      { id: 'usr_1', name: 'Nadia', email: 'nadia@test.com', role: 'customer', phone: '01711111111', addresses: { insideDhaka: { city: 'Dhaka' } } },
      { id: 'usr_2', name: 'Tariq', email: 'tariq@test.com', role: 'customer', phone: '01722222222', addresses: { outsideDhaka: { city: 'Chattogram' } } },
      { id: 'usr_3', name: 'Farah', email: 'farah@test.com', role: 'customer', phone: '', addresses: {} }
    ],
    orders: [
      { id: 'ord_1', orderId: 'NF-1001', userId: 'usr_1' },
      { id: 'ord_2', orderId: 'NF-1002', userId: 'usr_2' },
      { id: 'ord_guest', orderId: 'NF-GUEST', userId: 'guest' }
    ],
    chats: [],
    sessions: {},
    newsletter: [],
    commissions: [],
    products: [],
    coupons: [],
    reviews: [],
    stock: {},
    customerMeta: {},
    settings: {},
    ...overrides
  };
}

test('getConciergeThreads enforces staff authorization', () => {
  const data = baseDb();
  withIsolatedDb(data, (db) => {
    assert.throws(() => db.getConciergeThreads('customer'), /Unauthorized: Staff access required/);
    assert.throws(() => db.getConciergeThreads(''), /Unauthorized: Staff access required/);
    assert.throws(() => db.getConciergeThreads(undefined), /Unauthorized: Staff access required/);
    assert.deepEqual(db.getConciergeThreads('worker'), []);
    assert.deepEqual(db.getConciergeThreads('admin'), []);
  });
});

test('getConciergeThreads handles sorted append-only ISO-UTC chats identically', () => {
  const data = baseDb({
    chats: [
      { id: 'm1', customerId: 'usr_1', senderRole: 'customer', message: 'Hi 1', timestamp: '2026-01-01T10:00:00.000Z' },
      { id: 'm2', customerId: 'usr_1', senderRole: 'admin', message: 'Reply 1', timestamp: '2026-01-01T10:01:00.000Z' },
      { id: 'm3', customerId: 'usr_1', senderRole: 'customer', message: 'Follow up A', timestamp: '2026-01-01T10:02:00.000Z' },
      { id: 'm4', customerId: 'usr_1', senderRole: 'customer', message: 'Follow up B', timestamp: '2026-01-01T10:03:00.000Z' },
      { id: 'm5', customerId: 'usr_2', senderRole: 'customer', message: 'Hello 2', timestamp: '2026-01-01T11:00:00.000Z' },
      { id: 'm6', customerId: 'usr_2', senderRole: 'worker', message: 'Worker reply', timestamp: '2026-01-01T11:05:00.000Z' }
    ]
  });

  withIsolatedDb(data, (db, loaded) => {
    const actual = db.getConciergeThreads('admin');
    const expected = referenceGetConciergeThreads(loaded, 'admin');
    assert.deepEqual(actual, expected);
    assert.equal(actual[0].customerId, 'usr_2');
    assert.equal(actual[0].unreadCount, 0);
    assert.equal(actual[1].customerId, 'usr_1');
    assert.equal(actual[1].unreadCount, 2);
  });
});

test('getConciergeThreads matches reference sort on out-of-order ISO-UTC messages and threads', () => {
  const data = baseDb({
    chats: [
      { id: 'm3', customerId: 'usr_1', senderRole: 'customer', message: 'Later', timestamp: '2026-03-05T12:00:00.500Z' },
      { id: 'm1', customerId: 'usr_1', senderRole: 'customer', message: 'First', timestamp: '2026-03-05T12:00:00.001Z' },
      { id: 'm2', customerId: 'usr_1', senderRole: 'admin', message: 'Middle reply', timestamp: '2026-03-05T12:00:00.250Z' },
      { id: 'm4', customerId: 'usr_3', senderRole: 'customer', message: 'Newest thread', timestamp: '2026-04-01T00:00:00.000Z' },
      { id: 'm5', customerId: 'usr_2', senderRole: 'customer', message: 'Oldest thread', timestamp: '2025-12-31T23:59:59.999Z' }
    ]
  });

  withIsolatedDb(data, (db, loaded) => {
    const snapshot = loaded.chats.map(c => c.id);
    const actual = db.getConciergeThreads('worker');
    const expected = referenceGetConciergeThreads(loaded, 'worker');
    assert.deepEqual(actual, expected);
    assert.deepEqual(actual[0].messages.map(m => m.id), ['m4']);
    assert.deepEqual(actual[1].messages.map(m => m.id), ['m1', 'm2', 'm3']);
    assert.equal(actual[1].unreadCount, 1);
    assert.deepEqual(actual[2].messages.map(m => m.id), ['m5']);
    // Must not mutate underlying chats array order
    assert.deepEqual(loaded.chats.map(c => c.id), snapshot);
  });
});

test('getConciergeThreads matches reference sort on mixed offsets, non-ms ISO, and non-ISO timestamps', () => {
  const data = baseDb({
    chats: [
      // +06:00 is 2026-01-01T06:00:00Z
      { id: 'a', customerId: 'usr_1', senderRole: 'customer', message: 'TZ +06', timestamp: '2026-01-01T12:00:00+06:00' },
      // Z without ms is 2026-01-01T05:59:59Z (earlier than +06:00 above, even though string '.' < 'Z' traps naive checks)
      { id: 'b', customerId: 'usr_1', senderRole: 'customer', message: 'No ms Z', timestamp: '2026-01-01T05:59:59Z' },
      // Z with ms at 05:59:59.500Z (later than 'b', earlier than 'a')
      { id: 'c', customerId: 'usr_1', senderRole: 'admin', message: 'With ms Z', timestamp: '2026-01-01T05:59:59.500Z' },
      // -05:00 at 01:00:00 is 06:00:00Z (ties with 'a'!)
      { id: 'd', customerId: 'usr_1', senderRole: 'customer', message: 'TZ -05', timestamp: '2026-01-01T01:00:00-05:00' },
      // Human date string
      { id: 'e', customerId: 'usr_1', senderRole: 'customer', message: 'RFC-ish', timestamp: 'Jan 1, 2026 05:59:58 UTC' },
      // Thread 2 with non-Z latest timestamp
      { id: 'f', customerId: 'usr_2', senderRole: 'customer', message: 'T2 +06', timestamp: '2026-01-01T13:00:00+06:00' },
      // Thread 3 with Z latest timestamp earlier in UTC than T2's 07:00Z
      { id: 'g', customerId: 'usr_3', senderRole: 'customer', message: 'T3 Z', timestamp: '2026-01-01T06:30:00.000Z' }
    ]
  });

  withIsolatedDb(data, (db, loaded) => {
    const actual = db.getConciergeThreads('admin');
    const expected = referenceGetConciergeThreads(loaded, 'admin');
    assert.deepEqual(actual, expected);
    assert.deepEqual(actual.map(t => t.customerId), ['usr_2', 'usr_3', 'usr_1']);
    assert.deepEqual(actual[2].messages.map(m => m.id), ['e', 'b', 'c', 'a', 'd']);
  });
});

test('getConciergeThreads matches reference sort on missing, empty, null, invalid, and rollover timestamps', () => {
  const data = baseDb({
    chats: [
      { id: 'm1', customerId: 'usr_1', senderRole: 'customer', message: 'Empty ts', timestamp: '' },
      { id: 'm2', customerId: 'usr_1', senderRole: 'customer', message: 'Valid late', timestamp: '2026-05-01T00:00:00.000Z' },
      { id: 'm3', customerId: 'usr_1', senderRole: 'customer', message: 'Invalid str', timestamp: 'not-a-date' },
      { id: 'm4', customerId: 'usr_1', senderRole: 'customer', message: 'Valid early', timestamp: '2026-01-01T00:00:00.000Z' },
      { id: 'm5', customerId: 'usr_1', senderRole: 'admin', message: 'Null ts', timestamp: null },
      { id: 'm6', customerId: 'usr_1', senderRole: 'customer', message: 'Feb 29 non-leap', timestamp: '2026-02-29T00:00:00.000Z' },
      { id: 'm7', customerId: 'usr_1', senderRole: 'customer', message: 'Month 13', timestamp: '2026-13-01T00:00:00.000Z' },
      { id: 'm8', customerId: 'usr_1', senderRole: 'customer', message: 'Numeric ms', timestamp: Date.parse('2026-03-01T00:00:00.000Z') },
      { id: 't2', customerId: 'usr_2', senderRole: 'customer', message: 'Missing ts thread', timestamp: '' },
      { id: 't3', customerId: 'usr_3', senderRole: 'customer', message: 'Valid thread', timestamp: '2026-02-01T00:00:00.000Z' },
      { id: 't4', customerId: 'usr_null', senderRole: 'customer', message: 'Null ts thread', timestamp: null },
      { id: 't5', customerId: 'usr_undef', senderRole: 'customer', message: 'Undef ts thread', timestamp: undefined },
      { id: 't6', customerId: 'usr_bad', senderRole: 'customer', message: 'Non-digit iso', timestamp: 'abcd-01-01T00:00:00.000Z' }
    ]
  });

  withIsolatedDb(data, (db, loaded) => {
    const actual = db.getConciergeThreads('admin');
    const expected = referenceGetConciergeThreads(loaded, 'admin');
    assert.deepEqual(actual, expected);
  });
});

test('getConciergeThreads preserves exact first-match order for duplicate orders/users and guest fallback', () => {
  const data = baseDb({
    users: [
      { id: 'usr_admin_1', name: 'Admin', email: 'admin@nefertum.test', role: 'admin', phone: '', addresses: {} },
      { id: 'usr_dup', name: 'First User', email: 'first@test.com', role: 'customer', phone: '111', addresses: { insideDhaka: { city: 'Gulshan' } } },
      { id: 'usr_dup', name: 'Second User', email: 'second@test.com', role: 'customer', phone: '222', addresses: { insideDhaka: { city: 'Banani' } } },
      { id: 'usr_a', name: 'User A', email: 'a@test.com', role: 'customer', phone: '', addresses: {} },
      { id: 'usr_b', name: 'User B', email: 'b@test.com', role: 'customer', phone: '', addresses: {} }
    ],
    orders: [
      // First order's `id` matches second order's `orderId` — .find() must pick the first order (usr_a)
      { id: 'COLLIDE', orderId: 'NF-FIRST', userId: 'usr_a' },
      { id: 'ord_second', orderId: 'COLLIDE', userId: 'usr_b' },
      { id: 'ord_guest', orderId: 'NF-GUEST', userId: 'guest' }
    ],
    chats: [
      { id: 'c1', customerId: null, orderId: 'COLLIDE', senderRole: 'admin', message: 'Order match', timestamp: '2026-01-01T10:00:00.000Z' },
      { id: 'c2', customerId: null, orderId: 'NF-GUEST', senderRole: 'customer', userId: 'usr_dup', message: 'Guest fallback', timestamp: '2026-01-01T10:01:00.000Z' },
      { id: 'c3', customerId: null, orderId: 'NF-GUEST', senderRole: 'admin', message: 'Orphan staff ignored', timestamp: '2026-01-01T10:02:00.000Z' },
      { id: 'c4', customerId: null, orderId: null, senderRole: 'customer', senderId: 'usr_unknown', message: 'Unknown patron', timestamp: '2026-01-01T10:03:00.000Z' }
    ]
  });

  withIsolatedDb(data, (db, loaded) => {
    const actual = db.getConciergeThreads('admin');
    const expected = referenceGetConciergeThreads(loaded, 'admin');
    assert.deepEqual(actual, expected);
    const dupThread = actual.find(t => t.customerId === 'usr_dup');
    assert.equal(dupThread.customerName, 'First User');
    assert.equal(dupThread.customerCity, 'Gulshan');
    assert.ok(actual.some(t => t.customerId === 'usr_a'));
    assert.ok(!actual.some(t => t.customerId === 'usr_b'));
    const unknownThread = actual.find(t => t.customerId === 'usr_unknown');
    assert.equal(unknownThread.customerName, 'Valued Patron');
    assert.equal(unknownThread.customerCity, 'Dhaka');
  });
});

test('getConciergeThreads matches reference implementation across 500 fuzzed mixed-format chats', () => {
  let seed = 20261227;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  const users = [{ id: 'usr_admin_1', name: 'Admin', email: 'a@t.com', role: 'admin', phone: '', addresses: {} }];
  const orders = [];
  for (let i = 0; i < 40; i++) {
    users.push({
      id: `u_${i}`,
      name: `User ${i}`,
      email: `u${i}@t.com`,
      role: 'customer',
      phone: `017${String(i).padStart(8, '0')}`,
      addresses: i % 2 === 0 ? { insideDhaka: { city: 'Dhaka' } } : { outsideDhaka: { city: 'Sylhet' } }
    });
    orders.push({ id: `oid_${i}`, orderId: `NF-${2000 + i}`, userId: i % 10 === 0 ? 'guest' : `u_${i}` });
  }

  const baseMs = Date.parse('2026-01-01T00:00:00.000Z');
  const offsets = ['+06:00', '-05:00', '+05:30', '+00:00', '-08:00'];
  const chats = [];
  for (let i = 0; i < 500; i++) {
    const uid = `u_${Math.floor(rand() * 45)}`; // includes 5 nonexistent users
    const orderIdx = Math.floor(rand() * orders.length);
    const ms = baseMs + Math.floor(rand() * 60 * 86400_000);
    const mode = Math.floor(rand() * 12);
    let ts;
    if (mode < 6) ts = new Date(ms).toISOString();
    else if (mode < 8) {
      const off = offsets[Math.floor(rand() * offsets.length)];
      const sign = off[0] === '-' ? -1 : 1;
      const delta = sign * (Number(off.slice(1, 3)) * 60 + Number(off.slice(4, 6))) * 60_000;
      ts = `${new Date(ms + delta).toISOString().slice(0, 19)}${off}`;
    } else if (mode === 8) ts = `${new Date(ms).toISOString().slice(0, 19)}Z`;
    else if (mode === 9) ts = '';
    else if (mode === 10) ts = null;
    else ts = '2026-02-29T12:00:00.000Z';

    const linkMode = Math.floor(rand() * 5);
    chats.push({
      id: `fuzz_${i}`,
      customerId: linkMode < 3 ? uid : null,
      orderId: linkMode === 3 ? (rand() < 0.5 ? orders[orderIdx].orderId : orders[orderIdx].id) : null,
      userId: linkMode === 4 ? uid : undefined,
      senderId: linkMode === 4 ? uid : 'usr_admin_1',
      senderRole: rand() < 0.65 ? 'customer' : rand() < 0.5 ? 'admin' : 'worker',
      message: `Fuzz msg ${i}`,
      timestamp: ts
    });
  }

  const data = baseDb({ users, orders, chats });
  withIsolatedDb(data, (db, loaded) => {
    const actual = db.getConciergeThreads('admin');
    const expected = referenceGetConciergeThreads(loaded, 'admin');
    assert.deepEqual(actual, expected);
  });
});

test('getConciergeThreads handles 2000-chat scale cleanly with exact reference parity', () => {
  const users = [{ id: 'usr_admin_1', name: 'Admin', email: 'a@t.com', role: 'admin', phone: '', addresses: {} }];
  const orders = [];
  for (let i = 0; i < 200; i++) {
    users.push({ id: `su_${i}`, name: `Patron ${i}`, email: `p${i}@t.com`, role: 'customer', phone: '', addresses: {} });
    orders.push({ id: `so_${i}`, orderId: `SNF-${i}`, userId: `su_${i}` });
  }
  const baseMs = Date.parse('2026-01-01T00:00:00.000Z');
  const chats = [];
  for (let i = 0; i < 2000; i++) {
    const idx = i % 200;
    chats.push({
      id: `sc_${i}`,
      customerId: i % 10 === 0 ? null : `su_${idx}`,
      orderId: i % 10 === 0 ? `SNF-${idx}` : null,
      senderRole: i % 4 === 0 ? 'admin' : 'customer',
      message: `Scale msg ${i}`,
      timestamp: new Date(baseMs + i * 1000).toISOString()
    });
  }

  const data = baseDb({ users, orders, chats });
  withIsolatedDb(data, (db, loaded) => {
    const actual = db.getConciergeThreads('admin');
    const expected = referenceGetConciergeThreads(loaded, 'admin');
    assert.deepEqual(actual, expected);
    assert.equal(actual.length, 200);
  });
});
