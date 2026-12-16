// Scenery Phase 1: the look of each yard prop (yard_props.ts decides which and where). Each kind and variant is drawn once into the
// SpriteCache and blitted, like stackSprite in goods.ts. Drawn in the building's own call, so it takes the home's depth and the night tint.
import type { Building } from '../sim/types';
import { yardSlots, type YardProp } from './yard_props';
import { SpriteCache, blit, ellipse, line, poly, type Pt } from './sprites';

const iso = (wx: number, wy: number): [number, number] => [(wx - wy) * 32, (wx + wy) * 16];

const W = 36;
const H = 44;
const AX = 18;
const AY = 36;

const WOOD = '#7a5233';
const WOOD_D = '#4e3420';
const WOOD_L = '#a27a4f';
const IRON = '#5d6066';
const IRON_D = '#34363b';
const STONE = '#9a978d';
const STONE_D = '#6f6c64';
const CLAY = '#b4673e';
const CLAY_D = '#7f4429';
const STRAW = '#d8b864';
const GREEN = '#5f8f45';

function shadow(ctx: CanvasRenderingContext2D, rx: number, ry = rx * 0.4): void {
  ellipse(ctx, 0, 1, rx, ry, 'rgba(25,20,10,0.26)');
}

/** a long thing leaning back against the wall: foot at (fx, 0), top up and to the right */
function lean(ctx: CanvasRenderingContext2D, fx: number, len: number, color: string, lw: number): Pt {
  const top: Pt = [fx + len * 0.28, -len];
  line(ctx, [fx, 0], top, color, lw);
  return top;
}

function bucketShape(ctx: CanvasRenderingContext2D, x: number, hoop: string, hoops: number): void {
  shadow(ctx, 6);
  poly(ctx, [[x - 4.5, -9], [x + 4.5, -9], [x + 3.6, 0], [x - 3.6, 0]], WOOD_L, WOOD_D, 0.8);
  ellipse(ctx, x, -9, 4.5, 1.6, '#5b4030');
  for (let i = 0; i < hoops; i++) line(ctx, [x - 4.2 + i * 0.2, -2.5 - i * 4.5], [x + 4.2 - i * 0.2, -2.5 - i * 4.5], hoop, 1);
}

function pot(ctx: CanvasRenderingContext2D, x: number, s: number, fill: string, dark: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x - 2.4 * s, -0.2);
  ctx.quadraticCurveTo(x - 5 * s, -4 * s, x - 2.6 * s, -7.5 * s);
  ctx.lineTo(x + 2.6 * s, -7.5 * s);
  ctx.quadraticCurveTo(x + 5 * s, -4 * s, x + 2.4 * s, -0.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ellipse(ctx, x, -7.5 * s, 2.7 * s, 0.9 * s, dark);
}

