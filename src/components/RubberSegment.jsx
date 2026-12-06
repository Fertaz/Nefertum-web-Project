'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { clamp, nearestSlot, normalizeItems, project, rubber, velocityOf } from './rubber-segment-math.js';

import './RubberSegment.css';

const EASE_OUT = [0.23, 1, 0.32, 1];
const SPRING_UI = { type: 'spring', duration: 0.3, bounce: 0 };
const SPRING_MOMENTUM = { type: 'spring', duration: 0.4, bounce: 0.2 };
const SPRING_RELAX = { type: 'spring', duration: 0.16, bounce: 0 };
const DILATE = 0.19;
const HANDOFF = 0.15;
const FLICK = 110;
const MAX_VELOCITY = 2000;
const DEADZONE = 4;
const SLOP = 10;

const SIZES = {
  sm: { height: 28, font: 12, pad: 10, min: 36 },
  md: { height: 36, font: 13, pad: 14, min: 44 },
  lg: { height: 44, font: 14, pad: 18, min: 48 }
};

export default function RubberSegment({
  items = [],
  value,
  defaultValue,
  onChange,
  trackColor = '#27272a',
  thumbColor = '#fafafa',
  textColor = '#fafafa',
  activeTextColor = '#18181b',
  size = 'md',
  radius = 10,
  inset = 3,
  equalSlots = true,
  stretch = 100,
  squash = 3,
  speed = 1,
  glide = 75,
  draggable = true,
  disabled = false,
  className = '',
  getSlotProps,
  'aria-label': ariaLabel = 'Segmented control'
}) {
  const normalized = useMemo(() => normalizeItems(items), [items]);
  const isControlled = value !== undefined;
  const reducedMotion = useReducedMotion();

  const initialIdx = useMemo(() => {
    const target = isControlled ? value : defaultValue;
    const found = normalized.findIndex(item => item.value === target);
    return found >= 0 ? found : 0;
  }, [isControlled, value, defaultValue, normalized]);

  const [internalIdx, setInternalIdx] = useState(initialIdx);
  const [isDragging, setIsDragging] = useState(false);
  const [measured, setMeasured] = useState(false);

  const activeIdx = useMemo(() => {
    if (!isControlled) return clamp(internalIdx, 0, Math.max(0, normalized.length - 1));
    const idx = normalized.findIndex(item => item.value === value);
    return idx >= 0 ? idx : 0;
  }, [isControlled, internalIdx, value, normalized]);

  const innerRef = useRef(null);
  const slotRefs = useRef([]);
  const slotsRef = useRef([]);
  const trackWidthRef = useRef(0);
  const prevIdxRef = useRef(activeIdx);
  const internalNavRef = useRef(false);
  const animControlsRef = useRef([]);
  const timersRef = useRef([]);
  const dragRef = useRef(null);
  const pointerCommittedRef = useRef(false);

  const left = useMotionValue(0);
  const right = useMotionValue(0);
  const trackW = useMotionValue(0);

  const thumbRadius = Math.max(0, radius - inset);
  const thumbWidth = useTransform([left, right], ([l, r]) => Math.max(0, r - l));
  const clipPath = useTransform([left, right, trackW], ([l, r, w]) => {
    if (w <= 0) return `inset(0px 100% 0px 0px round ${thumbRadius}px)`;
    const leftInset = clamp(l, 0, w);
    const rightInset = clamp(w - r, 0, w);
    return `inset(0px ${rightInset}px 0px ${leftInset}px round ${thumbRadius}px)`;
  });

  const stopAnimations = () => {
    animControlsRef.current.forEach(ctrl => {
      try {
        ctrl?.stop?.();
      } catch (_) {}
    });
    animControlsRef.current = [];
    timersRef.current.forEach(id => clearTimeout(id));
    timersRef.current = [];
  };

  const snapImmediate = idx => {
    const slot = slotsRef.current[idx];
    if (!slot) return;
    stopAnimations();
    left.set(slot.l);
    right.set(slot.r);
  };

  const measureSlots = () => {
    const inner = innerRef.current;
    if (!inner) return;
    const width = inner.clientWidth;
    if (width <= 0) return;

    const measuredSlots = normalized.map((_, idx) => {
      const btn = slotRefs.current[idx];
      if (!btn) return { l: 0, r: 0 };
      const l = btn.offsetLeft;
      const r = l + btn.offsetWidth;
      return { l, r };
    });

    slotsRef.current = measuredSlots;
    trackWidthRef.current = width;
    trackW.set(width);

    if (!dragRef.current?.active) {
      const slot = measuredSlots[activeIdx] || measuredSlots[0];
      if (slot) {
        left.set(slot.l);
        right.set(slot.r);
        setMeasured(true);
      }
    }
  };

  useLayoutEffect(() => {
    measureSlots();
    const inner = innerRef.current;
    if (!inner || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureSlots());
    ro.observe(inner);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalized, size, equalSlots, inset]);

  useEffect(() => {
    return () => stopAnimations();
  }, []);

  // Controlled external updates jump immediately without animation (per spec)
  useEffect(() => {
    if (internalNavRef.current) {
      internalNavRef.current = false;
      prevIdxRef.current = activeIdx;
      return;
    }
    if (prevIdxRef.current !== activeIdx) {
      prevIdxRef.current = activeIdx;
      snapImmediate(activeIdx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx]);

  const animateToSlot = (fromIdx, toIdx, { momentum = false, velocity = 0 } = {}) => {
    const target = slotsRef.current[toIdx];
    if (!target) return;

    const safeSpeed = Math.max(0.1, Number(speed) || 1);
    stopAnimations();

    if (reducedMotion || fromIdx === toIdx) {
      const spring = { ...SPRING_UI, duration: SPRING_UI.duration / safeSpeed };
      animControlsRef.current = [animate(left, target.l, spring), animate(right, target.r, spring)];
      return;
    }

    if (momentum) {
      const spring = {
        ...SPRING_MOMENTUM,
        duration: SPRING_MOMENTUM.duration / safeSpeed,
        velocity
      };
      animControlsRef.current = [animate(left, target.l, spring), animate(right, target.r, spring)];
      return;
    }

    const stretchRatio = clamp(Number(stretch) || 0, 0, 100) / 100;
    const squashPx = Math.max(0, Number(squash) || 0);
    const uiSpring = { ...SPRING_UI, duration: SPRING_UI.duration / safeSpeed };
    const relaxSpring = { ...SPRING_RELAX, duration: SPRING_RELAX.duration / safeSpeed };

    if (stretchRatio <= 0) {
      animControlsRef.current = [animate(left, target.l, uiSpring), animate(right, target.r, uiSpring)];
      return;
    }

    const movingRight = toIdx > fromIdx;
    const dilateDuration = DILATE / safeSpeed;
    const handoffMs = (HANDOFF * stretchRatio * 1000) / safeSpeed;

    if (movingRight) {
      // Expand leading edge (right) first, then contract trailing edge (left) with squash + relax
      const leadCtrl = animate(right, target.r, {
        duration: dilateDuration,
        ease: EASE_OUT
      });
      animControlsRef.current.push(leadCtrl);

      const t1 = setTimeout(() => {
        const overshoot = Math.min(squashPx, Math.max(0, (target.r - target.l) * 0.25));
        const trailCtrl = animate(left, target.l + overshoot, uiSpring);
        animControlsRef.current.push(trailCtrl);

        if (overshoot > 0) {
          const t2 = setTimeout(() => {
            const relaxCtrl = animate(left, target.l, relaxSpring);
            animControlsRef.current.push(relaxCtrl);
          }, Math.round((SPRING_UI.duration * 0.55 * 1000) / safeSpeed));
          timersRef.current.push(t2);
        }
      }, Math.round(handoffMs));
      timersRef.current.push(t1);
    } else {
      // Moving left: expand leading edge (left) first, then contract trailing edge (right) with squash + relax
      const leadCtrl = animate(left, target.l, {
        duration: dilateDuration,
        ease: EASE_OUT
      });
      animControlsRef.current.push(leadCtrl);

      const t1 = setTimeout(() => {
        const overshoot = Math.min(squashPx, Math.max(0, (target.r - target.l) * 0.25));
        const trailCtrl = animate(right, target.r - overshoot, uiSpring);
        animControlsRef.current.push(trailCtrl);

        if (overshoot > 0) {
          const t2 = setTimeout(() => {
            const relaxCtrl = animate(right, target.r, relaxSpring);
            animControlsRef.current.push(relaxCtrl);
          }, Math.round((SPRING_UI.duration * 0.55 * 1000) / safeSpeed));
          timersRef.current.push(t2);
        }
      }, Math.round(handoffMs));
      timersRef.current.push(t1);
    }
  };

  const commitIndex = (nextIdx, opts = {}) => {
    if (disabled || !normalized.length) return;
    const bounded = clamp(nextIdx, 0, normalized.length - 1);
    const fromIdx = activeIdx;
    const item = normalized[bounded];
    if (!item) return;

    internalNavRef.current = true;
    prevIdxRef.current = bounded;
    if (!isControlled) {
      setInternalIdx(bounded);
    }
    animateToSlot(fromIdx, bounded, opts);
    onChange?.(item.value, bounded);
  };

  const handlePointerDown = e => {
    if (disabled || e.button !== 0) return;
    const inner = innerRef.current;
    if (!inner || !slotsRef.current.length) return;

    const rect = inner.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const curL = left.get();
    const curR = right.get();
    const hitThumb = x >= curL - SLOP && x <= curR + SLOP;

    const targetSlotEl = e.target?.closest?.('[data-rs-index]');
    const clickedIdx = targetSlotEl ? Number(targetSlotEl.getAttribute('data-rs-index')) : nearestSlot(slotsRef.current, x);

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startLocalX: x,
      baseL: curL,
      baseR: curR,
      width: curR - curL,
      canDrag: Boolean(draggable && hitThumb),
      active: false,
      clickedIdx,
      hist: [[performance.now(), e.clientX]]
    };

    if (draggable && hitThumb) {
      try {
        inner.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
  };

  const handlePointerMove = e => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId || !d.canDrag) return;

    const dx = e.clientX - d.startX;
    const now = performance.now();
    d.hist.push([now, e.clientX]);
    if (d.hist.length > 16) d.hist.shift();

    if (!d.active) {
      if (Math.abs(dx) < DEADZONE) return;
      d.active = true;
      stopAnimations();
      setIsDragging(true);
    }

    const totalW = trackWidthRef.current;
    const maxL = Math.max(0, totalW - d.width);
    const rawL = d.baseL + dx;

    let nextL = rawL;
    let nextR = rawL + d.width;

    if (rawL < 0) {
      const resist = rubber(rawL, totalW);
      nextL = Math.max(0, resist * 0.25);
      nextR = Math.max(d.width * 0.65, d.width + resist * 0.5);
    } else if (rawL > maxL) {
      const over = rawL - maxL;
      const resist = rubber(over, totalW);
      nextR = Math.min(totalW, totalW - resist * 0.25);
      nextL = Math.min(totalW - d.width * 0.65, maxL + resist * 0.5);
    }

    left.set(clamp(nextL, 0, totalW));
    right.set(clamp(nextR, 0, totalW));
  };

  const finishPointer = (e, cancelled = false) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;

    const inner = innerRef.current;
    if (inner) {
      try {
        if (inner.hasPointerCapture?.(e.pointerId)) {
          inner.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
    }

    if (d.active) {
      setIsDragging(false);
      if (cancelled) {
        animateToSlot(activeIdx, activeIdx);
        return;
      }
      const now = performance.now();
      const rawV = velocityOf(d.hist, now);
      const v = clamp(rawV, -MAX_VELOCITY, MAX_VELOCITY);
      const center = (left.get() + right.get()) / 2;
      const projected = Math.abs(v) >= FLICK && glide > 0 ? center + project(v, glide) : center;
      const targetIdx = nearestSlot(slotsRef.current, projected);
      const usedMomentum = Math.abs(v) >= FLICK;
      pointerCommittedRef.current = true;
      setTimeout(() => { pointerCommittedRef.current = false; }, 0);
      commitIndex(targetIdx, { momentum: usedMomentum, velocity: v });
      return;
    }

    // Tap (did not drag past deadzone)
    if (!cancelled && Number.isInteger(d.clickedIdx) && d.clickedIdx >= 0 && d.clickedIdx < normalized.length) {
      pointerCommittedRef.current = true;
      setTimeout(() => { pointerCommittedRef.current = false; }, 0);
      commitIndex(d.clickedIdx);
    }
  };

  const handleKeyDown = (e, idx) => {
    if (disabled || !normalized.length) return;
    let nextIdx = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % normalized.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + normalized.length) % normalized.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = normalized.length - 1;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      commitIndex(idx);
      return;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      commitIndex(nextIdx);
      slotRefs.current[nextIdx]?.focus?.();
    }
  };

  const sizeMetrics = SIZES[size] || SIZES.md;

  const trackStyle = {
    '--rs-track': trackColor,
    '--rs-thumb': thumbColor,
    '--rs-text': textColor,
    '--rs-active-text': activeTextColor,
    '--rs-height': `${sizeMetrics.height}px`,
    '--rs-font': `${sizeMetrics.font}px`,
    '--rs-pad': `${sizeMetrics.pad}px`,
    '--rs-min': `${sizeMetrics.min}px`,
    '--rs-radius': `${radius}px`,
    '--rs-inset': `${inset}px`,
    '--rs-thumb-radius': `${thumbRadius}px`
  };

  return (
    <div
      className={`rubber-segment ${equalSlots ? 'rubber-segment--equal' : 'rubber-segment--auto'} ${isDragging ? 'is-dragging' : ''} ${disabled ? 'is-disabled' : ''} ${className}`.trim()}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      style={trackStyle}
    >
      <div
        ref={innerRef}
        className="rubber-segment__inner"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={e => finishPointer(e, false)}
        onPointerCancel={e => finishPointer(e, true)}
      >
        <motion.div
          className="rubber-segment__thumb"
          aria-hidden="true"
          style={{
            x: left,
            width: thumbWidth,
            opacity: measured ? 1 : 0
          }}
        />

        {normalized.map((item, idx) => {
          const isActive = idx === activeIdx;
          const extraProps = (typeof getSlotProps === 'function' ? getSlotProps(item, idx) : null) || {};
          return (
            <button
              key={item.value || idx}
              {...extraProps}
              ref={el => {
                slotRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isActive}
              tabIndex={isActive ? 0 : -1}
              disabled={disabled}
              data-rs-index={idx}
              data-value={item.value}
              className={`rubber-segment__slot ${isActive ? 'is-active' : ''}`}
              onKeyDown={e => handleKeyDown(e, idx)}
              onClick={() => {
                if (pointerCommittedRef.current) {
                  pointerCommittedRef.current = false;
                  return;
                }
                commitIndex(idx);
              }}
            >
              {item.icon ? <span className="rubber-segment__icon">{item.icon}</span> : null}
              <span className="rubber-segment__label">{item.label}</span>
            </button>
          );
        })}

        <motion.div
          className="rubber-segment__active-layer"
          aria-hidden="true"
          style={{
            clipPath,
            opacity: measured ? 1 : 0
          }}
        >
          {normalized.map((item, idx) => (
            <span key={`active-${item.value || idx}`} className="rubber-segment__slot rubber-segment__slot--active">
              {item.icon ? <span className="rubber-segment__icon">{item.icon}</span> : null}
              <span className="rubber-segment__label">{item.label}</span>
            </span>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
