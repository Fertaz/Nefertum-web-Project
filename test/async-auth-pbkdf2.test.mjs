import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function createIsolatedDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nefertum-async-auth-'));
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'db.js'), path.join(dir, 'db.js'));
  const prevSeed = process.env.NEFERTUM_DEMO_SEED;
  process.env.NEFERTUM_DEMO_SEED = '0';
  const dbMod = require(path.join(dir, 'db.js'));
  const dbData = dbMod.loadDb();
  if (prevSeed === undefined) delete process.env.NEFERTUM_DEMO_SEED;
  else process.env.NEFERTUM_DEMO_SEED = prevSeed;

  return {
    dir,
    dbMod,
    dbData,
    cleanup() {
      const resolved = require.resolve(path.join(dir, 'db.js'));
      delete require.cache[resolved];
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

test('hashPasswordAsync matches sync hashPassword bit-for-bit across modern and legacy iterations', async () => {
  const env = createIsolatedDb();
  try {
    const syncModern = env.dbMod.hashPassword('Atelier#2026', 'a1b2c3d4e5f60718');
    const asyncModern = await env.dbMod.hashPasswordAsync('Atelier#2026', 'a1b2c3d4e5f60718');
    assert.equal(asyncModern, syncModern);
    assert.equal(asyncModern.length, 64);

    const syncLegacy = env.dbMod.hashPassword('Legacy#2020', '0011223344556677', 1000);
    const asyncLegacy = await env.dbMod.hashPasswordAsync('Legacy#2020', '0011223344556677', 1000);
    assert.equal(asyncLegacy, syncLegacy);
  } finally {
    env.cleanup();
  }
});

test('registerUserAsync forces customer role, hashes at 100k iterations, and rejects concurrent duplicate emails', async () => {
  const env = createIsolatedDb();
  try {
    const created = await env.dbMod.registerUserAsync({
      name: 'Async Patron',
      email: 'AsyncPatron@Example.COM',
      phone: '01712345678',
      password: 'StrongPassword@1',
      role: 'admin'
    });
    assert.equal(created.role, 'customer');
    assert.equal(created.email, 'asyncpatron@example.com');
    assert.equal(created.passwordHash, undefined);
    assert.equal(created.salt, undefined);

    const stored = env.dbData.users.find(u => u.id === created.id);
    assert.ok(stored);
    assert.equal(stored.iterations, 100000);
    assert.equal(stored.passwordHash, env.dbMod.hashPassword('StrongPassword@1', stored.salt, 100000));

    // Concurrent duplicate registration: exactly one succeeds, the other rejects
    const race = await Promise.allSettled([
      env.dbMod.registerUserAsync({ name: 'Race A', email: 'race@example.com', password: 'RacePassword@1' }),
      env.dbMod.registerUserAsync({ name: 'Race B', email: 'race@example.com', password: 'RacePassword@1' })
    ]);
    const fulfilled = race.filter(r => r.status === 'fulfilled');
    const rejected = race.filter(r => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.match(rejected[0].reason.message, /already exists/i);
    assert.equal(env.dbData.users.filter(u => u.email === 'race@example.com').length, 1);
  } finally {
    env.cleanup();
  }
});

test('authenticateUserAsync validates credentials safely, rejects bad inputs, and upgrades legacy 1000-iteration hashes', async () => {
  const env = createIsolatedDb();
  try {
    const saltExplicit = '11112222333344445555666677778888';
    const saltMissing = '9999aaaabbbbccccddddeeeeffff0000';
    env.dbData.users.push(
      {
        id: 'usr_legacy_explicit',
        name: 'Legacy Explicit',
        email: 'legacy1@example.com',
        phone: '',
        salt: saltExplicit,
        iterations: 1000,
        passwordHash: env.dbMod.hashPassword('OldPass@1', saltExplicit, 1000),
        role: 'customer',
        createdAt: new Date().toISOString()
      },
      {
        id: 'usr_legacy_missing',
        name: 'Legacy Missing Iterations',
        email: 'legacy2@example.com',
        phone: '',
        salt: saltMissing,
        passwordHash: env.dbMod.hashPassword('OldPass@2', saltMissing, 1000),
        role: 'customer',
        createdAt: new Date().toISOString()
      }
    );
    env.dbMod.saveDb();

    // Non-string & empty inputs must return null safely
    assert.equal(await env.dbMod.authenticateUserAsync(null, 'x'), null);
    assert.equal(await env.dbMod.authenticateUserAsync('legacy1@example.com', 12345), null);
    assert.equal(await env.dbMod.authenticateUserAsync('', 'OldPass@1'), null);
    assert.equal(await env.dbMod.authenticateUserAsync('legacy1@example.com', ''), null);

    // Explicit iterations: 1000 -> upgrades to 100000 on valid login
    const u1 = await env.dbMod.authenticateUserAsync('legacy1@example.com', 'OldPass@1');
    assert.ok(u1);
    assert.equal(u1.id, 'usr_legacy_explicit');
    assert.equal(u1.passwordHash, undefined);
    const s1 = env.dbData.users.find(u => u.id === 'usr_legacy_explicit');
    assert.equal(s1.iterations, 100000);
    assert.equal(s1.passwordHash, env.dbMod.hashPassword('OldPass@1', saltExplicit, 100000));

    // Missing iterations with 1000-iter hash -> upgrades to 100000 on valid login
    assert.equal(await env.dbMod.authenticateUserAsync('legacy2@example.com', 'WrongPass'), null);
    const u2 = await env.dbMod.authenticateUserAsync('legacy2@example.com', 'OldPass@2');
    assert.ok(u2);
    assert.equal(u2.id, 'usr_legacy_missing');
    const s2 = env.dbData.users.find(u => u.id === 'usr_legacy_missing');
    assert.equal(s2.iterations, 100000);
    assert.equal(s2.passwordHash, env.dbMod.hashPassword('OldPass@2', saltMissing, 100000));

    // Wrong password after upgrade returns null
    assert.equal(await env.dbMod.authenticateUserAsync('legacy1@example.com', 'WrongPass'), null);
  } finally {
    env.cleanup();
  }
});

test('authenticateUserAsync performs dummy PBKDF2 on unknown email with near-1.0x timing parity', async () => {
  const env = createIsolatedDb();
  try {
    await env.dbMod.registerUserAsync({
      name: 'Parity User',
      email: 'known@example.com',
      password: 'KnownPassword@2026'
    });

    // Warmup
    await env.dbMod.authenticateUserAsync('known@example.com', 'WrongPassword@1');
    await env.dbMod.authenticateUserAsync('unknown@example.com', 'WrongPassword@1');

    const wrongTimes = [];
    const unknownTimes = [];
    for (let i = 0; i < 12; i++) {
      const t0 = performance.now();
      assert.equal(await env.dbMod.authenticateUserAsync('known@example.com', 'WrongPassword@1'), null);
      wrongTimes.push(performance.now() - t0);

      const t1 = performance.now();
      assert.equal(await env.dbMod.authenticateUserAsync(`ghost_${i}@example.com`, 'WrongPassword@1'), null);
      unknownTimes.push(performance.now() - t1);
    }

    const wrongMed = median(wrongTimes);
    const unknownMed = median(unknownTimes);
    const ratio = wrongMed / Math.max(unknownMed, 0.001);
    assert.ok(unknownMed > 1, `Expected dummy PBKDF2 to take >1ms, got ${unknownMed.toFixed(3)}ms`);
    assert.ok(ratio >= 0.5 && ratio <= 2.0, `Expected timing ratio near 1.0x, got ${ratio.toFixed(2)}x (wrong=${wrongMed.toFixed(2)}ms, unknown=${unknownMed.toFixed(2)}ms)`);
  } finally {
    env.cleanup();
  }
});
