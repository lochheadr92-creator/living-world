import {expect,it} from 'vitest';
import expected from './v290_continuation.expected.json';
import {v290Continuation,V290_TICK} from './helpers/v290ref';
it('preserves the rules-290 ordinary gen-2 continuation (one pin for rules 290: gathering advice)',()=>{
 const {source,...data}=expected;expect(v290Continuation(V290_TICK)).toEqual(data);
},1800000);
