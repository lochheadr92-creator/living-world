// Skin the Blender bind pose on the GPU. Each row holds one person's bones
// followed by their colours and swatch numbers. The shadow pass uses the same skin.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { figureParts, modelPart } from './models.js';

const V = THREE.Vector3,
  M = THREE.Matrix4;
const bones = 19,
  stride = bones * 4 + figureParts.length;
const repeated = new Set(['wrist', 'cuff', 'boot', 'leg']);
const head = new Set(['face', 'brows', 'beard', 'hair', 'hat', 'scarf', 'bun', 'tuft', 'locks']);
const drape = new Set(['skirt', 'apron']);
const smooth = THREE.MathUtils.smoothstep;

// Skin weights are functions of the rest coordinates, computed once at import.
// The bind pose is a T with the elbows at ±.97 and knees half way down each leg.
function bind(name, x, y, side) {
  if ((name === 'coat' && Math.abs(x) > 0.495) || name === 'cuff' || name === 'wrist') {
    const arm = x < 0 ? 1 : 3;
    if (Math.abs(x) < 0.69) return [0, arm, smooth(Math.abs(x), 0.407, 0.689)];
    return [arm, arm + 1, smooth(Math.abs(x), 0.82, 1.105)];
  }
  if (name === 'leg') return [side ? 7 : 5, side ? 8 : 6, smooth(-y, 0.35, 0.635)];
  if (name === 'boot') return [9 + side, 6 + side * 2, smooth(y, -0.91, -0.72)];
  if (drape.has(name)) return y > -0.24 ? [0, 11, smooth(-y, -0.15, 0.18)] : [11, 12, smooth(-y, 0.35, 0.74)];
  if (name === 'braid') return [13, 17, smooth(-y, 0.1, 0.54)];
  const bone = head.has(name)
    ? 13
    : name === 'eyes'
      ? 14
      : name === 'mouth'
        ? 15
        : name === 'neck'
          ? 16
          : name === 'sash'
            ? 18
            : 0;
  return [bone, bone, 0];
}

function assemble(level) {
  const sections = [];
  for (const [slot, name] of figureParts.entries()) {
    const mesh = modelPart('villager', level, name);
    if (!mesh) continue;
    for (let side = 0; side < (repeated.has(name) ? 2 : 1); side++) {
      const g = mesh.geometry.clone();
      if (!side && (name === 'cuff' || name === 'wrist')) g.rotateY(Math.PI);
      const pos = g.attributes.position;
      const weights = [];
      for (let i = 0; i < pos.count; i++) weights.push(...bind(name, pos.getX(i), pos.getY(i), side), slot);
      const paint = g.attributes.color;
      if (name === 'skirt') {
        for (let i = 0; i < pos.count; i++) {
          const height = pos.getY(i);
          if (height < -0.9 && height > -0.992) paint.setXYZ(i, 1, 0.82, 0.51);
        }
      }
      g.setAttribute('binding', new THREE.Float32BufferAttribute(weights, 4));
      sections.push(g);
    }
  }
  return mergeGeometries(sections);
}

const skin = `
attribute vec4 binding;
uniform highp sampler2D poseData;
vec4 poseAt(int column) {
  return texelFetch(poseData, ivec2(column, gl_InstanceID), 0);
}
mat4 joint(int b) {
  int i = b*4;
  return mat4(poseAt(i),poseAt(i+1),poseAt(i+2),poseAt(i+3));
}
`;
const deform = `
  mat4 bone = joint(int(binding.x))*(1.0-binding.z) + joint(int(binding.y))*binding.z;
  vec4 dye = poseAt(${bones * 4}+int(binding.w));
`;
function skinMaterial(material, texture, depth) {
  const prepare = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prepare.call(material, shader, renderer);
    shader.uniforms.poseData = { value: texture };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + skin)
      .replace('void main() {', 'void main() {\n' + deform)
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal = mat3(bone)*objectNormal;',
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = dye.a<0.0 ? vec3(0.0) : (bone*vec4(position,1.0)).xyz;');
    if (!depth) {
      shader.vertexShader = shader.vertexShader
        .replace('attribute float layer;', 'varying vec3 vDye;')
        .replace(
          'vLayer = layer;',
          'vLayer = dye.a; vDye = dye.rgb; if(binding.w==5.0 && position.y<-.895 && position.y>-.992) vDye=vec3(1.0,.84,.59);',
        );
      shader.fragmentShader =
        'varying vec3 vDye;\n' +
        shader.fragmentShader
          .replace(
            'vec3(vGrainUv, vLayer)',
            'vec3(vLayer==0.0 ? vGrainUv*vec2(5.4,5.4) : vLayer==4.0 ? vec2(vGrainUv.x*3.0,vGrainUv.y) : vGrainUv, vLayer)',
          )
          .replace('diffuseColor.rgb *= pow', 'diffuseColor.rgb *= vDye * pow');
    }
  };
  material.customProgramCacheKey = () => (depth ? 'tailored-depth' : 'tailored');
}

