import {expect,it} from 'vitest';
import expected from './v297_continuation.expected.json';
import {v297Continuation,V297_TICK} from './helpers/v297ref';
it('preserves the rules-297 ordinary gen-2 continuation (one pin for rules 297: livestock upkeep)',()=>{
 const {source,...data}=expected;expect(v297Continuation(V297_TICK)).toEqual(data);
},1800000);
