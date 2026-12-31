// People as turned wooden peg figures, and the animals. Poses are read from each person's own pose field.
import * as THREE from 'three';
import { G, mat, part, box } from './kit.js';
import { hhColour, SKIN, HAIR, clamp } from './util.js';
import { modelPart } from './models.js';
import { itemColour } from './structures.js';

const profile = [[0, 0], [0.165, 0], [0.19, 0.035], [0.15, 0.12], [0.115, 0.29], [0.14, 0.39], [0.075, 0.455], [0, 0.46]].map((p) => new THREE.Vector2(p[0], p[1]));
const pegGeo = new THREE.LatheGeometry(profile, 16);
const headGeo = new THREE.SphereGeometry(0.115, 16, 12);
const hairGeo = new THREE.SphereGeometry(0.124, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
const glassCache = new Map();
const tracing = (m) => { let g = glassCache.get(m.uuid); if (!g) { g = m.clone(); g.transparent = true; g.opacity = 0.34; g.depthWrite = false; glassCache.set(m.uuid, g); } return g; };
const smooth = (c) => mat(c, { flatShading: false, roughness: 0.55 });
export const SCALE = { child: 0.66, youth: 0.84, adult: 1, elder: 0.95 };

const WORKING = { chop: 1, mine: 1, build: 1, till: 1, plant: 1, tend: 1, harvest: 1, craft: 1, saw: 1, hammer: 1, forge: 1, bake: 1, dig: 1, pick: 1, fish: 1 };

export function makePerson(p, o) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const shirt = hhColour(o.hh), skin = SKIN[(p.look.skin | 0) % SKIN.length], hair = o.stage === 'elder' ? '#d9d4ca' : HAIR[(p.look.hair | 0) % HAIR.length];
  const peg = new THREE.Mesh(pegGeo, smooth(shirt)); peg.castShadow = true;
  const head = new THREE.Mesh(headGeo, smooth(skin)); head.position.y = 0.555; head.castShadow = true;
  const crown = new THREE.Mesh(hairGeo, smooth(hair)); crown.position.y = 0.565; crown.rotation.z = 0.35; crown.castShadow = true;
  body.add(peg, head, crown);
  if (p.sex === 'f' && o.stage !== 'child') body.add(part(G.ball(), smooth(hair), 0.11, 0.11, 0.11, -0.11, 0.55, 0));
  body.add(part(G.ball(), smooth(skin), 0.035, 0.035, 0.035, 0.115, 0.545, 0, false)); // nose: which way they face (+x)
  const belt = part(G.cyl(), smooth('#4a382a'), 0.3, 0.035, 0.3, 0, 0.2, 0, false); body.add(belt);
  const load = part(G.box(), mat('#c9b893'), 0.16, 0.18, 0.22, -0.2, 0.3, 0); load.visible = false; body.add(load);
  const tool = new THREE.Group(); tool.position.set(0.1, 0.34, 0.15);
  tool.add(box('#6b4a2e', 0.04, 0.32, 0.04, 0, 0.08, 0), box('#8f8b84', 0.13, 0.07, 0.05, 0.03, 0.23, 0)); tool.visible = false; body.add(tool);
  g.userData = { body, load, tool, meshes: [], phase: (p.id % 17) * 0.4, lastX: p.x, lastY: p.y };
  g.traverse((m) => { m.userData.entity = p.id; });
  return g;
}

