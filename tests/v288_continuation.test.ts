import {expect,it} from 'vitest';
import expected from './v288_continuation.expected.json';
import {v288Continuation,V288_TICK} from './helpers/v288ref';
it('preserves the rules-288 ordinary gen-2 continuation (one pin for rules 288: neighbour food)',()=>{
 const {source,...data}=expected;expect(v288Continuation(V288_TICK)).toEqual(data);
},1800000);