const up = new V(0, 1, 0),
  front = new V(0, 0, 1),
  tint = new THREE.Color();
const center = (a, b) => a.clone().lerp(b, 0.5);
const axis = (a, b) => b.clone().sub(a);
function spine(a, b, facing, rx, rz) {
  const y = axis(a, b),
    x = new V().crossVectors(y, facing).normalize();
  if (x.lengthSq() < 0.01) x.set(1, 0, 0);
  const z = new V().crossVectors(x, y).normalize();
  return new M().makeBasis(x.multiplyScalar(rx), y, z.multiplyScalar(rz)).setPosition(a);
}
function link(a, b, along, start, length, radius, previous) {
  const dir = axis(a, b),
    size = dir.length();
  if (size < 0.0001) dir.copy(along);
  dir.normalize();
  // Transport the cross section around the joint without flipping it when a hand turns.
  const rot = previous ? previous.clone() : new THREE.Quaternion();
  rot.premultiply(new THREE.Quaternion().setFromUnitVectors(along.clone().applyQuaternion(rot), dir));
  const m = new M().makeRotationFromQuaternion(rot);
  const s = size / length;
  m.scale(along.x ? new V(s, radius, radius) : new V(radius, s, radius));
  return [m.setPosition(a.clone().addScaledVector(dir, -start * s)), rot];
}

