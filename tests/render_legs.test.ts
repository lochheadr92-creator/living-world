// Knee and cloak geometry. The solver is what projectPose draws. Nothing here touches the simulation.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cloakDrape } from '../src/render/person_mesh';
import { placeLeg } from '../src/render/rig';
import type { LegPose } from '../src/render/rig';

const HEIGHTS = [0.972, 1, 1.028];
const BUILDS = [0.94, 1, 1.06];
const BODIES = [
  { name: 'little', leg: 0.76, walk: 0.15 },
  { name: 'child', leg: 0.9, walk: 0.23 },
  { name: 'adult', leg: 1, walk: 0.2 },
] as const;

function bendSide(leg: LegPose): number {
  const [hx, hy, hz] = leg.hip;
  const [kx, ky, kz] = leg.knee;
  const [fx, fy, fz] = leg.foot;
  const ox = kx - (hx + fx) / 2;
  const oy = ky - (hy + fy) / 2;
  const oz = kz - (hz + fz) / 2;
  return ox * 0.35 + oy * 0 + oz;
}

function expectBones(leg: LegPose): void {
  expect(Math.abs(leg.thigh - leg.bone)).toBeLessThan(0.05);
  expect(Math.abs(leg.shin - leg.bone)).toBeLessThan(0.05);
  expect(leg.footZ).toBeGreaterThanOrEqual(-0.05);
  expect(leg.kneeZ).toBeGreaterThanOrEqual(-0.05);
  expect(leg.kneeZ).toBeLessThanOrEqual(Math.max(leg.hip[2], leg.footZ) + leg.bone);
  expect(Number.isFinite(leg.interior)).toBe(true);
}

