// Particles, weather, lighting and the atmosphere (cloud shadows, morning mist). All motion is a function of simulation time
// (frozen while paused). Particles are spawned from world.fx, a cosmetic event log the simulation writes to. Wildlife, fireflies
// included, is in ambient_life.ts.
import { hashUnit } from '../sim/rng';
import type { FxEvent, Source, World } from '../sim/types';
import { T } from '../sim/types';
import type { CameraState } from '../app/game';
import { dayFraction, dayNumber } from '../sim/environment';
import { lerp } from '../sim/util';
import { seedOf, viewBox, type TileBox } from './ambient_ground';
import { SpriteCache } from './sprites';
import { STRUCT } from './structures';
import type { BuildKind } from './structures';
import { hallOccupied, homeOccupied, workState } from './workstate';
import { cachedWindowState, hearthSmoke, windowGlow } from './home_after_dark';
import { SCENERY_FLAGS } from './scenery_flags';
import { millTurning, ovenSteam } from './workshop_looks';
import { birdLift, terrainShift } from './variety';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  color: string;
  g: number;
  kind: 'dot' | 'ring' | 'spark' | 'leaf' | 'smoke' | 'heart' | 'zig' | 'sparkle';
  rot: number;
  vr: number;
}

let seq = 0;
const rnd = (): number => hashUnit(++seq, 91, 5); // cosmetic only: never used by the simulation

export class Effects {
  parts: Particle[] = [];
  private lastTick = -1;
  private world: World | null = null;
  private nextSmoke = new Map<number, number>();

  reset(): void {
    this.parts.length = 0;
    this.lastTick = -1;
    this.nextSmoke.clear();
  }

  /** Pull in cosmetic events the simulation has logged since last frame. */
  consume(world: World): void {
    if (this.world !== world) {
      this.world = world;
      this.lastTick = world.tick - 1;
      this.parts.length = 0;
    }
    const fx = world.fx;
    let start = fx.length;
    while (start > 0 && fx[start - 1].tick > this.lastTick) start--;
    // when paused at high speed we may have skipped many events: spawn only the most recent ones
    const from = Math.max(start, fx.length - 40);
    for (let i = from; i < fx.length; i++) this.spawn(fx[i]);
    this.lastTick = world.tick;
  }

  private add(p: Partial<Particle> & { x: number; y: number }): void {
    this.parts.push({ z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 2, grow: 0, color: '#fff', g: 0, kind: 'dot', rot: 0, vr: 0, ...p });
    if (this.parts.length > 520) this.parts.splice(0, this.parts.length - 520);
  }

