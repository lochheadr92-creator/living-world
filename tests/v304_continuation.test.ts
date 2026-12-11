import {expect,it} from 'vitest';
import expected from './v304_continuation.expected.json';
import {v304Continuation,V304_TICK} from './helpers/v304ref';
it('preserves the rules-304 ordinary gen-2 continuation (one pin for rules 304: the next granary)',()=>{
 const {source,...data}=expected;expect(v304Continuation(V304_TICK)).toEqual(data);
},1800000);
