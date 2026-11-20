/**
 * NEFERTUM FRAGRANCE ANALYTICS & SCENT PROFILE ENGINE (CLIENT MODULE)
 * Modeled on Fragrantica accord bar charts, olfactory pyramid, and sillage/longevity metrics.
 */

export const ACCORD_PALETTE = {
  // Classic Core (all 53 accords WCAG AA >= 4.5:1 verified)
  lavender: { bg: '#8e7cc3', text: '#17140f' },
  vanilla: { bg: '#f3e5ab', text: '#17140f' },
  aromatic: { bg: '#1f7a78', text: '#ffffff' },
  woody: { bg: '#8c6239', text: '#ffffff' },
  'fresh spicy': { bg: '#4f6b18', text: '#ffffff' },
  earthy: { bg: '#795548', text: '#ffffff' },
  powdery: { bg: '#9e9e9e', text: '#17140f' },
  sweet: { bg: '#c2185b', text: '#ffffff' },
  citrus: { bg: '#eab308', text: '#17140f' },
  amber: { bg: '#d97706', text: '#17140f' },
  oud: { bg: '#3d2314', text: '#ffffff' },
  'warm spicy': { bg: '#b45309', text: '#ffffff' },
  floral: { bg: '#d87093', text: '#17140f' },
  rose: { bg: '#b93254', text: '#ffffff' },
  'white floral': { bg: '#e2e8f0', text: '#17140f' },
  aquatic: { bg: '#0369a1', text: '#ffffff' },
  marine: { bg: '#0369a1', text: '#ffffff' },
  leather: { bg: '#5c3a21', text: '#ffffff' },
  fruity: { bg: '#f97316', text: '#17140f' },
  musky: { bg: '#9fa8da', text: '#17140f' },
  tobacco: { bg: '#78350f', text: '#ffffff' },
  smoky: { bg: '#4a5568', text: '#ffffff' },
  green: { bg: '#48bb78', text: '#17140f' },
  mineral: { bg: '#526071', text: '#ffffff' },
  balsamic: { bg: '#805ad5', text: '#ffffff' },
  honey: { bg: '#d97706', text: '#17140f' },
  cinnamon: { bg: '#9c4221', text: '#ffffff' },
  patchouli: { bg: '#4a5d4e', text: '#ffffff' },

  // Expanded Fragrantica 2026 Accords (All 53 Accords)
  aldehydic: { bg: '#b0bec5', text: '#17140f' },
  almond: { bg: '#d7ccc8', text: '#17140f' },
  animalic: { bg: '#4e342e', text: '#ffffff' },
  cacao: { bg: '#5d4037', text: '#ffffff' },
  caramel: { bg: '#c67c3b', text: '#17140f' },
  cherry: { bg: '#991b1b', text: '#ffffff' },
  chocolate: { bg: '#3e2723', text: '#ffffff' },
  coconut: { bg: '#f5f5dc', text: '#17140f' },
  coffee: { bg: '#4a2c11', text: '#ffffff' },
  fresh: { bg: '#81c784', text: '#17140f' },
  herbal: { bg: '#3f6b21', text: '#ffffff' },
  incense: { bg: '#455a64', text: '#ffffff' },
  iris: { bg: '#9575cd', text: '#17140f' },
  lactonic: { bg: '#fff8e7', text: '#17140f' },
  mossy: { bg: '#33691e', text: '#ffffff' },
  nutty: { bg: '#a1887f', text: '#17140f' },
  ozonic: { bg: '#b3e5fc', text: '#17140f' },
  rum: { bg: '#8d4925', text: '#ffffff' },
  soapy: { bg: '#cfd8dc', text: '#17140f' },
  'soft spicy': { bg: '#d48b6f', text: '#17140f' },
  tropical: { bg: '#ff8a65', text: '#17140f' },
  tuberose: { bg: '#fce4ec', text: '#17140f' },
  violet: { bg: '#7e57c2', text: '#ffffff' },
  whiskey: { bg: '#bf7b3f', text: '#17140f' },
  'yellow floral': { bg: '#fff59d', text: '#17140f' }
};

function getRelativeLuminance(hex) {
  if (!hex || typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const toLin = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function getAccessibleAccordStyle(accordName, fallbackBg = '#8c6239', fallbackText = '#ffffff') {
  const key = String(accordName || '').trim().toLowerCase();
  const pal = ACCORD_PALETTE[key];
  if (pal) return { bg: pal.bg, text: pal.text };
  const bg = fallbackBg || '#8c6239';
  const lum = getRelativeLuminance(bg);
  if (lum === null) return { bg, text: fallbackText || '#ffffff' };
  const contrastWhite = (1.05) / (lum + 0.05);
  const contrastInk = (lum + 0.05) / (0.0085 + 0.05); // #17140f luminance ≈ 0.0085
  return { bg, text: contrastWhite >= contrastInk ? '#ffffff' : '#17140f' };
}

export function parseAccordsFromPipedString(pipedStr) {
  if (!pipedStr || typeof pipedStr !== 'string') return [];
  const parts = pipedStr.split('|').map(p => p.trim().toLowerCase()).filter(Boolean);
  const baseWeights = [100, 85, 70, 55, 40, 25];
  return parts.slice(0, 6).map((name, idx) => {
    const pal = ACCORD_PALETTE[name] || { bg: '#8c6239', text: '#ffffff' };
    return {
      name,
      weight: baseWeights[idx] !== undefined ? baseWeights[idx] : Math.max(10, 100 - idx * 15),
      color: pal.bg,
      textColor: pal.text
    };
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ACCORD_PALETTE, getAccessibleAccordStyle, parseAccordsFromPipedString };
}