function paint(ctx: CanvasRenderingContext2D, kind: string, variant: string): void {
  switch (kind) {
    case 'firewood':
      shadow(ctx, 7);
      for (let i = 0; i < 3; i++) {
        line(ctx, [-6, -1 - i * 2.4], [6, -3 - i * 2.4], WOOD, 2.6);
        ellipse(ctx, 6, -3 - i * 2.4, 1.3, 1.3, WOOD_L);
      }
      return;
    case 'jugs':
      shadow(ctx, 6);
      pot(ctx, -2.4, 0.75, '#8fb8c4', '#4f7380');
      pot(ctx, 2.6, 0.62, '#a5c6cf', '#4f7380');
      return;
    case 'herbs':
      line(ctx, [-6, -1], [-6, -14], WOOD_D, 1.2);
      line(ctx, [6, -3], [6, -16], WOOD_D, 1.2);
      line(ctx, [-6, -13], [6, -15], WOOD_D, 1);
      for (let i = 0; i < 4; i++) {
        const x = -3.6 + i * 2.6;
        line(ctx, [x, -13.6 - i * 0.4], [x, -8.5 - i * 0.4], i % 2 ? '#7da05a' : GREEN, 1.6);
      }
      return;
    case 'hides':
      line(ctx, [-6, 0], [-4, -15], WOOD_D, 1.2);
      line(ctx, [6, -2], [7, -16], WOOD_D, 1.2);
      poly(ctx, [[-4.4, -12.5], [6, -13.5], [5.6, -4], [1, -2.6], [-3.8, -4.2]], '#a4784c', '#6e4c2c', 0.8);
      return;
    case 'toy':
      shadow(ctx, 3.5);
      if (variant === 'a stick doll') {
        line(ctx, [0, 0], [0, -7], '#9b7448', 1.4);
        line(ctx, [-2.4, -5], [2.4, -5.6], '#9b7448', 1.1);
        ellipse(ctx, 0, -8.4, 1.6, 1.6, '#c39a68');
        poly(ctx, [[-1.6, -5], [1.6, -5], [2.2, -1.6], [-2.2, -1.6]], '#b85c4a');
      } else if (variant === 'a carved animal') {
        ellipse(ctx, 0, -3.6, 3.6, 1.9, '#a27a4f');
        ellipse(ctx, 3.4, -5.4, 1.5, 1.3, '#a27a4f');
        for (const x of [-2.4, -0.8, 1.2, 2.6]) line(ctx, [x, -2.6], [x, 0], '#7a5233', 0.9);
      } else {
        ctx.fillStyle = '#e07a4a';
        ctx.beginPath();
        ctx.arc(0, -2.4, 2.4, 0, Math.PI * 2);
        ctx.fill();
        line(ctx, [-2, -2.8], [2, -1.8], '#f3d07a', 0.8);
      }
      return;
    case 'tool':
      return tool(ctx, variant);
    case 'basket':
      shadow(ctx, 6);
      poly(ctx, [[-5, -7], [5, -7], [4, 0], [-4, 0]], '#c49a5a', '#8a6635', 0.8);
      for (let i = 1; i < 3; i++) line(ctx, [-4.6 + i * 0.3, -7 + i * 2.4], [4.6 - i * 0.3, -7 + i * 2.4], '#8a6635', 0.7);
      ctx.strokeStyle = '#8a6635';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, -7, 4.2, 4, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      return;
    case 'fishing':
      if (variant === 'net') {
        line(ctx, [-6, -20], [7, -22], WOOD_D, 1.2);
        ctx.strokeStyle = 'rgba(220,214,190,0.85)';
        ctx.lineWidth = 0.6;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(-5.4 + i * 2.4, -20 - i * 0.3);
          ctx.lineTo(-4 + i * 2.1, -6);
          ctx.stroke();
        }
        for (let j = 0; j < 4; j++) line(ctx, [-5.2, -17 + j * 3], [6.4, -18.6 + j * 3.2], 'rgba(220,214,190,0.7)', 0.6);
      } else if (variant === 'rod') {
        lean(ctx, -3, 28, '#8a6a44', 1.2);
        line(ctx, [4.8, -28], [6, -14], 'rgba(230,230,220,0.7)', 0.5);
      } else {
        shadow(ctx, 7);
        poly(ctx, [[-6, -2], [3, -6], [6, -3], [-3, 1.4]], '#9a7a48', '#5f4a2a', 0.8);
        for (let i = 0; i < 3; i++) line(ctx, [-4 + i * 3, -2.8 - i * 1.2], [-1.6 + i * 3, 0.6 - i * 1.2], '#5f4a2a', 0.7);
      }
      return;
    case 'footwear':
      shadow(ctx, 6);
      if (variant === 'gloves') {
        poly(ctx, [[-5, -1], [-1, -1.6], [-1, -4], [-4.6, -4.4]], '#b8915c', '#7d5f39', 0.6);
        poly(ctx, [[1, -0.4], [5, -1], [5, -3.4], [1.4, -3.8]], '#b8915c', '#7d5f39', 0.6);
      } else {
        ellipse(ctx, -2.6, -1.4, 3, 1.6, '#5a3c26');
        ellipse(ctx, 2.8, -0.6, 3, 1.6, '#5a3c26');
        ellipse(ctx, -3.6, -2, 1.2, 0.8, '#3a2618');
        ellipse(ctx, 1.8, -1.2, 1.2, 0.8, '#3a2618');
      }
      return;
    case 'airing': {
      shadow(ctx, 9, 2.4);
      line(ctx, [-8, 0], [-8, -12], WOOD_D, 1.4);
      line(ctx, [8, -2], [8, -14], WOOD_D, 1.4);
      line(ctx, [-8.5, -11.6], [8.5, -13.8], WOOD, 1.4);
      const cloth = variant === 'bedding' ? '#d9c38a' : '#8a5a6e';
      poly(ctx, [[-6.5, -12], [6.5, -13.6], [6.2, -5], [-6.2, -3.6]], cloth, 'rgba(40,30,20,0.4)', 0.6);
      if (variant === 'blanket') for (let i = 0; i < 3; i++) line(ctx, [-6.3, -10 + i * 2.6], [6.3, -11.6 + i * 2.6], '#c9a35c', 0.6);
      return;
    }
    case 'washing':
      line(ctx, [-9, 0], [-9, -13], WOOD_D, 1.1);
      line(ctx, [9, -2], [9, -15], WOOD_D, 1.1);
      ctx.strokeStyle = 'rgba(210,200,170,0.8)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(-9, -12.6);
      ctx.quadraticCurveTo(0, -11.4, 9, -14.6);
      ctx.stroke();
      poly(ctx, [[-4, -12.4], [2.6, -12.6], [3.4, -5.6], [0, -4.4], [-4.6, -5.2]], '#6f8fa8', '#41596b', 0.6);
      line(ctx, [-4.6, -12.2], [-6.2, -9], '#6f8fa8', 1.4);
      line(ctx, [3, -12.6], [4.6, -9.6], '#6f8fa8', 1.4);
      return;
    case 'hay':
      shadow(ctx, 6);
      ctx.fillStyle = STRAW;
      ctx.beginPath();
      ctx.ellipse(0, -4, 5.6, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 5; i++) line(ctx, [-4 + i * 2, -7.6 + (i % 2)], [-3 + i * 2, -1], '#b0913f', 0.6);
      line(ctx, [-5.4, -4.4], [5.4, -3.6], '#8a6a2e', 0.9);
      return;
    case 'stack':
      shadow(ctx, 7);
      if (variant === 'bricks') {
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) {
          const x = -5 + c * 3.6 + r * 1.8;
          poly(ctx, [[x, -r * 2.4], [x + 3.3, -r * 2.4 - 0.6], [x + 3.3, -r * 2.4 - 2.8], [x, -r * 2.4 - 2.2]], '#b0553a', '#6e3324', 0.5);
        }
      } else if (variant === 'stone') {
        poly(ctx, [[-6, 0], [-1, -0.6], [-1, -4], [-5.6, -3.6]], STONE, STONE_D, 0.6);
        poly(ctx, [[0, -0.4], [5.6, -1], [5.4, -4.2], [0.2, -3.8]], '#a7a398', STONE_D, 0.6);
        poly(ctx, [[-3, -3.8], [2.6, -4.2], [2.4, -7.2], [-2.8, -6.8]], STONE, STONE_D, 0.6);
      } else {
        for (let i = 0; i < 4; i++) poly(ctx, [[-7, -i * 1.6], [7, -i * 1.6 - 2], [7, -i * 1.6 - 3.3], [-7, -i * 1.6 - 1.3]], i % 2 ? WOOD_L : '#b58d5c', WOOD_D, 0.4);
      }
      return;
    case 'broom':
      lean(ctx, 1, 20, '#8a6a44', 1.3);
      poly(ctx, [[-2.6, 0], [3.6, 0], [2.4, -6], [0, -6]], '#c9a55a', '#8a6d33', 0.6);
      return;
    case 'bench':
      shadow(ctx, 10, 2.6);
      poly(ctx, [[-9, -5], [9, -7.6], [9, -6.2], [-9, -3.6]], WOOD_L, WOOD_D, 0.6);
      for (const [x, y] of [[-7.5, -4], [7.5, -6.4]] as Pt[]) line(ctx, [x, y], [x, y + 4.4], WOOD_D, 1.4);
      return;
    case 'staff':
      lean(ctx, 0, 26, '#5f4128', 2);
      ellipse(ctx, 7.3, -26, 1.6, 1.4, '#4e3420');
      return;
    case 'stool':
      shadow(ctx, 5);
      line(ctx, [-3, 0], [-2, -5], WOOD_D, 1.2);
      line(ctx, [3, 0], [2, -5], WOOD_D, 1.2);
      line(ctx, [0, 1], [0, -5], WOOD_D, 1.2);
      ellipse(ctx, 0, -5.4, 4.2, 1.7, WOOD_L);
      return;
    case 'spade':
      ellipse(ctx, 0, 0.4, 3.5, 1.2, 'rgba(70,50,30,0.5)');
      poly(ctx, [[-2.2, 0.4], [2.2, 0.4], [2, -4], [-2, -4]], IRON, IRON_D, 0.6);
      line(ctx, [0, -4], [1.2, -19], '#8a6a44', 1.4);
      line(ctx, [-1, -19.2], [3.4, -18.8], '#8a6a44', 1.3);
      return;
    case 'cairn':
      shadow(ctx, 5.5);
      ellipse(ctx, 0, -1.6, 4.8, 2.2, STONE_D);
      ellipse(ctx, 0.4, -4.2, 3.4, 1.8, STONE);
      ellipse(ctx, 0, -6.4, 2.2, 1.3, '#b2aea2');
      ellipse(ctx, 0.3, -7.9, 1.2, 0.9, '#c7c2b4');
      return;
    case 'bucket':
      return bucketShape(ctx, 0, WOOD_D, 2);
    case 'hoopbucket':
      return bucketShape(ctx, 0, IRON_D, 3);
    case 'reeds':
      for (let i = 0; i < 7; i++) line(ctx, [-2 + i * 0.6, 0], [-4 + i * 1.4, -16 - (i % 3) * 2], i % 2 ? '#a8a060' : '#8d8a4c', 0.9);
      line(ctx, [-2.6, -5], [2.6, -5], '#6b5a34', 1);
      return;
    case 'block':
      shadow(ctx, 6);
      poly(ctx, [[-5, 0], [5, 0], [5, -6], [-5, -6]], WOOD, WOOD_D, 0.6);
      ellipse(ctx, 0, -6, 5, 1.9, '#c8a676');
      ellipse(ctx, 0, -6, 2.6, 1, '#b08d5e');
      for (const [x, y] of [[-7, 1], [6.5, 0.4], [7.6, 2]] as Pt[]) ellipse(ctx, x, y, 1.2, 0.5, '#c8a676');
      return;
    case 'stones':
      for (const [x, y, r] of [[-6, 2, 3.2], [0, 0, 3.6], [6, -2, 3]] as const) {
        ellipse(ctx, x, y + 0.6, r + 0.4, r * 0.45 + 0.3, 'rgba(25,20,10,0.22)');
        ellipse(ctx, x, y, r, r * 0.45, '#a9a598');
      }
      return;
    case 'pots':
      shadow(ctx, 7);
      pot(ctx, -3, 0.9, CLAY, CLAY_D);
      pot(ctx, 3.4, 0.68, '#c47c4f', CLAY_D);
      return;
    case 'potplant':
      shadow(ctx, 4.5);
      pot(ctx, 0, 0.8, CLAY, CLAY_D);
      for (const [dx, h] of [[-2.6, 7], [0, 10], [2.4, 7.5], [-1, 8.5], [1.4, 9]] as const) {
        line(ctx, [dx * 0.3, -6], [dx, -6 - h], GREEN, 1);
        ellipse(ctx, dx, -6 - h, 1.5, 1, '#6fa24f');
      }
      return;
    case 'shelf':
      line(ctx, [-8, 0], [-8, -15], WOOD_D, 1.2);
      line(ctx, [8, -2], [8, -17], WOOD_D, 1.2);
      poly(ctx, [[-8.6, -8], [8.6, -10.2], [8.6, -9], [-8.6, -6.8]], WOOD_L, WOOD_D, 0.4);
      poly(ctx, [[-8.6, -14], [8.6, -16.2], [8.6, -15], [-8.6, -12.8]], WOOD_L, WOOD_D, 0.4);
      ellipse(ctx, -4, -10, 1.8, 2, '#8fb8c4');
      ellipse(ctx, 3, -16.4, 2, 1.6, CLAY);
      return;
    case 'tub':
      shadow(ctx, 8, 2.6);
      poly(ctx, [[-7, -6], [7, -6], [6, 0], [-6, 0]], WOOD_L, WOOD_D, 0.7);
      ellipse(ctx, 0, -6, 7, 2.3, '#5b4030');
      ellipse(ctx, 0, -5.8, 5.6, 1.6, '#6f97a3');
      line(ctx, [-6.6, -3], [6.6, -3], WOOD_D, 0.9);
      return;
    case 'ironpot':
      shadow(ctx, 6);
      ctx.fillStyle = IRON_D;
      ctx.beginPath();
      ctx.ellipse(0, -3.6, 5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ellipse(ctx, 0, -6.6, 3.8, 1.2, '#202226');
      ctx.strokeStyle = IRON;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, -6.6, 3.6, 4, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      return;
  }
}

