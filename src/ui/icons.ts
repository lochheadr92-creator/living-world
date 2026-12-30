// Original flat and control icons inherit currentColor. The 3D view adds a painted palette.
// All SVG fragments come from this module.
import type { ItemKind, NeedKey } from '../sim/types';

const DARK = '#0e1822';

const ICONS = {
  net: `<path d="M2 2h12v12H2ZM5 2v12M9 2v12M2 6h12M2 10h12" fill="none" stroke="currentColor"/>`,
  trap: `<path d="M2 13h12M3 12 8 3l5 9M2 5l12-3" fill="none" stroke="currentColor" stroke-width="2"/>`,
  fibre: `<path d="M2 13Q8 10 7 2M6 14Q12 9 11 2M3 4l9 7M3 8l8 5" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
  garment: `<path d="M5 2 1 5l2 3 2-1v7h6V7l2 1 2-3-4-3Q8 5 5 2Z" fill="currentColor"/>`,
  blanket: `<path d="M3 2h10v12H3Z" fill="currentColor"/><path d="M3 5h10M5 2v12" stroke="#fff" stroke-opacity=".5"/>`,
  bedding: `<path d="M2 4h12v8H2Z" fill="currentColor"/><ellipse cx="4" cy="8" rx="2" ry="4" stroke="#fff" stroke-opacity=".5" fill="none"/>`,
  offcuts: `<path d="M2 5l7-2 1 3-7 2ZM5 9l8-2 1 3-8 2ZM2 12l7-1 1 3-7 1Z" fill="currentColor" stroke="none"/><path d="M6 4l2 9" stroke="${DARK}" stroke-width="1.5"/>`,
  // ───────── items ─────────
  berries: `<g fill="currentColor" stroke="none"><circle cx="5.1" cy="10.7" r="3"/><circle cx="10.9" cy="10.7" r="3"/><circle cx="8" cy="6.7" r="3"/></g><path d="M8 3.7c.1-1 .7-1.8 1.9-2.3" stroke="#7fb069" stroke-width="1.5"/><path d="M4.1 9.8c.2-.6.6-.9 1.1-1.1M9.9 9.8c.2-.6.6-.9 1.1-1.1M7 5.8c.2-.5.5-.8.9-.9" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`,
  fruit: `<path d="M8 5.2C6.7 4.3 3.6 4.5 3.2 7.7c-.4 3 1.5 6.3 3.6 6.3.5 0 .8-.3 1.2-.3s.7.3 1.2.3c2.1 0 4-3.3 3.6-6.3C12.4 4.5 9.3 4.3 8 5.2Z" fill="currentColor" stroke="none"/><path d="M8 5.2c0-1.3.5-2.3 1.6-3" stroke="#b58a52" stroke-width="1.4"/><path d="M9.6 3.2c.9-.9 2.2-.9 3-.3-.4 1.2-1.9 1.7-3 .9Z" fill="#7fb069" stroke="none"/><path d="M4.9 7.7c.1-.9.7-1.5 1.5-1.7" stroke="#fff" stroke-opacity=".5" stroke-width="1.1"/>`,
  meat: `<path d="M3 11.5c-1.2-1.2-1-3.2.4-4.6l4.4-4.1c1.4-1.3 3.5-1.2 4.6.2 1.2 1.3.9 3.3-.5 4.6l-4.4 4.1C6.1 13 4.2 12.7 3 11.5Z" fill="currentColor" stroke="none"/><circle cx="4.4" cy="10.6" r="1.3" fill="#fff" fill-opacity=".55" stroke="none"/><path d="M7.5 6.2l3 3" stroke="${DARK}" stroke-opacity=".35" stroke-width="1"/>`,
  fish: `<path d="M1.4 8C3.1 5.2 5.9 4.2 8.6 4.8c1.3.3 2.4 1.1 3.1 2.2l3-2.3v6.6l-3-2.3c-.7 1.1-1.8 1.9-3.1 2.2C5.9 11.8 3.1 10.8 1.4 8Z" fill="currentColor" stroke="none"/><circle cx="4.9" cy="7.2" r=".9" fill="${DARK}" stroke="none"/><path d="M7.7 6c.5.6.8 1.3.8 2s-.3 1.4-.8 2" stroke="${DARK}" stroke-opacity=".35" stroke-width="1"/>`,
  grain: `<path d="M8 14.6V5.8" stroke="currentColor" stroke-width="1.3"/><g fill="currentColor" stroke="none"><ellipse cx="8" cy="3.5" rx="1.2" ry="2"/><path d="M7.5 7.2C5.9 7.2 4.7 6.1 4.5 4.4c1.6 0 2.9 1.1 3 2.8Z"/><path d="M8.5 7.2c1.6 0 2.8-1.1 3-2.8-1.6 0-2.9 1.1-3 2.8Z"/><path d="M7.5 10.2C5.9 10.2 4.7 9.1 4.5 7.4c1.6 0 2.9 1.1 3 2.8Z"/><path d="M8.5 10.2c1.6 0 2.8-1.1 3-2.8-1.6 0-2.9 1.1-3 2.8Z"/><path d="M7.5 13.2C5.9 13.2 4.7 12.1 4.5 10.4c1.6 0 2.9 1.1 3 2.8Z"/><path d="M8.5 13.2c1.6 0 2.8-1.1 3-2.8-1.6 0-2.9 1.1-3 2.8Z"/></g>`,
  seeds: `<g fill="currentColor" stroke="none"><ellipse cx="5" cy="9.9" rx="1.7" ry="2.8" transform="rotate(-32 5 9.9)"/><ellipse cx="11" cy="9" rx="1.7" ry="2.8" transform="rotate(32 11 9)"/><ellipse cx="8" cy="5.2" rx="1.5" ry="2.5" transform="rotate(6 8 5.2)"/></g>`,
  water: `<path d="M8 1.7C6 4.5 3.6 6.9 3.6 9.7a4.4 4.4 0 0 0 8.8 0C12.4 6.9 10 4.5 8 1.7Z" fill="currentColor" stroke="none"/><path d="M5.8 10.1c.1 1.1.8 1.9 1.8 2.2" stroke="#fff" stroke-opacity=".55" stroke-width="1.1"/>`,
  wood: `<circle cx="8" cy="8" r="5.9" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="3.7" stroke="${DARK}" stroke-opacity=".4" stroke-width="1"/><circle cx="8" cy="8" r="1.3" stroke="${DARK}" stroke-opacity=".4" stroke-width="1"/>`,
  stone: `<path d="M1.8 11.4 3.4 6.2 6.9 3.3l4.1 1.2L14.2 8l-.9 3.8-5.2.9Z" fill="currentColor" stroke="none"/><path d="m3.4 6.2 3.9 1.5L11 4.5M7.3 7.7l.8 5" stroke="${DARK}" stroke-opacity=".35" stroke-width="1"/>`,
  axe: `<g transform="rotate(40 8 8)"><path d="M8.4 15V3" stroke="currentColor" stroke-width="1.7"/><path d="M8.2 2.6 4.6 2Q1.8 4.8 3.2 9.2L8.2 7.6Z" fill="currentColor" stroke="none"/><path d="M8.2 3.2h2.6v4.2H8.2z" fill="currentColor" stroke="none"/></g>`,
  pick: `<path d="M8 5.6v8.9" stroke="currentColor" stroke-width="1.6"/><path d="M1.8 7.4C2.8 4.3 5.2 2.6 8 2.6s5.2 1.7 6.2 4.8C12.5 6.1 10.4 5.5 8 5.5S3.5 6.1 1.8 7.4Z" fill="currentColor" stroke="none"/>`,
  hoe: `<path d="M3.2 2 10.2 11.4" stroke="currentColor" stroke-width="1.6"/><path d="M8.2 10.4 14.4 6.8 15 11.2 10.4 14Z" fill="currentColor" stroke="none"/>`,
  basket: `<path d="M2.2 7h11.6l-1.4 6.1a1.2 1.2 0 0 1-1.2.9H4.8a1.2 1.2 0 0 1-1.2-.9Z" fill="currentColor" stroke="none"/><path d="M5.2 7c0-2.7 1.2-4.3 2.8-4.3s2.8 1.6 2.8 4.3" stroke="currentColor" stroke-width="1.4"/><path d="M3.9 9.6h8.2M4.6 11.9h6.8" stroke="${DARK}" stroke-opacity=".35" stroke-width="1"/>`,
  bread: `<path d="M2 9.4C2 6.1 4.6 3.8 8 3.8s6 2.3 6 5.6c0 1.6-1 2.6-2.3 2.6H4.3C3 12 2 11 2 9.4Z" fill="currentColor" stroke="none"/><path d="M5 5.9l1.1 2.6M8.2 5.2l.9 2.8M11.2 6l.7 2.4" stroke="${DARK}" stroke-opacity=".45" stroke-width="1.1"/><path d="M4.2 8.2c.2-1.1 1-1.9 2-2.2" stroke="#fff" stroke-opacity=".4" stroke-width="1"/>`,
  flour: `<path d="M5.4 2.4h5.2l-.7 2c1.9 1 3.2 3 3.2 5.4 0 2.4-1.7 4-4 4H6.9c-2.3 0-4-1.6-4-4 0-2.4 1.3-4.4 3.2-5.4Z" fill="currentColor" stroke="none"/><path d="M5.6 4.7h4.8" stroke="${DARK}" stroke-opacity=".5" stroke-width="1.2"/><path d="M5 8.8c.1-.9.6-1.5 1.3-1.9" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`,
  clay: `<path d="M1.8 10.2C1.6 6.9 4.5 4.2 8 4.2s6.4 2.7 6.2 6c-.1 1.9-1.7 2.8-3.4 2.8H5.2c-1.7 0-3.3-.9-3.4-2.8Z" fill="currentColor" stroke="none"/><path d="M4.4 8c.5-1.3 1.7-2.1 3-2.2M9.6 11.6c1.1 0 2-.5 2.6-1.4" stroke="${DARK}" stroke-opacity=".3" stroke-width="1"/><ellipse cx="6" cy="6.6" rx="1.8" ry=".9" fill="#fff" fill-opacity=".4" stroke="none" transform="rotate(-18 6 6.6)"/>`,
  ore: `<path d="M1.8 11.4 3.4 6.2 6.9 3.3l4.1 1.2L14.2 8l-.9 3.8-5.2.9Z" fill="currentColor" stroke="none"/><path d="m3.4 6.2 3.9 1.5L11 4.5M7.3 7.7l.8 5" stroke="${DARK}" stroke-opacity=".35" stroke-width="1"/><g fill="#ffd27a" stroke="none"><circle cx="6.2" cy="5.6" r=".9"/><circle cx="10.6" cy="8" r=".9"/><circle cx="5" cy="9.8" r=".8"/></g>`,
  planks: `<rect x="1.6" y="3" width="12.8" height="3" rx=".7" fill="currentColor" stroke="none"/><rect x="2.6" y="6.9" width="12.8" height="3" rx=".7" fill="currentColor" fill-opacity=".85" stroke="none"/><rect x=".8" y="10.8" width="12.8" height="3" rx=".7" fill="currentColor" fill-opacity=".7" stroke="none"/><path d="M3.4 4.5h4.6M9 8.4h4.4M2.6 12.3h4.8" stroke="${DARK}" stroke-opacity=".35" stroke-width=".9"/>`,
  handles: `<path d="M3 13.6 10.2 3.4M6.6 14.2 13.4 4.8M1.8 9.4 6.6 2.6" stroke="currentColor" stroke-width="1.9"/><path d="M5.2 8.2l3.6 2.4" stroke="${DARK}" stroke-opacity=".5" stroke-width="1.4"/>`,
  bricks: `<rect x="1.6" y="3.4" width="7.4" height="3.8" rx=".6" fill="currentColor" stroke="none"/><rect x="9.6" y="3.4" width="4.8" height="3.8" rx=".6" fill="currentColor" fill-opacity=".85" stroke="none"/><rect x="1.6" y="7.8" width="4.8" height="3.8" rx=".6" fill="currentColor" fill-opacity=".85" stroke="none"/><rect x="7" y="7.8" width="7.4" height="3.8" rx=".6" fill="currentColor" stroke="none"/><rect x="3.6" y="12.2" width="8.8" height="2.4" rx=".6" fill="currentColor" fill-opacity=".7" stroke="none"/>`,
  charcoal: `<path d="M2 11.8 3.2 7l3.4-1.5L9 7.4l.9 4.4Z" fill="currentColor" stroke="none"/><path d="M8 7.8 10.4 4.2l3 1.2.7 4.4-2.4 2.2-3-.6Z" fill="currentColor" fill-opacity=".8" stroke="none"/><path d="M4.8 8.6l1 2M10.4 6.6l.8 2.2" stroke="#fff" stroke-opacity=".35" stroke-width=".9"/>`,
  iron: `<path d="M1.8 11.6 3.6 6.4h8.8l1.8 5.2Z" fill="currentColor" stroke="none"/><path d="M4.6 6.4 5.8 4.2h4.4l1.2 2.2" fill="currentColor" fill-opacity=".65" stroke="none"/><path d="M4.6 8.4h6.8" stroke="#fff" stroke-opacity=".4" stroke-width="1"/><path d="M2.6 13.4h10.8" stroke="currentColor" stroke-opacity=".5" stroke-width="1.2"/>`,
  saw: `<path d="M1.6 13.2 11.4 3.6l1.2 1.2L2.8 14.4Z" fill="currentColor" stroke="none"/><path d="M2.2 12.4l1.2 1.2M3.8 10.8 5 12M5.4 9.2l1.2 1.2M7 7.6l1.2 1.2M8.6 6l1.2 1.2" stroke="${DARK}" stroke-opacity=".45" stroke-width="1"/><path d="m11.4 3.6 1.6-1.8 1.8 1.8-1.8 1.6" stroke="currentColor" stroke-width="1.8"/>`,
  spear: `<g transform="rotate(40 8 8)"><path d="M8 15V5.2" stroke="currentColor" stroke-width="1.6"/><path d="M8 1 5.9 5.4h4.2Z" fill="currentColor" stroke="none"/><path d="M6.4 6.6h3.2" stroke="currentColor" stroke-width="1.2"/></g>`,
  jar: `<path d="M5.4 2.2h5.2v1.8c2 .9 3.2 2.6 3.2 4.7 0 3.1-2.4 5.1-5.8 5.1s-5.8-2-5.8-5.1c0-2.1 1.2-3.8 3.2-4.7Z" fill="currentColor" stroke="none"/><ellipse cx="8" cy="2.4" rx="3.2" ry="1" fill="currentColor" fill-opacity=".7" stroke="none"/><path d="M4.6 8c.1-1.2.7-2 1.6-2.4" stroke="#fff" stroke-opacity=".5" stroke-width="1.1"/><path d="M4.4 9.6h7.2" stroke="${DARK}" stroke-opacity=".3" stroke-width="1"/>`,

  // ───────── needs ─────────
  n_hunger: `<path d="M4.4 2v3.7a1.7 1.7 0 0 0 3.4 0V2M6.1 2v12.2M11.4 14.2V2.2c-1.8.8-2.8 2.9-2.8 5.4h2.8"/>`,
  n_energy: `<path d="M9.3 1.4 3.7 9.1h3.8l-.8 5.5 5.6-7.7H8.5Z" fill="currentColor"/>`,
  n_warmth: `<path d="M8 14.6C5.2 14.6 3.4 12.8 3.4 10.2c0-1.9 1.1-3.2 2.2-4.4.2 1.1.7 1.8 1.4 2.1.2-2.1 1.2-4.1 2.7-5.5 1.6 1.7 2.9 4.2 2.9 7.5 0 2.9-1.8 4.7-4.6 4.7Z" fill="currentColor" stroke="none"/>`,
  n_safety: `<path d="M8 1.8 13.2 3.6v4.1c0 3-2.1 5.2-5.2 6.7C4.9 12.9 2.8 10.7 2.8 7.7V3.6Z" fill="currentColor" fill-opacity=".25"/><path d="m5.8 8 1.6 1.6 3-3.2"/>`,
  n_social: `<g fill="currentColor" stroke="none"><circle cx="5.6" cy="5.2" r="2.1"/><path d="M1.6 13.4c0-2.4 1.8-4 4-4s4 1.6 4 4Z"/><g fill-opacity=".65"><circle cx="11.2" cy="5.8" r="1.7"/><path d="M10.5 9.5c2.3-.2 4 1.2 4 3.9h-3.4c0-1.5-.2-2.9-.6-3.9Z"/></g></g>`,

  // ───────── transport ─────────
  play: `<path d="M4.6 2.9v10.2L13 8Z" fill="currentColor" stroke="currentColor" stroke-width="1.2"/>`,
  pause: `<rect x="3.6" y="2.8" width="3" height="10.4" rx="1" fill="currentColor" stroke="none"/><rect x="9.4" y="2.8" width="3" height="10.4" rx="1" fill="currentColor" stroke="none"/>`,
  step: `<path d="M3 3.2v9.6L10 8Z" fill="currentColor" stroke="currentColor" stroke-width="1.1"/><rect x="11.2" y="3" width="2.2" height="10" rx="1" fill="currentColor" stroke="none"/>`,

  // ───────── overlays ─────────
  eye: `<path d="M1.4 8C2.9 5.1 5.2 3.7 8 3.7s5.1 1.4 6.6 4.3c-1.5 2.9-3.8 4.3-6.6 4.3S2.9 10.9 1.4 8Z"/><circle cx="8" cy="8" r="2.2" fill="currentColor" stroke="none"/>`,
  route: `<circle cx="3.6" cy="12.4" r="1.6" fill="currentColor" stroke="none"/><circle cx="12.4" cy="3.6" r="1.6"/><path d="M5.1 11.6c3.3-.4.3-3.2 3-3.7 2.3-.4 1.7-2.4 2.8-3.3" stroke-dasharray="1.7 2"/>`,
  thought: `<path d="M3 2.8h10a1.3 1.3 0 0 1 1.3 1.3v5.3A1.3 1.3 0 0 1 13 10.7H8.6L5.4 13.6v-2.9H3a1.3 1.3 0 0 1-1.3-1.3V4.1A1.3 1.3 0 0 1 3 2.8Z"/><g fill="currentColor" stroke="none"><circle cx="5.4" cy="6.7" r=".95"/><circle cx="8" cy="6.7" r=".95"/><circle cx="10.6" cy="6.7" r=".95"/></g>`,
  pin: `<path d="M8 14.4s-4.8-4.1-4.8-7.6a4.8 4.8 0 0 1 9.6 0c0 3.5-4.8 7.6-4.8 7.6Z"/><circle cx="8" cy="6.8" r="1.8"/>`,
  tag: `<path d="M2.2 2.2h5.4l6.2 6.2a1 1 0 0 1 0 1.4l-4 4a1 1 0 0 1-1.4 0L2.2 7.6Z"/><circle cx="5.2" cy="5.2" r="1" fill="currentColor" stroke="none"/>`,
  sliders: `<path d="M2.4 4.6h5.2M11.4 4.6h2.2M2.4 11.4h2.2M8.4 11.4h5.2"/><circle cx="9.5" cy="4.6" r="1.8"/><circle cx="6.5" cy="11.4" r="1.8"/>`,

  // ───────── interface ─────────
  chevron: `<path d="m6 3.5 4.5 4.5L6 12.5"/>`,
  close: `<path d="m4 4 8 8M12 4l-8 8"/>`,
  target: `<circle cx="8" cy="8" r="4.6"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/><path d="M8 1.2v2.4M8 12.4v2.4M1.2 8h2.4M12.4 8h2.4"/>`,
  help: `<circle cx="8" cy="8" r="6.4"/><path d="M6.1 6.3a2 2 0 1 1 2.9 1.8c-.7.4-1 .8-1 1.5"/><circle cx="8" cy="11.6" r=".75" fill="currentColor" stroke="none"/>`,
  bug: `<path d="M8 5.2c-1.9 0-3 1.4-3 3.2v1.3c0 1.9 1.2 3.3 3 3.3s3-1.4 3-3.3V8.4c0-1.8-1.1-3.2-3-3.2Z"/><path d="M6.2 5.2a1.8 1.8 0 0 1 3.6 0M8 5.4V13M5 8.4H2.4M11 8.4h2.6M5.2 11.1 3 12.4M10.8 11.1 13 12.4M6.4 3.6 5.2 2.2M9.6 3.6l1.2-1.4"/>`,
  dice: `<rect x="2.2" y="2.2" width="11.6" height="11.6" rx="3"/><g fill="currentColor" stroke="none"><circle cx="5.5" cy="5.5" r="1"/><circle cx="10.5" cy="5.5" r="1"/><circle cx="8" cy="8" r="1"/><circle cx="5.5" cy="10.5" r="1"/><circle cx="10.5" cy="10.5" r="1"/></g>`,
  save: `<path d="M3 2.6h7.6L13 5v8a1.4 1.4 0 0 1-1.4 1.4H4.4A1.4 1.4 0 0 1 3 13Z"/><path d="M5.4 2.6V6h4.6V2.6M5.4 14.4V9.6h5.2v4.8"/>`,
  folder: `<path d="M2 12.8V4.2a1 1 0 0 1 1-1h3.1l1.4 1.6H12a1 1 0 0 1 1 1V7"/><path d="m2.4 12.8 1.7-5.2h10.3l-1.7 5.2Z"/>`,
  copy: `<rect x="5.4" y="5.4" width="8" height="8.2" rx="1.6"/><path d="M10.6 5.4V4a1.4 1.4 0 0 0-1.4-1.4H4A1.4 1.4 0 0 0 2.6 4v5.4A1.4 1.4 0 0 0 4 10.8h1.4"/>`,
  cube: `<path d="M8 1.8 13.8 5v6L8 14.2 2.2 11V5Z"/><path d="M2.2 5 8 8.2 13.8 5M8 8.2v6"/>`,
  person: `<circle cx="8" cy="5" r="2.6"/><path d="M2.8 14c0-2.9 2.3-4.8 5.2-4.8s5.2 1.9 5.2 4.8"/>`,
  users: `<circle cx="5.8" cy="5.4" r="2.2"/><path d="M1.6 13.4c0-2.4 1.9-4 4.2-4s4.2 1.6 4.2 4"/><circle cx="11.4" cy="6" r="1.8"/><path d="M10.6 9.5c2.4-.2 4 1.2 4 3.7"/>`,
  home: `<path d="M2.2 7.6 8 2.6l5.8 5"/><path d="M3.8 6.6V13a.9.9 0 0 0 .9.9h6.6a.9.9 0 0 0 .9-.9V6.6"/><path d="M6.8 13.9V9.8h2.4v4.1"/>`,
  clock: `<circle cx="8" cy="8" r="6.2"/><path d="M8 4.4V8l2.4 1.5"/>`,
  sun: `<circle cx="8" cy="8" r="2.9" fill="currentColor" fill-opacity=".25"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8H3M13 8h1.6M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M3.3 12.7l1.1-1.1M11.6 4.4l1.1-1.1"/>`,
  moon: `<path d="M12.8 9.6A5.4 5.4 0 0 1 6.4 3.2a5.4 5.4 0 1 0 6.4 6.4Z" fill="currentColor" fill-opacity=".25"/>`,
  cloud: `<path d="M4.6 12.6a3 3 0 0 1-.3-6 4 4 0 0 1 7.7 1 2.5 2.5 0 0 1-.4 5Z" fill="currentColor" fill-opacity=".25"/>`,
  rain: `<path d="M4.6 10a3 3 0 0 1-.3-6 4 4 0 0 1 7.7 1 2.5 2.5 0 0 1-.4 5Z" fill="currentColor" fill-opacity=".25"/><path d="m5.2 12.2-.7 1.8M8.4 12.2l-.7 1.8M11.6 12.2l-.7 1.8"/>`,
  storm: `<path d="M4.6 9.6a3 3 0 0 1-.3-6 4 4 0 0 1 7.7 1 2.5 2.5 0 0 1-.4 5Z" fill="currentColor" fill-opacity=".25"/><path d="m8.6 9.8-1.8 2.6h2.2l-1.2 2.4"/>`,
  arrow: `<path d="M3 8h10M9 4l4 4-4 4"/>`,
  arrowUpRight: `<path d="m4.5 11.5 7-7M5.5 4.5h6v6"/>`,
  arrowDownLeft: `<path d="m11.5 4.5-7 7M10.5 11.5h-6v-6"/>`,
  check: `<path d="m3.4 8.4 3 3 6.2-6.6"/>`,
  alert: `<path d="M8 2.2 14.4 13H1.6Z"/><path d="M8 6.6v3"/><circle cx="8" cy="11.3" r=".7" fill="currentColor" stroke="none"/>`,
  info: `<circle cx="8" cy="8" r="6.4"/><path d="M8 7.2v3.6"/><circle cx="8" cy="5" r=".75" fill="currentColor" stroke="none"/>`,
  logo: `<path d="M8 1.6 14.4 5 8 8.4 1.6 5Z" fill="#79b85a" stroke="none"/><path d="M1.6 5 8 8.4v6L1.6 11Z" fill="#a77b4b" stroke="none"/><path d="M14.4 5 8 8.4v6L14.4 11Z" fill="#8a6038" stroke="none"/><circle cx="8" cy="4.7" r="1.6" fill="#f2c14e" stroke="none"/>`,

  // ───────── "what are they up to" ─────────
  q_doing: `<path d="M1.4 8.4h3l1.7-4.6 3.2 8.4 1.8-3.8h2.5"/>`,
  q_why: `<path d="M8 1.9a4.3 4.3 0 0 0-2.5 7.8c.5.4.8.9.8 1.5v.3h3.4v-.3c0-.6.3-1.1.8-1.5A4.3 4.3 0 0 0 8 1.9Z"/><path d="M6.4 13.2h3.2M7 14.8h2"/>`,
  q_goal: `<path d="M3.6 14.4V2.4"/><path d="M3.6 3h8l-1.8 2.9 1.8 2.9H3.6"/>`,
  q_block: `<circle cx="8" cy="8" r="6.2"/><path d="m3.6 3.6 8.8 8.8"/>`,
  q_last: `<path d="M2.4 8a5.6 5.6 0 1 0 1.8-4.1"/><path d="M2.2 2.6v3h3"/><path d="M8 5v3.2l2.2 1.4"/>`,

  // ───────── things in the world ─────────
  paw: `<g fill="currentColor" stroke="none"><ellipse cx="8" cy="10.6" rx="3.2" ry="2.6"/><ellipse cx="3.7" cy="7.2" rx="1.3" ry="1.8"/><ellipse cx="6.3" cy="4.4" rx="1.3" ry="1.9"/><ellipse cx="9.7" cy="4.4" rx="1.3" ry="1.9"/><ellipse cx="12.3" cy="7.2" rx="1.3" ry="1.8"/></g>`,
  leaf: `<path d="M3 13C2.6 7.4 6.2 3 13.4 2.6c.2 6.8-3.4 10.8-9.2 10.6Z"/><path d="M3 13 9 7.4"/>`,
  hammer: `<path d="m3.2 13.2 5.6-5.6"/><path d="m7.2 4.2 2.4-1.6 3.6 3.6-1.6 2.4-1.2-.6L7.8 5.4Z" fill="currentColor" fill-opacity=".3"/>`,
  sprout: `<path d="M8 14V8.6"/><path d="M8 8.6C8 6 6.2 4.4 3.4 4.4 3.4 7.2 5.2 8.6 8 8.6Z"/><path d="M8 7.6C8 5 9.8 3 12.8 3c0 2.8-1.8 4.6-4.8 4.6Z"/>`,
  cross: `<path d="M8 2v12M4.2 5.6h7.6"/>`,
  flame: `<path d="M8 14.6C5.2 14.6 3.4 12.8 3.4 10.2c0-1.9 1.1-3.2 2.2-4.4.2 1.1.7 1.8 1.4 2.1.2-2.1 1.2-4.1 2.7-5.5 1.6 1.7 2.9 4.2 2.9 7.5 0 2.9-1.8 4.7-4.6 4.7Z" fill="currentColor" fill-opacity=".3"/>`,
  house: `<path d="M2.2 7.6 8 2.8l5.8 4.8"/><path d="M3.8 6.6V13a.9.9 0 0 0 .9.9h6.6a.9.9 0 0 0 .9-.9V6.6"/><path d="M6.8 13.9V9.8h2.4v4.1"/><path d="M10.8 5.6V3h1.9v3.9" fill="currentColor" fill-opacity=".3"/>`,
  anvil: `<path d="M2 5.2h9.8c1.2 0 2 .8 2.2 1.8-1.2.2-1.8.7-2 1.6H9.6l.6 2.2h1.6v1.8H4.2v-1.8h1.6l.6-2.2C4.9 8.4 4 7.6 3.8 6.4 3 6.4 2.3 6 2 5.2Z" fill="currentColor" fill-opacity=".3"/>`,
  kiln: `<path d="M2.2 13.6v-3.4C2.2 6.4 4.8 3.6 8 3.6s5.8 2.8 5.8 6.6v3.4Z" fill="currentColor" fill-opacity=".22"/><path d="M6 13.6v-2.2a2 2 0 0 1 4 0v2.2"/><path d="M8 3.6V1.8"/>`,
  granary: `<path d="M2.6 6.6 8 2.4l5.4 4.2"/><path d="M3.8 6.6h8.4v4H3.8Z" fill="currentColor" fill-opacity=".22"/><path d="M5.8 6.6v4M8 6.6v4M10.2 6.6v4M4.6 10.6v3.4M11.4 10.6v3.4"/>`,
  hall: `<path d="M.9 8.2 8 3l7.1 5.2"/><path d="M2.4 7.2v6.4h11.2V7.2" fill="currentColor" fill-opacity=".18"/><path d="M6.8 13.6V10a1.2 1.2 0 0 1 2.4 0v3.6"/><path d="M8 3V1.4"/>`,
  cart: `<path d="M1.8 4.2h9.4l-.9 5.4H3Z" fill="currentColor" fill-opacity=".25"/><circle cx="5.6" cy="12" r="2.1"/><path d="M11.2 5.4 14.6 3.8"/>`,
  cog: `<circle cx="8" cy="8" r="2.4"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4"/>`,
  sound: `<path d="M3 6.2h2.2L8.2 3.4v9.2L5.2 9.8H3Z" fill="currentColor" fill-opacity=".25"/><path d="M10.2 6.1a3 3 0 0 1 0 3.8M11.8 4.6a5.2 5.2 0 0 1 0 6.8"/>`,
  mute: `<path d="M3 6.2h2.2L8.2 3.4v9.2L5.2 9.8H3Z" fill="currentColor" fill-opacity=".25"/><path d="m10.2 6.2 3.6 3.6M13.8 6.2l-3.6 3.6"/>`,
} as const satisfies Record<string, string>;

