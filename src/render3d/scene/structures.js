// Buildings, sites, fields, goods, graves and carts as small timber-and-card models.
// A building's front faces +z inside its group; the group is turned so the front faces its door tile.
import * as THREE from 'three';
import { placeModel } from './models.js';
import { GAME } from '../game_api';
import { G, mat, part, box } from './kit.js';
import { hash2, clamp, hhColour } from './util.js';
const LW = GAME, C = LW.C;

export function itemColour(k) {
  if (/wood|plank|handle|offcut|cutting|hay|fibre/.test(k)) return '#a9784a';
  if (/stone|ore|iron|charcoal/.test(k)) return '#8f8b84';
  if (/brick|clay|hide|leather|pork|meat|bacon|fat/.test(k)) return '#b5644a';
  if (/water|beer|milk|jar/.test(k)) return '#5f93b5';
  if (/berries|fruit|bread|grain|flour|seeds|cheese|egg|fish|stock_feed/.test(k)) return '#d69a3c';
  return '#c9b893';
}

const roofPart = (c, w, h, d, y) => part(G.gable(), mat(c), w, h, d, 0, y, 0);
/** four thin walls with a doorway, so a lifted roof shows the inside */
function walls(g, w, d, h, c, door, t = 0.09) {
  g.add(box(c, w, h, t, 0, h / 2, -d / 2 + t / 2));
  g.add(box(c, t, h, d - t * 2, -w / 2 + t / 2, h / 2, 0));
  g.add(box(c, t, h, d - t * 2, w / 2 - t / 2, h / 2, 0));
  const side = (w - door) / 2;
  g.add(box(c, side, h, t, -(door + side) / 2, h / 2, d / 2 - t / 2));
  g.add(box(c, side, h, t, (door + side) / 2, h / 2, d / 2 - t / 2));
  g.add(box(c, door, h * 0.2, t, 0, h * 0.9, d / 2 - t / 2));
  g.add(box('#6d5640', w - t * 2, 0.04, d - t * 2, 0, 0.02, 0));
}
function windows(g, w, d, h) {
  // unlit panes; lit ones share a warm material chosen at update time
  const panes = [];
  for (const [x, z, sx, sz] of [[-w * 0.28, d / 2, 0.16, 0.02], [w * 0.28, d / 2, 0.16, 0.02], [w / 2, 0, 0.02, 0.18], [-w / 2, 0, 0.02, 0.18]]) {
    const p = box('#3a2f28', sx, 0.16, sz, x, h * 0.55, z); p.castShadow = false; g.add(p); panes.push(p);
  }
  return panes;
}
const LIT = new THREE.MeshStandardMaterial({ color: '#ffd489', emissive: '#ffb347', emissiveIntensity: 1.5 });

function house(g, fw, fd, o) {
  const w = fw * 0.82, d = fd * 0.8;
  walls(g, w, d, o.h, o.wall, Math.min(0.42, w * 0.3));
  const roof = new THREE.Group();
  roof.add(roofPart(o.roof, w * 1.12, o.rh, d * 1.14, o.h));
  roof.add(box(o.trim, w * 1.16, 0.06, 0.09, 0, o.h + o.rh, 0));
  if (o.chimney) roof.add(box('#8a5a48', 0.16, 0.42, 0.16, w * 0.28, o.h + o.rh * 0.75, -d * 0.18));
  g.add(roof);
  g.userData.roof = roof; g.userData.roofY = o.h; g.userData.inner = [w - 0.3, d - 0.3];
  g.userData.panes = windows(g, w, d, o.h);
}
function shed(g, fw, fd, o) {
  const w = fw * 0.84, d = fd * 0.78;
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) g.add(box('#7c5a3a', 0.1, o.h, 0.1, x, o.h / 2, z));
  g.add(box('#8a6a48', w, o.h, 0.08, 0, o.h / 2, -d / 2));
  const roof = new THREE.Group(); roof.add(roofPart(o.roof, w * 1.1, o.rh, d * 1.12, o.h)); roof.add(box(o.trim, w * 1.14, 0.05, 0.08, 0, o.h + o.rh, 0)); g.add(roof);
  g.userData.roof = roof; g.userData.roofY = o.h; g.userData.inner = [w - 0.25, d - 0.25];
  g.add(box('#a48b66', w, 0.04, d, 0, 0.02, 0));
}
const log = (x, y, z, len, r, alongX) => { const m = part(G.cyl(), mat('#9a6d42'), r, len, r, x, y, z); m.rotation.set(alongX ? 0 : Math.PI / 2, 0, alongX ? Math.PI / 2 : 0); return m; };