export class Tailor {
  constructor(parent, material, capacity) {
    this.parent = parent;
    this.data = new Float32Array(stride * capacity * 4);
    this.texture = new THREE.DataTexture(this.data, stride, capacity, THREE.RGBAFormat, THREE.FloatType);
    this.material = material;
    material.vertexColors = true;
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    skinMaterial(material, this.texture, false);
    skinMaterial(this.depth, this.texture, true);
    this.capacity = capacity;
  }
  begin(level) {
    this.count = 0;
    if (this.level === level) return;
    this.level = level;
    if (this.mesh) {
      this.parent.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.dispose();
      this.mesh = null;
    }
    if (!level) return;
    const mesh = (this.mesh = new THREE.InstancedMesh(assemble(level), this.material, this.capacity));
    mesh.customDepthMaterial = this.depth;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(mesh);
  }
  add(m, sex, x, y, z, turn, flat, vertical) {
    const index = this.count++;
    const base = index * stride * 4;
    const s = 10 * m.scale,
      heading = m.heading + Math.PI / 4,
      c = Math.cos(heading),
      d = Math.sin(heading);
    const point = (p) => {
      const depth = (p[2] - m.base[2]) * 32,
        lateral = p[0] - m.base[0];
      return new V((d * lateral - c * depth) / s, (depth * 0.5 - p[1] + m.base[1]) / s, (c * lateral + d * depth) / s);
    };
    const world = new M().makeRotationY(Math.PI / 4 + turn + Math.PI / 2 - heading);
    world.scale(new V(s * flat, s * vertical, s * flat)).setPosition(x, y, z);
    this.mesh.setMatrixAt(index, world);
    const write = (i, matrix) => matrix.toArray(this.data, base + i * 16);
    const hip = point(m.hip),
      shoulder = point(m.shoulder),
      joint = point(m.head);
    const facing = m.lying ? up : front;
    const dress = sex === 'f' && !m.little;
    const width = m.build * (dress ? 0.94 : 1);
    const torso = spine(hip, shoulder, facing, width, 0.95 + 0.2 * m.belly);
    write(0, torso);
    const legs = m.legs.map((leg) => leg.map(point));
    for (let j = 0; j < 2; j++) {
      const [a, b, h] = m.arms[j].map(point);
      const along = new V(j ? 1 : -1, 0, 0);
      const [upper, q] = link(a, b, along, 0.45, 0.52, 0.98);
      const lower = link(b, h, along, 0.97, 0.55, 0.98, q)[0];
      for (const mat of [upper, lower]) mat.multiply(new M().makeTranslation(0, -0.93, 0));
      write(1 + 2 * j, upper);
      write(2 + 2 * j, lower);
      const [thigh, knee, foot] = legs[j],
        down = new V(0, -1, 0);
      const [leg, rotation] = link(thigh, knee, down, 0, 0.5, m.build * (dress ? 0.74 : 0.91));
      write(5 + 2 * j, leg);
      write(6 + 2 * j, link(knee, foot, down, 0.5, 0.5, dress ? 0.79 : 1, rotation)[0]);
      write(9 + j, new M().makeTranslation(foot.x, foot.y + 1, foot.z));
    }
    const knees = center(legs[0][1], legs[1][1]),
      ankles = center(legs[0][2], legs[1][2]);
    const down = new V(0, -1, 0);
    const spread = legs[0][1].distanceTo(legs[1][1]);
    const full = dress && !m.lying;
    const hem = full ? ankles.clone().lerp(knees, 0.21) : hip.clone().lerp(knees, 0.66);
    const bend = full ? knees : center(hip, hem);
    const [thigh, q] = link(hip, bend, down, 0, 0.5, Math.max(full ? 1.04 : 0.92, width * (full ? 1 : 0.9)));
    write(11, thigh);
    write(
      12,
      link(bend, hem, down, 0.5, 0.5, Math.max(full ? 1.05 : 0.761, spread * (full ? 0.91 : 0.68)) * m.build, q)[0],
    );
    const head = joint.clone().addScaledVector(axis(shoulder, joint).normalize(), m.lying ? 0 : 0.006);
    const skull = new M()
      .makeRotationX(m.lying ? Math.PI / 2 : 0)
      .scale(new V(1, 1, 1).multiplyScalar(m.headScale))
      .setPosition(head);
    write(13, skull);
    const expression = (at, factor) =>
      skull
        .clone()
        .multiply(new M().makeTranslation(0, at, 0))
        .multiply(new M().makeScale(1, factor, 1))
        .multiply(new M().makeTranslation(0, -at, 0));
    write(14, expression(0.016, 0.12 + 0.88 * m.eyes));
    write(15, expression(-0.204, 1 + 1.85 * Math.max(0, m.mouth)));
    write(16, spine(shoulder.clone().addScaledVector(axis(hip, shoulder), -1), shoulder, facing, 1, 1));
    write(17, skull.clone().setPosition(head.clone().lerp(shoulder, 0.05)));
    // The strand and fringe keep the person's original hairstyle variation.
    const style = m.hairStyle % 4;
    write(18, torso.clone().multiply(new M().makeRotationY(dress ? Math.PI : 0)));
    const hair = m.hair,
      leather = '#694026',
      cream = '#f4dfb5';
    const paints = {
      coat: [m.shirt, 0],
      skirt: [m.shirt, 0],
      leg: [m.little ? m.skin : m.pants, m.little ? 3 : 0],
      cuff: [cream, 1],
      collar: [cream, 0],
      wrist: [m.skin, 3],
      neck: [m.skin, 3],
      face: [m.skin, 3],
      boot: [m.little ? m.skin : leather, m.little ? 3 : 2],
      sash: [m.accent, 1],
      cloak: [m.accent, 0, m.cloak],
      apron: [cream, 0, m.apron || dress || m.cut % 3 === 2],
      belt: [leather, 2, !m.little && (!dress || m.belt)],
      buckle: ['#d6a950', 2, !m.little && (!dress || m.belt)],
      pouch: [leather, 2, m.belt],
      eyes: ['#ffffff', 3],
      brows: [hair, 4],
      mouth: ['#9e5547', 3],
      hair: [hair, 4],
      braid: [hair, 4, m.ornament === 1],
      beard: [hair, 4, m.ornament === 2 && !m.child],
      scarf: [m.accent, 1, m.ornament === 3 || m.hood],
      bun: [hair, 4, style === 3],
      tuft: [hair, 4, style === 1],
      locks: [hair, 4, style === 2],
      hat: [m.hood ? m.accent : m.hat === 1 ? leather : m.shirt, m.hat === 1 ? 2 : 0, m.hood || m.hat],
    };
    for (const [slot, name] of figureParts.entries()) {
      const [colour, layer, visible = true] = paints[name];
      const offset = base + (bones * 4 + slot) * 4;
      tint.set(colour).toArray(this.data, offset);
      this.data[offset + 3] = visible ? layer : -1;
    }
  }
  end() {
    if (!this.mesh) return;
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.texture.needsUpdate = true;
  }
  dispose() {
    this.begin('');
    this.texture.dispose();
    this.material.dispose();
    this.depth.dispose();
  }
}
