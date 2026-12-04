// The visual tells read world state and draw. They must not be the only proof of a behaviour,
// but the admission rules (who gets a mark, and how often) can be checked without a canvas world.
import { describe, expect, it } from 'vitest';
import { SocialCues, companyFace, drawStoryLens, postureOf, storyMarks } from '../src/render/tells';
import type { Conversation, Person, Relation, World } from '../src/sim/types';

function folk(id: number, x: number, y: number, extra: Partial<Person> = {}): Person {
  return {
    id, ent: 'person', alive: true, x, y, px: x, py: y, pose: 'stand', heading: 0,
    needs: { energy: 80 }, mood: { level: 0 }, relations: {}, commitments: [],
    ...extra,
  } as Person;
}

function worldOf(people: Person[], extra: Partial<World> = {}): World {
  return {
    tick: 1000,
    persons: people,
    byId: new Map(people.map((p) => [p.id, p])),
    conversations: [],
    meals: [],
    settings: { dynamics: 'rich', rulesVersion: 313 },
    ...extra,
  } as World;
}

function rel(affinity: number, grievance = 0): Relation {
  return { affinity, grievance: grievance ? { weight: grievance } : null, kin: '' } as Relation;
}

function ctx(): CanvasRenderingContext2D {
  return new Proxy({} as CanvasRenderingContext2D, {
    get: () => () => undefined,
    set: () => true,
  });
}

describe('posture', () => {
  it('shortens a tired or grieving step and lifts a glad one', () => {
    const tired = postureOf(folk(1, 0, 0, { needs: { energy: 8 } as Person['needs'], mood: { level: -4 } as Person['mood'] }), 10);
    const glad = postureOf(folk(1, 0, 0, { needs: { energy: 90 } as Person['needs'], mood: { level: 20 } as Person['mood'] }), 10);
    const grieving = postureOf(folk(1, 0, 0, { lifeEvent: { kind: 'bereaved', until: 50 } as Person['lifeEvent'] }), 10);
    expect(tired.cadence).toBeLessThan(1);
    expect(tired.bob).toBeLessThan(glad.bob);
    expect(glad.cadence).toBeGreaterThan(1);
    expect(tired.head).toBeLessThan(0);
    expect(grieving.cadence).toBeLessThan(1);
    expect(grieving.lean).toBeGreaterThan(0);
  });
});

describe('company facing', () => {
  it('turns toward a conversation partner, and toward a quiet neighbour only while at rest', () => {
    const a = folk(1, 0, 0);
    const b = folk(2, 2, 0);
    const conv = { id: 3, a: 1, b: 2, purpose: 'chat' } as Conversation;
    const talking = worldOf([a, b], { conversations: [conv] });
    expect(companyFace(talking, a, conv)).toEqual({ x: 2, y: 0, quiet: false });

    const resting = worldOf([a, b]);
    expect(companyFace(resting, a, undefined)).toEqual({ x: 2, y: 0, quiet: true });

    const walking = folk(1, 0, 0, { activity: { phase: 'travel', kind: 'haul' } as Person['activity'] });
    expect(companyFace(worldOf([walking, b]), walking, undefined)).toBeNull();
  });
});

describe('story lens', () => {
  it('marks the errand and the strongest bond and rival, and skips a mere acquaintance', () => {
    const friend = folk(2, 4, 1);
    const rival = folk(3, 5, -1);
    const acquaintance = folk(4, 6, 0);
    const self = folk(1, 0, 0, {
      commitments: [{ status: 'active', destId: 2 } as Person['commitments'][number]],
      relations: { 2: rel(40), 3: rel(-50), 4: rel(12) },
    });
    const marks = storyMarks(worldOf([self, friend, rival, acquaintance]), self);
    expect(marks.map((m) => m.kind)).toEqual(['errand', 'bond', 'rival']);
    expect(marks.map((m) => m.id)).toEqual([2, 2, 3]);
  });
});

describe('social cues', () => {
  it('shows a mediation once, and will not stack a second telling on top of it', () => {
    const a = folk(1, 0, 0, { speech: { text: '', until: 80, kind: 'say' } });
    const b = folk(2, 1, 0);
    const w = worldOf([a, b], {
      conversations: [{ id: 9, a: 1, b: 2, purpose: 'mediate' } as Conversation],
    });
    const cues = new SocialCues();
    cues.update(w, 10);
    expect(cues.shown).toBe(1);
    cues.update(w, 10.4);
    expect(cues.shown).toBe(1);
    cues.update(w, 12);
    expect(cues.shown).toBe(0);

    const telling = worldOf([
      folk(1, 0, 0, { speech: { text: '', until: 1060, kind: 'say' } }),
      folk(2, 1, 0),
    ], {
      tick: 1000,
      conversations: [
        { id: 1, a: 1, b: 2, purpose: 'info' } as Conversation,
        { id: 2, a: 1, b: 2, purpose: 'report' } as Conversation,
      ],
    });
    const news = new SocialCues();
    news.update(telling, 5);
    expect(news.shown).toBe(1);
    news.draw(ctx(), telling, 1, 5.2);
    drawStoryLens(ctx(), telling, telling.persons[0], 1, 5.2);
  });
});
