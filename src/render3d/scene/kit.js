// Shared geometries and materials: everything on the table is cut from a few simple stocks.
import * as THREE from 'three';

const geos = {}, mats = {};
const geo = (k, make) => geos[k] || (geos[k] = make());
export const G = {
  box: () => geo('box', () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: () => geo('cyl', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 10)),
  taper: () => geo('taper', () => new THREE.CylinderGeometry(0.34, 0.5, 1, 10)),
  cone: () => geo('cone', () => new THREE.ConeGeometry(0.5, 1, 9)),
  ball: () => geo('ball', () => new THREE.SphereGeometry(0.5, 12, 9)),
  cap: () => geo('cap', () => new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)),
  rock: () => geo('rock', () => new THREE.DodecahedronGeometry(0.5, 0)),
  leaf: () => geo('leaf', () => new THREE.IcosahedronGeometry(0.5, 1)),
  disc: () => geo('disc', () => new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2)),
  ring: () => geo('ring', () => new THREE.RingGeometry(0.4, 0.5, 40).rotateX(-Math.PI / 2)),
  // a gable roof: unit width (x), unit depth (z), unit height, ridge running along x
  gable: () => geo('gable', () => {
    const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5); g.rotateY(Math.PI / 2);
    return g;
  }),
};
export function mat(colour, opts) {
  const key = colour + (opts ? JSON.stringify(opts) : '');
  return mats[key] || (mats[key] = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.82, metalness: 0, flatShading: true, ...(opts || {}) }));
}
/** a part: stock geometry scaled and placed. y is the height of the part's middle. */
export function part(geometry, material, sx, sy, sz, x, y, z, cast = true) {
  const m = new THREE.Mesh(geometry, material);
  m.scale.set(sx, sy, sz); m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}
export const box = (c, sx, sy, sz, x, y, z) => part(G.box(), mat(c), sx, sy, sz, x, y, z);
/** keep one object per entity in step with a list in the world. make() returns an Object3D. */
export function sync(map, list, parent, keyOf, make, update) {
  const seen = new Set();
  for (const e of list) {
    let o = map.get(e.id);
    const k = keyOf(e);
    if (!o || o.userData.key !== k) {
      if (o) parent.remove(o);
      o = make(e); o.userData.key = k; o.userData.id = e.id;
      map.set(e.id, o); parent.add(o);
    }
    update(o, e); seen.add(e.id);
  }
  for (const [id, o] of map) if (!seen.has(id)) { parent.remove(o); map.delete(id); }
}