  private spawn(e: FxEvent): void {
    const { x, y } = e;
    const burst = (n: number, o: (i: number) => Partial<Particle>) => {
      for (let i = 0; i < n; i++) this.add({ x, y, ...o(i) });
    };
    switch (e.type) {
      case 'chop':
        burst(6, () => ({ z: 14, vx: (rnd() - 0.5) * 1.4, vy: (rnd() - 0.5) * 1.4, vz: 30 + rnd() * 26, g: 120, max: 0.7, size: 1.8 + rnd(), color: rnd() > 0.5 ? '#c79a62' : '#8a603a', kind: 'dot' }));
        break;
      case 'mine':
        burst(5, () => ({ z: 8, vx: (rnd() - 0.5) * 1.8, vy: (rnd() - 0.5) * 1.8, vz: 26 + rnd() * 30, g: 110, max: 0.5, size: 1.3, color: rnd() > 0.4 ? '#f6f2d8' : '#a9a8a0', kind: 'spark' }));
        burst(3, () => ({ z: 6, vx: (rnd() - 0.5) * 0.7, vy: (rnd() - 0.5) * 0.7, vz: 8, max: 0.9, size: 3, grow: 5, color: 'rgba(190,185,170,0.5)', kind: 'smoke' }));
        break;
      case 'pick':
        burst(4, () => ({ z: 10, vx: (rnd() - 0.5) * 0.9, vy: (rnd() - 0.5) * 0.9, vz: 22 + rnd() * 14, g: 90, max: 0.55, size: 1.5, color: rnd() > 0.5 ? '#79b85a' : '#c8344f', kind: 'dot' }));
        break;
      case 'splash':
        this.add({ x, y, z: 1, max: 1.1, size: 2, grow: 14, color: 'rgba(255,255,255,0.65)', kind: 'ring' });
        burst(5, () => ({ z: 2, vx: (rnd() - 0.5) * 0.6, vy: (rnd() - 0.5) * 0.6, vz: 26 + rnd() * 16, g: 100, max: 0.55, size: 1.4, color: '#bfe6f5', kind: 'dot' }));
        break;
      case 'eat':
        burst(2, () => ({ z: 18, vx: (rnd() - 0.5) * 0.4, vy: (rnd() - 0.5) * 0.4, vz: 8, g: 60, max: 0.5, size: 1.1, color: '#e9d6a8', kind: 'dot' }));
        break;
      case 'hammer':
        burst(4, () => ({ z: 16, vx: (rnd() - 0.5) * 1.6, vy: (rnd() - 0.5) * 1.6, vz: 14 + rnd() * 24, g: 80, max: 0.42, size: 1.2, color: '#ffe9a3', kind: 'spark' }));
        this.add({ x, y, z: 14, max: 0.5, size: 3, grow: 8, color: 'rgba(255,240,200,0.35)', kind: 'smoke' });
        break;
      case 'dust':
        burst(5, () => ({ z: 4, vx: (rnd() - 0.5) * 0.7, vy: (rnd() - 0.5) * 0.7, vz: 6 + rnd() * 5, max: 0.9, size: 3, grow: 6, color: 'rgba(170,140,100,0.45)', kind: 'smoke' }));
        break;
      case 'seed':
        burst(4, () => ({ z: 10, vx: (rnd() - 0.5) * 0.5, vy: (rnd() - 0.5) * 0.5, vz: 6, g: 70, max: 0.45, size: 1.2, color: '#7a5a34', kind: 'dot' }));
        break;
      case 'deliver':
        this.add({ x, y, z: 4, max: 0.9, size: 4, grow: 20, color: 'rgba(255,230,160,0.7)', kind: 'ring' });
        burst(7, () => ({ z: 10, vx: (rnd() - 0.5) * 1.1, vy: (rnd() - 0.5) * 1.1, vz: 18 + rnd() * 22, g: 40, max: 0.9, size: 2.2, color: '#ffe08a', kind: 'sparkle' }));
        break;
      case 'ember':
        burst(7, () => ({ z: 6, vx: (rnd() - 0.5) * 0.6, vy: (rnd() - 0.5) * 0.6, vz: 22 + rnd() * 30, g: -10, max: 1.2, size: 1.5, color: rnd() > 0.5 ? '#ffb347' : '#ff7a2f', kind: 'spark' }));
        break;
      case 'built':
        this.add({ x, y, z: 2, max: 1.4, size: 6, grow: 46, color: 'rgba(255,236,170,0.8)', kind: 'ring' });
        burst(16, () => ({ z: 18, vx: (rnd() - 0.5) * 2.4, vy: (rnd() - 0.5) * 2.4, vz: 30 + rnd() * 50, g: 70, max: 1.5, size: 2.4, color: ['#ffe08a', '#ffffff', '#ffb347', '#9be28a'][Math.floor(rnd() * 4)], kind: 'sparkle' }));
        burst(6, () => ({ z: 4, vx: (rnd() - 0.5) * 1.6, vy: (rnd() - 0.5) * 1.6, vz: 8, max: 1.1, size: 5, grow: 12, color: 'rgba(200,185,150,0.4)', kind: 'smoke' }));
        break;
      case 'collapse':
        burst(16, () => ({ z: 8, vx: (rnd() - 0.5) * 2, vy: (rnd() - 0.5) * 2, vz: 14 + rnd() * 18, max: 1.6, size: 6, grow: 16, color: 'rgba(160,140,110,0.5)', kind: 'smoke' }));
        break;
      case 'fell':
        burst(18, () => ({ z: 40 + rnd() * 30, vx: (rnd() - 0.5) * 1.8, vy: (rnd() - 0.5) * 1.8, vz: 8 + rnd() * 20, g: 22, max: 1.9, size: 2.8, color: ['#79b85a', '#a6dc7a', '#5f9a4e'][Math.floor(rnd() * 3)], kind: 'leaf', rot: rnd() * 6, vr: (rnd() - 0.5) * 8 }));
        for (let i = 0; i < 4; i++) {
          const bird = birdLift(i);
          this.add({ x: x + bird.ox, y: y + bird.oy, z: 34, vx: bird.vx, vy: bird.vy, vz: bird.vz, g: 10, max: 1.35, size: 2.1, color: bird.color, kind: 'dot' });
        }
        break;
      case 'bite':
        burst(8, () => ({ z: 12, vx: (rnd() - 0.5) * 1.5, vy: (rnd() - 0.5) * 1.5, vz: 20 + rnd() * 20, g: 90, max: 0.6, size: 1.6, color: '#d63a3a', kind: 'dot' }));
        break;
      case 'gift':
        burst(3, (i) => ({ z: 24, vx: (i - 1) * 0.25, vy: 0, vz: 20, g: -4, max: 1.3, size: 4, color: '#f06a9a', kind: 'heart' }));
        break;
      case 'anger':
        this.add({ x, y, z: 30, vz: 12, max: 1.2, size: 6, color: '#e5463e', kind: 'zig' });
        break;
      case 'ripe':
        burst(5, () => ({ z: 8, vx: (rnd() - 0.5) * 0.5, vy: (rnd() - 0.5) * 0.5, vz: 12 + rnd() * 12, g: 0, max: 1.1, size: 2, color: '#ffe27a', kind: 'sparkle' }));
        break;
      case 'smoke': {
        // a chimney's puff: the event names the building, so it comes out of the right place
        let b = this.world && e.a ? this.world.byId.get(e.a) : undefined;
        if (!b && this.world) {
          // the event only says where: the nearest chimney within a couple of tiles takes it
          let best = 2.6;
          for (const q of this.world.buildings) {
            if (q.type === 'fire') continue;
            const d = Math.hypot(q.x + q.w / 2 - x, q.y + q.h / 2 - y);
            if (d < best && STRUCT[q.type as BuildKind].chimney) {
              best = d;
              b = q;
            }
          }
        }
        const meta = b && b.ent === 'building' && b.type !== 'fire' ? STRUCT[b.type as BuildKind] : undefined;
        if (b && b.ent === 'building' && meta && meta.chimney) {
          const c = meta.chimney;
          for (let i = 0; i < 4; i++) this.add({ x: b.x + c.x, y: b.y + c.y, z: c.z + i * 2, vx: 0.07 + (this.world ? this.world.weather.wind * 0.35 : 0), vy: -0.04, vz: 10 + rnd() * 6, max: 2.2 + rnd() * 0.6, size: 2.4, grow: 6, color: 'rgba(150,146,142,0.4)', kind: 'smoke' });
        } else {
          burst(3, () => ({ z: 14, vx: (rnd() - 0.5) * 0.3 + 0.08, vy: -0.05, vz: 12 + rnd() * 6, max: 1.8, size: 2.4, grow: 6, color: 'rgba(160,156,150,0.38)', kind: 'smoke' }));
        }
        break;
      }
      case 'sparkle':
        burst(8, () => ({ z: 16, vx: (rnd() - 0.5) * 1.2, vy: (rnd() - 0.5) * 1.2, vz: 14 + rnd() * 24, g: 20, max: 1, size: 2, color: '#fff3b0', kind: 'sparkle' }));
        break;
    }
  }

