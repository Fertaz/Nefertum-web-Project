import { clamp, nearestSlot, normalizeItems, project, rubber, velocityOf } from './rubber-segment-math.js';
import './RubberSegment.css';

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const EASE_SPRING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_MOMENTUM = 'cubic-bezier(0.34, 1.36, 0.64, 1)';
const DILATE = 0.19;
const HANDOFF = 0.15;
const SPRING_UI_DUR = 0.3;
const SPRING_MOMENTUM_DUR = 0.4;
const SPRING_RELAX_DUR = 0.16;
const FLICK = 110;
const MAX_VELOCITY = 2000;
const DEADZONE = 4;
const SLOP = 10;

const SIZES = {
  sm: { height: 28, font: 12, pad: 10, min: 36 },
  md: { height: 36, font: 13, pad: 14, min: 44 },
  lg: { height: 44, font: 14, pad: 18, min: 48 }
};

function clipPathFor(l, r, w, thumbRadius) {
  if (w <= 0) return `inset(0px 100% 0px 0px round ${thumbRadius}px)`;
  const leftInset = clamp(l, 0, w);
  const rightInset = clamp(w - r, 0, w);
  return `inset(0px ${rightInset}px 0px ${leftInset}px round ${thumbRadius}px)`;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createRubberSegment(host, options = {}) {
  const {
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
    ariaLabel = 'Segmented control'
  } = options;

  const normalized = normalizeItems(items);
  const isControlled = value !== undefined;
  const thumbRadius = Math.max(0, radius - inset);
  const sizeMetrics = SIZES[size] || SIZES.md;

  let activeIdx = (() => {
    const target = isControlled ? value : defaultValue;
    const found = normalized.findIndex(item => item.value === target);
    return found >= 0 ? found : 0;
  })();

  let slots = [];
  let trackWidth = 0;
  let curL = 0;
  let curR = 0;
  let measured = false;
  let drag = null;
  let pointerCommitted = false;
  let pointerCommitTimer = 0;
  let activeAnims = [];

  const root = document.createElement('div');
  root.className = `rubber-segment ${equalSlots ? 'rubber-segment--equal' : 'rubber-segment--auto'}${disabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`;
  root.setAttribute('role', 'radiogroup');
  root.setAttribute('aria-label', ariaLabel);
  if (disabled) root.setAttribute('aria-disabled', 'true');

  const vars = {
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
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);

  const inner = document.createElement('div');
  inner.className = 'rubber-segment__inner';

  const thumb = document.createElement('div');
  thumb.className = 'rubber-segment__thumb';
  thumb.setAttribute('aria-hidden', 'true');
  thumb.style.opacity = '0';

  const activeLayer = document.createElement('div');
  activeLayer.className = 'rubber-segment__active-layer';
  activeLayer.setAttribute('aria-hidden', 'true');
  activeLayer.style.opacity = '0';
  activeLayer.style.clipPath = clipPathFor(0, 0, 0, thumbRadius);

  const slotButtons = [];

  const appendContent = (parent, item) => {
    if (item.icon) {
      const iconEl = document.createElement('span');
      iconEl.className = 'rubber-segment__icon';
      if (typeof item.icon === 'string') iconEl.textContent = item.icon;
      else if (item.icon instanceof Node) iconEl.appendChild(item.icon);
      parent.appendChild(iconEl);
    }
    const labelEl = document.createElement('span');
    labelEl.className = 'rubber-segment__label';
    labelEl.textContent = item.label;
    parent.appendChild(labelEl);
  };

  inner.appendChild(thumb);

  normalized.forEach((item, idx) => {
    const isActive = idx === activeIdx;
    const btn = document.createElement('button');
    const extraProps = (typeof getSlotProps === 'function' ? getSlotProps(item, idx) : null) || {};
    for (const [attr, val] of Object.entries(extraProps)) {
      if (val !== undefined && val !== null) btn.setAttribute(attr, String(val));
    }
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isActive));
    btn.tabIndex = isActive ? 0 : -1;
    if (disabled) btn.disabled = true;
    btn.setAttribute('data-rs-index', String(idx));
    btn.setAttribute('data-value', item.value);
    btn.className = `rubber-segment__slot${isActive ? ' is-active' : ''}`;
    appendContent(btn, item);
    slotButtons.push(btn);
    inner.appendChild(btn);

    const activeSpan = document.createElement('span');
    activeSpan.className = 'rubber-segment__slot rubber-segment__slot--active';
    appendContent(activeSpan, item);
    activeLayer.appendChild(activeSpan);
  });

  inner.appendChild(activeLayer);
  root.appendChild(inner);

  const applyGeometry = (l, r) => {
    curL = l;
    curR = r;
    const w = Math.max(0, r - l);
    thumb.style.transform = `translate3d(${l}px, 0, 0)`;
    thumb.style.width = `${w}px`;
    activeLayer.style.clipPath = clipPathFor(l, r, trackWidth, thumbRadius);
  };

  const stopAnimations = () => {
    for (let i = 0; i < activeAnims.length; i++) {
      try { activeAnims[i].cancel(); } catch (_) {}
    }
    activeAnims = [];
  };

  const syncAria = () => {
    for (let i = 0; i < slotButtons.length; i++) {
      const btn = slotButtons[i];
      const active = i === activeIdx;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
      btn.tabIndex = active ? 0 : -1;
    }
  };

  const snapImmediate = idx => {
    const slot = slots[idx];
    if (!slot) return;
    stopAnimations();
    applyGeometry(slot.l, slot.r);
  };

  const measureSlots = () => {
    const width = inner.clientWidth;
    if (width <= 0) return;

    slots = normalized.map((_, idx) => {
      const btn = slotButtons[idx];
      if (!btn) return { l: 0, r: 0 };
      const l = btn.offsetLeft;
      return { l, r: l + btn.offsetWidth };
    });
    trackWidth = width;

    if (!drag?.active) {
      const slot = slots[activeIdx] || slots[0];
      if (slot) {
        applyGeometry(slot.l, slot.r);
        if (!measured) {
          measured = true;
          thumb.style.opacity = '1';
          activeLayer.style.opacity = '1';
        }
      }
    }
  };

  const animateToSlot = (fromIdx, toIdx, { momentum = false } = {}) => {
    const target = slots[toIdx];
    if (!target) return;

    const startL = curL;
    const startR = curR;
    const endL = target.l;
    const endR = target.r;
    const startW = Math.max(0, startR - startL);

    stopAnimations();
    applyGeometry(endL, endR);

    if (typeof thumb.animate !== 'function' || prefersReducedMotion()) {
      return;
    }

    const safeSpeed = Math.max(0.1, Number(speed) || 1);
    const stretchRatio = clamp(Number(stretch) || 0, 0, 100) / 100;
    const squashPx = Math.max(0, Number(squash) || 0);

    if (fromIdx === toIdx) {
      const durMs = Math.round((SPRING_UI_DUR * 1000) / safeSpeed);
      if (Math.abs(startL - endL) < 0.5 && Math.abs(startR - endR) < 0.5) return;
      activeAnims.push(
        thumb.animate(
          [
            { transform: `translate3d(${startL}px, 0, 0)`, width: `${startW}px` },
            { transform: `translate3d(${endL}px, 0, 0)`, width: `${Math.max(0, endR - endL)}px` }
          ],
          { duration: durMs, easing: EASE_SPRING }
        ),
        activeLayer.animate(
          [
            { clipPath: clipPathFor(startL, startR, trackWidth, thumbRadius) },
            { clipPath: clipPathFor(endL, endR, trackWidth, thumbRadius) }
          ],
          { duration: durMs, easing: EASE_SPRING }
        )
      );
      return;
    }

    if (momentum) {
      const durMs = Math.round((SPRING_MOMENTUM_DUR * 1000) / safeSpeed);
      activeAnims.push(
        thumb.animate(
          [
            { transform: `translate3d(${startL}px, 0, 0)`, width: `${startW}px` },
            { transform: `translate3d(${endL}px, 0, 0)`, width: `${Math.max(0, endR - endL)}px` }
          ],
          { duration: durMs, easing: EASE_MOMENTUM }
        ),
        activeLayer.animate(
          [
            { clipPath: clipPathFor(startL, startR, trackWidth, thumbRadius) },
            { clipPath: clipPathFor(endL, endR, trackWidth, thumbRadius) }
          ],
          { duration: durMs, easing: EASE_MOMENTUM }
        )
      );
      return;
    }

    if (stretchRatio <= 0) {
      const durMs = Math.round((SPRING_UI_DUR * 1000) / safeSpeed);
      activeAnims.push(
        thumb.animate(
          [
            { transform: `translate3d(${startL}px, 0, 0)`, width: `${startW}px` },
            { transform: `translate3d(${endL}px, 0, 0)`, width: `${Math.max(0, endR - endL)}px` }
          ],
          { duration: durMs, easing: EASE_SPRING }
        ),
        activeLayer.animate(
          [
            { clipPath: clipPathFor(startL, startR, trackWidth, thumbRadius) },
            { clipPath: clipPathFor(endL, endR, trackWidth, thumbRadius) }
          ],
          { duration: durMs, easing: EASE_SPRING }
        )
      );
      return;
    }

    const movingRight = endL > startL || (endL === startL && endR > startR);
    const totalMs = Math.round(((DILATE + HANDOFF * stretchRatio + SPRING_RELAX_DUR) * 1000) / safeSpeed);
    const overshoot = Math.min(squashPx, Math.max(0, (endR - endL) * 0.25));
    const midOffset = clamp(0.42 * stretchRatio, 0.2, 0.48);

    const midL = movingRight
      ? startL + (endL - startL) * 0.12
      : endL;
    const midR = movingRight
      ? endR
      : startR - (startR - endR) * 0.12;

    const sqL = movingRight ? endL + overshoot : endL;
    const sqR = movingRight ? endR : endR - overshoot;

    const finalW = Math.max(0, endR - endL);
    const thumbFrames = [
      { transform: `translate3d(${startL}px, 0, 0)`, width: `${startW}px`, easing: EASE_OUT },
      { offset: midOffset, transform: `translate3d(${midL}px, 0, 0)`, width: `${Math.max(0, midR - midL)}px`, easing: EASE_SPRING }
    ];
    const clipFrames = [
      { clipPath: clipPathFor(startL, startR, trackWidth, thumbRadius), easing: EASE_OUT },
      { offset: midOffset, clipPath: clipPathFor(midL, midR, trackWidth, thumbRadius), easing: EASE_SPRING }
    ];

    if (overshoot > 0) {
      thumbFrames.push({
        offset: 0.78,
        transform: `translate3d(${sqL}px, 0, 0)`,
        width: `${Math.max(0, sqR - sqL)}px`,
        easing: EASE_SPRING
      });
      clipFrames.push({
        offset: 0.78,
        clipPath: clipPathFor(sqL, sqR, trackWidth, thumbRadius),
        easing: EASE_SPRING
      });
    }

    thumbFrames.push({ transform: `translate3d(${endL}px, 0, 0)`, width: `${finalW}px` });
    clipFrames.push({ clipPath: clipPathFor(endL, endR, trackWidth, thumbRadius) });

    activeAnims.push(
      thumb.animate(thumbFrames, { duration: totalMs }),
      activeLayer.animate(clipFrames, { duration: totalMs })
    );
  };

  const commitIndex = (nextIdx, opts = {}) => {
    if (disabled || !normalized.length) return;
    const bounded = clamp(nextIdx, 0, normalized.length - 1);
    const fromIdx = activeIdx;
    const item = normalized[bounded];
    if (!item) return;

    activeIdx = bounded;
    syncAria();
    animateToSlot(fromIdx, bounded, opts);
    if (typeof onChange === 'function') onChange(item.value, bounded);
  };

  const onPointerDown = e => {
    if (disabled || e.button !== 0) return;
    if (!slots.length) measureSlots();
    if (!slots.length) return;

    const rect = inner.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const hitThumb = x >= curL - SLOP && x <= curR + SLOP;
    const targetSlotEl = e.target?.closest?.('[data-rs-index]');
    const clickedIdx = targetSlotEl ? Number(targetSlotEl.getAttribute('data-rs-index')) : nearestSlot(slots, x);

    drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      baseL: curL,
      baseR: curR,
      width: curR - curL,
      canDrag: Boolean(draggable && hitThumb),
      active: false,
      clickedIdx,
      hist: [[performance.now(), e.clientX]]
    };

    if (draggable && hitThumb) {
      try { inner.setPointerCapture(e.pointerId); } catch (_) {}
    }
  };

  const onPointerMove = e => {
    if (!drag || drag.pointerId !== e.pointerId || !drag.canDrag) return;
    const dx = e.clientX - drag.startX;
    const now = performance.now();
    drag.hist.push([now, e.clientX]);
    if (drag.hist.length > 16) drag.hist.shift();

    if (!drag.active) {
      if (Math.abs(dx) < DEADZONE) return;
      drag.active = true;
      stopAnimations();
      root.classList.add('is-dragging');
    }

    const totalW = trackWidth;
    const maxL = Math.max(0, totalW - drag.width);
    const rawL = drag.baseL + dx;

    let nextL = rawL;
    let nextR = rawL + drag.width;

    if (rawL < 0) {
      const resist = rubber(rawL, totalW);
      nextL = Math.max(0, resist * 0.25);
      nextR = Math.max(drag.width * 0.65, drag.width + resist * 0.5);
    } else if (rawL > maxL) {
      const over = rawL - maxL;
      const resist = rubber(over, totalW);
      nextR = Math.min(totalW, totalW - resist * 0.25);
      nextL = Math.min(totalW - drag.width * 0.65, maxL + resist * 0.5);
    }

    applyGeometry(clamp(nextL, 0, totalW), clamp(nextR, 0, totalW));
  };

  const markPointerCommitted = () => {
    pointerCommitted = true;
    if (pointerCommitTimer) clearTimeout(pointerCommitTimer);
    pointerCommitTimer = setTimeout(() => {
      pointerCommitted = false;
      pointerCommitTimer = 0;
    }, 0);
  };

  const finishPointer = (e, cancelled) => {
    const d = drag;
    if (!d || d.pointerId !== e.pointerId) return;
    drag = null;

    try {
      if (inner.hasPointerCapture?.(e.pointerId)) inner.releasePointerCapture(e.pointerId);
    } catch (_) {}

    if (d.active) {
      root.classList.remove('is-dragging');
      if (cancelled) {
        animateToSlot(activeIdx, activeIdx);
        return;
      }
      const now = performance.now();
      const v = clamp(velocityOf(d.hist, now), -MAX_VELOCITY, MAX_VELOCITY);
      const center = (curL + curR) / 2;
      const projected = Math.abs(v) >= FLICK && glide > 0 ? center + project(v, glide) : center;
      const targetIdx = nearestSlot(slots, projected);
      const usedMomentum = Math.abs(v) >= FLICK;
      markPointerCommitted();
      commitIndex(targetIdx, { momentum: usedMomentum, velocity: v });
      return;
    }

    if (!cancelled && Number.isInteger(d.clickedIdx) && d.clickedIdx >= 0 && d.clickedIdx < normalized.length) {
      markPointerCommitted();
      commitIndex(d.clickedIdx);
    }
  };

  const onPointerUp = e => finishPointer(e, false);
  const onPointerCancel = e => finishPointer(e, true);

  const onKeyDown = e => {
    if (disabled || !normalized.length) return;
    const btn = e.target?.closest?.('[data-rs-index]');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-rs-index'));
    if (!Number.isInteger(idx)) return;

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
      slotButtons[nextIdx]?.focus?.();
    }
  };

  const onClick = e => {
    const btn = e.target?.closest?.('[data-rs-index]');
    if (!btn) return;
    if (pointerCommitted) {
      pointerCommitted = false;
      if (pointerCommitTimer) {
        clearTimeout(pointerCommitTimer);
        pointerCommitTimer = 0;
      }
      return;
    }
    const idx = Number(btn.getAttribute('data-rs-index'));
    if (Number.isInteger(idx)) commitIndex(idx);
  };

  inner.addEventListener('pointerdown', onPointerDown);
  inner.addEventListener('pointermove', onPointerMove);
  inner.addEventListener('pointerup', onPointerUp);
  inner.addEventListener('pointercancel', onPointerCancel);
  inner.addEventListener('keydown', onKeyDown);
  inner.addEventListener('click', onClick);

  host.replaceChildren(root);
  measureSlots();

  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => measureSlots())
    : null;
  ro?.observe(inner);

  return {
    element: root,
    getValue() {
      return normalized[activeIdx]?.value ?? '';
    },
    setValue(nextVal, { animate = false } = {}) {
      const idx = normalized.findIndex(item => item.value === nextVal);
      if (idx < 0 || idx === activeIdx) return;
      const fromIdx = activeIdx;
      activeIdx = idx;
      syncAria();
      if (animate) animateToSlot(fromIdx, idx);
      else snapImmediate(idx);
    },
    measure: measureSlots,
    destroy() {
      stopAnimations();
      if (pointerCommitTimer) clearTimeout(pointerCommitTimer);
      ro?.disconnect();
      inner.removeEventListener('pointerdown', onPointerDown);
      inner.removeEventListener('pointermove', onPointerMove);
      inner.removeEventListener('pointerup', onPointerUp);
      inner.removeEventListener('pointercancel', onPointerCancel);
      inner.removeEventListener('keydown', onKeyDown);
      inner.removeEventListener('click', onClick);
      root.remove();
    }
  };
}
