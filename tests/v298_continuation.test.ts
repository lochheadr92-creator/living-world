import {expect,it} from 'vitest';
import expected from './v298_continuation.expected.json';
import {v298Continuation,V298_TICK} from './helpers/v298ref';
it('preserves the rules-298 ordinary gen-2 continuation (one pin for rules 298: culling for the common table)',()=>{
 const {source,...data}=expected;expect(v298Continuation(V298_TICK)).toEqual(data);
},1800000);
