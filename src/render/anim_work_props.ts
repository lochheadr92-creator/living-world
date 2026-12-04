// Work (H): the things held in the hand by the work animations of anim_work.ts. Each is drawn only when the record holds it:
// a jar only if one is carried, the piece being set only if the site has that material on hand, the catch, the fruit and the
// bundle only for the unit the activity is about to take. Presentation only.
import type { Person, Site, World } from '../sim/types';
import type { AnimId } from './animation';
import { cradleBox, grippedShaft, headQuad, palmCluster, screenForward, tracePoly } from './grip';
import { R } from './rig';
import type { Rig } from './rig';

type V3 = readonly [number, number, number];
type Part = { d: number; draw: () => void };

/** the colour of the small thing in the hand while somebody eats it (`data.food` of the eat activity) */
export const FOOD_DOT: Readonly<Record<string, string>> = {
  berries: '#a8294f', fruit: '#e0723a', grain: '#d9b44a', fish: '#9ac1d4', bread: '#d3ad78', meat: '#b5523b', dried_fish: '#b9a98a', smoked_fish: '#a98a62',
  dried_meat: '#8d4a35', smoked_meat: '#7d4332', rendered_fat: '#efe6c8', milk: '#f3f1ea', cheese: '#e4c45c', egg: '#f1e8cf', pork: '#c9755f', bacon: '#b8553f',
};

/** which piece the builder is setting: the materials the site has on hand, taken in turn, one for each piece (the record names no single "next" one) */
const PIECES = ['planks', 'stone', 'bricks', 'wood'] as const;
export function pieceOf(site: Site, n: number): (typeof PIECES)[number] | null {
  let have = 0;
  for (const k of PIECES) if ((site.delivered[k] ?? 0) > 0) have++;
  if (have === 0) return null;
  let want = ((n % have) + have) % have;
  for (const k of PIECES) {
    if ((site.delivered[k] ?? 0) <= 0) continue;
    if (want === 0) return k;
    want--;
  }
  return null;
}

