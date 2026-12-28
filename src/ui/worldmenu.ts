// The world menu: seed, the next settlement's name, new world, random seed, difficulty toggles, test scenes, save and load.
import { autosaveInfo, recoverAutosaveInfo, hasSavedGame, loadAutosave, loadGame, loadRefusal, saveGame, savedGameInfo } from '../app/save';
import { currentWorldSettings, profileFacts } from '../sim/profiles';
import type { ProfileName } from '../sim/profiles';
import { SCENE_LABELS } from '../sim/scenes';
import type { SceneId, Settings } from '../sim/types';
import { copyText, h, setAttr, setBool, wallAgo } from './dom';
import { icon } from './icons';
import { createExperimentPanel } from './experiment_panel';
import type { Part, UICtx } from './context';
import type { Slots } from './layout';

const WORDS = [
  'meadow', 'willow', 'harbor', 'ember', 'cedar', 'brook', 'lantern', 'orchard', 'heron', 'clover',
  'quarry', 'hollow', 'birch', 'saffron', 'moss', 'tide', 'fern', 'dune', 'wren', 'alder',
  'thistle', 'copper', 'juniper', 'marsh', 'linden', 'pebble', 'sparrow', 'cinder', 'amber', 'hazel',
];

/** A pleasant, readable seed such as "meadow-4821" (UI-side randomness only; the simulation never sees Math.random) */
export function randomSeed(): string {
  const w = WORDS[Math.floor(Math.random() * WORDS.length)];
  const n = 1000 + Math.floor(Math.random() * 9000);
  return `${w}-${n}`;
}

/** the short wording the menu has always used for the first staged scenes */
const SCENE_WORDS: Partial<Record<SceneId, { title: string; blurb: string }>> = {
  natural: { title: 'Natural world', blurb: 'Nothing staged. Restarts with this seed.' },
  contest: { title: 'Test: Contested berry', blurb: 'Two hungry people, one berry.' },
  help: { title: 'Test: Asking for help', blurb: 'One request is met, one is refused.' },
  cooperate: { title: 'Test: Shared building', blurb: 'One builds while another brings materials.' },
};

/** the order scenes are listed in; one the simulation has no label for yet is left out */
const SCENE_ORDER: SceneId[] = ['natural', 'contest', 'help', 'cooperate', 'workshop', 'meal', 'haul', 'care'];

/** A scene the menu has no wording for is listed from its own label: "TEST SCENE · Name — what happens (staged)". */
function sceneWords(id: SceneId): { title: string; blurb: string } | null {
  const known = SCENE_WORDS[id];
  if (known) return known;
  const label = (SCENE_LABELS as Partial<Record<SceneId, string>>)[id];
  if (!label) return null;
  const body = label.replace(/^TEST SCENE\s*[·:\-–—]\s*/i, '').replace(/\s*\(staged\)\s*$/i, '');
  const [name, ...rest] = body.split(/\s+[—–]\s+/);
  const said = rest.join(' — ').trim();
  const blurb = said ? `${said.charAt(0).toUpperCase()}${said.slice(1)}${/[.!?]$/.test(said) ? '' : '.'}` : '';
  return { title: `Test: ${name}`, blurb };
}

const SCENE_ITEMS: { id: SceneId; title: string; blurb: string }[] = [];
for (const id of SCENE_ORDER) {
  const words = sceneWords(id);
  if (words) SCENE_ITEMS.push({ id, ...words });
}

/** the sizes of world the menu offers, smallest first: what each is called and what to expect of it */
const SIZES: { id: ProfileName; title: string; note: string }[] = [
  { id: 'normal', title: 'Village', note: 'The ordinary world: one camp.' },
  { id: 'town', title: 'Town', note: 'A hundred people in one camp on the ordinary map: the same ground, 3.6 times as crowded.' },
  { id: 'large', title: 'Large', note: 'Four camps close together, so they can meet in the first days.' },
  { id: 'huge', title: 'Huge', note: 'Six camps far apart. Heavy: slower to start and to run. A saved Huge world is several MB; it is kept in the browser’s own database.' },
];

