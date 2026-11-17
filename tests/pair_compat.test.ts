import {afterEach, expect, it} from 'vitest';
import {createWorld} from '../src/sim/factory';
import {freshRunSettings} from '../src/sim/profiles';
import {pairCompat, setPairCompat, PAIR_COMPAT_WILLINGNESS, pairCompatOn} from '../src/sim/chemistry';
import {willingness} from '../src/sim/social';
import {serializeWorld} from '../src/app/save';
import {parseIntervention} from '../scripts/lab/lab';

const make=(seed='compat')=>createWorld(freshRunSettings('rich','normal',seed,{immigration:false}));
const high={generosity:0.7,sociability:0.7,caution:0.7,diligence:0.7,curiosity:0.7};
const low={generosity:0.3,sociability:0.3,caution:0.3,diligence:0.3,curiosity:0.3};
afterEach(()=>setPairCompat(true));

it('installs the lab ablation and restores the prior switch without touching saved state',()=>{
  const w=make(), intervention=parseIntervention('rich-no-pair-compat');
  const B=w.persons[0], A=w.persons[1];
  B.traits={...high}; A.traits={...high};
  const before=serializeWorld(w);
  const withTerm=willingness(w,B,A,0.5);
  const restore=intervention.install!();
  try { intervention.apply!(w); expect(willingness(w,B,A,0.5)).toBe(withTerm-PAIR_COMPAT_WILLINGNESS); expect(serializeWorld(w)).toBe(before); }
  finally { restore(); }
  expect(willingness(w,B,A,0.5)).toBe(withTerm);
  setPairCompat(false); expect(pairCompatOn()).toBe(false); setPairCompat(true);
});

it('is a bounded, symmetric, pure function of traits with no state or RNG writes',()=>{
  const w=make();
  const a=w.persons[0], b=w.persons[1];
  a.traits={...high}; b.traits={...low};
  const before=serializeWorld(w);
  const c=pairCompat(a,b);
  expect(pairCompat(b,a)).toBe(c);
  expect(c).toBeGreaterThanOrEqual(-1); expect(c).toBeLessThanOrEqual(1);
  expect(serializeWorld(w)).toBe(before);
  expect(pairCompat(a,{...a})).toBeCloseTo(1,10);       // identical natures fit
  expect(pairCompat({...a,traits:{generosity:0.96,sociability:0.96,caution:0.96,diligence:0.96,curiosity:0.96}},
                    {...a,traits:{generosity:0.06,sociability:0.06,caution:0.06,diligence:0.06,curiosity:0.06}})).toBeCloseTo(-1,10); // opposite clash
});

it('makes an incompatible pair less willing than a compatible pair, by a deterministic amount, everything else equal',()=>{
  const w=make();
  const B=w.persons[0], A=w.persons[1];
  B.traits={...high};
  const pc=pairCompat(B,{...A,traits:{...high}});
  const pi=pairCompat(B,{...A,traits:{...low}});
  expect(pc).toBeCloseTo(1,10); expect(pi).toBeCloseTo(-1,10);
  const delta=PAIR_COMPAT_WILLINGNESS*(pc-pi);
  expect(delta).toBeCloseTo(0.14,10);
  // Only A.traits move between the two calls; every other willingness input (affinity, trust, generosity, reputation, debt,
  // leanOn, drive, jitter) is identical, so the difference is exactly the pair compatibility term.
  A.traits={...high}; const wc=willingness(w,B,A,0.5);
  A.traits={...low};  const wi=willingness(w,B,A,0.5);
  expect(wc).toBeGreaterThan(wi);
  expect(wc-wi).toBeCloseTo(delta,10);
});

it('adds the term only in a rich rules-32+ world, never below it or in an authored world',()=>{
  for(const old of [{rulesVersion:31},{dynamics:'authored' as const}]){
    const settings={...freshRunSettings('rich','normal','gate',{immigration:false}),...old};
    const a=createWorld(settings);
    const B=a.persons[0], A=a.persons[1];
    B.traits={...high}; A.traits={...high};
    setPairCompat(true); const on=willingness(a,B,A,0.5);
    setPairCompat(false); const off=willingness(a,B,A,0.5);
    setPairCompat(true);
    expect(on).toBe(off); // the switch changes nothing below v32 or in authored worlds
  }
});
