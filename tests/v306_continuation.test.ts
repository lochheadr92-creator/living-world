import {expect,it} from 'vitest';
import expected from './v306_continuation.expected.json';
import {v306Continuation,V306_TICK} from './helpers/v306ref';
it('preserves the rules-306 ordinary gen-2 continuation (one pin for rules 306: nobody is asked to be with a woman whose child has already come)',()=>{
 const {source,...data}=expected;expect(v306Continuation(V306_TICK)).toEqual(data);
},1800000);
