// Everything the land grows or holds, cut from a few stocks and drawn in batches.
import * as THREE from 'three';
import { modelPart } from './models.js';
import { G } from './kit.js';
import { hash2, clamp } from './util.js';

const dummy = new THREE.Object3D(), colour = new THREE.Color();
class Stock {
  constructor(geometry, parent, material, cast) {
    this.geometry = geometry; this.parent = parent; this.material = material; this.cast = cast;
    this.items = []; this.mesh = null; this.cap = 0;
  }
  begin() { this.items.length = 0; }
  add(x, y, z, sx, sy, sz, c, ry, rz) { this.items.push([x, y, z, sx, sy, sz, c, ry || 0, rz || 0]); }
  end() {
    const n = this.items.length;
    if (n > this.cap) {
      if (this.mesh) { this.parent.remove(this.mesh); this.mesh.dispose(); }
      this.cap = Math.ceil(n * 1.3) + 8;
      this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.cap);
      this.mesh.castShadow = this.cast; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
      this.parent.add(this.mesh);
    }
    if (!this.mesh) return;
    for (let i = 0; i < n; i++) {
      const it = this.items[i];
      dummy.position.set(it[0], it[1], it[2]); dummy.scale.set(it[3], it[4], it[5]); dummy.rotation.set(0, it[7], it[8]); dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix); this.mesh.setColorAt(i, colour.set(it[6]));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

const LEAF = {
  spring: ['#7fb04e', '#8cbb58', '#6da247'], summer: ['#5f8f3f', '#6c9a44', '#4f8039'],
  autumn: ['#d08a2e', '#b9582b', '#c9a23a'], winter: ['#8f8472', '#857a69', '#99907f'],
};
const PINE = { spring: '#3f6b46', summer: '#38623f', autumn: '#3d5f3e', winter: '#7d958a' };

export class Nature {
  /** ghost: tracing-paper material for things a person only remembers */
  constructor(parent, ghost) {
    this.ghost = ghost;
    this.group = new THREE.Group(); parent.add(this.group);
    const m = new THREE.MeshStandardMaterial(ghost
      ? { color: '#ffffff', roughness: 1, transparent: true, opacity: 0.42, depthWrite: false, flatShading: true }
      : { color: '#ffffff', roughness: 0.86, flatShading: true });
    const s = (g, cast = true) => new Stock(g, this.group, m, cast && !ghost);
    this.s = {
      trunk: s(G.cyl()), pine: s(G.cone()), crown: s(G.leaf()), bush: s(G.leaf()), berry: s(G.ball(), false), stalk: s(G.cone(), false),
      rock: s(G.rock()), disc: s(G.disc(), false), ring: s(G.ring(), false), fish: s(G.ball(), false), stump: s(G.cyl()),
    };
  }
  /** list: [{id,type,x,y,amount,max,growth,variant,told}] in tile coordinates; ground(x,y) gives the surface height */
  draw(list, stumps, season, ground, level) {
    const s = this.s;
    for (const k in s) s[k].begin();
    for (const o of list) {
      const id = o.id | 0, jx = (hash2(id, 1) - 0.5) * 0.36, jz = (hash2(id, 2) - 0.5) * 0.36;
      const x = o.x + 0.5 + jx, z = o.y + 0.5 + jz, y = ground(o.x + 0.5, o.y + 0.5), r = hash2(id, 3), turn = r * 6.28;
      const full = o.max > 0 ? clamp(o.amount / o.max, 0, 1) : 1, tint = o.told ? '#9a86c9' : null;
      const c = (v) => tint || v;
      const variant = Math.floor(hash2(id, 7) * 3) % 3;
      const pine = (o.variant | 0) % 3 === 0;
      const kind = o.type === 'tree' ? (pine ? 'pine' : 'oak') + variant :
        o.type === 'berry_bush' ? 'bush' + variant : o.type;
      const body = !this.ghost && modelPart(kind, level, 'body');
      const stock = (name, mesh) => s[kind + level + name] ??=
        new Stock(mesh.geometry, this.group, mesh.material, name !== 'fruit');
      const fruit = () => body ? stock('fruit', modelPart(kind, level, 'fruit')) : s.berry;
      const plant = (scale, leaves, thin = 1) => {
        stock('body', body).add(x, y, z, scale, scale, scale, c('#ffffff'), turn);
        if (!leaves) return;
        const next = { spring: 'summer', summer: 'autumn', autumn: 'winter', winter: 'spring' }[season.name];
        const col = (name) => leaves === PINE ? PINE[name] : LEAF[name][id % 3];
        const hue = colour.set(col(season.name)).lerp(new THREE.Color(col(next)), season.blend).getHex();
        const width = scale * thin;
        stock('leaves', modelPart(kind, level, 'leaves')).add(x, y, z, width, scale, width, c(hue), turn);
      };
      switch (o.type) {
        case 'tree': {
          if (o.amount <= 0 && (o.growth === undefined || o.growth >= 1)) { s.stump.add(x, y + 0.04, z, 0.2, 0.08, 0.2, c('#8a6440')); break; }
          const g = 0.35 + 0.65 * clamp(o.growth === undefined ? 1 : o.growth, 0, 1), k = g * (0.85 + r * 0.35);
          if (body) {
            const winter = season.name === 'winter' ? 1 - season.blend : season.name === 'autumn' ? season.blend : 0;
            plant(k, pine ? PINE : LEAF, (.84 + .16 * full) * (pine ? 1 : 1 - .38 * winter));
            break;
          }
          s.trunk.add(x, y + 0.17 * k, z, 0.11 * k, 0.34 * k, 0.11 * k, c('#7a5636'));
          if ((o.variant | 0) % 3 === 0) {
            s.pine.add(x, y + 0.52 * k, z, 0.66 * k, 0.6 * k, 0.66 * k, c(PINE[season.name]), turn);
            s.pine.add(x, y + 0.82 * k, z, 0.46 * k, 0.48 * k, 0.46 * k, c(PINE[season.name]), turn + 1);
          } else {
            const thin = season.name === 'winter' ? 0.62 : 1, w = (0.56 + 0.2 * full) * k * thin;
            s.crown.add(x, y + 0.56 * k, z, w, w * 0.92, w, c(LEAF[season.name][id % 3]), turn);
          }
          break;
        }
        case 'fruit_tree': {
          if (body) plant(.89, LEAF);
          else s.trunk.add(x, y + 0.15, z, 0.12, 0.3, 0.12, c('#7a5636'));
          if (!body) s.crown.add(x, y + 0.52, z, 0.7, 0.55, 0.7, c(season.name === 'winter' ? '#8f8472' : '#6f9d47'), turn);
          for (let i = 0; i < Math.round(full * 7); i++) { const a = i * 0.9 + turn; fruit().add(x + Math.cos(a) * 0.3, y + 0.44 + hash2(id, i) * 0.26, z + Math.sin(a) * 0.3, 0.1, 0.1, 0.1, c('#e2872b')); }
          break;
        }
        case 'berry_bush': {
          const size = body ? .9 + r * .2 : 1;
          if (body) plant(size, LEAF);
          else s.bush.add(x, y + 0.14, z, 0.56, 0.36, 0.56, c(season.name === 'winter' ? '#877f6b' : '#57833f'), turn);
          for (let i = 0; i < Math.round(full * 9); i++) { const a = i * 2.4 + turn, d = size * (0.12 + hash2(id, i + 9) * 0.13); fruit().add(x + Math.cos(a) * d, y + size * (0.27 + hash2(id, i) * 0.07), z + Math.sin(a) * d, 0.085, 0.085, 0.085, c('#a8324a')); }
          break;
        }
        case 'wild_grain': case 'hay_meadow': {
          const grain = o.type === 'wild_grain', n = grain ? 11 : 8, h = 0.12 + full * (grain ? 0.3 : 0.14);
          for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.08 + (i % 4) * 0.08; s.stalk.add(x + Math.cos(a) * d, y + h / 2, z + Math.sin(a) * d, 0.08, h, 0.08, c(grain ? '#d9b04c' : '#c3c275'), 0, (hash2(id, i) - 0.5) * 0.35); }
          break;
        }
        case 'rock': {
          const k = 0.3 + full * 0.28;
          if (body) { plant(k / .58); break; }
          s.rock.add(x, y + k * 0.28, z, k, k * 0.7, k * 0.9, c('#9a948a'), turn);
          if (full > 0.5) s.rock.add(x + 0.22, y + 0.07, z + 0.12, 0.2, 0.15, 0.2, c('#8d877d'), turn + 2);
          break;
        }
        case 'outcrop': case 'ore_vein': {
          const k = 0.55 + full * 0.35, ore = o.type === 'ore_vein';
          if (body) { plant(k / .9); break; }
          s.rock.add(x, y + k * 0.3, z, k, k * 0.85, k * 0.8, c(ore ? '#5c5560' : '#8b857b'), turn);
          s.rock.add(x - 0.28, y + 0.14, z + 0.18, 0.36, 0.34, 0.34, c(ore ? '#6a626c' : '#999388'), turn + 1);
          if (ore) for (let i = 0; i < 5; i++) s.berry.add(x + (hash2(id, i) - 0.5) * 0.6, y + 0.2 + hash2(id, i + 3) * 0.35, z + (hash2(id, i + 7) - 0.5) * 0.6, 0.08, 0.08, 0.08, c('#c9772f'));
          break;
        }
        case 'clay_pit': {
          s.disc.add(x, y + 0.012, z, 0.95, 1, 0.95, c('#b4653f'));
          for (let i = 0; i < 2 + Math.round(full * 4); i++) s.rock.add(x + (hash2(id, i) - 0.5) * 0.5, y + 0.05, z + (hash2(id, i + 5) - 0.5) * 0.5, 0.18, 0.1, 0.18, c('#c8774c'), i);
          break;
        }
        case 'fish_spot': {
          const wy = -0.085;
          s.ring.add(o.x + 0.5, wy, o.y + 0.5, 0.55, 1, 0.55, c('#d8eef7'));
          for (let i = 0; i < Math.round(full * 3); i++) { const a = i * 2.1 + turn; s.fish.add(o.x + 0.5 + Math.cos(a) * 0.2, wy, o.y + 0.5 + Math.sin(a) * 0.2, 0.22, 0.05, 0.08, c('#cfd8d8'), -a - 1.57); }
          break;
        }
        default: s.rock.add(x, y + 0.1, z, 0.25, 0.2, 0.25, c('#998877'));
      }
    }
    for (const t of stumps) s.stump.add(t.x + 0.5, ground(t.x + 0.5, t.y + 0.5) + 0.04, t.y + 0.5, 0.18, 0.08, 0.18, '#8a6440');
    for (const k in s) s[k].end();
  }
}