  /**
   * Emit smoke and sparks from what is really burning: lit fires, workshops with a batch under way, homes whose household is in,
   * a hall with people at it. Uses simulation time so it freezes when paused.
   */
  emitAmbient(world: World, simT: number, cam: CameraState, view: { w: number; h: number }): void {
    const wind = world.weather.wind;
    for (const b of world.buildings) {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      if (b.type === 'fire') {
        if (b.fuel <= 0 || !this.onScreen(cam, view, b.x + 0.5, b.y + 0.5, 20)) continue;
        if (this.due(b.id * 8, simT, 0.16, 0.12)) {
          this.add({ x: b.x + 0.5, y: b.y + 0.5, z: 18, vx: 0.05 + wind * 0.35, vy: -0.05, vz: 14 + rnd() * 6, max: 2.4, size: 2.6, grow: 7, color: 'rgba(150,150,150,0.34)', kind: 'smoke' });
          if (rnd() < 0.5) this.add({ x: b.x + 0.5 + (rnd() - 0.5) * 0.2, y: b.y + 0.5 + (rnd() - 0.5) * 0.2, z: 10, vx: (rnd() - 0.5) * 0.3, vy: (rnd() - 0.5) * 0.3, vz: 22 + rnd() * 16, g: -6, max: 0.9, size: 1.3, color: '#ffb347', kind: 'spark' });
        }
        continue;
      }
      const meta = STRUCT[b.type as BuildKind];
      if (!meta || !this.onScreen(cam, view, cx, cy, meta.top)) continue;
      switch (b.type) {
        case 'hut':
        case 'house': {
          // smoke only where a fire is really burning: an installed hearth with fuel in it
          if (b.condition <= 0 || !meta.chimney || !b.hearth || b.hearth.fuel <= 0) break;
          if (SCENERY_FLAGS.homeLights) {
            // Scenery Phase 2: whenever that fire burns, day or night, thicker as it is stoked (home_after_dark.ts)
            const s = hearthSmoke(b);
            if (s && this.due(b.id * 8, simT, s.every, 0.4)) {
              this.add({ x: b.x + meta.chimney.x, y: b.y + meta.chimney.y, z: meta.chimney.z, vx: 0.08 + wind * 0.3, vy: -0.04, vz: 10, max: 2.6, size: s.size, grow: 5 + s.size, color: `rgba(170,170,170,${s.alpha.toFixed(2)})`, kind: 'smoke' });
            }
            break;
          }
          // the older rule: a chimney that smokes while the household is home on a cold evening
          if (world.light > 0.6 || !homeOccupied(world, b)) break;
          if (this.due(b.id * 8, simT, 0.5, 0.4)) this.add({ x: b.x + meta.chimney.x, y: b.y + meta.chimney.y, z: meta.chimney.z, vx: 0.08 + wind * 0.3, vy: -0.04, vz: 10, max: 2.6, size: 2.2, grow: 5, color: 'rgba(170,170,170,0.3)', kind: 'smoke' });
          break;
        }
        case 'kiln':
        case 'smithy':
        case 'bakery': {
          const st = workState(world, b);
          if (!st.job || !(st.burning || st.working) || !meta.chimney) break;
          const c = meta.chimney;
          const dark = b.type === 'smithy' ? 'rgba(86,82,80,0.46)' : b.type === 'kiln' ? 'rgba(128,122,116,0.42)' : 'rgba(228,225,218,0.42)';
          // the fire phase smokes steadily; while only being worked it is a thinner wisp
          if (this.due(b.id * 8, simT, st.burning ? 0.26 : 0.6, 0.14)) {
            this.add({ x: b.x + c.x, y: b.y + c.y, z: c.z, vx: 0.07 + wind * 0.35, vy: -0.04, vz: 13 + rnd() * 6, max: 2.8, size: st.burning ? 2.8 : 2.1, grow: 7, color: dark, kind: 'smoke' });
          }
          const m = meta.mouth;
          if (m && (st.working || (st.burning && b.type !== 'bakery')) && this.due(b.id * 8 + 1, simT, b.type === 'smithy' && st.working ? 0.22 : 0.7, 0.4)) {
            // a spark or two from the fire mouth
            this.add({ x: b.x + m.x + (rnd() - 0.5) * 0.2, y: b.y + m.y, z: m.z + 4, vx: (rnd() - 0.5) * 0.3, vy: 0.1 + rnd() * 0.2, vz: 14 + rnd() * 16, g: 40, max: 0.7, size: 1.2, color: rnd() > 0.5 ? '#ffd27a' : '#ff8a3a', kind: 'spark' });
          }
          // Scenery Phase 3: steam from the oven mouth while a batch bakes (workshop_looks.ts)
          if (SCENERY_FLAGS.workshops && m && ovenSteam(world, b) && this.due(b.id * 8 + 2, simT, 0.5, 0.3)) {
            this.add({ x: b.x + m.x + (rnd() - 0.5) * 0.15, y: b.y + m.y + 0.1, z: m.z + 2, vx: wind * 0.2, vy: 0.04, vz: 9 + rnd() * 4, max: 1.3, size: 1.6, grow: 4, color: 'rgba(246,246,242,0.4)', kind: 'smoke' });
          }
          break;
        }
        case 'mill': {
          // Scenery Phase 3: a little flour dust off the stone while it is turned
          if (SCENERY_FLAGS.workshops && millTurning(world, b) && this.due(b.id * 8, simT, 0.45, 0.3)) {
            this.add({ x: b.x + 1 + (rnd() - 0.5) * 0.5, y: b.y + 1.1 + (rnd() - 0.5) * 0.3, z: 18, vx: (rnd() - 0.5) * 0.2, vy: 0.05, vz: 4 + rnd() * 4, g: 10, max: 0.9, size: 1.3, color: 'rgba(244,238,222,0.75)', kind: 'dot' });
          }
          break;
        }
        case 'timber_yard': {
          // sawdust flies from the trestle while planks are being sawn
          const st = workState(world, b);
          if (st.working && st.recipe === 'saw_planks' && this.due(b.id * 8, simT, 0.34, 0.2)) {
            this.add({ x: b.x + 1.55 + (rnd() - 0.5) * 0.3, y: b.y + 1.62, z: 24, vx: (rnd() - 0.5) * 0.3, vy: 0.1, vz: 8 + rnd() * 8, g: 26, max: 0.8, size: 1.4, color: rnd() > 0.4 ? '#efd9a8' : '#c9a66a', kind: 'dot' });
          }
          break;
        }
        case 'quarry': {
          const st = workState(world, b);
          if (st.working && this.due(b.id * 8, simT, 0.55, 0.3)) {
            this.add({ x: b.x + 0.7 + rnd() * 0.8, y: b.y + 0.7, z: 10, vx: (rnd() - 0.5) * 0.3, vy: 0.1, vz: 6, max: 1.0, size: 2.8, grow: 6, color: 'rgba(205,200,186,0.45)', kind: 'smoke' });
          }
          break;
        }
        case 'hall': {
          if (!meta.chimney || !hallOccupied(world, b)) break;
          if (this.due(b.id * 8, simT, 0.45, 0.3)) this.add({ x: b.x + meta.chimney.x, y: b.y + meta.chimney.y, z: meta.chimney.z, vx: 0.08 + wind * 0.3, vy: -0.04, vz: 10, max: 2.8, size: 2.4, grow: 6, color: 'rgba(190,188,186,0.34)', kind: 'smoke' });
          break;
        }
        default:
          break;
      }
    }
    const season = terrainShift(world.tick);
    if (season.leaves && this.due(901, simT, 0.4, 0.25) && this.onScreen(cam, view, world.camp.x, world.camp.y, 20)) {
      this.add({
        x: world.camp.x + (rnd() - 0.5) * 16,
        y: world.camp.y + (rnd() - 0.5) * 16,
        z: 30,
        vx: 0.12 + wind * 0.45,
        vy: 0.04,
        vz: -3,
        g: 7,
        max: 3.4,
        size: 2.2,
        color: season.foliage,
        kind: 'leaf',
        rot: rnd() * 6,
        vr: 2,
      });
    }
  }

