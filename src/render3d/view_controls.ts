// Turning and tilting the table: Shift and drag (or middle-drag), Q and E to turn, R and V to tilt, and buttons
// added under the game's own rail. Left and right drag pan, as in the game. The camera keeps looking at the
// same spot while the view moves round it.
import type { Game } from '../app/game';
import { HOME_PITCH, MAX_PITCH, MIN_PITCH, project, setView, unproject, view } from '../render/iso';

const DEG = Math.PI / 180;
const CSS = `
.rail .table-view { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; width: 58px; padding-top: 4px; border-top: 1px solid rgba(255,255,255,.14); }
.rail .table-view button { height: 28px; min-width: 0; padding: 0; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--muted); font: 600 15px/1 system-ui, sans-serif; }
.rail .table-view button:hover { background: var(--glass-hi-2); color: var(--text); }
.rail .table-view .table-reset { grid-column: 1 / -1; font-size: 11px; }
@media (max-width: 860px), (max-height: 620px) { .rail .table-view { width: 44px; } }
@media (max-width: 600px) and (orientation: portrait) {
  #ui .rail .table-view { display: flex; width: auto; padding: 0 0 0 4px; border-top: 0; border-left: 1px solid rgba(255,255,255,.14); }
  #ui .rail .table-view button { width: 32px; height: 34px; }
  /* there is room beside the paused mark for turning only */
  #ui .rail .table-view button:nth-child(n+3) { display: none; }
}`;

export class ViewControls {
  private goal = { turn: 0, pitch: HOME_PITCH };
  private held = new Set<string>();
  private drag: { id: number; x: number; y: number } | null = null;
  private box: HTMLElement | null = null;
  private style: HTMLStyleElement;
  private offs: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private game: Game) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.appendChild(this.style);

    const on = (target: EventTarget, type: string, fn: (e: any) => void) => {
      target.addEventListener(type, fn, true);
      this.offs.push(() => target.removeEventListener(type, fn, true));
    };
    // caught before the game's own handlers, so that a turning drag does not also move the camera or pick something
    on(window, 'pointerdown', (e: PointerEvent) => {
      if (e.target !== this.canvas || !(e.button === 1 || (e.button === 0 && e.shiftKey))) return;
      e.preventDefault();
      e.stopPropagation();
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.game.hover = null;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a made-up pointer in a test */ }
    });
    on(window, 'pointermove', (e: PointerEvent) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      e.stopPropagation();
      // the button came up without saying so (another window took over): stop turning, or panning stays dead
      if (!e.buttons) { this.drag = null; return; }
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.goal.turn = view.turn - dx * 0.4 * DEG;
      this.goal.pitch = clampPitch(view.pitch + dy * 0.25 * DEG);
      this.apply(this.goal.turn, this.goal.pitch);
    });
    const release = (e: PointerEvent) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      e.stopPropagation();
      this.drag = null;
    };
    on(window, 'pointerup', release);
    on(window, 'pointercancel', release);
    on(window, 'keydown', (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable))) return;
      const k = e.key.toLowerCase();
      if (k === 'q' || k === 'e' || k === 'r' || k === 'v') this.held.add(k);
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.held.delete(e.key.toLowerCase()));
    on(window, 'blur', () => this.held.clear());
  }

  /** jump straight to an angle, for the checks run against this page */
  set(turn: number, pitch: number): void {
    this.goal.turn = turn;
    this.goal.pitch = clampPitch(pitch);
    this.apply(this.goal.turn, this.goal.pitch);
  }

  private turnBy(step: number): void {
    const size = 45 * DEG;
    this.goal.turn = Math.round((this.goal.turn + step * size) / size) * size;
  }

  private tiltBy(step: number): void {
    this.goal.pitch = clampPitch(this.goal.pitch + step * 10 * DEG);
  }

  private reset(): void {
    const whole = 2 * Math.PI;
    this.goal.turn = Math.round(view.turn / whole) * whole;
    this.goal.pitch = HOME_PITCH;
  }

  /** the rail belongs to the game's UI, which is built after the renderer, so the buttons join it when it is there */
  private mount(): void {
    if (this.box?.isConnected) return;
    const rail = document.querySelector('nav.rail');
    if (!rail) return;
    const box = document.createElement('div');
    box.className = 'table-view';
    const button = (text: string, label: string, act: () => void, extra = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.className = extra;
      b.setAttribute('aria-label', label);
      b.setAttribute('data-tip', label);
      b.addEventListener('click', act);
      box.appendChild(b);
    };
    button('\u21ba', 'Turn left (Q, or Shift-drag)', () => this.turnBy(-1));
    button('\u21bb', 'Turn right (E, or Shift-drag)', () => this.turnBy(1));
    button('\u25b2', 'Look from higher (R)', () => this.tiltBy(1));
    button('\u25bc', 'Look from lower (V)', () => this.tiltBy(-1));
    button('Reset', 'The game\u2019s own angle', () => this.reset(), 'table-reset');
    rail.appendChild(box);
    this.box = box;
  }

  update(dt: number): void {
    this.mount();
    const turning = (this.held.has('e') ? 1 : 0) - (this.held.has('q') ? 1 : 0);
    const tilting = (this.held.has('r') ? 1 : 0) - (this.held.has('v') ? 1 : 0);
    const step = Math.min(dt, 0.1);
    if (turning || tilting) {
      this.goal.turn = view.turn + turning * 90 * DEG * step;
      this.goal.pitch = clampPitch(view.pitch + tilting * 35 * DEG * step);
      this.apply(this.goal.turn, this.goal.pitch);
      return;
    }
    let turn = this.goal.turn, pitch = this.goal.pitch;
    if (!this.game.viewer.reducedMotion && (Math.abs(turn - view.turn) > 0.002 || Math.abs(pitch - view.pitch) > 0.002)) {
      const k = 1 - Math.exp(-10 * step);
      turn = view.turn + (turn - view.turn) * k;
      pitch = view.pitch + (pitch - view.pitch) * k;
    }
    this.apply(turn, pitch);
  }

  /** change the angle, keeping the same spot of ground in the middle of the view */
  private apply(turn: number, pitch: number): void {
    if (turn === view.turn && pitch === view.pitch) return;
    const g = this.game, cam = g.camera;
    const shift = g.viewInsetRight / 2 / cam.zoom; // the open inspector moves the middle of what can be seen
    const middle = unproject(cam.x - shift, cam.y);
    const flying = g.fly ? unproject(g.fly.x, g.fly.y) : null;
    setView(turn, pitch);
    const m = project(middle.x, middle.y);
    cam.x = m.sx + shift;
    cam.y = m.sy;
    if (g.fly && flying) {
      const f = project(flying.x, flying.y);
      g.fly.x = f.sx;
      g.fly.y = f.sy;
    }
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.box?.remove();
    this.style.remove();
  }
}

const clampPitch = (p: number) => Math.max(MIN_PITCH, Math.min(MAX_PITCH, p));
