import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeTempStage() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nefertum-wal-test-'));
  fs.cpSync(path.join(ROOT, 'db.js'), path.join(dir, 'db.js'));
  fs.cpSync(path.join(ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  return dir;
}

function runInStage(stageDir, script) {
  const res = spawnSync(process.execPath, ['-e', script], {
    cwd: stageDir,
    env: { ...process.env, NODE_ENV: 'test', NEFERTUM_DEMO_SEED: '1' },
    encoding: 'utf8'
  });
  if (res.status !== 0) {
    throw new Error(`Child failed (${res.status}):\nSTDOUT: ${res.stdout}\nSTDERR: ${res.stderr}`);
  }
  return res.stdout.trim();
}

test('WAL persists all high-churn mutations across fresh process reload with atomic stock delta', () => {
  const stage = makeTempStage();
  try {
    const out1 = runInStage(stage, `
      const db = require('./db.js');
      const d = db.loadDb();
      const cust = d.users.find(u => u.role === 'customer');
      const tok = db.createSession(cust);
      const tokDel = db.createSession(cust);
      db.deleteSession(tokDel);
      const chat = db.addChatMessage({
        senderId: cust.id,
        senderName: cust.name,
        senderRole: 'customer',
        customerId: cust.id,
        message: 'WAL_CHAT_PERSIST'
      });
      const stockBefore = db.getStock()['A1'];
      const order = db.createOrder(cust.id, {
        customerName: 'WAL Patron',
        phone: '01712345678',
        address: 'Road 45, Gulshan 2',
        city: 'Dhaka',
        zone: 'inside_dhaka',
        paymentMethod: 'cod',
        items: [{ id: 'A1', format: '10ml Decant', sizeMl: 10, qty: 2 }]
      });
      const stockAfterOrder = db.getStock()['A1'];
      db.updateOrderStatus(order.orderId, 'cancelled', 'admin');
      const stockAfterCancel = db.getStock()['A1'];
      db.updateOrderStatus(order.orderId, 'paid', 'admin');
      const stockAfterReactivate = db.getStock()['A1'];
      const rev = db.addProductReview({
        productId: 'A1', userId: cust.id, authorName: 'WAL', rating: 5, title: 'T', comment: 'WAL_REV_KEEP'
      });
      const revDel = db.addProductReview({
        productId: 'A1', userId: cust.id, authorName: 'WAL', rating: 4, title: 'D', comment: 'WAL_REV_DEL'
      });
      const admin = d.users.find(u => u.role === 'admin');
      db.deleteReview(admin.id, revDel.review.id);
      db.subscribeNewsletter({ email: 'wal.test@example.com', source: 'footer', consent: true });
      const comm = db.createCommission(cust.id, { patronName: 'WAL', phone: '01712345678', accordFamily: 'Oud' });
      db.updateCommissionStatus(comm.id, 'consulting', 'admin');
      db.setStock('A2', 7);
      console.log(JSON.stringify({
        tok, tokDel, chatId: chat.id, orderId: order.orderId,
        stockBefore, stockAfterOrder, stockAfterCancel, stockAfterReactivate,
        revKeepId: rev.review.id, revDelId: revDel.review.id, commId: comm.id
      }));
    `);
    const ids = JSON.parse(out1);
    assert.equal(ids.stockAfterOrder, ids.stockBefore - 2);
    assert.equal(ids.stockAfterCancel, ids.stockBefore);
    assert.equal(ids.stockAfterReactivate, ids.stockBefore - 2);
    assert.ok(fs.existsSync(path.join(stage, 'data', 'db.wal')), 'db.wal should hold uncompacted deltas');

    // Fresh process reload reads db.json + replays db.wal
    const out2 = runInStage(stage, `
      const db = require('./db.js');
      const ids = ${JSON.stringify(ids)};
      const d = db.loadDb();
      console.log(JSON.stringify({
        hasTok: Boolean(db.getSession(ids.tok)),
        hasTokDel: Boolean(db.getSession(ids.tokDel)),
        hasChat: d.chats.some(c => c.id === ids.chatId && c.message === 'WAL_CHAT_PERSIST'),
        stockA1: db.getStock()['A1'],
        stockA2: db.getStock()['A2'],
        orderStatus: d.orders.find(o => o.orderId === ids.orderId)?.status,
        hasRevKeep: d.reviews.some(r => r.id === ids.revKeepId),
        hasRevDel: d.reviews.some(r => r.id === ids.revDelId),
        hasNl: d.newsletter.some(n => n.email === 'wal.test@example.com'),
        commStatus: d.commissions.find(c => c.id === ids.commId)?.status
      }));
    `);
    const after = JSON.parse(out2);
    assert.equal(after.hasTok, true);
    assert.equal(after.hasTokDel, false);
    assert.equal(after.hasChat, true);
    assert.equal(after.stockA1, ids.stockBefore - 2);
    assert.equal(after.stockA2, 7);
    assert.equal(after.orderStatus, 'paid');
    assert.equal(after.hasRevKeep, true);
    assert.equal(after.hasRevDel, false);
    assert.equal(after.hasNl, true);
    assert.equal(after.commStatus, 'consulting');
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
});

test('External db.json replacement (even with IDENTICAL bytes) invalidates stale db.wal', () => {
  const stage = makeTempStage();
  try {
    runInStage(stage, `const db = require('./db.js'); db.loadDb();`);
    const dbFile = path.join(stage, 'data', 'db.json');
    const tmpFile = path.join(stage, 'data', 'db.json.tmp');
    const snapshotBytes = fs.readFileSync(dbFile);

    const out = runInStage(stage, `
      const db = require('./db.js');
      const d = db.loadDb();
      const tok = db.createSession(d.users[0]);
      console.log(tok);
    `);
    const ghostToken = out.trim();
    assert.ok(fs.existsSync(path.join(stage, 'data', 'db.wal')));

    // Restore EXACT SAME snapshot bytes externally via temp+rename (like DbGuard.restore)
    fs.writeFileSync(tmpFile, snapshotBytes);
    fs.renameSync(tmpFile, dbFile);

    const checkOut = runInStage(stage, `
      const fs = require('fs');
      const db = require('./db.js');
      const tok = ${JSON.stringify(ghostToken)};
      console.log(JSON.stringify({
        ghostAlive: Boolean(db.getSession(tok)),
        walExists: fs.existsSync('./data/db.wal')
      }));
    `);
    const check = JSON.parse(checkOut);
    assert.equal(check.ghostAlive, false, 'Stale WAL must NOT resurrect session after identical-byte restore');
    assert.equal(check.walExists, false, 'Stale WAL must be unlinked on fingerprint mismatch');
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
});

test('WAL recovers prior committed records across a torn final line and compacts cleanly', () => {
  const stage = makeTempStage();
  try {
    const out1 = runInStage(stage, `
      const db = require('./db.js');
      const d = db.loadDb();
      const tok = db.createSession(d.users[0]);
      console.log(tok);
    `);
    const committedTok = out1.trim();
    // Simulate power loss mid-append (partial JSON, no trailing newline)
    fs.appendFileSync(path.join(stage, 'data', 'db.wal'), '{"op":"session.set","token":"torn', 'utf8');

    const out2 = runInStage(stage, `
      const fs = require('fs');
      const db = require('./db.js');
      const tok = ${JSON.stringify(committedTok)};
      console.log(JSON.stringify({
        alive: Boolean(db.getSession(tok)),
        walExists: fs.existsSync('./data/db.wal'),
        tmpExists: fs.existsSync('./data/db.json.tmp'),
        validJson: (() => { JSON.parse(fs.readFileSync('./data/db.json','utf8')); return true; })()
      }));
    `);
    const res = JSON.parse(out2);
    assert.equal(res.alive, true, 'Committed record before torn tail must survive');
    assert.equal(res.walExists, false, 'Recovery from torn WAL must compact into db.json and unlink db.wal');
    assert.equal(res.tmpExists, false, 'db.json.tmp must not remain after compaction');
    assert.equal(res.validJson, true, 'db.json must remain valid JSON after compaction');
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
});

test('WAL rejects reserved prototype pollution keys and auto-compacts at WAL_COMPACT_OPS', () => {
  const stage = makeTempStage();
  try {
    runInStage(stage, `
      const db = require('./db.js');
      const d = db.loadDb();
      // Trigger 1 WAL op so header is written
      db.createSession(d.users[0]);
    `);
    // Append forged __proto__ stock/session records
    fs.appendFileSync(
      path.join(stage, 'data', 'db.wal'),
      '{"op":"stock.set","skuId":"__proto__","qty":999}\n',
      'utf8'
    );
    const out1 = runInStage(stage, `
      const fs = require('fs');
      const db = require('./db.js');
      const d = db.loadDb();
      console.log(JSON.stringify({
        polluted: Object.prototype.hasOwnProperty.call(d.stock, '__proto__'),
        walExists: fs.existsSync('./data/db.wal')
      }));
    `);
    const r1 = JSON.parse(out1);
    assert.equal(r1.polluted, false);
    assert.equal(r1.walExists, false, 'Invalid WAL record must trigger compaction cleanup');

    // Auto-compact after 250 WAL ops
    const out2 = runInStage(stage, `
      const fs = require('fs');
      const db = require('./db.js');
      const d = db.loadDb();
      const u = d.users[0];
      for (let i = 0; i < 250; i++) {
        db.setStock('A1', 10 + (i % 5));
      }
      console.log(JSON.stringify({
        walExists: fs.existsSync('./data/db.wal'),
        tmpExists: fs.existsSync('./data/db.json.tmp'),
        rawStockA1: JSON.parse(fs.readFileSync('./data/db.json','utf8')).stock['A1']
      }));
    `);
    const r2 = JSON.parse(out2);
    assert.equal(r2.walExists, false, 'WAL must auto-compact at 250 ops');
    assert.equal(r2.tmpExists, false);
    assert.equal(r2.rawStockA1, 14);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
});

test('Explicit saveDb() folds pending WAL into data/db.json and unlinks db.wal', () => {
  const stage = makeTempStage();
  try {
    const out = runInStage(stage, `
      const fs = require('fs');
      const db = require('./db.js');
      const d = db.loadDb();
      const tok = db.createSession(d.users[0]);
      const walBefore = fs.existsSync('./data/db.wal');
      db.saveDb();
      const walAfter = fs.existsSync('./data/db.wal');
      const raw = JSON.parse(fs.readFileSync('./data/db.json', 'utf8'));
      console.log(JSON.stringify({ walBefore, walAfter, inDbJson: Boolean(raw.sessions[tok]), tmpExists: fs.existsSync('./data/db.json.tmp') }));
    `);
    const r = JSON.parse(out);
    assert.equal(r.walBefore, true);
    assert.equal(r.walAfter, false);
    assert.equal(r.inDbJson, true);
    assert.equal(r.tmpExists, false);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
});
