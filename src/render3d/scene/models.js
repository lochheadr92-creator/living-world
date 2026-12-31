// The table owns placements. This module owns immutable assets across world changes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mat } from './kit.js';

const parts = { house: ['body', 'roof', 'panes', 'trim'], fire: ['body', 'flame'] };
for (const species of ['oak', 'pine', 'bush']) {
  for (let i = 0; i < 3; i++) parts[species + i] = species === 'bush' ? ['body', 'fruit', 'leaves'] : ['body', 'leaves'];
}
export const figureParts = [
  'coat', 'cuff', 'wrist', 'leg', 'boot', 'skirt', 'apron', 'belt', 'sash', 'collar', 'neck', 'cloak',
  'face', 'eyes', 'mouth', 'hair', 'braid', 'beard', 'bun', 'hat', 'scarf', 'tuft', 'locks', 'buckle', 'pouch', 'brows',
];
parts.villager = figureParts;
parts.fruit_tree = ['body', 'fruit', 'leaves'];
for (const mineral of ['rock', 'outcrop', 'ore_vein']) parts[mineral] = ['body'];
const eaves = {
  house: .82, hut: .714, barn: .88, hall: 1.01, storehouse: .83, lean_to: .4,
  granary: .98, mill: .86, timber_yard: .776, bakery: .78, smithy: .84, brewery: .81,
  well: .956, chicken_cage: .48,
};
for (const type of ['hut', 'barn', 'hall', 'storehouse', 'bakery']) parts[type] = parts.house;
for (const type of Object.keys(eaves)) parts[type] ??= ['body', 'roof', 'trim'];
for (const type of ['mine', 'quarry', 'paddock']) parts[type] = ['body'];
for (const type of ['kiln', 'cellar']) parts[type] = ['body', 'trim'];
parts.food_rack = ['body', 'hung'];
export const storybook = typeof location === 'undefined' || new URLSearchParams(location.search).get('models') !== 'old';
for (const type of ['wolf', 'deer', 'goat', 'pig', 'sheep', 'cow']) parts[type] = ['body', 'foot1', 'foot2', 'foot3', 'foot4'];
parts.chicken = ['body', 'foot1', 'foot2'];
parts.supplies = 'planks bricks iron charcoal ore clay eggs bread berries fruit fish cheese milk beer flour hay wool cloth tool basket frame course'.split(' ');
parts.wares = 'cart grave sack jug logs stones hide soil ridge shoots ripe stake wall'.split(' ');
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

async function loadLevel(root, type, level, spec, material, foliage, size) {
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
    scene.userData.size = size;
    assets.set(type + level, scene);
  } catch (error) {
    console.warn('Using original table model', type, level, error);
  }
}

export async function startModels() {
  if (started || !storybook) return;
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
      for (const level of ['near', 'far']) void loadLevel(root, type, level, manifest.models[type]?.[level], material, foliage, manifest.models[type]?.size);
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
  const [width, depth] = template.userData.size ?? (type === 'house' ? [2, 2] : [1, 1]);
  model.scale.set(fw / width, 1, fd / depth);
  body.add(model);
  const u = body.userData;
  const band = model.getObjectByName('trim'), panes = model.getObjectByName('panes');
  if (band) band.material = mat(trim);
  if (panes) u.panes = [panes];
  if (type === 'fire') u.flame = model.getObjectByName('flame');
  if (type === 'food_rack') u.hung = model.getObjectByName('hung');
  if (eaves[type]) {
    u.roof = model.getObjectByName('roof');
    u.roofY = eaves[type];
    u.inner = [fw * .66, fd * .57];
    u.floorY = .04;
    u.offX = 0;
    if (type === 'lean_to') u.inner = [.5, .4];
    if (type === 'granary') { u.inner = [.8, .8]; u.floorY = .98; }
    if (type === 'bakery') { u.inner[0] = fw * .39; u.offX = -fw * .18; }
    if (type === 'timber_yard') { u.inner[0] = fw * .34; u.offX = -fw * .226; }
    if (type === 'mill') { u.inner = [.64, .64]; u.floorY = .86; }
    if (type === 'well') { u.inner = [.58, .58]; u.floorY = .4; }
  }
  if (type === 'kiln') u.smokeAt = [0, 1.15, -.1];
  if (type === 'smithy') u.smokeAt = [-fw * .25, 1.42, -fd * .145];
  if (type === 'bakery') u.smokeAt = [fw * .281, .854, .132];
  if (type === 'brewery') u.smokeAt = [.46, 1.31, -.335];
  return true;
}
