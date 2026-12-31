// The villagers' bodies, posed by the game itself. The game builds each body from nine shapes placed on a 3D
// skeleton (render/person_mesh.ts) and then photographs it from one fixed angle. Here the same placements are
// read back and set on the table as real 3D shapes, so every gait and work pose can be seen from any side.
import * as THREE from 'three';
import { GAME } from '../game_api';
import { Tailor } from './tailor.js';
import { detail } from './models.js';
const LW = GAME;

/** game pixels per tile: along the ground, and up (the game's art is drawn at 30 degrees) */
export const PX_GROUND = 32 * Math.SQRT2, PX_UP = PX_GROUND * Math.cos(Math.PI / 6);
/** figures are drawn a little over true size so they read from across the table */
export const FIGURE = 1;

const SHAPES = 9, CAPACITY = 6144, STRIDE = 17;

/**
 * The game's own mesh builder with no picture behind it: it is handed a stand-in graphics context that keeps the
 * shapes and cloth textures it is given and draws nothing. Its instance lists are then read after each person.
 */
function harvest() {
  const uploads = [];
  let cloth = null;
  const gl = new Proxy({}, {
    get(_, key) {
      if (typeof key !== 'string') return undefined;
      if (/^[A-Z0-9_]+$/.test(key)) return key;
      if (key === 'getParameter') return (name) => (name === 'MAX_VIEWPORT_DIMS' ? [8192, 8192] : 8192);
      if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
      if (key === 'bufferData') return (target, data) => { if (ArrayBuffer.isView(data)) uploads.push({ target, data }); };
      if (key === 'texImage3D') return (...a) => { cloth = { size: a[3], layers: a[5], pixels: a[9] }; };
      return () => ({});
    },
  });
  const atlas = new LW.PersonMeshAtlas({ addEventListener() {}, width: 0, height: 0 }, gl);
  if (uploads.length !== SHAPES * 2 || !cloth) throw new Error('The game\'s body mesh has changed shape: the villagers cannot be built.');
  const shapes = [];
  for (let i = 0; i < SHAPES; i++) shapes.push({ vertices: uploads[i * 2].data, indices: uploads[i * 2 + 1].data });
  atlas.finish = () => {};
  return { atlas, shapes, cloth };
}

function geometryOf(shape) {
  const g = new THREE.InstancedBufferGeometry();
  const data = new THREE.InterleavedBuffer(shape.vertices, 8);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 0));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(data, 3, 3));
  g.setAttribute('uv', new THREE.InterleavedBufferAttribute(data, 2, 6));
  g.setIndex(new THREE.BufferAttribute(shape.indices, 1));
  return g;
}

/** the game's own weave, leather, skin and hair grain, chosen per piece */
function grained(cloth) {
  const tex = new THREE.DataArrayTexture(cloth.pixels, cloth.size, cloth.size, cloth.layers);
  tex.format = THREE.RedFormat; tex.type = THREE.UnsignedByteType;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.swatches = { value: tex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float layer;\nvarying vec2 vGrainUv;\nflat varying float vLayer;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrainUv = uv;\nvLayer = layer;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray swatches;\nvarying vec2 vGrainUv;\nflat varying float vLayer;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= pow(0.38 + texture(swatches, vec3(vGrainUv, vLayer)).r * 0.84, 2.2);');
  };
  return { material: m, texture: tex };
}

const linear = new Map();
const colour = new THREE.Color();
function toLinear(r, g, b) {
  const key = ((r * 255) << 16) | ((g * 255) << 8) | (b * 255) | 0;
  let v = linear.get(key);
  if (!v) { colour.setRGB(r, g, b, THREE.SRGBColorSpace); v = [colour.r, colour.g, colour.b]; linear.set(key, v); }
  return v;
}

export class Bodies {
  constructor(parent) {
    const { atlas, shapes, cloth } = harvest();
    this.atlas = atlas;
    const add = atlas.add.bind(atlas);
    atlas.add = (model) => {
      this.model = model;
      return this.level ? 0 : add(model);
    };
    const clothSkin = grained(cloth);
    clothSkin.texture.wrapT = THREE.RepeatWrapping;
    this.tailor = new Tailor(parent, clothSkin.material, CAPACITY / 16);
    this.swatches = clothSkin.texture;
    this.level = '';
    const skin = grained(cloth);
    this.material = skin.material; this.texture = skin.texture;
    this.meshes = shapes.map((shape) => {
      const g = geometryOf(shape);
      const layer = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1); layer.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('layer', layer);
      const mesh = new THREE.InstancedMesh(g, this.material, CAPACITY);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    });
    this.used = new Array(SHAPES).fill(0);
  }

  begin(pixels, count = 0) {
    this.used.fill(0);
    const level = count <= this.tailor.capacity ? detail('villager', pixels) : '';
    this.tailor.begin(level);
    if (level === this.level) return;
    this.level = level;
    for (const mesh of this.meshes) mesh.visible = !level;
  }

  /**
   * Take the person the game has just posed (the atlas holds their pieces) and set them down at (x, y, z),
   * turned `turn` radians from the way the simulation faces them (used to lay sleepers straight under a roof).
   */
  take(x, y, z, turn, sex) {
    const a = Math.PI / 4 + turn, cos = Math.cos(a), sin = Math.sin(a);
    const flat = FIGURE / PX_GROUND, up = FIGURE / PX_UP;
    if (this.level) {
      this.tailor.add(this.model, sex, x, y, z, turn, flat, up);
      return;
    }
    for (let s = 0; s < SHAPES; s++) {
      const batch = this.atlas.batches[s], mesh = this.meshes[s], data = batch.data;
      const m = mesh.instanceMatrix.array, c = mesh.instanceColor.array, layer = mesh.geometry.attributes.layer.array;
      let n = this.used[s];
      for (let i = 0; i < batch.used && n < CAPACITY; i += STRIDE, n++) {
        const o = n * 16;
        // columns: the piece's right, up and front axes, then its centre
        for (let k = 0; k < 4; k++) {
          const from = i + (k === 3 ? 0 : 3 + k * 3), to = o + k * 4;
          const vx = data[from] * flat, vy = data[from + 1] * up, vz = data[from + 2] * flat;
          m[to] = cos * vx + sin * vz; m[to + 1] = vy; m[to + 2] = cos * vz - sin * vx; m[to + 3] = k === 3 ? 1 : 0;
        }
        m[o + 12] += x; m[o + 13] += y; m[o + 14] += z;
        const rgb = toLinear(data[i + 12], data[i + 13], data[i + 14]);
        c[n * 3] = rgb[0]; c[n * 3 + 1] = rgb[1]; c[n * 3 + 2] = rgb[2];
        layer[n] = data[i + 15];
      }
      this.used[s] = n;
    }
  }

  end() {
    if (this.level) return this.tailor.end();
    for (let s = 0; s < SHAPES; s++) {
      const mesh = this.meshes[s], n = this.used[s];
      mesh.count = n;
      for (const [attr, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3], [mesh.geometry.attributes.layer, 1]]) {
        attr.clearUpdateRanges(); if (n) attr.addUpdateRange(0, n * size); attr.needsUpdate = true;
      }
    }
  }

  pieces() { return this.level ? this.tailor.count : this.used.reduce((a, b) => a + b, 0); }
  dispose() { this.tailor.dispose(); this.swatches.dispose(); this.texture.dispose(); this.material.dispose(); for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); } }
}
