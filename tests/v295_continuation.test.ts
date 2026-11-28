import {expect,it} from 'vitest';
import expected from './v295_continuation.expected.json';
import {v295Continuation,V295_TICK} from './helpers/v295ref';
it('preserves the rules-295 ordinary gen-2 continuation (one pin for rules 295: remembered menders)',()=>{
 const {source,...data}=expected;expect(v295Continuation(V295_TICK)).toEqual(data);
},1800000);
