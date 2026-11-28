import {expect,it} from 'vitest';
import expected from './v285_continuation.expected.json';
import {v285Continuation,V285_TICK} from './helpers/v285ref';
it('preserves the rules-285 ordinary gen-2 continuation (one pin for rules 285: returning a kindness)',()=>{
 const {source,...data}=expected;expect(v285Continuation(V285_TICK)).toEqual(data);
},1800000);
