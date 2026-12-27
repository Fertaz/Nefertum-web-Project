/**
 * NEFERTUM — Motion & Choreography Engine
 * Implements the full signature animation language:
 *  1. Split-letter Obsidian intro curtain with live 0→100 counter & hero reveal
 *  2. Hero pointer parallax & scroll-scrubbed depth
 *  3. Split-word display heading reveals & staggered card entrances
 *  4. Craft manifesto frame expansion, photo de-zoom & progressive word lighting
 *  5. Three value pillars fan-in convergence
 *  6. Four portrait range cards stagger & internal scroll parallax
 *  7. Editorial feature curtain-wipe reveals (--cover: 1 → 0) & image parallax
 *  8. Staggered gallery tile rise & horizontal scroll drift
 *  9. Velocity-reactive bidirectional patron reviews marquee & 0.0→4.9 counter
 * 10. Promise statement progressive word illumination & springy inline photo pop
 * 11. Monumental footer NEFERTUM letter-by-letter rise
 * 12. Magnetic pill buttons on desktop hover pointers
 */

import {
  clamp,
  lerp,
  easeOutExpo,
  easeInOutExpo,
  easeOutPower3,
  computeScrollProgress
} from './editorial-motion-math.js';

function prefersReducedMotion() {
  return Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function isOverlayHash() {
  const h = window.location.hash || '';
  return h.startsWith('#/explore') || h.startsWith('#/product/');
}

function isOverlayCoveringStorefront() {
  return Boolean(
    document.getElementById('nf-explore-overlay')?.classList.contains('is-active') ||
    document.getElementById('nf-pdp-overlay')?.classList.contains('is-active')
  );
}

function isStorefrontPaused() {
  return Boolean(document.hidden || isOverlayCoveringStorefront());
}

function isAutostart() {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch (_) {
    return false;
  }
}

function animateTween({ duration, ease = easeOutExpo, onUpdate, onComplete }) {
  let start = null;
  let rafId = 0;
  let stopped = false;

  function step(now) {
    if (stopped) return;
    if (start === null) start = now;
    const raw = clamp((now - start) / Math.max(1, duration), 0, 1);
    onUpdate(ease(raw), raw);
    if (raw < 1) {
      rafId = requestAnimationFrame(step);
    } else if (onComplete) {
      onComplete();
    }
  }
  rafId = requestAnimationFrame(step);
  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}

function nextPaintFrames(fn) {
  requestAnimationFrame(() => {
    requestAnimationFrame(fn);
  });
}

function waitMs(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function animateNumber(el, { from = 0, to = 30, duration = 1400, decimals = 0, ease = easeOutPower3 }) {
  if (!el) return;
  return animateTween({
    duration,
    ease,
    onUpdate: v => {
      const current = from + (to - from) * v;
      el.textContent = decimals > 0 ? current.toFixed(decimals) : String(Math.round(current));
    }
  });
}

// ============================================================================
// 1. CINEMATIC INTRO CURTAIN + HERO ENTRANCE CHOREOGRAPHY
// ============================================================================
function initIntroChoreography() {
  const loader = document.getElementById('nefertum-loader');
  const heroMedia = document.querySelector('.s-hero__media');
  const heroImg = document.querySelector('.s-hero__media img');
  const nav = document.getElementById('site-nav');
  const statCounter = document.getElementById('hero-stat-counter');
  const skipBtn = document.getElementById('btn-skip-intro');

  let failsafeTimer = 0;
  const finishImmediately = () => {
    clearTimeout(failsafeTimer);
    document.body.classList.remove('is-intro-locked', 'is-hero-pending');
    document.body.classList.add('is-hero-ready');
    if (loader && loader.parentNode) loader.remove();
    if (heroImg) {
      heroImg.style.transform = 'scale(1.04)';
    }
    if (nav) {
      nav.style.transform = '';
      nav.style.opacity = '';
    }
    if (statCounter) statCounter.textContent = '30';
    document.dispatchEvent(new CustomEvent('nefertum:intro-complete'));
  };

  if (!loader || prefersReducedMotion() || isAutostart()) {
    finishImmediately();
    return;
  }

  let aborted = false;
  const abortIntro = () => {
    if (aborted) return;
    aborted = true;
    finishImmediately();
  };

  skipBtn?.addEventListener('click', abortIntro);
  loader.addEventListener('click', e => {
    if (e.target === loader) abortIntro();
  });

  // Safety net: never leave the intro curtain stuck in any browser engine
  failsafeTimer = setTimeout(() => {
    if (!aborted && loader.parentNode) {
      abortIntro();
    }
  }, 5500);

  document.body.classList.add('is-intro-locked', 'is-hero-pending');
  if (heroImg) {
    heroImg.style.transform = 'scale(1.32)';
  }

  const letters = Array.from(loader.querySelectorAll('.s-loader__word span'));
  const countEl = loader.querySelector('[data-loader-count]');
  const progressBar = loader.querySelector('.s-loader__bar-fill');
  const heroDecode = heroImg && typeof heroImg.decode === 'function'
    ? heroImg.decode().catch(() => {})
    : Promise.resolve();

  // Assign stagger delays BEFORE forcing layout and toggling .is-letters-in
  // so Firefox/Edge/Brave/Opera GX never coalesce initial and target frames.
  letters.forEach((span, i) => {
    span.style.transitionDelay = `${i * 55}ms`;
  });
  void loader.offsetHeight;

  // Step 1: Reveal NEFERTUM split letters + count 0 → 100 on committed paint frame
  nextPaintFrames(() => {
    if (aborted) return;
    loader.classList.add('is-letters-in');

    animateTween({
      duration: 1050,
      ease: easeInOutExpo,
      onUpdate: v => {
        if (aborted) return;
        const pct = Math.round(v * 100);
        if (countEl) countEl.textContent = String(pct).padStart(2, '0');
        if (progressBar) progressBar.style.transform = `scaleX(${v.toFixed(4)})`;
      },
      onComplete: async () => {
        if (aborted) return;
        await Promise.race([heroDecode, waitMs(450)]);
        if (aborted) return;

        // Step 2: Sweep letters upward out of mask
        letters.forEach((span, i) => {
          span.style.transitionDelay = `${i * 35}ms`;
        });
        void loader.offsetHeight;
        loader.classList.add('is-letters-out');
        await waitMs(460);
        if (aborted) return;

        // Step 3: Lift Obsidian curtain upward + trigger synchronized Hero reveal
        loader.classList.add('is-lifting');
        document.body.classList.remove('is-intro-locked');
        document.dispatchEvent(new CustomEvent('nefertum:intro-complete'));

        // Start hero choreography slightly overlapping the curtain lift
        await waitMs(180);
        if (aborted) return;
        void document.body.offsetHeight;
        document.body.classList.remove('is-hero-pending');
        document.body.classList.add('is-hero-ready');

        if (heroImg) {
          animateTween({
            duration: 1800,
            ease: easeOutExpo,
            onUpdate: v => {
              const s = lerp(1.32, 1.04, v);
              heroImg.dataset.baseScale = String(s);
              if (heroMedia && !heroMedia.dataset.pointerActive) {
                heroImg.style.transform = `scale(${s.toFixed(4)})`;
              }
            }
          });
        }

        if (statCounter) {
          statCounter.textContent = '0';
          setTimeout(() => {
            animateNumber(statCounter, { from: 0, to: 30, duration: 1450, ease: easeOutPower3 });
          }, 220);
        }

        await waitMs(980);
        clearTimeout(failsafeTimer);
        if (!aborted && loader.parentNode) {
          loader.remove();
        }
      }
    });
  });
}

// ============================================================================
// 2. HERO POINTER PARALLAX + SCROLL SCRUB
// ============================================================================
function initHeroMotion() {
  const hero = document.querySelector('.s-hero');
  const heroMedia = document.querySelector('.s-hero__media');
  const heroImg = document.querySelector('.s-hero__media img');
  const heroCopy = document.querySelector('.s-hero__copy');
  if (!hero || !heroMedia || !heroImg || prefersReducedMotion()) return;

  const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const POINTER_LERP = 0.22;
  const POINTER_EPSILON = 0.3;
  const POINTER_MAX_TAIL_FRAMES = 14;
  let targetX = 0;
  let targetY = 0;
  let curX = 0;
  let curY = 0;
  let tailFrames = 0;
  let pointerRaf = 0;

  const cancelPointerRaf = () => {
    if (pointerRaf) {
      cancelAnimationFrame(pointerRaf);
      pointerRaf = 0;
    }
  };

  const tickPointer = () => {
    if (isStorefrontPaused() || prefersReducedMotion()) {
      pointerRaf = 0;
      return;
    }
    tailFrames++;
    curX = lerp(curX, targetX, POINTER_LERP);
    curY = lerp(curY, targetY, POINTER_LERP);
    const settled =
      tailFrames >= POINTER_MAX_TAIL_FRAMES ||
      (Math.abs(curX - targetX) <= POINTER_EPSILON && Math.abs(curY - targetY) <= POINTER_EPSILON);
    if (settled) {
      curX = targetX;
      curY = targetY;
    }
    const baseScale = parseFloat(heroImg.dataset.baseScale || '1.04');
    heroImg.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0) scale(${baseScale.toFixed(4)})`;
    if (!settled) {
      pointerRaf = requestAnimationFrame(tickPointer);
    } else {
      pointerRaf = 0;
      if (targetX === 0 && targetY === 0) {
        delete heroMedia.dataset.pointerActive;
      }
    }
  };

  if (finePointer) {
    hero.addEventListener('pointermove', e => {
      if (isStorefrontPaused() || prefersReducedMotion()) {
        cancelPointerRaf();
        return;
      }
      const r = hero.getBoundingClientRect();
      targetX = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * -14;
      targetY = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * -9;
      tailFrames = 0;
      heroMedia.dataset.pointerActive = '1';
      if (!pointerRaf) pointerRaf = requestAnimationFrame(tickPointer);
    });
    hero.addEventListener('pointerleave', () => {
      if (isStorefrontPaused() || prefersReducedMotion()) {
        cancelPointerRaf();
        return;
      }
      targetX = 0;
      targetY = 0;
      tailFrames = 0;
      if (!pointerRaf) pointerRaf = requestAnimationFrame(tickPointer);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelPointerRaf();
    });
  }

  return () => {
    const rect = hero.getBoundingClientRect();
    const h = Math.max(1, rect.height);
    const p = clamp(-rect.top / h, 0, 1);
    heroMedia.style.transform = `translate3d(0, ${(p * 16).toFixed(2)}%, 0)`;
    if (heroCopy && document.body.classList.contains('is-hero-ready')) {
      heroCopy.style.transform = `translate3d(0, ${(-p * 72).toFixed(1)}px, 0)`;
      heroCopy.style.opacity = String(clamp(1 - p * 0.88, 0.12, 1).toFixed(3));
    }
  };
}

// ============================================================================
// 3. SPLIT-WORD DISPLAY HEADINGS & INTERSECTION REVEALS
// ============================================================================
function splitHeadingWords(el) {
  if (!el || el.dataset.splitDone) return;
  el.dataset.splitDone = '1';
  let idx = 0;

  const walk = node => {
    if (node.nodeType === Node.TEXT_NODE) {
      const parts = node.textContent.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      parts.forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const outer = document.createElement('span');
          outer.className = 's-wmask';
          const inner = document.createElement('span');
          inner.className = 's-wmask__in';
          inner.style.setProperty('--w-delay', `${Math.min(idx * 45, 420)}ms`);
          inner.textContent = part;
          idx++;
          outer.appendChild(inner);
          frag.appendChild(outer);
        }
      });
      node.parentNode.replaceChild(frag, node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.tagName === 'BR') return;
      if (node.classList.contains('s-spark')) {
        node.style.setProperty('--w-delay', `${Math.min(idx * 45, 420)}ms`);
        idx++;
        return;
      }
      Array.from(node.childNodes).forEach(walk);
    }
  };
  walk(el);
}

const REVEAL_SELECTOR =
  '[data-split-reveal], [data-reveal], [data-curtain], .s-values__grid, .s-cats__grid, .s-gallery__track, .s-carousel-wrap, .s-footer__wordmark';

let activeRevealSweep = null;
let syncPendingRevealTargets = null;

export function refreshScrollReveals() {
  document.querySelectorAll('.s-carousel-wrap .s-card').forEach((card, i) => {
    card.style.setProperty('--card-idx', String(Math.min(i, 5)));
  });
  if (typeof syncPendingRevealTargets === 'function') {
    syncPendingRevealTargets();
  }
  if (typeof activeRevealSweep === 'function') {
    activeRevealSweep();
  }
}

function initScrollReveals() {
  const reduced = prefersReducedMotion();

  const splitTargets = Array.from(document.querySelectorAll('[data-split-reveal]'));
  splitTargets.forEach(el => {
    splitHeadingWords(el);
    if (reduced) el.classList.add('is-revealed');
  });

  const revealTargets = Array.from(document.querySelectorAll(REVEAL_SELECTOR));

  if (reduced || typeof IntersectionObserver === 'undefined') {
    revealTargets.forEach(el => el.classList.add('is-revealed'));
    return;
  }

  // Assign subtle stagger index to initial carousel product cards
  document.querySelectorAll('.s-carousel-wrap .s-card').forEach((card, i) => {
    card.style.setProperty('--card-idx', String(Math.min(i, 5)));
  });

  document.body.classList.add('has-scroll-reveals');
  // Flush hidden initial state so below-the-fold sections animate when revealed
  void document.body.offsetHeight;

  const pendingTargets = new Set(revealTargets);

  const revealElement = (el, observer) => {
    if (!el || el.classList.contains('is-revealed')) {
      pendingTargets.delete(el);
      return;
    }
    el.classList.add('is-revealed');
    pendingTargets.delete(el);
    if (observer) {
      try { observer.unobserve(el); } catch (_) {}
    }
  };

  syncPendingRevealTargets = () => {
    document.querySelectorAll(REVEAL_SELECTOR).forEach(el => {
      if (!el.classList.contains('is-revealed')) pendingTargets.add(el);
    });
  };

  let io = null;
  try {
    io = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting && entry.intersectionRatio <= 0) return;
          revealElement(entry.target, io);
        });
      },
      // Pixel rootMargin + 0.01 threshold prevents missed triggers on tall grids
      // in Firefox, Edge, Opera GX, and Brave
      { threshold: 0.01, rootMargin: '0px 0px -24px 0px' }
    );
    revealTargets.forEach(el => io.observe(el));
  } catch (_) {
    // Progressive enhancement: never leave content hidden if IO throws
    revealTargets.forEach(el => el.classList.add('is-revealed'));
    return;
  }

  // Geometric fallback sweep: reveals any target currently inside or scrolled
  // past the viewport even if IntersectionObserver missed a frame or anchor jump.
  let sweepScheduled = false;
  const sweepVisible = () => {
    sweepScheduled = false;
    if (isStorefrontPaused() || pendingTargets.size === 0) return;
    const vh = window.innerHeight || document.documentElement.clientHeight || 900;
    const triggerBottom = vh * 0.96;
    const toReveal = [];
    // Batch all layout reads before class writes to avoid forced reflow thrashing.
    for (const el of pendingTargets) {
      if (!el.isConnected || el.classList.contains('is-revealed')) {
        pendingTargets.delete(el);
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if ((rect.top <= triggerBottom && rect.bottom >= -40) || rect.bottom < 0) {
        toReveal.push(el);
      }
    }
    for (const el of toReveal) {
      revealElement(el, io);
    }
  };

  const scheduleSweep = () => {
    if (sweepScheduled || isStorefrontPaused() || isOverlayHash() || pendingTargets.size === 0) return;
    sweepScheduled = true;
    requestAnimationFrame(sweepVisible);
  };

  const onHashChangeSweep = () => {
    // Allow closing #/explore or #/product/ to schedule a sweep even if this
    // handler runs before explore.js removes .is-active synchronously.
    if (sweepScheduled || document.hidden || isOverlayHash() || pendingTargets.size === 0) return;
    sweepScheduled = true;
    requestAnimationFrame(sweepVisible);
  };

  activeRevealSweep = scheduleSweep;

  // Sweep once after initial paint, after intro curtain lifts, and on scroll/resize/hash
  nextPaintFrames(scheduleSweep);
  document.addEventListener('nefertum:intro-complete', () => nextPaintFrames(scheduleSweep));
  window.addEventListener('scroll', scheduleSweep, { passive: true });
  window.addEventListener('resize', scheduleSweep, { passive: true });
  window.addEventListener('hashchange', onHashChangeSweep, { passive: true });

  // Reviews 0.0 → 4.9 score count-up on enter
  const reviewsBox = document.querySelector('.s-reviews__box');
  const scoreEl = document.getElementById('reviews-avg-score');
  if (reviewsBox && scoreEl) {
    const scoreTextNode = scoreEl.firstChild;
    if (scoreTextNode && scoreTextNode.nodeType === Node.TEXT_NODE) {
      const targetVal = parseFloat(scoreTextNode.textContent) || 4.9;
      let scoreAnimated = false;
      const runScoreAnim = () => {
        if (scoreAnimated) return;
        scoreAnimated = true;
        scoreTextNode.textContent = '0.0';
        animateTween({
          duration: 1600,
          ease: easeOutPower3,
          onUpdate: v => {
            scoreTextNode.textContent = (targetVal * v).toFixed(1);
          }
        });
      };
      try {
        const rio = new IntersectionObserver(
          entries => {
            entries.forEach(entry => {
              if (!entry.isIntersecting) return;
              runScoreAnim();
              rio.unobserve(entry.target);
            });
          },
          { threshold: 0.1 }
        );
        rio.observe(reviewsBox);
      } catch (_) {
        scoreTextNode.textContent = targetVal.toFixed(1);
      }
    }
  }
}

// ============================================================================
// 4. CRAFT MANIFESTO FRAME SCALE + PHOTO DE-ZOOM + PROGRESSIVE WORD LIGHTING
// ============================================================================
function initCraftScrollEngine() {
  const section = document.querySelector('.s-craft');
  const frame = document.querySelector('.s-craft__frame');
  const img = document.querySelector('.s-craft__frame img');
  const textEl = document.getElementById('craft-manifesto');
  if (!section || !frame || !textEl) return null;

  // Ensure words are wrapped (safe if called once)
  if (!textEl.querySelector('.s-craft__word')) {
    const wrapWords = node => {
      if (node.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
          } else {
            const span = document.createElement('span');
            span.className = 's-craft__word';
            span.textContent = part;
            frag.appendChild(span);
          }
        });
        node.parentNode.replaceChild(frag, node);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        Array.from(node.childNodes).forEach(wrapWords);
      }
    };
    wrapWords(textEl);
  }

  const words = Array.from(textEl.querySelectorAll('.s-craft__word'));
  const reduced = prefersReducedMotion();

  if (reduced) {
    words.forEach(w => {
      w.style.opacity = '1';
      w.classList.add('is-lit');
    });
    return null;
  }

  return () => {
    const rect = frame.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    const enterP = computeScrollProgress(rect.top, rect.height * 0.4, vh, 1.02, 0.25);
    const frameScale = lerp(0.9, 1, easeOutPower3(enterP));
    const imgScale = lerp(1.24, 1.0, enterP);
    frame.style.transform = `scale(${frameScale.toFixed(4)})`;
    if (img) img.style.transform = `scale(${imgScale.toFixed(4)})`;

    const wordP = clamp((vh * 0.85 - rect.top) / (vh * 0.68), 0.14, 1);
    const litFloat = wordP * words.length;
    words.forEach((w, idx) => {
      const local = clamp(litFloat - idx, 0, 1);
      w.style.opacity = (0.76 + 0.24 * local).toFixed(3);
      w.classList.toggle('is-lit', local > 0.45);
    });
  };
}

// ============================================================================
// 5. RANGE PORTRAITS + FEATURE PARALLAX + GALLERY DRIFT
// ============================================================================
function initSectionParallax() {
  if (prefersReducedMotion()) return null;

  const catCards = Array.from(document.querySelectorAll('.s-cat-card'));
  const featureMedia = Array.from(document.querySelectorAll('.s-feature__media'));
  const gallerySection = document.getElementById('gallery');
  const galleryTrack = document.getElementById('gallery-track');

  return () => {
    const vh = window.innerHeight || 900;

    catCards.forEach(card => {
      const img = card.querySelector('img');
      if (!img) return;
      const r = card.getBoundingClientRect();
      if (r.bottom < -60 || r.top > vh + 60) return;
      const p = computeScrollProgress(r.top, r.height, vh, 1, 0);
      const yPct = lerp(-6, 6, p);
      img.style.setProperty('--parallax-y', `${yPct.toFixed(2)}%`);
    });

    featureMedia.forEach(box => {
      const img = box.querySelector('img');
      if (!img) return;
      const r = box.getBoundingClientRect();
      if (r.bottom < -80 || r.top > vh + 80) return;
      const p = computeScrollProgress(r.top, r.height, vh, 1, 0);
      const yPct = lerp(-9, 3, p);
      const sc = lerp(1.13, 1.02, p);
      img.style.transform = `translate3d(0, ${yPct.toFixed(2)}%, 0) scale(${sc.toFixed(4)})`;
    });

    if (gallerySection && galleryTrack && window.innerWidth > 760) {
      const r = gallerySection.getBoundingClientRect();
      if (r.bottom >= -80 && r.top <= vh + 80) {
        const p = computeScrollProgress(r.top, r.height, vh, 1, 0);
        const shift = lerp(42, -42, p);
        galleryTrack.style.setProperty('--gal-shift', `${shift.toFixed(1)}px`);
      }
    }
  };
}

// ============================================================================
// 6. PROMISE STATEMENT — PROGRESSIVE WORD LIGHTING + INLINE PHOTO POP
// ============================================================================
function initPromiseScrollEngine() {
  const promiseEl = document.querySelector('.s-promise__text');
  if (!promiseEl) return null;

  const tokens = [];
  const walk = node => {
    if (node.nodeType === Node.TEXT_NODE) {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
        } else {
          const span = document.createElement('span');
          span.className = 's-promise__word';
          span.textContent = part;
          tokens.push({ el: span, isPill: false });
          frag.appendChild(span);
        }
      });
      node.parentNode.replaceChild(frag, node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.classList.contains('s-inline-pill')) {
        tokens.push({ el: node, isPill: true });
        return;
      }
      Array.from(node.childNodes).forEach(walk);
    }
  };
  walk(promiseEl);

  if (prefersReducedMotion()) {
    tokens.forEach(t => {
      t.el.style.opacity = '1';
      t.el.style.transform = 'none';
    });
    return null;
  }

  return () => {
    const rect = promiseEl.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    const p = clamp((vh * 0.88 - rect.top) / (vh * 0.56), 0, 1);
    const total = Math.max(1, tokens.length);

    tokens.forEach((tok, idx) => {
      const start = (idx / total) * 0.78;
      const local = clamp((p - start) / 0.24, 0, 1);
      if (tok.isPill) {
        const s = easeOutPower3(local);
        const rot = lerp(-6, 0, easeOutExpo(local));
        tok.el.style.transform = `scale(${Math.max(0.85, s).toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
        tok.el.style.opacity = local > 0.02 ? '1' : '0.85';
      } else {
        tok.el.classList.toggle('is-lit', local > 0.35);
        tok.el.style.opacity = '1';
      }
    });
  };
}

