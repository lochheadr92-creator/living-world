// The app controller: owns the world, the fixed-timestep clock and view state (selection, camera, overlays).
import { observeExperiment } from './experiment_report';
declare const __EXPERIMENT_REVISION__: string;
import { selectedWater } from '../sim/inspect_water';
import { selectedFlood } from '../sim/inspect_flood';
// It knows nothing about canvases or DOM, so it is unit-testable and the simulation can never depend on frame rate.
import { TPS } from '../sim/constants';
import { createWorld, defaultSettings } from '../sim/factory';
import { CURRENT_RULES_VERSION } from '../sim/rulesversion';
import { hashWorld, stepWorld } from '../sim/world';
import { project } from '../render/iso';
import type { SceneId, Settings, World } from '../sim/types';
import { viewerPreferences, type ViewerPreferences, type ViewRect } from './viewer';
import type { FrameFault, FrameStage } from './frameloop';

export const SPEEDS = [0.5, 1, 2, 4, 8, 16] as const;
export const MAX_STEPS_PER_FRAME = 40;
/**
 * Real milliseconds a frame may spend running ticks before it stops to draw. A frame that is owed a tick always runs one, however long
 * it takes, and may run a smooth 60 fps frame's share past this limit while the whole frame, drawing included, stays inside FRAME_MS.
 * Counting ticks alone let a heavy world (Huge at 16x) spend 40 ticks, over a third of a second, in every frame, so the page answered
 * three times a second; always letting the smooth share through did the same in an old world, at 4 ticks of 73 ms.
 * What is owed past this is given up and counted, like a stall: the world slows down instead of the page freezing.
 */
export const MAX_STEP_MS = 12;
/** 20 frames a second. Measured on 24 December 2026: with a flat 12 ms, a day-60 town at 16x lost a third of its speed to go from 18 to 23 */
export const FRAME_MS = 50;
/** the longest stretch of real time one frame may account for; a longer gap (hidden tab, a stalled frame) is a stall, not a debt */
export const MAX_FRAME_DT = 0.25;
/** real seconds over which the achieved playback rate is measured */
export const STATS_WINDOW = 2;
/** real seconds for which a skipped stretch of world time is still reported as recent */
export const RECENT_DROP_WINDOW = 15;

export interface PlaybackStats {
  playing: boolean;
  /** the speed multiplier asked for */
  requested: number;
  /** the multiplier actually achieved over the last couple of seconds of real time (0 while paused) */
  achieved: number;
  /** ticks of world time that real time owed but the clock deliberately gave up on (stalls and overload), in total */
  dropped: number;
  /** the part of that given up within the last RECENT_DROP_WINDOW seconds of playing */
  recentDropped: number;
  /** true when the clock is visibly not keeping up */
  behind: boolean;
  /** ticks run in the most recent frame */
  lastFrameTicks: number;
}

export interface Overlays {
  /** show each person's sensing radius (selected person only unless 'all') */
  perception: boolean;
  /** show walking paths */
  paths: boolean;
  /** show small icons of what everyone is currently doing */
  intentions: boolean;
  /** show the selected person's remembered places, faded by age */
  knowledge: boolean;
  /** show name labels for everyone */
  labels: boolean;
}

export interface CameraState {
  /** centre of the view in isometric screen-space pixels (zoom 1) */
  x: number;
  y: number;
  zoom: number;
}

export type GameEvent = 'beforeWorldChange' | 'restart' | 'play' | 'speed' | 'select' | 'overlay' | 'viewer' | 'follow' | 'scene' | 'debug' | 'step' | 'fault';

/** around each tick the clock runs (an outside driver's hooks, src/app/inhabit.ts); `afterTick` returning false ends the frame's stepping */
export interface TickHooks {
  /** false: this tick must not be run at all (a driver is waiting for an answer and the world has to hold still) */
  beforeTick?: () => boolean | void;
  afterTick?: () => boolean;
}

