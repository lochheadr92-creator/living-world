import {expect,it} from 'vitest';
import expected from './v300_continuation.expected.json';
import {v300Continuation,V300_TICK} from './helpers/v300ref';
it('preserves the rules-300 ordinary gen-2 continuation (one pin for rules 300: the open paddock)',()=>{
 const {source,...data}=expected;expect(v300Continuation(V300_TICK)).toEqual(data);
},1800000);