const BUILD = {
  lean_to(g, fw, fd, trim) {
    // thatch running from two front posts down to the ground behind, open at the front
    g.add(box('#7c5a3a', 0.08, 0.62, 0.08, -0.36, 0.31, 0.3), box('#7c5a3a', 0.08, 0.62, 0.08, 0.36, 0.31, 0.3));
    g.add(box('#b89a68', 0.66, 0.05, 0.46, 0, 0.035, 0.04));
    const roof = new THREE.Group(), slab = box('#9d8a52', 0.86, 0.07, 0.95, 0, 0.35, -0.07);
    slab.rotation.x = -0.655; roof.add(slab);
    for (const z of [-0.29, -0.07, 0.15]) roof.add(box('#857443', 0.88, 0.022, 0.035, 0, 0.39 + (z + 0.07) * 0.767, z));
    const side = new THREE.Shape([new THREE.Vector2(-0.43, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.28, 0.54)]);
    const tri = new THREE.ExtrudeGeometry(side, { depth: 0.05, bevelEnabled: false }); tri.rotateY(-Math.PI / 2);
    for (const x of [-0.36, 0.41]) { const m = new THREE.Mesh(tri, mat('#86703f')); m.position.x = x; m.castShadow = m.receiveShadow = true; roof.add(m); }
    roof.add(box(trim, 0.9, 0.06, 0.07, 0, 0.64, 0.29)); g.add(roof);
    g.userData.roof = roof; g.userData.roofY = 0.4; g.userData.inner = [0.5, 0.4];
  },
  hut: (g, fw, fd, trim) => house(g, fw, fd, { h: 0.56, rh: 0.5, wall: '#b08a60', roof: '#c4a35f', trim }),
  house: (g, fw, fd, trim) => house(g, fw, fd, { h: 0.76, rh: 0.52, wall: '#c07a5c', roof: '#5f6674', trim, chimney: true }),
  storehouse: (g, fw, fd, trim) => house(g, fw, fd, { h: 0.66, rh: 0.46, wall: '#93704c', roof: '#77533a', trim }),
  hall(g, fw, fd, trim) {
    house(g, fw, fd, { h: 0.86, rh: 0.9, wall: '#a9865e', roof: '#7a4d3a', trim, chimney: true });
    for (const x of [-fw * 0.3, fw * 0.3]) g.add(box(trim, 0.14, 0.5, 0.02, x, 0.56, fd * 0.4 + 0.02));
  },
  barn: (g, fw, fd, trim) => house(g, fw, fd, { h: 0.7, rh: 0.66, wall: '#9b4a3a', roof: '#5e4636', trim }),
  granary(g, fw, fd, trim) {
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) g.add(part(G.cyl(), mat('#8f8b84'), 0.18, 0.26, 0.18, x, 0.13, z));
    g.add(part(G.cyl(), mat('#c29a63'), 1.45, 0.72, 1.45, 0, 0.62, 0));
    const roof = new THREE.Group(); roof.add(part(G.cone(), mat('#a8762f'), 1.75, 0.66, 1.75, 0, 1.31, 0)); roof.add(part(G.ball(), mat(trim), 0.14, 0.14, 0.14, 0, 1.68, 0)); g.add(roof);
    g.userData.roof = roof; g.userData.roofY = 0.98; g.userData.inner = [0.8, 0.8]; g.userData.floorY = 0.98;
  },
  fire(g) {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.add(part(G.rock(), mat('#8d877d'), 0.17, 0.12, 0.17, Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3)); }
    g.add(log(0, 0.07, 0, 0.42, 0.09, true), log(0, 0.11, 0, 0.42, 0.09, false));
    const flame = new THREE.Group();
    const fm = new THREE.MeshStandardMaterial({ color: '#ffb03a', emissive: '#ff7a1a', emissiveIntensity: 2.2, flatShading: true });
    flame.add(part(G.cone(), fm, 0.3, 0.42, 0.3, 0, 0.3, 0, false), part(G.cone(), fm, 0.16, 0.3, 0.16, 0.1, 0.22, 0.05, false));
    g.add(flame); g.userData.flame = flame;
  },
  timber_yard(g, fw, fd, trim) {
    const half = new THREE.Group(); shed(half, fw * 0.55, fd, { h: 0.62, rh: 0.3, roof: '#7b6143', trim }); half.position.x = -fw * 0.22; g.add(half);
    for (let i = 0; i < 6; i++) g.add(log(fw * 0.24, 0.07 + Math.floor(i / 3) * 0.13, -0.3 + (i % 3) * 0.15, fw * 0.36, 0.14, true));
    g.add(box('#a9784a', 0.7, 0.06, 0.16, fw * 0.22, 0.24, 0.42), box('#7c5a3a', 0.06, 0.22, 0.2, fw * 0.1, 0.11, 0.42), box('#7c5a3a', 0.06, 0.22, 0.2, fw * 0.34, 0.11, 0.42));
  },
  quarry(g, fw, fd) {
    g.add(part(G.disc(), mat('#6e675c'), fw * 0.9, 1, fd * 0.9, 0, 0.014, 0, false));
    for (let i = 0; i < 7; i++) g.add(box(i % 2 ? '#aaa499' : '#969086', 0.3, 0.2, 0.24, (hash2(i, 4) - 0.5) * fw * 0.7, 0.1 + (i % 3 === 0 ? 0.18 : 0), (hash2(i, 8) - 0.5) * fd * 0.6));
    g.add(box('#7c5a3a', 0.08, 0.9, 0.08, -fw * 0.36, 0.45, -fd * 0.3)); const arm = box('#7c5a3a', 0.72, 0.06, 0.06, -fw * 0.18, 0.86, -fd * 0.3); g.add(arm);
    g.add(box('#3d3128', 0.015, 0.4, 0.015, -0.02, 0.66, -fd * 0.3), box('#aaa499', 0.18, 0.14, 0.18, -0.02, 0.42, -fd * 0.3));
  },
  kiln(g, fw, fd, trim) {
    g.add(part(G.cap(), mat('#b4634a'), 1.25, 1.5, 1.25, 0, 0, -0.1), box('#2b1d16', 0.34, 0.3, 0.12, 0, 0.15, 0.5));
    g.add(part(G.cyl(), mat('#8a4a39'), 0.26, 0.4, 0.26, 0, 0.88, -0.1), box(trim, 0.4, 0.06, 0.06, 0, 0.34, 0.56));
    g.userData.smokeAt = [0, 1.15, -0.1];
  },
  smithy(g, fw, fd, trim) {
    shed(g, fw, fd, { h: 0.66, rh: 0.36, roof: '#59585c', trim });
    g.add(box('#3a393d', 0.34, 0.14, 0.16, 0.25, 0.26, 0.25), box('#6d5640', 0.18, 0.2, 0.18, 0.25, 0.1, 0.25));
    g.add(box('#7a5648', 0.3, 1.1, 0.3, -fw * 0.3, 0.55, -fd * 0.26));
    g.userData.smokeAt = [-fw * 0.3, 1.2, -fd * 0.26];
  },
  bakery(g, fw, fd, trim) {
    const h = new THREE.Group(); house(h, fw * 0.66, fd, { h: 0.6, rh: 0.42, wall: '#d1b088', roof: '#9a5b40', trim }); h.position.x = -fw * 0.17; g.add(h);
    Object.assign(g.userData, { roof: h.userData.roof, roofY: h.userData.roofY, inner: h.userData.inner, panes: h.userData.panes, offX: h.position.x });
    g.add(part(G.cap(), mat('#c08a62'), 0.74, 0.86, 0.74, fw * 0.29, 0, 0.12), box('#2b1d16', 0.2, 0.18, 0.08, fw * 0.29, 0.1, 0.49));
    g.userData.smokeAt = [fw * 0.29, 0.55, 0.12];
  },
  brewery(g, fw, fd, trim) {
    shed(g, fw, fd, { h: 0.64, rh: 0.36, roof: '#7d6a3e', trim });
    for (let i = 0; i < 3; i++) g.add(part(G.cyl(), mat('#8a5f38'), 0.34, 0.4, 0.34, -0.4 + i * 0.4, 0.22, 0.05), part(G.cyl(), mat('#46413b'), 0.36, 0.05, 0.36, -0.4 + i * 0.4, 0.3, 0.05));
    g.userData.smokeAt = [0.4, 1.1, -0.2];
  },
  mill(g, fw, fd, trim) {
    g.add(part(G.taper(), mat('#cbb89a'), 1.3, 0.95, 1.3, 0, 0.475, 0), box('#3a2f28', 0.24, 0.34, 0.06, 0, 0.17, 0.6));
    g.add(part(G.cone(), mat('#6f4a38'), 1.2, 0.56, 1.2, 0, 1.22, 0), part(G.ball(), mat(trim), 0.13, 0.13, 0.13, 0, 1.55, 0));
    const stone = part(G.cyl(), mat('#9b968c'), 0.56, 0.16, 0.56, fw * 0.33, 0.09, fd * 0.3); g.add(stone);
  },
  mine(g) {
    g.add(part(G.cap(), mat('#7d7468'), 1.7, 1.2, 1.5, 0, 0, -0.2));
    g.add(box('#1d1713', 0.5, 0.46, 0.2, 0, 0.23, 0.45), box('#7c5a3a', 0.09, 0.56, 0.09, -0.3, 0.28, 0.56), box('#7c5a3a', 0.09, 0.56, 0.09, 0.3, 0.28, 0.56), box('#7c5a3a', 0.76, 0.09, 0.1, 0, 0.56, 0.56));
  },
  food_rack(g, fw, fd) {
    for (const x of [-fw * 0.36, fw * 0.36]) for (const s of [-1, 1]) { const leg = box('#7c5a3a', 0.07, 0.76, 0.07, x, 0.34, s * 0.18); leg.rotation.x = -s * 0.4; g.add(leg); }
    g.add(log(0, 0.68, 0, fw * 0.82, 0.07, true));
    const fish = new THREE.Group();
    for (let i = 0; i < 6; i++) fish.add(box(i % 2 ? '#b9794f' : '#c99262', 0.09, 0.26, 0.04, -fw * 0.28 + i * fw * 0.112, 0.52, 0));
    g.add(fish); g.userData.hung = fish;
  },
  well(g, fw, fd, trim) {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; const s = box(i % 2 ? '#a39d92' : '#928c82', 0.26, 0.34, 0.16, Math.cos(a) * 0.46, 0.17, Math.sin(a) * 0.46); s.rotation.y = -a + Math.PI / 2; g.add(s); }
    g.add(part(G.disc(), mat('#2f5f7d'), 0.82, 1, 0.82, 0, 0.2, 0, false));
    g.add(box('#7c5a3a', 0.09, 0.86, 0.09, -0.54, 0.43, 0), box('#7c5a3a', 0.09, 0.86, 0.09, 0.54, 0.43, 0));
    g.add(roofPart(trim, 1.3, 0.3, 0.7, 0.84));
  },
  cellar(g, fw, fd, trim) {
    g.add(part(G.cap(), mat('#8a9060'), fw * 0.9, 0.7, fd * 0.86, 0, 0, -0.04));
    g.add(box('#6d5640', 0.42, 0.34, 0.14, 0, 0.17, fd * 0.36), box('#2b1d16', 0.28, 0.27, 0.16, 0, 0.135, fd * 0.37), box(trim, 0.46, 0.05, 0.16, 0, 0.36, fd * 0.36));
  },
  paddock(g, fw, fd) {
    const w = fw * 0.94, d = fd * 0.94;
    for (let i = 0; i <= 6; i++) { const t = -0.5 + i / 6; for (const [x, z] of [[t * w, -d / 2], [t * w, d / 2], [-w / 2, t * d], [w / 2, t * d]]) g.add(box('#8a6a48', 0.07, 0.36, 0.07, x, 0.18, z)); }
    for (const y of [0.16, 0.29]) g.add(box('#a98a62', w, 0.04, 0.03, 0, y, -d / 2), box('#a98a62', w, 0.04, 0.03, 0, y, d / 2), box('#a98a62', 0.03, 0.04, d, -w / 2, y, 0), box('#a98a62', 0.03, 0.04, d, w / 2, y, 0));
    g.add(part(G.cap(), mat('#c8ad5a'), 0.6, 0.5, 0.6, -w * 0.28, 0, -d * 0.28));
  },
  chicken_cage(g, fw, fd, trim) {
    g.add(box('#8a6a48', 0.74, 0.06, 0.6, 0, 0.03, 0));
    for (let i = 0; i <= 6; i++) for (const z of [-0.28, 0.28]) g.add(box('#a98a62', 0.025, 0.34, 0.025, -0.36 + i * 0.12, 0.22, z));
    g.add(box(trim, 0.8, 0.06, 0.66, 0, 0.42, 0));
  },
};

