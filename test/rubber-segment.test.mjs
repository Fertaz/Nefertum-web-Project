import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clamp,
  rubber,
  project,
  velocityOf,
  nearestSlot,
  normalizeItems,
  resolveActiveNavValue
} from '../src/components/rubber-segment-math.js';

test('clamp restricts numeric values to [min, max]', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-4, 0, 10), 0);
  assert.equal(clamp(25, 0, 10), 10);
});

test('rubber applies damped elastic resistance symmetrically', () => {
  const pos = rubber(100, 400);
  const neg = rubber(-100, 400);
  assert.ok(pos > 0 && pos < 100);
  assert.equal(neg, -pos);
  assert.equal(rubber(100, 0), 0);
});

test('project scales flick distance with glide and returns 0 when glide is 0', () => {
  assert.equal(project(1000, 0), 0);
  const shortGlide = project(1000, 25);
  const longGlide = project(1000, 100);
  assert.ok(shortGlide > 0);
  assert.ok(longGlide > shortGlide);
});

test('velocityOf computes px/s over recent 100ms window', () => {
  const v = velocityOf(
    [
      [100, 0],
      [150, 50]
    ],
    150
  );
  assert.equal(v, 1000);
  assert.equal(velocityOf([[0, 0], [5, 50]], 5), 0);
});

test('nearestSlot picks slot whose center is closest to x', () => {
  const slots = [
    { l: 0, r: 80 },
    { l: 80, r: 220 },
    { l: 220, r: 340 }
  ];
  assert.equal(nearestSlot(slots, 30), 0);
  assert.equal(nearestSlot(slots, 155), 1);
  assert.equal(nearestSlot(slots, 310), 2);
});

test('normalizeItems supports both strings and descriptor objects', () => {
  const out = normalizeItems(['Shop', { value: 'atelier', label: 'Atelier (Custom)' }]);
  assert.deepEqual(out, [
    { value: 'Shop', label: 'Shop', icon: null },
    { value: 'atelier', label: 'Atelier (Custom)', icon: null }
  ]);
});

test('resolveActiveNavValue prioritizes Explore hash and resolves scroll position accurately', () => {
  assert.equal(resolveActiveNavValue({ hash: '#/explore' }), '#/explore');
  assert.equal(
    resolveActiveNavValue({
      hash: '',
      sections: [
        { id: 'shop', top: -600 },
        { id: 'about', top: -200 },
        { id: 'best', top: 90 },
        { id: 'gallery', top: 780 }
      ]
    }),
    '#best'
  );
});

test('vanilla rubber-segments entry and bundle stay zero-dep and under 25KB', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const entry = fs.readFileSync(path.join(root, 'src', 'components', 'rubber-segments-entry.js'), 'utf8');
  const vanillaSeg = fs.readFileSync(path.join(root, 'src', 'components', 'rubber-segment-vanilla.js'), 'utf8');
  const vanillaCursor = fs.readFileSync(path.join(root, 'src', 'components', 'target-cursor-vanilla.js'), 'utf8');

  for (const [name, src] of [
    ['rubber-segments-entry.js', entry],
    ['rubber-segment-vanilla.js', vanillaSeg],
    ['target-cursor-vanilla.js', vanillaCursor]
  ]) {
    assert.doesNotMatch(src, /from\s+['"](?:react|react-dom|motion)/, `${name} must not import React or Motion`);
  }

  assert.match(vanillaCursor, /matchMedia\(['"]\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)['"]\)/);
  assert.match(vanillaCursor, /visibilitychange/);

  const bundlePath = path.join(root, 'assets', 'rubber-segments.bundle.js');
  if (fs.existsSync(bundlePath)) {
    const stat = fs.statSync(bundlePath);
    assert.ok(stat.size < 25 * 1024, `Expected rubber-segments.bundle.js < 25KB, got ${stat.size}B`);
  }
});
