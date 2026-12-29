// The game's animation, run on the table. One CharacterRenderer from the repository poses every villager exactly
// as the game does (gaits, work, talk, fire sitting, children's games, fever, loads, crowd spacing). Its bodies
// are set down in 3D (bodies.js) and its flat drawing of tools and loads is stood around them (paint.js).
import { Bodies, FIGURE, PX_GROUND, PX_UP } from './bodies.js';
import { Painter, SPAN } from './paint.js';
import { GAME } from '../game_api';
const LW = GAME;
const UNIT = FIGURE / PX_GROUND;
const TURN = Math.PI / 4; // the game looks at the world from this compass angle

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Villagers {
  /** chars: the CharacterRenderer the game's renderer owns; it calls beginFrame on it every frame */
  constructor(parent, chars) {
    this.bodies = new Bodies(parent);
    this.painter = new Painter(parent);
    chars.meshes = this.bodies.atlas;
    // turning the camera turns what the game draws: the extra spin is added only while painting the flat parts
    this.originalRig = chars.rigFor;
    const rigFor = chars.rigFor.bind(chars);
    this.spin = 0;
    chars.rigFor = (world, p, simT, alphaT) => {
      const r = rigFor(world, p, simT, alphaT);
      if (!this.spin) return r;
      const rig = r.rig.slice();
      rig[LW.RIG.SPIN] += this.spin;
      return Object.assign({}, r, { rig });
    };
    this.chars = chars;
    this.world = null; this.tops = new Map(); this.heads = new Map();
  }

  /** advance every person's animation state; call once a frame before placing anyone */
  step(world, alpha) {
    const simT = (world.tick + alpha) / LW.C.TPS;
    if (this.world !== world) { this.world = world; this.tops.clear(); this.heads.clear(); }
    this.chars.updateAll(world, alpha, simT);
    this.alpha = alpha; this.simT = simT;
  }

  /** where the game would stand this person: its own spacing for crowds and fire circles */
  spot(p) { return this.chars.visualOrigin(this.world, p, this.alpha); }

  /**
   * Draw the people.
   * people: [{p, x, y, z, facing}] where `facing` overrides the simulation's heading (sleepers under a roof)
   */
  draw(people, view) {
    const { world, chars, bodies, painter, alpha, simT } = this;
    bodies.begin(view.pixelsPerUnit, people.length);
    this.heads.clear();
    const posed = [];
    for (const who of people) {
      const p = who.p;
      this.spin = 0;
      chars.prepareMeshes(world, [p], alpha, simT, view.close ? 4 : 1);
      const pose = chars.drawPoses.get(p.id);
      if (!pose) continue;
      const turn = who.facing === undefined ? 0 : wrap(pose.heading - who.facing);
      bodies.take(who.x, who.y, who.z, turn, p.sex);
      // how tall they stand just now, for names and speech
      const head = (pose.headC[2] * 16 - pose.headC[1]) / PX_UP;
      this.tops.set(p.id, (head + 5 / PX_UP) * FIGURE);
      // the game's own head point (where names and speech hang), in the game's picture pixels
      // kept as a step from the feet, so that it can be set down again wherever a turned view puts the feet
      const lying = pose.lie > 0.5;
      this.heads.set(p.id, { lying, dx: pose.headC[0] - pose.base[0], dy: pose.headC[1] - (lying ? 6 : 6.5 * pose.sc) - pose.base[1] });
      posed.push({ who, pose, turn });
    }
    bodies.end();

    const painted = view.paint ? posed.filter((q) => view.inView(q.who)) : [];
    // while the world and the camera are both still, the last painting is still right
    let key = view.seen + '|' + world.tick + '|' + alpha.toFixed(3) + '|' + view.night.toFixed(2);
    for (const q of painted) key += '|' + q.who.p.id + ':' + q.who.x.toFixed(3) + ':' + q.who.z.toFixed(3);
    if (key === this.lastPainted) return;
    this.lastPainted = key;
    painter.begin(painted.length, SPAN * UNIT * view.pixelsPerUnit, view.night);
    // far to near, so nearer figures cover farther ones
    painted.sort((m, n) => view.distance(n.who) - view.distance(m.who));
    for (const q of painted) this.paintPerson(q, view);
    painter.end();
  }

  paintPerson({ who, turn }, view) {
    const { world, chars, alpha, simT } = this, p = who.p;
    // the camera's compass angle and tilt as seen from this figure, in the game's terms
    const eye = view.angles(who);
    this.spin = eye.yaw - TURN - turn;
    const seen = chars.projectPose(world, p, alpha, simT);
    const spin = this.spin;
    this.spin = 0;
    const lean = 2 * Math.sin(eye.pitch), lift = (2 / Math.sqrt(3)) * Math.cos(eye.pitch), ground = seen.base[2];
    const tilt = (v) => [v[0], ground * 16 + (v[2] - ground) * 16 * lean - (v[2] * 16 - v[1]) * lift, v[2]];
    const pose = Object.assign({}, seen);
    for (const k of ['hip', 'shoulderC', 'headC', 'shL', 'shR', 'hipL', 'hipR', 'handL', 'handR', 'footL', 'footR', 'kneeL', 'kneeR', 'elbowL', 'elbowR']) pose[k] = tilt(seen[k]);
    pose.S = (u, v, z) => tilt(seen.S(u, v, z));
    if (seen.shoulderGrip) {
      const { dirx, diry } = LW.screenForward(seen.fx, seen.fy);
      let beam = LW.shoulderBeam(pose.shR, pose.shR[0] - pose.shL[0], pose.shR[1] - pose.shL[1], dirx, diry, seen.stature);
      if (seen.fx + seen.fy > 0) beam = LW.shoulderBeamBehindHead(beam, dirx, diry);
      pose.shoulderGrip = beam;
      pose.handR = [beam.grip[0], beam.grip[1], pose.shR[2]];
    }
    chars.drawPoses.set(p.id, pose);
    chars.meshTiles.set(p.id, 0);

    // a rod's line runs to a place in the world, so that place is turned with the figure
    let shown = p;
    const a = p.activity;
    if (a) {
      const at = chars.visualOrigin(world, p, alpha);
      const t = this.turned(at, a.tx, a.ty, spin, lean);
      shown = Object.create(p, { activity: { value: Object.assign({}, a, { tx: t.x, ty: t.y }) } });
    }
    const atlas = this.bodies.atlas;
    this.painter.cell(who, pose.base, (ctx, split) => {
      atlas.draw = split;
      chars.draw(ctx, world, shown, alpha, simT, { selected: false, hovered: false, night: 0 }); // rings are laid on the table (table.js)
    });
  }

  /** the tile that the game would draw where (tx, ty) falls when the view is turned about `at` and tilted */
  turned(at, tx, ty, spin, lean) {
    const dx = tx - at.x, dy = ty - at.y;
    const rx = dx * Math.cos(spin) - dy * Math.sin(spin), ry = dx * Math.sin(spin) + dy * Math.cos(spin);
    const sum = at.x + at.y + (rx + ry) * lean, diff = at.x - at.y + (rx - ry);
    return { x: (sum + diff) / 2, y: (sum - diff) / 2 };
  }

  height(id) { return this.tops.get(id); }
  stats() { return { pieces: this.bodies.pieces(), cells: this.painter.used, cell: this.painter.size }; }
  dispose() { this.chars.rigFor = this.originalRig; this.bodies.dispose(); this.painter.dispose(); }
}
