// Scripted models: deterministic stand-ins for a language model, for tests and smoke runs. No network. Each reads the observation
// (and, with memory, the notes) back out of the prompt and answers the same JSON a model would.
import { experiencesFromPrompt, observationFromPrompt, notesFromPrompt, profileFromPrompt } from './protocol';
import type { InhabitantObservation, ObservedOption } from './observe';
import type { InhabitantExperience, InhabitantNotes } from '../sim/types';
import { stubModel } from './model';
import type { ModelClient } from './model';
import { observationRefs } from './memory';
import type { NoteUpdate } from './memory';

function short(text: string, max = 180): string {
  return text.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, max);
}

/**
 * A deterministic test instrument for protocols 37/38, not a claim about language-model quality. It reads only the supplied
 * observation, profile, factual experiences and notes, then returns one offered key. Critical needs outrank personality; a failed
 * label or rejected key is avoided while another offered action remains. The engine still validates and executes the choice.
 */
export function mindModel(): ModelClient {
  return stubModel('stub:mind', (req) => {
    const o = observationFromPrompt(req.user);
    const profile = profileFromPrompt(req.user);
    if (!o || !profile) throw new Error('the mind stub requires an observation and profile');
    if (!o.options.length) throw new Error('the observation offers no options');
    const experiences = experiencesFromPrompt(req.user) ?? [];
    const notes = notesFromPrompt(req.user);
    const rejected = new Set(experiences.filter((x) => x.outcome === 'rejected').map((x) => x.label));
    const failures = experiences.filter((x) => x.outcome === 'failed');
    const failedLabels = new Set(failures.map((x) => x.label));
    const notRejected = o.options.filter((x) => !rejected.has(x.key));
    const usable = (notRejected.length ? notRejected : o.options).filter((x) => !failedLabels.has(x.label));
    const candidates = usable.length ? usable : notRejected.length ? notRejected : o.options;
    const critical = candidates.find((x) => x.need !== null && o.self.needs[x.need as keyof typeof o.self.needs]?.state === 'critical');
    const socialFirst = profile.preferences.likes.some((x) => /company|conversation|shared work/i.test(x));
    const preferred = (x: ObservedOption): boolean => socialFirst
      ? /social|visit|attend|mediate|chat/i.test(x.kind)
      : /gather|build|craft|farm|haul|fish|explore|work/i.test(x.kind);
    const choice = critical ?? candidates.find(preferred) ?? candidates[0];
    const failedPreferred = !critical && failures.find((x) => x.label !== choice.label && o.options.some((option) => option.label === x.label && preferred(option)));
    const why = critical
      ? `My ${critical.need} is critical, so I choose ${short(critical.label, 100)}.`
      : failedPreferred
        ? `I remember that ${short(failedPreferred.label, 80)} failed${failedPreferred.detail ? `: ${short(failedPreferred.detail, 80)}` : ''}. I choose ${short(choice.label, 100)} instead.`
        : socialFirst
          ? `I value company and shared obligations, so I choose ${short(choice.label, 100)}.`
          : `I value practical self-reliance, so I choose ${short(choice.label, 100)}.`;
    let update: NoteUpdate | undefined;
    if (notes) {
      // Existing inferences survive only while every citation is supported by this current observation.
      const refs = observationRefs(o);
      const uncertainty = 'Whether this choice will succeed is not yet known.';
      update = {
        goals: notes.goals.map((x) => ({ id: x.id, text: x.text })),
        intentions: [{ text: `Now: ${short(choice.label, 160)}` }],
        inferences: notes.inferences.filter((x) => x.basis.every((b) => refs.has(b))).map((x) => ({ id: x.id, text: x.text, confidence: x.confidence, basis: x.basis })),
        uncertainties: [...notes.uncertainties.filter((x) => x.text !== uncertainty).map((x) => ({ id: x.id, text: x.text })), { text: uncertainty }].slice(-8),
        journal: `${o.time.clock}: I chose ${short(choice.label, 120)}; the outcome is not yet known.`,
      };
    }
    return JSON.stringify({ choose: choice.key, why, ...(update ? { notes: update } : {}) });
  }, { policy: 'profile-experience-v1' });
}