export class Game {
  world: World;
  settings: Settings;
  playing = true;
  speed = 1;
  /** fractional ticks owed (0..1): the renderer interpolates between the previous and current tick by this much */
  alpha = 0;
  private acc = 0;
  /** real milliseconds the last frame spent running ticks */
  private lastStepMs = 0;
  selectedId = 0;
  following = false;
  debug = false;
  overlays: Overlays = { perception: false, paths: false, intentions: false, knowledge: false, labels: false };
  viewer = viewerPreferences();
  /** Actual visible panel rectangles in CSS screen pixels, maintained by the UI. Derived, never saved with the world. */
  viewOcclusions: ViewRect[] = [];
  camera: CameraState = { x: 0, y: 0, zoom: 1 };
  /** entity currently under the mouse pointer (set by the canvas input handler) and where on screen */
  hover: { id: number; px: number; py: number } | null = null;
  /** requested smooth camera move (consumed by the renderer) */
  fly: { x: number; y: number; zoom: number | null } | null = null;
  /** screen pixels along the right edge hidden by an open panel (the inspector): the camera aims at the middle of what is left. Presentation only. */
  viewInsetRight = 0;
  /** ticks executed during the most recent frame (for the debug readout) */
  lastFrameTicks = 0;
  /** wall-time driven tween used only to ease a manual single step */
  stepEase = 1;
  /** ticks the clock gave up on (see PlaybackStats.dropped) */
  droppedTicks = 0;
  /** hooks around each tick run by the clock (play and single step); none unless a driver installs them */
  tickHooks: TickHooks | null = null;
  /** real time in milliseconds, for the per-frame stepping budget only (tests replace it); the world never reads it */
  clock: () => number = () => performance.now();
  /** the latest frame stage that threw since this world began (src/app/frameloop.ts); a world fault also stops the autosave. Never saved */
  fault: FrameFault | null = null;
  /** the world stands still for a moment while a copy of it is taken (src/app/background_save.ts); frames are still drawn. Never saved */
  holding = false;
  /** true once the world's own clock has thrown in this world: its state may be part-way through a tick */
  worldFaulted = false;
  private faultsLogged = new Set<string>();
  private recent: { dt: number; ticks: number }[] = [];
  /** real seconds spent playing, and when (on that clock) ticks were given up, for the "recent" part of the report */
  private playClock = 0;
  private dropLog: { at: number; n: number }[] = [];
  private observer?: ReturnType<typeof observeExperiment>;
  private listeners = new Set<(e: GameEvent) => void>();

  constructor(settings?: Partial<Settings>) {
    this.settings = { ...defaultSettings(), dynamics: 'rich', rulesVersion: CURRENT_RULES_VERSION, ...settings };
    this.world = createWorld(this.settings);
    this.attachExperimentalObserver();
    this.settings = { ...this.world.settings };
  }

  private attachExperimentalObserver(): void {
    this.observer?.stop();
    this.observer = this.world.settings.experiment ? observeExperiment(this.world,
      typeof __EXPERIMENT_REVISION__ === 'string' ? __EXPERIMENT_REVISION__ : 'revision unavailable') : undefined;
  }

  experimentalReport() {
    return this.observer?.report(this.worldFaulted ? 'simulation fault' : 'viewer export') ?? null;
  }

  setViewer(patch: Partial<ViewerPreferences>): void {
    this.viewer = viewerPreferences({ ...this.viewer, ...patch });
    this.emit('viewer');
  }

  // ── time ──
  /** Advance by real elapsed seconds. Returns how many simulation ticks ran. */
  advance(dt: number): number {
    // the eased single-step tween is purely visual and uses wall time
    if (this.stepEase < 1) this.stepEase = Math.min(1, this.stepEase + dt / 0.16);
    if (!this.playing) {
      this.lastFrameTicks = 0;
      this.recent.length = 0;
      return 0;
    }
    const real = Math.max(dt, 0);
    if (this.holding) {
      // the time is not played and not owed; the speed readout sees it
      this.lastFrameTicks = 0;
      this.lastStepMs = 0;
      this.recent.push({ dt: real, ticks: 0 });
      return 0;
    }
    let owed = Math.min(real, MAX_FRAME_DT);
    if (real > MAX_FRAME_DT) {
      // a stall (hidden tab, a long frame): the world does not run to catch up. The time is simply not played, and counted.
      this.giveUp((real - MAX_FRAME_DT) * this.speed * TPS);
      this.acc = 0;
      owed = MAX_FRAME_DT;
    }
    this.playClock += Math.min(real, MAX_FRAME_DT);
    this.acc += owed * this.speed * TPS;
    let n = Math.floor(this.acc);
    if (n > MAX_STEPS_PER_FRAME) {
      this.giveUp(n - MAX_STEPS_PER_FRAME);
      n = MAX_STEPS_PER_FRAME;
      this.acc = this.acc % 1; // too far behind: skip the backlog rather than spiral
    } else this.acc -= n;
    let ran = 0;
    // one tick is always run; after it, the frame stops once it has spent MAX_STEP_MS stepping, or for a smooth frame's share once
    // that would make the whole frame longer than FRAME_MS, going by what the last one spent on everything else
    const smooth = Math.ceil((this.speed * TPS) / 60) + 1;
    const room = Math.max(MAX_STEP_MS, FRAME_MS - (real * 1000 - this.lastStepMs));
    const started = this.clock();
    for (let i = 0; i < n; i++) {
      if (ran > 0 && this.clock() - started >= (ran < smooth ? room : MAX_STEP_MS)) {
        this.giveUp(n - ran);
        break;
      }
      if (this.tickHooks?.beforeTick?.() === false) {
        // a driver is holding the clock: not one tick runs, however fast the speed is set or how often play is pressed
        this.acc = 0;
        break;
      }
      this.tickOnce();
      ran++;
      if (this.tickHooks?.afterTick && !this.tickHooks.afterTick()) {
        // the driver has taken the clock (it pauses to wait for an answer): the rest of this frame is not played
        this.acc = 0;
        break;
      }
    }
    this.lastStepMs = this.clock() - started;
    n = ran;
    this.alpha = this.acc;
    this.lastFrameTicks = n;
    this.recent.push({ dt: real, ticks: n });
    let span = 0;
    for (let i = this.recent.length - 1; i >= 0; i--) {
      span += this.recent[i].dt;
      if (span > STATS_WINDOW) {
        this.recent.splice(0, i);
        break;
      }
    }
    return n;
  }

