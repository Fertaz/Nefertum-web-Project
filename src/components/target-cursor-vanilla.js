import './TargetCursor.css';

const CORNER_ANGLES = [0, 90, 180, 270];

export function mountTargetCursor(host, options = {}) {
  const {
    targetSelector = '.cursor-target',
    cursorColor = '#ffffff',
    cursorColorOnTarget,
    spinDuration = 5,
    hoverDuration = 0.35,
    parallaxOn = true,
    hideDefaultCursor = true,
    size = 30,
    cornerSize = 8,
    thickness = 2.5,
    padding = 5,
    matchRadius = true,
    dotSize = 5,
    blendMode = 'difference',
    showLabel = true,
    clickEffect = true
  } = options;

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const safeHoverDuration = Math.max(0.05, hoverDuration);
  const safeSize = Math.max(4, size);
  const safeCornerSize = Math.max(2, cornerSize);
  const safeThickness = Math.max(0.5, thickness);
  const safeDotSize = Math.max(0, dotSize);

  let teardownActive = null;

  const mountActive = () => {
    if (teardownActive) return;

    const style = document.createElement('style');
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.className = 'target-cursor';
    root.setAttribute('aria-hidden', 'true');
    root.style.mixBlendMode = blendMode;
    root.style.setProperty('--target-cursor-color', cursorColor);
    root.style.setProperty('--tc-spin-duration', `${spinDuration}s`);
    root.style.setProperty('--tc-hover-duration', `${safeHoverDuration}s`);

    const reticle = document.createElement('div');
    reticle.className = 'target-cursor__reticle';

    const spinner = document.createElement('div');
    spinner.className = 'target-cursor__spinner';

    const corners = CORNER_ANGLES.map(() => {
      const el = document.createElement('span');
      el.className = 'target-cursor__corner';
      el.style.width = `${safeCornerSize}px`;
      el.style.height = `${safeCornerSize}px`;
      el.style.borderWidth = `${safeThickness}px 0 0 ${safeThickness}px`;
      spinner.appendChild(el);
      return el;
    });

    reticle.appendChild(spinner);

    const dot = document.createElement('span');
    dot.className = 'target-cursor__dot';
    dot.style.width = `${safeDotSize}px`;
    dot.style.height = `${safeDotSize}px`;

    const label = document.createElement('span');
    label.className = 'target-cursor__label';

    root.appendChild(reticle);
    root.appendChild(dot);
    root.appendChild(label);
    host.appendChild(root);

    let inside = false;
    let pressed = false;
    let target = null;
    let targetRadius = 0;
    let lastX = 0;
    let lastY = 0;
    let lastLabel = '';
    let scrollRaf = 0;

    const applyHideCursor = () => {
      const rule = hideDefaultCursor && inside ? 'html, html * { cursor: none !important; }' : '';
      if (style.textContent !== rule) style.textContent = rule;
    };

    const updateSpinState = () => {
      const shouldSpin = inside && !target && spinDuration > 0 && !reducedMotionMq.matches;
      root.classList.toggle('is-spinning', shouldSpin);
      root.classList.toggle('is-paused', document.hidden);
    };

    const applyCorners = (halfW, halfH, cornerRadius) => {
      const squeeze = pressed && clickEffect ? 0.86 : 1;
      const w = Math.max(0, halfW) * squeeze;
      const h = Math.max(0, halfH) * squeeze;
      const r = Math.max(0, Math.min(cornerRadius, safeCornerSize));
      const coords = [
        [-w, -h],
        [w, -h],
        [w, h],
        [-w, h]
      ];
      for (let i = 0; i < corners.length; i++) {
        const [lx, ly] = coords[i];
        const corner = corners[i];
        corner.style.transform = `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0) rotate(${CORNER_ANGLES[i]}deg)`;
        corner.style.borderTopLeftRadius = `${r.toFixed(2)}px`;
      }
    };

    const applyDot = () => {
      const dotScale = pressed && clickEffect ? 0.65 : 1;
      dot.style.transform = `translate3d(${lastX}px, ${lastY}px, 0) translate(-50%, -50%) scale(${dotScale})`;
    };

    const updateVisuals = () => {
      root.classList.toggle('is-active', inside);
      applyDot();

      if (target && !target.isConnected) {
        target = null;
      }

      if (target && inside) {
        const rect = target.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const lean = parallaxOn ? 0.08 : 0;
        const rx = cx + (lastX - cx) * lean;
        const ry = cy + (lastY - cy) * lean;
        const halfW = rect.width / 2 + padding;
        const halfH = rect.height / 2 + padding;
        const cornerR = matchRadius ? Math.min(targetRadius + Math.max(0, padding), safeCornerSize) : 0;

        root.classList.add('is-locked');
        reticle.style.transform = `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0)`;
        applyCorners(halfW, halfH, cornerR);

        if (cursorColorOnTarget) {
          root.style.setProperty('--target-cursor-color', cursorColorOnTarget);
        }

        const text = showLabel ? target.getAttribute('data-cursor-label') || '' : '';
        if (text && text !== lastLabel) {
          label.textContent = text;
          lastLabel = text;
        }
        if (text) {
          const left = rx - halfW;
          const top = ry - halfH;
          label.style.transform = `translate3d(${left.toFixed(2)}px, ${(top - 8).toFixed(2)}px, 0) translateY(-100%)`;
          label.style.opacity = '1';
        } else {
          label.style.opacity = '0';
        }
      } else {
        root.classList.remove('is-locked');
        reticle.style.transform = `translate3d(${lastX}px, ${lastY}px, 0)`;
        applyCorners(safeSize / 2, safeSize / 2, Math.min(2, safeCornerSize / 4));
        if (cursorColorOnTarget) {
          root.style.setProperty('--target-cursor-color', cursorColor);
        }
        label.style.opacity = '0';
      }

      updateSpinState();
    };

    const setTarget = next => {
      if (next === target) return;
      target = next;
      if (target) {
        targetRadius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
      }
    };

    const findTarget = (x, y, el) => {
      const node = el || document.elementFromPoint(x, y);
      return node?.closest?.(targetSelector) || null;
    };

    const onPointerMove = e => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!inside) {
        inside = true;
        applyHideCursor();
      }
      setTarget(findTarget(lastX, lastY, e.target));
      updateVisuals();
    };

    const onPointerDown = e => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      pressed = true;
      updateVisuals();
    };

    const onPointerUp = () => {
      if (!pressed) return;
      pressed = false;
      updateVisuals();
    };

    const onLeave = () => {
      inside = false;
      pressed = false;
      setTarget(null);
      applyHideCursor();
      updateVisuals();
    };

    const onScroll = () => {
      if (!inside || scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        if (!inside) return;
        setTarget(findTarget(lastX, lastY, null));
        updateVisuals();
      });
    };

    const onVisibilityChange = () => updateSpinState();

    // Seed resting geometry without running any animation loop
    applyCorners(safeSize / 2, safeSize / 2, Math.min(2, safeCornerSize / 4));

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMotionMq.addEventListener('change', onVisibilityChange);

    teardownActive = () => {
      if (scrollRaf) {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionMq.removeEventListener('change', onVisibilityChange);
      root.remove();
      style.remove();
      teardownActive = null;
    };
  };

  const syncMedia = () => {
    if (finePointer.matches) mountActive();
    else teardownActive?.();
  };

  syncMedia();
  finePointer.addEventListener('change', syncMedia);

  return {
    destroy() {
      finePointer.removeEventListener('change', syncMedia);
      teardownActive?.();
    }
  };
}
