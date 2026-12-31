import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { BUILD_DEF } from '../src/sim/constants';

const root = 'public/models';
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const limits: Record<string, { near: number; far: number; names: string[] }> = {
  house: { near: 12000, far: 2500, names: ['body', 'panes', 'roof', 'trim'] },
  fire: { near: 5000, far: 1000, names: ['body', 'flame'] },
};

for (const [kind, def] of Object.entries(BUILD_DEF)) {
  if (limits[kind]) continue;
  const small = def.w * def.h <= 2 || ['well', 'food_rack', 'kiln', 'mine', 'quarry', 'paddock'].includes(kind);
  const names = ['body'];
  if (kind === 'food_rack') names.push('hung');
  if (['hut','barn','hall','storehouse','bakery'].includes(kind)) names.push('panes');
  if (!['food_rack','mine','quarry','paddock','kiln','cellar'].includes(kind)) names.push('roof');
  if (!['food_rack','mine','quarry','paddock'].includes(kind)) names.push('trim');
  limits[kind] = { near: small ? 5000 : 12000, far: small ? 1000 : 2500, names };
}

for (const kind of ['oak', 'pine', 'bush']) {
  for (let i = 0; i < 3; i++) {
    limits[kind + i] = { near: kind === 'bush' ? 1500 : 3000, far: kind === 'bush' ? 300 : 500, names: kind === 'bush' ? ['body', 'fruit', 'leaves'] : ['body', 'leaves'] };
  }
}
limits.fruit_tree = { ...limits.oak0, names: ['body', 'fruit', 'leaves'] };
for (const kind of ['rock', 'outcrop', 'ore_vein']) limits[kind] = { near: 1500, far: 300, names: ['body'] };

const animals = ['wolf','deer','goat','pig','sheep','cow','chicken'];
for (const type of animals) {
  limits[type] = { near: 5000, far: 1000, names: ['body','foot1','foot2','foot3','foot4'].slice(0, type === 'chicken' ? 3 : 5) };
}
limits.supplies = { near: 6000, far: 1500, names: 'planks bricks iron charcoal ore clay eggs bread berries fruit fish cheese milk beer flour hay wool cloth tool basket frame course'.split(' ').sort() };
limits.wares = { near: 6000, far: 1500, names: 'cart grave sack jug logs stones hide soil ridge shoots ripe stake wall'.split(' ').sort() };

const body = [
  'coat','cuff','wrist','leg','boot','skirt','apron','belt','sash','collar','neck','cloak',
  'face','eyes','mouth','hair','braid','beard','bun','hat','scarf','tuft','locks',
];
limits.villager = { near: 6000, far: 1200, names: [...body,'buckle','pouch','brows'].sort() };

describe('storybook table assets', () => {
  it('ships the shared maps and stays within the total download budget', () => {
    expect(manifest.sheets).toEqual(['colour.png', 'normal.png', 'orm.png']);
    const leaves = readFileSync(join(root, manifest.foliage));
    expect([leaves.readUInt32BE(16), leaves.readUInt32BE(20), leaves[25]]).toEqual([512, 256, 6]);
    for (const sheet of manifest.sheets) {
      const png = readFileSync(join(root, sheet));
      expect(png.toString('ascii', 1, 4)).toBe('PNG');
      expect(png.readUInt32BE(16)).toBe(1024);
      expect(png.readUInt32BE(20)).toBe(1024);
    }
    expect(readdirSync(root).reduce((sum, f) => sum + statSync(join(root, f)).size, 0)).toBeLessThanOrEqual(25000000);
    expect(Object.keys(manifest.models).sort()).toEqual(Object.keys(limits).sort());
  });

  for (const kind of Object.keys(limits) as (keyof typeof limits)[]) {
    for (const level of ['near', 'far'] as const) {
      it(kind + ' ' + level + ' contains the declared drawable parts', () => {
        const spec = manifest.models[kind][level];
        const def = BUILD_DEF[kind as keyof typeof BUILD_DEF];
        if (def && kind !== 'house' && kind !== 'fire') expect(manifest.models[kind].size).toEqual([def.w, def.h]);
        const glb = readFileSync(join(root, spec.file));
        expect(glb.toString('ascii', 0, 4)).toBe('glTF');
        expect(glb.readUInt32LE(8)).toBe(glb.length);
        expect(glb.length).toBe(spec.bytes);
        const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
        const nodes = doc.scenes[doc.scene].nodes.map((i: number) => doc.nodes[i]);
        expect(nodes.map((n: { name: string }) => n.name).sort()).toEqual(kind === 'villager' && level === 'far' ? [...body].sort() : limits[kind].names);
        let total = 0;
        for (const node of nodes) {
          if (animals.includes(kind) && node.name.startsWith('foot')) {
            expect(node.translation[1]).toBeGreaterThan(0);
            expect(Math.abs(node.translation[2])).toBeGreaterThan(0);
          }
          const primitives = doc.meshes[node.mesh].primitives;
          expect(primitives).toHaveLength(1);
          const p = primitives[0];
          expect(p.mode ?? 4).toBe(4);
          for (const attr of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0']) {
            expect(doc.accessors[p.attributes[attr]].count).toBeGreaterThan(0);
          }
          const pos = doc.accessors[p.attributes.POSITION];
          for (const axis of [0, 2]) {
            const bound = kind === 'villager' ? 1.75 : kind === 'wares' || kind === 'cow' ? .67 : def ? (axis === 0 ? def.w : def.h) / 2 : 0.5;
            expect(pos.min[axis]).toBeGreaterThanOrEqual(-bound);
            expect(pos.max[axis]).toBeLessThanOrEqual(bound);
          }
          const tris = doc.accessors[p.indices].count / 3;
          expect(tris).toBe(spec.parts[node.name]);
          total += tris;
        }
        expect(total).toBe(spec.triangles);
        if (kind === 'villager') {
          for (const part of ['leg', 'boot', 'wrist', 'cuff']) total += spec.parts[part];
        }
        // The file contains one fruit. Include the other eight berries or six tree fruits.
        if (kind.startsWith('bush')) total += 8 * spec.parts.fruit;
        if (kind === 'fruit_tree') total += 6 * spec.parts.fruit;
        expect(total).toBeLessThanOrEqual(limits[kind][level]);
      });
    }
  }
});
