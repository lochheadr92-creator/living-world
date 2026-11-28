import {expect,it} from 'vitest';
import expected from './v286_continuation.expected.json';
import {v286Continuation,V286_TICK} from './helpers/v286ref';
it('preserves the rules-286 ordinary gen-2 continuation (one pin for rules 286: household breakfast)',()=>{
 const {source,...data}=expected;expect(v286Continuation(V286_TICK)).toEqual(data);
},1800000);
