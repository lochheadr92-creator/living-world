// The drawing side is plain JavaScript. This is the part of it the rest of the game calls.
import type { Game } from '../../app/game';
import type { CharacterRenderer } from '../../render/characters';
import type { Person, World } from '../../sim/types';

export class Table {
  constructor(canvas: HTMLCanvasElement, chars: CharacterRenderer);
  readonly villagers: { heads: Map<number, { lying: boolean; dx: number; dy: number }> };
  readonly standing: Map<number, { x: number; y: number; z: number }>;
  resize(w: number, h: number, dpr: number): void;
  load(world: World): void;
  frame(state: {
    cam: Game['camera']; alpha: number; selected: number | null; hovered: number; still: boolean; dt: number;
    people: Person[]; indoors: Map<number, number>;
  }): void;
  lift(y: number): number;
  info(): unknown;
  dispose(): void;
}