  /**
   * Leaves drifting from trees that are on screen. Autumn sheds steadily; in spring and summer a leaf tears loose only in a real wind,
   * and seldom; bare winter trees have none. Cosmetic: one leaf at a time from a tree picked from the visible list, a slow rate, and the
   * shared particle cap, so it can never pile up.
   */
  emitTreeLeaves(trees: readonly Source[], simT: number, world: World): void {
    if (trees.length === 0 || world.weather.rain > 0.5) return;
    const season = terrainShift(world.tick);
    const autumn = season.leaves;
    if (!autumn && (season.name === 'winter' || world.weather.wind < 0.35)) return;
    if (this.parts.length > 300 || !(autumn ? this.due(902, simT, 0.28, 0.3) : this.due(903, simT, 2.2, 2.6))) return;
    const s = trees[Math.floor(rnd() * trees.length)];
    if ((s.type !== 'tree' && s.type !== 'fruit_tree') || s.growth < 0.55) return;
    this.add({
      x: s.x + 0.5 + (rnd() - 0.5) * 1.1,
      y: s.y + 0.5 + (rnd() - 0.5) * 1.1,
      z: 34 + rnd() * 22,
      vx: 0.1 + world.weather.wind * 0.45,
      vy: 0.03,
      vz: -2,
      g: 6,
      max: 3.4,
      size: 2.1,
      color: season.foliage,
      kind: 'leaf',
      rot: rnd() * 6,
      vr: 2,
    });
  }

