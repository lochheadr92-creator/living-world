import {expect,it} from 'vitest';
import expected from './v289_continuation.expected.json';
import {v289Continuation,V289_TICK} from './helpers/v289ref';
it('preserves the rules-289 ordinary gen-2 continuation (one pin for rules 289: overnight lodging)',()=>{
 const {source,...data}=expected;expect(v289Continuation(V289_TICK)).toEqual(data);
},1800000);
