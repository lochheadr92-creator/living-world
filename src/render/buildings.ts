// Draws finished buildings: the sprite layers, and the things that change with the real state of the place — what is stacked
// outside it (in proportion to what its store holds), how full the granary's bins are, wear on the roof, a sack by a home's door.
// Everything here is a pure function of the presented world; nothing is stored between frames except the yard layout, which
// yard_props.ts keeps for one simulation tick.
import { hashUnit } from '../sim/rng';
import { weightOf } from '../sim/economy';
import { stageOf } from '../sim/people';
import type { Building, ItemKind, World } from '../sim/types';
import { homeTint, yardOffset, yardProps, type YardKind } from './variety';
import { SCENERY_FLAGS } from './scenery_flags';
import { cachedYardLayout } from './yard_props';
import { drawYardProp } from './yard_sprites';
import { roofDecay } from './home_after_dark';
import { drawWorkshopFront, drawWorkshopGround } from './workshop_sprites';
import { GRANARY } from './bld_food';
import { stackSprite } from './goods';
import type { StackKind } from './goods';
import { leanToLipOpacity } from './building_models';
import { leanToOccupied } from './characters';
import { SpriteCache, blit, ellipse, line } from './sprites';
import { STRUCT, buildingLayers } from './structures';
import type { BuildKind } from './structures';

const iso = (wx: number, wy: number): [number, number] => [(wx - wy) * 32, (wx + wy) * 16];

interface Slot {
  item: ItemKind;
  kind: StackKind;
  /** where the stack stands, in the building's own footprint coordinates */
  fx: number;
  fy: number;
  /** units of the item that one step of the stack stands for */
  per: number;
  max: number;
  /** 0 = painted between the back and front layers (inside a shed), 1 = painted last */
  layer: 0 | 1;
}

/** Listed back to front, so overlapping stacks are drawn in the right order. */
const STOCK: Partial<Record<BuildKind, Slot[]>> = {
  timber_yard: [
    { item: 'offcuts', kind: 'offcuts', fx: 1.45, fy: 1.85, per: 1, max: 8, layer: 1 },
    { item: 'handles', kind: 'handles', fx: 0.6, fy: 0.78, per: 1, max: 14, layer: 0 },
    { item: 'planks', kind: 'planks', fx: 2.38, fy: 0.8, per: 1, max: 14, layer: 0 },
    { item: 'wood', kind: 'wood', fx: 0.34, fy: 1.6, per: 2, max: 10, layer: 1 },
  ],
  quarry: [{ item: 'stone', kind: 'cutstone', fx: 0.6, fy: 1.5, per: 1, max: 9, layer: 1 }],
  kiln: [
    { item: 'charcoal', kind: 'charcoal', fx: 1.86, fy: 1.1, per: 1, max: 12, layer: 1 },
    { item: 'wood', kind: 'wood', fx: 0.1, fy: 1.62, per: 2, max: 10, layer: 1 },
    { item: 'bricks', kind: 'bricks', fx: 1.74, fy: 1.66, per: 1, max: 24, layer: 1 },
  ],
  smithy: [
    { item: 'ore', kind: 'ore', fx: 2.15, fy: 1.2, per: 1, max: 12, layer: 1 },
    { item: 'charcoal', kind: 'charcoal', fx: 2.02, fy: 1.85, per: 1, max: 12, layer: 1 },
    { item: 'iron', kind: 'iron', fx: 0.3, fy: 1.88, per: 1, max: 12, layer: 1 },
  ],
  granary: [
    { item: 'flour', kind: 'flour', fx: 1.6, fy: 2.2, per: 2, max: 4, layer: 1 },
    { item: 'bread', kind: 'bread', fx: 1.1, fy: 2.38, per: 1, max: 9, layer: 1 },
  ],
  bakery: [
    { item: 'flour', kind: 'flour', fx: 0.05, fy: 1.45, per: 2, max: 4, layer: 1 },
    { item: 'bread', kind: 'bread', fx: 1.0, fy: 1.8, per: 1, max: 9, layer: 1 },
  ],
};