/** picks by a fixed rule over the offered options */
export function pickerModel(rule: 'first' | 'last' | 'cycle'): ModelClient {
  const pick = (o: InhabitantObservation | null, n: number): string => {
    if (!o || !o.options.length) return 'wander';
    if (rule === 'first') return o.options[0].key;
    if (rule === 'last') return o.options[o.options.length - 1].key;
    return o.options[n % o.options.length].key;
  };
  return stubModel(`stub:${rule}`, (req, n) => JSON.stringify({ choose: pick(observationFromPrompt(req.user), n), why: `scripted: ${rule}` }));
}

const SITE_REF = /\[place:(\d+)\]/;

function siteOf(o: InhabitantObservation, id: number) {
  return o.remembered.places.find((p) => p.id === id);
}

function missingText(missing: Record<string, number | undefined> | undefined): string {
  const parts = Object.entries(missing ?? {})
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([k, n]) => `${n} ${k}`);
  return parts.length ? parts.join(', ') : 'nothing';
}

/**
 * The goal keeper (docs/INHABITANT.md, section 8), a test instrument. When the engine first offers work at an unfinished building site
 * it adopts the goal of finishing that site and writes it into its notes, but takes the first option that moment like any other: it
 * never acts on a goal at the moment of adopting it. Only a goal read back from its notes is acted on (deliver to the site, build at
 * it, or chop wood when the notes say the site lacks wood). So a choice that advances the site and is not the first option can only
 * have come from the notes. With `readNotes` off it writes notes but never reads them (the control: memory machinery on, nothing
 * remembered in effect), and with no notes in the prompt at all (a run without memory) it adopts nothing; both take the first option
 * every time.
 */
