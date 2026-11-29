import {expect,it} from 'vitest';
import expected from './v296_continuation.expected.json';
import {v296Continuation,V296_TICK} from './helpers/v296ref';
it('preserves the rules-296 ordinary gen-2 continuation (one pin for rules 296: hand over a chore)',()=>{
 const {source,...data}=expected;expect(v296Continuation(V296_TICK)).toEqual(data);
},1800000);
