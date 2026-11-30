import {expect,it} from 'vitest';
import expected from './v299_continuation.expected.json';
import {v299Continuation,V299_TICK} from './helpers/v299ref';
it('preserves the rules-299 ordinary gen-2 continuation (one pin for rules 299: the living before the dead)',()=>{
 const {source,...data}=expected;expect(v299Continuation(V299_TICK)).toEqual(data);
},1800000);
