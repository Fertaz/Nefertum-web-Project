/**
 * NEFERTUM FRAGRANCE ANALYTICS & SCENT PROFILE ENGINE (CLIENT MODULE)
 * Modeled on Fragrantica accord bar charts, olfactory pyramid, and sillage/longevity metrics.
 */

export const ACCORD_PALETTE = {
  lavender: { bg: '#8e7cc3', text: '#ffffff' },
  vanilla: { bg: '#f3e5ab', text: '#2d2d2d' },
  aromatic: { bg: '#319795', text: '#ffffff' },
  woody: { bg: '#8c6239', text: '#ffffff' },
  'fresh spicy': { bg: '#6b8e23', text: '#ffffff' },
  earthy: { bg: '#795548', text: '#ffffff' },
  powdery: { bg: '#9e9e9e', text: '#ffffff' },
  sweet: { bg: '#c2185b', text: '#ffffff' },
  citrus: { bg: '#fbc02d', text: '#2d2d2d' },
  amber: { bg: '#d97706', text: '#ffffff' },
  oud: { bg: '#3e2723', text: '#ffffff' },
  'warm spicy': { bg: '#b45309', text: '#ffffff' },
  floral: { bg: '#d87093', text: '#ffffff' },
  rose: { bg: '#e06666', text: '#ffffff' },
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
  patchouli: { bg: '#4a5d4e', text: '#ffffff' }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ACCORD_PALETTE };
}
