// What the drawing modules in ./scene read from the game, in one place. They only read.
import * as C from '../sim/constants';
import { T } from '../sim/types';
import { dayFraction } from '../sim/environment';
import { floodAt } from '../sim/flood';
import { AmbientGround, bloomFactor, seedOf } from '../render/ambient_ground';
import { waterSign } from '../sim/hydrology';
import { CURRENT_RULES_VERSION } from '../sim/rulesversion';
import { seasonAt } from '../render/variety';
import { PersonMeshAtlas } from '../render/person_mesh';
import { R } from '../render/rig';
import { HOUSEHOLD_COLORS } from '../render/palette';
import { screenForward, shoulderBeam, shoulderBeamBehindHead } from '../render/grip';

export const GAME = {
  C, T, dayFraction, floodAt, waterSign, CURRENT_RULES_VERSION, seasonAt,
  AmbientGround, bloomFactor, seedOf,
  PersonMeshAtlas, RIG: R, HOUSEHOLD_COLORS, screenForward, shoulderBeam, shoulderBeamBehindHead,
};
