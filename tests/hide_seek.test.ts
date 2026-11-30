// Rules 302: hide and seek is played, and games are spoken in order (src/sim/hide_seek.ts; childhood.ts, play.ts GAME_SCRIPT, social.ts,
// dialogue.ts, activities.ts stepTravel). Every situation here is STAGED: it checks a rule, it is not an example of spontaneous
// behaviour. The ordinary-world origin is the speech recording of 1 December 2026 (ten days, three seeds: most games had a child say
// the same line two or three times, the hider said the seeker's line, and no child moved in any game). Each check has the contrast
// with the rules before 302 (298 here: 299 to 301 belong to other streams and are not in this checkout).
import { afterEach, describe, expect, it } from 'vitest';
import { startActivity } from '../src/sim/activities';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { PANTRY_ASK, smallTalk } from '../src/sim/dialogue';
import { conservationReport } from '../src/sim/economy';
import { FIND_NEAR, HIDE_MAX, HIDE_NEAR, HIDE_REACH, HIDE_SEEK_PARTS, THANKS_HOLD, clearLine, hidingSpot, setHideSeek } from '../src/sim/hide_seek';
import { perceive } from '../src/sim/perception';
import { GAMES, GAME_SCRIPT, playedToday } from '../src/sim/play';
import type { Game } from '../src/sim/play';
import { newRelation } from '../src/sim/relations';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, pin, stage } from './helpers/kit';
import type { Person, World } from '../src/sim/types';

afterEach(() => setHideSeek(true));

const BEFORE = 298;
const dist = (a: Person, b: Person) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Talia, eight, beside Wes, ten, who is not of her family, by day. She has had every game today but `game`, so that is what she asks
 * for. With `hut`, a hut stands five tiles east of them and both hold a belief of it; `knows` narrows who does.
 */
function pair(version: number, opts: { game?: Game; hut?: boolean; knows?: 'both' | 'asked' | 'asker' | 'none'; tag?: string } = {}) {
  const game = opts.game ?? 'hide';
  const s = stage(`hide-seek-${version}-${game}-${opts.hut ? 'hut' : 'open'}-${opts.knows ?? 'both'}-${opts.tag ?? ''}`), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version; w.tick = DAY;
  const p = addPerson(s, 'Talia', 40, 40, { age: 8, traits: { sociability: 0.9, curiosity: 0.9 } });
  const q = addPerson(s, 'Wes', 41.5, 40, { age: 10, traits: { sociability: 0.9 } });
  const r = addPerson(s, 'Rhea', 30, 30, { age: 30 });
  const hut = opts.hut ? building(s, 'hut', 46, 39) : null;
  done(s);
  for (const x of [p, q]) {
    x.needs = { hunger: 95, thirst: 95, energy: 95, warmth: 95, safety: 95, social: 90 };
    for (const k of Object.keys(x.beliefs)) if (x.beliefs[k as unknown as number].kind === 'building') delete x.beliefs[k as unknown as number];
  }
  if (hut) {
    const knows = opts.knows ?? 'both';
    if (knows === 'both' || knows === 'asker') learn(w, p, hut);
    if (knows === 'both' || knows === 'asked') learn(w, q, hut);
  }
  p.relations[q.id] = { ...newRelation(), affinity: 60, trust: 40, familiarity: 5 };
  q.relations[p.id] = { ...newRelation(), affinity: 60, trust: 40, familiarity: 5 };
  for (const g of GAMES) if (g !== game) p.cooldowns['game:' + g] = w.tick + DAY;
  pin(q); pin(r); perceive(w, p);
  const offer = () => generateOptions(w, p, true, true).options.find((o) => o.key === `socialize:${q.id}:play_together`);
  // Wes is held still until he is asked (a staged bystander), and is let go then: a held person does not walk
  const reach = () => { const o = offer(); expect(o, 'play is on offer').toBeTruthy(); startActivity(w, p, o!.make!()!); for (let i = 0; i < 200 && !w.conversations[0]?.childhood; i++) { if (w.conversations[0]) delete q.cooldowns.pause; stepWorld(w); } delete q.cooldowns.pause; return w.conversations[0]; };
  return { w, p, q, r, hut, offer, reach };
}

