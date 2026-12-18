// The sound mixer: one slider per kind of sound, opened from the top bar beside the sound button. The levels live in
// preferences and only change how loud each recording plays (src/audio/mixer.ts). Presentation only: nothing here reads
// or writes the world.
import { h, setHidden, setText } from './dom';
import { icon } from './icons';
import type { UICtx } from './context';
import { MIXER_ROWS, freshMixer, type MixerKey } from '../audio/mixer';
import { soundscape } from '../audio/soundscape';

export interface MixerPanel {
  el: HTMLElement;
  readonly isOpen: boolean;
  open(): void;
  close(): boolean;
  toggle(): void;
  /** repaint the sliders and the sound-off note from the preferences */
  sync(): void;
  dispose(): void;
}

const pct = (v: number): string => `${Math.round(v * 100)}%`;
const position = (e: Event): number => Number((e.currentTarget as HTMLInputElement).value) / 100;

export function createMixerPanel(ctx: UICtx, anchor: HTMLElement, onToggle: (open: boolean) => void = () => undefined): MixerPanel {
  let isOpen = false;
  const sliders = new Map<MixerKey, { input: HTMLInputElement; out: HTMLElement }>();

  const apply = (key: MixerKey, value: number, save: boolean): void => {
    ctx.prefs.mixer[key] = value;
    soundscape.setMixer(ctx.prefs.mixer);
    const s = sliders.get(key);
    if (s) setText(s.out, pct(value));
    if (save) ctx.savePrefs();
  };

  const rows = MIXER_ROWS.map(({ key, label, hint }) => {
    const id = `lw-mix-${key}`;
    const out = h('output', { class: 'mix-val num', for: id }, pct(ctx.prefs.mixer[key]));
    const input = h('input', {
      id,
      type: 'range',
      min: '0',
      max: '100',
      step: '5',
      value: String(Math.round(ctx.prefs.mixer[key] * 100)),
      'aria-describedby': hint ? `${id}-hint` : undefined,
      // dragging changes the sound at once; letting go keeps the level for next time
      onInput: (e: Event) => apply(key, position(e), false),
      onChange: (e: Event) => apply(key, position(e), true),
    });
    sliders.set(key, { input, out });
    return h(
      'div',
      { class: key === 'master' ? 'mix-row mix-master' : 'mix-row' },
      h('label', { class: 'mix-label', for: id }, label),
      out,
      input,
      hint ? h('div', { class: 'mix-hint', id: `${id}-hint` }, hint) : null,
    );
  });

  const offNote = h('p', { class: 'mix-off' }, 'Village sounds are off. Turn them on with the speaker button to hear these levels.');
  const resetBtn = h('button', { type: 'button', class: 'btn', onClick: () => reset() }, 'Reset all to full');
  const xBtn = h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Close the sound mixer', 'data-tip': 'Close (Esc)', onClick: () => close() }, icon('close', 16));
  const el = h(
    'div',
    { class: 'mixer-panel glass', id: 'lw-sound-mixer', role: 'dialog', 'aria-labelledby': 'lw-mix-title', hidden: true },
    h('header', { class: 'mix-head' }, h('h2', { id: 'lw-mix-title' }, 'Sound mixer'), xBtn),
    offNote,
    h('div', { class: 'mix-rows' }, rows),
    h('footer', { class: 'mix-foot' }, h('span', { class: 'muted' }, 'Kept for next time'), resetBtn),
  );
  ctx.root.appendChild(el);

  function sync(): void {
    setHidden(offNote, ctx.prefs.soundOn);
    for (const [key, s] of sliders) {
      const v = ctx.prefs.mixer[key];
      s.input.value = String(Math.round(v * 100));
      setText(s.out, pct(v));
    }
  }

  function reset(): void {
    ctx.prefs.mixer = freshMixer();
    soundscape.setMixer(ctx.prefs.mixer);
    ctx.savePrefs();
    sync();
  }

  function open(): void {
    if (isOpen) return;
    isOpen = true;
    sync();
    el.hidden = false;
    onToggle(true);
    sliders.get('master')?.input.focus({ preventScroll: true });
  }

  function close(): boolean {
    if (!isOpen) return false;
    isOpen = false;
    const hadFocus = el.contains(document.activeElement);
    el.hidden = true;
    onToggle(false);
    if (hadFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
    return true;
  }

  // Esc closes the mixer and goes no further, so it does not also let go of the selected person
  const onKey = (e: KeyboardEvent): void => {
    if (!isOpen || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close();
  };
  // a press anywhere outside the panel and its button closes it, as a menu does
  const onPress = (e: PointerEvent): void => {
    if (!isOpen) return;
    const t = e.target as Node | null;
    if (t && (el.contains(t) || anchor.contains(t))) return;
    close();
  };
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onPress, true);

  return {
    el,
    get isOpen() {
      return isOpen;
    },
    open,
    close,
    toggle() {
      if (isOpen) close();
      else open();
    },
    sync,
    dispose() {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPress, true);
      el.remove();
    },
  };
}