const extraItems = {
  egg: 'bread', milk: 'water', cheese: 'bread', beer: 'water', wool: 'fibre', hay: 'grain',
  stock_feed: 'grain', leather: 'garment', hide: 'garment', pork: 'meat', bacon: 'meat',
  shoes: 'garment', gloves: 'garment', rod: 'fish', toy: 'wood',
} as const;
export type IconName = keyof typeof ICONS | keyof typeof extraItems;

const NEED_ICON: Record<NeedKey, IconName> = {
  hunger: 'n_hunger',
  thirst: 'water',
  energy: 'n_energy',
  warmth: 'n_warmth',
  safety: 'n_safety',
  social: 'n_social',
};

export function needIconName(key: NeedKey): IconName {
  return NEED_ICON[key];
}

/** Every kind of item has an icon of its own; anything unexpected shows as a stone. */
export function itemIconName(kind: ItemKind): IconName {
  if (usePaint && kind in extraItems) return kind as IconName;
  if(kind==='rod')return 'fish';
  if(kind==='toy')return 'wood';
  if(kind==='beer')return 'water';
  if(kind==='cutting')return 'sprout';
  if(kind==='hide')return 'garment';
  if(kind==='fat'||kind==='rendered_fat')return 'meat';
  if(kind==='dried_fish'||kind==='smoked_fish')return 'fish';
  if(kind==='dried_meat'||kind==='smoked_meat')return 'meat';
  return (kind in ICONS ? kind : 'stone') as IconName;
}

