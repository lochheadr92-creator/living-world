import { expect, it } from 'vitest';
import expected from './v309_continuation.expected.json';
import { v309Continuation } from './helpers/v309ref';
it('preserves the integrated rules-309 gen-2 save and continuation', () => {
  expect(v309Continuation()).toEqual(expected.result);
}, 1800000);
