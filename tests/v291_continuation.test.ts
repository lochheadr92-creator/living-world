import {expect,it} from 'vitest';
import expected from './v291_continuation.expected.json';
import {v291Continuation,V291_TICK} from './helpers/v291ref';
it('preserves the rules-291 ordinary gen-2 continuation (one pin for rules 291: livestock housing by need)',()=>{
 const {source,...data}=expected;expect(v291Continuation(V291_TICK)).toEqual(data);
},1800000);
