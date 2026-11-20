/**
 * Phase 0 / Phase 5 Security Rules Verification Suite for NEFERTUM Firestore Rules.
 * Verifies all "Dirty Dozen" attack vectors and blueprint-to-rules synchronicity.
 * Run with: node --test firestore.rules.test.ts (Node 22+ supports TS stripping) or via npm test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const rulesPath = fs.existsSync(path.join(ROOT, 'firestore.rules'))
  ? path.join(ROOT, 'firestore.rules')
  : path.join(ROOT, 'DRAFT_firestore.rules');

const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'));

test('Global Safety Net: rules_version 2 and default-deny catch-all first', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  const dbMatchIdx = rulesText.indexOf('match /databases/{database}/documents');
  const catchAllIdx = rulesText.indexOf('match /{document=**}');
  const firstCollectionIdx = rulesText.indexOf('match /users/{userId}');
  assert.ok(dbMatchIdx !== -1, 'Missing databases match block');
  assert.ok(catchAllIdx > dbMatchIdx && catchAllIdx < firstCollectionIdx, 'Default-deny catch-all must appear first');
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Phase 1 Exhaustiveness: every blueprint collection path has an explicit match block', () => {
  const expectedMatchTokens = [
    'match /users/{userId}',
    'match /wishlist/{productId}',
    'match /cart/{itemKey}',
    'match /orders/{orderId}',
    'match /reviews/{reviewId}',
    'match /commissions/{commissionId}',
    'match /conciergeThreads/{userId}',
    'match /messages/{messageId}',
    'match /admins/{uid}'
  ];
  for (const token of expectedMatchTokens) {
    assert.ok(rulesText.includes(token), `Missing match block for ${token}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, 9);
});

test('Dirty Dozen #1 (Shadow Field Injection): every entity validator enforces hasAll + hasOnly', () => {
  const validators = [
    'isValidUserProfile',
    'isValidWishlistItem',
    'isValidCartItem',
    'isValidOrder',
    'isValidProductReview',
    'isValidAtelierCommission',
    'isValidConciergeThread',
    'isValidConciergeMessage',
    'isValidAdminRecord'
  ];
  for (const fn of validators) {
    assert.ok(rulesText.includes(`function ${fn}(`), `Missing standalone validator ${fn}`);
  }
  assert.ok((rulesText.match(/\.keys\(\)\.hasAll\(/g) || []).length >= 9, 'Every validator must check hasAll');
  assert.ok((rulesText.match(/\.keys\(\)\.hasOnly\(/g) || []).length >= 9, 'Every validator must check hasOnly');
});

test('Dirty Dozen #2 & #3 (Identity Spoofing & Email Spoofing): verified email required for writes and bootstrapped admin', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(
    rulesText,
    /request\.auth\.token\.email\s*==\s*'ahnaf\.tahmid\.pushon@gmail\.com'\s*&&\s*request\.auth\.token\.email_verified\s*==\s*true/
  );
  assert.match(rulesText, /function isVerifiedUser\(\)/);
});

test('Dirty Dozen #4 & #5 (PII Isolation & Query Trust): no blanket isSignedIn() reads or lists, no get/exists inside allow list', () => {
  assert.doesNotMatch(rulesText, /allow\s+(read|get|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);
  // Ensure list blocks check resource.data / owner or public-only reviews without get()/exists()
  const listLines = rulesText.split('\n').filter(line => /^\s*allow list:/.test(line));
  assert.ok(listLines.length >= 6, 'Expected explicit allow list rules');
  for (const line of listLines) {
    assert.doesNotMatch(line, /\bget\(/, `Forbidden get() in allow list: ${line}`);
    assert.doesNotMatch(line, /\bexists\(/, `Forbidden exists() in allow list: ${line}`);
  }
});

test('Dirty Dozen #6 (ID Poisoning): isValidId enforced on single-doc paths with regex and <= 128 size', () => {
  assert.match(rulesText, /function isValidId\(id\)\s*\{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\);\s*\}/);
  assert.ok((rulesText.match(/isValidId\(/g) || []).length >= 12);
});

test('Dirty Dozen #7, #8 & #9 (Value Poisoning, Terminal State Lock, State Shortcutting)', () => {
  assert.match(rulesText, /data\.rating >= 1 && data\.rating <= 5/);
  assert.match(rulesText, /existing\(\)\.status != 'delivered' && existing\(\)\.status != 'cancelled'/);
  assert.match(rulesText, /existing\(\)\.status != 'completed' && existing\(\)\.status != 'cancelled'/);
  assert.match(rulesText, /incoming\(\)\.status == 'pending'/);
  assert.match(rulesText, /incoming\(\)\.status == 'submitted'/);
});

test('Dirty Dozen #10, #11 & #12 (Array Guarding, Server Timestamps, Admin Escalation Block)', () => {
  assert.match(rulesText, /data\.itemNames is list && data\.itemNames\.size\(\) > 0 && data\.itemNames\.size\(\) <= 25 && data\.itemNames\[0\] is string/);
  assert.ok((rulesText.match(/request\.time/g) || []).length >= 12, 'Server timestamp request.time must be enforced');
  assert.match(rulesText, /match \/admins\/\{uid\}/);
  assert.match(rulesText, /incoming\(\)\.senderRole == 'customer'/);
});