/** Step the game to its end, keeping what each child said (each new bubble once), how far each got from where they began, and the phases seen. */
function play(f: ReturnType<typeof pair>, each?: (w: World) => void) {
  const said: { who: string; text: string }[] = [], last = new Map<number, unknown>();
  const from = new Map([f.p, f.q].map((x) => [x.id, { x: x.x, y: x.y }]));
  const far = new Map([[f.p.id, 0], [f.q.id, 0]]);
  const phases: string[] = [], poses = new Set<string>();
  let hidden = false, apart = 0;
  const note = () => {
    for (const x of [f.p, f.q]) {
      if (x.speech && x.speech !== last.get(x.id)) said.push({ who: x.name, text: x.speech.text });
      last.set(x.id, x.speech);
      far.set(x.id, Math.max(far.get(x.id)!, Math.hypot(x.x - from.get(x.id)!.x, x.y - from.get(x.id)!.y)));
      poses.add(`${x.name}:${x.pose}`);
    }
    const h = f.w.conversations[0]?.childhood?.hide;
    if (h) {
      const tag = `${h.round}:${h.phase}:${h.hider === f.p.id ? f.p.name : f.q.name}`;
      if (phases[phases.length - 1] !== tag) phases.push(tag);
      const hider = h.hider === f.p.id ? f.p : f.q;
      if (h.phase !== 'meet' && hider.activity?.phase === 'work' && !clearLine(f.w, f.p.x, f.p.y, f.q.x, f.q.y)) hidden = true;
    }
    apart = Math.max(apart, dist(f.p, f.q));
  };
  note();
  for (let n = 0; n < HIDE_MAX + 200 && f.p.convId; n++) { stepWorld(f.w); each?.(f.w); note(); }
  return { said, far, phases, poses, hidden, apart };
}
const lines = (said: { who: string; text: string }[], who: string) => said.filter((l) => l.who === who).map((l) => l.text);
const noRepeats = (list: string[]) => new Set(list).size === list.length;

describe('rules 302 is registered', () => {
  it('is registered and supported (the current version may be later), with two parts', () => {
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(302);
    expect(SUPPORTED_RULES_VERSIONS).toContain(302);
    expect(HIDE_SEEK_PARTS).toEqual(['hide', 'lines']);
  });
});

describe('hide: a place to hide', () => {
  it('a building between two points blocks the line; open ground does not', () => {
    const f = pair(302, { hut: true, tag: 'line' });
    expect(clearLine(f.w, 40.5, 40.5, 44.5, 40.5)).toBe(true);
    expect(clearLine(f.w, 40.5, 39.5, 50.5, 39.5)).toBe(false);
  });

  it('the spot is beside a building the hider holds a belief of, out of the counting child\'s sight, 3 to 10 tiles off; none without that belief', () => {
    const f = pair(302, { hut: true, tag: 'spot' });
    const spot = hidingSpot(f.w, f.q, f.p.x, f.p.y);
    expect(spot).toBeTruthy();
    expect(spot!.behind).toBe('hut');
    expect(spot!.place).toBe(f.hut!.id);
    const d = Math.hypot(spot!.x - f.p.x, spot!.y - f.p.y);
    expect(d).toBeGreaterThanOrEqual(HIDE_NEAR);
    expect(d).toBeLessThanOrEqual(HIDE_REACH);
    expect(clearLine(f.w, f.p.x, f.p.y, spot!.x, spot!.y)).toBe(false);
    // the same hut stands there, but he has never seen it or been told of it
    const blind = pair(302, { hut: true, knows: 'asker', tag: 'spot' });
    expect(hidingSpot(blind.w, blind.q, blind.p.x, blind.p.y)).toBeNull();
  });
});

