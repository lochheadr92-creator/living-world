import {expect,it} from 'vitest';
import expected from './v292_continuation.expected.json';
import {v292Continuation,V292_TICK} from './helpers/v292ref';
it('preserves the rules-292 ordinary gen-2 continuation (one pin for rules 292: livestock water)',()=>{
 const {source,...data}=expected;expect(v292Continuation(V292_TICK)).toEqual(data);
},1800000);
