// Top bar: title, seed chip (opens the world menu), world clock and population summary,
// and the unmissable banner shown while a staged test scene is running.
import { SCENE_INFO } from '../sim/scenes';
import { summarizeWorld, type WorldSummary } from '../sim/inspect';
import { copyText, Every, h, setAttr, setBool, setHidden, setText } from './dom';
import { icon, setIcon, type IconName } from './icons';
import { iconButton } from './widgets';
import type { Part, UICtx } from './context';
import type { Slots } from './layout';
import type { WorldMenu } from './worldmenu';
import { sampleSound, soundscape } from '../audio/soundscape';
import { createMixerPanel } from './mixer_panel';

function weatherIcon(s: WorldSummary): IconName {
  if (s.weather === 'Storm') return 'storm';
  if (s.weather === 'Rain') return 'rain';
  if (s.weather === 'Cloudy') return 'cloud';
  return s.phase === 'night' ? 'moon' : 'sun';
}

interface StatEls {
  el: HTMLElement;
  val: HTMLElement;
  sub: HTMLElement;
  ico: HTMLElement;
}

function stat(iconName: IconName, cls = ''): StatEls {
  const val = h('div', { class: 'st-val num' });
  const sub = h('div', { class: 'st-sub num' });
  const ico = icon(iconName, 18, 'st-ico');
  const el = h('div', { class: `stat ${cls}`.trim() }, ico, h('div', { class: 'st-txt' }, val, sub));
  return { el, val, sub, ico };
}

