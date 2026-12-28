// The soft darkness right under a thing, where no light gets in. The sun's shadow can fall behind whatever casts
// it, depending on how the table is turned; this stays put, so things sit on the ground rather than float over it.
import * as THREE from 'three';

let plane = null, material = null;
function stock() {
  if (material) return;
  plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(10,18,6,1)'); fade.addColorStop(0.45, 'rgba(10,18,6,0.72)'); fade.addColorStop(1, 'rgba(10,18,6,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
const dummy = new THREE.Object3D();

export class Contacts {
  constructor(parent) { stock(); this.parent = parent; this.sets = new Map(); }
  /** list: [x, y, z, across, deep, turn] under the things of one named set, replacing what it held */
  set(name, list) {
    let m = this.sets.get(name);
    if (!m || m.instanceMatrix.count < list.length) {
      if (!list.length) { if (m) m.count = 0; return; }
      if (m) { this.parent.remove(m); m.dispose(); }
      m = new THREE.InstancedMesh(plane, material, Math.ceil(list.length * 1.4) + 8);
      m.renderOrder = -1; m.frustumCulled = false;
      this.parent.add(m); this.sets.set(name, m);
    }
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      dummy.position.set(it[0], it[1] + 0.012, it[2]); dummy.scale.set(it[3], 1, it[4]); dummy.rotation.set(0, it[5] || 0, 0); dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
  }
}
