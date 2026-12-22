"""Aggregate completed daily mood_observe checkpoints. Run from the repository root."""
import collections as co
import json, math, sys
from pathlib import Path

def read(path):
    return json.loads(path.read_text(encoding='utf8'))

def summary(root):
    totals, hist, causes, choices, events = [co.Counter() for _ in range(5)]
    groups = co.defaultdict(co.Counter)
    owners, used, awards = set(), set(), co.Counter()
    last, traces = {}, []
    days = 0
    for day in range(1,46):
        path = root / f'{day}.json'
        if not path.exists(): break
        days = day
        row = read(path)
        hist.update(row['hist'])
        causes.update(row['causes'])
        choices.update(row['choices'])
        for pid,c in row['people'].items():
            totals.update(c)
            name,hh,hub,age,stage,role,winter = row['groups'][pid]
            for group in [f'person {pid} {name}',f'house {hh}',f'hub {hub}',f'age {age}',stage,role,
                          'winter' if winter else 'outside winter',f'days {(day-1)//15*15+1}-{((day-1)//15+1)*15}']:
                groups[group].update(c)
        for e in row['events']:
            tick,name,pid,what = e[:4]
            if isinstance(what,dict):
                awards[pid]+=1
                what=what['kind']
                last[pid,'thought']=e
            events[what]+=1
            if what=='completed':
                owners.add(e[4])
                last[pid,'made']=e
            if what=='other': used.add(e[4])
            if what=='recognised' or (what=='choice' and len(traces)<4):
                traces.append([last.get((pid,'made')),last.get((pid,'thought')),e])
    if days==0: return
    n=totals['awake']
    def quantile(q):
        acc=0
        for m,v in sorted((float(k),v) for k,v in hist.items()):
            acc+=v
            if acc>=n*q/100:return m
    def pct(*keys):
        return round(100*sum(totals[k] for k in keys)/n,3)
    def time(kinds):
        return pct(*['time '+k for k in kinds.split()])
    stats=dict(days=days,awake=n,mean=round(totals['sum']/n,3),body=round(totals['body']/n,3),
      quantiles=[quantile(q) for q in (0,5,10,25,50,75,90,95,100)],
      positive=round(100*sum(v for k,v in hist.items() if float(k)>0)/n,3),
      negative=round(100*sum(v for k,v in hist.items() if float(k)<0)/n,3),
      travel=time('travel'),work=time('build haul repair craft till plant tend harvest gather operate tool_work cart_haul plan_site explore hunt butcher gear_work animal_work'),
      social=time('converse socialize visit host_meal attend_meal attend give care'),attend=time('attend'),
      leisure=time('alone wander play sing'),rest=time('rest'),eat=time('eat eat_store drink'),
      sleep=round(100*totals['time sleep']/(n+totals['time sleep']),3),
      breaks=round(totals['breakTicks']/max(1,totals['breaks']),2),
      hunger=pct('critical hunger'),thirst=pct('critical thirst'),unsafe=pct('critical safety'),
      full=totals['slots 14'],evicted=sum(v for k,v in causes.items() if k.startswith('liveLoss ')),
      launch=choices['launch'],score=choices['score'],changed=sum(v for k,v in choices.items() if k.startswith('all ')),
      direct=choices['pride']+choices['boosters'],recipients=len(awards),usedByOthers=len(owners & used),events=events)
    print(root.name,json.dumps(stats))
    (root/'summary.json').write_text(json.dumps(dict(stats=stats,totals=totals,hist=hist,causes=causes,
      choices=choices,groups=groups,awards=awards,traces=traces,ledger=row['ledger']),indent=1),encoding='utf8')

for path in sorted(Path(sys.argv[1] if len(sys.argv)>1 else 'assessment_out').glob('mood32?-*')):
    if path.is_dir():summary(path)

