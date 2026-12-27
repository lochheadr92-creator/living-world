// One click of a mouse wheel never moves more than the eye can follow.
//
// How far a click scrolls is a Windows setting. At six lines it is about 200 pixels, which is a whole small panel at once. Here a click moves
// at most a third of what the panel shows. A trackpad sends many small steps, which stay under the limit and are left to the browser.
// Nothing here reads or changes the world.

/** the most one click counts for, in pixels: what Windows sends at its ordinary three lines */
export const NOTCH = 100;
/** the most of a panel one click moves */
export const SHARE = 1 / 3;
const LEAST = 32;

/** What a wheel event asks for in pixels, whatever unit it came in. */
export function wheelPixels(e: Pick<WheelEvent, 'deltaY' | 'deltaMode'>, page: number): number {
  return e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? page : 1);
}

/** The same request held to one ordinary click. */
export function oneClick(pixels: number): number {
  return Math.max(-NOTCH, Math.min(NOTCH, pixels));
}

/** How far a panel showing this many pixels moves for the request. */
export function panelStep(pixels: number, shown: number): number {
  const most = Math.max(LEAST, Math.min(NOTCH, shown * SHARE));
  return Math.max(-most, Math.min(most, pixels));
}

export const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The nearest box around the pointer that scrolls and still has room to move this way. A contained box never hands over to the one around it. */
function scroller(from: Element | null, root: HTMLElement, down: boolean): HTMLElement | null {
  for (let el = from; el && el !== root.parentElement; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight + 1) continue;
    const style = getComputedStyle(el);
    if (style.overflowY !== 'auto' && style.overflowY !== 'scroll' && el.tagName !== 'TEXTAREA') continue;
    if (down ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return el;
    if (/contain|none/.test(style.overscrollBehaviorY)) return null;
  }
  return null;
}

/** Watch the panels under `root`. Returns the way to stop. */
export function calmWheel(root: HTMLElement): () => void {
  let heading: { el: HTMLElement; top: number; at: number } | null = null;
  const onWheel = (e: WheelEvent): void => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const el = scroller(e.target as Element | null, root, e.deltaY > 0);
    if (!el) return;
    const asked = wheelPixels(e, el.clientHeight), step = panelStep(asked, el.clientHeight);
    if (step === asked) return; // small enough already: the browser does it better
    e.preventDefault();
    const now = performance.now();
    // a second click while the first is still gliding goes on from where that one was heading
    const from = heading && heading.el === el && now - heading.at < 250 ? heading.top : el.scrollTop;
    const top = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, from + step));
    heading = { el, top, at: now };
    if (reducedMotion()) el.scrollTop = top;
    else el.scrollTo({ top, behavior: 'smooth' });
  };
  root.addEventListener('wheel', onWheel, { passive: false });
  return () => root.removeEventListener('wheel', onWheel);
}
