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

  const INTRO_SESSION_KEY = 'nefertum_intro_seen';
  const hasSeenIntro = () => {
    try {
      return sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
    } catch (_) {
      return false;
    }
  };
  const markIntroSeen = () => {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch (_) {}
  };
  const isOverlayRoute = () => {
    const h = window.location.hash || '';
    return h.startsWith('#/explore') || h.startsWith('#/product/');
  };

  let failsafeTimer = 0;
  const finishImmediately = () => {
    clearTimeout(failsafeTimer);
    markIntroSeen();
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

  const isSlowBoot = () => {
    try {
      return typeof performance !== 'undefined' && performance.now() > 1200;
    } catch (_) {
      return false;
    }
  };

  if (!loader || prefersReducedMotion() || isAutostart() || hasSeenIntro() || isOverlayRoute() || isSlowBoot()) {
    finishImmediately();
    return;
  }

  loader.style.display = '';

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

  // Safety net: never leave the intro curtain stuck in any browser engine or Slow 3G
  failsafeTimer = setTimeout(() => {
    if (!aborted && loader.parentNode) {
      abortIntro();
    }
  }, 950);

  document.body.classList.add('is-intro-locked', 'is-hero-pending');
  if (heroImg) {
    heroImg.style.transform = 'scale(1.16)';
  }

  const letters = Array.from(loader.querySelectorAll('.s-loader__word span'));
  const countEl = loader.querySelector('[data-loader-count]');
  const progressBar = loader.querySelector('.s-loader__bar-fill');
  const heroDecode = heroImg && typeof heroImg.decode === 'function'
    ? heroImg.decode().catch(() => {})
    : Promise.resolve();

  // Assign short stagger delays BEFORE forcing layout and toggling .is-letters-in
  letters.forEach((span, i) => {
    span.style.transitionDelay = `${i * 18}ms`;
  });
  void loader.offsetHeight;

  // Step 1: Fast NEFERTUM split letters + count 0 → 100 on committed paint frame
  nextPaintFrames(() => {
    if (aborted) return;
    loader.classList.add('is-letters-in');

    animateTween({
      duration: 260,
      ease: easeInOutExpo,
      onUpdate: v => {
        if (aborted) return;
        const pct = Math.round(v * 100);
        if (countEl) countEl.textContent = String(pct).padStart(2, '0');
        if (progressBar) progressBar.style.transform = `scaleX(${v.toFixed(4)})`;
      },
      onComplete: async () => {
        if (aborted) return;
        await Promise.race([heroDecode, waitMs(80)]);
        if (aborted) return;

        // Step 2: Fast upward exit + immediate unlock so hero is interactive right away
        letters.forEach((span, i) => {
          span.style.transitionDelay = `${i * 12}ms`;
        });
        void loader.offsetHeight;
        loader.classList.add('is-letters-out');
        await waitMs(110);
        if (aborted) return;

        // Step 3: Lift Obsidian curtain upward + trigger synchronized Hero reveal
        markIntroSeen();
        loader.classList.add('is-lifting');
        document.body.classList.remove('is-intro-locked', 'is-hero-pending');
        document.body.classList.add('is-hero-ready');
        document.dispatchEvent(new CustomEvent('nefertum:intro-complete'));

        if (heroImg) {
          animateTween({
            duration: 900,
            ease: easeOutExpo,
            onUpdate: v => {
              const s = lerp(1.16, 1.04, v);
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
            animateNumber(statCounter, { from: 0, to: 30, duration: 700, ease: easeOutPower3 });
          }, 80);
        }

        await waitMs(380);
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

  let heroDocTop = 0;
  let heroHeight = 0;
  let heroMeasured = false;
  let lastMediaT = '';
  let lastCopyT = '';
  let lastCopyO = '';
  let lastHeroReady = false;

  return {
    measure(scrollY) {
      const r = hero.getBoundingClientRect();
      heroDocTop = r.top + scrollY;
      heroHeight = Math.max(1, r.height);
      heroMeasured = true;
    },
    read() {
      if (!lastHeroReady && heroCopy) {
        lastHeroReady = document.body.classList.contains('is-hero-ready');
      }
    },
    write(scrollY) {
      if (!heroMeasured) return;
      const top = heroDocTop - scrollY;
      const p = clamp(-top / heroHeight, 0, 1);
      const mediaT = `translate3d(0, ${(p * 16).toFixed(2)}%, 0)`;
      if (mediaT !== lastMediaT) {
        lastMediaT = mediaT;
        heroMedia.style.transform = mediaT;
      }
      if (heroCopy && lastHeroReady) {
        const copyT = `translate3d(0, ${(-p * 72).toFixed(1)}px, 0)`;
        const copyO = String(clamp(1 - p * 0.88, 0.12, 1).toFixed(3));
        if (copyT !== lastCopyT) {
          lastCopyT = copyT;
          heroCopy.style.transform = copyT;
        }
        if (copyO !== lastCopyO) {
          lastCopyO = copyO;
          heroCopy.style.opacity = copyO;
        }
      }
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
let activeRevealRefresh = null;
let activeGeometryInvalidator = null;

export function refreshScrollReveals() {
  document.querySelectorAll('.s-carousel-wrap .s-card').forEach((card, i) => {
    card.style.setProperty('--card-idx', String(Math.min(i, 5)));
  });
  if (typeof activeGeometryInvalidator === 'function') {
    activeGeometryInvalidator();
  }
  if (typeof activeRevealRefresh === 'function') {
    activeRevealRefresh();
  } else if (typeof activeRevealSweep === 'function') {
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

  // Track only unrevealed targets + cached doc boxes so scroll sweeps never call querySelectorAll
  // or per-frame getBoundingClientRect during steady-state scrolling
  const remaining = new Map();
  revealTargets.forEach(el => {
    if (!el.classList.contains('is-revealed')) {
      remaining.set(el, { docTop: 0, height: 0, width: 0, measured: false });
    }
  });

  const revealElement = (el, observer) => {
    if (!el) return;
    remaining.delete(el);
    if (!el.classList.contains('is-revealed')) {
      el.classList.add('is-revealed');
    }
    if (observer) {
      try { observer.unobserve(el); } catch (_) {}
    }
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
    remaining.forEach((_, el) => io.observe(el));
  } catch (_) {
    // Progressive enhancement: never leave content hidden if IO throws
    revealTargets.forEach(el => el.classList.add('is-revealed'));
    remaining.clear();
    return null;
  }

  const isStorefrontCoveredByOverlay = () => {
    const exploreEl = document.getElementById('nf-explore-overlay');
    if (exploreEl && exploreEl.classList.contains('is-active')) return true;
    const pdpEl = document.getElementById('nf-pdp-overlay');
    if (pdpEl && pdpEl.classList.contains('is-active')) return true;
    return false;
  };
  let sweepVh = 900;
  const measureRemaining = scrollY => {
    if (remaining.size === 0 || isStorefrontCoveredByOverlay()) return;
    remaining.forEach((box, el) => {
      if (!el.isConnected || el.classList.contains('is-revealed')) {
        remaining.delete(el);
        return;

      }
      const rect = el.getBoundingClientRect();
      box.docTop = rect.top + scrollY;
      box.height = rect.height;
      box.width = rect.width;
      box.measured = true;
    });
  };

  const applyRevealSweep = scrollY => {
    if (remaining.size === 0) return;
    const triggerBottom = sweepVh * 0.96;
    const toReveal = [];
    remaining.forEach((box, el) => {
      if (!el.isConnected || el.classList.contains('is-revealed')) {
        remaining.delete(el);
        return;
      }
      if (!box.measured || (box.width === 0 && box.height === 0)) return;
      const top = box.docTop - scrollY;
      const bottom = top + box.height;
      if ((top <= triggerBottom && bottom >= -40) || bottom < 0) {
        toReveal.push(el);
      }
    });
    for (let i = 0; i < toReveal.length; i++) {
      revealElement(toReveal[i], io);
    }
  };

  // Geometric fallback sweep (standalone trigger for refresh/hash/intro events)
  let scheduleSweep = null;
  const syncRevealTargets = () => {
    const allTargets = document.querySelectorAll(REVEAL_SELECTOR);
    allTargets.forEach(el => {
      if (el.classList.contains('is-revealed') || remaining.has(el)) return;
      remaining.set(el, { docTop: 0, height: 0, width: 0, measured: false });
      if (io) {
        try { io.observe(el); } catch (_) {}
      }
    });
    if (remaining.size > 0 && typeof scheduleSweep === 'function') {
      scheduleSweep();
    }
  };

  const revealTask = {
    setScheduler(fn) {
      scheduleSweep = fn;
      activeRevealSweep = fn;
      nextPaintFrames(fn);
      document.addEventListener('nefertum:intro-complete', () => nextPaintFrames(fn));
      window.addEventListener('hashchange', fn, { passive: true });
    },
    measure(scrollY) {
      measureRemaining(scrollY);
    },
    read(viewport) {
      sweepVh = viewport ? viewport.vh : 900;
    },
    write(scrollY) {
      applyRevealSweep(scrollY);
    }
  };

  activeRevealRefresh = syncRevealTargets;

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
  return revealTask;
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

  const wordStates = words.map(el => ({ el, lastOpacity: '', lastLit: null }));
  let craftDocTop = 0;
  let craftHeight = 0;
  let craftMeasured = false;
  let craftVh = 900;
  let lastFrameT = '';
  let lastImgT = '';
  let lastWordP = -1;

  return {
    measure() {
      // Walk offsetParent so CSS transform: scale() never skews cached layout top
      let top = 0;
      let node = frame;
      while (node) {
        top += node.offsetTop || 0;
        node = node.offsetParent;
      }
      craftDocTop = top;
      craftHeight = frame.offsetHeight || 0;
      craftMeasured = true;
    },
    read(viewport) {
      craftVh = viewport ? viewport.vh : (window.innerHeight || 900);
    },
    write(scrollY) {
      if (!craftMeasured) return;
      const top = craftDocTop - scrollY;
      const enterP = computeScrollProgress(top, craftHeight * 0.4, craftVh, 1.02, 0.25);
      const frameScale = lerp(0.9, 1, easeOutPower3(enterP));
      const imgScale = lerp(1.24, 1.0, enterP);
      const frameT = `scale(${frameScale.toFixed(4)})`;
      if (frameT !== lastFrameT) {
        lastFrameT = frameT;
        frame.style.transform = frameT;
      }
      if (img) {
        const imgT = `scale(${imgScale.toFixed(4)})`;
        if (imgT !== lastImgT) {
          lastImgT = imgT;
          img.style.transform = imgT;
        }
      }

      const wordP = clamp((craftVh * 0.85 - top) / (craftVh * 0.68), 0.14, 1);
      if (wordP === lastWordP) return;
      lastWordP = wordP;
      const litFloat = wordP * wordStates.length;
      for (let idx = 0; idx < wordStates.length; idx++) {
        const st = wordStates[idx];
        const local = clamp(litFloat - idx, 0, 1);
        const op = (0.76 + 0.24 * local).toFixed(3);
        const isLit = local > 0.45;
        if (op !== st.lastOpacity) {
          st.lastOpacity = op;
          st.el.style.opacity = op;
        }
        if (isLit !== st.lastLit) {
          st.lastLit = isLit;
          st.el.classList.toggle('is-lit', isLit);
        }
      }
    }
  };
}

// ============================================================================
// 5. RANGE PORTRAITS + FEATURE PARALLAX + GALLERY DRIFT
// ============================================================================
function initSectionParallax() {
  if (prefersReducedMotion()) return null;

  // Cache <img> references and document positions so scroll ticks never query DOM or force layout
  const catItems = Array.from(document.querySelectorAll('.s-cat-card'))
    .map(card => ({ card, img: card.querySelector('img'), docTop: 0, height: 0, measured: false, lastY: '' }))
    .filter(item => item.img);
  const featureItems = Array.from(document.querySelectorAll('.s-feature__media'))
    .map(box => ({ box, img: box.querySelector('img'), docTop: 0, height: 0, measured: false, lastT: '' }))
    .filter(item => item.img);
  const gallerySection = document.getElementById('gallery');
  const galleryTrack = document.getElementById('gallery-track');
  let galDocTop = 0;
  let galHeight = 0;
  let galActive = false;
  let lastGalShift = '';
  let vh = 900;

  return {
    measure(scrollY, viewport) {
      const ww = viewport ? viewport.ww : (window.innerWidth || 1280);
      for (let i = 0; i < catItems.length; i++) {
        const item = catItems[i];
        const r = item.card.getBoundingClientRect();
        item.docTop = r.top + scrollY;
        item.height = r.height;
        item.measured = true;
      }
      for (let i = 0; i < featureItems.length; i++) {
        const item = featureItems[i];
        const r = item.box.getBoundingClientRect();
        item.docTop = r.top + scrollY;
        item.height = r.height;
        item.measured = true;
      }
      if (gallerySection && galleryTrack && ww > 760) {
        const r = gallerySection.getBoundingClientRect();
        galDocTop = r.top + scrollY;
        galHeight = r.height;
        galActive = true;
      } else {
        galActive = false;
      }
    },
    read(viewport) {
      vh = viewport ? viewport.vh : (window.innerHeight || 900);
    },
    write(scrollY) {
      for (let i = 0; i < catItems.length; i++) {
        const item = catItems[i];
        if (!item.measured) continue;
        const top = item.docTop - scrollY;
        const bottom = top + item.height;
        if (bottom < -60 || top > vh + 60) continue;
        const p = computeScrollProgress(top, item.height, vh, 1, 0);
        const yStr = `${lerp(-6, 6, p).toFixed(2)}%`;
        if (yStr !== item.lastY) {
          item.lastY = yStr;
          item.img.style.setProperty('--parallax-y', yStr);
        }
      }

      for (let i = 0; i < featureItems.length; i++) {
        const item = featureItems[i];
        if (!item.measured) continue;
        const top = item.docTop - scrollY;
        const bottom = top + item.height;
        if (bottom < -80 || top > vh + 80) continue;
        const p = computeScrollProgress(top, item.height, vh, 1, 0);
        const yPct = lerp(-9, 3, p);
        const sc = lerp(1.13, 1.02, p);
        const tStr = `translate3d(0, ${yPct.toFixed(2)}%, 0) scale(${sc.toFixed(4)})`;
        if (tStr !== item.lastT) {
          item.lastT = tStr;
          item.img.style.transform = tStr;
        }
      }

      if (galActive) {
        const top = galDocTop - scrollY;
        const bottom = top + galHeight;
        if (bottom >= -80 && top <= vh + 80) {
          const p = computeScrollProgress(top, galHeight, vh, 1, 0);
          const shiftStr = `${lerp(42, -42, p).toFixed(1)}px`;
          if (shiftStr !== lastGalShift) {
            lastGalShift = shiftStr;
            galleryTrack.style.setProperty('--gal-shift', shiftStr);
          }
        }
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
          tokens.push({ el: span, isPill: false, lastLit: null });
          frag.appendChild(span);
        }
      });
      node.parentNode.replaceChild(frag, node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.classList.contains('s-inline-pill')) {
        tokens.push({ el: node, isPill: true, lastTransform: '', lastOpacity: '' });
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

  let promiseDocTop = 0;
  let promiseMeasured = false;
  let promiseVh = 900;
  let lastP = -1;
  const total = Math.max(1, tokens.length);

  return {
    measure(scrollY) {
      const r = promiseEl.getBoundingClientRect();
      promiseDocTop = r.top + scrollY;
      promiseMeasured = true;
    },
    read(viewport) {
      promiseVh = viewport ? viewport.vh : (window.innerHeight || 900);
    },
    write(scrollY) {
      if (!promiseMeasured) return;
      const top = promiseDocTop - scrollY;
      const p = clamp((promiseVh * 0.88 - top) / (promiseVh * 0.56), 0, 1);
      if (p === lastP) return;
      lastP = p;

      for (let idx = 0; idx < tokens.length; idx++) {
        const tok = tokens[idx];
        const start = (idx / total) * 0.78;
        const local = clamp((p - start) / 0.24, 0, 1);
        if (tok.isPill) {
          const s = easeOutPower3(local);
          const rot = lerp(-6, 0, easeOutExpo(local));
          const transform = `scale(${Math.max(0.85, s).toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
          const opacity = local > 0.02 ? '1' : '0.85';
          if (transform !== tok.lastTransform) {
            tok.lastTransform = transform;
            tok.el.style.transform = transform;
          }
          if (opacity !== tok.lastOpacity) {
            tok.lastOpacity = opacity;
            tok.el.style.opacity = opacity;
          }
        } else {
          const isLit = local > 0.35;
          if (isLit !== tok.lastLit) {
            tok.lastLit = isLit;
            tok.el.classList.toggle('is-lit', isLit);
          }
        }
      }
    }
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
  const revealTask = initScrollReveals();
  initMagneticButtons();

  const scrollTasks = [
    revealTask,
    initHeroMotion(),
    initCraftScrollEngine(),
    initSectionParallax(),
    initPromiseScrollEngine()
  ].filter(Boolean);

  if (scrollTasks.length) {
    let scheduled = false;
    let geometryDirty = true;
    const viewport = { vh: 900, ww: 1280 };

    const markGeometryDirty = () => {
      geometryDirty = true;
    };
    activeGeometryInvalidator = markGeometryDirty;

    const runAll = () => {
      scheduled = false;
      if (isStorefrontPaused()) return;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      // Phase 1: refresh viewport + cached document coordinates only when geometry changes
      if (geometryDirty) {
        geometryDirty = false;
        viewport.vh = window.innerHeight || document.documentElement.clientHeight || 900;
        viewport.ww = window.innerWidth || document.documentElement.clientWidth || 1280;
        for (let i = 0; i < scrollTasks.length; i++) {
          const task = scrollTasks[i];
          if (typeof task.measure === 'function') task.measure(scrollY, viewport);
        }
      }
      // Phase 2: lightweight non-layout reads
      for (let i = 0; i < scrollTasks.length; i++) {
        const task = scrollTasks[i];
        if (typeof task.read === 'function') task.read(viewport, scrollY);
      }
      // Phase 3: apply dirty-checked style/class writes
      for (let i = 0; i < scrollTasks.length; i++) {
        const task = scrollTasks[i];
        if (typeof task.write === 'function') task.write(scrollY, viewport);
        else if (typeof task === 'function') task();
      }
    };
    const schedule = () => {
      if (scheduled || isStorefrontPaused() || isOverlayHash()) return;
      scheduled = true;
      requestAnimationFrame(runAll);
    };
    const scheduleRemeasure = () => {
      geometryDirty = true;
      schedule();
    };
    if (revealTask && typeof revealTask.setScheduler === 'function') {
      revealTask.setScheduler(scheduleRemeasure);
    }
    runAll();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', scheduleRemeasure, { passive: true });
    window.addEventListener('load', scheduleRemeasure, { once: true });
    document.addEventListener('nefertum:intro-complete', scheduleRemeasure);
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(scheduleRemeasure).catch(() => {});
    }
    if (typeof ResizeObserver === 'function' && document.body) {
      const ro = new ResizeObserver(scheduleRemeasure);
      ro.observe(document.body);
    }
  }
}