describe('hide: the game on foot', () => {
  it('before 302 both stand for 120 ticks and the one who said "I will hide" says the seeker\'s line', () => {
    const f = pair(BEFORE, { hut: true });
    const c = f.reach();
    expect(c?.childhood?.game).toBe('hide');
    expect(c?.childhood?.hide).toBeUndefined();
    const g = play(f);
    expect(Math.max(...g.far.values())).toBeLessThan(0.5);
    expect(lines(g.said, 'Wes')).toContain('Yes. Close your eyes and count, and I will hide.');
    expect(lines(g.said, 'Wes')).toContain('Ready or not, here I come.');
    expect(noRepeats(lines(g.said, 'Wes'))).toBe(false);
    expect(f.p.lastInteraction?.outcome).toBe('Hide and seek completed');
  });

  it('at 302 the one asked runs behind the hut and crouches, the asker counts and then finds him, they swap once, and it is paid as any game', () => {
    const f = pair(302, { hut: true });
    const c = f.reach();
    expect(c?.childhood?.hide?.hider).toBe(f.q.id);
    expect(c?.childhood?.hide?.behind).toBe('hut');
    expect(f.q.activity?.label).toBe('Hiding from Talia behind the hut');
    expect(f.p.activity?.label).toBe('Counting while Wes hides');
    const copy = deserializeWorld(serializeWorld(f.w));
    expect(serializeWorld(copy)).toBe(serializeWorld(f.w));
    const g = play(f, () => stepWorld(copy));
    expect(serializeWorld(copy), 'the game continues exactly through a save and load').toBe(serializeWorld(f.w));
    // both rounds, each child hiding once, each found by sight or by coming close
    expect(g.phases).toEqual(['0:count:Wes', '0:seek:Wes', '0:meet:Wes', '1:count:Talia', '1:seek:Talia', '1:meet:Talia']);
    expect(g.hidden, 'a hider stood where the other could not see them').toBe(true);
    expect(g.far.get(f.q.id)!).toBeGreaterThanOrEqual(HIDE_NEAR);
    expect(g.far.get(f.p.id)!).toBeGreaterThanOrEqual(HIDE_NEAR);
    expect(g.apart).toBeLessThanOrEqual(HIDE_REACH + 1);
    expect(g.poses.has('Wes:run')).toBe(true);
    // the words: each line once, the counting and "here I come" by the one seeking
    const talia = lines(g.said, 'Talia'), wes = lines(g.said, 'Wes');
    expect(noRepeats(talia)).toBe(true);
    expect(noRepeats(wes)).toBe(true);
    expect(talia.slice(0, 4)).toEqual(['Will you play hide and seek with me? I will count.', 'One, two, three, four, five…', 'Ready or not, here I come.', 'Found you! My turn to hide.']);
    expect(wes).toEqual(['Yes. Close your eyes and count, and I will hide.', 'One, two, three, four, five…', 'Ready or not, here I come.', 'Found you! That was a good game.']);
    // paid, limited and remembered as every game is
    expect(f.p.lastInteraction?.outcome).toBe('Hide and seek completed');
    for (const x of [f.p, f.q]) {
      expect(playedToday(f.w, x, 'hide')).toBe(true);
      expect(x.relations[x === f.p ? f.q.id : f.p.id].childhood?.[0].kind).toBe('play_together');
      expect(x.log.some((l) => /hide|hiding/i.test(l.text))).toBe(true);
    }
    expect(dist(f.p, f.q)).toBeLessThanOrEqual(3);
    expect(f.offer(), 'she has now had all four').toBeUndefined();
    expect(conservationReport(f.w).ok).toBe(true);
  });

  it('with no building known the game is played standing, with the roles right and each line once', () => {
    const f = pair(302, { hut: false });
    const c = f.reach();
    expect(c?.childhood?.game).toBe('hide');
    expect(c?.childhood?.hide).toBeUndefined();
    const g = play(f);
    expect(Math.max(...g.far.values())).toBeLessThan(0.5);
    const talia = lines(g.said, 'Talia'), wes = lines(g.said, 'Wes');
    expect(noRepeats(talia) && noRepeats(wes)).toBe(true);
    expect(talia).toContain('Ready or not, here I come.');
    expect(wes).not.toContain('Ready or not, here I come.');
    expect(f.p.lastInteraction?.outcome).toBe('Hide and seek completed');
  });

  it('a seeker who cannot get round to look runs out of time and gives up, the hider comes out to her, and they go on to the second round', () => {
    const f = pair(302, { hut: true, tag: 'give-up' });
    f.reach();
    // she is held where she stands for the whole search (staged), and let go when it is over
    const g = play(f, (w) => { if (w.conversations[0]?.childhood?.hide?.phase === 'seek') f.p.cooldowns.pause = w.tick + 2; });
    expect(lines(g.said, 'Talia')).toContain('I give up. Come out!');
    expect(lines(g.said, 'Wes')).toContain('Here I am! Now you hide.');
    expect(g.phases).toEqual(['0:count:Wes', '0:seek:Wes', '0:meet:Wes', '1:count:Talia', '1:seek:Talia', '1:meet:Talia']);
    expect(noRepeats(lines(g.said, 'Talia')) && noRepeats(lines(g.said, 'Wes'))).toBe(true);
    expect(f.p.lastInteraction?.outcome).toBe('Hide and seek completed');
    expect(dist(f.p, f.q)).toBeLessThanOrEqual(3);
  });

  it('a hider who grows hungry ends it as any childhood time ends, with nothing paid', () => {
    const f = pair(302, { hut: true, tag: 'hungry' });
    f.reach();
    let n = 0;
    play(f, () => { if (++n === 25) f.q.needs.hunger = 10; });
    expect(f.p.lastInteraction?.outcome).toBe('time together unfinished');
    expect(playedToday(f.w, f.q, 'hide')).toBe(false);
    expect(f.p.relations[f.q.id].childhood).toBeUndefined();
  });

  it('with the part off it is the standing game, still with its lines in order', () => {
    setHideSeek(false, 'hide');
    const f = pair(302, { hut: true, tag: 'off' });
    expect(f.reach()?.childhood?.hide).toBeUndefined();
    const g = play(f);
    expect(Math.max(...g.far.values())).toBeLessThan(0.5);
    expect(noRepeats(lines(g.said, 'Talia')) && noRepeats(lines(g.said, 'Wes'))).toBe(true);
  });
});

