// Shared ordinary-viewer component. Never mounted with contents beside the inhabitant interface.
import type { ConnectedHistoryView, ConnectedStory, ConnectionStep, ConnectionLink } from '../sim/connected_history';
import { linkedHistoryEvent } from '../sim/history';
import { dayNumber } from '../sim/environment';
import { h, KeyedList, setHidden, setText } from './dom';
import type { UICtx } from './context';
import { hasPlace } from './director_model';
import type { World } from '../sim/types';

/** The established viewer convention treats (0,0) as an unlocated event. */
export function historyEventDestination(w: World, eventId: number): { id: number } | { x: number; y: number } | null {
  const event = linkedHistoryEvent(w, eventId);
  if (!event) return null;
  const id = event.ids.find(id => w.byId.has(id));
  return id ? { id } : hasPlace(event) ? { x: event.x, y: event.y } : null;
}

export function createConnectedHistory(ctx: UICtx, onNavigate: (id: number) => void) {
  if (ctx.inhabitMode) return { el: h('div', { hidden: true }), update(_view?: ConnectedHistoryView) {}, reset() {} };
  const heading = h('h3', { class: 'sub-h cap' });
  const box = h('div', { class: 'connected-accounts' });
  const empty = h('p', { class: 'muted' }, 'No connected account is retained for this selection.');
  const retention = h('p', { class: 'muted connected-retention' });
  const moreButton = h('button', { type: 'button', class: 'btn sm connected-more', hidden: true, onClick: () => { more = !more; paint(); } });
  const el = h('section', { class: 'connected-history', 'aria-label': 'Connected history', hidden: true }, heading,
    h('p', { class: 'muted connected-hint' }, 'Viewer records: what people did here and what followed. This is wider than any one person’s knowledge.'), box, empty, moreButton, retention);
  let view: ConnectedHistoryView | undefined, signature = '', more = false;
  const opened = new Set<string>(), extra = new Set<string>();

  interface LinkRow { el: HTMLButtonElement; id: number }
  interface StepRow { el: HTMLElement; when: HTMLElement; text: HTMLElement; links: KeyedList<ConnectionLink, LinkRow>; event: HTMLButtonElement; eventId?: number }
  interface StepData { step: ConnectionStep; story: ConnectedStory; index: number }
  function stepsAt(parent: HTMLElement): KeyedList<StepData, StepRow> {
    return new KeyedList<StepData, StepRow>(parent, () => {
      const when = h('span', { class: 'connected-when num' }), text = h('p', { class: 'connected-fact' });
      const linkBox = h('span', { class: 'connected-links' });
      const links = new KeyedList<ConnectionLink, LinkRow>(linkBox, () => {
        const button = h('button', { type: 'button', class: 'btn sm connected-person' });
        const row = { el: button, id: 0 }; button.onclick = () => onNavigate(row.id); return row;
      }, (row, link) => { row.id = link.id; row.el.dataset.entityId = String(link.id); row.el.disabled = !link.available; setText(row.el, link.label); });
      const event = h('button', { type: 'button', class: 'btn sm connected-event', hidden: true });
      const row: StepRow = { el: h('li', { class: 'connected-step' }, when, text, linkBox, event), when, text, links, event };
      event.onclick = () => {
        if (row.eventId === undefined) return;
        const destination = historyEventDestination(ctx.game.world, row.eventId);
        if (!destination) return;
        if ('id' in destination) onNavigate(destination.id); else ctx.game.flyTo(destination.x, destination.y);
      };
      return row;
    }, (row, { step, story }) => {
      row.el.dataset.tick = String(step.tick);
      setText(row.when, `Day ${dayNumber(step.tick)} · tick ${step.tick}${step.until === undefined ? '' : `–${step.until}`}`);
      setText(row.text, step.text);
      row.links.sync(step.people.flatMap(id => { const link = story.links.find(l => l.id === id); return link ? [link] : []; }), link => String(link.id));
      row.eventId = step.eventId;
      const available = step.eventId !== undefined && !!historyEventDestination(ctx.game.world, step.eventId);
      setHidden(row.event, !available);
      if (step.eventId !== undefined) { row.event.dataset.eventId = String(step.eventId); setText(row.event, `Look at event #${step.eventId}`); }
    });
  }
  interface CardRow {
    el: HTMLElement; story: ConnectedStory | null; summary: HTMLButtonElement; title: HTMLElement; connection: HTMLElement;
    content: HTMLElement; place: HTMLButtonElement; steps: KeyedList<StepData, StepRow>; more: HTMLButtonElement;
    additionalBox: HTMLElement; additional: KeyedList<StepData, StepRow>; limits: HTMLElement; limitsKey: string;
  }
  const cards = new KeyedList<ConnectedStory, CardRow>(box, () => {
    const title = h('span', { class: 'connected-title' }), connection = h('span', { class: 'connected-connection' });
    const summary = h('button', { type: 'button', class: 'connected-summary' }, title, connection);
    const place = h('button', { type: 'button', class: 'btn sm connected-place', hidden: true });
    const stepBox = h('ol', { class: 'connected-steps' }), additionalBox = h('ol', { class: 'connected-steps connected-additional', hidden: true });
    const more = h('button', { type: 'button', class: 'btn sm connected-records', hidden: true }), limits = h('div', { class: 'connected-limits' });
    const content = h('div', { class: 'connected-content', hidden: true }, place, stepBox, more, additionalBox, limits);
    const row: CardRow = { el: h('article', { class: 'connected-card' }, summary, content), story: null, summary, title, connection, content, place, steps: stepsAt(stepBox), more, additionalBox, additional: stepsAt(additionalBox), limits, limitsKey: '' };
    summary.onclick = () => { if (!row.story) return; opened.has(row.story.key) ? opened.delete(row.story.key) : opened.add(row.story.key); paint(); };
    more.onclick = () => { if (!row.story) return; extra.has(row.story.key) ? extra.delete(row.story.key) : extra.add(row.story.key); paint(); };
    place.onclick = () => { if (row.story?.placeId) onNavigate(row.story.placeId); };
    return row;
  }, (row, story) => {
    row.story = story; row.el.dataset.storyKey = story.key; row.el.dataset.storyKind = story.kind; row.el.dataset.complete = String(story.complete);
    const open = opened.has(story.key), expanded = extra.has(story.key);
    setText(row.title, story.title); setText(row.connection, story.connection); row.summary.setAttribute('aria-expanded', String(open)); setHidden(row.content, !open);
    if (!open) return;
    const place = story.links.find(l => l.id === story.placeId);
    setHidden(row.place, !place);
    if (place) { row.place.dataset.entityId = String(place.id); row.place.disabled = !place.available; setText(row.place, `Look at ${place.label}`); }
    row.steps.sync(story.steps.map((step, index) => ({ step, story, index })), data => String(data.index));
    setHidden(row.more, !story.additional.length); row.more.setAttribute('aria-expanded', String(expanded));
    setText(row.more, `${expanded ? 'Hide' : 'Show'} ${story.additional.length} other retained records at this place`);
    setHidden(row.additionalBox, !expanded);
    row.additional.sync(expanded ? story.additional.map((step, index) => ({ step, story, index })) : [], data => String(data.index));
    const key = JSON.stringify(story.limits); if (key !== row.limitsKey) { row.limitsKey = key; row.limits.replaceChildren(...story.limits.map(text => h('p', null, text))); }
  });
  function paint(): void {
    if (!view) { setHidden(el, true); cards.sync([], story => story.key); return; }
    cards.sync(more ? view.stories : view.stories.slice(0, 4), story => story.key);
    setText(heading, `Connected history · ${view.stories.length} retained ${view.stories.length === 1 ? 'account' : 'accounts'}`);
    setHidden(empty, view.stories.length > 0); setHidden(moreButton, view.stories.length <= 4);
    setText(moreButton, more ? 'Show four accounts' : `Show all ${view.stories.length} retained accounts`);
    setText(retention, view.retention); setHidden(el, false);
  }
  return {
    el,
    update(next?: ConnectedHistoryView) {
      if (next) setText(retention, next.retention);
      const sig = next ? JSON.stringify(next.stories) : '';
      if (sig === signature && !!view === !!next) { view = next; return; }
      if (!view && next?.stories[0]) opened.add(next.stories[0].key);
      signature = sig; view = next; paint();
    },
    reset() { signature = ''; view = undefined; more = false; opened.clear(); extra.clear(); paint(); },
  };
}
