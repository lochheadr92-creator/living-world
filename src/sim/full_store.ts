// Rules 301 (refusal memory, part store): a person who stood at a store that had no room for what they carried remembers it a little while,
// and is not offered the same deposit of the same goods there again until the memory has gone.
//
// Why it is a missing write and a missing read. The deposit handler never recorded a refusal for a full store, and the generators of
// "bring it to the granary" (production.ts depositLeaf) and of the livestock station deposit (livestock.ts) read neither a failure nor a
// remembered room, so a refused trip came back as soon as the 80 tick option cooldown ended (measured: C:\dev\_claude_scratch\arch-challenge-20261130).
//
// What the person uses is their own. The write is made at the door of the store they stood at, from the refusal they met there; the read
// is of their own memory (`p.failures`, saved state). No world state is read that the person has not seen. The key is derived from the
// store's id and never the id itself, because `p.failures[id]` is read by unrelated code (options_survival.ts stops a person eating from a
// home store that has a recent failure), so a record under the store's own id would make people stop eating there.
//
// Key range. The other negative failure keys are the small fixed ones (-2000 breaking ground), `-(y * W + x + 10)` (options_work.ts, above -65,546 on
// the largest map, 256 by 256), `plotFailureKey` = -100000 - y * W - x (farming.ts, above -165,536) and `plantingFailure` = -300000 - y * W - x
// (forestry.ts, above -365,536). Water knowledge ids are positive (id_ranges.ts). `fullStoreKey` = -10,000,000 - id is below all of them for any
// id of a world that has run, and two stores never share a key.
//
// What is remembered, per good. `noteFailure` replaces a record's reason, so a store found full for grain and, a few ticks later, for water would
// forget the grain and be offered it again (measured at chicken cages in the first stage 1 build: grain, water, grain, water). The reason therefore
// carries each refused good with the tick it was refused, "no room:bread@3412+grain@3300", a refusal adds to the goods still remembered, and every
// good is believed full for 400 ticks from its own refusal and no longer.
import { runsRulesVersion } from './rulesversion';
import { clearFailure, noteFailure } from './knowledge';
import { roomFor } from './economy';
import type { Activity, Building, Person, World } from './types';

/** how long a good is believed to have no room in a store after finding it so: a sixth of a day, so nobody believes a store full a day later */
export const FULL_STORE_MEMORY = 400;
const REASON = 'no room:';

let enabled = true;
export const fullStoreMemoryOn = () => enabled;
export function setFullStoreMemory(on: boolean): void { enabled = on; }
export const hasFullStoreMemory = (w: World) => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 301);

/** The derived key of a store in `p.failures`; never the store's own id. */
export const fullStoreKey = (storeId: number) => -10_000_000 - storeId;

/** The goods a record says were refused, each with the tick it was refused ("no room:bread@3412+grain@3300"). */
export function refusedGoods(reason: string): Record<string, number> {
  const out: Record<string, number> = {};
  if (!reason.startsWith(REASON)) return out;
  for (const part of reason.slice(REASON.length).split('+')) {
    const [good, tick] = part.split('@');
    const n = Number(tick);
    if (good && tick !== undefined && Number.isFinite(n)) out[good] = n;
  }
  return out;
}

/**
 * The deposit at `store` ended failed with "no room" after the person had arrived: remember which of the goods they offered the store had
 * no room for. A refusal for another reason (the person's own reservations, a store that does not take the item, a project that does not
 * want it) leaves the store's room untouched and writes nothing.
 */
export function noteFullStore(world: World, p: Person, a: Activity, store: Building): void {
  if (!hasFullStoreMemory(world) || a.phase !== 'work') return;
  const refused = Object.keys((a.data.items ?? {}) as Record<string, number>)
    .filter((k) => (p.inv[k as keyof typeof p.inv] ?? 0) > 0 && roomFor(store.store.items, store.store.cap, k as never, world) < 1);
  if (!refused.length) return;
  const key = fullStoreKey(store.id);
  const kept: Record<string, number> = {};
  for (const [good, tick] of Object.entries(refusedGoods(p.failures[key]?.reason ?? ''))) if (world.tick - tick < FULL_STORE_MEMORY) kept[good] = tick;
  for (const good of refused) kept[good] = world.tick;
  noteFailure(world, p, key, REASON + Object.keys(kept).sort().map((good) => `${good}@${kept[good]}`).join('+'));
}

/** Whether the person found this store without room for every one of these goods, each within the memory. An offer with a good not refused goes ahead. */
export function foundFullStore(world: World, p: Person, storeId: number, offered: Record<string, number | undefined>): boolean {
  if (!hasFullStoreMemory(world)) return false;
  const f = p.failures[fullStoreKey(storeId)];
  if (!f || f.resolved) return false;
  const refused = refusedGoods(f.reason);
  const goods = Object.keys(offered).filter((k) => (offered[k] ?? 0) > 0);
  return goods.length > 0 && goods.every((k) => refused[k] !== undefined && world.tick - refused[k] < FULL_STORE_MEMORY);
}

/** The person has just moved something into this store, so it has room: forget that it was full. */
export function forgetFullStore(world: World, p: Person, storeId: number): void {
  if (p.failures[fullStoreKey(storeId)]) clearFailure(p, fullStoreKey(storeId));
}

export const FULL_STORE_BLOCK = 'found it full a short while ago';
