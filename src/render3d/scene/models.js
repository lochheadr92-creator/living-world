// The table owns placements. This module owns immutable assets across world changes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mat } from './kit.js';

const parts = { house: ['body', 'roof', 'panes', 'trim'], fire: ['body', 'flame'] };
for (const species of ['oak', 'pine', 'bush']) {
  for (let i = 0; i < 3; i++) parts[species + i] = ['body', 'leaves'];
}
export const figureParts = [
  'coat', 'cuff', 'wrist', 'leg', 'boot', 'skirt', 'apron', 'belt', 'sash', 'collar', 'neck', 'cloak',
  'face', 'eyes', 'mouth', 'hair', 'braid', 'beard', 'bun', 'hat', 'scarf', 'tuft', 'locks', 'buckle', 'pouch', 'brows',
];
parts.villager = figureParts;
parts.fruit_tree = ['body', 'leaves'];
for (const mineral of ['rock', 'outcrop', 'ore_vein']) parts[mineral] = ['body'];
const assets = new Map();
const shared = new WeakSet();
export const sharedGeometry = (geometry) => shared.has(geometry);
const flames = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const modelPart = (type, level, name) => assets.get(type + level)?.getObjectByName(name);
export const modelCount = () => assets.size;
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

async function loadLevel(root, type, level, spec, material, foliage) {
  try {
    const { scene } = await new GLTFLoader().loadAsync(new URL(spec.file, root).href);
    const names = type === 'villager' && level === 'far' ? figureParts.slice(0, -3) : parts[type];
    const meshes = names.map((name) => scene.getObjectByName(name));
    if (!meshes.every((m) => m?.isMesh && m.geometry.attributes.uv && m.geometry.attributes.color)) {
      throw new Error('Missing model part or surface attributes');
    }
    for (const mesh of meshes) {
      shared.add(mesh.geometry);
      mesh.material = mesh.name === 'flame' ? flames : mesh.name === 'leaves' ? foliage : material;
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
    let foliage;
    try {
      const map = await new THREE.TextureLoader().loadAsync(new URL(manifest.foliage, root).href);
      map.flipY = false;
      map.colorSpace = THREE.SRGBColorSpace;
      foliage = new THREE.MeshStandardMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide, vertexColors: true });
    } catch (error) {
      console.warn('Using original trees and bushes', error);
    }
    for (const type of Object.keys(parts)) {
      if (!foliage && parts[type].includes('leaves')) continue;
      for (const level of ['near', 'far']) void loadLevel(root, type, level, manifest.models[type]?.[level], material, foliage);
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