describe('walking and running knees', () => {
  it('stays inside a natural bend for every Stage 1 proportion', () => {
    for (const body of BODIES) {
      for (const height of HEIGHTS) {
        for (const build of BUILDS) {
          for (const run of [false, true]) {
            for (const posture of [0.84, 1]) {
              for (const bob of [0, 1.7]) {
                for (const phase of [0, 0.25, 0.5, 0.75]) {
                  const s = Math.sin(phase * Math.PI * 2);
                  const co = Math.cos(phase * Math.PI * 2);
                  const stride = (run ? 0.3 : body.walk) * posture;
                  const lift = run ? 4 : 2.4;
                  const standHip = 10.2 * body.leg;
                  const hipZ = standHip + bob;
                  const hipV = 0.055 * build;
                  const feet = [
                    { u: s * stride, v: 0.07, z: Math.max(0, co) * lift },
                    { u: -s * stride, v: -0.07, z: Math.max(0, -co) * lift },
                  ];
                  for (const foot of feet) {
                    const leg = placeLeg({
                      hipU: 0, hipV, hipZ, standHip,
                      footU: foot.u, footV: foot.v, footZ: foot.z,
                      scale: height,
                    });
                    expectBones(leg);
                    expect(leg.interior, body.name).toBeGreaterThanOrEqual(110);
                    expect(leg.interior, body.name).toBeLessThanOrEqual(175.5);
                    expect(bendSide(leg), body.name).toBeGreaterThan(-0.05);
                    expect(leg.footZ).toBeLessThanOrEqual(hipZ);
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  it('matches at the short and tall silhouette once the whole figure scales', () => {
    const base = placeLeg({
      hipU: 0, hipV: 0.055, hipZ: 10.2, standHip: 10.2,
      footU: 0.3, footV: -0.07, footZ: 0,
    });
    const tall = placeLeg({
      hipU: 0, hipV: 0.055, hipZ: 10.2, standHip: 10.2,
      footU: 0.3, footV: -0.07, footZ: 0, scale: 1.028,
    });
    const short = placeLeg({
      hipU: 0, hipV: 0.055, hipZ: 10.2, standHip: 10.2,
      footU: 0.3, footV: -0.07, footZ: 0, scale: 0.972,
    });
    expect(tall.interior).toBeCloseTo(base.interior, 4);
    expect(short.interior).toBeCloseTo(base.interior, 4);
  });
});

describe('kneel and work', () => {
  it('puts a kneeling knee and its foot on the ground without a horizontal stump', () => {
    for (const body of BODIES) {
      for (const height of HEIGHTS) {
        for (const both of [false, true]) {
          for (const crouch of [4.6, 5.2, 6.2]) {
            const standHip = 10.2 * body.leg;
            const hipZ = standHip - crouch;
            const right = placeLeg({
              hipU: 0, hipV: -0.055, hipZ, standHip,
              footU: -0.2, footV: -0.07, footZ: 0,
              kneel: 1, scale: height,
            });
            const left = placeLeg({
              hipU: 0, hipV: 0.055, hipZ, standHip,
              footU: both ? -0.2 : 0.13, footV: 0.07, footZ: 0,
              kneel: both ? 1 : 0, knz: both ? 0 : 3.2, scale: height,
            });
            for (const leg of [right, left]) {
              expectBones(leg);
              expect(leg.interior).toBeGreaterThanOrEqual(70);
              expect(leg.interior).toBeLessThanOrEqual(175.5);
              // The knee stays in front of the hip. A backward bend is the old hyperextension.
              expect(leg.knee[0]).toBeGreaterThan(leg.hip[0] - 0.35);
            }
            expect(right.kneeZ).toBeLessThan(2.5);
            expect(right.footZ).toBeLessThan(2.5);
            expect(Math.abs(right.kneeZ - right.footZ)).toBeLessThan(1.6);
            if (!both) {
              expect(left.kneeZ).toBeGreaterThan(1.5);
              expect(left.footZ).toBeLessThan(2.5);
            } else {
              expect(left.kneeZ).toBeLessThan(2.5);
              expect(left.footZ).toBeLessThan(2.5);
            }
          }
        }
      }
    }
  });

  it('keeps a working crouch bent forward and above the ground', () => {
    for (const body of BODIES) {
      for (const height of HEIGHTS) {
        for (const crouch of [2.3, 3.4, 6.2]) {
          const standHip = 10.2 * body.leg;
          const hipZ = Math.max(1.5, standHip - crouch);
          for (const footU of [-0.12, -0.04, 0.06, 0.12]) {
            const leg = placeLeg({
              hipU: 0, hipV: 0.05, hipZ, standHip,
              footU, footV: 0.07, footZ: 0, scale: height,
            });
            expectBones(leg);
            expect(leg.interior).toBeGreaterThan(69.5);
            expect(leg.interior).toBeLessThanOrEqual(175.5);
            expect(bendSide(leg)).toBeGreaterThan(-0.15);
            expect(leg.kneeZ).toBeGreaterThan(0.3);
          }
        }
      }
    }
  });
});

describe('cloak and shawl', () => {
  it('hangs down the back from the nape instead of standing up off the shoulder', () => {
    const shoulder = [0, 12, 0] as const;
    const forward = [1, 0, 0] as const;
    for (const amount of [0.72, 1]) {
      const drape = cloakDrape(amount);
      const down = unit([-forward[0] * drape.downBias, -1, -forward[2] * drape.downBias]);
      const napeY = shoulder[1] - 0.12;
      const centerY = napeY + down[1] * drape.half;
      const topY = centerY - down[1] * drape.half;
      const hemY = centerY + down[1] * drape.half;
      expect(down[1]).toBeLessThan(-0.9);
      expect(topY).toBeLessThanOrEqual(shoulder[1] + 1e-6);
      expect(centerY).toBeLessThan(shoulder[1] - 1);
      expect(hemY).toBeLessThan(centerY);
    }
    expect(cloakDrape(0.72).half).toBeLessThan(cloakDrape(1).half);
  });
});

describe('wiring', () => {
  it('projects the solved leg and the draped cloth', () => {
    const characters = readFileSync(new URL('../src/render/characters.ts', import.meta.url), 'utf8');
    const mesh = readFileSync(new URL('../src/render/person_mesh.ts', import.meta.url), 'utf8');
    expect(characters).toContain('placeLeg(');
    expect(characters).not.toContain('kneeBend');
    expect(mesh).toContain('cloakDrape(');
  });
});

function unit(v: readonly [number, number, number]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
