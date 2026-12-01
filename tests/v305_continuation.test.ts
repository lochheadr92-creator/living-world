import {expect,it} from 'vitest';
import expected from './v305_continuation.expected.json';
import {v305Continuation,V305_TICK} from './helpers/v305ref';
it('preserves the rules-305 ordinary gen-2 continuation (one pin for rules 305: a sapling never takes root in a doorway)',()=>{
 const {source,...data}=expected;expect(v305Continuation(V305_TICK)).toEqual(data);
},1800000);
