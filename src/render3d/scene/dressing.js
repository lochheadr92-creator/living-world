// What lies on the ground: grass tufts, flowers, reeds, gravel, rocks, logs, branches, mushrooms and leaf litter.
// The flower patches, mushrooms, fallen wood and moss are placed by the game's own rules (render/ambient_ground.ts),
// so they are where the flat picture has them; tufts, stones and litter follow the game's terrain.ts and add to it.
// All of it is scenery: nothing here is a resource, and nothing is read by or written to the simulation.
import { storybook } from './models.js';
import * as THREE from 'three';
import { GAME } from '../game_api';
import { hash2, clamp } from './util.js';
import { LEVEL, seasonNow } from './ground.js';
import { Contacts } from './contact.js';
const LW = GAME, T = LW.T;

const CH = 16;              // tiles a side per batch
const FINE_ZOOM = 0.55;     // below this the small things are under a pixel across and are left out

// ── stocks ──
function mesh(positions, colors, indices, normals) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (indices) g.setIndex(indices);
  if (!normals) g.computeVertexNormals();
  return g;
}
/** a clump of leaf blades, 1 high; dark at the foot, light at the tip, all facing up so they light like the ground */
function blades(n, width, spread) {
  const P = [], C = [], N = [], I = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash2(i, 91) * 1.4, lx = Math.cos(a), lz = Math.sin(a);
    const sx = -lz * width, sz = lx * width, h = 0.62 + hash2(i, 92) * 0.38, out = spread * (0.5 + hash2(i, 93) * 0.6);
    const bx = lx * spread * 0.25, bz = lz * spread * 0.25, k = P.length / 3;
    const mx = bx + lx * out * 0.35, mz = bz + lz * out * 0.35;
    if (storybook && n > 1) {
      // The growing edge curls away from the spine and catches a warmer light.
      const lean = hash2(i, 94) * 2 - 1;
      for (const t of [0, .4, .77, 1]) {
        const arc = t*t*out, curl = lean*t*t*width*2;
        const x = bx + lx*arc - lz*curl, z = bz + lz*arc + lx*curl;
        const v = .45 + .83*t;
        for (const edge of t === 1 ? [0] : [-1, 1]) {
          const d = edge * (1.24 - t*t);
          P.push(x + sx*d, h*t*(1.22-.28*t*t), z + sz*d);
          C.push(v*(.84+.39*t), v+.1*edge, v*.79);
          N.push(.18*lx, .98, .18*lz);
        }
      }
      I.push(k,k+1,k+3, k,k+3,k+2, k+2,k+3,k+5, k+2,k+5,k+4, k+4,k+5,k+6);
      continue;
    }
    P.push(bx - sx, 0, bz - sz, bx + sx, 0, bz + sz, mx - sx * 0.65, h * 0.62, mz - sz * 0.65, mx + sx * 0.65, h * 0.62, mz + sz * 0.65, bx + lx * out, h, bz + lz * out);
    for (const v of [0.6, 0.6, 0.98, 0.98, 1.36]) { C.push(v, v, v); N.push(0, 1, 0); }
    I.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  return mesh(P, C, I, N);
}
/** a six-petalled head, radius 1, with a warm middle */
function bloom() {
  const P = [0, 0.12, 0], C = [1.0, 0.82, 0.3], N = [0, 1, 0], I = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.55 : 1;
    P.push(Math.cos(a) * r, i % 2 ? 0.05 : 0.2, Math.sin(a) * r); C.push(1, 1, 1); N.push(0, 1, 0);
  }
  for (let i = 0; i < 12; i++) I.push(0, 1 + ((i + 1) % 12), 1 + i);
  return mesh(P, C, I, N);
}
/** join several placed geometries into one, each painted a flat colour */
function join(parts) {
  const P = [], C = [], N = [], colour = new THREE.Color();
  for (const [geometry, paint] of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const pos = g.attributes.position, nor = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      P.push(pos.getX(i), pos.getY(i), pos.getZ(i)); N.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colour.set(typeof paint === 'function' ? paint(nor.getX(i), nor.getY(i), nor.getZ(i)) : paint);
      C.push(colour.r, colour.g, colour.b);
    }
  }
  return mesh(P, C, null, N);
}
function stone() {
  const g = new THREE.DodecahedronGeometry(0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.78 + hash2(Math.round(x * 50) * 131 + Math.round(y * 50), Math.round(z * 50)) * 0.44;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const stick = (r, len, x, y, z, ry, rz) => {
  const g = new THREE.CylinderGeometry(r, r, len, 6).rotateZ(Math.PI / 2 + (rz || 0)).rotateY(ry || 0);
  return g.translate(x, y, z);
};
let stocks = null;
function geometries() {
  if (stocks) return stocks;
  stocks = {
    tuft: blades(7, 0.07, 0.55), reed: blades(6, 0.028, 0.22), stem: blades(1, 0.014, 0.08), bloom: bloom(),
    pebble: new THREE.IcosahedronGeometry(0.5, 0), rock: stone(),
    // a trunk lying along x: bark round it, pale wood on the sawn ends
    log: join([[new THREE.CylinderGeometry(0.5, 0.5, 1, 9).rotateZ(Math.PI / 2), (x) => (Math.abs(x) > 0.9 ? '#d2b07c' : '#6b4a30')]]),
    branch: join([[stick(0.022, 0.5, 0, 0.022, 0), '#6a4a2e'], [stick(0.014, 0.18, 0.04, 0.026, -0.06, 0.8), '#7b5a38'], [stick(0.012, 0.16, 0.17, 0.026, 0.05, -0.7), '#7b5a38']]),
    moss: new THREE.IcosahedronGeometry(0.5, 1),
    stalk: new THREE.CylinderGeometry(0.35, 0.5, 1, 6).translate(0, 0.5, 0),
    cap: new THREE.SphereGeometry(0.5, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    leaf: mesh([-0.5, 0, 0, 0, 0, -0.28, 0.5, 0, 0, 0, 0, 0.28], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [0, 3, 2, 0, 2, 1], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  };
  return stocks;
}

// ── materials ──
const wind = { uTime: { value: 0 }, uWind: { value: 0 } };
/** lean with the wind: `how` is GLSL for the share of the sway this vertex takes */
function swaying(how, opts) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, ...opts });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind.uTime; shader.uniforms.uWind = wind.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float phase = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z;
  float lean = sin(uTime * 1.7 + phase) * uWind * (${how});
  transformed.x += lean / max(length(instanceMatrix[0].xyz), 0.001);
#endif`);
    // blades are seen from both sides and lit the same from either
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => 'sway:' + how + (opts ? JSON.stringify(opts) : '');
  return m;
}
let materials = null;
function mats() {
  if (materials) return materials;
  const flat = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true, ...opts });
  materials = {
    blade: swaying('position.y * position.y * 0.07'),
    stem: swaying('position.y * 0.03'),
    bloom: swaying('0.03'),
    stone: flat(), painted: flat({ vertexColors: true }),
    leaf: new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, vertexColors: true }),
  };
  return materials;
}
/** name: [geometry, material, casts a shadow, gone when seen from far off] */
const KINDS = {
  tuft: ['tuft', 'blade', false, true], reed: ['reed', 'blade', false, false], stem: ['stem', 'stem', false, true], bloom: ['bloom', 'bloom', false, true],
  pebble: ['pebble', 'stone', false, true], rock: ['rock', 'stone', true, false], log: ['log', 'painted', true, false], branch: ['branch', 'painted', true, false],
  moss: ['moss', 'stone', false, false], stalk: ['stalk', 'stone', false, true], cap: ['cap', 'stone', true, true], leaf: ['leaf', 'leaf', false, true],
};