describe('lines: games', () => {
  it('every game has five lines, each different, and in hide and seek the one who asked is the one who counts first', () => {
    for (const g of GAMES) {
      expect(GAME_SCRIPT[g].length).toBe(5);
      for (const who of ['a', 'b']) expect(noRepeats(GAME_SCRIPT[g].filter((l) => l.who === who).map((l) => l.text))).toBe(true);
      expect(GAME_SCRIPT[g].every((l) => l.at > 0 && l.at < 120)).toBe(true);
    }
    expect(GAME_SCRIPT.hide.find((l) => l.text.startsWith('Ready or not'))?.who).toBe('a');
  });

  for (const game of ['guess', 'chase', 'house'] as Game[]) {
    it(`${game}: before 302 a child repeats a line; at 302 nobody does, and with the part off they do again`, () => {
      const old = pair(BEFORE, { game });
      old.reach();
      const was = play(old).said;
      expect(noRepeats(lines(was, 'Talia')) && noRepeats(lines(was, 'Wes'))).toBe(false);
      const now = pair(302, { game });
      now.reach();
      const is = play(now).said;
      expect(noRepeats(lines(is, 'Talia')) && noRepeats(lines(is, 'Wes'))).toBe(true);
      expect(is.length).toBeGreaterThanOrEqual(7);
      expect(now.p.lastInteraction?.outcome).toMatch(/completed$/);
      setHideSeek(false, 'lines');
      const off = pair(302, { game, tag: 'off' });
      off.reach();
      const back = play(off).said;
      expect(noRepeats(lines(back, 'Talia')) && noRepeats(lines(back, 'Wes'))).toBe(false);
    });
  }
});

