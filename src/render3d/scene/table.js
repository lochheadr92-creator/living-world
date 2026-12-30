// The world as a 3D table, seen from the game's own camera angle. It reads the world and writes nothing to it.
// The camera is orthographic and matches view.ts exactly, so a point on the ground falls on the same screen pixel
// as the game's marks for it, however the table is turned or tilted.
import * as THREE from 'three';
import { Ground, smoothHeight, heightAt, seasonNow } from './ground.js';
import { Nature } from './nature.js';
import { startModels, modelCount, sharedGeometry, detail } from './models.js';
import { sync } from './kit.js';
import * as St from './structures.js';
import { makeWares } from './wares.js';
import { makeAnimal, poseAnimal, makeHalo } from './folk.js';
import { Villagers } from './villagers.js';
import { Sky } from './sky.js';
import { Dressing } from './dressing.js';
import { Contacts } from './contact.js';
import { lerp, clamp, hhColour, hash2 } from './util.js';
import { PX_GROUND } from './bodies.js';
import { view, unproject } from '../../render/iso';

/** the height of ordinary grass: the level the game's flat picture lies on */
export const PLANE = 0.16;
const BACK = 220;
const compass = () => Math.PI / 4 + view.turn;

export class Table {
  constructor(canvas, chars) {
    this.chars = chars;
    void startModels();
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.08;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 800);
    this.at = { x: 40, z: 40, dist: 40 };
    this.w = 1; this.h = 1; this.dpr = 1; this.clock = 0;
    this.scene = null; this.world = null;
    this.v = new THREE.Vector3();
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
  }

  load(world) {
    // let go of the last world's buffers, textures and shadow map
    if (this.villagers) this.villagers.dispose();
    if (this.scene) {
      this.ground.bankMap?.dispose();
      this.ground.lensWater?.dispose();
      this.ground.waterMat.dispose();
      this.ground.texture.dispose(); this.ground.grainOf.dispose();
      this.scene.traverse((o) => { if (o.geometry && !sharedGeometry(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isLight && o.shadow) o.shadow.dispose(); });
    }
    this.world = world;
    this.scene = new THREE.Scene();
    this.sky = new Sky(this.scene);
    this.ground = new Ground(world, this.gl); this.scene.add(this.ground.group);
    const root = new THREE.Group(); this.scene.add(root);
    this.nature = new Nature(root, false);
    this.maps = {}; this.group = {};
    for (const k of ['buildings', 'sites', 'plots', 'piles', 'graves', 'carts', 'animals']) { this.maps[k] = new Map(); this.group[k] = new THREE.Group(); root.add(this.group[k]); }
    this.villagers = new Villagers(root, this.chars);
    this.dressing = new Dressing(world, this.scene);
    this.contacts = new Contacts(this.scene);
    // the game's rings under whoever is picked out or pointed at: 13 picture pixels across on the ground
    const r = 13 / PX_GROUND;
    this.ring = makeHalo('#ffd678', r - 0.028, r + 0.022); this.ring.visible = false; this.scene.add(this.ring);
    this.ringHover = makeHalo('#ffffff', r - 0.018, r + 0.014); this.ringHover.visible = false; this.scene.add(this.ringHover);
    this.natureKey = ''; this.natureTick = -1e9;
    this.occupied = new Map();
    this.groundDrawn = 0;
  }

  /** put the eye where the game's flat camera is looking from */
  aim(cam) {
    const spot = unproject(cam.x, cam.y), x = spot.x, z = spot.y, yaw = compass(), pitch = view.pitch;
    const c = this.camera, unit = PX_GROUND * cam.zoom, cp = Math.cos(pitch);
    c.position.set(x + Math.sin(yaw) * cp * BACK, PLANE + Math.sin(pitch) * BACK, z + Math.cos(yaw) * cp * BACK);
    c.lookAt(x, PLANE, z);
    c.left = -this.w / 2 / unit; c.right = this.w / 2 / unit; c.top = this.h / 2 / unit; c.bottom = -this.h / 2 / unit;
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    // how much ground is in view, for keeping shadows and rain where they can be seen
    this.at.x = x; this.at.z = z; this.at.yaw = yaw;
    this.at.dist = Math.max(this.w / PX_GROUND, this.h / (PX_GROUND * Math.sin(pitch))) / cam.zoom;
  }

  /** how far up the screen, in game picture pixels, a thing standing on ground of this height is drawn */
  lift(y) { return (y - PLANE) * PX_GROUND * Math.cos(view.pitch); }
  heightUnder(x, y) { return smoothHeight(this.world, x, y); }

  /**
   * One frame. f: {cam, alpha, selected, hovered, still, dt, people: [persons the game would draw out of doors],
   * indoors: Map of building id to how many are inside}
   */
  frame(f) {
    const w = this.world, season = seasonNow(w);
    if (!f.still) this.clock += f.dt;
    this.aim(f.cam);
    this.ground.setLens(null, null);
    this.ground.paint(null, null);
    this.ground.updateWater(this.clock, f.still, false);
    this.sky.update(w, this.at, this.clock, f.still);
    this.villagers.step(w, f.alpha);
    const ctx = { time: this.clock, dt: f.dt, still: f.still, lifted: 0, occupied: f.indoors, ground: (x, y) => heightAt(w, x, y), dusk: this.sky.night > 0.25 };
    this.syncThings(ctx, f.alpha, f.cam.zoom * PX_GROUND);
    this.syncAnimals(f.alpha, f.cam.zoom * PX_GROUND);
    this.drawPeople(f);
    this.syncNature(season, f.cam.zoom * PX_GROUND);
    this.dressing.update(f.cam.zoom, this.clock, f.still);
    this.seat(f.alpha);
    this.glow(ctx, f.still);
    this.rings(f);
    this.gl.render(this.scene, this.camera);
  }

  syncThings(ctx, alpha, pixels) {
    const w = this.world, m = this.maps, g = this.group, at = (x, y) => heightAt(w, x, y);
    const trim = new Map(w.households.map((h) => [h.id, hhColour(h.color)])), trimOf = (id) => trim.get(id) || '#8d8578';
    const middle = (o, s) => o.position.set(s.x + s.w / 2, at(s.x + s.w / 2, s.y + s.h / 2), s.y + s.h / 2);
    const tile = (o, p) => o.position.set(p.x + 0.5, at(p.x + 0.5, p.y + 0.5), p.y + 0.5);
    const level = (b) => detail(b.type, pixels);
    sync(m.buildings, w.buildings, g.buildings, (b) => b.type + ':' + b.hhId + ':' + trimOf(b.hhId) + ':' + level(b), (b) => St.makeBuilding(b, trimOf(b.hhId), level(b)), (o, b) => St.updateBuilding(o, b, w, ctx));
    const kit = detail('wares', pixels), supplyKey = kit + detail('supplies', pixels);
    const draw = (kind, fallback) => kit ? (e) => makeWares(kind, e, kit) : fallback;
    sync(m.sites, w.sites, g.sites, (e) => St.siteKey(e) + supplyKey, draw('site', St.makeSite), middle);
    sync(m.plots, w.plots, g.plots, (e) => St.plotKey(e) + kit, draw('plot', St.makePlot), tile);
    sync(m.piles, w.piles, g.piles, (e) => St.pileKey(e) + supplyKey, draw('pile', St.makePile), tile);
    sync(m.graves, w.graves, g.graves, () => 'g' + kit, draw('grave', St.makeGrave), tile);
    sync(m.carts, w.carts, g.carts, (e) => St.cartKey(e) + supplyKey, draw('cart', St.makeCart), (o, c) => {
      const x = lerp(c.px, c.x, alpha), z = lerp(c.py, c.y, alpha);
      o.position.set(x, smoothHeight(w, x, z), z); o.rotation.y = -c.heading;
    });
  }

  syncAnimals(alpha, pixels) {
    const w = this.world;
    sync(this.maps.animals, w.animals, this.group.animals, (a) => a.type + detail(a.type, pixels), (a) => makeAnimal(a.type, a.id, detail(a.type, pixels)), (o, a) => {
      const x = lerp(a.px, a.x, alpha), z = lerp(a.py, a.y, alpha);
      const turn = Math.atan2(Math.sin(a.heading - a.pheading), Math.cos(a.heading - a.pheading));
      poseAnimal(o, {
        x, z, y: smoothHeight(w, x, z), heading: a.pheading + turn * alpha, time: this.villagers.simT,
        moving: a.state !== 'roam' || Math.hypot(a.x - a.px, a.y - a.py) > 0.005,
        run: a.state === 'stalk' || a.state === 'retreat', stalk: a.state === 'stalk', lunge: a.state === 'stalk' && a.cooldown > 0,
      });
    });
  }

  drawPeople(f) {
    const w = this.world, z = f.cam.zoom;
    const people = f.people.map((p) => {
      // the game's own spacing, so that people at one fire or one bush do not stand inside each other
      const at = this.villagers.spot(p);
      return { p, x: at.x, z: at.y, y: smoothHeight(w, at.x, at.y) };
    });
    const unit = PX_GROUND * z, v = this.v, yaw = compass(), pitch = view.pitch;
    this.villagers.draw(people, {
      paint: true,
      close: unit * 0.88 >= 120,
      pixelsPerUnit: unit * this.dpr,
      seen: [this.w, this.h, f.cam.x, f.cam.y, z, yaw, pitch].map((n) => n.toFixed(3)).join(),
      night: this.sky.night,
      inView: (o) => { v.set(o.x, o.y + 0.4, o.z).project(this.camera); return Math.abs(v.x) < 1 + 140 / this.w && Math.abs(v.y) < 1 + 140 / this.h; },
      // larger is farther from the eye
      distance: (o) => -(o.x * Math.sin(yaw) + o.z * Math.cos(yaw)),
      angles: () => ({ yaw, pitch }),
    });
    this.standing = new Map(people.map((q) => [q.p.id, q]));
  }

  syncNature(season, pixels) {
    const level = pixels >= 60 ? 'near' : 'far';
    const w = this.world, key = level + modelCount() + season.name + Math.round(season.blend * 4);
    if (key === this.natureKey && w.tick - this.natureTick < 40 && w.tick >= this.natureTick) return;
    this.natureKey = key; this.natureTick = w.tick;
    // felled trees leave clear ground in the game, so no stumps are drawn
    this.nature.draw(w.sources, [], season, (x, y) => Math.max(heightAt(w, x, y), -0.34), level);
    this.seatStill();
  }

  /** the soft dark patch under what stands still: buildings, trees, bushes and stones */
  seatStill() {
    const w = this.world, list = [];
    const under = { tree: 0.75, fruit_tree: 0.7, berry_bush: 0.68, rock: 0.62, outcrop: 1.05, ore_vein: 1.05 };
    for (const s of w.sources) {
      let size = under[s.type];
      if (!size) continue;
      if (s.type === 'tree') size *= s.amount <= 0 && s.growth >= 1 ? 0.4 : 0.35 + 0.65 * clamp(s.growth === undefined ? 1 : s.growth, 0, 1);
      // the same small offset the plants are set down with (nature.js)
      const x = s.x + 0.5 + (hash2(s.id | 0, 1) - 0.5) * 0.36, z = s.y + 0.5 + (hash2(s.id | 0, 2) - 0.5) * 0.36;
      list.push([x, heightAt(w, s.x + 0.5, s.y + 0.5), z, size, size]);
    }
    for (const b of w.buildings) {
      if (b.type === 'fire') continue;
      const x = b.x + b.w / 2, z = b.y + b.h / 2;
      list.push([x, heightAt(w, x, z), z, b.w * 1.35, b.h * 1.35]);
    }
    for (const p of w.piles) list.push([p.x + 0.5, heightAt(w, p.x + 0.5, p.y + 0.5), p.y + 0.5, 0.8, 0.8]);
    this.contacts.set('still', list);
  }

  /** and under whoever and whatever is moving */
  seat(alpha) {
    const w = this.world, list = [];
    for (const q of this.standing.values()) list.push([q.x, q.y, q.z, 0.42, 0.42]);
    for (const list2 of [w.animals, w.carts]) for (const a of list2) {
      const x = lerp(a.px, a.x, alpha), z = lerp(a.py, a.y, alpha);
      list.push([x, smoothHeight(w, x, z), z, 0.8, 0.62, -a.heading]);
    }
    this.contacts.set('moving', list);
  }

  glow(ctx, still) {
    const w = this.world, spots = [];
    for (const b of w.buildings) {
      const x = b.x + b.w / 2, z = b.y + b.h / 2, y = heightAt(w, x, z);
      if (b.type === 'fire' && b.fuel > 0) spots.push({ x, z, y: y + 0.8, colour: '#ff9433', power: 9, reach: 10 });
      else if (b.hearth && b.hearth.fuel > 0) spots.push({ x, z, y: y + 0.9, colour: '#ffb25a', power: 3.5, reach: 5 });
      else if (this.sky.night > 0.25 && ctx.occupied.get(b.id)) spots.push({ x, z: b.y + b.h + 0.2, y: y + 0.5, colour: '#ffc272', power: 1.6, reach: 3.5 });
    }
    this.sky.glow(spots, this.at, this.clock, still);
  }

  rings(f) {
    const w = this.world;
    const place = (ring, id) => {
      const e = id ? w.byId.get(id) : null;
      let spot = null;
      if (e && e.ent === 'person') spot = this.standing.get(id);
      else if (e && (e.ent === 'animal' || e.ent === 'cart')) {
        const x = lerp(e.px, e.x, f.alpha), z = lerp(e.py, e.y, f.alpha);
        spot = { x, z, y: smoothHeight(w, x, z) };
      }
      ring.visible = !!spot;
      if (spot) ring.position.set(spot.x, spot.y + 0.02, spot.z);
    };
    place(this.ring, f.selected);
    place(this.ringHover, f.hovered === f.selected ? 0 : f.hovered);
    if (this.ring.visible) this.ring.material.opacity = 0.75 + 0.2 * Math.sin(this.clock * 4);
  }

  info() { const i = this.gl.info; return { dressing: this.dressing ? this.dressing.info().pieces : 0, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, figures: this.villagers ? this.villagers.stats() : null }; }

  dispose() {
    if (this.villagers) this.villagers.dispose();
    this.gl.dispose();
  }
}
