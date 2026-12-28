// What the game draws flat around a body: tools, loads, work pieces, bandages and breath.
// These are painted by the game's own drawing code into small cells, then stood up on the table facing the
// camera. A person has two layers, one behind the 3D body and one in front of it, split where the game itself
// would have drawn the body.
import * as THREE from 'three';
import { FIGURE, PX_GROUND } from './bodies.js';

/** the patch of the game's art one cell holds, in game pixels, with the feet at (ANCHOR_X, ANCHOR_Y) */
export const SPAN = 96, ANCHOR_X = 48, ANCHOR_Y = 72;
const SIZES = [96, 128, 192, 256, 384], SHEET = 1536, QUADS = 128;
const UNIT = FIGURE / PX_GROUND; // table units per game pixel

const vertexShader = `
attribute vec3 anchor;
attribute vec2 corner;
uniform float bias;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * vec4(anchor, 1.0);
  mv.xy += corner;
  gl_Position = projectionMatrix * mv;
  // one depth for the whole cell, just behind or just in front of the body it belongs to
  vec4 mid = modelViewMatrix * vec4(anchor + vec3(0.0, 0.35, 0.0), 1.0);
  mid.z += bias;
  vec4 ref = projectionMatrix * mid;
  gl_Position.z = ref.z / ref.w * gl_Position.w;
  vUv = uv;
}`;
const fragmentShader = `
uniform sampler2D map;
uniform vec3 tint;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.03) discard;
  gl_FragColor = vec4(c.rgb * tint, c.a);
}`;

class Layer {
  constructor(parent, bias, order, tint) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2; this.canvas.height = 2;
    this.ctx = this.canvas.getContext('2d');
    this.texture = this.makeTexture();
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['anchor', 3], ['corner', 2], ['uv', 2]]) {
      const a = new THREE.BufferAttribute(new Float32Array(QUADS * 4 * size), size);
      a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a);
    }
    const index = [];
    for (let i = 0; i < QUADS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setIndex(index); g.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.texture }, tint: { value: tint }, bias: { value: bias } },
      vertexShader, fragmentShader, transparent: true, depthWrite: false, premultipliedAlpha: true,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
    parent.add(this.mesh);
    this.count = 0;
  }
  makeTexture() {
    const t = new THREE.CanvasTexture(this.canvas);
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.premultiplyAlpha = true; // as the canvas already holds it: converting every upload is slow
    return t;
  }
  resize(w, h) {
    if (this.canvas.width === w && this.canvas.height === h) { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, w, h); return; }
    this.canvas.width = w; this.canvas.height = h;
    this.texture.dispose();
    this.texture = this.makeTexture();
    this.material.uniforms.map.value = this.texture;
  }
  quad(anchor, cellX, cellY, size) {
    const n = this.count;
    if (n >= QUADS) return;
    this.count++;
    const g = this.mesh.geometry, A = g.attributes.anchor.array, C = g.attributes.corner.array, U = g.attributes.uv.array;
    const W = this.canvas.width, H = this.canvas.height;
    const left = -ANCHOR_X * UNIT, right = (SPAN - ANCHOR_X) * UNIT, top = ANCHOR_Y * UNIT, bottom = -(SPAN - ANCHOR_Y) * UNIT;
    const u0 = cellX / W, u1 = (cellX + size) / W, v1 = 1 - cellY / H, v0 = 1 - (cellY + size) / H;
    const corners = [left, top, u0, v1, left, bottom, u0, v0, right, top, u1, v1, right, bottom, u1, v0];
    for (let k = 0; k < 4; k++) {
      const o = n * 4 + k;
      A[o * 3] = anchor.x; A[o * 3 + 1] = anchor.y; A[o * 3 + 2] = anchor.z;
      C[o * 2] = corners[k * 4]; C[o * 2 + 1] = corners[k * 4 + 1];
      U[o * 2] = corners[k * 4 + 2]; U[o * 2 + 1] = corners[k * 4 + 3];
    }
  }
  show() {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.count * 6);
    for (const k of ['anchor', 'corner', 'uv']) g.attributes[k].needsUpdate = true;
    this.texture.needsUpdate = true;
  }
  dispose() { this.texture.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); }
}

export class Painter {
  constructor(parent) {
    this.tint = new THREE.Color(1, 1, 1);
    this.back = new Layer(parent, -0.3, 4, this.tint);
    this.front = new Layer(parent, 0.5, 5, this.tint);
    this.size = 96; this.cols = 16; this.used = 0; this.skipFill = false;
    // one figure is painted at a time on a small canvas: copying out of a big one for each person is very slow
    this.scratch = document.createElement('canvas'); this.scratch.width = 96; this.scratch.height = 96;
    this.ctx = this.scratch.getContext('2d');
    // the game starts every figure with a flat ground shadow; the table casts real ones, so that one fill is left out
    const ctx = this.ctx, fill = ctx.fill, self = this;
    ctx.fill = function (...args) { if (self.skipFill) { self.skipFill = false; return undefined; } return fill.apply(this, args); };
  }

  /** choose a cell size for `n` figures that are each about `need` screen pixels across */
  begin(n, need, night) {
    let i = SIZES.findIndex((s) => s >= need);
    if (i < 0) i = SIZES.length - 1;
    while (i > 0 && Math.floor(SHEET / SIZES[i]) ** 2 < n) i--;
    this.size = SIZES[i]; this.cols = Math.floor(SHEET / this.size); this.used = 0;
    const rows = Math.max(1, Math.min(this.cols, Math.ceil(n / this.cols)));
    for (const layer of [this.back, this.front]) { layer.resize(this.cols * this.size, rows * this.size); layer.count = 0; }
    this.max = Math.min(QUADS, this.cols * rows);
    this.tint.setRGB(1 - 0.46 * night, 1 - 0.4 * night, 1 - 0.2 * night);
  }

  /**
   * Run the game's drawing for one figure. `feet` is where its feet are in the game's own pixels,
   * `paint(ctx, split)` draws it and calls split() at the moment the body would be drawn.
   */
  cell(anchor, feet, paint) {
    if (this.used >= this.max) return;
    const n = this.used++, size = this.size, cx = (n % this.cols) * size, cy = Math.floor(n / this.cols) * size, res = size / SPAN;
    const ctx = this.ctx, scratch = this.scratch;
    if (scratch.width !== size) { scratch.width = size; scratch.height = size; }
    const wipe = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, size, size); };
    wipe();
    ctx.save();
    ctx.setTransform(res, 0, 0, res, res * (ANCHOR_X - feet[0]), res * (ANCHOR_Y - feet[1]));
    let split = false;
    this.skipFill = true;
    paint(ctx, () => {
      split = true;
      this.back.ctx.drawImage(scratch, cx, cy);
      ctx.save(); wipe(); ctx.restore();
    });
    this.skipFill = false;
    ctx.restore();
    this.front.ctx.drawImage(scratch, cx, cy);
    if (split) this.back.quad(anchor, cx, cy, size);
    this.front.quad(anchor, cx, cy, size);
  }

  end() { this.back.show(); this.front.show(); }
  clear() { this.back.count = 0; this.front.count = 0; this.back.show(); this.front.show(); }
  dispose() { this.back.dispose(); this.front.dispose(); }
}