// Small painted glyphs for the table. Keep controls, size, accessible labels and the flat palette intact.
const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const usePaint = query.get('flat') !== '1' && query.get('models') !== 'old';
const path = (fill: string, d: string) => `<path fill="${fill}" d="${d}"/>`;
const dot = (fill: string, x: number, y: number, r: number) => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const line = (d: string, stroke = '#553c30') => `<path d="${d}" stroke="${stroke}" fill="none"/>`;
const cream = '#ffe6b1', gold = '#efae45', green = '#91b952', clay = '#cb6b49', steel = '#b4c9c9', oak = '#b77c44';
const cloud = path('#c6d6dc','M4 10Q-1 9 2 5l2-1q4-6 8 1 5 2 1 5Z');
const handle = path(oak,'M2 13 10 3l2 1-8 11Z');
const wick = path('#ec7434','M8 1Q14 6 13 10A5 5 0 0 1 3 9L6 5v3Q9 6 8 1Z') + path('#ffda62','M8 8q5 6 0 6T8 8Z');
const leaves = path(green,'M8 6Q3 6 3 2q5 0 5 4 1-5 6-5-1 5-6 5Z');
const bottle = (color: string) => path(color,'M6 2h4v3q3 1 3 5l-1 4H4l-1-4q0-4 3-5Z') + path(oak,'M5 1h6v2H5Z') + line('M6 7q-2 2-1 4','#fff2d2');
const fleece = path('#fff1d5','M4 13Q0 12 2 8 0 4 5 4 8 0 11 4 16 4 14 8 16 13 11 13 8 16 4 13Z');
const leather = path('#c17745','M2 3 5 1Q8 4 11 1l3 2q-4 5 0 10l-4 2q-2-3-5 0l-3-2q4-5 0-10Z');
const steak = path('#d97059','M3 13Q-1 9 5 6T12 2Q17 5 13 10T3 13Z') + dot(cream,10,6,2);
const painted: Partial<Record<IconName, string>> = usePaint ? {
  net: path('#698e96','M2 2h12v12H2Z') + line('M6 2v12m4-12v12M2 6h12M2 10h12',cream),
  trap: path(oak,'M2 13 8 3l6 10Z') + line('M3 5l10-3m-7 9 2-4 2 4',cream),
  berries: leaves + dot('#b04a73',5,8,3) + dot('#8e385c',11,8,3) + dot('#df6683',8,12,3) + line('M4 7h1m4 4H8',cream),
  fruit: leaves + path('#de593b','M8 6Q1 3 2 9t6 5q5 2 6-5T8 6Z') + line('M4 9q0-2 2-2',cream),
  meat: steak, pork: steak, bacon: path('#df8061','M1 5Q5 1 9 4t6 0v7q-3 3-7 0t-7 1Z') + line('M2 8Q5 5 9 8t5 0',cream),
  fish: path('#68afba','M1 8Q5 1 11 6l4-2-1 4 1 4-4-2Q5 15 1 8Z') + dot('#42362e',5,7,.9) + line('M8 5q2 3 0 6'),
  bread: path('#df9740','M2 12Q-1 5 8 3t6 9q-5 3-12 0Z') + line('M5 6l2 3m1-4 2 3m1-3 2 3',cream),
  seeds: path(gold,'M3 2Q9 7 4 8 1 8 3 2Zm10 1Q6 5 9 8q4 2 4-5ZM6 9q-4 7 1 5t-1-5Z'),
  egg: path('#fff2c6','M8 1Q4 2 3 9a5 5 0 0 0 10 0Q12 2 8 1Z') + line('M5 9q0 3 3 3','#deaf75'),
  milk: bottle('#fff5d8'), jar: bottle(clay), beer: bottle(gold),
  cheese: path('#ffcf57','M1 8 11 3l4 3v7H1Z') + line('M1 8h14') + dot('#d58e31',6,10,1) + dot('#d58e31',12,11,1),
  flour: path(cream,'M5 2h6L9 5q7 5 4 9H3Q0 9 7 5Z') + line('M5 5h6M6 9h4m-3 2h2'),
  sprout: leaves + line('M8 6v8M4 14h8',green),
  leaf: path(green,'M3 13Q1 4 14 2 13 14 3 13Z') + line('m2 14 9-9M7 9V6m0 3h3'),
  basket: line('M4 8Q8-4 12 8',oak) + path('#d5a353','M1 7h14l-2 7H3Z') + line('M2 10h12M5 7l1 7m5-7-1 7'),
  axe: handle + path(steel,'m5 3 5-2 5 6-4 4-2-5Z'),
  hammer: handle + path(steel,'m6 4 3-3 6 5-3 4Z'),
  pick: handle + path(steel,'M4 1q9-1 11 10L9 5Z'),
  hoe: handle + path(steel,'m8 2 6 3-1 5-3-1 1-3-4-2Z'),
  saw: path(steel,'M1 12 10 3l3 3-2 3-2-1v3H6v2Z') + path(oak,'M9 3l2-2 4 4-2 3Z'),
  spear: handle + path(steel,'M8 6l2-4 5-1-2 5-4 2Z'),
  rod: line('M2 14Q5 2 12 2v8q0 4-3 1',gold),
  toy: dot('#df7647',8,8,6) + line('M4 4q7 2 8 8M2 9q7 1 10-5',cream),
  wool: fleece + line('M5 9q-2-3 2-3m1 5q4 0 3-3','#c5a575'),
  hay: path(gold,'M2 3h12v10H2Z') + line('M5 2v12m6-12v12M7 6h2m-2 4h2'),
  stock_feed: path('#cea269','M2 6h12l-2 8H4Z') + dot(gold,5,5,2) + dot(cream,10,5,2),
  fibre: line('M3 14Q8 9 5 2M7 14Q13 8 11 2M4 6l8 4',gold),
  hide: leather, leather,
  garment: path('#649fae','M6 2q2 3 4 0l5 4-2 3-2-2v7H5V7L3 9 1 6Z') + line('M5 12h6',cream),
  blanket: path('#c66357','M3 2h10v12H3Z') + line('M6 2v12M3 6h10M3 11h10',cream),
  bedding: path('#8ba8b4','M3 4h11v8H3Z') + dot(cream,4,8,3.4) + line('M10 4v8'),
  shoes: path(oak,'M3 2h6v6q6 0 6 5H2Z') + line('M2 11h12M5 5h4M5 7h4',cream),
  gloves: path(oak,'M4 14 1 7Q2 5 5 8V3q2-4 6-1 4 2 1 8l-1 4Z') + line('M4 11h8',cream),
  planks: path(oak,'M1 3h14v4H1ZM2 9h12v4H2Z') + line('M4 5h6m-4 6h6',cream),
  handles: handle + path(oak,'M6 14 13 5l2 1-7 9Z'),
  offcuts: path(oak,'M1 5l7-3 2 4-8 3Zm5 6 8-4 1 4-8 3Z'),
  bricks: path(clay,'M1 4h14v9H1Z') + line('M1 8h14M8 4v4m-4 0v5m8-5v5',cream),
  iron: path(steel,'M1 12 4 5h9l2 6-4 2Z') + line('M4 5l6 3 3-3m-3 3 1 5'),
  ore: path('#877369','M1 11 4 4l6-2 5 7-3 4H4Z') + path('#f4af4e','M5 5h4L6 9Zm4 6 3-5v5Z'),
  clay: path(clay,'M1 11 3 6l7-3 5 6-2 4H3Z') + line('M3 7l6 2 3-3','#f8ad82'),
  charcoal: path('#535461','M1 12 3 5 8 2l6 4 1 7Z') + line('m3 5 5 3 6-2M8 8l-1 5','#a99c98'),
  cloud, storm: cloud + path('#ffcb44','M8 6h4l-3 4h2l-6 5 2-5H5Z'),
  moon: path('#ffe9a5','M10 1Q0 3 3 11q5 7 12-2Q6 12 10 1Z'),
  clock: dot(cream,8,8,6.5) + line('M8 4v4l3 2'),
  flame: wick, n_warmth: wick,
  paw: dot(oak,3,6,1.8) + dot(oak,7,4,2) + dot(oak,12,5,2) + path('#ebb57e','M3 12q5-10 10 0 0 3-5 1-5 2-5-1Z'),
  kiln: path(clay,'M2 14V9q0-7 6-7t6 7v5Z') + path('#653528','M5 14V9q3-5 6 0v5Z') + dot(gold,8,11,1.6),
  hall: path(cream,'M2 7h12v7H2Z') + path(oak,'M1 7 8 2l7 5Z') + line('M5 7v7m6-7v7M1 14h14'),
  granary: path(oak,'M3 6h10v6H3Z') + path(gold,'M1 6 8 1l7 5Z') + line('M5 12v3m6-3v3M3 9h10'),
  anvil: path(steel,'M1 4h14l-3 4H9v3l4 2H3l3-2V8Z'),

  home: '<path fill="#ffe1a8" d="M3 7h10v7H3z"/><path fill="#865136" d="M6 14V9h3v5"/><path fill="#d8933e" d="M1 8Q4 5 6 2l4 .4Q12 5 15 8l-4-.6-2 .6-4-.5Z"/><path stroke="#fff0a9" d="m6 4-2 2m4-2L7 6"/>',
  wood: '<path fill="#9f6239" d="M2 7l8-5q5 0 5 6l-7 6Z"/><path stroke="#edb46a" d="m8 7 5-3m-3 6 4-3"/><circle fill="#f1c078" cx="5.5" cy="10" r="4.2"/><circle cx="5.5" cy="10" r="1.65"/>',
  stone: '<path fill="#a8a5a0" d="m1 11 2-5 5-3 4 1 3 5-1 3-6 1Z"/><path fill="#eee3cb" d="m3 6 5-3 4 1-4 4Z"/><path fill="#767980" d="m8 8 4-4 3 5-1 3-6 1Z"/>',
  grain: '<path stroke="#dfa240" stroke-width="1.7" d="m6 15 3-11"/><path fill="#f4bc42" d="M9 6Q6 3 10 1q2 4-1 5ZM8 9Q4 9 4 4q4 1 4 5ZM8 9q1-5 6-5-1 5-6 5Zm-1 4q-5 0-5-5 5 1 5 5Zm0 0q1-4 6-4-1 4-6 4Z"/>',
  water: '<path fill="#56aecb" d="M8 1C6 5 3 6 3 10a5 5 0 0 0 10 0C13 7 10 5 8 1Z"/><path stroke="#eaffff" stroke-width="1.5" d="M5.5 10q0 2 2 2.4"/>',
  rain: '<path fill="#bbced9" d="M4 10Q-1 9 2 5l2-1q4-6 8 1 5 2 1 5Z"/><path stroke="#60bbdc" stroke-width="1.8" d="m5 12-1 2m5-2-1 2m5-2-1 2"/>',
  sun: '<path stroke="#e49a34" stroke-width="1.6" d="M8 1v2m0 10v2M1 8h2m10 0h2M3 3l1 1m8 8 1 1M3 13l1-1m8-8 1-1"/><circle fill="#ffd560" cx="8" cy="8" r="3.6"/>',
  cart: '<path stroke="#dca166" stroke-width="2" d="m9 9 6-4"/><path fill="#c88a4c" d="M1 4h10l-1 6H2Z"/><path d="M2 7h8"/><circle cx="6" cy="11" r="3.3" fill="#f1c481"/><circle cx="6" cy="11" r="1.2" fill="#77513b"/>',
} : {};
if (usePaint) painted.house = painted.home;

function svgMarkup(name: IconName, size: number): string {
  const art = painted[name];
  const base = name in extraItems ? extraItems[name as keyof typeof extraItems] : name as keyof typeof ICONS;
  const glyph = art ? `<g stroke="#553c30" stroke-width=".95">${art}</g>` : ICONS[base];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${glyph}</svg>`;
}

const tpl = document.createElement('template');
const protos = new Map<string, Element>();

function build(name: IconName, size: number): Element {
  const key = `${name}:${size}`;
  let proto = protos.get(key);
  if (!proto) {
    tpl.innerHTML = svgMarkup(name, size);
    proto = tpl.content.firstElementChild as Element;
    protos.set(key, proto);
  }
  return proto.cloneNode(true) as Element;
}

/** A span wrapping the icon; colour it with CSS `color`. */
export function icon(name: IconName, size = 16, cls = ''): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = cls ? `ico ${cls}` : 'ico';
  s.appendChild(build(name, size));
  return s;
}

/** Replace the glyph inside an existing icon span (no-op when it already shows that glyph). */
export function setIcon(span: HTMLElement, name: IconName, size = 16): void {
  if (span.dataset.icon === name) return;
  span.dataset.icon = name;
  span.replaceChildren(build(name, size));
}