export class BuildingPainter {
  constructor(private cache: SpriteCache) {}

  draw(ctx: CanvasRenderingContext2D, b: Building, world?: World, part: 'all' | 'back' | 'front' = 'all', simT = 0): void {
    const kind = b.type as BuildKind;
    if (kind === 'lean_to' && part !== 'all') {
      this.drawLeanTo(ctx, b, world, part);
      return;
    }
    const [x, y] = iso(b.x + b.w / 2, b.y + b.h / 2);
    const layers = buildingLayers(this.cache, kind, b.variant);
    blit(ctx, layers[0], x, y);
    // Scenery Phase 3: a quarry's deepening pit, sawdust under the trestle (workshop_looks.ts)
    const shop = SCENERY_FLAGS.workshops && world;
    if (shop) drawWorkshopGround(ctx, b, world);
    const slots = STOCK[kind];
    if (layers.length > 1) {
      if (slots) this.stock(ctx, b, slots, 0);
      if (kind === 'granary') this.binFill(ctx, b, x, y);
      blit(ctx, layers[1], x, y);
      if (slots) this.stock(ctx, b, slots, 1);
    } else if (slots) this.stock(ctx, b, slots, -1);
    // Scenery Phase 3: barrels from beer, hay from hay, the mill turning only while worked
    if (shop) drawWorkshopFront(ctx, this.cache, b, world, simT);

    this.wear(ctx, b, kind, x, y);
    if(kind==='well'&&(b.store.items.water??0)>0){
      const fill=Math.min(1,(b.store.items.water??0)/12);
      ellipse(ctx,x,y-13,16*fill,5*fill,'#539baf');
    }
    if(kind==='food_rack'){
      const job=b.ops?.job;
      const hanging=(job?.held.fish??0)+(job?.held.meat??0);
      for(let i=0;i<hanging;i++){
        const [fx,fy]=iso(b.x+0.65+i*0.45,b.y+0.75);
        line(ctx,[fx,fy-29],[fx,fy-18],'#c3aa79',1);
        ellipse(ctx,fx,fy-14,3,7,job?.recipe.includes('meat')?'#965c45':'#8fa7a2');
      }
      const stored=Object.entries(b.store.items).filter(([k])=>k.startsWith('dried_')||k.startsWith('smoked_')).reduce((n,[,v])=>n+(v??0),0);
      for(let i=0;i<Math.min(stored,10);i++){
        const [fx,fy]=iso(b.x+0.25+(i%4)*0.16,b.y+1.65+Math.floor(i/4)*0.12);
        ellipse(ctx,fx,fy-3,4,2,'#9b704e');
      }
      if(job?.phase==='burn'&&job.recipe.startsWith('smoke_')){
        const [fx,fy]=iso(b.x+1.05,b.y+1.6);
        ellipse(ctx,fx,fy-3,6,2,'#d7793d');
      }
    }

    if (kind === 'storehouse') {
      const crates = Math.min(6, Math.ceil(weightOf(b.store.items) / 22));
      for (let i = 0; i < crates; i++) {
        const [cx, cy] = iso(b.x + 2.15 + (i % 2) * 0.32, b.y + 0.35 + Math.floor(i / 2) * 0.45);
        crate(ctx, cx, cy - (i > 3 ? 7 : 0), i);
      }
    } else if ((kind === 'hut' || kind === 'house' || kind === 'lean_to') && b.store.cap > 0 && weightOf(b.store.items) > 4) {
      // a sack or two by the door of a home with food stored
      const [cx, cy] = iso(b.doorX + 0.25, b.doorY + 0.15);
      sack(ctx, cx, cy, '#cdb683');
    }
    if (kind === 'hut' || kind === 'house' || kind === 'lean_to') this.homeVariety(ctx, b, world);
  }

