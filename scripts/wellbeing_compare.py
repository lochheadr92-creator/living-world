"""Matched first year from existing mood checkpoints. Run from the checkout root with the archived assessment_out directory available."""
from pathlib import Path
from collections import Counter
import json

root=Path('assessment_out')
metrics=[]
examples=[]
for seed in ('meadow','river','forest'):
    for version in (325,326):
        folder=(root if version==325 else root/'final')/f'mood{version}-{seed}'
        totals,causes,choices=Counter(),Counter(),Counter()
        for day in range(1,13):
            row=json.loads((folder/f'{day}.json').read_text(encoding='utf8'))
            for p in row['people'].values(): totals.update(p)
            causes.update(row['causes'])
            choices.update(row['choices'])
            if version==326:
                for e in row['events']:
                    if isinstance(e[3],dict) and e[3]['kind'] in ('lift:recognition:craft','lift:recognition:gift','lift:pride:toy'):
                        examples.append(f"{seed}, tick {e[0]}, {e[1]} — {e[3]['why']} (+{e[3]['value']})")
        n=totals['awake']
        def share(keys): return round(100*sum(totals['time '+k] for k in keys.split())/n,3)
        metrics.append(dict(mean=round(totals['sum']/n,3),awake=n,travel=share('travel'),
           work=share('build haul repair craft till plant tend harvest gather operate tool_work cart_haul plan_site explore hunt butcher gear_work animal_work'),
           social=share('socialize converse visit host_meal attend_meal attend give care'),
           leisure=share('wander alone play sing'),rest=share('rest'),sleep=round(100*totals['time sleep']/(n+totals['time sleep']),3),
           hunger=round(100*totals['critical hunger']/n,4),thirst=round(100*totals['critical thirst']/n,4),
           full=totals['slots 14'],launch=choices['launch'],different=choices['boosters']+choices['pride'],
           awards={k[6:]:v for k,v in causes.items() if k.startswith(('added lift:','added pride:'))}))
out=['# First year of wellbeing · rules 326','','Normal natural worlds, 28 founders, arrivals on. Days 1–12. Earlier columns use the first 12 daily records of the matching 325 runs. See [contract and limitations](WELLBEING_326.md).','',
     '| Measure | Meadow 325 | 326 | River 325 | 326 | Forest 325 | 326 |','|---|---:|---:|---:|---:|---:|---:|']
def line(k,values):out.append('| '+k+' | '+' | '.join(map(str,values))+' |')
for k,label in zip('mean awake travel work social leisure rest sleep hunger thirst full launch different'.split(),
    ['Mean mood','Awake person ticks','Travel %','Effort activities %','Social %','Leisure proxy %','Rest %','Sleep % of all time','Critical hunger %','Critical thirst %','Full slots, ticks','Compared launches','Different top option without new effects']):
    line(label,[r[k] for r in metrics])
out+=['','Shares use waking person-ticks except sleep. Travel takes precedence over activity. Leisure counts wander, alone, play and sing labels. The comparison removes tool pride in 325 and all capped effects in 326. It measures an alternate first choice on the same legal options. It cannot prove the alternate would execute. Differences in downstream populations include path divergence.','','## Accepted thought writes','','A write includes replacement. Settling includes updated estimates and fading. These counts are neither unique people nor proof of behaviour change.','',
    '| Cause | Meadow 325 | 326 | River 325 | 326 | Forest 325 | 326 |','|---|---:|---:|---:|---:|---:|---:|']
for k in sorted(set().union(*(r['awards'] for r in metrics))):line(k,[r['awards'].get(k,0) for r in metrics])
out+=['','## Recognition observed','']+['- '+e for e in examples]
print('\n'.join(out[:19]+out[-len(examples)-1:]))
print(sum(r['different'] for r in metrics[1::2]),sum(r['launch'] for r in metrics[1::2]))
Path('docs/WELLBEING_326_RESULTS.md').write_bytes(('\n'.join(out)+'\n').encode())