// ============================================================================
// 7. MONUMENTAL FOOTER WORDMARK LETTER RISE
// ============================================================================
function initFooterWordmark() {
  const wordmark = document.querySelector('.s-footer__wordmark');
  if (!wordmark || wordmark.dataset.lettersSplit) return;
  wordmark.dataset.lettersSplit = '1';
  const chars = (wordmark.textContent || 'NEFERTUM').trim().split('');
  wordmark.textContent = '';
  chars.forEach((ch, idx) => {
    const span = document.createElement('span');
    span.className = 's-footchar';
    span.style.setProperty('--char-delay', `${idx * 55}ms`);
    span.textContent = ch;
    wordmark.appendChild(span);
  });
}

// ============================================================================
// 9. MAGNETIC PILL BUTTONS (DESKTOP HOVER POINTERS)
// ============================================================================
function initMagneticButtons() {
  if (prefersReducedMotion()) return;
  const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!finePointer) return;

  document.querySelectorAll('[data-magnetic]').forEach(btn => {
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;

    const tick = () => {
      cx = lerp(cx, tx, 0.16);
      cy = lerp(cy, ty, 0.16);
      btn.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
      if (Math.abs(cx - tx) > 0.08 || Math.abs(cy - ty) > 0.08) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
        if (tx === 0 && ty === 0) btn.style.transform = '';
      }
    };

    btn.addEventListener('pointermove', e => {
      const r = btn.getBoundingClientRect();
      tx = clamp((e.clientX - r.left - r.width / 2) * 0.24, -14, 14);
      ty = clamp((e.clientY - r.top - r.height / 2) * 0.32, -10, 10);
      if (!raf) raf = requestAnimationFrame(tick);
    });
    btn.addEventListener('pointerleave', () => {
      tx = 0;
      ty = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    });
  });
}

// ============================================================================
// MASTER BOOTSTRAP
// ============================================================================
export function initEditorialMotion() {
  initFooterWordmark();
  initIntroChoreography();
  initScrollReveals();
  initMagneticButtons();

  const scrollTasks = [
    initHeroMotion(),
    initCraftScrollEngine(),
    initSectionParallax(),
    initPromiseScrollEngine()
  ].filter(Boolean);

  if (scrollTasks.length) {
    let scheduled = false;
    const runAll = () => {
      scheduled = false;
      if (isStorefrontPaused()) return;
      scrollTasks.forEach(fn => fn());
    };
    const schedule = () => {
      if (scheduled || isStorefrontPaused() || isOverlayHash()) return;
      scheduled = true;
      requestAnimationFrame(runAll);
    };
    runAll();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
  }
}