  /**
   * A lean-to is two passes. The floor, straw and the roof that slopes down at the back go first.
   * The tall posts and the front eave go after anyone curled on the bedding.
   */
  private drawLeanTo(ctx: CanvasRenderingContext2D, b: Building, world: World | undefined, part: 'back' | 'front'): void {
    const kind = 'lean_to' as const;
    const [x, y] = iso(b.x + b.w / 2, b.y + b.h / 2);
    const layers = buildingLayers(this.cache, kind, b.variant);
    if (part === 'back') {
      blit(ctx, layers[0], x, y);
      this.wear(ctx, b, kind, x, y);
      this.homeVariety(ctx, b, world);
      return;
    }
    if (layers[1]) blit(ctx, layers[1], x, y);
    if (layers[2]) {
      const occupied = world ? leanToOccupied(world, b.id) : false;
      ctx.save();
      ctx.globalAlpha = leanToLipOpacity(occupied);
      blit(ctx, layers[2], x, y);
      ctx.restore();
    }
    if (b.store.cap > 0 && weightOf(b.store.items) > 4) {
      const [cx, cy] = iso(b.doorX + 0.25, b.doorY + 0.15);
      sack(ctx, cx, cy, '#cdb683');
    }
  }

  /** A roof and post tint, plus a few yard pieces that the household's own stock explains. */
  private homeVariety(ctx: CanvasRenderingContext2D, b: Building, world?: World): void {
    const tint = homeTint(b.id);
    const [cx, cy] = iso(b.x + b.w / 2, b.y + b.h / 2);
    if (b.type !== 'lean_to') {
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = tint.thatch;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 16);
    ctx.lineTo(cx + 6, cy - 30);
    ctx.stroke();
    ctx.strokeStyle = tint.timber;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 12);
    ctx.lineTo(cx + 10, cy - 22);
    ctx.stroke();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = tint.post;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 4);
    ctx.lineTo(cx - 18, cy - 18);
    ctx.stroke();
    ctx.restore();
    }
    if (!world) return;
    if (SCENERY_FLAGS.yards) {
      // Scenery Phase 1: the layout is worked out once per tick (yard_props.ts); with the flag off the older three props below draw
      for (const prop of cachedYardLayout(world, b)) drawYardProp(ctx, this.cache, b, prop);
      return;
    }
    const hh = world.households.find((h) => h.homeId === b.id);
    const stages = hh ? world.persons.filter((p) => p.alive && hh.members.includes(p.id)).map((p) => stageOf(world, p)) : [];
    const props = yardProps(b.type, b.store.items, stages);
    props.forEach((prop, i) => this.yard(ctx, b, prop, i));
  }

  private yard(ctx: CanvasRenderingContext2D, b: Building, prop: YardKind, index: number): void {
    const spot = yardOffset(index);
    const [x, y] = iso(b.doorX + spot.ox, b.doorY + spot.oy);
    ctx.save();
    if (prop === 'firewood') {
      ctx.strokeStyle = '#7a5233';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 5, y - 2 - i * 2);
        ctx.lineTo(x + 5, y - 4 - i * 2);
        ctx.stroke();
      }
    } else if (prop === 'jugs') {
      ctx.fillStyle = '#8fb8c4';
      ctx.beginPath();
      ctx.ellipse(x - 2, y - 3, 2.2, 3.2, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 2.4, y - 2, 2, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop === 'herbs') {
      ctx.strokeStyle = '#6a8f4e';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 4 + i * 3, y - 8);
        ctx.lineTo(x - 4 + i * 3, y - 2);
        ctx.stroke();
      }
    } else if (prop === 'hides') {
      ctx.fillStyle = '#a4784c';
      ctx.fillRect(x - 4, y - 8, 7, 6);
    } else {
      ctx.fillStyle = '#e07a4a';
      ctx.beginPath();
      ctx.arc(x, y - 3, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Stacks of what the store actually holds. `layer` -1 paints all slots. */
  private stock(ctx: CanvasRenderingContext2D, b: Building, slots: Slot[], layer: number): void {
    const items = b.store.items;
    for (const s of slots) {
      if (layer >= 0 && s.layer !== layer) continue;
      const have = items[s.item] ?? 0;
      if (have <= 0) continue;
      const n = Math.min(s.max, Math.ceil(have / s.per));
      const spr = stackSprite(this.cache, s.kind, n);
      const [sx, sy] = iso(b.x + s.fx, b.y + s.fy);
      blit(ctx, spr, sx, sy);
    }
  }

  /** The grain showing through the slats: the fuller the bins, the higher the gold. */
  private binFill(ctx: CanvasRenderingContext2D, b: Building, x: number, y: number): void {
    const cap = Math.max(1, b.store.cap);
    const fill = Math.min(1, weightOf(b.store.items) / cap);
    if (fill <= 0.02) return;
    const bin = GRANARY.bin - GRANARY.floor;
    const z1 = GRANARY.floor + 1 + Math.max(2, fill * (bin - 3));
    // plane coordinates inside the bin (same projection as the sprite: footprint 2 x 2, centred on the anchor)
    const P = (px: number, py: number, pz: number): [number, number] => [x + (px - 1 - (py - 1)) * 32, y + (px - 1 + (py - 1)) * 16 - pz];
    const z0 = GRANARY.floor;
    const x0 = GRANARY.x0;
    const x1 = GRANARY.x1 - 0.03;
    const y0 = GRANARY.y0;
    const y1 = GRANARY.y1 - 0.03;
    const g = ctx.createLinearGradient(0, P(1, y1, z1)[1], 0, P(1, y1, z0)[1]);
    g.addColorStop(0, '#ffd45a');
    g.addColorStop(1, '#e0a02c');
    ctx.fillStyle = g;
    ctx.beginPath();
    let a = P(x0, y1, z0);
    ctx.moveTo(a[0], a[1]);
    a = P(x1, y1, z0);
    ctx.lineTo(a[0], a[1]);
    a = P(x1, y1, z1);
    ctx.lineTo(a[0], a[1]);
    a = P(x0, y1, z1);
    ctx.lineTo(a[0], a[1]);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c28a24';
    ctx.beginPath();
    a = P(x1, y0, z0);
    ctx.moveTo(a[0], a[1]);
    a = P(x1, y1, z0);
    ctx.lineTo(a[0], a[1]);
    a = P(x1, y1, z1);
    ctx.lineTo(a[0], a[1]);
    a = P(x1, y0, z1);
    ctx.lineTo(a[0], a[1]);
    ctx.closePath();
    ctx.fill();
  }

  /** Wear and tear shows on the roof. */
  private wear(ctx: CanvasRenderingContext2D, b: Building, kind: BuildKind, x: number, y: number): void {
    if (b.condition >= 55) return;
    if (kind === 'quarry' || kind === 'kiln') return;
    const worn = (55 - b.condition) / 55;
    const m = STRUCT[kind];
    const n =Math.ceil(worn * (kind === 'lean_to' ? 5 : 9));
    const spread = kind === 'lean_to' ? 40 : (b.w + b.h) * 21;
    const mid = -(m.wall + (m.top - m.wall) * 0.28);
    for (let i = 0; i < n; i++) {
      const rx = (hashUnit(b.id, i, 1) - 0.5) * spread;
      const ry = mid + (hashUnit(b.id, i, 2) - 0.2) * (kind === 'lean_to' ? 18 : 26);
      ctx.fillStyle = `rgba(45,32,20,${0.35 + 0.35 * worn})`;
      ctx.beginPath();
      ctx.ellipse(x + rx, y + ry, 3 + hashUnit(b.id, i, 3) * 4, 1.8 + hashUnit(b.id, i, 4) * 2, hashUnit(b.id, i, 5) - 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (SCENERY_FLAGS.homeLights) this.roofDecay(ctx, b, kind, x, y, spread, mid);
  }

  /** Scenery Phase 2: below 40 a sagging line and patches of fresher thatch, below 25 gaps showing the rafters (home_after_dark.ts). */
  private roofDecay(ctx: CanvasRenderingContext2D, b: Building, kind: BuildKind, x: number, y: number, spread: number, mid: number): void {
    const d = roofDecay(b);
    if (d.stage < 2) return;
    const band = kind === 'lean_to' ? 14 : 20;
    ctx.save();
    if (d.sag) {
      ctx.strokeStyle = 'rgba(40,28,16,0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - spread * 0.36, y + mid - band * 0.35);
      ctx.quadraticCurveTo(x, y + mid - band * 0.35 + 5, x + spread * 0.36, y + mid - band * 0.35 - 2);
      ctx.stroke();
    }
    for (const m of d.patches) {
      ctx.fillStyle = 'rgba(214,186,118,0.55)';
      ctx.beginPath();
      ctx.ellipse(x + m.u * spread * 0.8, y + mid + m.v * band, 4 * m.r + 2, 2 * m.r + 1.2, -0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const m of d.gaps) {
      const gx = x + m.u * spread * 0.7;
      const gy = y + mid + m.v * band;
      const w = 5 + 4 * m.r;
      ctx.fillStyle = 'rgba(22,16,10,0.85)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, w, w * 0.45, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,84,50,0.9)';
      ctx.lineWidth = 1;
      for (const o of [-0.4, 0.15]) {
        ctx.beginPath();
        ctx.moveTo(gx + o * w - 2, gy - w * 0.4);
        ctx.lineTo(gx + o * w + 2, gy + w * 0.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

/**
 * A sack's shading is a gradient anchored at the sack's own position, and every home with food stored draws one every frame. It was built
 * (a gradient and two colour stops) afresh for each, which at the widest zoom on a large world was a large part of the frame. Homes do not
 * move, so the gradient for a position is kept and reused: it is the same gradient, with the same geometry, so the picture is the same.
 * A position is kept per canvas; a map that has grown past `SACK_SHADES` positions (a pile that was left somewhere once, a home that was
 * pulled down) is simply started again.
 */
const SACK_SHADES = 1024;
const sackShade = new WeakMap<CanvasRenderingContext2D, Map<number, CanvasGradient>>();

function sackGradient(ctx: CanvasRenderingContext2D, x: number, y: number): CanvasGradient {
  let m = sackShade.get(ctx);
  if (!m) sackShade.set(ctx, (m = new Map()));
  // x and y are isometric screen coordinates well inside ±2^20 and are the same numbers every frame for the same place
  const key = x * 4194304 + y;
  let g = m.get(key);
  if (!g) {
    if (m.size >= SACK_SHADES) m.clear();
    g = ctx.createRadialGradient(x - 2, y - 6, 1, x, y - 3, 7);
    g.addColorStop(0, '#e6d6ae');
    g.addColorStop(1, '#b49a68');
    m.set(key, g);
  }
  return g;
}

export function sack(ctx: CanvasRenderingContext2D, x: number, y: number, tint: string): void {
  ctx.fillStyle = 'rgba(25,20,10,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 6, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sackGradient(ctx, x, y);
  ctx.beginPath();
  ctx.moveTo(x - 4, y);
  ctx.quadraticCurveTo(x - 7, y - 6, x - 2, y - 9);
  ctx.lineTo(x + 2, y - 9);
  ctx.quadraticCurveTo(x + 7, y - 6, x + 4, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,50,20,0.55)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.arc(x, y - 9.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

export function crate(ctx: CanvasRenderingContext2D, x: number, y: number, i: number): void {
  const w = 9;
  const h = 7;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(40,25,10,0.5)';
  const face = (pts: number[][], fill: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  face([[x - w, y - h], [x, y - h + 4.5], [x, y + 4.5], [x - w, y]], '#a77a47');
  face([[x, y - h + 4.5], [x + w, y - h], [x + w, y], [x, y + 4.5]], '#86602f');
  face([[x, y - h - 4.5], [x + w, y - h], [x, y - h + 4.5], [x - w, y - h]], i % 2 ? '#c99b61' : '#d4a96b');
}
