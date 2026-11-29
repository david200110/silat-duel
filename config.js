// Silat Duel — shared constants: stage size, physics, timing and move data.
// All times are in frames at 60 frames per second; all distances in pixels.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const GROUND_Y = 600;
export const STEP = 1 / 60;
export const MAX_ROUNDS_TO_WIN = 2;
export const ROUND_TIME_SECONDS = 60;
export const MAX_HEALTH = 100;
export const MAX_METER = 100;
export const SPECIAL_COST = 50;

// How close the fighters may stand before they push each other apart.
export const MIN_FIGHTER_GAP = 44;
// Stage walls: fighters cannot walk past these x positions.
export const STAGE_LEFT = 70;
export const STAGE_RIGHT = VIEW_WIDTH - 70;

export const GRAVITY = 2600;
export const JUMP_SPEED = 880;

// Move data: startup / active / recovery in frames, damage, reach in pixels,
// hitstun / blockstun in frames, pushback in pixels, meter gained on landing.
export const MOVES = {
  light:   { startup: 6,  active: 4,  recovery: 9,  damage: 5,  reach: 82,  hitstun: 13, blockstun: 8,  pushback: 70,  meter: 7,  hitstop: 4 },
  heavy:   { startup: 13, active: 5,  recovery: 20, damage: 12, reach: 104, hitstun: 19, blockstun: 13, pushback: 150, meter: 11, hitstop: 7 },
  special: { startup: 10, active: 8,  recovery: 22, damage: 20, reach: 138, hitstun: 25, blockstun: 17, pushback: 280, meter: 0,  hitstop: 11 },
  crouchLight: { startup: 7, active: 4, recovery: 10, damage: 4, reach: 92, hitstun: 12, blockstun: 8, pushback: 60, meter: 6, hitstop: 4 },
  airLight: { startup: 5, active: 6, recovery: 0, damage: 6, reach: 76, hitstun: 14, blockstun: 9, pushback: 90, meter: 7, hitstop: 4 },
};

// Chip damage taken while blocking, per move.
export const CHIP = { light: 1, heavy: 2, special: 4, crouchLight: 1, airLight: 1 };

// Gamelan-inspired pentatonic scale (slendro-like) used by the sound engine.
export const SCALE_FREQUENCIES = [196.0, 233.1, 261.6, 311.1, 349.2, 392.0, 466.2, 523.3];
