// Slots installed by options_work.ts and batch_plan.ts. They live here, not in intent.ts, so those modules
// can register while intent.ts is still loading. Importing activities.ts loads the activity modules, and their
// import chain reaches this registration before intent.ts has finished.
import type { BatchHooks } from './intent';
import type { Ctx } from './optutil';
import type { ToolKind } from './types';

let wantedTool: ((ctx: Ctx) => ToolKind | null) | null = null;
export function setToolWant(fn: (ctx: Ctx) => ToolKind | null): void {
  wantedTool = fn;
}
export function readToolWant(): ((ctx: Ctx) => ToolKind | null) | null {
  return wantedTool;
}

let batchHooks: BatchHooks | null = null;
export function setBatchHooks(h: BatchHooks): void {
  batchHooks = h;
}
export function readBatchHooks(): BatchHooks | null {
  return batchHooks;
}
