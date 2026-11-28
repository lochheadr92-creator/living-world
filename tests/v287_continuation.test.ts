import {expect,it} from 'vitest';
import expected from './v287_continuation.expected.json';
import {v287Continuation,V287_TICK} from './helpers/v287ref';
it('preserves the rules-287 ordinary gen-2 continuation (one pin for rules 287: household tool loans)',()=>{
 const {source,...data}=expected;expect(v287Continuation(V287_TICK)).toEqual(data);
},1800000);
