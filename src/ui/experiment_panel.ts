import { createExperiment, experimentFields, prepareExperimentSettings, type ExperimentConfig, type ExperimentField } from '../sim/experiment';
import { experimentPresets, presetConfiguration } from '../sim/experiment_presets';
import type { Settings } from '../sim/types';
import { h } from './dom';
import './experiment_panel.css';

const sections = ['initial', 'runtime', 'observation'] as const;
type Section = typeof sections[number];
interface Control {
  section: Section;
  id: string;
  field: ExperimentField;
  input: HTMLInputElement | HTMLSelectElement;
}

const choiceLabels: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  settlementPattern: { divided: 'Divided population', outsider: 'The outsider' },
  relationships: { strangers: 'Complete strangers', families: 'Established families' },
  geography: { islands: 'Resource islands', unequal: 'Unequal geography', 'camp-gardens': 'Camp gardens' },
  expertise: { primitive: 'Primitive beginnings', specialist: 'The specialist', distributed: 'Distributed expertise', experienced: 'Experienced founders' },
  supplies: { none: 'From nothing' },
  stockpileItem: { workshop: 'Wood, stone and clay' },
  infrastructure: { village: 'Abandoned village', unfinished: 'Unfinished construction' },
};

function displayValue(id: string, value: string | number | boolean): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (typeof value === 'number') return String(value);
  return choiceLabels[id]?.[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/-/g, ' ');
}

function writeValue(control: Control, value: string | number | boolean): void {
  if (control.input instanceof HTMLInputElement && control.input.type === 'checkbox') control.input.checked = value === true;
  else control.input.value = String(value);
}

function readValue(control: Control): string | number | boolean {
  if (control.input instanceof HTMLInputElement) {
    if (control.input.type === 'checkbox') return control.input.checked;
    return control.input.valueAsNumber;
  }
  return control.input.value;
}

