// The land as a cut-card contour model: each height of ground is one sheet, cut along its outline and stacked.
import { storybook } from './models.js';
import * as THREE from 'three';
import { GAME } from '../game_api';
import { mat } from './kit.js';
import { clamp, hash2 } from './util.js';
import { addGrain } from './surface.js';
const LW = GAME, T = LW.T;

/** the height of the model's surface by terrain kind: deep bed, shallow shelf, sand, grass, forest, stony */
export const LEVEL = [-0.62, -0.34, 0.0, 0.16, 0.16, 0.46];
export function heightAt(w, x, y) {
  const tx = clamp(Math.floor(x), 0, w.W - 1), ty = clamp(Math.floor(y), 0, w.H - 1);
  return LEVEL[w.terrain[ty * w.W + tx]];
}
/** height for something that moves: blended across tile edges so a walker steps up a layer rather than jumping */
export function smoothHeight(w, x, y) {
  const fx = x - 0.5, fy = y - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
  const h = (i, j) => Math.max(heightAt(w, i + 0.5, j + 0.5), -0.34);
  return (h(x0, y0) * (1 - u) + h(x0 + 1, y0) * u) * (1 - v) + (h(x0, y0 + 1) * (1 - u) + h(x0 + 1, y0 + 1) * u) * v;
}

// ── outlines ──
/** closed outlines of the cells where inside(x, y) holds, by marching squares over tile centres, then rounded */
export function outlines(W, H, inside, rounds = 2) {
  const val = (i, j) => (i >= 0 && j >= 0 && i < W && j < H && inside(i, j) ? 1 : 0);
  const next = new Map(); // edge midpoint -> next edge midpoint, inside kept on the left
  const key = (x, y) => x * 2 + ',' + y * 2;
  const pts = new Map();
  const seg = (ax, ay, bx, by) => { const a = key(ax, ay); pts.set(a, [ax, ay]); pts.set(key(bx, by), [bx, by]); next.set(a, key(bx, by)); };
  for (let j = -1; j < H; j++) for (let i = -1; i < W; i++) {
    const a = val(i, j), b = val(i + 1, j), c = val(i + 1, j + 1), d = val(i, j + 1);
    const code = a | (b << 1) | (c << 2) | (d << 3);
    if (code === 0 || code === 15) continue;
    const x = i + 0.5, y = j + 0.5;
    const N = [x + 0.5, y], E = [x + 1, y + 0.5], So = [x + 0.5, y + 1], We = [x, y + 0.5];
    const s = (p, q) => seg(p[0], p[1], q[0], q[1]);
    switch (code) {
      case 1: s(N, We); break; case 2: s(E, N); break; case 3: s(E, We); break; case 4: s(So, E); break;
      case 5: s(N, We); s(So, E); break; case 6: s(So, N); break; case 7: s(So, We); break; case 8: s(We, So); break;
      case 9: s(N, So); break; case 10: s(E, N); s(We, So); break; case 11: s(E, So); break; case 12: s(We, E); break;
      case 13: s(N, E); break; case 14: s(We, N); break;
    }
  }
  const loops = [], used = new Set();
  for (const start of next.keys()) {
    if (used.has(start)) continue;
    let k = start; const loop = [];
    while (k !== undefined && !used.has(k)) { used.add(k); loop.push(pts.get(k)); k = next.get(k); }
    if (loop.length > 2) loops.push(loop);
  }
  return loops.map((l) => chaikin(l, rounds));
}
function chaikin(loop, n) {
  let p = loop;
  for (let r = 0; r < n; r++) {
    const q = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    p = q;
  }
  return p;
}
const area = (l) => { let s = 0; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const within = (pt, l) => {
  let hit = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const a = l[i], b = l[j];
    if (a[1] > pt[1] !== b[1] > pt[1] && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};
/** nest outlines into THREE shapes with holes, in the x, -z plane (ready to rotate flat) */
export function shapesFrom(loops) {
  const items = loops.map((l) => ({ l, a: Math.abs(area(l)) })).sort((p, q) => q.a - p.a);
  const done = [], shapes = [];
  const v = (p) => new THREE.Vector2(p[0], -p[1]);
  for (const it of items) {
    let parent = null;
    for (let i = done.length - 1; i >= 0; i--) if (within(it.l[0], done[i].l)) { parent = done[i]; break; }
    it.depth = parent ? parent.depth + 1 : 0;
    if (it.depth % 2 === 0) { it.shape = new THREE.Shape(it.l.map(v)); shapes.push(it.shape); }
    else if (parent && parent.shape) parent.shape.holes.push(new THREE.Path(it.l.map(v)));
    done.push(it);
  }
  return shapes;
}
function sheet(shapes, bottom, top, topMat, sideMat, W, H) {
  const uv = (x, y) => new THREE.Vector2(x / W, 1 + y / H); // shape y is -world z
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth: top - bottom, bevelEnabled: false,
    UVGenerator: {
      generateTopUV: (geom, v, a, b, c) => [uv(v[a * 3], v[a * 3 + 1]), uv(v[b * 3], v[b * 3 + 1]), uv(v[c * 3], v[c * 3 + 1])],
      generateSideWallUV: () => [new THREE.Vector2(0, 0), new THREE.Vector2(1, 0), new THREE.Vector2(1, 1), new THREE.Vector2(0, 1)],
    },
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bottom, 0);
  const m = new THREE.Mesh(g, [topMat, sideMat]);
  m.receiveShadow = true; m.castShadow = true;
  return m;
}

// ── the painted surface ──
const PX = 16;
const MOTTLE = 2; // colour patches are laid at this many points a tile
const PAINT = [[62, 86, 92], [132, 160, 150], [218, 198, 152], [150, 170, 104], [122, 150, 90], [172, 163, 148]];
const BLANK = [206, 188, 152];
const SEASON = { spring: [142, 182, 96], summer: [160, 170, 94], autumn: [186, 146, 78], winter: [210, 214, 208] };
const AMOUNT = { spring: 0.35, summer: 0.25, autumn: 0.55, winter: 0.75 };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** smooth noise, 0..1 */
function patch(x, y, k) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const n = (a, b) => hash2(Math.imul(a, 73856093) ^ Math.imul(b, 19349663), k);
  return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - v) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * v;
}