/** "160×160 · 100 people in 4 camps" */
function sizeFacts(id: ProfileName): string {
  const f = profileFacts(id);
  return `${f.W}×${f.H} · ${f.founders} people${f.camps > 1 ? ` in ${f.camps} camps` : ' in one camp'}`;
}

export interface WorldMenu extends Part {
  toggle(): void;
  close(): boolean;
  setOpener(el: HTMLElement): void;
}

function makeSwitch(label: string, hint: string, checked: boolean, onChange: (v: boolean) => void): { el: HTMLElement; input: HTMLInputElement } {
  const input = h('input', { type: 'checkbox', role: 'switch', class: 'sw-input' });
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  const el = h(
    'label',
    { class: 'switch' },
    input,
    h('span', { class: 'sw-track', 'aria-hidden': 'true' }, h('i')),
    h('span', { class: 'sw-txt' }, h('b', null, label), h('small', null, hint)),
  );
  return { el, input };
}

export function createWorldMenu(ctx: UICtx, slots: Slots): WorldMenu {
  const { game } = ctx;
  let opener: HTMLElement | null = null;
  let isOpen = false;

  const curSeed = h('span', { class: 'wm-seed mono' });
  const curSize = h('span', { class: 'wm-size' });
  /** the size chosen for the next new world; it follows the world being watched until it is changed */
  let size: ProfileName = game.settings.profile ?? 'normal';
  const copyBtn = h('button', { type: 'button', class: 'iconbtn sm', 'aria-label': 'Copy the current seed', 'data-tip': 'Copy the current seed', onClick: () => void doCopy() }, icon('copy', 14));
  const input = h('input', {
    id: 'lw-seed-input',
    class: 'input mono',
    type: 'text',
    maxlength: '40',
    spellcheck: 'false',
    autocomplete: 'off',
    autocapitalize: 'off',
    placeholder: 'type a seed (blank for a random one)',
    'aria-label': 'Seed for the new world',
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      newWorld();
    }
  });
  const nameInput = h('input', {
    id: 'lw-name-input',
    class: 'input',
    type: 'text',
    maxlength: '40',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'a name for the next settlement',
    'aria-label': 'Name for the next settlement',
    value: ctx.prefs.settlementName,
  });
  const dice = h(
    'button',
    {
      type: 'button',
      class: 'iconbtn dice',
      'aria-label': 'Random seed',
      'data-tip': 'Pick a random seed',
      onClick: () => {
        input.value = randomSeed();
        input.focus();
        input.select();
      },
    },
    icon('dice', 18),
  );
  const newLabel = document.createTextNode('New world');
  const newBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn primary block',
      'data-tip': 'Start a fresh natural world from the seed above\nA blank box picks a random seed. The same seed always grows the same world.',
      onClick: () => newWorld(),
    },
    icon('cube', 15),
    newLabel,
  );

  const harsh = makeSwitch('Harsh conditions', 'Colder, wetter, less food · next new world', game.settings.harsh, (v) => {
    ctx.prefs.harsh = v;
    ctx.savePrefs();
  });
  const legacyNote = h('p', { class: 'si-blurb', hidden: game.settings.dynamics === 'rich' },
    'This world uses earlier rules. Loading keeps those rules; new worlds use the current simulation.');
  const arrivals = makeSwitch('Arrivals', 'Travellers may join · next new world', game.settings.immigration, (v) => {
    ctx.prefs.immigration = v;
    ctx.savePrefs();
  });
  const experiment = createExperimentPanel(
    () => currentWorldSettings(size, input.value.trim() || game.settings.seed, { harsh: harsh.input.checked, immigration: arrivals.input.checked }),
    valid => { newBtn.disabled = !valid; },
  );
  experiment.restore(game.world.settings.experiment);
  const reportButton = h('button', { id: 'lw-exp-report', type: 'button', class: 'btn', hidden: !game.world.settings.experiment }, 'Download current experiment report');
  reportButton.addEventListener('click', () => {
    const report = game.experimentalReport();
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const filename = 'living-world-' + game.settings.seed.replace(/[^a-zA-Z0-9_-]/g, '_') + '-' + report.endTick + '.json';
    const link = h('a', { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const debugBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn iconlike',
      'aria-pressed': String(game.debug),
      'aria-label': 'Debug panel',
      'data-tip': 'Debug panel (Shift+D)\nTick, state hash, frame rate, item ledger and each person’s last decision.',
      onClick: () => game.setDebug(!game.debug),
    },
    icon('bug', 16),
  );

  const sizeBtns = SIZES.map((s) =>
    h(
      'button',
      {
        type: 'button',
        class: 'size-item',
        role: 'radio',
        'data-size': s.id,
        'aria-checked': String(s.id === size),
        'aria-label': `${s.title}, ${sizeFacts(s.id)}. ${s.note}`,
        onClick: () => {
          size = s.id;
          refreshSizes();
          experiment.refresh();
        },
      },
      h('span', { class: 'si-title' }, s.title, h('span', { class: 'si-facts' }, ` · ${sizeFacts(s.id)}`)),
      h('span', { class: 'si-blurb' }, s.note),
      h('span', { class: 'si-now badge t-accent' }, 'next'),
    ),
  );

  const sceneBtns = SCENE_ITEMS.map((s) =>
    h(
      'button',
      {
        type: 'button',
        class: 'scene-item',
        'data-scene': s.id,
        'aria-label': `${s.title}. ${s.blurb}`,
        onClick: () => {
          if (s.id === 'natural') game.restart(currentWorldSettings(size, game.settings.seed, { harsh: game.settings.harsh, immigration: game.settings.immigration }));
          else game.loadScene(s.id);
          close();
        },
      },
      h('span', { class: 'si-title' }, s.title),
      h('span', { class: 'si-blurb' }, s.blurb),
      h('span', { class: 'si-now badge t-accent' }, 'now'),
    ),
  );

  const saveBtn = h('button', { type: 'button', class: 'btn', onClick: () => void doSave() }, icon('save', 15), 'Save');
  const saveWrap = h('span', { class: 'tipwrap', 'data-tip': 'Save this world in this browser (one save slot; it replaces the previous save)' }, saveBtn);
  const loadBtn = h('button', { type: 'button', class: 'btn', onClick: () => void doLoad() }, icon('folder', 15), 'Load');
  const loadWrap = h('span', { class: 'tipwrap', 'data-tip': 'No saved world yet' }, loadBtn);
  const autoBtn = h('button', { type: 'button', class: 'btn', onClick: () => void doLoadAutosave() }, icon('folder', 15), 'Autosave');
  const autoWrap = h('span', { class: 'tipwrap', 'data-tip': 'No autosave yet', hidden: true }, autoBtn);

  const menu = h(
    'div',
    { id: 'lw-world-menu', class: 'worldmenu glass', role: 'dialog', 'aria-label': 'World menu', hidden: true },
    h(
      'section',
      { class: 'wm-sec' },
      h('div', { class: 'wm-row' }, h('span', { class: 'cap' }, 'This world’s seed'), h('span', { class: 'wm-seedwrap' }, curSeed, copyBtn)),
      h('div', { class: 'wm-row' }, h('span', { class: 'cap' }, 'This world’s size'), curSize),
      reportButton,
      h('label', { class: 'cap wm-lab', for: 'lw-seed-input' }, 'Start a new world'),
      h('div', { class: 'wm-seedrow' }, input, dice),
      h('label', { class: 'cap wm-lab', for: 'lw-name-input' }, 'Settlement name · next new world'),
      nameInput,
      experiment.panel,
      newBtn,
      legacyNote,
    ),
    h(
      'section',
      { class: 'wm-sec' },
      h('div', { class: 'cap wm-lab', id: 'lw-size-label' }, 'World size · next new world'),
      h('div', { class: 'wm-scenes', role: 'radiogroup', 'aria-labelledby': 'lw-size-label' }, sizeBtns),
      harsh.el,
      arrivals.el,
      h('p', { class: 'si-blurb' }, 'The name, size, harshness and arrivals apply when you start the next world. The world already running is left as it is.'),
    ),
    h('section', { class: 'wm-sec' }, h('div', { class: 'cap wm-lab' }, 'Scenes'), h('div', { class: 'wm-scenes' }, sceneBtns)),
    h('section', { class: 'wm-sec wm-io' }, saveWrap, loadWrap, autoWrap, debugBtn),
  );
  slots.topLeft.appendChild(menu);

  // ───────── behaviour ─────────
  function newWorld(): void {
    if (newBtn.disabled) return;
    const seed = input.value.trim() || randomSeed();
    const chosen = size;
    let settings: Settings;
    try {
      settings = { ...experiment.settings(), seed };
    } catch {
      experiment.panel.open = true;
      experiment.refresh();
      return;
    }
    ctx.prefs.settlementName = nameInput.value.trim().slice(0, 40);
    ctx.prefs.harsh = harsh.input.checked;
    ctx.prefs.immigration = arrivals.input.checked;
    ctx.savePrefs();
    const start = () => {
      try {
        game.restart(settings);
      } catch (e) {
        newBtn.disabled = false;
        newLabel.textContent = 'New world';
        ctx.toast(e instanceof Error ? e.message : String(e), 'error');
        return;
      }
      input.value = '';
      newBtn.disabled = false;
      newLabel.textContent = 'New world';
      ctx.toast(`New ${chosen === 'normal' ? '' : SIZES.find((s) => s.id === chosen)!.title + ' '}world · seed ${seed}`, 'good');
      close();
    };
    if (chosen === 'normal') start();
    else {
      // a larger world takes a moment to lay out: say so first, then do it
      newBtn.disabled = true;
      newLabel.textContent = 'Building the world…';
      setTimeout(start, 40);
    }
  }

  function refreshSizes(): void {
    for (const b of sizeBtns) {
      const chosen = b.dataset.size === size;
      setAttr(b, 'aria-checked', String(chosen));
      b.classList.toggle('is-now', chosen);
    }
    const now = game.settings.profile ?? 'normal';
    const facts = game.world.settings.experiment ? `${game.world.W}×${game.world.H} · ${game.world.settings.population} founders` : sizeFacts(now);
    curSize.textContent = `${SIZES.find((s) => s.id === now)!.title} · ${facts}`;
  }

  async function doCopy(): Promise<void> {
    const ok = await copyText(game.settings.seed);
    ctx.toast(ok ? 'Seed copied to the clipboard' : 'Could not copy the seed', ok ? 'good' : 'warn');
  }

  async function doSave(): Promise<void> {
    if (game.worldFaulted) {
      ctx.toast('Not saved: this world stopped with an error and may be part-way through a moment, so it would replace your save with one that cannot run.', 'warn', 6000);
      return;
    }
    saveBtn.disabled = true;
    const ok = await saveGame(game);
    saveBtn.disabled = false;
    refreshIO();
    if (ok) ctx.toast(`World saved (day ${savedGameInfo()?.day ?? '?'})`, 'good');
    else ctx.toast('Could not save: the browser refused both its database and its small storage (private browsing, blocked storage, or no room left). The world itself keeps running.', 'error');
  }

  async function doLoad(): Promise<void> {
    const info = savedGameInfo();
    if (!info) {
      ctx.toast('There is no saved world yet.', 'warn');
      return;
    }
    loadBtn.disabled = true;
    const ok = await loadGame(game);
    refreshIO();
    if (ok) {
      ctx.toast(`Loaded the saved world (seed ${info.seed}, day ${info.day})`, 'good');
      close();
    } else ctx.toast(loadRefusal() ?? 'Could not read the saved world, or it could not run a moment, so the world you are watching was kept.', 'error');
  }

  async function doLoadAutosave(): Promise<void> {
    const info = autosaveInfo();
    if (!info) return;
    autoBtn.disabled = true;
    const ok = await loadAutosave(game);
    autoBtn.disabled = false;
    refreshIO();
    if (ok) {
      ctx.toast(`Loaded the autosave (seed ${info.seed}, day ${info.day})`, 'good');
      close();
    } else ctx.toast('Could not read the autosave, or it could not run a moment, so the world you are watching was kept.', 'error');
  }

  function refreshIO(): void {
    const has = hasSavedGame();
    loadBtn.disabled = !has;
    const info = savedGameInfo();
    const tip = info
      ? `Load the saved world\nSeed ${info.seed} · day ${info.day} · ${info.population} people${info.bytes ? ` · ${(info.bytes / 1e6).toFixed(1)} MB` : ''}${info.scene && info.scene !== 'natural' ? ' · test scene' : ''}\nSaved ${wallAgo(info.savedAt)}. Replaces the world you are watching.`
      : 'No saved world yet';
    setAttr(loadWrap, 'data-tip', tip);
    setAttr(loadBtn, 'aria-label', info ? `Load the saved world: seed ${info.seed}, day ${info.day}` : 'Load (no saved world yet)');
    const auto = autosaveInfo();
    autoWrap.hidden = !auto;
    if (!auto) void recoverAutosaveInfo().then((found) => { if (found) refreshIO(); });
    if (auto) {
      setAttr(autoWrap, 'data-tip', `Load the autosave, kept every few minutes of play apart from your own save\nSeed ${auto.seed} · day ${auto.day} · ${auto.population} people\n${auto.savedAt ? `Kept ${wallAgo(auto.savedAt)}. ` : ''}Replaces the world you are watching.`);
      setAttr(autoBtn, 'aria-label', `Load the autosave: seed ${auto.seed}, day ${auto.day}`);
    }
  }

  function syncFromGame(): void {
    curSeed.textContent = game.settings.seed;
    refreshSizes();
    setBool(debugBtn, 'aria-pressed', game.debug);
    for (const b of sceneBtns) {
      const now = b.dataset.scene === game.settings.scene;
      setAttr(b, 'aria-current', now ? 'true' : null);
      b.classList.toggle('is-now', now);
    }
    refreshIO();
  }

  function open(): void {
    if (isOpen) return;
    isOpen = true;
    syncFromGame();
    menu.hidden = false;
    opener?.setAttribute('aria-expanded', 'true');
    // Do not summon the mobile keyboard just to open the menu: save/load must be usable before a field is tapped.
    if (window.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  }

  function close(): boolean {
    if (!isOpen) return false;
    isOpen = false;
    menu.hidden = true;
    opener?.setAttribute('aria-expanded', 'false');
    if (menu.contains(document.activeElement)) opener?.focus({ preventScroll: true });
    return true;
  }

  const outside = (e: PointerEvent) => {
    if (!isOpen) return;
    const t = e.target as Node | null;
    if (t && (menu.contains(t) || opener?.contains(t))) return;
    close();
  };
  document.addEventListener('pointerdown', outside, true);

  return {
    toggle() {
      if (isOpen) close();
      else open();
    },
    close,
    setOpener(el) {
      opener = el;
    },
    onGame(e) {
      if (e === 'debug') setBool(debugBtn, 'aria-pressed', game.debug);
      if (e === 'restart') {
        // whatever world is now running is what the "next new world" switches start from
        curSeed.textContent = game.settings.seed;
        harsh.input.checked = game.settings.harsh;
        arrivals.input.checked = game.settings.immigration;
        legacyNote.hidden = game.settings.dynamics === 'rich';
        size = game.settings.profile ?? 'normal';
        nameInput.value = ctx.prefs.settlementName;
        reportButton.hidden = !game.world.settings.experiment;
        experiment.restore(game.world.settings.experiment);
        refreshSizes();
      }
    },
    dispose() {
      document.removeEventListener('pointerdown', outside, true);
      menu.remove();
    },
  };
}
