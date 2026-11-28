import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { consume, conservationReport } from '../src/sim/economy';
import { dueKindness, rememberKindness } from '../src/sim/kindness';
import { relOf } from '../src/sim/relations';
import { perceive } from '../src/sim/perception';
import { rebuildMobileGrid } from '../src/sim/registry';
import { stepWorld } from '../src/sim/world';
import { addPerson, done, stage } from './helpers/kit';

function scene(version = 285) {
  const s = stage('return-kindness');
  const w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const giver = addPerson(s, 'Ada', 40, 40, { inv: { bread: 4 } });
  const helper = addPerson(s, 'Dov', 43, 40);
  relOf(helper, giver.id).affinity = 75;
  done(s);
  return { w, giver, helper };
}
it('carries spare food to the remembered helper days later and closes the note only at delivery', () => {
  const { w, giver, helper } = scene();
  rememberKindness(w, giver, helper, 'grief visit');
  expect(dueKindness(w, giver)).toBeUndefined();
  w.tick += 2 * DAY;
  const loaded = deserializeWorld(serializeWorld(w));
  expect(loaded.persons.find(p => p.id === giver.id)?.kindness).toEqual(giver.kindness);
  rebuildMobileGrid(w);
  perceive(w, giver);
  const option = generateOptions(w, giver, true, true).options.find(o => o.tag === 'kindness');
  expect(option?.targetId).toBe(helper.id);
  giver.nextThink = helper.nextThink = w.tick + 1000;
  startActivity(w, giver, option!.make!()!);
  for (let i = 0; i < 500 && giver.kindness; i++) stepWorld(w);
  expect(giver.kindness).toBeUndefined();
  expect(helper.inv.bread).toBe(1);
  expect(w.events.some(e => e.text.includes('to thank them for sitting with the grieving'))).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
});
it('ignores earlier rules and same-household help, and an unpaid kindness fades', () => {
  const {w,giver,helper} = scene(284);
  rememberKindness(w,giver,helper,'fetch home');
  expect(giver.kindness).toBeUndefined();
  w.settings.rulesVersion = 285;
  rememberKindness(w,giver,giver,'fetch home');
  expect(giver.kindness).toBeUndefined();
  rememberKindness(w,giver,helper,'fetch home');
  w.tick += 7 * DAY;
  expect(dueKindness(w,giver)).toBeUndefined();
});

it('keeps the thank-you outstanding when the giver spends the portion on the way', () => {
  const { w, giver, helper } = scene();
  rememberKindness(w, giver, helper, 'fetch home');
  w.tick += 2 * DAY;
  rebuildMobileGrid(w);
  perceive(w, giver);
  const offer = generateOptions(w, giver, true, true).options.find(o => o.tag === 'kindness');
  giver.nextThink = helper.nextThink = w.tick + 1000;
  startActivity(w, giver, offer!.make!()!);
  consume(w, giver.inv, 'bread', 4, 'test: bread spent before handoff');
  for (let i = 0; i < 500 && !giver.log.some(e => e.text.includes('no longer have that portion')); i++) stepWorld(w);
  expect(giver.log.some(e => e.text.includes('no longer have that portion'))).toBe(true);
  expect(giver.kindness?.helper).toBe(helper.id);
  expect(helper.inv.bread ?? 0).toBe(0);
  expect(conservationReport(w).ok).toBe(true);
});