/** which way the front faces, in quarter turns */
function facing(b) {
  const dx = b.doorX + 0.5 - (b.x + b.w / 2), dz = b.doorY + 0.5 - (b.y + b.h / 2);
  if (b.doorX === undefined) return 0;
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz >= 0 ? 0 : 2;
}
export function makeBuilding(b, trim, level = '') {
  const g = new THREE.Group(), q = facing(b), fw = q % 2 ? b.h : b.w, fd = q % 2 ? b.w : b.h;
  const body = new THREE.Group(); g.add(body);
  if (!placeModel(body, b.type, level, fw, fd, trim)) (BUILD[b.type] || BUILD.hut)(body, fw, fd, trim);
  g.rotation.y = q * (Math.PI / 2);
  g.userData.body = body; g.userData.facing = q;
  g.traverse((o) => { o.userData.entity = b.id; });
  return g;
}
/** condition, light, flame, store contents and the lifted roof */
export function updateBuilding(g, b, w, ctx) {
  const u = g.userData.body.userData;
  g.position.set(b.x + b.w / 2, ctx.ground(b.x + b.w / 2, b.y + b.h / 2), b.y + b.h / 2);
  g.userData.body.scale.y = b.condition < 30 ? 0.86 : 1;
  g.userData.body.rotation.z = b.condition < 55 ? 0.035 : 0;
  if (u.flame) {
    u.flame.visible = b.fuel > 0;
    if (b.fuel > 0 && !ctx.still) u.flame.scale.set(1, 0.85 + 0.25 * Math.sin(ctx.time * 9 + b.id), 1);
  }
  if (u.roof) {
    const lift = ctx.lifted === b.id ? 1.25 : 0;
    u.lift = u.lift === undefined ? 0 : u.lift + (lift - u.lift) * Math.min(1, ctx.dt * 9);
    u.roof.position.y = u.lift;
    const clear = ctx.lifted === b.id;
    if (u.clear !== clear) {
      u.clear = clear;
      u.roof.traverse((o) => {
        if (!o.isMesh) return;
        o.userData.solid = o.userData.solid || o.material;
        if (clear) { o.userData.glass = o.userData.glass || Object.assign(o.userData.solid.clone(), { transparent: true, opacity: 0.28, depthWrite: false }); o.material = o.userData.glass; o.castShadow = false; }
        else { o.material = o.userData.solid; o.castShadow = true; }
      });
    }
  }
  if (u.panes) {
    const lit = ctx.dusk && ((ctx.occupied.get(b.id) || 0) > 0 || (b.hearth && b.hearth.fuel > 0));
    for (const p of u.panes) { p.userData.dark = p.userData.dark || p.material; p.material = lit ? LIT : p.userData.dark; }
  }
  if (u.hung) { let food = 0; for (const k in b.store.items) food += b.store.items[k]; u.hung.visible = food > 0 || (b.ops && !!b.ops.job); }
  // goods show inside when the roof is off
  const want = ctx.lifted === b.id && u.inner;
  let key = '';
  if (want) { for (const k in b.store.items) if (b.store.items[k] > 0.05) key += k + Math.ceil(b.store.items[k] / 3) + ';'; }
  if (key !== (u.goodsKey || '')) {
    u.goodsKey = key;
    if (u.goods) g.userData.body.remove(u.goods);
    u.goods = null;
    if (key) {
      const goods = new THREE.Group(); let n = 0;
      const [iw, id] = u.inner, y0 = u.floorY || 0.04;
      for (const k in b.store.items) {
        for (let c = Math.min(6, Math.ceil(b.store.items[k] / 3)); c > 0 && n < 24; c--, n++) {
          const col = n % 5, row = Math.floor(n / 5) % 3, layer = Math.floor(n / 15);
          goods.add(box(itemColour(k), 0.13, 0.11, 0.13, (u.offX || 0) - iw / 2 + 0.08 + col * Math.min(0.17, iw / 5), y0 + 0.06 + layer * 0.12, -id / 2 + 0.06 + row * 0.16));
        }
      }
      goods.traverse((o) => { o.userData.entity = b.id; });
      u.goods = goods; g.userData.body.add(goods);
    }
  }
}