export function goalKeeperModel(opts: { readNotes?: boolean } = {}): ModelClient {
  const readNotes = opts.readNotes !== false;
  return stubModel(
    `stub:goal-keeper${readNotes ? '' : ':blind'}`,
    (req) => {
      const o = observationFromPrompt(req.user);
      const notes: InhabitantNotes | null = notesFromPrompt(req.user);
      if (!o) throw new Error('no observation in the prompt');
      const byKind = (kind: string, siteId?: number): ObservedOption | undefined => o.options.find((x) => x.kind === kind && (siteId === undefined || x.key.endsWith(':' + siteId)));
      const fallback = o.options[0]?.key ?? 'wander';
      const last = o.doing.lastResult;
      const journal = `${o.time.clock}: last ${last ? `${last.label} → ${last.outcome}${last.detail ? ' (' + last.detail + ')' : ''}` : 'nothing yet'}`;

      // what the notes say the goal is (only when allowed to read them)
      const goal = readNotes && notes ? notes.goals.find((g) => SITE_REF.test(g.text)) : undefined;
      const siteId = goal ? Number(SITE_REF.exec(goal.text)![1]) : null;

      if (siteId === null) {
        // no goal yet (or none readable): adopt one when the engine offers work at a known site, if the prompt carries notes at all
        const sites = notes ? o.remembered.places.filter((p) => / site$/.test(p.what)) : [];
        const site = sites.find((p) => o.options.some((x) => (x.kind === 'haul' || x.kind === 'build') && x.key.endsWith(':' + p.id)));
        if (!site) return JSON.stringify({ choose: fallback, why: 'nothing to pursue; taking the first option', ...(notes ? { notes: { journal } } : {}) });
        const update: NoteUpdate = {
          goals: [{ text: `Help finish the ${site.what} ${site.distance} tiles ${site.direction} [place:${site.id}]` }],
          intentions: [{ text: 'Bring what the site needs and work on it when I can' }],
          inferences: [{ text: `The site still needs: ${missingText(site.missing)}`, confidence: 0.8, basis: [`place:${site.id}`, `obs:${o.time.tick}`] }],
          uncertainties: [{ text: 'Whether anyone else is bringing materials to it' }],
          journal: `${journal}. Found an unfinished ${site.what}; I will help finish it.`,
        };
        return JSON.stringify({ choose: fallback, why: 'noting the site to help with; taking the first option for now', notes: update });
      }

      // a goal is remembered: pursue it from the notes
      const site = siteOf(o, siteId);
      const n = notes!;
      const restate = (list: { id: string; text: string }[]) => list.map((e) => ({ id: e.id, text: e.text }));
      if (!site) {
        return JSON.stringify({
          choose: fallback,
          why: 'the site I was helping with is no longer among the places I know; letting the goal go',
          notes: { goals: n.goals.filter((g) => g.id !== goal!.id).map((g) => ({ id: g.id, text: g.text })), intentions: [], inferences: [], uncertainties: restate(n.uncertainties), journal: `${journal}. The site is gone from my memory; goal dropped.` },
        });
      }
      const needs = missingText(site.missing);
      const inferences = n.inferences.map((i) => ({ id: i.id, text: i.text, confidence: i.confidence, basis: i.basis }));
      const about = inferences.find((i) => i.text.startsWith('The site still needs'));
      if (about) {
        about.text = `The site still needs: ${needs}`;
        about.confidence = needs === 'nothing' ? 0.3 : 0.8;
        about.basis = [`place:${site.id}`, `obs:${o.time.tick}`];
      }
      const stalled = last && last.outcome === 'partial' && /no materials/.test(last.detail);
      const pointless = inferences.find((i) => i.text.startsWith('Working there is pointless'));
      if (stalled && !pointless && last.t !== undefined) inferences.push({ id: '', text: 'Working there is pointless until materials arrive', confidence: 0.7, basis: [`result:${last.t}`, `place:${site.id}`] });
      const kept = inferences.filter((i) => !(i.text.startsWith('Working there is pointless') && last && last.outcome === 'success' && /Build/.test(last.label)));
      const wantsWood = /wood/.test(needs);
      const act = byKind('haul', site.id) ?? (needs === 'nothing' || !stalled ? byKind('build', site.id) : undefined) ?? (wantsWood ? o.options.find((x) => x.kind === 'gather' && x.target !== null && /^tree /.test(x.target)) : undefined);
      const update: NoteUpdate = {
        goals: restate(n.goals),
        intentions: [{ text: act ? `Now: ${act.label}` : 'Wait for a chance to get to the site' }],
        inferences: kept.map((i) => (i.id ? i : { text: i.text, confidence: i.confidence, basis: i.basis })),
        uncertainties: restate(n.uncertainties),
        journal: `${journal}. Goal: ${goal!.text.replace(SITE_REF, '').trim()}.`,
      };
      return JSON.stringify({ choose: act ? act.key : fallback, why: act ? `pursuing my goal: ${act.label}` : 'no way to advance the site now; taking the first option', notes: update });
    },
    { readNotes },
  );
}

/**
 * The proposer (docs/PROPOSED_PROJECTS.md), a test instrument. Proposes the one goal it was given the first time the observation
 * says it could be proposed at all and no batch plan is active; after that it takes the first offered option that serves the plan
 * (the engine marks a plan's own steps with the plan's goal), else the first option. With `once` it never proposes again after
 * a refusal; without it, it proposes again at every free moment (the repeat control).
 */
export function proposerModel(goal: { item: string; quantity: number; tier: 0 | 1 }, opts: { once?: boolean } = {}): ModelClient {
  let proposed = false;
  return stubModel(`stub:proposer:${goal.item}`, (req) => {
    const o = observationFromPrompt(req.user);
    if (!o) throw new Error('no observation in the prompt');
    const fallback = o.options[0]?.key ?? 'wander';
    const plan = (o.plans ?? []).find((pl) => pl.kind === 'batch' && pl.status === 'active');
    const rejected = /picked an option the world could not use/.test(req.user);
    if (!plan && o.canPropose && !rejected && (!opts.once || !proposed)) {
      proposed = true;
      return JSON.stringify({ propose: goal, why: `scripted: proposing ${goal.quantity} ${goal.item}` });
    }
    const step = plan ? o.options.find((x) => x.goal === `to ${plan.goal}`) : undefined;
    return JSON.stringify({ choose: step ? step.key : fallback, why: step ? `scripted: a step of my plan, ${step.label}` : 'scripted: first option' });
  });
}