/** state: {x, z, y, heading, pose, carry, stage, ghost, time, dt, still, selected, alarm} */
export function posePerson(g, st) {
  const u = g.userData, body = u.body;
  const k = SCALE[st.stage] || 1;
  g.position.set(st.x, st.y, st.z);
  g.rotation.y = -st.heading;
  g.scale.setScalar(k);
  const moved = Math.hypot(st.x - u.lastX, st.z - u.lastY); u.lastX = st.x; u.lastY = st.z;
  u.phase += moved * 11;
  body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); body.scale.set(1, 1, 1);
  u.tool.visible = false;
  const pose = st.pose;
  if (pose === 'sleep') { body.rotation.z = Math.PI / 2; body.position.set(0.3, 0.1, 0); }
  else if (pose === 'walk' || pose === 'run' || pose === 'pull' || moved > 0.002) {
    const bob = st.still ? 0 : Math.abs(Math.sin(u.phase));
    body.position.y = bob * (pose === 'run' ? 0.09 : 0.045);
    body.rotation.z = pose === 'run' ? -0.22 : -0.07;
    body.rotation.x = st.still ? 0 : Math.sin(u.phase) * 0.07;
  } else if (WORKING[pose]) {
    const s = st.still ? 0.3 : (Math.sin(st.time * 6.5 + u.phase) + 1) / 2;
    u.tool.visible = pose !== 'pick' && pose !== 'tend' && pose !== 'plant';
    u.tool.rotation.z = 0.5 - s * 1.6;
    body.rotation.z = -s * 0.22;
  } else if (pose === 'sit' || pose === 'eat' || pose === 'drink') {
    body.scale.y = 0.78;
    if (pose !== 'sit' && !st.still) body.rotation.z = -Math.max(0, Math.sin(st.time * 3 + u.phase)) * 0.12;
  } else if (pose === 'talk' || pose === 'give' || pose === 'argue') {
    if (!st.still) body.rotation.z = Math.sin(st.time * (pose === 'argue' ? 9 : 3) + u.phase) * (pose === 'argue' ? 0.12 : 0.05);
  } else if (pose === 'fear') {
    body.rotation.x = st.still ? 0.1 : Math.sin(st.time * 18) * 0.09;
  }
  u.load.visible = !!st.carry;
  if (st.carry) u.load.material = mat(itemColour(st.carry));
  if (u.ghost !== st.ghost) {
    u.ghost = st.ghost;
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.solid = o.userData.solid || o.material;
      o.material = st.ghost ? tracing(o.userData.solid) : o.userData.solid;
      o.castShadow = !st.ghost;
    });
  }
  if (st.ghost && st.carry) u.load.material = tracing(u.load.material);
}

