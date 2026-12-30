import { createRubberSegment } from './rubber-segment-vanilla.js';
import { mountTargetCursor } from './target-cursor-vanilla.js';
import { resolveActiveNavValue } from './rubber-segment-math.js';

const TARGET_CURSOR_SELECTOR = [
  '.cursor-target',
  '.s-btn',
  '.s-head-link',
  '.s-nav-icon',
  '.s-admin-link',
  '.s-brand',
  '.rubber-segment__slot',
  '.s-card__media',
  '.s-add-btn',
  '.s-carousel-arrow',
  '.s-range-card button',
  '.s-gallery__arrow',
  '.nf-card',
  '.nf-btn-apply',
  '.nf-cat-pill'
].join(', ');

const SHOP_RANGE_ITEMS = [
  { value: 'all', label: 'All Ranges' },
  { value: 'expressions', label: 'Expressions (Inspired)' },
  { value: 'atelier', label: 'Atelier (Custom)' },
  { value: 'curated', label: 'Curated (Authentic)' },
  { value: 'vault', label: 'Decant Vault' }
];

const PRIMARY_NAV_ITEMS = [
  { value: '#shop', label: 'Shop' },
  { value: '#/explore', label: 'Explore (2,000+)' },
  { value: '#best', label: 'Bestsellers' },
  { value: '#gallery', label: 'Gallery' },
  { value: '#about', label: 'About' }
];

const TRACKED_SECTIONS = ['shop', 'about', 'best', 'gallery'];

function mountShopRangeSegment(host) {
  const initialRange = window.NefertumStore?.STATE?.rangeFilter || 'all';

  const ctrl = createRubberSegment(host, {
    items: SHOP_RANGE_ITEMS,
    value: initialRange,
    onChange(nextRange) {
      if (typeof window.NefertumStore?.setRangeFilter === 'function') {
        window.NefertumStore.setRangeFilter(nextRange, { source: 'rubber-segment' });
      } else {
        window.dispatchEvent(new CustomEvent('nefertum:range-select', { detail: { range: nextRange } }));
      }
    },
    trackColor: '#ebe5d9',
    thumbColor: '#17140f',
    textColor: '#352f27',
    activeTextColor: '#fbfaf6',
    size: 'lg',
    radius: 24,
    inset: 3,
    equalSlots: false,
    stretch: 100,
    squash: 6,
    speed: 1.3,
    glide: 100,
    draggable: true,
    className: 's-shop-rubber',
    getSlotProps: item => ({
      id: item.value === 'vault' ? 'tab-vault' : undefined,
      'data-range-filter': item.value
    }),
    ariaLabel: 'Fragrance range filter'
  });

  window.addEventListener('nefertum:range-change', event => {
    const next = event?.detail?.range;
    if (typeof next === 'string' && SHOP_RANGE_ITEMS.some(item => item.value === next)) {
      ctrl.setValue(next, { animate: false });
    }
  });
}

function mountPrimaryNavSegment(host) {
  let manualNavUntil = 0;
  let rafId = 0;

  const ctrl = createRubberSegment(host, {
    items: PRIMARY_NAV_ITEMS,
    value: resolveActiveNavValue({ hash: window.location.hash || '' }),
    onChange(nextHref) {
      if (nextHref === '#/explore') {
        if (window.location.hash !== '#/explore') {
          window.location.hash = '#/explore';
        } else {
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
        return;
      }

      manualNavUntil = Date.now() + 900;
      const sectionId = nextHref.replace(/^#/, '');
      if (window.location.hash.startsWith('#/explore')) {
        window.location.hash = nextHref;
      } else if (window.history?.replaceState) {
        window.history.replaceState(null, '', nextHref);
      }
      const targetEl = document.getElementById(sectionId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    trackColor: 'rgba(251, 250, 246, 0.09)',
    thumbColor: '#fbfaf6',
    textColor: '#fbfaf6',
    activeTextColor: '#17140f',
    size: 'md',
    radius: 22,
    inset: 3,
    equalSlots: false,
    stretch: 100,
    squash: 5,
    speed: 1.3,
    glide: 100,
    draggable: true,
    className: 's-nav-rubber',
    ariaLabel: 'Primary navigation'
  });

  const syncFromLocationAndScroll = () => {
    const hash = window.location.hash || '';
    if (hash.startsWith('#/explore')) {
      ctrl.setValue('#/explore', { animate: false });
      return;
    }
    if (Date.now() < manualNavUntil) return;

    const sections = TRACKED_SECTIONS.map(id => {
      const el = document.getElementById(id);
      return el ? { id, top: el.getBoundingClientRect().top } : null;
    }).filter(Boolean);

    const resolved = resolveActiveNavValue({ hash, sections });
    ctrl.setValue(resolved, { animate: false });
  };

  const onScroll = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      syncFromLocationAndScroll();
    });
  };

  const onHashChange = () => {
    manualNavUntil = 0;
    syncFromLocationAndScroll();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('hashchange', onHashChange);
  syncFromLocationAndScroll();
}

function mountRubberSegments() {
  const shopTabsHost = document.getElementById('shop-range-tabs');
  if (shopTabsHost && !shopTabsHost.dataset.rubberMounted) {
    shopTabsHost.dataset.rubberMounted = 'true';
    mountShopRangeSegment(shopTabsHost);
  }

  const primaryNavHost = document.querySelector('#site-nav > nav.s-nav__links');
  if (primaryNavHost && !primaryNavHost.dataset.rubberMounted) {
    primaryNavHost.dataset.rubberMounted = 'true';
    mountPrimaryNavSegment(primaryNavHost);
  }

  if (!document.getElementById('nefertum-target-cursor-root')) {
    const cursorHost = document.createElement('div');
    cursorHost.id = 'nefertum-target-cursor-root';
    cursorHost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cursorHost);
    mountTargetCursor(cursorHost, {
      targetSelector: TARGET_CURSOR_SELECTOR,
      spinDuration: 5,
      hoverDuration: 0.35,
      size: 30,
      cornerSize: 8,
      thickness: 2.5,
      padding: 5,
      dotSize: 5,
      hideDefaultCursor: true,
      parallaxOn: true,
      matchRadius: true,
      blendMode: 'difference',
      showLabel: true,
      clickEffect: true
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountRubberSegments, { once: true });
} else {
  mountRubberSegments();
}