function tool(ctx: CanvasRenderingContext2D, variant: string): void {
  const handle = '#8a6a44';
  if (variant === 'spear') {
    const top = lean(ctx, 0, 30, handle, 1.2);
    poly(ctx, [[top[0] - 1.2, top[1] + 1], [top[0] + 1.6, top[1] - 5], [top[0] + 1.4, top[1] + 0.6]], '#9aa0a6', IRON_D, 0.5);
    return;
  }
  if (variant === 'saw') {
    poly(ctx, [[-2, 0], [6, -16], [9, -15], [2, 0.6]], '#a8adb2', IRON_D, 0.6);
    line(ctx, [6.2, -16], [8.4, -20], handle, 2.4);
    return;
  }
  const top = lean(ctx, 0, variant === 'hammer' ? 13 : 17, handle, 1.5);
  const [tx, ty] = top;
  if (variant === 'axe') poly(ctx, [[tx - 0.5, ty + 0.6], [tx + 4.6, ty - 1.6], [tx + 4.2, ty + 3.6], [tx + 0.2, ty + 3]], IRON, IRON_D, 0.5);
  else if (variant === 'pick') {
    ctx.strokeStyle = IRON;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx - 5, ty + 3);
    ctx.quadraticCurveTo(tx, ty - 1.6, tx + 5.4, ty + 2.4);
    ctx.stroke();
  } else if (variant === 'hoe') poly(ctx, [[tx - 0.4, ty], [tx - 4.6, ty + 1.2], [tx - 4.2, ty + 4.2], [tx - 0.4, ty + 1.6]], IRON, IRON_D, 0.5);
  else poly(ctx, [[tx - 3, ty - 1], [tx + 3, ty - 1.8], [tx + 3, ty + 1.2], [tx - 3, ty + 2]], IRON, IRON_D, 0.5);
}

export function yardPropSprite(cache: SpriteCache, kind: string, variant: string) {
  return cache.get(`yard:${kind}:${variant}`, W, H, AX, AY, (ctx) => paint(ctx, kind, variant));
}

/** Blit one prop at its slot, at the foot of the home's front wall or just in front of it. */
export function drawYardProp(ctx: CanvasRenderingContext2D, cache: SpriteCache, b: Building, p: YardProp): void {
  const s = yardSlots(b.type)[p.slot];
  if (!s) return;
  const [x, y] = iso(b.doorX + s.ox, b.doorY + s.oy);
  blit(ctx, yardPropSprite(cache, p.kind, p.variant), x, y);
}