export function makeSite(s) {
  const g = new THREE.Group(), w = s.w * 0.86, d = s.h * 0.86, p = s.workTotal > 0 ? clamp(s.work / s.workTotal, 0, 1) : 0;
  g.add(box('#b79a6e', w, 0.03, d, 0, 0.015, 0));
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) { g.add(box('#8a6a48', 0.06, 0.7, 0.06, x, 0.35, z)); g.add(part(G.ball(), mat('#d65a3a'), 0.09, 0.09, 0.09, x, 0.72, z)); }
  g.add(box('#a98a62', w, 0.025, 0.025, 0, 0.62, -d / 2), box('#a98a62', 0.025, 0.025, d, -w / 2, 0.62, 0));
  const h = 0.04 + p * 0.55;
  g.add(box('#c7a877', w * 0.86, h, 0.07, 0, h / 2, -d * 0.4), box('#c7a877', 0.07, h, d * 0.8, -w * 0.4, h / 2, 0), box('#c7a877', 0.07, h * 0.8, d * 0.8, w * 0.4, h * 0.4, 0), box('#c7a877', w * 0.34, h * 0.6, 0.07, -w * 0.26, h * 0.3, d * 0.4));
  let n = 0;
  for (const k in s.delivered) for (let c = Math.min(5, Math.ceil(s.delivered[k] / 2)); c > 0 && n < 12; c--, n++) g.add(box(itemColour(k), 0.2, 0.09, 0.12, -w * 0.3 + (n % 4) * 0.2, 0.08 + Math.floor(n / 8) * 0.1, d * 0.05 + (Math.floor(n / 4) % 2) * 0.17));
  g.traverse((o) => { o.userData.entity = s.id; });
  return g;
}
export const siteKey = (s) => s.type + Math.round((s.workTotal ? s.work / s.workTotal : 0) * 20) + JSON.stringify(s.delivered);