  /** A frame stage threw (src/app/frameloop.ts): pause, keep what happened for the interface, and log each distinct fault once. */
  reportFault(stage: FrameStage, error: unknown): void {
    const message = error instanceof Error ? error.message || error.name : String(error);
    // the world's own fault is the one that matters: a picture that then fails to draw that world does not replace it
    if (!(this.fault?.stage === 'world' && stage !== 'world')) this.fault = { stage, message, tick: this.world.tick };
    if (stage === 'world') this.worldFaulted = true;
    const key = `${stage}:${message}`;
    if (!this.faultsLogged.has(key)) {
      this.faultsLogged.add(key);
      console.error(`[loop] the ${stage} stage threw at tick ${this.world.tick}; the world is paused`, error);
    }
    this.setPlaying(false);
    this.emit('fault');
  }

  /** the interface has shown the fault and the viewer dismissed it; a world fault still keeps the autosave off */
  clearFault(): void {
    if (!this.fault) return;
    this.fault = null;
    this.emit('fault');
  }

  private forgetFault(): void {
    this.fault = null;
    this.worldFaulted = false;
    this.faultsLogged.clear();
  }

  private giveUp(ticks: number): void {
    this.droppedTicks += ticks;
    this.dropLog.push({ at: this.playClock, n: ticks });
    if (this.dropLog.length > 64) this.dropLog.splice(0, this.dropLog.length - 64);
  }

  /** How playback is going: the speed asked for against the speed achieved over the last couple of seconds. */
  playbackStats(): PlaybackStats {
    let dt = 0;
    let ticks = 0;
    for (const f of this.recent) {
      dt += f.dt;
      ticks += f.ticks;
    }
    const achieved = this.playing && dt > 0.2 ? ticks / dt / TPS : this.playing ? this.speed : 0;
    return {
      playing: this.playing,
      requested: this.speed,
      achieved,
      dropped: Math.round(this.droppedTicks),
      recentDropped: Math.round(this.dropLog.reduce((n, d) => (this.playClock - d.at <= RECENT_DROP_WINDOW ? n + d.n : n), 0)),
      behind: this.playing && dt > 0.5 && achieved < this.speed * 0.85,
      lastFrameTicks: this.lastFrameTicks,
    };
  }

  private tickOnce(): void {
    stepWorld(this.world);
    this.observer?.sample();
    if (this.selectedId && !this.world.byId.has(this.selectedId) && !selectedWater(this.world,this.selectedId) && !selectedFlood(this.world,this.selectedId)) {
      // the selected person died or the thing was removed
      this.selectedId = 0;
      this.following = false;
      this.emit('select');
    }
  }

  /** Run an exact number of ticks regardless of play state (tests, tools). */
  advanceTicks(n: number): void {
    for (let i = 0; i < n; i++) this.tickOnce();
    this.alpha = 0;
  }

  /** Single step while paused (or running): one tick, with a short visual ease. */
  stepOnce(): void {
    this.playing = false;
    this.acc = 0;
    if (this.tickHooks?.beforeTick?.() === false) return; // a single step cannot sneak past an unanswered decision either
    // a world that throws on a single step is faulted exactly as in continuous playback (frameloop.ts), so the save guard keeps
    // the last good save (review of 28 November 2026, finding 1: the step button bypassed reportFault and a broken world could be saved)
    try {
      this.tickOnce();
    } catch (error) {
      this.reportFault('world', error);
      return;
    }
    this.tickHooks?.afterTick?.();
    this.alpha = 1;
    this.stepEase = 0;
    this.emit('step');
    this.emit('play');
  }

