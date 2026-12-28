// The 3D picture. It stands where the flat Renderer stands and replaces only what is drawn: camera easing, follow,
// keyboard and pointer input, picking, names, speech, intention badges, lenses and paths are the flat renderer's own
// code, inherited or called unchanged. The world is drawn as a 3D table on a canvas underneath (./scene).
// It reads the world and never writes it. See docs/TABLE_VIEW.md.
import type { Game } from '../app/game';
import { Renderer } from '../render/renderer';
import { isDrawnPerson } from '../render/characters';
import { flatUnproject, project, view } from '../render/iso';
import { TerrainPainter } from '../render/terrain';
import { drawStoryLens } from '../render/tells';
import { hasHabitation, indoorHome } from '../sim/habitation';
import type { Person } from '../sim/types';
import { Table } from './scene/table.js';
import { ViewControls } from './view_controls';

export class TableRenderer extends Renderer {
  private table!: Table;
  private overlay!: HTMLCanvasElement;
  private frameDt!: number;
  private controls!: ViewControls;
  private below!: HTMLCanvasElement;
  private note: HTMLElement | null = null;

  constructor(canvas: HTMLCanvasElement, game: Game) {
    // the game's canvas goes on top and keeps the pointer, see-through so that the table shows underneath
    super(canvas, game, { seeThrough: true });
    const below = document.createElement('canvas');
    below.id = 'table';
    below.setAttribute('aria-hidden', 'true');
    below.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    canvas.parentNode!.insertBefore(below, canvas);
    this.below = below;
    this.overlay = canvas;
    this.frameDt = 0;
    try {
      this.table = new Table(below, this.chars);
    } catch (err) {
      below.remove();
      super.destroy();
      throw err;
    }
    this.table.resize(this.w, this.h, this.dpr);
    this.controls = new ViewControls(canvas, game);
    this.note = null;
    // a phone can take the graphics context away while the app is in the background; say so until it comes back
    below.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.note ??= showNote(canvas, 'The 3D view lost its graphics. It should come back by itself; if not, reload.');
    });
    below.addEventListener('webglcontextrestored', () => {
      this.note?.remove();
      this.note = null;
    });
  }

  override resize(): void {
    super.resize();
    // the flat renderer's constructor calls this before the table exists
    this.table?.resize(this.w, this.h, this.dpr);
  }

  override destroy(): void {
    super.destroy();
    this.controls.destroy();
    this.table.dispose();
    this.note?.remove();
    this.below.remove();
  }

  override frame(dt: number): void {
    this.frameDt = dt;
    this.controls.update(dt);
    super.frame(dt);
  }

  /** what the 3D side is holding, for checks run against the page */
  tableInfo(): unknown {
    return this.table.info();
  }

  // the game's frame() has already moved the camera when this is called
  protected override draw(): void {
    const { ctx, w, h, dpr, game } = this;
    const world = game.world;
    if (this.worldRef !== world) {
      this.worldRef = world;
      this.terrain = new TerrainPainter(world);
      this.fx.reset();
      this.life.reset();
      this.chars.resetWorld();
      this.cues.reset();
      this.heads.clear();
      this.speechCache.clear();
      this.speechSlots.clear();
      this.speechLevel = undefined;
      this.lastSim = game.simTime();
      this.table.load(world);
    }
    const cam = game.camera;
    const z = cam.zoom;
    const alphaT = game.renderAlpha;
    const simT = game.simTime();
    const dSim = simT - this.lastSim;
    if (dSim < 0 || dSim > 1.5) this.chars.noteCut();
    this.lastSim = simT;
    const hoverId = game.hover?.id ?? 0;

    // ── the table ──
    const people: Person[] = [];
    const residents = new Map<number, Person[]>();
    const hidden = new Set<number>();
    for (const p of world.persons) {
      const home = indoorHome(world, p);
      if (home) {
        hidden.add(p.id);
        const group = residents.get(home.id) ?? [];
        group.push(p);
        residents.set(home.id, group);
      } else if (isDrawnPerson(world, p, alphaT)) people.push(p);
    }
    const indoors = new Map([...residents].map(([id, group]) => [id, group.length]));
    this.table.frame({ cam, alpha: alphaT, selected: game.selectedId, hovered: hoverId, still: game.viewer.reducedMotion, dt: this.frameDt, people, indoors });
    this.drawnCount = people.length + world.animals.length + world.buildings.length + world.sources.length;

    // where names and speech hang: the game's head point, moved by the height of the ground under the person
    this.heads.clear();
    for (const [id, head] of this.table.villagers.heads) {
      const q = this.table.standing.get(id);
      if (!q) continue;
      const up = this.table.lift(q.y);
      if (head.lying) {
        // someone lying down: the head is away along the ground, so it turns with the ground
        const along = flatUnproject(head.dx, head.dy), at = project(q.x + along.x, q.z + along.y);
        this.heads.set(id, { x: at.sx, y: at.sy - up });
      } else {
        const at = project(q.x, q.z);
        this.heads.set(id, { x: at.sx + head.dx, y: at.sy + head.dy * view.rise - up });
      }
    }

    // ── the game's marks, on the see-through canvas ──
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (w / 2 - cam.x * z), dpr * (h / 2 - cam.y * z));
    this.cues.update(world, simT);
    this.cues.draw(ctx, world, alphaT, simT);
    const followed = game.selectedId ? world.byId.get(game.selectedId) : undefined;
    if (followed && followed.ent === 'person' && followed.alive) drawStoryLens(ctx, world, followed, alphaT, simT);
    for (const p of people) {
      if (p.pose !== 'sleep') continue;
      const hd = this.heads.get(p.id);
      if (hd) this.drawZzz(ctx, hd.x, hd.y, simT, p.id);
    }
    // sleepers who are indoors: "z" and the count over the roof
    const onRoof = new Map<number, number>();
    for (const p of world.persons) {
      if (!hidden.has(p.id)) continue;
      const hut = indoorHome(world, p);
      if (!hut) continue;
      const n = onRoof.get(hut.id) ?? 0;
      onRoof.set(hut.id, n + 1);
      const roof = project(hut.x + hut.w / 2, hut.y + hut.h / 2);
      const hx = roof.sx + (n - 0.5) * 14;
      const hy = roof.sy - (hut.type === 'house' ? 94 : 70) * view.rise;
      if (p.pose === 'sleep') this.drawZzz(ctx, hx, hy, simT, p.id);
      if (hasHabitation(world) && n === 0) {
        const group = residents.get(hut.id) ?? [];
        const selected = group.find((person) => person.id === game.selectedId);
        ctx.save();
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#203027'; ctx.fillStyle = '#fff6ce';
        const doing = selected?.activity?.kind === 'give' && selected.activity.phase === 'work'
          ? 'Handing over · ' : selected?.pose === 'eat' ? 'Eating · ' : '';
        const label = doing + group.length + ' inside';
        const center = hx - (n - 0.5) * 14;
        ctx.strokeText(label, center, hy); ctx.fillText(label, center, hy);
        ctx.restore();
      }
      if (p.id === game.selectedId) this.heads.set(p.id, { x: hasHabitation(world) ? hx - (n - 0.5) * 14 : hx, y: hy - 14 });
    }
    this.drawWorldOverlays(world, alphaT, simT, hoverId);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawScreenOverlays(world, hoverId);
  }
}

function showNote(canvas: HTMLCanvasElement, text: string): HTMLElement {
  const note = document.createElement('p');
  note.textContent = text;
  note.style.cssText = 'position:fixed;left:16px;right:16px;top:40%;z-index:50;margin:0;text-align:center;color:#f3ead6;font:15px/1.5 system-ui,sans-serif';
  canvas.parentNode!.appendChild(note);
  return note;
}
