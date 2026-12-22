import { Every, h } from './dom';
import type { Part, UICtx } from './context';
import type { Slots } from './layout';
import type { Rail } from './rail';
import type { ViewerPreferences } from '../app/viewer';

/** Accessible native controls, the "View" list on the left rail (rail.ts); changes affect observation only. */
export function createViewerControls(ctx: UICtx, slots: Slots, rail: Rail): Part {
  const { game, root } = ctx;
  const selects = new Map<keyof ViewerPreferences, HTMLSelectElement>();
  function select<K extends 'speech' | 'textSize' | 'contrast'>(key: K, label: string, options: [ViewerPreferences[K], string][]) {
    const input = h('select', { id: `viewer-${key}`, 'aria-label': label,
      onChange: () => game.setViewer({ [key]: input.value }) }, options.map(([value, text]) => h('option', { value }, text)));
    selects.set(key, input);
    return h('label', { class: 'viewer-field', for: input.id }, h('span', null, label), input);
  }
  const reduce = h('input', { type: 'checkbox', id: 'viewer-motion', onChange: () => game.setViewer({ reducedMotion: reduce.checked }) });
  const controls = h('div', { class: 'viewer-controls' },
    h('div', { class: 'viewer-settings' },
      select('speech', 'Map speech', [['automatic','Automatic'],['selected','Selected person only'],['hidden','Hidden']]),
      h('p', { id: 'viewer-speech-help' }, 'Automatic prioritises the selected person and warnings. Selected person only includes only their warnings. Hidden hides all map speech, including warnings. Full current speech stays in the person panel.'),
      select('textSize', 'Text size', [['normal','Normal'],['large','Large']]),
      select('contrast', 'Contrast', [['standard','Standard'],['high','High']]),
      h('label', { class: 'viewer-field', for: reduce.id }, 'Reduce motion', reduce),
      h('p', null, 'Map detail also follows zoom. Names, intentions and speech share the available space.')));
  selects.get('speech')!.setAttribute('aria-describedby', 'viewer-speech-help');
  rail.add({ id: 'view', label: 'View', icon: 'sliders', title: 'View', hint: 'How the world is shown to you. Nothing here changes the world.', body: controls });
  const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sync = () => {
    for (const [key, input] of selects) input.value = String(game.viewer[key]);
    reduce.checked = game.viewer.reducedMotion;
    root.dataset.textSize = game.viewer.textSize;
    root.dataset.contrast = game.viewer.contrast;
    root.dataset.reducedMotion = String(game.viewer.reducedMotion || systemMotion.matches);
  };
  systemMotion.addEventListener('change', sync);
  // Panel geometry is presentation state, sampled after UI updates, including narrow-screen inspectors.
  // Each opaque surface is measured separately; transparent dock space remains available to the world.
  const beat = new Every(0.15, true);
  const measurePanels = () => {
    // Responsive rows and large text can exceed the old fixed --top-h estimate.
    // Put the staged-scene disclosure below the actual top controls so its provenance stays readable.
    const topBottom = Math.max(0, ...[...root.querySelectorAll<HTMLElement>('.dock-top .glass')]
      .filter(el => !el.closest('[hidden]')).map(el => el.getBoundingClientRect().bottom));
    const origin = root.getBoundingClientRect();
    const controlsBottom = Math.max(0, topBottom - origin.top) + 8;
    slots.banner.style.top = `${controlsBottom}px`;
    root.style.setProperty('--viewer-controls-bottom', `${controlsBottom}px`);
    // Caption and inspector clearance follows the actual compact control rows.
    const bottom = slots.bottom.getBoundingClientRect();
    const bottomClearance = bottom.width > 0 && bottom.height > 0 ? Math.max(0, origin.bottom - bottom.top) + 8 : 62;
    root.style.setProperty('--viewer-bottom-clearance', `${Math.ceil(bottomClearance)}px`);
    // A long staged-scene title or larger text must not hide the inspector's close/follow controls on a phone.
    const banner = root.querySelector<HTMLElement>('.scene-banner');
    const bannerBottom = banner && !banner.hidden ? banner.getBoundingClientRect().bottom - origin.top + 8 : 0;
    root.style.setProperty('--viewer-inspector-top', `${bannerBottom}px`);
    game.viewOcclusions = [...root.querySelectorAll<HTMLElement>('.glass, .viewer-settings')]
      .filter(el => !el.closest('[hidden]'))
      .map(el => el.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0)
      .map(r => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
  };
  sync(); measurePanels();
  return {
    onGame(event) { if (event === 'viewer') { sync(); measurePanels(); } },
    update(dt) { if (beat.step(dt)) measurePanels(); },
    dispose() { controls.remove(); slots.banner.style.removeProperty('top'); root.style.removeProperty('--viewer-bottom-clearance'); game.viewOcclusions = []; systemMotion.removeEventListener('change', sync); },
  };
}
