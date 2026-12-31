// One sun that follows the simulation's clock, a dim room, rain, and the glow of fires and lit homes.
import { storybook } from './models.js';
import * as THREE from 'three';
import { GAME } from '../game_api';
import { clamp, lerp, hash2 } from './util.js';
const LW = GAME, C = LW.C;

const c = (hex) => new THREE.Color(hex);
const toSun = new THREE.Vector3(), across = new THREE.Vector3(), upward = new THREE.Vector3(), aim = new THREE.Vector3();
const DAY_BG = c('#4a505c'), DUSK_BG = c('#4b3836'), NIGHT_BG = c('#10121a');
const SUN_NOON = c('#fff3df'), SUN_LOW = c('#ff9a55');
const OVERCAST = c('#9caeb9');
const MOON = c('#8fa6e8');
const SKY_DAY = c('#d6e6ff'), SKY_NIGHT = c('#7486c4'), EARTH_DAY = c('#9a7c54'), EARTH_NIGHT = c('#34323f');

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight(SKY_DAY.clone(), EARTH_DAY.clone(), 1.0); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff3df', 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.025;
    scene.add(this.sun, this.sun.target);
    this.fires = [];
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight('#ff9433', 0, 9, 1.6); scene.add(l); this.fires.push(l); }
    this.bg = DAY_BG.clone(); scene.background = this.bg;
    const n = 1400, pos = new Float32Array(n * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#bcd6ee', transparent: true, opacity: 0.45, depthWrite: false }));
    if (storybook) {
      const rgba = [];
      for (let i = 0; i < n; i++) rgba.push(.9,1,1,.65 + hash2(i,6)*.35, .8,.9,1,.035);
      g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
      this.rain.material.vertexColors = true;
      this.rain.material.opacity = .66;
    }
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
    this.night = 0;
  }

  /** view: {x, z, dist} of what the camera looks at, so shadows stay sharp there */
  update(world, view, time, still) {
    const f = LW.dayFraction(world.tick), rise = C.SUNRISE, set = C.SUNSET;
    const u = (f - rise) / (set - rise);                 // 0 at sunrise, 1 at sunset
    const up = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
    const twilight = 0.06;
    const day = clamp((Math.min(f - (rise - twilight), set + twilight - f)) / (twilight * 2), 0, 1);
    const low = clamp(1 - up * 2.2, 0, 1) * day;
    this.night = 1 - day;
    const wt = world.weather, dull = clamp(1 - 0.55 * wt.cloud - 0.25 * wt.storm, 0.5, 1);
    // The sun belongs to the world, not to the viewer: it crosses the sky with the clock and the shadows stay
    // where they are when the table is turned. At the game's own angle it keeps to the left of the picture, so
    // shadows can be seen; turned round, they fall behind things, and the soft patch under each (contact.js)
    // still seats it. At night the same light is the moon.
    const side = lerp(-1.75, lerp(-2.15, -1.3, clamp(u, 0, 1)), day);
    const az = Math.PI / 4 + side, el = lerp(0.75, lerp(0.34, 0.95, up), day);
    const half = clamp(view.dist * 0.62, 9, 56), texel = (half * 2) / 2048;
    // step the lit square in whole shadow-map cells, measured across the light, so edges do not crawl while panning
    toSun.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    across.set(0, 1, 0).cross(toSun).normalize(); upward.crossVectors(toSun, across);
    aim.set(view.x, 0, view.z);
    const a = aim.dot(across), b = aim.dot(upward);
    aim.addScaledVector(across, Math.round(a / texel) * texel - a).addScaledVector(upward, Math.round(b / texel) * texel - b);
    this.sun.target.position.copy(aim);
    this.sun.position.copy(aim).addScaledVector(toSun, 90);
    const cam = this.sun.shadow.camera;
    if (cam.right !== half) { cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 1; cam.far = 220; cam.updateProjectionMatrix(); }
    this.sun.intensity = lerp(1.15, 2.5 * dull, day);
    this.sun.color.copy(SUN_NOON).lerp(SUN_LOW, low).lerp(MOON, this.night);
    this.hemi.intensity = lerp(1.0, 1.05 - 0.2 * wt.storm, day);
    this.hemi.color.copy(SKY_NIGHT).lerp(SKY_DAY, day);
    this.hemi.groundColor.copy(EARTH_NIGHT).lerp(EARTH_DAY, day);
    this.bg.copy(NIGHT_BG).lerp(DAY_BG, day).lerp(DUSK_BG, low * 0.7);

    if (storybook) {
      const cover = day * clamp(.33*wt.cloud + .54*wt.storm, 0, 1);
      this.bg.lerp(OVERCAST, cover*.6);
      this.sun.color.lerp(OVERCAST, cover*.52);
      this.hemi.color.lerp(OVERCAST, cover*.55);
    }
    // rain: strokes falling through the space above what is being looked at
    const rain = wt.rain;
    this.rain.visible = rain > 0.03;
    if (this.rain.visible) {
      const arr = this.rain.geometry.attributes.position.array, n = Math.round(rain * 1400), span = clamp(view.dist * 1.1, 14, 70), h = clamp(view.dist * 0.5, 7, 24);
      const t = still ? 0 : time, slant = 0.12 + wt.wind * 0.35, len = h * 0.045 * (1 + wt.storm);
      for (let i = 0; i < n; i++) {
        const y = h * (1 - ((hash2(i, 9) + t * (0.8 + hash2(i, 5) * 0.4)) % 1));
        const x = view.x + (hash2(i, 3) - 0.5) * span + y * slant, z = view.z + (hash2(i, 7) - 0.5) * span, k = i * 6;
        const length = storybook ? len * (.41 + hash2(i, 11)*.68) : len;
        arr[k] = x; arr[k + 1] = y; arr[k + 2] = z; arr[k + 3] = x + length * slant; arr[k + 4] = y + length; arr[k + 5] = z;
      }
      this.rain.geometry.setDrawRange(0, n * 2);
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
  }

  /** places that glow after dark, nearest the point of view first */
  glow(spots, view, time, still) {
    const k = clamp(this.night * 1.4 + 0.08, 0, 1);
    spots.sort((a, b) => (a.x - view.x) ** 2 + (a.z - view.z) ** 2 - ((b.x - view.x) ** 2 + (b.z - view.z) ** 2));
    for (let i = 0; i < this.fires.length; i++) {
      const l = this.fires[i], s = spots[i];
      if (!s) { l.intensity = 0; continue; }
      l.position.set(s.x, s.y, s.z); l.color.set(s.colour); l.distance = s.reach;
      l.intensity = s.power * k * (still ? 1 : 0.9 + 0.1 * Math.sin(time * 11 + i * 2.3));
    }
  }
}
