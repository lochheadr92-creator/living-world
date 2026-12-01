import {expect,it} from 'vitest';
import expected from './v303_continuation.expected.json';
import {v303Continuation,V303_TICK} from './helpers/v303ref';
it('preserves the rules-303 ordinary gen-2 continuation (one pin for rules 303: only a wolf calls off a meal)',()=>{
 const {source,...data}=expected;expect(v303Continuation(V303_TICK)).toEqual(data);
},1800000);
