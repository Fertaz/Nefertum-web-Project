export const RUBBER = 0.55;

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const rubber = (over, dim) => {
  if (!dim || !Number.isFinite(dim) || dim <= 0) return 0;
  return (over * dim * RUBBER) / (dim + RUBBER * Math.abs(over));
};

export const project = (v, glide) => {
  const g = clamp(Number(glide) || 0, 0, 100);
  if (g <= 0) return 0;
  const d = 1 - 0.1 * Math.pow(0.05, g / 100);
  return ((v / 1000) * d) / (1 - d);
};

export const velocityOf = (hist, now) => {
  const recent = hist.filter(([t]) => now - t <= 100);
  if (recent.length < 2) return 0;
  const [t0, x0] = recent[0];
  const [t1, x1] = recent[recent.length - 1];
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
};

export const nearestSlot = (slots, x) => {
  if (!Array.isArray(slots) || slots.length === 0) return 0;
  let best = 0;
  for (let i = 1; i < slots.length; i++) {
    if (Math.abs((slots[i].l + slots[i].r) / 2 - x) < Math.abs((slots[best].l + slots[best].r) / 2 - x)) {
      best = i;
    }
  }
  return best;
};

export const normalizeItems = items => {
  if (!Array.isArray(items)) return [];
  return items.map(item =>
    typeof item === 'string'
      ? { value: item, label: item, icon: null }
      : {
          value: String(item?.value ?? ''),
          label: item?.label ?? String(item?.value ?? ''),
          icon: item?.icon ?? null
        }
  );
};

export const resolveActiveNavValue = ({ hash = '', sections = [] } = {}) => {
  if (typeof hash === 'string' && hash.startsWith('#/explore')) {
    return '#/explore';
  }
  if (Array.isArray(sections) && sections.length > 0) {
    // Sections passed as { id: string, top: number } in DOM order; pick the last section
    // whose top has crossed the viewport anchor (160px below top).
    const sorted = [...sections].sort((a, b) => a.top - b.top);
    let current = sorted[0];
    for (const sec of sorted) {
      if (sec.top <= 180) {
        current = sec;
      }
    }
    if (current && current.id) {
      return `#${current.id}`;
    }
  }
  if (hash === '#shop' || hash === '#best' || hash === '#gallery' || hash === '#about') {
    return hash;
  }
  return '#shop';
};
