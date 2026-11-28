import {expect,it} from 'vitest';
import expected from './v294_continuation.expected.json';
import {v294Continuation,V294_TICK} from './helpers/v294ref';
it('preserves the rules-294 ordinary gen-2 continuation (one pin for rules 294: mending a worn object)',()=>{
 const {source,...data}=expected;expect(v294Continuation(V294_TICK)).toEqual(data);
},1800000);
