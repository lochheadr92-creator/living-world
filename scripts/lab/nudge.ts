// The nudge: the noise floor's arm. The world is what it was, and only its luck differs from here on.
//
// Until 24 December 2026 a nudge drew N extra numbers from the world's own stream. That leaves the nudged world on the same stream, N
// places on, and whatever draws a varying number of times (the wolves' wander loop does) can close the gap again: the arm then runs on
// as the control itself, and the control is counted twice. The lab saw it in 5 of 24 seeds. A new stream cannot be caught up with.
// Arms made before that date are not comparable with arms made after it.
import { RNG, hash3 } from '../../src/sim/rng';

/** Give the world a random stream of its own, made from where its stream stands and `n`. `n` 0 leaves it as it is. */
export function nudgeWorld(w: { rng: RNG }, n: number): void {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`a nudge wants a whole number, not ${n}`);
  if (n === 0) return;
  const [a, b, c, d] = w.rng.getState();
  w.rng.setState(new RNG(hash3(hash3(a, b, c), d, n)).getState());
}
