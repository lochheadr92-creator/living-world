// The table owns placements. This module owns immutable assets across world changes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mat } from './kit.js';

const parts = { house: ['body', 'roof', 'panes', 'trim'], fire: ['body', 'flame'] };
const assets = new Map();
const shared = new WeakSet();
export const sharedGeometry = (geometry) => shared.has(geometry);
const flames = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
let started = false;

async function surface(root, sheets) {
  const loader = new THREE.TextureLoader();
  const [map, normalMap, orm] = await Promise.all(sheets.map((file) => loader.loadAsync(new URL(file, root).href)));
  for (const texture of [map, normalMap, orm]) texture.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: orm, aoMap: orm, vertexColors: true,
  });
}

async function loadLevel(root, type, level, spec, material) {
  try {
    const { scene } = await new GLTFLoader().loadAsync(new URL(spec.file, root).href);
    const meshes = parts[type].map((name) => scene.getObjectByName(name));
    if (!meshes.every((m) => m?.isMesh && m.geometry.attributes.uv && m.geometry.attributes.color)) {
      throw new Error('Missing model part or surface attributes');
    }
    for (const mesh of meshes) {
      shared.add(mesh.geometry);
      mesh.material = mesh.name === 'flame' ? flames : material;
      mesh.castShadow = mesh.receiveShadow = mesh.name !== 'flame';
    }
    assets.set(type + level, scene);
  } catch (error) {
    console.warn('Using original table model', type, level, error);
  }
}

export async function startModels() {
  if (started || new URLSearchParams(location.search).get('models') === 'old') return;
  started = true;
  try {
    const root = new URL('./models/', document.baseURI);
    const response = await fetch(new URL('manifest.json', root));
    if (!response.ok) throw new Error(String(response.status));
    const manifest = await response.json();
    const material = await surface(root, manifest.sheets);
    for (const type of Object.keys(parts)) {
      for (const level of ['near', 'far']) void loadLevel(root, type, level, manifest.models[type]?.[level], material);
    }
  } catch (error) {
    console.warn('Using original table models', error);
  }
}

// Every tile projects to the same width in this orthographic view.
export function detail(type, pixels) {
  const level = pixels >= 36 ? 'near' : 'far';
  return assets.has(type + level) ? level : '';
}

export function placeModel(body, type, level, fw, fd, trim) {
  const template = assets.get(type + level);
  if (!template) return false;
  const model = template.clone();
  const width = type === 'house' ? 2 : 1;
  model.scale.set(fw / width, 1, fd / width);
  body.add(model);
  const u = body.userData;
  if (type === 'house') {
    model.getObjectByName('trim').material = mat(trim);
    u.panes = [model.getObjectByName('panes')];
    u.roof = model.getObjectByName('roof');
    u.roofY = 0.82;
    u.inner = [fw * 0.66, fd * 0.57];
    u.floorY = 0.04;
    u.offX = 0;
  } else {
    u.flame = model.getObjectByName('flame');
  }
  return true;
}