export function seasonNow(w) {
  const s = LW.seasonAt(w.tick);
  return {
    name: s.name, blend: s.blend,
    colour: mixc(SEASON[s.name], SEASON[s.toward], s.blend),
    amount: AMOUNT[s.name] + (AMOUNT[s.toward] - AMOUNT[s.name]) * s.blend,
    winter: s.name === 'winter' ? 1 : s.name === 'autumn' ? s.blend : s.name === 'spring' ? 0 : 0,
  };
}

export class Ground {
  constructor(world, renderer) {
    this.w = world;
    const { W, H } = world;
    this.group = new THREE.Group();
    this.canvas = document.createElement('canvas'); this.canvas.width = W * PX; this.canvas.height = H * PX;
    this.small = document.createElement('canvas'); this.small.width = W * MOTTLE; this.small.height = H * MOTTLE;
    this.veil = document.createElement('canvas'); this.veil.width = W; this.veil.height = H;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    this.top = new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.96, metalness: 0 });
    this.grainOf = addGrain(this.top, W, H, renderer);

    const terr = world.terrain, at = (i, j) => terr[j * W + i];
    const layers = [
      // [which tiles, bottom, top, edge colour]
      [(i, j) => at(i, j) !== T.DEEP, -0.62, -0.34, '#8c7a5c'],
      [(i, j) => at(i, j) >= T.SAND, -0.34, 0.0, '#b79a69'],
      [(i, j) => at(i, j) >= T.GRASS, 0.0, 0.16, '#9c7f52'],
      [(i, j) => at(i, j) === T.STONY, 0.16, 0.46, '#8f7a60'],
    ];
    this.land = new THREE.Group(); this.group.add(this.land);
    for (const [inside, bottom, top, edge] of layers) {
      const shapes = shapesFrom(outlines(W, H, inside));
      if (shapes.length) this.land.add(sheet(shapes, bottom, top, this.top, mat(edge), W, H));
    }
    this.lens = null; this.lensKey = '';
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, H), [mat('#8a6b46'), mat('#8a6b46'), this.top, mat('#8a6b46'), mat('#8a6b46'), mat('#8a6b46')]);
    bed.position.set(W / 2, -0.62 - 0.15, H / 2); bed.receiveShadow = true;
    // the bed's own top takes the map coordinates
    const uvs = bed.geometry.attributes.uv, pos = bed.geometry.attributes.position, nor = bed.geometry.attributes.normal;
    for (let i = 0; i < uvs.count; i++) if (nor.getY(i) > 0.5) uvs.setXY(i, (pos.getX(i) + W / 2) / W, 1 - (pos.getZ(i) + H / 2) / H);
    this.group.add(bed);

    this.buildTable();
    this.buildWater();
    this.paintedAt = -1e9; this.paintKey = '';
  }

  buildTable() {
    const { W, H } = this.w, wood = mat('#4a3022', { roughness: 0.6, flatShading: false }), rim = mat('#6b4630', { roughness: 0.55, flatShading: false });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 7, 1.2, H + 7), wood);
    slab.position.set(W / 2, -0.92 - 0.6, H / 2); slab.receiveShadow = true; this.group.add(slab);
    for (const [sx, sz, x, z] of [[W + 1.2, 0.5, W / 2, -0.3], [W + 1.2, 0.5, W / 2, H + 0.3], [0.5, H + 1.2, -0.3, H / 2], [0.5, H + 1.2, W + 0.3, H / 2]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.34, sz), rim);
      m.position.set(x, -0.75, z); m.receiveShadow = true; m.castShadow = true; this.group.add(m);
    }
    // the maker's plate at the front edge
    const c = document.createElement('canvas'); c.width = 768; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#b8975a'; g.fillRect(0, 0, 768, 96);
    g.strokeStyle = '#6d5227'; g.lineWidth = 3; g.strokeRect(8, 8, 752, 80);
    g.fillStyle = '#3b2a12'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '500 40px Newsreader, Georgia, serif';
    g.fillText('LIVING WORLD   ·   ' + String(this.w.seed).slice(0, 24) + '   ·   rules ' + LW.CURRENT_RULES_VERSION, 384, 50);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(24, 3), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.4, metalness: 0.35 }));
    plate.rotation.x = -Math.PI / 2; plate.position.set(W / 2, -0.91, H + 2.1); this.group.add(plate);
  }

  buildWater() {
    const { W, H } = this.w;
    this.waterMat = new THREE.MeshStandardMaterial({ color: '#3f86ad', transparent: true, opacity: 0.78, roughness: 0.12, metalness: 0.15 });
    if (storybook) {
      this.waterMat.color.set('#388c99');
      this.waterMat.roughness = .46;
      this.waterMat.metalness = 0;
      // Linear filtering rounds the edge between shelf and basin. Red marks full
      // water, green the deep bed that stays wet when the body recedes.
      const banks = new Uint8Array(W*H*4);
      for (let i=0; i<W*H; i++) {
        banks[4*i] = this.w.terrain[i] <= T.SHALLOW ? 255 : 0;
        banks[4*i+1] = this.w.terrain[i] === T.DEEP ? 255 : 0;
      }
      this.bankMap = new THREE.DataTexture(banks,W,H);
      this.bankMap.magFilter = this.bankMap.minFilter = THREE.LinearFilter;
      this.bankMap.needsUpdate = true;
      this.lensWater = this.waterMat.clone();
      this.ripple = { value: 0 };
      this.waterMat.onBeforeCompile = shader => {
        shader.uniforms.flow = this.ripple;
        shader.uniforms.banks = { value: this.bankMap };
        shader.uniforms.worldSize = { value: new THREE.Vector2(W,H) };
        shader.vertexShader = 'varying vec3 river;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nriver = (modelMatrix * vec4(transformed,1.)).xyz;');
        shader.fragmentShader = 'varying vec3 river; uniform float flow; uniform sampler2D banks; uniform vec2 worldSize;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          vec2 p = river.xz;
          vec2 depthMask = texture2D(banks,p/worldSize).rg;
          float lowWater = 1. - step(-.26,river.y);
          float edge = mix(depthMask.r,depthMask.g,lowWater);
          float shallow = 1. - smoothstep(.1,1.,depthMask.g);
          float wash = sin(p.x*2.7 + sin(p.y*3.2+flow)) * cos(p.y*1.7-flow);
          float ripple = p.y*33. + sin(p.x*6. + flow) + 2.*wash - flow*2.;
          float glint = smoothstep(.85,1.,cos(ripple)) * smoothstep(.08,.9,sin(p.x*8. + p.y*7. - flow));
          glint *= 1. - smoothstep(.6, 2.5, fwidth(ripple));
          diffuseColor.rgb *= 1. + wash * vec3(.32,.18,.065);
          float band = edge + .036*wash + .022*sin(flow*1.7+p.x*4.+p.y*5.);
          float foam = (1.-smoothstep(.018,.082,abs(band-.58))) +
                       .4*(1.-smoothstep(.012,.05,abs(band-.815)));
          vec3 shelf = vec3(.128,.432,.365);
          diffuseColor.rgb = mix(diffuseColor.rgb*vec3(.75,.84,1.07),shelf,
                                 shallow*(.84+.12*wash));
          float sky = smoothstep(.32,.98,sin(p.y*3.+sin(p.x*2.-flow)+wash));
          diffuseColor.rgb += vec3(.29,.34,.27)*glint + vec3(.043,.065,.092)*sky;
          diffuseColor.rgb += vec3(.39,.45,.32)*foam*(.43+.36*wash);
          diffuseColor.a -= .14*shallow;
        `);
      };
    }
    const wet = (w, i, j) => w.terrain[j * W + i] <= T.SHALLOW;
    const bodies = this.w.waterBodies && this.w.waterBodies.length
      ? this.w.waterBodies
      : [{ tiles: [...this.w.terrain.keys()].filter((i) => this.w.terrain[i] <= T.SHALLOW), amount: 1, capacity: 1 }];
    this.water = bodies.map((body) => {
      const set = new Set(body.tiles);
      const deep = (i, j) => set.has(j * W + i) && this.w.terrain[j * W + i] === T.DEEP;
      const flat = (inside, y) => {
        const shapes = shapesFrom(outlines(W, H, inside));
        if (!shapes.length) return null;
        const g = new THREE.ShapeGeometry(shapes); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
        const m = new THREE.Mesh(g, this.waterMat); m.receiveShadow = true; this.group.add(m); return m;
      };
      // full water covers the shelf; low water has drawn back into the deeps
      return { body, full: flat((i, j) => set.has(j * W + i) && wet(this.w, i, j), -0.1), low: flat(deep, -0.42) };
    });
    this.floodMat = new THREE.MeshStandardMaterial({ color: '#4d97bd', transparent: true, opacity: 0.62, roughness: 0.1, metalness: 0.1, depthWrite: false });
    this.flood = null; this.floodKey = '';
  }

  /**
   * With a knower, the card contours give way to a surface built only from tiles they have explored, so the
   * shape of ground, water and rock they have never seen cannot be read off the model.
   */
  setLens(knower, sensed) {
    const w = this.w, { W, H } = w;
    this.land.visible = !knower;
    if (!knower) { if (this.lens) { this.group.remove(this.lens); this.lens.traverse((o) => o.geometry && o.geometry.dispose()); this.lens = null; this.lensKey = ''; } return; }
    const ex = knower.explored;
    let seen = 0; for (let i = 0; i < ex.length; i++) seen += ex[i];
    // a water body is drawn at its real level only where it can be sensed now; elsewhere as remembered water
    const sign = new Map();
    for (const v of this.water) { const s = v.body.capacity && v.body.id !== undefined ? LW.waterSign(v.body) : 'wet'; for (const i of v.body.tiles) sign.set(i, s); }
    let near = '';
    if (sensed) for (const v of this.water) if (v.body.tiles.some((i) => sensed.tile(i % W, Math.floor(i / W)))) near += (v.body.id || 0) + (sign.get(v.body.tiles[0]) || '');
    const flooding = w.flood && w.tick < w.flood.activeUntil ? w.flood.since : 0;
    const key = knower.id + ':' + seen + ':' + (sensed ? sensed.key : '') + ':' + near + ':' + flooding;
    if (key === this.lensKey) return;
    this.lensKey = key;
    if (this.lens) { this.group.remove(this.lens); this.lens.traverse((o) => o.geometry && o.geometry.dispose()); }
    const levelAt = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? -0.62 : ex[j * W + i] ? LEVEL[w.terrain[j * W + i]] : 0.16);
    const top = { p: [], u: [], n: [] }, side = { p: [], n: [] }, wet = { p: [], n: [] };
    const quad = (o, a, b, c, d, n) => { for (const v of [a, b, c, a, c, d]) { o.p.push(v[0], v[1], v[2]); o.n.push(n[0], n[1], n[2]); if (o.u) o.u.push(v[0] / W, 1 - v[2] / H); } };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const y = levelAt(i, j), k = j * W + i;
      quad(top, [i, y, j], [i, y, j + 1], [i + 1, y, j + 1], [i + 1, y, j], [0, 1, 0]);
      const wall = (ni, nj, a, b, n) => { const low = levelAt(ni, nj); if (low < y - 0.001) quad(side, [a[0], y, a[1]], [a[0], low, a[1]], [b[0], low, b[1]], [b[0], y, b[1]], n); };
      wall(i - 1, j, [i, j], [i, j + 1], [-1, 0, 0]); wall(i + 1, j, [i + 1, j + 1], [i + 1, j], [1, 0, 0]);
      wall(i, j - 1, [i + 1, j], [i, j], [0, 0, -1]); wall(i, j + 1, [i, j + 1], [i + 1, j + 1], [0, 0, 1]);
      if (!ex[k]) continue;
      const now = sensed && sensed.tile(i, j);
      let level = null;
      if (w.terrain[k] <= T.SHALLOW) {
        const s = now ? sign.get(k) || 'wet' : 'wet';
        level = s === 'wet' ? -0.1 : s === 'low' && w.terrain[k] === T.DEEP ? -0.42 : null;
      } else if (now && LW.floodAt(w, i, j) === 'flooded') level = y + 0.07;
      if (level !== null) quad(wet, [i, level, j], [i, level, j + 1], [i + 1, level, j + 1], [i + 1, level, j], [0, 1, 0]);
    }
    const mesh = (o, material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
      if (o.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
      const m = new THREE.Mesh(g, material); m.receiveShadow = true; return m;
    };
    this.lens = new THREE.Group();
    this.lens.add(mesh(top, this.top), mesh(side, mat('#b29a72')), mesh(wet, this.lensWater || this.waterMat));
    this.group.add(this.lens);
  }

  updateWater(time, still, hidden) {
    if (this.ripple) this.ripple.value = still ? 0 : time * .74;
    if (hidden) {
      for (const v of this.water) { if (v.full) v.full.visible = false; if (v.low) v.low.visible = false; }
      this.dropFlood(); this.floodKey = '';
      return;
    }
    for (const v of this.water) {
      const sign = v.body.capacity && v.body.id !== undefined ? LW.waterSign(v.body) : 'wet';
      const lift = still ? 0 : Math.sin(time * 1.3 + (v.body.id || 0)) * 0.008;
      if (v.full) { v.full.visible = sign === 'wet'; v.full.position.y = lift; }
      if (v.low) { v.low.visible = sign === 'low'; v.low.position.y = lift; }
    }
    const f = this.w.flood;
    const key = f && this.w.tick < f.activeUntil ? 'f' + f.since : '';
    if (key === this.floodKey) return;
    this.floodKey = key;
    this.dropFlood();
    if (!key) return;
    // the flooded tiles, joined into pools at each ground level
    const { W, H } = this.w, tiles = f.tiles.filter((i) => LW.floodAt(this.w, i % W, Math.floor(i / W)) === 'flooded');
    if (!tiles.length) return;
    const byLevel = new Map();
    for (const i of tiles) { const y = LEVEL[this.w.terrain[i]]; if (!byLevel.has(y)) byLevel.set(y, new Set()); byLevel.get(y).add(i); }
    this.flood = new THREE.Group();
    for (const [y, set] of byLevel) {
      const shapes = shapesFrom(outlines(W, H, (i, j) => set.has(j * W + i)));
      if (!shapes.length) continue;
      const g = new THREE.ShapeGeometry(shapes); g.rotateX(-Math.PI / 2); g.translate(0, y + 0.06, 0);
      this.flood.add(new THREE.Mesh(g, this.floodMat));
    }
    this.group.add(this.flood);
  }

  dropFlood() {
    if (!this.flood) return;
    this.group.remove(this.flood); this.flood.children.forEach((m) => m.geometry.dispose()); this.flood = null;
  }

  /** repaint the surface when the ground has changed. knower is the person whose knowledge the model is showing, or null. */
  paint(knower, sensed) {
    const w = this.w, season = seasonNow(w);
    const key = (knower ? knower.id + ':' + (sensed ? sensed.key : '') : 'all') + ':' + season.name + ':' + Math.round(season.blend * 4) + ':' + (w.flood ? w.flood.since + (w.tick < w.flood.activeUntil ? 'a' : 'r') : '');
    if (key === this.paintKey && w.tick - this.paintedAt < 80 && w.tick >= this.paintedAt) return;
    this.paintKey = key; this.paintedAt = w.tick;
    const { W, H } = w, sc = this.small.getContext('2d'), img = sc.createImageData(W * MOTTLE, H * MOTTLE);
    const base = [], kind = this.grainOf.data, flooded = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const t = w.terrain[i];
      let c = PAINT[t];
      if (t === T.GRASS || t === T.FOREST) c = mixc(c, season.colour, season.amount);
      else if (season.winter && t >= T.SAND) c = mixc(c, SEASON.winter, season.winter * 0.6);
      const f = LW.floodAt(w, i % W, Math.floor(i / W));
      if (f === 'recovering') c = mixc(c, [110, 90, 66], 0.55);
      base.push(c);
      // which grain lies here: red blades, green stones, blue ripples, alpha leaves
      let k = t === T.GRASS ? [1, 0, 0, 0] : t === T.FOREST ? [0.3, 0, 0, 0.7] : t === T.SAND ? [0, 0, 1, 0] : t === T.STONY ? [0, 1, 0, 0] : [0, 0.25, 0.6, 0];
      if (t >= T.SAND) {
        const worn = clamp((w.wear[i] - 0.1) * 1.1, 0, 0.85), grit = w.roads && w.roads[i] ? 0.8 : worn;
        k = [k[0] * (1 - grit), Math.max(k[1], grit * 0.8), k[2], k[3] * (1 - grit)];
      }
      if (knower && !knower.explored[i]) k = [0, 0, 0, 0];
      for (let j = 0; j < 4; j++) kind[i * 4 + j] = Math.round(k[j] * 255);
    }
    this.grainOf.kinds.needsUpdate = true;
    for (let y = 0; y < H * MOTTLE; y++) for (let x = 0; x < W * MOTTLE; x++) {
      const tx = Math.floor(x / MOTTLE), ty = Math.floor(y / MOTTLE), i = ty * W + tx, t = w.terrain[i];
      const u = x / MOTTLE, v = y / MOTTLE;
      // drifts of richer and drier ground a few tiles wide, smaller clumps within them
      const wide = patch(u / 6, v / 6, 31) - 0.5, near = patch(u / 1.7, v / 1.7, 32) - 0.5, dry = Math.max(0, patch(u / 9, v / 9, 33) - 0.6) * 2.2;
      const deal = t === T.GRASS ? 1 : t === T.FOREST ? 0.8 : t === T.STONY ? 0.7 : 0.3;
      const c = base[i], n = (hash2(x * 7 + y * 131, 5) - 0.5) * 12, o = (y * W * MOTTLE + x) * 4;
      const parched = t === T.GRASS ? dry * (1 - season.winter) : 0;
      img.data[o] = c[0] + (wide * 34 + near * 26) * deal + parched * 46 + n;
      img.data[o + 1] = c[1] + (wide * 24 + near * 28) * deal + parched * 16 + n;
      img.data[o + 2] = c[2] + (wide * 4 + near * 12) * deal - parched * 6 + n * 0.7;
      img.data[o + 3] = 255;
    }
    sc.putImageData(img, 0, 0);
    const g = this.canvas.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(this.small, 0, 0, W * PX, H * PX);
    // worn ground and roads are the simulation's own wear and road fields
    g.lineCap = 'round';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, worn = w.wear[i];
      if (worn > 0.1) {
        g.fillStyle = 'rgba(171,134,88,' + clamp((worn - 0.1) * 0.85, 0, 0.7).toFixed(2) + ')';
        g.beginPath(); g.arc((x + 0.5) * PX, (y + 0.5) * PX, PX * (0.38 + worn * 0.3), 0, Math.PI * 2); g.fill();
      }
    }
    if (w.roads) {
      const road = (x, y) => x >= 0 && y >= 0 && x < W && y < H && w.roads[y * W + x];
      g.strokeStyle = '#c9b08a'; g.lineWidth = PX * 0.62; g.beginPath();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!road(x, y)) continue;
        const cx = (x + 0.5) * PX, cy = (y + 0.5) * PX;
        let joined = false;
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (road(x + dx, y + dy)) { g.moveTo(cx, cy); g.lineTo(cx + dx * PX, cy + dy * PX); joined = true; }
        if (!joined) { g.moveTo(cx, cy); g.lineTo(cx + 0.1, cy); }
      }
      g.stroke();
    }
    if (knower) {
      // ground this person has not explored is left as blank board
      const vc = this.veil.getContext('2d'), v = vc.createImageData(W, H), ex = knower.explored;
      for (let i = 0; i < W * H; i++) {
        const known = ex[i] ? 1 : 0, now = sensed && sensed.tile(i % W, Math.floor(i / W));
        const c = known ? [70, 62, 52] : BLANK;
        v.data[i * 4] = c[0]; v.data[i * 4 + 1] = c[1]; v.data[i * 4 + 2] = c[2];
        v.data[i * 4 + 3] = known ? (now ? 0 : 66) : 255;
      }
      vc.putImageData(v, 0, 0);
      g.drawImage(this.veil, 0, 0, W * PX, H * PX);
      g.strokeStyle = 'rgba(120,100,70,0.16)'; g.lineWidth = 1; g.beginPath();
      for (let x = 0; x <= W; x += 4) for (let y = 0; y < H; y += 4) if (!ex[y * W + Math.min(x, W - 1)]) { g.moveTo(x * PX, y * PX); g.lineTo(x * PX, (y + 4) * PX); }
      g.stroke();
    }
    this.texture.needsUpdate = true;
  }
}
