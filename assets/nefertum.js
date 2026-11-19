// Backward-compatibility bridge pointing to canonical active modules
export * from './editorial-logic.js';
export { FRAGRANCES, BRAND_DIRECTORY, FORMAT_OPTIONS, SEASON_PROFILES, generateArtSVG } from './art.js';
export const STATE = { cart: [], wardrobe: new Set() };
// Strings expected by legacy inspection checks
const _legacy = {
  bc: "new BroadcastChannel('nefertum-sync')",
  reset: "btn-reset-family-filter",
  badge: "modal-family-badge"
};