export function makePlot(p) {
  const g = new THREE.Group();
  g.add(box('#7d5a3b', 0.96, 0.05, 0.96, 0, 0.025, 0));
  const furrows = p.state === 'tilling' ? Math.max(1, Math.round(p.progress * 4)) : 4;
  for (let i = 0; i < furrows; i++) g.add(box('#94704a', 0.86, 0.045, 0.09, 0, 0.065, -0.32 + i * 0.215));
  if (p.state === 'growing' || p.state === 'ripe') {
    const k = p.state === 'ripe' ? 1 : clamp(p.progress, 0.08, 1), c = p.state === 'ripe' ? '#dcae3f' : '#86a945';
    for (let i = 0; i < 16; i++) g.add(part(G.cone(), mat(c), 0.13, 0.08 + k * 0.3, 0.13, -0.33 + (i % 4) * 0.22, 0.09 + k * 0.15, -0.32 + Math.floor(i / 4) * 0.215));
  }
  g.traverse((o) => { o.userData.entity = p.id; });
  return g;
}
export const plotKey = (p) => p.state + Math.round(p.progress * 6);

export function makePile(p) {
  const g = new THREE.Group(); let n = 0;
  if (p.carcass) g.add(part(G.ball(), mat('#8e4a3c'), 0.46, 0.2, 0.26, 0, 0.1, 0));
  for (const k in p.items) { if (p.items[k] <= 0 || n >= 5) continue; const b = box(itemColour(k), 0.18, 0.13, 0.18, (hash2(p.id, n) - 0.5) * 0.4, 0.07, (hash2(p.id, n + 6) - 0.5) * 0.4); b.rotation.y = n; g.add(b); n++; }
  if (!n && !p.carcass) g.add(box('#c9b893', 0.2, 0.08, 0.2, 0, 0.04, 0));
  g.traverse((o) => { o.userData.entity = p.id; });
  return g;
}
export const pileKey = (p) => Object.keys(p.items).filter((k) => p.items[k] > 0).join() + (p.carcass ? 'c' : '');

