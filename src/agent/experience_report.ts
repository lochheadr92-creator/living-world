// A truthful first-person rendering of an inhabitant transcript.
// Engine results and observations are labelled as recorded events. Model reasons and notes are always labelled as interpretation.
import type { Call, Transcript } from './transcript';

export interface UsageAndCost {
  /** measured provider totals, or null when no answered call reported usage */
  input: number | null;
  output: number | null;
  /** calculated only for complete API usage with both nonnegative rates; never an implied cost for a stub/manual run */
  cost: number | null;
  /** false when any answered call omitted usable provider usage */
  complete: boolean;
}

function measured(value: unknown): value is { input: number; output: number } {
  if (!value || typeof value !== 'object') return false;
  const u = value as Record<string, unknown>;
  return typeof u.input === 'number' && Number.isFinite(u.input) && u.input >= 0
    && typeof u.output === 'number' && Number.isFinite(u.output) && u.output >= 0;
}

function rate(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Sum only usage the provider actually returned. Partial measurements remain visible but cannot produce a total cost. */
export function usageAndCost(t: Transcript): UsageAndCost {
  const answered = t.asks.filter((a) => a.model?.ok);
  const usage = answered.map((a) => a.model?.usage).filter(measured);
  const complete = answered.length > 0 && usage.length === answered.length;
  const input = usage.length ? usage.reduce((n, u) => n + u.input, 0) : null;
  const output = usage.length ? usage.reduce((n, u) => n + u.output, 0) : null;
  const raw = t.header.model.config.costPerMillion;
  const rates = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  const inputRate = rate(rates?.input);
  const outputRate = rate(rates?.output);
  const cost = t.header.model.kind === 'api' && complete && input !== null && output !== null && inputRate !== null && outputRate !== null
    ? (input * inputRate + output * outputRate) / 1_000_000
    : null;
  return { input, output, cost, complete };
}

function chosenLabel(t: Transcript, c: Call): string {
  if (c.result?.label) return c.result.label;
  if (c.choice.kind === 'pick') {
    const key = c.choice.key;
    return t.asks[c.ask]?.observation.options.find((o) => o.key === key)?.label ?? key;
  }
  if (c.choice.kind === 'propose') return `propose ${c.choice.goal.quantity} ${c.choice.goal.item}`;
  if (c.choice.kind === 'revise') return `revise plan ${c.choice.revision.planId}`;
  if (c.choice.kind === 'fallback') return `let the engine choose (${c.choice.reason})`;
  return 'defer';
}

function latestNotes(t: Transcript) {
  for (let i = t.asks.length - 1; i >= 0; i--) {
    const ask = t.asks[i];
    if (ask.proposal?.notes) return ask.proposal.notes;
    if (ask.notes) return ask.notes;
  }
  return null;
}

/** Render only what the transcript records. An accepted choice is not described as a success without a recorded successful outcome. */
export function renderExperience(t: Transcript): string {
  const h = t.header;
  const p = h.profile;
  const latest = t.asks[t.asks.length - 1]?.observation ?? null;
  const outcomes = new Map(t.outcomes.map((o) => [o.call, o]));
  const lines: string[] = [];
  lines.push(`I am ${h.personName}. This is my account of ticks ${h.startTick} to ${t.end?.tick ?? latest?.time.tick ?? h.startTick}.`);
  if (p) {
    lines.push(`My identity: ${p.identity}`);
    lines.push(`My temperament: ${p.temperament}`);
    lines.push(`My personality: ${p.personality.join(', ')}.`);
  }
  lines.push('', 'What happened');
  for (const c of t.calls) {
    if (c.choice.kind === 'defer') continue;
    const ask = t.asks[c.ask];
    const label = chosenLabel(t, c);
    const r = c.result;
    if (r?.status === 'rejected') {
      lines.push(`Recorded event (t${c.tick}): I attempted ${label}. The world rejected it${r.reason ? `: ${r.reason}` : '.'}`);
    } else if (r?.status === 'applied') {
      lines.push(`Recorded event (t${c.tick}): I chose ${label}. The engine applied the choice.`);
      const outcome = outcomes.get(c.seq);
      if (outcome) lines.push(`Recorded event (t${outcome.tick}): ${outcome.label} ended with outcome ${outcome.outcome}${outcome.detail ? `: ${outcome.detail}` : ''}.`);
      else lines.push('Recorded event: the action remained under way or its outcome was not recorded; I cannot call it successful.');
    } else if (r) {
      lines.push(`Recorded event (t${c.tick}): ${label}. Engine result: ${r.status}${r.reason ? `: ${r.reason}` : ''}.`);
    } else {
      lines.push(`Recorded event (t${c.tick}): ${label}. No engine result was recorded.`);
    }
    if (ask?.proposal?.why) lines.push(`My interpretation: ${ask.proposal.why}`);
    const journal = ask?.proposal?.notes?.journal;
    if (typeof journal === 'string') lines.push(`My interpretation (journal, not evidence): ${journal}`);
    if (ask?.problem) lines.push(`My interpretation could not be used: ${ask.problem}.`);
  }
  if (!t.calls.some((c) => c.choice.kind !== 'defer')) lines.push('Recorded event: no consuming choice was recorded.');

  lines.push('', 'Current wants at the last recorded observation');
  if (p) for (const goal of p.goals.shortTerm) lines.push(`- ${goal}`);
  if (latest) {
    for (const [need, state] of Object.entries(latest.self.needs)) {
      if (state.state !== 'ok') lines.push(`- My ${need} was ${state.state} (${state.value}).`);
    }
  }
  if (!p && !latest) lines.push('- No current wants were recorded.');

  const factual = [...t.asks].reverse().find((a) => a.experiences !== undefined)?.experiences ?? [];
  lines.push('', 'Factual memories last shown to me (engine-derived, not model prose)');
  if (!factual.length) lines.push('- No factual memories were shown in the last recorded ask.');
  for (const x of factual) lines.push(`- Recorded event (t${x.tick}): ${x.label}; ${x.outcome}${x.detail ? `: ${x.detail}` : ''}.`);

  const notes = latestNotes(t);
  lines.push('', 'Uncertainties (my interpretation, not established facts)');
  const uncertainties = notes?.uncertainties ?? [];
  if (!uncertainties.length) lines.push('- No uncertainty was recorded.');
  for (const u of uncertainties) lines.push(`- ${u.text}`);
  lines.push('', 'Next intentions (my interpretation, not a promise of success)');
  const intentions = notes?.intentions ?? [];
  if (!intentions.length) lines.push('- No next intention was recorded.');
  for (const i of intentions) lines.push(`- ${i.text}`);

  const usage = usageAndCost(t);
  lines.push('', 'Usage and cost');
  lines.push(`- Provider-reported input tokens: ${usage.input ?? 'not reported'}; output tokens: ${usage.output ?? 'not reported'}; ${usage.complete ? 'complete for answered calls' : 'incomplete or no answered usage'}.`);
  if (usage.cost !== null) lines.push(`- Estimated cost from the explicitly supplied rates: ${usage.cost}.`);
  else if (h.model.kind === 'api') lines.push('- Cost was not calculated: complete usage and both explicit rates are required.');
  else lines.push('- No API cost: this was a stub or manual run.');
  return lines.join('\n') + '\n';
}