export function drawWorkProps(
  ctx: CanvasRenderingContext2D,
  parts: Part[],
  world: World,
  p: Person,
  anim: AnimId,
  rig: Rig,
  handL: V3,
  handR: V3,
  elbowL: V3,
  elbowR: V3,
  fx: number,
  fy: number,
  sc: number,
  bt: number,
  depth: number,
): void {
  const { dirx, diry } = screenForward(fx, fy);
  const front = depth;
  const mx = (handL[0] + handR[0]) / 2;
  const my = (handL[1] + handR[1]) / 2;
  const ph = rig[R.PH];

  switch (anim) {
    case 'pick_tree': {
      // the fruit just brought down to the other arm
      if (ph < 0.4) return;
      parts.push({
        d: front,
        draw: () => {
          ctx.globalAlpha = bt;
          ctx.fillStyle = '#e0723a';
          ctx.strokeStyle = 'rgba(60,24,8,0.6)';
          ctx.lineWidth = 0.7;
          const fruit = palmCluster(handR, 1, sc, sc < 0.8)[0];
          ctx.beginPath();
          ctx.arc(fruit.x, fruit.y, fruit.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.globalAlpha = 1;
        },
      });
      return;
    }
    case 'pick_bush': {
      // what the picking hand takes to the hip
      if (ph < 0.25) return;
      parts.push({
        d: front,
        draw: () => {
          ctx.globalAlpha = bt;
          ctx.fillStyle = '#a8294f';
          ctx.strokeStyle = 'rgba(50,10,24,0.6)';
          ctx.lineWidth = 0.6;
          for (const dot of palmCluster(handR, 3, sc, sc < 0.8)) {
            ctx.beginPath();
            ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        },
      });
      return;
    }
    case 'reap': {
      // the bundle of stalks held at the chest, the ears at the top, bound round the middle
      if (ph < 0.4) return;
      parts.push({
        d: front,
        draw: () => {
          ctx.globalAlpha = bt * Math.min(1, ph * 1.5);
          ctx.lineCap = 'round';
          const box = cradleBox(handL, handR);
          const bx = box.cx;
          const by = box.cy;
          for (const [w, col] of [[2.6, 'rgba(60,40,10,0.5)'], [1.5, '#d6b552']] as [number, string][]) {
            ctx.strokeStyle = col;
            ctx.lineWidth = w;
            for (const o of [-3.2, -1.1, 1.1, 3.2]) {
              ctx.beginPath();
              ctx.moveTo(bx + box.ux * o * 0.35 * sc, by + box.uy * o * 0.35 * sc + 3.2 * sc);
              ctx.lineTo(bx + box.ux * o * sc, by + box.uy * o * sc - 8 * sc);
              ctx.stroke();
            }
          }
          ctx.strokeStyle = '#7a5a28';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(bx - box.ux * 2.2 * sc, by - box.uy * 2.2 * sc);
          ctx.lineTo(bx + box.ux * 2.2 * sc, by + box.uy * 2.2 * sc);
          ctx.stroke();
          ctx.globalAlpha = 1;
        },
      });
      return;
    }
    case 'fish_cast':
    case 'fish_hand': {
      // the catch, as it comes up (the unit this activity takes is a fish)
      if (ph < 0.3) return;
      const x = anim === 'fish_hand' ? mx : handL[0];
      const y = anim === 'fish_hand' ? my : handL[1];
      const rot = Math.atan2(diry, dirx);
      parts.push({
        d: front,
        draw: () => {
          ctx.globalAlpha = bt;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.fillStyle = '#a9c8d8';
          ctx.strokeStyle = 'rgba(30,50,70,0.7)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.2 * sc, 1.9 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-3.6 * sc, 0);
          ctx.lineTo(-6.4 * sc, 1.8 * sc);
          ctx.lineTo(-6 * sc, -1.4 * sc);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          ctx.globalAlpha = 1;
        },
      });
      return;
    }
    case 'water_crop': {
      // the pour: a jar only if one is carried, the stream from whatever the water is poured from
      const tip = ph;
      if (tip < 0.12) return;
      const jar = (p.inv.jar ?? 0) > 0;
      const side = dirx >= 0 ? 1 : -1;
      const th = tip * 1.15 * side;
      parts.push({
        d: front,
        draw: () => {
          ctx.globalAlpha = bt;
          const w = 3.6 * sc;
          const h = 4.8 * sc;
          const cx = mx;
          const cy = my;
          // the mouth, after the tilt
          const mxp = cx + Math.sin(th) * h * 0.95;
          const myp = cy - Math.cos(th) * h * 0.95;
          if (jar) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(th);
            const g = ctx.createLinearGradient(-w, 0, w, 0);
            g.addColorStop(0, '#c98a58');
            g.addColorStop(1, '#8f5a34');
            ctx.fillStyle = g;
            ctx.strokeStyle = 'rgba(50,28,12,0.7)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#5a3a22';
            ctx.beginPath();
            ctx.ellipse(0, -h * 0.95, w * 0.5, w * 0.22, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          // the stream (water is in the pack: it is what the activity spends)
          ctx.strokeStyle = 'rgba(150,200,235,0.9)';
          ctx.lineWidth = 1.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(mxp, myp);
          ctx.quadraticCurveTo(mxp + dirx * 4, myp + 3, mxp + dirx * 5.5, myp + 14 * sc + 5);
          ctx.stroke();
          ctx.globalAlpha = 1;
        },
      });
      return;
    }
    case 'plant_tree':
    case 'take_cutting': {
      // the cutting, only if one is in the pack (it is what is set into the ground; and what the sap-cut branch becomes)
      if (ph < 0.3 || (p.inv.cutting ?? 0) <= 0) return;
      parts.push({
        d: front,
        draw: () => {
          ctx.globalAlpha = bt;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#7a5434';
          ctx.lineWidth = 1.3;
          const sprig = grippedShaft(handR, elbowR, dirx, diry, -0.7, 2 * sc, 12 * sc);
          ctx.beginPath();
          ctx.moveTo(sprig.butt[0], sprig.butt[1]);
          ctx.lineTo(sprig.tip[0], sprig.tip[1]);
          ctx.stroke();
          ctx.fillStyle = '#5f9a47';
          ctx.beginPath();
          const leaf = (along: number, side: number, rx: number, ry: number) => {
            ctx.ellipse(sprig.tip[0] - sprig.ux * along + -sprig.uy * side, sprig.tip[1] - sprig.uy * along + sprig.ux * side, rx, ry, Math.atan2(sprig.uy, sprig.ux), 0, Math.PI * 2);
          };
          leaf(1.2 * sc, -1.6 * sc, 2.8 * sc, 1.5 * sc);
          leaf(3 * sc, 2 * sc, 2.8 * sc, 1.5 * sc);
          leaf(5.2 * sc, 0.2 * sc, 2.3 * sc, 1.3 * sc);
          ctx.fill();
          ctx.globalAlpha = 1;
        },
      });
      return;
    }
    case 'raise': {
      // the piece being lifted and set: a material the site has on hand
      if (ph < 0.5) return;
      const a = p.activity;
      const site = a ? world.byId.get(a.targetId) : undefined;
      if (!a || !site || site.ent !== 'site') return;
      const kind = pieceOf(site, Math.floor(a.progress / 42));
      if (!kind) return;
      const box = cradleBox(handL, handR);
      parts.push({
        d: front,
        draw: () => {
          ctx.globalAlpha = bt;
          ctx.lineCap = 'round';
          if (kind === 'planks' || kind === 'wood') {
            const half = (kind === 'planks' ? 8 : 9) * sc;
            const wd = (kind === 'planks' ? 3 : 4.2) * sc;
            const col = kind === 'planks' ? '#e3c58f' : '#9a6b3f';
            ctx.strokeStyle = 'rgba(40,25,10,0.55)';
            ctx.lineWidth = wd + 1.2;
            ctx.beginPath();
            ctx.moveTo(box.cx - box.ux * half, box.cy - box.uy * half);
            ctx.lineTo(box.cx + box.ux * half, box.cy + box.uy * half);
            ctx.stroke();
            ctx.strokeStyle = col;
            ctx.lineWidth = wd;
            ctx.beginPath();
            ctx.moveTo(box.cx - box.ux * half, box.cy - box.uy * half);
            ctx.lineTo(box.cx + box.ux * half, box.cy + box.uy * half);
            ctx.stroke();
          } else {
            ctx.fillStyle = kind === 'bricks' ? '#b4573a' : '#aeaca4';
            ctx.strokeStyle = 'rgba(30,26,22,0.7)';
            ctx.lineWidth = 0.8;
            const bw = (kind === 'bricks' ? 3.2 : 3.6) * sc;
            const bh = (kind === 'bricks' ? 6 : 7) * sc;
            tracePoly(ctx, headQuad([box.cx, box.cy], box.ux, box.uy, bw, Math.max(bh, box.halfW)));
            ctx.fill();
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        },
      });
      return;
    }
    default:
  }
}