const PETALS = ['#f5d44e', '#f2f2ee', '#e86a8a', '#b794f0', '#ffb04a'];
const THEME = [['#f5d44e', '#f2f2ee'], ['#e86a8a', '#f2f2ee', '#f5d44e'], ['#b794f0', '#e86a8a'], ['#ffb04a', '#f5d44e']];
const CAPS = ['#d9473f', '#b98a56', '#9a6f4a', '#e6b34a'];
const LITTER = { spring: ['#8a7a45', '#6f7f3c', '#9a8450'], summer: ['#8f8244', '#73813a', '#a08a4a'], autumn: ['#c8862c', '#b4542a', '#c9a23a'], winter: ['#8d7a5e', '#7b6a52', '#998a70'] };
const GRASS = {
  spring: ['#80b04a', '#96c056', '#6b9c40', '#a8c862'], summer: ['#86a044', '#a0b152', '#6d8a3a', '#b9b45e'],
  autumn: ['#a89244', '#bda24e', '#8a8238', '#c6a752'], winter: ['#b9bca8', '#cfd2c4', '#9ea28c', '#d9dcd2'],
};

const dummy = new THREE.Object3D(), colour = new THREE.Color();

export class Dressing {
  constructor(world, scene) {
    this.w = world;
    this.group = new THREE.Group(); scene.add(this.group);
    this.seed = LW.seedOf(world);
    this.game = new LW.AmbientGround();
    if (typeof this.game.ensure !== 'function' || typeof this.game.chunkAt !== 'function') throw new Error('The game\'s ground details have changed shape: the dressing cannot be built.');
    this.chunks = [];
    for (let y = 0; y < world.H; y += CH) for (let x = 0; x < world.W; x += CH) this.chunks.push({ x, y, sig: null, meshes: {}, count: 0 });
    this.tick = -1e9; this.key = ''; this.fine = true;
    this.contacts = new Contacts(this.group);
  }

