import {expect,it} from 'vitest';
import expected from './v308_continuation.expected.json';
import {v308Continuation} from './helpers/v308ref';
it('preserves the integrated rules-308 gen-2 save and continuation',()=>{
  expect(v308Continuation()).toEqual(expected.result);
},1800000);