export function createTopbar(ctx: UICtx, slots: Slots, menu: WorldMenu): Part {
  const { game } = ctx;

  // ───────── brand pill ─────────
  const seedVal = h('span', { class: 'seed-val mono' });
  const chev = icon('chevron', 12, 'seed-chev');
  const seedChip = h(
    'button',
    {
      type: 'button',
      class: 'seedchip',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-controls': 'lw-world-menu',
      'aria-label': 'World menu',
      'data-tip': 'The world’s seed\nOpen the world menu: new world, test scenes, save and load.',
      onClick: () => menu.toggle(),
    },
    icon('sprout', 15, 'seed-ico'),
    seedVal,
    chev,
  );
  menu.setOpener(seedChip);
  const copyBtn = iconButton('copy', 'Copy seed', 'Copy the seed', () => {
    void copyText(game.settings.seed).then((ok) => ctx.toast(ok ? 'Seed copied to the clipboard' : 'Could not copy the seed', ok ? 'good' : 'warn'));
  });
  const helpBtn = iconButton('help', 'Help and controls', 'Help and controls (?)', () => ctx.toggleHelp());
  const paintSound = () => {
    const on = ctx.prefs.soundOn;
    setIcon(soundBtn, on ? 'sound' : 'mute', 15);
    setBool(soundBtn, 'aria-pressed', on);
    setAttr(soundBtn, 'aria-label', on ? 'Mute nature and village voices' : 'Play nature and village voices');
    setAttr(soundBtn, 'data-tip', on ? 'Mute nature and village voices' : 'Play nature and village voices');
  };
  const soundBtn = iconButton(ctx.prefs.soundOn ? 'sound' : 'mute', 'Village sounds', 'Village sounds are off until you turn them on', () => {
    ctx.prefs.soundOn = !ctx.prefs.soundOn;
    ctx.savePrefs();
    soundscape.setMuted(!ctx.prefs.soundOn);
    soundscape.gesture();
    paintSound();
    mixer.sync();
  }, { size: 15 });
  // the mixer: a slider for each kind of sound (src/ui/mixer_panel.ts); its levels are kept in preferences
  const mixerBtn = iconButton('sliders', 'Sound mixer', 'Sound mixer\nSet how loud nature, voices, children, animals, work and fire are.', () => mixer.toggle(), { size: 15 });
  setAttr(mixerBtn, 'aria-haspopup', 'dialog');
  setAttr(mixerBtn, 'aria-controls', 'lw-sound-mixer');
  setBool(mixerBtn, 'aria-expanded', false);
  const mixer = createMixerPanel(ctx, mixerBtn, (open) => setBool(mixerBtn, 'aria-expanded', open));
  soundscape.setMixer(ctx.prefs.mixer);
  soundscape.setMuted(!ctx.prefs.soundOn);
  soundscape.bindGestureTarget(typeof document !== 'undefined' ? document : null);
  paintSound();
  // Folded, the three top pills become one thin strip: the seed, play/pause and step with the speed as a label, the clock and the
  // head-count. On a small window the bar starts folded by itself (the saved preference is left alone, as the feed does); the
  // button unfolds it, and from then on the choice is the person's and is kept.
  const narrow = window.matchMedia('(max-width: 680px)');
  let folded = ctx.prefs.hudFolded || (window.innerWidth > 0 && narrow.matches);
  const foldBtn = iconButton('chevron', 'Fold the top bar', null, () => setFolded(!folded), { cls: 'hud-fold', size: 14 });
  const applyFold = () => {
    ctx.root.classList.toggle('hud-folded', folded);
    setBool(foldBtn, 'aria-pressed', folded);
    setAttr(foldBtn, 'aria-label', folded ? 'Unfold the top bar' : 'Fold the top bar');
    setAttr(foldBtn, 'data-tip', folded ? 'Unfold the top bar: speeds, weather and households' : 'Fold the top bar into one thin strip');
  };
  const setFolded = (on: boolean) => {
    folded = on;
    ctx.prefs.hudFolded = on;
    ctx.savePrefs();
    applyFold();
  };
  // the window shrinking to a phone's width folds the bar; growing again goes back to what was chosen
  const onNarrow = () => {
    folded = narrow.matches ? true : ctx.prefs.hudFolded;
    applyFold();
  };
  narrow.addEventListener('change', onNarrow);
  const brand = h(
    'div',
    { class: 'pill brand glass' },
    h('span', { class: 'logo', 'aria-hidden': 'true' }, icon('logo', 24)),
    h('h1', { class: 'title' }, ctx.prefs.settlementName.trim() || 'Living World'),
    seedChip,
    copyBtn,
    helpBtn,
    soundBtn,
    mixerBtn,
    foldBtn,
  );
  slots.topLeft.prepend(brand);
  applyFold();

  // ───────── world summary pill ─────────
  const clock = h('div', { class: 'st-clock num' }, '--:--');
  const clockSub = h('div', { class: 'st-sub num' });
  const clockStat = h('div', { class: 'stat clockstat' }, h('div', { class: 'st-txt' }, clock, clockSub));
  const weather = stat('sun', 'weatherstat');
  const people = stat('person', 'peoplestat');
  // the count and the word apart, so the folded bar on a phone can keep the number by its icon and drop the word
  const peopleN = h('span', null);
  const peopleWord = h('span', { class: 'st-word' });
  people.val.append(peopleN, peopleWord);
  const homes = stat('users', 'homesstat');
  const sep = () => h('span', { class: 'stdiv', 'aria-hidden': 'true' });
  const stats = h('div', { class: 'pill stats glass', role: 'group', 'aria-label': 'World summary' }, clockStat, sep(), weather.el, sep(), people.el, sep(), homes.el);
  slots.topCenter.appendChild(stats);

  // ───────── staged-scene banner ─────────
  const sceneTitle = h('div', { class: 'scene-title' });
  const sceneBlurb = h('div', { class: 'scene-blurb' });
  const backBtn = h('button', { type: 'button', class: 'btn', onClick: () => game.restart({ scene: 'natural' }) }, icon('arrow', 14, 'flip'), 'Back to the natural world');
  const banner = h(
    'div',
    { class: 'scene-banner glass', role: 'status', hidden: true },
    h('div', { class: 'scene-flag' }, h('span', { class: 'scene-badge' }, 'TEST SCENE'), h('span', { class: 'scene-staged' }, 'staged, not spontaneous')),
    h('div', { class: 'scene-main' }, sceneTitle, sceneBlurb),
    backBtn,
  );
  slots.banner.appendChild(banner);
  // on a phone the banner folds down to its name; a tap opens it, and picking someone folds it again so the inspector is clear
  banner.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('.btn')) banner.classList.toggle('is-open');
  });
  let bannerFor = '';

  // ───────── updates ─────────
  const slow = new Every(0.25);

  const refresh = () => {
    const canvas = ctx.root.ownerDocument.querySelector('canvas');
    const rect = canvas?.getBoundingClientRect();
    soundscape.sync(sampleSound(game.world, game.camera, { w: rect?.width ?? 1, h: rect?.height ?? 1 }));
    const world = game.world;
    const s = summarizeWorld(world);
    setText(clock, s.clock);
    setText(clockSub, `Day ${s.day} · ${s.phase}`);
    setText(weather.val, s.weather);
    setText(weather.sub, `${s.temp} °C`);
    setIcon(weather.ico, weatherIcon(s), 18);

    setText(peopleN, String(s.population));
    setText(peopleWord, ` ${s.population === 1 ? 'person' : 'people'}`);
    const bits: string[] = [];
    if (s.children > 0) bits.push(`${s.children} ${s.children === 1 ? 'child' : 'children'}`);
    if (s.elders > 0) bits.push(`${s.elders} ${s.elders === 1 ? 'elder' : 'elders'}`);
    setText(people.sub, bits.length ? bits.join(' · ') : 'all grown');
    setAttr(
      people.el,
      'data-tip',
      `${s.population} alive: ${s.children} children, ${s.elders} elders.\n${s.births} births ${s.lifetimeBirths ? 'since the start' : 'in the surviving legacy event feed'}; ${s.deaths} deaths since the start.`,
    );

    setText(homes.val, `${s.households} ${s.households === 1 ? 'household' : 'households'}`);
    setText(homes.sub, `${s.homes} ${s.homes === 1 ? 'home' : 'homes'}`);
    setAttr(homes.el, 'data-tip', `${s.households} households living in ${s.homes} homes.\nFood in stores and packs: ${s.foodHeld} portions.`);

    setText(seedVal, game.settings.seed);
    const named = ctx.prefs.settlementName.trim();
    const title = brand.querySelector('h1');
    if (title) setText(title, named || 'Living World');
    setAttr(seedChip, 'aria-label', named ? `World menu. ${named}. Current seed: ${game.settings.seed}` : `World menu. Current seed: ${game.settings.seed}`);
    setAttr(seedChip, 'data-tip', named ? `${named}\nSeed ${game.settings.seed}\nOpen the world menu.` : 'The world’s seed\nOpen the world menu: new world, test scenes, save and load.');

    const label = world.sceneLabel;
    const showBanner = label !== '';
    setHidden(banner, !showBanner);
    ctx.root.classList.toggle('has-banner', showBanner);
    if (!showBanner) bannerFor = '';
    if (showBanner) {
      // a scene just started: open, so the first thing seen is what to watch for
      if (bannerFor !== game.settings.scene) {
        bannerFor = game.settings.scene;
        banner.classList.add('is-open');
      }
      // the name only: what happens is in the blurb below, and the flag already says it is staged
      const named = label.replace(/^TEST SCENE\s*[·:\-–—]\s*/i, '').replace(/\s*\(staged\)\s*$/i, '');
      setText(sceneTitle, named.split(/\s+[—–]\s+/)[0]);
      setAttr(sceneTitle, 'data-tip', named);
      const info = game.settings.scene !== 'natural' ? SCENE_INFO[game.settings.scene as Exclude<typeof game.settings.scene, 'natural'>] : '';
      setText(sceneBlurb, info ?? '');
    }
  };
  refresh();

  return {
    update(dt) {
      if (slow.step(dt)) refresh();
    },
    onGame(e) {
      if (e === 'select' && game.selectedId) banner.classList.remove('is-open');
      if (e === 'restart' || e === 'scene' || e === 'debug' || e === 'step') refresh();
    },
    dispose() {
      ctx.root.classList.remove('has-banner', 'hud-folded');
      narrow.removeEventListener('change', onNarrow);
      mixer.dispose();
      brand.remove();
      stats.remove();
      banner.remove();
    },
  };
}
