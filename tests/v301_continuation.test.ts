import {expect,it} from 'vitest';
import expected from './v301_continuation.expected.json';
import {v301Continuation,V301_TICK} from './helpers/v301ref';
it('preserves the rules-301 ordinary gen-2 continuation (one pin for rules 301: refusal memory)',()=>{
 const {source,...data}=expected;expect(v301Continuation(V301_TICK)).toEqual(data);
},1800000);
