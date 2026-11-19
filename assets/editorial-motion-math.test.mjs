import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  lerp,
  easeOutExpo,
  easeInOutExpo,
  easeOutPower3,
  easeOutBack,
  computeScrollProgress,
  computeMarqueeStep
} from './editorial-motion-math.js';

test('clamp and lerp stay within expected bounds', () => {
  assert.equal(clamp(-5, 0, 1), 0);
  assert.equal(clamp(4.2, 0, 1), 1);
  assert.equal(clamp(0.4, 0, 1), 0.4);
  assert.equal(clamp(Number.NaN, 0, 1), 0);
  assert.equal(lerp(0, 100, 0.25), 25);
  assert.equal(lerp(50, 100, 1), 100);
});

test('easing functions start at 0, finish at 1, and respect curve shapes', () => {
  for (const fn of [easeOutExpo, easeInOutExpo, easeOutPower3, easeOutBack]) {
    assert.equal(fn(0), 0);
    assert.equal(fn(1), 1);
  }
  assert.ok(easeOutExpo(0.5) > 0.9);
  assert.equal(easeInOutExpo(0.5), 0.5);
  assert.ok(easeOutPower3(0.5) > 0.8);
  assert.ok(easeOutBack(0.7) > 1, 'easeOutBack overshoots 1 before settling');
});

test('computeScrollProgress normalizes viewport scroll transit from 0 to 1', () => {
  // Element right at bottom edge of 900px viewport => 0
  assert.equal(computeScrollProgress(900, 300, 900, 1, 0), 0);
  // Element fully scrolled past top => 1
  assert.equal(computeScrollProgress(-300, 300, 900, 1, 0), 1);
  // Halfway through 1200px travel => 0.5
  assert.equal(computeScrollProgress(300, 300, 900, 1, 0), 0.5);
});

test('computeMarqueeStep advances, wraps seamlessly in both directions, and decays scroll boost', () => {
  const left = computeMarqueeStep({
    x: -999.5,
    halfWidth: 1000,
    dir: -1,
    velocityBoost: 4,
    hoverScale: 1,
    dtMs: 16.67
  });
  assert.ok(left.x > -10 && left.x <= 0, `expected wrapped x near 0, got ${left.x}`);
  assert.ok(left.velocityBoost < 4 && left.velocityBoost > 3);

  const right = computeMarqueeStep({
    x: -0.2,
    halfWidth: 1000,
    dir: 1,
    velocityBoost: 2,
    hoverScale: 0.15,
    dtMs: 16.67
  });
  assert.ok(right.x < -990 && right.x > -1000, `expected wrapped x near -1000, got ${right.x}`);
});
