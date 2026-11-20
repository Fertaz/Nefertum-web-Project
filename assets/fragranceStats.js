/**
 * NEFERTUM FRAGRANCE ANALYTICS & SCENT PROFILE ENGINE (CLIENT MODULE)
 * Modeled on Fragrantica accord bar charts, olfactory pyramid, and sillage/longevity metrics.
 */

export const ACCORD_PALETTE = {
  // Classic Core
  lavender: { bg: '#8e7cc3', text: '#ffffff' },
  vanilla: { bg: '#f3e5ab', text: '#2d2d2d' },
  aromatic: { bg: '#319795', text: '#ffffff' },
  woody: { bg: '#8c6239', text: '#ffffff' },
  'fresh spicy': { bg: '#6b8e23', text: '#ffffff' },
  earthy: { bg: '#795548', text: '#ffffff' },
  powdery: { bg: '#9e9e9e', text: '#ffffff' },
  sweet: { bg: '#c2185b', text: '#ffffff' },
  citrus: { bg: '#eab308', text: '#17140f' },
  amber: { bg: '#d97706', text: '#ffffff' },
  oud: { bg: '#3d2314', text: '#ffffff' },
  'warm spicy': { bg: '#b45309', text: '#ffffff' },
  floral: { bg: '#d87093', text: '#ffffff' },
  rose: { bg: '#d9536f', text: '#ffffff' },
  'white floral': { bg: '#e2e8f0', text: '#1a202c' },
  aquatic: { bg: '#0284c7', text: '#ffffff' },
  marine: { bg: '#0284c7', text: '#ffffff' },
  leather: { bg: '#5c3a21', text: '#ffffff' },
  fruity: { bg: '#f97316', text: '#ffffff' },
  musky: { bg: '#9fa8da', text: '#ffffff' },
  tobacco: { bg: '#78350f', text: '#ffffff' },
  smoky: { bg: '#4a5568', text: '#ffffff' },
  green: { bg: '#48bb78', text: '#ffffff' },
  mineral: { bg: '#718096', text: '#ffffff' },
  balsamic: { bg: '#805ad5', text: '#ffffff' },
  honey: { bg: '#d97706', text: '#ffffff' },
  cinnamon: { bg: '#9c4221', text: '#ffffff' },
  patchouli: { bg: '#4a5d4e', text: '#ffffff' },

  // Expanded Fragrantica 2026 Accords (All 53 Accords)
  aldehydic: { bg: '#b0bec5', text: '#1a202c' },
  almond: { bg: '#d7ccc8', text: '#2d2d2d' },
  animalic: { bg: '#4e342e', text: '#ffffff' },
  cacao: { bg: '#5d4037', text: '#ffffff' },
  caramel: { bg: '#c67c3b', text: '#ffffff' },
  cherry: { bg: '#991b1b', text: '#ffffff' },
  chocolate: { bg: '#3e2723', text: '#ffffff' },
  coconut: { bg: '#f5f5dc', text: '#2d2d2d' },
  coffee: { bg: '#4a2c11', text: '#ffffff' },
  fresh: { bg: '#81c784', text: '#1a202c' },
  herbal: { bg: '#558b2f', text: '#ffffff' },
  incense: { bg: '#455a64', text: '#ffffff' },
  iris: { bg: '#9575cd', text: '#ffffff' },
  lactonic: { bg: '#fff8e7', text: '#2d2d2d' },
  mossy: { bg: '#33691e', text: '#ffffff' },
  nutty: { bg: '#a1887f', text: '#ffffff' },
  ozonic: { bg: '#b3e5fc', text: '#1a202c' },
  rum: { bg: '#8d4925', text: '#ffffff' },
  soapy: { bg: '#cfd8dc', text: '#2d2d2d' },
  'soft spicy': { bg: '#d48b6f', text: '#ffffff' },
  tropical: { bg: '#ff8a65', text: '#ffffff' },
  tuberose: { bg: '#fce4ec', text: '#2d2d2d' },
  violet: { bg: '#7e57c2', text: '#ffffff' },
  whiskey: { bg: '#bf7b3f', text: '#ffffff' },
  'yellow floral': { bg: '#fff59d', text: '#2d2d2d' }
};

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
  module.exports = { ACCORD_PALETTE, parseAccordsFromPipedString };
}