// legs hang from the hip so they can swing; diagonal pairs move together, as the game draws them
const legs = (g, c, x, z, h, t = 0.05) => {
  for (const sx of [-x, x]) for (const sz of [-z, z]) {
    const hip = new THREE.Group(); hip.position.set(sx, h, sz);
    hip.add(box(c, t, h, t, 0, -h / 2, 0));
    hip.userData = { leg: (sx > 0) === (sz > 0) ? 0 : Math.PI, h };
    g.add(hip);
  }
};
const ANIMAL = {
  wolf(g) {
    legs(g, '#4b4a50', 0.15, 0.06, 0.17);
    g.add(box('#5d5c63', 0.46, 0.17, 0.17, 0, 0.25, 0), box('#67666d', 0.17, 0.15, 0.14, 0.29, 0.33, 0), box('#3f3e44', 0.1, 0.07, 0.08, 0.41, 0.3, 0));
    g.add(box('#3f3e44', 0.04, 0.09, 0.04, 0.27, 0.44, 0.045), box('#3f3e44', 0.04, 0.09, 0.04, 0.27, 0.44, -0.045), box('#4b4a50', 0.24, 0.06, 0.06, -0.31, 0.29, 0));
  },
  deer(g) {
    legs(g, '#8a6038', 0.14, 0.06, 0.28, 0.04);
    g.add(box('#b07d47', 0.42, 0.18, 0.16, 0, 0.37, 0), box('#b07d47', 0.09, 0.22, 0.09, 0.21, 0.52, 0), box('#c08a50', 0.17, 0.11, 0.11, 0.28, 0.64, 0));
    g.add(box('#e8dcc4', 0.025, 0.16, 0.025, 0.24, 0.76, 0.05), box('#e8dcc4', 0.025, 0.16, 0.025, 0.24, 0.76, -0.05), box('#e8dcc4', 0.1, 0.025, 0.025, 0.28, 0.8, 0.05), box('#f2eadc', 0.06, 0.07, 0.07, -0.23, 0.42, 0));
  },
  sheep(g) {
    legs(g, '#3c332c', 0.11, 0.07, 0.13);
    g.add(part(G.leaf(), mat('#eee8da'), 0.46, 0.3, 0.32, 0, 0.26, 0), box('#3c332c', 0.13, 0.13, 0.12, 0.25, 0.31, 0));
  },
  cow(g) {
    legs(g, '#5a4030', 0.2, 0.09, 0.22, 0.07);
    g.add(box('#8b5a3c', 0.6, 0.3, 0.28, 0, 0.37, 0), box('#f0e8da', 0.22, 0.31, 0.29, -0.06, 0.37, 0), box('#8b5a3c', 0.2, 0.19, 0.18, 0.39, 0.46, 0), box('#e8d9b8', 0.04, 0.09, 0.04, 0.4, 0.6, 0.09), box('#e8d9b8', 0.04, 0.09, 0.04, 0.4, 0.6, -0.09));
  },
  goat(g) {
    legs(g, '#7d746a', 0.12, 0.06, 0.18);
    g.add(box('#b9b0a2', 0.36, 0.18, 0.17, 0, 0.27, 0), box('#c9c0b2', 0.14, 0.14, 0.12, 0.23, 0.39, 0), box('#5c5248', 0.03, 0.12, 0.03, 0.2, 0.5, 0.04), box('#5c5248', 0.03, 0.12, 0.03, 0.2, 0.5, -0.04), box('#8f867a', 0.04, 0.09, 0.04, 0.3, 0.3, 0));
  },
  pig(g) {
    legs(g, '#c08474', 0.12, 0.07, 0.1, 0.06);
    g.add(part(G.leaf(), mat('#e3a594'), 0.46, 0.27, 0.29, 0, 0.21, 0), part(G.leaf(), mat('#e3a594'), 0.2, 0.19, 0.19, 0.24, 0.26, 0), box('#c98676', 0.05, 0.07, 0.09, 0.35, 0.25, 0));
  },
  chicken(g) {
    legs(g, '#d09a30', 0.03, 0.03, 0.07, 0.015);
    g.add(part(G.leaf(), mat('#f3efe4'), 0.2, 0.16, 0.14, 0, 0.14, 0), part(G.ball(), mat('#f3efe4'), 0.09, 0.09, 0.09, 0.09, 0.23, 0), box('#c8402f', 0.05, 0.035, 0.015, 0.09, 0.29, 0), box('#d09a30', 0.05, 0.025, 0.025, 0.15, 0.22, 0));
  },
};
export function makeAnimal(type, id, level) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  if (level) {
    body.add(modelPart(type, level, 'body').clone());
    for (let i = 1; i <= (type === 'chicken' ? 2 : 4); i++) {
      const hip = modelPart(type, level, 'foot' + i).clone();
      const { x, y, z } = hip.position;
      hip.userData = { leg: (x > 0) === (z > 0) ? 0 : Math.PI, h: y };
      body.add(hip);
    }
  } else (ANIMAL[type] || ANIMAL.sheep)(body);
  g.userData.body = body;
  g.traverse((m) => { m.userData.entity = id; });
  return g;
}
/** st: {x, y, z, heading, moving, run, stalk, lunge, time} where `time` is the simulation's, so a paused world is still */
export function poseAnimal(g, st) {
  g.position.set(st.x, st.y, st.z); g.rotation.y = -st.heading;
  const body = g.userData.body, ph = st.time * (st.run ? 7 : 4) + g.userData.entity;
  body.position.set(st.lunge ? 0.04 : 0, st.stalk ? -0.035 : 0, 0);
  for (const hip of body.children) {
    if (hip.userData.leg === undefined) continue;
    const swing = st.moving ? Math.sin(ph + hip.userData.leg) * (st.run ? 0.17 : 0.1) : 0;
    const lift = st.moving ? Math.max(0, Math.cos(ph + hip.userData.leg)) * (st.run ? 0.075 : 0.045) : 0;
    hip.rotation.z = Math.atan2(swing, hip.userData.h);
    hip.position.y = hip.userData.h + lift;
  }
}

export function makeHalo(colour, inner, outer) {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.95, depthWrite: false }));
  m.renderOrder = 3;
  return m;
}
export { clamp };
