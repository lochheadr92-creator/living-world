import {expect,it} from 'vitest';
import expected from './v302_continuation.expected.json';
import {v302Continuation,V302_TICK} from './helpers/v302ref';
it('preserves the rules-302 ordinary gen-2 continuation (one pin for rules 302: hide and seek is played, and games are spoken in order)',()=>{
 const {source,...data}=expected;expect(v302Continuation(V302_TICK)).toEqual(data);
},1800000);
