import { HOUSEHOLD_COLORS } from '../../render/palette';
// Shared helpers and the palette of the model.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** household colour numbers (0..9) to paint */
// the game's own household colours, so a person's sash and their roof agree
export const HOUSEHOLD = HOUSEHOLD_COLORS;
export const hhColour = (i) => (i === undefined || i === null || i < 0 ? '#8d8578' : HOUSEHOLD[i % HOUSEHOLD.length]);
export const SKIN = ['#f0cba8', '#dfae85', '#c68d63', '#a96f4a', '#855236', '#6a3f29'];
export const HAIR = ['#2a1f1a', '#4a3020', '#74491f', '#a9773a', '#c9a060', '#8a3b22'];
export const EVENT_INK = { survival: '#ef8f7f', social: '#c7a6ff', build: '#d8b98a', farm: '#e3c25f', life: '#8fd08a', nature: '#7fc3e0', danger: '#ff6f61', trade: '#c7a6ff', conflict: '#ff6f61', work: '#d8b98a' };