export function makeGrave(gr) {
  const g = new THREE.Group();
  g.add(box('#b9b4aa', 0.24, 0.32, 0.08, 0, 0.16, -0.18), box('#8d8168', 0.3, 0.07, 0.44, 0, 0.035, 0.08), box('#b9b4aa', 0.16, 0.06, 0.08, 0, 0.35, -0.18));
  g.traverse((o) => { o.userData.entity = gr.id; });
  return g;
}

export function makeCart(c) {
  const g = new THREE.Group();
  g.add(box('#9a6d42', 0.5, 0.16, 0.34, 0, 0.2, 0), box('#7c5a3a', 0.42, 0.03, 0.03, 0.44, 0.18, 0.13), box('#7c5a3a', 0.42, 0.03, 0.03, 0.44, 0.18, -0.13));
  for (const z of [-0.2, 0.2]) { const wheel = part(G.cyl(), mat('#4d3826'), 0.26, 0.05, 0.26, -0.04, 0.13, z); wheel.rotation.x = Math.PI / 2; g.add(wheel); }
  let n = 0;
  for (const k in c.load) if (c.load[k] > 0 && n < 4) { g.add(box(itemColour(k), 0.15, 0.12, 0.2, -0.16 + n * 0.11, 0.33, 0)); n++; }
  g.traverse((o) => { o.userData.entity = c.id; });
  return g;
}
export const cartKey = (c) => Object.keys(c.load).filter((k) => c.load[k] > 0).join();

export const buildingLabel = (type) => (C.BUILD_DEF[type] || { label: type }).label;
export { hhColour };