describe('lines: a thank-you for somebody else', () => {
  /** a thank-you to Rhea falls due while Talia is in a game with Wes */
  const due = (version: number, at: number, tag: string) => {
    const f = pair(version, { game: 'guess', tag });
    f.reach();
    const text = 'Bless you, Rhea.';
    f.w.delayed.push({ tick: f.w.tick + at, id: f.p.id, text, ...(version >= 302 ? { to: f.r.id } : {}) });
    let inTalk = false, after = false, was: unknown = null;
    for (let n = 0; n < 400; n++) {
      stepWorld(f.w);
      // where she was when the line was first said
      // (a talk she begins in the very tick she says it is not a talk it was said into)
      const talk = f.w.conversations.find((c) => c.id === f.p.convId);
      if (f.p.speech?.text === text && f.p.speech !== was && !inTalk && !after) { if (talk && talk.start < f.w.tick - 1) inTalk = true; else after = true; }
      was = f.p.speech;
    }
    return { inTalk, after, left: f.w.delayed.length };
  };

  it('before 302 it is said into the game', () => {
    expect(due(BEFORE, 5, 'early')).toMatchObject({ inTalk: true, left: 0 });
  });

  it('at 302 it waits for the game to end, and is said then if that is soon', () => {
    expect(THANKS_HOLD).toBeGreaterThan(60);
    expect(due(302, 60, 'late')).toEqual({ inTalk: false, after: true, left: 0 });
  });

  it('at 302 it is dropped when the talk outlasts it', () => {
    const f = pair(302, { game: 'guess', tag: 'drop' });
    f.reach();
    f.w.delayed.push({ tick: f.w.tick - THANKS_HOLD + 5, id: f.p.id, text: 'Bless you, Rhea.', to: f.r.id });
    let said = false;
    for (let n = 0; n < 400; n++) { stepWorld(f.w); if (f.p.speech?.text === 'Bless you, Rhea.') said = true; }
    expect(said).toBe(false);
    expect(f.w.delayed.length).toBe(0);
  });

  it('a thank-you to the one being talked with is said at once', () => {
    const f = pair(302, { game: 'guess', tag: 'same' });
    f.reach();
    f.w.delayed.push({ tick: f.w.tick + 3, id: f.p.id, text: 'Bless you, Wes.', to: f.q.id });
    let said = false;
    for (let n = 0; n < 10; n++) { stepWorld(f.w); if (f.p.speech?.text === 'Bless you, Wes.' && f.p.convId) said = true; }
    expect(said).toBe(true);
  });
});

describe('lines: small talk and the neighbour ask', () => {
  it('a reply to small talk is never the line it answers, in any weather', () => {
    const f = pair(302, { tag: 'talk' });
    let echoes = 0, replies = 0;
    for (const weather of [{ rain: 0, storm: 0, cloud: 0 }, { rain: 0.8, storm: 0, cloud: 0.9 }, { rain: 0, storm: 0.9, cloud: 0.9 }, { rain: 0, storm: 0, cloud: 0.8 }]) {
      Object.assign(f.w.weather, weather);
      for (let t = 0; t < 4000; t += 80) for (let a = 1; a < 12; a++) {
        f.w.tick = DAY + t;
        const first = smallTalk(f.w, a, a + 1, false, false, false);
        if (smallTalk(f.w, a + 1, a, false, false, false) === first) echoes++;
        expect(smallTalk(f.w, a + 1, a, false, false, false, first)).not.toBe(first);
        replies++;
      }
    }
    expect(replies).toBeGreaterThan(2000);
    expect(echoes, 'without the rule the same line does come back').toBeGreaterThan(0);
  });

  it('the neighbour ask has four wordings, the first being the old one', () => {
    expect(PANTRY_ASK.length).toBe(4);
    expect(noRepeats([...PANTRY_ASK])).toBe(true);
    expect(PANTRY_ASK[0]).toBe('Our food is running low. Could you spare a portion from home?');
    expect(FIND_NEAR).toBeGreaterThan(0);
  });
});