  /** where the picture should be between the previous and current tick (0..1) */
  get renderAlpha(): number {
    return this.playing ? this.alpha : this.stepEase < 1 ? this.stepEase : 1;
  }

  /** continuous simulation time in seconds, for animation phases; frozen while paused */
  simTime(): number {
    return (this.world.tick + this.renderAlpha) / TPS;
  }

  setPlaying(v: boolean): void {
    if (this.playing === v) return;
    this.playing = v;
    // paused, the picture shows the latest tick in full; carrying on from there (not from "none of the next tick yet") means
    // the first frame after resuming moves on from what was on screen instead of stepping back a little
    if (v) this.acc = 1;
    this.recent.length = 0;
    this.emit('play');
  }

  togglePlay(): void {
    this.setPlaying(!this.playing);
  }

  setSpeed(s: number): void {
    this.speed = s;
    this.recent.length = 0;
    this.emit('speed');
  }

  speedUp(dir: 1 | -1): void {
    const i = SPEEDS.indexOf(this.speed as (typeof SPEEDS)[number]);
    const j = Math.min(SPEEDS.length - 1, Math.max(0, (i < 0 ? 1 : i) + dir));
    this.setSpeed(SPEEDS[j]);
  }

  // ── worlds ──
  restart(opts: Partial<Settings> = {}): void {
    // A restart creates a new current world. Explicit diagnostic settings can still request legacy rules;
    // restoring an existing save uses restoreWorld instead and never passes through this default.
    // a restart makes a NEW world: the current rules generation, whatever the world being left was running
    const { experiment: previousExperiment, ...ordinary } = this.settings;
    const next = createWorld({ ...ordinary, dynamics: 'rich', rulesVersion: CURRENT_RULES_VERSION, ...opts });
    this.emit('beforeWorldChange');
    this.settings = { ...next.settings };
    this.world = next;
    this.attachExperimentalObserver();
    this.forgetFault();
    this.acc = 0;
    this.alpha = 0;
    this.stepEase = 1;
    this.selectedId = 0;
    this.following = false;
    this.emit('restart');
    this.emit('select');
    this.emit('scene');
  }

  /** Swap in a world that was loaded from a save. */
  restoreWorld(world: World, settings: Settings): void {
    this.emit('beforeWorldChange');
    this.settings = { ...settings };
    if (world.settings.experiment) this.settings = { ...world.settings };
    else delete this.settings.experiment;
    this.world = world;
    this.attachExperimentalObserver();
    this.forgetFault();
    this.acc = 0;
    this.alpha = 0;
    this.stepEase = 1;
    this.selectedId = 0;
    this.following = false;
    this.emit('restart');
    this.emit('select');
    this.emit('scene');
  }

  loadScene(scene: SceneId): void {
    // staged scenes are small flat worlds run by the ordinary rules, whatever larger world they were started from
    this.restart({ scene, profile: undefined, ruleSet: undefined, settlementFounders: undefined });
  }

  get stateHash(): string {
    return hashWorld(this.world);
  }

  /** Smoothly move the camera to a world position (tiles). */
  flyTo(wx: number, wy: number, zoom: number | null = null): void {
    const p = project(wx, wy);
    this.fly = { x: p.sx, y: p.sy, zoom };
    this.following = false;
    this.emit('follow');
  }

  /** Select something and bring it into view. */
  focusEntity(id: number): void {
    const e = this.world.byId.get(id);
    if (!e) return;
    this.select(id);
    const pos = e.ent === 'building' || e.ent === 'site' ? { x: e.x + e.w / 2, y: e.y + e.h / 2 } : { x: (e as { x: number }).x + (e.ent === 'person' || e.ent === 'animal' ? 0 : 0.5), y: (e as { y: number }).y + (e.ent === 'person' || e.ent === 'animal' ? 0 : 0.5) };
    this.flyTo(pos.x, pos.y);
  }

  // ── selection ──
  select(id: number): void {
    if (this.selectedId === id) return;
    this.selectedId = id;
    if (!id) this.following = false;
    this.emit('select');
  }

  setFollow(v: boolean): void {
    this.following = v && this.selectedId !== 0;
    this.emit('follow');
  }

  setOverlay(key: keyof Overlays, v: boolean): void {
    this.overlays[key] = v;
    this.emit('overlay');
  }

  setDebug(v: boolean): void {
    this.debug = v;
    this.emit('debug');
  }

  // ── events ──
  subscribe(fn: (e: GameEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: GameEvent): void {
    for (const l of this.listeners) l(e);
  }
}
