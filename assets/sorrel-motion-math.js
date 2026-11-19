/**
 * NEFERTUM — Pure Motion & Easing Math Module
 * Zero-DOM pure helpers powering the Sorrel intro choreography,
 * scroll-driven parallax/lighting, and velocity-reactive marquee.
 */

export function clamp(value, min = 0, max = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function lerp(current, target, factor) {
  return current + (target - current) * clamp(factor, 0, 1);
}

export function easeOutExpo(t) {
  const x = clamp(t, 0, 1);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutExpo(t) {
  const x = clamp(t, 0, 1);
  if (x === 0 || x === 1) return x;
  return x < 0.5
    ? Math.pow(2, 20 * x - 10) / 2
    : (2 - Math.pow(2, -20 * x + 10)) / 2;
}

export function easeOutPower3(t) {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutBack(t, overshoot = 1.70158) {
  const x = clamp(t, 0, 1);
  if (x === 0 || x === 1) return x;
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

/**
 * Computes normalized 0..1 progress as an element travels through the viewport.
 * - At progress 0: element top sits at `startViewportRatio * viewportHeight`.
 * - At progress 1: element bottom (or offset) passes `endViewportRatio * viewportHeight`.
 */
export function computeScrollProgress(
  rectTop,
  rectHeight,
  viewportHeight,
  startViewportRatio = 1,
  endViewportRatio = 0
) {
  const vh = Math.max(1, Number(viewportHeight) || 900);
  const startY = vh * startViewportRatio;
  const endY = vh * endViewportRatio - Math.max(0, Number(rectHeight) || 0);
  const span = startY - endY;
  if (span <= 0) return 1;
  return clamp((startY - rectTop) / span, 0, 1);
}

/**
 * Advances a continuous, bidirectional, scroll-velocity-reactive marquee track
 * and wraps seamlessly around `halfWidth`.
 */
export function computeMarqueeStep({
  x = 0,
  halfWidth = 1000,
  dir = -1,
  velocityBoost = 0,
  hoverScale = 1,
  dtMs = 16.67,
  baseSpeed = 0.62
}) {
  const safeHalf = Math.max(1, Number(halfWidth) || 1);
  const safeDt = clamp(dtMs, 1, 80) / 16.67;
  const safeDir = dir >= 0 ? 1 : -1;
  const boost = Math.max(0, Number(velocityBoost) || 0);
  const hScale = clamp(hoverScale, 0.05, 1);

  let nextX = x + safeDir * (baseSpeed + boost) * hScale * safeDt;
  while (nextX <= -safeHalf) nextX += safeHalf;
  while (nextX > 0) nextX -= safeHalf;

  const decayedBoost = boost * Math.pow(0.92, safeDt);
  return {
    x: nextX,
    velocityBoost: decayedBoost < 0.01 ? 0 : decayedBoost
  };
}