  r(x, y, k) { return hash2(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ this.seed, k); }
  /** smooth patches `size` tiles across, 0..1, so that growth comes in drifts and not evenly */
  drift(x, y, size, k) {
    const fx = x / size, fy = y / size, i = Math.floor(fx), j = Math.floor(fy);
    const u = (fx - i) * (fx - i) * (3 - 2 * (fx - i)), v = (fy - j) * (fy - j) * (3 - 2 * (fy - j));
    const n = (a, b) => this.r(a, b, k);
    return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - v) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * v;
  }

  /** what stands or has been laid on each tile: 1 something built or placed by people, 2 a natural source */
  occupancy() {
    const w = this.w, taken = new Uint8Array(w.W * w.H);
    const mark = (x, y, v) => { if (x >= 0 && y >= 0 && x < w.W && y < w.H) taken[y * w.W + x] = v; };
    for (const s of w.sources) mark(s.x, s.y, 2);
    for (const list of [w.buildings, w.sites]) for (const b of list) for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) mark(b.x + i, b.y + j, 1);
    for (const list of [w.plots, w.piles, w.graves]) for (const p of list) mark(p.x, p.y, 1);
    return taken;
  }

  /** everything that decides what may lie in a batch, so that only the batches that changed are rebuilt */
  signature(c, taken) {
    const w = this.w;
    let h = 0;
    // Border clumps also depend on neighbouring chunks.
    const pad = storybook ? 1 : 0;
    for (let y = Math.max(0,c.y-pad); y < Math.min(w.H,c.y+CH+pad); y++) for (let x = Math.max(0,c.x-pad); x < Math.min(w.W,c.x+CH+pad); x++) {
      const i = y * w.W + x;
      const v = taken[i] + 4 * (w.wear[i] > 0.45 ? 2 : w.wear[i] > 0.15 ? 1 : 0) + 16 * (w.roads && w.roads[i] ? 1 : 0) + (w.flood ? 32 * (LW.floodAt(w, x, y) ? 1 : 0) : 0);
      h = (Math.imul(h, 31) + v) | 0;
    }
    return h;
  }

  update(zoom, time, still) {
    const w = this.w, season = seasonNow(w), flowers = LW.bloomFactor(w.tick);
    wind.uTime.value = time;
    wind.uWind.value = still ? 0 : 0.35 + w.weather.wind * 1.3;
    const fine = zoom >= FINE_ZOOM;
    if (fine !== this.fine) { this.fine = fine; for (const c of this.chunks) this.show(c); }
    const key = season.name + Math.round(season.blend * 4) + ':' + Math.round(flowers * 8);
    if (key === this.key && w.tick - this.tick < 25 && w.tick >= this.tick) return;
    const all = key !== this.key;
    this.key = key; this.tick = w.tick;
    const taken = this.occupancy();
    for (const c of this.chunks) {
      const sig = this.signature(c, taken);
      if (!all && sig === c.sig) continue;
      c.sig = sig;
      this.build(c, taken, season, flowers);
    }
  }

  show(c) { for (const [name, m] of Object.entries(c.meshes)) m.visible = this.fine || !KINDS[name][3]; }

  build(c, taken, season, flowers) {
    const w = this.w, lists = {}, soft = [];
    for (const k in KINDS) lists[k] = [];
    const put = (kind, x, y, z, sx, sy, sz, col, ry, rz) => lists[kind].push([x, y, z, sx, sy, sz, col, ry || 0, rz || 0]);
    const terrain = (x, y) => (x < 0 || y < 0 || x >= w.W || y >= w.H ? -1 : w.terrain[y * w.W + x]);
    const level = (x, y) => LEVEL[terrain(x, y)];
    const flooded = (x, y) => w.flood && LW.floodAt(w, x, y) === 'flooded';
    /** a spot inside the tile, held back from any side where the ground steps up or down */
    const spot = (x, y, k) => {
      const h = level(x, y), edge = (nx, ny) => (terrain(nx, ny) >= 0 && level(nx, ny) !== h ? 0.3 : 0.02);
      const x0 = x + edge(x - 1, y), x1 = x + 1 - edge(x + 1, y), y0 = y + edge(x, y - 1), y1 = y + 1 - edge(x, y + 1);
      return [x0 + this.r(x, y, k) * (x1 - x0), y0 + this.r(x, y, k + 1) * (y1 - y0), h];
    };
    const grassTone = (x, y, k) => GRASS[season.name][Math.floor(this.r(x, y, k) * 4)];
    const flower = (px, pz, py, height, col, turn) => {
      put('stem', px, py, pz, height * 0.9, height, height * 0.9, '#4a7a34', turn);
      put('bloom', px, py + height, pz, 0.07, 0.07, 0.07, col, turn);
    };
    const gravel = (px, pz, py, x, y, k, n, spread) => {
      for (let i = 0; i < n; i++) {
        const a = this.r(x, y, k + i) * 6.28, d = this.r(x, y, k + 20 + i) * spread, s = 0.035 + this.r(x, y, k + 40 + i) * 0.055;
        const tone = ['#a59d8e', '#8b857a', '#bdb4a2', '#776f62', '#9c8a72'][Math.floor(this.r(x, y, k + 60 + i) * 5)];
        put('pebble', px + Math.cos(a) * d, py + s * 0.18, pz + Math.sin(a) * d, s, s * 0.6, s * 0.85, tone, a);
      }
    };

    for (let y = c.y; y < Math.min(w.H, c.y + CH); y++) for (let x = c.x; x < Math.min(w.W, c.x + CH); x++) {
      const i = y * w.W + x, t = w.terrain[i], on = taken[i], worn = w.wear[i], road = w.roads && w.roads[i];
      if (t === T.DEEP || t === T.SHALLOW || flooded(x, y) || on === 1) continue;
      const py = LEVEL[t];
      if (road) { for (let k = 0; k < 2; k++) { const [px, pz] = spot(x, y, 500 + k * 2); gravel(px, pz, py, x, y, 510 + k * 100, 3, 0.16); } continue; }
      // trodden ground is scattered with grit
      if (worn > 0.15 && this.r(x, y, 7) < 0.5) { const [px, pz] = spot(x, y, 520); gravel(px, pz, py, x, y, 530, 2 + Math.floor(this.r(x, y, 8) * 3), 0.3); }
      const bare = worn > 0.45 ? 0 : worn > 0.15 ? 0.3 : 1;

      if (t === T.GRASS || t === T.FOREST) {
        const thick = this.drift(x, y, 5, 11), forest = t === T.FOREST;
        if (storybook && !on && bare === 1) {
          // A broken fringe on the free side of a path, foundation or bank.
          for (let side = 0; side < 4; side++) {
            const dx = [1,0,-1,0][side], dz = [0,1,0,-1][side];
            const j = i + dx + w.W*dz, neighbour = terrain(x+dx,y+dz);
            if (neighbour < 0) continue;
            const bank = neighbour <= T.SHALLOW || neighbour === T.SAND;
            if (!bank && taken[j] !== 1 && !w.roads?.[j] && w.wear[j] <= .45) continue;
            const seed = 830 + side*24;
            if (this.r(x,y,seed) < .39) continue;
            const offset = .57*(this.r(x,y,seed+1)-.5);
            for (let k=0; k<3; k++) {
              const along = offset+(k-1)*.113;
              const across = .23 + .12*this.r(x,y,seed+2+k);
              const size = (k===1 ? .18 : .105)*(.81+thick*.42);
              put('tuft',x+.5+dx*across-dz*along,py,y+.5+dz*across+dx*along,
                size,size*(bank ? 1.28 : .79),size,grassTone(x,y,seed+6+k),this.r(x,y,seed+10+k)*6.28);
            }
          }
        }
        const tufts = Math.floor((forest ? 0.7 + thick * 1.6 : 0.6 + thick * thick * 5.2) * bare * (on ? 0.35 : 1) + this.r(x, y, 20));
        for (let k = 0; k < tufts; k++) {
          let [px, pz] = spot(x, y, 30 + k * 2);
          if (storybook && k%3) {
            const [cx,cz] = spot(x,y,30 + (k-k%3)*2);
            px = .62*cx+.38*px;
            pz = .62*cz+.38*pz;
          }
          const tall = (0.1 + this.r(x, y, 50 + k) * 0.1) * (0.8 + thick * 0.5), wide = 0.14 + this.r(x, y, 60 + k) * 0.09;
          put('tuft', px, py, pz, wide, tall, wide, grassTone(x, y, 70 + k), this.r(x, y, 80 + k) * 6.28);
        }
        if (on) continue;
        // gravel patches and lone stones
        if (this.drift(x, y, 3.3, 12) > 0.72 && this.r(x, y, 90) < 0.55) { const [px, pz] = spot(x, y, 91); gravel(px, pz, py, x, y, 93, 3 + Math.floor(this.r(x, y, 94) * 5), 0.32); }
        if (this.r(x, y, 100) < (forest ? 0.05 : 0.028) && bare === 1) {
          const [px, pz] = spot(x, y, 101), s = 0.11 + this.r(x, y, 103) * 0.13, turn = this.r(x, y, 104) * 6.28;
          put('rock', px, py + s * 0.2, pz, s, s * 0.68, s * 0.85, ['#98928a', '#847e74', '#a8a294'][Math.floor(this.r(x, y, 105) * 3)], turn);
          if (this.r(x, y, 106) < 0.45) put('rock', px + Math.cos(turn) * s * 0.8, py + s * 0.08, pz + Math.sin(turn) * s * 0.8, s * 0.5, s * 0.34, s * 0.45, '#8d877d', turn + 1);
          if (forest) put('moss', px, py + s * 0.46, pz, s * 0.7, s * 0.2, s * 0.62, '#5f8a3c', turn);
          soft.push([px, py, pz, s * 1.5, s * 1.3, 0]);
        }
        // meadow flowers, singly and in the odd drift of one colour
        if (!forest && bare === 1 && flowers > 0.02) {
          const patch = this.drift(x, y, 4, 13);
          const n = patch > 0.6 ? 2 + Math.floor(this.r(x, y, 110) * 4) : this.r(x, y, 111) < 0.12 ? 1 : 0;
          const tone = PETALS[Math.floor(this.r(Math.floor(x / 4), Math.floor(y / 4), 112) * PETALS.length)];
          for (let k = 0; k < n; k++) {
            if (this.r(x, y, 113 + k) > flowers) continue;
            const [px, pz] = spot(x, y, 120 + k * 2);
            flower(px, pz, py, 0.1 + this.r(x, y, 140 + k) * 0.1, tone, this.r(x, y, 150 + k) * 6.28);
          }
        }
        const nearTree = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => taken[i + dx + dy * w.W] === 2);
        if (forest) {
          const n = Math.floor(1.2 + this.r(x, y, 160) * 3 + (season.name === 'autumn' ? 3 : 0));
          for (let k = 0; k < n; k++) {
            const [px, pz] = spot(x, y, 170 + k * 2);
            put('leaf', px, py + 0.008 + k * 0.001, pz, 0.09, 1, 0.09, LITTER[season.name][Math.floor(this.r(x, y, 190 + k) * 3)], this.r(x, y, 200 + k) * 6.28);
          }
        }
        // a few more fallen things than the game's own, mostly under trees
        if (bare === 1 && this.r(x, y, 210) < (nearTree ? 0.06 : forest ? 0.035 : 0.004)) {
          const [px, pz] = spot(x, y, 211), turn = this.r(x, y, 213) * 6.28;
          put('branch', px, py, pz, 0.8 + this.r(x, y, 214) * 0.5, 1, 1, '#ffffff', turn);
        }
        if (bare === 1 && this.r(x, y, 220) < (forest ? 0.018 : 0.0035)) {
          const [px, pz] = spot(x, y, 221), turn = this.r(x, y, 223) * 6.28, len = 0.45 + this.r(x, y, 224) * 0.3;
          put('log', px, py + 0.072, pz, len, 0.145, 0.145, '#ffffff', turn);
          put('moss', px + Math.cos(turn) * len * 0.12, py + 0.135, pz - Math.sin(turn) * len * 0.12, len * 0.42, 0.05, 0.1, '#5f9040', turn);
          soft.push([px, py, pz, len * 1.15, 0.24, turn]);
        }
      } else if (t === T.STONY) {
        const [px, pz] = spot(x, y, 300);
        gravel(px, pz, py, x, y, 302, 3 + Math.floor(this.r(x, y, 301) * 5), 0.45);
        if (!on && this.r(x, y, 310) < 0.22) {
          const [qx, qz] = spot(x, y, 311), s = 0.12 + this.r(x, y, 313) * 0.2, turn = this.r(x, y, 314) * 6.28;
          put('rock', qx, py + s * 0.2, qz, s, s * 0.7, s * 0.85, ['#9a958b', '#86817a', '#aca697'][Math.floor(this.r(x, y, 315) * 3)], turn);
          soft.push([qx, py, qz, s * 1.5, s * 1.3, 0]);
        }
        if (!on && this.r(x, y, 320) < 0.3) { const [qx, qz] = spot(x, y, 321); put('tuft', qx, py, qz, 0.1, 0.08, 0.1, '#8f9466', this.r(x, y, 323) * 6.28); }
      } else if (t === T.SAND) {
        if (this.r(x, y, 400) < 0.4) { const [px, pz] = spot(x, y, 401); gravel(px, pz, py, x, y, 403, 1 + Math.floor(this.r(x, y, 402) * 3), 0.3); }
        if (this.r(x, y, 410) < 0.07) { const [px, pz] = spot(x, y, 411); put('pebble', px, py + 0.012, pz, 0.07, 0.025, 0.055, '#f6eddc', this.r(x, y, 413) * 6.28); }
        // reeds by the water, where the game has them
        if (!on && w.waterDist[i] <= 2 && this.r(x, y, 420) > 0.62) {
          const n = 2 + Math.floor(this.r(x, y, 421) * 3);
          for (let k = 0; k < n; k++) {
            const [px, pz] = spot(x, y, 430 + k * 2), s = 0.24 + this.r(x, y, 440 + k) * 0.18;
            put('reed', px, py, pz, s * 0.7, s, s * 0.7, this.r(x, y, 450 + k) > 0.5 ? '#7c9a4a' : '#a39a58', this.r(x, y, 460 + k) * 6.28);
          }
        }
      }
    }

    // the game's own patches, mushrooms, fallen wood and moss for this square
    this.game.ensure(w);
    const G = 16;
    for (let cy = Math.floor(c.y / G); cy < Math.ceil(Math.min(w.H, c.y + CH) / G); cy++) for (let cx = Math.floor(c.x / G); cx < Math.ceil(Math.min(w.W, c.x + CH) / G); cx++) {
      const d = this.game.chunkAt(w, cx, cy);
      const free = (x, y) => { const i = Math.floor(y) * w.W + Math.floor(x); return taken[i] !== 1 && w.wear[i] <= 0.3 && !flooded(Math.floor(x), Math.floor(y)); };
      const ground = (x, y) => level(Math.floor(x), Math.floor(y));
      for (let i = 0; i < d.blooms.length; i += 6) {
        const x = d.blooms[i], y = d.blooms[i + 1];
        if (d.blooms[i + 5] > flowers || !free(x, y)) continue;
        flower(x, y, ground(x, y), d.blooms[i + 3] / 30, BLOOM[d.blooms[i + 4]], d.blooms[i + 2]);
      }
      for (let i = 0; i < d.caps.length; i += 4) {
        const x = d.caps[i], y = d.caps[i + 1], v = d.caps[i + 2] | 0;
        if (season.name === 'winter' || d.caps[i + 3] > (season.name === 'autumn' ? 1 : season.name === 'spring' ? 0.7 : 0.3) || !free(x, y)) continue;
        const h = 0.05 + d.caps[i + 3] * 0.035, py = ground(x, y);
        put('stalk', x, py, y, 0.022, h, 0.022, '#efe6d0');
        put('cap', x, py + h - 0.008, y, 0.078, 0.07, 0.078, CAPS[v % 4]);
      }
      for (let i = 0; i < d.wood.length; i += 4) {
        const x = d.wood[i], y = d.wood[i + 1], v = d.wood[i + 2] | 0, log = d.wood[i + 3] === 1;
        if (!free(x, y)) continue;
        const py = ground(x, y), turn = (v % 2 ? -1 : 1) * 0.5 + v * 0.3;
        if (log) { put('log', x, py + 0.09, y, 0.58, 0.18, 0.18, '#ffffff', turn); put('moss', x, py + 0.17, y, 0.28, 0.055, 0.12, '#60963e', turn); soft.push([x, py, y, 0.66, 0.3, turn]); }
        else put('branch', x, py, y, 1.05, 1.2, 1.2, '#ffffff', turn);
      }
      for (let i = 0; i < d.moss.length; i += 3) {
        const x = d.moss[i], y = d.moss[i + 1], r = d.moss[i + 2];
        // the game lays its moss half see-through; solid, it has to be smaller, and on bare rock it reads as a lily pad
        if (!flooded(Math.floor(x), Math.floor(y)) && w.terrain[Math.floor(y) * w.W + Math.floor(x)] !== T.STONY) put('moss', x + 0.12, ground(x, y) + 0.004, y + 0.12, 0.4 * r, 0.03, 0.34 * r, '#5c7c40');
      }
    }

    // into batches
    const G3 = geometries(), M = mats();
    for (const m of Object.values(c.meshes)) { this.group.remove(m); m.dispose(); }
    c.meshes = {}; c.count = 0;
    for (const [name, [shape, material, cast]] of Object.entries(KINDS)) {
      const list = lists[name];
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(G3[shape], M[material], list.length);
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        dummy.position.set(it[0], it[1], it[2]); dummy.scale.set(it[3], it[4], it[5]); dummy.rotation.set(0, it[7], it[8]); dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, colour.set(it[6]));
      }
      m.castShadow = cast; m.receiveShadow = true;
      m.computeBoundingSphere();
      this.group.add(m); c.meshes[name] = m; c.count += list.length;
    }
    this.contacts.set('d' + c.x + ',' + c.y, soft);
    this.show(c);
  }

  info() { return { pieces: this.chunks.reduce((n, c) => n + c.count, 0) }; }
}

const BLOOM = [];
for (const theme of THEME) for (const c of theme) if (!BLOOM.includes(c)) BLOOM.push(c);
