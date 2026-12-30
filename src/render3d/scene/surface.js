// The grain of the ground: blades on grass, stones on rock and worn earth, ripples on sand, fallen leaves under
// trees. One tiling picture holds the four, one in each channel, and a second small map says which tile has which.
// It is drawn in the ground's own shader, so it stays sharp close up and costs nothing when the ground is repainted.
import { storybook } from './models.js';
import * as THREE from 'three';
import { hash2 } from './util.js';

const SIZE = 512, SPAN = 4; // picture pixels, and how many tiles one picture covers

/** one channel as a grey canvas: `draw` marks it, and anything crossing an edge comes in again on the other side */
function channel(seed, draw) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, SIZE, SIZE);
  let n = 0;
  const r = () => hash2(seed, n++);
  const wrapped = (x, y, reach, paint) => {
    for (const dx of [0, -SIZE, SIZE]) for (const dy of [0, -SIZE, SIZE]) {
      if (x + dx < -reach || x + dx > SIZE + reach || y + dy < -reach || y + dy > SIZE + reach) continue;
      paint(x + dx, y + dy);
    }
  };
  draw(g, r, wrapped);
  return g.getImageData(0, 0, SIZE, SIZE).data;
}
const grey = (v, a) => `rgba(${v},${v},${v},${a === undefined ? 1 : a})`;

function grain() {
  const speckle = (g, r, n, lo, hi, size) => { for (let i = 0; i < n; i++) { g.fillStyle = grey(Math.round(lo + r() * (hi - lo)), 0.75); g.fillRect(r() * SIZE, r() * SIZE, size, size); } };
  const grass = channel(101, (g, r, wrapped) => {
    speckle(g, r, 5000, 90, 165, 3);
    g.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const x = r() * SIZE, y = r() * SIZE, len = 7 + r() * 13, a = r() * Math.PI * 2, lit = r();
      g.strokeStyle = grey(lit > 0.45 ? 158 + Math.round(r() * 62) : 68 + Math.round(r() * 48), 0.75); g.lineWidth = 1.4 + r() * 1.4;
      wrapped(x, y, len, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); g.stroke(); });
    }
  });
  const stones = channel(202, (g, r, wrapped) => {
    speckle(g, r, 6000, 80, 180, 3);
    for (let i = 0; i < 1500; i++) {
      const x = r() * SIZE, y = r() * SIZE, s = 3 + r() * r() * 13, turn = r() * 3.14, v = 95 + Math.round(r() * 140);
      wrapped(x, y, s * 2, (px, py) => {
        g.fillStyle = grey(45, 0.6); g.beginPath(); g.ellipse(px + 2, py + 2.5, s, s * 0.72, turn, 0, 6.3); g.fill();
        g.fillStyle = grey(v); g.beginPath(); g.ellipse(px, py, s, s * 0.72, turn, 0, 6.3); g.fill();
      });
    }
  });
  const sand = channel(303, (g, r, wrapped) => {
    speckle(g, r, 16000, 80, 190, 2);
    g.lineWidth = 7; g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      // ripples that close on themselves across the picture, so it tiles
      const y = (i + r() * 0.5) * (SIZE / 16), amp = 5 + r() * 9, k = 1 + Math.floor(r() * 3), ph = r() * 6.3;
      for (const [off, v] of [[0, 185], [7, 82]]) {
        for (const dy of [-SIZE, 0, SIZE]) {
          g.strokeStyle = grey(v, 0.55); g.beginPath();
          for (let x = 0; x <= SIZE; x += 8) { const py = y + off + dy + Math.sin((x / SIZE) * Math.PI * 2 * k + ph) * amp; if (x) g.lineTo(x, py); else g.moveTo(x, py); }
          g.stroke();
        }
      }
    }
  });
  const leaves = channel(404, (g, r, wrapped) => {
    speckle(g, r, 7000, 70, 160, 3);
    for (let i = 0; i < 2600; i++) {
      const x = r() * SIZE, y = r() * SIZE, s = 4 + r() * 7, turn = r() * 3.14, v = r() > 0.5 ? 150 + Math.round(r() * 90) : 50 + Math.round(r() * 60);
      wrapped(x, y, s * 2, (px, py) => { g.fillStyle = grey(v, 0.8); g.beginPath(); g.ellipse(px, py, s, s * 0.45, turn, 0, 6.3); g.fill(); });
    }
  });
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) { data[i * 4] = grass[i * 4]; data[i * 4 + 1] = stones[i * 4]; data[i * 4 + 2] = sand[i * 4]; data[i * 4 + 3] = leaves[i * 4]; }
  return data;
}

let pixels = null;
/** dress a ground material in grain. Returns {kinds, data, dispose}: fill data (W*H*4) and set kinds.needsUpdate */
export function addGrain(material, W, H, renderer) {
  if (!pixels) pixels = grain();
  const detail = new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RGBAFormat);
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.generateMipmaps = true;
  detail.anisotropy = renderer.capabilities.getMaxAnisotropy();
  detail.needsUpdate = true;
  const data = new Uint8Array(W * H * 4);
  const kinds = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  kinds.magFilter = kinds.minFilter = THREE.LinearFilter; kinds.needsUpdate = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: detail };
    shader.uniforms.kindMap = { value: kinds };
    shader.uniforms.mapTiles = { value: new THREE.Vector2(W, H) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrainAt;\nvarying float vGrainUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrainAt = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGrainUp = step(0.5, objectNormal.y);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D grainMap;
uniform sampler2D kindMap;
uniform vec2 mapTiles;
varying vec3 vGrainAt;
varying float vGrainUp;
float grainHeight = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec4 kind = texture2D(kindMap, vGrainAt.xz / mapTiles) * vGrainUp;
  vec2 at = vGrainAt.xz / ${SPAN.toFixed(1)};
  vec4 fine = texture2D(grainMap, at) - 0.5;
  // a second, turned and larger laying of the same picture breaks up the repeat
  vec4 wide = texture2D(grainMap, vec2(at.y, -at.x) * 0.31 + 0.37) - 0.5;
  float g = dot(fine, kind), w = dot(wide, kind);
  ${storybook ? `
  // Broad patches of ochre and cool green sit beneath the existing painted blades and leaf litter.
  vec2 p = vGrainAt.xz;
  float wash = sin(p.x*1.71 + sin(p.y*2.43)) * cos(p.y*1.24 - sin(p.x*2.09));
  float grass = kind.r + 0.5 * kind.a;
  diffuseColor.rgb *= 1.0 + vec3(.17, .063, -.115) * wash * grass;
  diffuseColor.rgb *= 1.0 + vec3(.12, .05, -.09) * wide.a * kind.a;
  g *= 1.23;
  grainHeight = g + .28*w;` : 'grainHeight = g;'}
  diffuseColor.rgb *= clamp(1.0 + g * 0.62 + w * 0.28, 0.55, 1.55);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // light the grain as relief: tilt the surface by how the height changes across the screen
  float h = grainHeight * 0.028;
  vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
  vec3 r1 = cross(down, normal), r2 = cross(normal, across);
  float det = dot(across, r1);
  vec3 slope = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(abs(det) * normal - slope);
}`);
  };
  material.customProgramCacheKey = () => 'ground-grain';
  return { kinds, data, dispose() { detail.dispose(); kinds.dispose(); } };
}
