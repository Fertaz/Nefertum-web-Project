import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import RubberSegment from './RubberSegment.jsx';
import TargetCursor from './TargetCursor.jsx';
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

function ShopRangeRubberSegment() {
  const initialRange = window.NefertumStore?.STATE?.rangeFilter || 'all';
  const [range, setRange] = useState(initialRange);

  useEffect(() => {
    const handleExternalChange = event => {
      const next = event?.detail?.range;
      if (typeof next === 'string' && SHOP_RANGE_ITEMS.some(item => item.value === next)) {
        setRange(next);
      }
    };
    window.addEventListener('nefertum:range-change', handleExternalChange);
    return () => window.removeEventListener('nefertum:range-change', handleExternalChange);
  }, []);

  const handleChange = nextRange => {
    setRange(nextRange);
    if (typeof window.NefertumStore?.setRangeFilter === 'function') {
      window.NefertumStore.setRangeFilter(nextRange, { source: 'rubber-segment' });
    } else {
      window.dispatchEvent(new CustomEvent('nefertum:range-select', { detail: { range: nextRange } }));
    }
  };

  return (
    <RubberSegment
      items={SHOP_RANGE_ITEMS}
      value={range}
      onChange={handleChange}
      trackColor="#ebe5d9"
      thumbColor="#17140f"
      textColor="#352f27"
      activeTextColor="#fbfaf6"
      size="lg"
      radius={24}
      inset={3}
      equalSlots={false}
      stretch={100}
      squash={6}
      speed={1.3}
      glide={100}
      draggable
      className="s-shop-rubber"
      getSlotProps={item => ({
        id: item.value === 'vault' ? 'tab-vault' : undefined,
        'data-range-filter': item.value
      })}
      aria-label="Fragrance range filter"
    />
  );
}

function PrimaryNavRubberSegment() {
  const [activeNav, setActiveNav] = useState(() =>
    resolveActiveNavValue({ hash: window.location.hash || '' })
  );
  const manualNavUntilRef = useRef(0);

  useEffect(() => {
    const syncFromLocationAndScroll = () => {
      const hash = window.location.hash || '';
      if (hash.startsWith('#/explore')) {
        setActiveNav('#/explore');
        return;
      }
      if (Date.now() < manualNavUntilRef.current) return;

      const sections = TRACKED_SECTIONS.map(id => {
        const el = document.getElementById(id);
        return el ? { id, top: el.getBoundingClientRect().top } : null;
      }).filter(Boolean);

      const resolved = resolveActiveNavValue({ hash, sections });
      setActiveNav(prev => (prev === resolved ? prev : resolved));
    };

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncFromLocationAndScroll();
      });
    };

    const onHashChange = () => {
      manualNavUntilRef.current = 0;
      syncFromLocationAndScroll();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('hashchange', onHashChange);
    syncFromLocationAndScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('hashchange', onHashChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleNavChange = nextHref => {
    setActiveNav(nextHref);

    if (nextHref === '#/explore') {
      if (window.location.hash !== '#/explore') {
        window.location.hash = '#/explore';
      } else {
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
      return;
    }

    // If Explore overlay is open, close it cleanly by navigating to the section hash
    manualNavUntilRef.current = Date.now() + 900;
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
  };

  return (
    <RubberSegment
      items={PRIMARY_NAV_ITEMS}
      value={activeNav}
      onChange={handleNavChange}
      trackColor="rgba(251, 250, 246, 0.09)"
      thumbColor="#fbfaf6"
      textColor="#fbfaf6"
      activeTextColor="#17140f"
      size="md"
      radius={22}
      inset={3}
      equalSlots={false}
      stretch={100}
      squash={5}
      speed={1.3}
      glide={100}
      draggable
      className="s-nav-rubber"
      aria-label="Primary navigation"
    />
  );
}

function mountRubberSegments() {
  const shopTabsHost = document.getElementById('shop-range-tabs');
  if (shopTabsHost && !shopTabsHost.dataset.rubberMounted) {
    shopTabsHost.dataset.rubberMounted = 'true';
    createRoot(shopTabsHost).render(<ShopRangeRubberSegment />);
  }

  const primaryNavHost = document.querySelector('#site-nav > nav.s-nav__links');
  if (primaryNavHost && !primaryNavHost.dataset.rubberMounted) {
    primaryNavHost.dataset.rubberMounted = 'true';
    createRoot(primaryNavHost).render(<PrimaryNavRubberSegment />);
  }

  if (!document.getElementById('nefertum-target-cursor-root')) {
    const cursorHost = document.createElement('div');
    cursorHost.id = 'nefertum-target-cursor-root';
    cursorHost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cursorHost);
    createRoot(cursorHost).render(
      <TargetCursor
        targetSelector={TARGET_CURSOR_SELECTOR}
        spinDuration={5}
        hoverDuration={0.35}
        size={30}
        cornerSize={8}
        thickness={2.5}
        padding={5}
        dotSize={5}
        hideDefaultCursor
        parallaxOn
        matchRadius
        blendMode="difference"
        showLabel
        clickEffect
      />
    );
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountRubberSegments, { once: true });
} else {
  mountRubberSegments();
}