export function createExperimentPanel(baseSettings: () => Settings, onValidity: (valid: boolean) => void) {
  const enabled = h('input', { type: 'checkbox', role: 'switch', id: 'lw-exp-enabled' });
  const selector = h('select', { id: 'lw-exp-preset' }, h('option', { value: '' }, 'Custom settings'),
    experimentPresets.map(p => h('option', { value: p.id, disabled: !!p.unavailable }, p.unavailable ? p.name + ' · unavailable' : p.name)));
  const unavailable = experimentPresets.filter(p => p.unavailable);
  const purpose = h('p', { class: 'si-blurb', hidden: true });
  const status = h('p', { class: 'si-blurb', role: 'status' });
  const error = h('p', { class: 'exp-error', role: 'alert', hidden: true });
  const summary = h('dl', { class: 'exp-effective' });
  const resetPreset = h('button', { id: 'lw-exp-reset-preset', type: 'button', class: 'btn', disabled: true }, 'Reset to selected preset');
  const resetDefaults = h('button', { id: 'lw-exp-reset-defaults', type: 'button', class: 'btn' }, 'Reset to ordinary defaults');
  const editor = h('div', { class: 'exp-editor', hidden: true },
    h('label', { for: selector.id }, 'Experiment preset'), selector, purpose,
    unavailable.length > 0 && h('details', {}, h('summary', {}, 'Unavailable presets'), unavailable.map(p => h('p', {}, h('b', {}, p.name), ' · ', p.unavailable))));
  const controls: Control[] = [];
  const groups = new Map<string, HTMLElement>();
  for (const section of sections) {
    for (const [id, field] of Object.entries<ExperimentField>(experimentFields[section])) {
      let group = groups.get(field.group);
      if (!group) {
        group = h('div', { class: 'exp-fields' });
        groups.set(field.group, group);
        editor.append(h('details', { 'data-exp-group': field.group }, h('summary', {}, field.group), group));
      }
      const inputId = 'lw-exp-' + section + '-' + id;
      const attrs = { id: inputId, 'aria-describedby': inputId + '-help' };
      const input = field.type === 'select'
        ? h('select', attrs, field.choices!.map(choice => h('option', { value: choice }, displayValue(id, choice))))
        : field.type === 'number'
          ? h('input', { ...attrs, type: 'number', min: field.min, max: field.max, step: field.step })
          : h('input', { ...attrs, type: 'checkbox' });
      const control = { section, id, field, input };
      writeValue(control, field.default);
      controls.push(control);
      input.addEventListener('input', refresh);
      input.addEventListener('change', refresh);
      group.append(h('div', { class: 'exp-field' },
        h('label', { for: inputId }, field.name), input,
        h('small', { id: inputId + '-help', class: 'si-blurb' }, field.description)));
    }
  }
  editor.append(status, h('details', {}, h('summary', {}, 'Effective configuration'), summary), resetPreset, resetDefaults);
  const panel = h('details', { id: 'lw-exp-panel', class: 'exp-panel' },
    h('summary', {}, 'Experimental Conditions'),
    h('label', { class: 'exp-master' }, enabled, 'Enable experimental conditions'), editor, error);

  function read(): ExperimentConfig {
    const values: Record<Section, Record<string, string | number | boolean>> = { initial: {}, runtime: {}, observation: {} };
    for (const c of controls) values[c.section][c.id] = readValue(c);
    return createExperiment(values);
  }
  function write(config: ExperimentConfig): void {
    for (const c of controls) writeValue(c, (config[c.section] as Record<string, string | number | boolean>)[c.id]);
  }
  function settings(): Settings {
    const base = baseSettings();
    return enabled.checked ? prepareExperimentSettings({ ...base, experiment: read() }) : base;
  }
  function refresh(): void {
    editor.hidden = !enabled.checked;
    error.hidden = true;
    if (!enabled.checked) { onValidity(true); return; }
    const selected = experimentPresets.find(p => p.id === selector.value);
    resetPreset.disabled = !selected;
    purpose.hidden = !selected;
    purpose.textContent = selected?.purpose ?? '';
    try {
      const effective = settings();
      const config = effective.experiment!;
      const active = selected && JSON.stringify(config) === JSON.stringify(presetConfiguration(selected));
      status.textContent = (selected ? (active ? selected.name : selected.name + ' · customised') : 'Custom settings') + ' · ' + effective.population + ' founders';
      summary.replaceChildren(...controls.flatMap(c => {
        const value = c.id === 'population' ? effective.population : readValue(c);
        return [h('dt', {}, c.field.name), h('dd', {}, displayValue(c.id, value))];
      }));
      onValidity(true);
    } catch (e) {
      status.textContent = selected ? selected.name + ' · customised' : 'Custom settings';
      summary.replaceChildren();
      error.hidden = false;
      error.textContent = e instanceof Error ? e.message : String(e);
      onValidity(false);
    }
  }
  function restore(config?: ExperimentConfig): void {
    const match = config && experimentPresets.find(p => p.settings && !p.unavailable && JSON.stringify(presetConfiguration(p)) === JSON.stringify(config));
    let sameDraft = false;
    if (config && enabled.checked) {
      try { sameDraft = JSON.stringify(config) === JSON.stringify(read()); } catch { /* an invalid draft cannot equal a stored configuration */ }
    }
    if (!sameDraft) selector.value = match?.id ?? '';
    enabled.checked = !!config;
    write(config ?? createExperiment());
    refresh();
  }
  enabled.addEventListener('change', refresh);
  selector.addEventListener('change', () => {
    const selected = experimentPresets.find(p => p.id === selector.value);
    if (selected) write(presetConfiguration(selected));
    refresh();
  });
  resetPreset.addEventListener('click', () => {
    const selected = experimentPresets.find(p => p.id === selector.value);
    if (selected) write(presetConfiguration(selected));
    refresh();
  });
  resetDefaults.addEventListener('click', () => { restore(); enabled.focus(); });
  return { panel, settings, refresh, restore };
}
