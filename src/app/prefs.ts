// Small persisted preferences (localStorage). Every access is guarded: storage can be missing or blocked.
import type { ProfileName } from '../sim/profiles';
import type { Overlays } from './game';
import { viewerPreferences, type ViewerPreferences } from './viewer';
import { cleanMixer, freshMixer, type MixerLevels } from '../audio/mixer';

export interface Prefs {
  seed: string;
  harsh: boolean;
  immigration: boolean;
  /** the size of world last started: 'normal' (the village), 'large', 'huge' or 'town' */
  size: ProfileName;
  speed: number;
  overlays: Overlays;
  viewer: ViewerPreferences;
  debug: boolean;
  inspectorOpen: boolean;
  feedOpen: boolean;
  /** the top bar is folded into one thin strip (seed, play/pause, clock, head-count) */
  hudFolded: boolean;
  /** the story director (src/ui/director.ts) is on: the camera follows noteworthy happenings until the viewer takes it. Off unless asked for */
  director: boolean;
  /** recorded nature and village ambience. Off until the listener turns it on. */
  soundOn: boolean;
  /** the listener's level for each kind of sound, 0 to 1 (src/audio/mixer.ts). All full is the soundscape as mixed. Never written into the world. */
  mixer: MixerLevels;
  /** display name for the settlement. Empty shows the ordinary title. Never written into the world. */
  settlementName: string;
  /** villagers the viewer is following, at most three together with the households below */
  starredPeople: number[];
  /** households the viewer is following, sharing that same cap of three */
  starredHouseholds: number[];
}

const KEY = 'living-world:prefs:v1';

export const DEFAULT_PREFS: Prefs = {
  seed: 'meadow',
  harsh: false,
  immigration: true,
  size: 'normal',
  speed: 1,
  overlays: { perception: false, paths: false, intentions: false, knowledge: false, labels: false },
  viewer: viewerPreferences(),
  debug: false,
  inspectorOpen: true,
  feedOpen: true,
  hudFolded: false,
  director: false,
  soundOn: false,
  mixer: freshMixer(),
  settlementName: '',
  starredPeople: [],
  starredHouseholds: [],
};

/** how many villagers and households can be starred at once */
export const STAR_CAP = 3;

export interface WatchMarks {
  people: ReadonlySet<number>;
  households: ReadonlySet<number>;
  name: string;
}

let marks: WatchMarks = { people: new Set(), households: new Set(), name: '' };

/** the picture reads this each frame. loadPrefs and savePrefs refresh it, so the renderer does not touch storage. */
export function watchMarks(): WatchMarks {
  return marks;
}

export function publishWatch(p: Pick<Prefs, 'starredPeople' | 'starredHouseholds' | 'settlementName'>): void {
  marks = {
    people: new Set(p.starredPeople),
    households: new Set(p.starredHouseholds),
    name: p.settlementName,
  };
}

function freshPrefs(): Prefs {
  return {
    ...DEFAULT_PREFS,
    overlays: { ...DEFAULT_PREFS.overlays },
    viewer: viewerPreferences(),
    mixer: freshMixer(),
    starredPeople: [],
    starredHouseholds: [],
  };
}

function cleanName(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, 40);
}

function cleanIds(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  const out: number[] = [];
  for (const n of v) {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1 || out.includes(n)) continue;
    out.push(n);
  }
  return out;
}

/** people fill the cap first, then households, so a damaged store cannot keep more than three */
function capStars(people: number[], households: number[]): { people: number[]; households: number[] } {
  const p: number[] = [];
  const h: number[] = [];
  for (const id of people) {
    if (p.length + h.length >= STAR_CAP) break;
    p.push(id);
  }
  for (const id of households) {
    if (p.length + h.length >= STAR_CAP) break;
    h.push(id);
  }
  return { people: p, households: h };
}

export interface StarToggle {
  starred: boolean;
  changed: boolean;
  /** true when a new star was refused because three were already kept */
  full: boolean;
}

/** star or unstar one villager or household on the prefs object the page already holds */
export function starToggle(p: Prefs, kind: 'person' | 'household', id: number): StarToggle {
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return { starred: false, changed: false, full: false };
  const list = kind === 'person' ? p.starredPeople : p.starredHouseholds;
  const at = list.indexOf(id);
  if (at >= 0) {
    list.splice(at, 1);
    publishWatch(p);
    return { starred: false, changed: true, full: false };
  }
  if (p.starredPeople.length + p.starredHouseholds.length >= STAR_CAP) return { starred: false, changed: false, full: true };
  list.push(id);
  publishWatch(p);
  return { starred: true, changed: true, full: false };
}

/** the speeds the transport offers (game.ts SPEEDS; not imported, so this module stays free of the simulation) */
const SPEEDS: readonly number[] = [0.5, 1, 2, 4, 8, 16];

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const blank = freshPrefs();
      publishWatch(blank);
      return blank;
    }
    // Only known fields are copied, so the retired mode preference (`rich`) cannot keep an existing installation on the old simulation.
    // Every field is checked: a stored value of the wrong kind (an old, edited or damaged copy) is the default, never the page's start-up
    // input as it stands (a null seed left the page blank).
    const parsed: unknown = JSON.parse(raw);
    const p = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
    const overlays = (p.overlays && typeof p.overlays === 'object' ? p.overlays : {}) as Record<string, unknown>;
    const d = DEFAULT_PREFS;
    const stars = capStars(cleanIds(p.starredPeople), cleanIds(p.starredHouseholds));
    const loaded: Prefs = {
      seed: typeof p.seed === 'string' && p.seed.trim() !== '' && p.seed.length <= 200 ? p.seed : d.seed,
      harsh: bool(p.harsh, d.harsh),
      immigration: bool(p.immigration, d.immigration),
      // a stored size that is not one we know (an old or edited value) is the village
      size: p.size === 'large' || p.size === 'huge' || p.size === 'town' ? p.size : 'normal',
      speed: typeof p.speed === 'number' && SPEEDS.includes(p.speed) ? p.speed : d.speed,
      overlays: {
        perception: bool(overlays.perception, d.overlays.perception),
        paths: bool(overlays.paths, d.overlays.paths),
        intentions: bool(overlays.intentions, d.overlays.intentions),
        knowledge: bool(overlays.knowledge, d.overlays.knowledge),
        labels: bool(overlays.labels, d.overlays.labels),
      },
      viewer: viewerPreferences(p.viewer as Partial<ViewerPreferences> | undefined),
      debug: bool(p.debug, d.debug),
      inspectorOpen: bool(p.inspectorOpen, d.inspectorOpen),
      feedOpen: bool(p.feedOpen, d.feedOpen),
      hudFolded: bool(p.hudFolded, d.hudFolded),
      director: bool(p.director, d.director),
      soundOn: bool(p.soundOn, d.soundOn),
      mixer: cleanMixer(p.mixer, d.mixer),
      settlementName: cleanName(p.settlementName),
      starredPeople: stars.people,
      starredHouseholds: stars.households,
    };
    publishWatch(loaded);
    return loaded;
  } catch {
    const blank = freshPrefs();
    publishWatch(blank);
    return blank;
  }
}

export function savePrefs(p: Prefs): void {
  publishWatch(p);
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: preferences simply will not persist */
  }
}