  /** is a world point (with something standing `up` px above it) inside, or just outside, the view? Cheap enough to ask of every building. */
  private onScreen(cam: CameraState, view: { w: number; h: number }, wx: number, wy: number, up: number): boolean {
    const sx = ((wx - wy) * 32 - cam.x) * cam.zoom + view.w / 2;
    const sy = ((wx + wy) * 16 - cam.y) * cam.zoom + view.h / 2;
    return !(sx < -90 || sx > view.w + 90 || sy < -140 - up * cam.zoom || sy > view.h + 90);
  }

  /** a repeating timer per emitter, in simulation time: true when it is time to emit again */
  private due(key: number, simT: number, every: number, jitter: number): boolean {
    const nx = this.nextSmoke.get(key) ?? simT;
    if (simT < nx) return false;
    this.nextSmoke.set(key, simT + every + rnd() * jitter);
    return true;
  }

  update(dt: number): void {
    if (dt <= 0) return;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.parts.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.g * dt;
      p.size += p.grow * dt;
      p.rot += p.vr * dt;
      if (p.kind === 'leaf') {
        p.vx += Math.sin(p.life * 5 + p.rot) * 0.4 * dt;
      }
      if (p.z < 0 && p.kind !== 'ring' && p.kind !== 'smoke') {
        p.z = 0;
        p.vz = 0;
        p.vx *= 0.5;
        p.vy *= 0.5;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.parts) {
      const t = p.life / p.max;
      const sx = (p.x - p.y) * 32;
      const sy = (p.x + p.y) * 16 - p.z;
      const fade = 1 - t * t;
      switch (p.kind) {
        case 'dot':
          ctx.globalAlpha = Math.min(1, fade * 1.4);
          ctx.fillStyle = p.color;
          ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
          break;
        case 'spark':
          ctx.globalAlpha = fade;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(sx, sy, p.size * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'sparkle': {
          ctx.globalAlpha = fade;
          ctx.fillStyle = p.color;
          const s = p.size * (1 - t * 0.4);
          ctx.beginPath();
          ctx.moveTo(sx, sy - s * 1.5);
          ctx.lineTo(sx + s * 0.4, sy - s * 0.4);
          ctx.lineTo(sx + s * 1.5, sy);
          ctx.lineTo(sx + s * 0.4, sy + s * 0.4);
          ctx.lineTo(sx, sy + s * 1.5);
          ctx.lineTo(sx - s * 0.4, sy + s * 0.4);
          ctx.lineTo(sx - s * 1.5, sy);
          ctx.lineTo(sx - s * 0.4, sy - s * 0.4);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'smoke':
          ctx.globalAlpha = fade * 0.9;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'ring':
          ctx.globalAlpha = fade;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(sx, sy, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          break;
        case 'leaf':
          ctx.globalAlpha = Math.min(1, fade * 1.6);
          ctx.fillStyle = p.color;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        case 'heart': {
          ctx.globalAlpha = Math.min(1, fade * 1.5);
          ctx.fillStyle = p.color;
          const s = p.size;
          ctx.beginPath();
          ctx.moveTo(sx, sy + s * 0.9);
          ctx.bezierCurveTo(sx - s * 1.8, sy - s * 0.2, sx - s * 0.8, sy - s * 1.4, sx, sy - s * 0.5);
          ctx.bezierCurveTo(sx + s * 0.8, sy - s * 1.4, sx + s * 1.8, sy - s * 0.2, sx, sy + s * 0.9);
          ctx.fill();
          break;
        }
        case 'zig': {
          ctx.globalAlpha = Math.min(1, fade * 1.6);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.8;
          ctx.lineJoin = 'round';
          const s = p.size;
          ctx.beginPath();
          ctx.moveTo(sx - s * 0.5, sy - s);
          ctx.lineTo(sx + s * 0.3, sy - s * 0.2);
          ctx.lineTo(sx - s * 0.3, sy + s * 0.1);
          ctx.lineTo(sx + s * 0.5, sy + s);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}

// ───────────────────────── atmosphere: cloud shadows and morning mist ─────────────────────────
// Fireflies used to be drawn here, 44 of them near the camp whatever the season; they are wildlife now, in ambient_life.ts.

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** how strongly cloud shadows show, 0..1: broken cloud on a bright day; none under a clear or a closed sky, in rain or at night */
export function cloudShadeStrength(world: World): number {
  const w = world.weather;
  const broken = smooth(0.18, 0.4, w.cloud) * (1 - smooth(0.72, 0.92, w.cloud));
  return broken * smooth(0.55, 0.85, world.light) * (1 - smooth(0.04, 0.18, w.rain));
}

/** cloud cells are this many tiles across; a cell holds one cloud or none */
const CLOUD_CELL = 14;
/** how fast the clouds' shadows cross the land, in tiles per second of simulation time (with the smoke, toward +x) */
const CLOUD_DRIFT = 0.16;

/**
 * The cloud shadows over a box of tiles at a moment, as x, y (tile centre) and rx, ry (in tiles) per shadow; returns how many. A pure
 * function of the world seed, the time and the cloud cover: which cells hold a cloud is a hash of the seed, and the whole field drifts at
 * one steady speed, so the same world at the same moment shows the same sky. Allocates nothing beyond growing `out`.
 */
export function cloudShadows(seed: number, simT: number, cloud: number, box: TileBox, out: number[]): number {
  out.length = 0;
  const cover = Math.min(0.7, Math.max(0, (cloud - 0.15) * 1.3));
  if (cover <= 0) return 0;
  const ox = simT * CLOUD_DRIFT, oy = simT * CLOUD_DRIFT * 0.4;
  const reach = 9;
  const cx0 = Math.floor((box.x0 - reach - ox) / CLOUD_CELL), cx1 = Math.floor((box.x1 + reach - ox) / CLOUD_CELL);
  const cy0 = Math.floor((box.y0 - reach - oy) / CLOUD_CELL), cy1 = Math.floor((box.y1 + reach - oy) / CLOUD_CELL);
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      if (hashUnit(cx * 7919 + cy, seed, 601) > cover) continue;
      const rx = 3.2 + hashUnit(cx, cy * 31 + 7, seed + 604) * 4.6;
      out.push(
        (cx + 0.25 + hashUnit(cx, cy * 31, seed + 602) * 0.5) * CLOUD_CELL + ox,
        (cy + 0.25 + hashUnit(cx * 13, cy, seed + 603) * 0.5) * CLOUD_CELL + oy,
        rx,
        rx * (0.55 + hashUnit(cy, cx * 17, seed + 605) * 0.35),
      );
    }
  }
  return out.length / 4;
}

/**
 * How thick the morning mist is, 0..1. It lies over still water from first light until the sun is well up, on calm, dry, cool mornings;
 * some mornings are clear (a hash of the day number and the seed). Read only from the world's clock, light, wind, rain and temperature.
 */
export function mistStrength(world: World, seed: number): number {
  const f = dayFraction(world.tick);
  const dawn = smooth(0.17, 0.23, f) * (1 - smooth(0.29, 0.36, f));
  if (dawn <= 0) return 0;
  const w = world.weather;
  const misty = hashUnit(dayNumber(world.tick), seed, 611) < 0.55 ? 1 : 0.3;
  return dawn * misty * (1 - smooth(0.3, 0.5, w.wind)) * (1 - smooth(0.08, 0.3, w.rain)) * (1 - smooth(9, 14, w.temp));
}

/** below this zoom there is no mist: a patch would be a few pixels and a lake would need hundreds of them */
const MIST_ZOOM = 0.65;

/**
 * The atmosphere over the land: shadows of passing clouds and mist on water at dawn. Presentation only: it reads the world's weather,
 * light, clock, terrain and seed and keeps nothing the simulation could see; each is drawn from a soft sprite painted once.
 */
export class Atmosphere {
  private sprites = new SpriteCache();
  private box: TileBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private shadows: number[] = [];
  /** how many cloud shadows and mist patches were drawn last frame (read by the tests and the measurement) */
  lastShadows = 0;
  lastMist = 0;

  /** a soft, flat oval with no edge, 2:1 like a patch of ground seen from the camera */
  private soft() {
    return this.sprites.get('soft-oval', 64, 32, 32, 16, (g) => {
      g.save();
      g.scale(1, 0.5);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.55, 'rgba(255,255,255,0.62)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(-32, -32, 64, 64);
      g.restore();
    }, 1);
  }

  /**
   * Mist on the water at dawn, drawn on the ground layer (after the ground, before anything standing on it) so a person on the shore
   * stands in it rather than behind it. In world pixels.
   */
  drawMist(ctx: CanvasRenderingContext2D, world: World, cam: CameraState, view: { w: number; h: number }, simT: number): void {
    this.lastMist = 0;
    if (cam.zoom < MIST_ZOOM) return;
    const seed = seedOf(world);
    const k = mistStrength(world, seed);
    if (k < 0.02) return;
    const b = viewBox(world, cam, view, 2, this.box);
    const W = world.W;
    const soft = this.soft();
    // many wide, faint patches overlapping, so the mist reads as one veil rather than as separate puffs
    ctx.globalAlpha = 0.13 * k;
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const i = y * W + x, t = world.terrain[i];
        if (t !== T.SHALLOW && t !== T.DEEP && world.waterDist[i] > 1) continue;
        if (hashUnit(x, y, seed + 621) > 0.32) continue;
        // each patch sways a little way and back, slowly; nothing accumulates, so a revisit finds the same mist
        const ph = hashUnit(x, y, seed + 622) * 6.283;
        const wx = x + 0.5 + Math.sin(simT * 0.05 + ph) * 0.45, wy = y + 0.5 + Math.cos(simT * 0.04 + ph) * 0.2;
        const s = 2.3 + hashUnit(x, y, seed + 623) * 1.5;
        ctx.drawImage(soft.canvas, (wx - wy) * 32 - 32 * s, (wx + wy) * 16 - 16 * s - 4, 64 * s, 32 * s);
        this.lastMist++;
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Shadows of passing clouds, drawn after the things standing in the world and before the light tint, so a cloud dims the people, trees
   * and roofs under it as well as the grass (lightly: never enough to hide anyone). Names, speech and marks are drawn later and stay
   * clear. In world pixels.
   */
  drawCloudShade(ctx: CanvasRenderingContext2D, world: World, cam: CameraState, view: { w: number; h: number }, simT: number): void {
    this.lastShadows = 0;
    const k = cloudShadeStrength(world);
    if (k < 0.02) return;
    const n = cloudShadows(seedOf(world), simT, world.weather.cloud, viewBox(world, cam, view, 2, this.box), this.shadows);
    if (n === 0) return;
    const shade = this.shade();
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.24 * k;
    const s = this.shadows;
    for (let j = 0; j < n * 4; j += 4) {
      // laid flat on the ground: one tile of radius is about 45 pixels across and 23 down at zoom 1 (a circle of tiles seen from the camera)
      const x = s[j], y = s[j + 1], rx = s[j + 2] * 46, ry = s[j + 3] * 23;
      ctx.drawImage(shade, (x - y) * 32 - rx, (x + y) * 16 - ry, rx * 2, ry * 2);
      this.lastShadows++;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prev;
  }

  /** the soft oval in a cool shadow colour, for the multiply pass (white would leave the land unchanged) */
  private shade(): HTMLCanvasElement {
    return this.sprites.get('shade-oval', 64, 32, 32, 16, (g) => {
      g.save();
      g.scale(1, 0.5);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 32);
      r.addColorStop(0, 'rgba(70,86,110,1)');
      r.addColorStop(0.6, 'rgba(70,86,110,0.7)');
      r.addColorStop(1, 'rgba(70,86,110,0)');
      g.fillStyle = r;
      g.fillRect(-32, -32, 64, 64);
      g.restore();
    }, 1).canvas;
  }
}

// ───────────────────────── lighting & weather ─────────────────────────
export function ambientColor(world: World): [number, number, number] {
  const l = world.light;
  const night: [number, number, number] = [98, 116, 172];
  const dusk: [number, number, number] = [255, 196, 156];
  const day: [number, number, number] = [255, 255, 255];
  let c: [number, number, number];
  if (l >= 0.85) c = day;
  else if (l >= 0.4) {
    const k = (l - 0.4) / 0.45;
    c = [lerp(dusk[0], day[0], k), lerp(dusk[1], day[1], k), lerp(dusk[2], day[2], k)];
  } else {
    const k = l / 0.4;
    c = [lerp(night[0], dusk[0], k * k), lerp(night[1], dusk[1], k * k), lerp(night[2], dusk[2], k * k)];
  }
  const w = world.weather;
  const dim = 1 - 0.14 * w.cloud - 0.12 * w.storm;
  const grey = 0.1 * w.cloud + 0.14 * w.storm;
  const avg = (c[0] + c[1] + c[2]) / 3;
  return [lerp(c[0], avg, grey) * dim, lerp(c[1], avg, grey) * dim, lerp(c[2], avg, grey) * dim];
}

/** Draws in WORLD transform (iso plane): warm pools of light around fires, forge mouths and lit windows. */
export function drawGlows(ctx: CanvasRenderingContext2D, world: World, simT: number): void {
  const dark = 1 - Math.min(1, world.light * 1.15);
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  const window = (wx: number, wy: number, z: number, pane: number, k = 1): void => {
    const cx = (wx - wy) * 32;
    const cy = (wx + wy) * 16 - z;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 26);
    g.addColorStop(0, `rgba(255,${k < 1 ? 150 : 205},${k < 1 ? 70 : 120},${0.85 * dark * k})`);
    g.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 28, cy - 28, 56, 56);
    ctx.fillStyle = `rgba(255,${k < 1 ? 160 : 214},${k < 1 ? 80 : 130},${0.9 * dark * k})`;
    ctx.beginPath();
    ctx.moveTo(cx - pane, cy - 4);
    ctx.lineTo(cx + pane - 1, cy - 4 + pane * 0.5);
    ctx.lineTo(cx + pane - 1, cy + 4 + pane * 0.5);
    ctx.lineTo(cx - pane, cy + 4);
    ctx.closePath();
    ctx.fill();
  };
  const mouth = (wx: number, wy: number, z: number, r: number, strength: number, flick: number): void => {
    const cx = (wx - wy) * 32;
    const cy = (wx + wy) * 16 - z;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0, `rgba(255,170,70,${strength * flick})`);
    g.addColorStop(0.5, `rgba(255,110,40,${strength * 0.4 * flick})`);
    g.addColorStop(1, 'rgba(255,100,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  for (const b of world.buildings) {
    if (b.type === 'fire' && b.fuel > 0) {
      const flicker = 0.9 + 0.1 * Math.sin(simT * 11 + b.id) + 0.05 * Math.sin(simT * 23);
      const cx = (b.x + 0.5 - (b.y + 0.5)) * 32;
      const cy = (b.x + 0.5 + (b.y + 0.5)) * 16;
      const R = 150 * flicker;
      const strength = 0.12 + 0.55 * dark;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.5);
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, R);
      g.addColorStop(0, `rgba(255,170,70,${strength})`);
      g.addColorStop(0.45, `rgba(255,120,40,${strength * 0.45})`);
      g.addColorStop(1, 'rgba(255,100,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }
    if ((b.type === 'hut' || b.type === 'house') && dark > 0.25) {
      // Scenery Phase 2: lit while someone at home is awake, banked while they all sleep, dark when nobody is home
      const k = SCENERY_FLAGS.homeLights ? windowGlow(cachedWindowState(world, b), world.light) : homeOccupied(world, b) ? 1 : 0;
      if (k <= 0) continue;
      if (b.type === 'hut') {
        // the window on the left-front face
        window(b.x + 1.425, b.y + 1.88, 17, 5, k);
      } else {
        window(b.x + 1.19, b.y + 1.9, 29, 4.5, k);
        window(b.x + 1.66, b.y + 1.9, 29, 4.5, k);
      }
    } else if (b.type === 'hall' && dark > 0.2) {
      if (!hallOccupied(world, b)) continue;
      window(b.x + 0.48, b.y + 2.9, 31, 4);
      window(b.x + 2.52, b.y + 2.9, 31, 4);
      mouth(b.x + 0.98, b.y + 3.04, 33, 22, 0.5 * dark, 0.9 + 0.1 * Math.sin(simT * 9 + b.id));
      mouth(b.x + 2.02, b.y + 3.04, 33, 22, 0.5 * dark, 0.9 + 0.1 * Math.sin(simT * 9.7 + b.id));
      // the big door standing open on the hearth
      mouth(b.x + 1.5, b.y + 2.95, 20, 34, 0.32 * dark, 0.92 + 0.08 * Math.sin(simT * 6));
    } else if (b.type === 'kiln' || b.type === 'smithy' || b.type === 'bakery') {
      const st = workState(world, b);
      const m = STRUCT[b.type].mouth;
      if (!m || !st.job || !(st.burning || st.working)) continue;
      const flick = 0.82 + 0.18 * Math.sin(simT * 12 + b.id) + 0.08 * Math.sin(simT * 29);
      // a working forge flares with every blow; a burning kiln glows steadily
      const strong = b.type === 'smithy' && st.working ? 1 : st.burning ? 0.85 : 0.6;
      mouth(b.x + m.x, b.y + m.y, m.z + 3, 30 + 24 * dark, (0.2 + 0.5 * dark) * strong, flick);
    }
  }
  ctx.globalCompositeOperation = prev;
}

/** Screen-space rain, flashes of lightning and a soft vignette. */
export function drawWeather(ctx: CanvasRenderingContext2D, world: World, simT: number, w: number, h: number): void {
  const wt = world.weather;
  const frost = terrainShift(world.tick).frost;
  if (frost > 0.05) {
    ctx.fillStyle = `rgba(236,244,248,${0.08 + frost * 0.12})`;
    for (let i = 0; i < 48; i++) {
      const x = hashUnit(i, 21, 4) * w;
      const y = hashUnit(i, 22, 5) * h;
      ctx.fillRect(x, y, 1.4, 1.4);
    }
  }
  if (wt.rain > 0.05) {
    const n = Math.floor(260 * wt.rain);
    ctx.strokeStyle = `rgba(190,215,240,${0.18 + 0.32 * wt.rain})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const slant = 0.18 + wt.wind * 0.3;
    for (let i = 0; i < n; i++) {
      const sp = 620 + hashUnit(i, 3, 77) * 380;
      const x0 = hashUnit(i, 1, 75) * (w + 200) - 100;
      const y = ((hashUnit(i, 2, 76) * h + simT * sp) % (h + 40)) - 20;
      const len = 10 + hashUnit(i, 4, 78) * 12;
      ctx.moveTo(x0 + y * slant * 0.2, y);
      ctx.lineTo(x0 + y * slant * 0.2 - len * slant, y + len);
    }
    ctx.stroke();
  }
  if (wt.storm > 0.55) {
    const period = 7.3;
    const ph = Math.floor(simT / period);
    const at = ph * period + hashUnit(ph, 9, 79) * (period - 1);
    const d = simT - at;
    if (d > 0 && d < 0.35 && hashUnit(ph, 1, 80) < 0.8) {
      const a = (1 - d / 0.35) * (d < 0.1 ? 0.35 : 0.2 * Math.abs(Math.sin(d * 40)));
      ctx.fillStyle = `rgba(235,240,255,${a})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
}
