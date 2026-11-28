import {expect,it} from 'vitest';
import expected from './v293_continuation.expected.json';
import {v293Continuation,V293_TICK} from './helpers/v293ref';
it('preserves the rules-293 ordinary gen-2 continuation (one pin for rules 293: livestock care)',()=>{
 const {source,...data}=expected;expect(v293Continuation(V293_TICK)).toEqual(data);
},1800000);
