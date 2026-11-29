// Silat Duel — the two fighters and the combat rules.
// Bara, the red striker, hits harder; Bayu, the teal kicker, moves faster and
// reaches further. Both are original characters drawn from pencak silat.
// This file has no DOM access: the logic self-check imports it in plain Node.

import {
  GRAVITY, GROUND_Y, JUMP_SPEED, MAX_HEALTH, MAX_METER, MOVES, SPECIAL_COST,
  STAGE_LEFT, STAGE_RIGHT,
} from './config.js';

export const FIGHTER_DEFS = {
  bara: {
    id: 'bara',
    name: 'Bara',
    title: 'Si Jago Merah',
    subtitle: 'The Red Striker',
    walkSpeed: 265,
    colors: {
      primary: '#d8352a', dark: '#7a1408', skin: '#c98a5e', sash: '#f5c542',
      pants: '#5c0e06', headband: '#f5c542', trim: '#ffd97a', glow: '#ff7a3c',
    },
    // Bara's fists do the talking: heavier damage, a touch slower.
    moveMods: {
      heavy: { damage: 14 },
      special: { damage: 22, reach: 148 },
    },
    specialName: 'Pukulan Api',
    specialLabel: 'Flame Fist',
  },
  bayu: {
    id: 'bayu',
    name: 'Bayu',
    title: 'Si Angin Biru',
    subtitle: 'The Wind Kicker',
    walkSpeed: 305,
    colors: {
      primary: '#0e9a8b', dark: '#064f47', skin: '#b97a4e', sash: '#eef7f2',
      pants: '#083b35', headband: '#eef7f2', trim: '#9fe8d8', glow: '#4de8c8',
    },
    // Bayu is quicker on his feet and his kicks reach further.
    moveMods: {
      light: { startup: 5 },
      heavy: { reach: 114, startup: 12 },
      special: { damage: 18, recovery: 18, startup: 9 },
    },
    specialName: 'Tendangan Angin',
    specialLabel: 'Wind Kick',
  },
};

function buildMoves(def) {
  const moves = {};
  for (const key of Object.keys(MOVES)) moves[key] = { ...MOVES[key] };
  for (const [key, mod] of Object.entries(def.moveMods ?? {})) {
    Object.assign(moves[key], mod);
  }
  return moves;
}

/** A fighter's hurtbox height in pixels for each body posture. */
export function hurtHeight(state) {
  if (state === 'crouch' || state === 'block') return 122;
  if (state === 'jump') return 168;
  if (state === 'ko') return 46;
  return 186;
}

export function createFighter(defId, x, facing) {
  const def = FIGHTER_DEFS[defId];
  const f = {
    def,
    moves: buildMoves(def),
    x,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing,
    grounded: true,
    health: MAX_HEALTH,
    meter: 0,
    roundsWon: 0,
    state: 'idle',
    stateFrame: 0,
    stunFrames: 0,
    attack: null, // move key while state === 'attack'
    attackHasHit: false,
    buffer: null, // { move, frame } — an attack pressed just before becoming free
    bufferFrame: 0,
    walkCycle: 0,
    specialFlash: 0, // frames left of the special-move glow
    blockedLastHit: false,
    crouchBlock: false, // blocking while crouched (low guard)
    justLanded: false, // set for one step when a jump lands (match spawns dust)

    reset(xPos, face) {
      this.x = xPos;
      this.y = GROUND_Y;
      this.vx = 0;
      this.vy = 0;
      this.facing = face;
      this.grounded = true;
      this.health = MAX_HEALTH;
      this.meter = 0;
      this.state = 'idle';
      this.stateFrame = 0;
      this.stunFrames = 0;
      this.attack = null;
      this.attackHasHit = false;
      this.buffer = null;
      this.bufferFrame = 0;
      this.specialFlash = 0;
      this.blockedLastHit = false;
      this.crouchBlock = false;
      this.justLanded = false;
    },

    /** Hurtbox as { x, y, w, h } in stage coordinates (y is the top). */
    hurtbox() {
      const h = hurtHeight(this.state);
      return { x: this.x - 28, y: this.y - h, w: 56, h };
    },

    /** Attack hitbox while the current attack is in its active frames, else null. */
    attackHitbox() {
      if (this.state !== 'attack' || !this.attack) return null;
      const move = this.moves[this.attack];
      const into = this.stateFrame - move.startup;
      if (into < 0 || into >= move.active) return null;
      const front = this.x + this.facing * 26;
      const reach = move.reach;
      const x = this.facing === 1 ? front : front - reach;
      let top;
      let height;
      if (this.attack === 'crouchLight') { top = this.y - 96; height = 88; }
      else if (this.attack === 'airLight') { top = this.y - 150; height = 140; }
      else if (this.attack === 'heavy') { top = this.y - 168; height = 150; }
      else { top = this.y - 162; height = 140; }
      return { x, y: top, w: reach, h: height };
    },

    /** The move that is in its active frames right now, or null. */
    activeMove() {
      if (this.state !== 'attack' || !this.attack) return null;
      const move = this.moves[this.attack];
      const into = this.stateFrame - move.startup;
      if (into < 0 || into >= move.active) return null;
      return { key: this.attack, ...move };
    },

    startAttack(moveKey) {
      if (moveKey === 'special') {
        if (this.meter < SPECIAL_COST) return false;
        this.meter -= SPECIAL_COST;
        this.specialFlash = 26;
      }
      this.state = 'attack';
      this.stateFrame = 0;
      this.attack = moveKey;
      this.attackHasHit = false;
      this.vx = 0;
      return true;
    },

    /** Apply a landed hit. Returns 'hit' or 'blocked'. */
    takeHit(move, attacker) {
      const blocking = this.state === 'block' && this.grounded;
      this.blockedLastHit = blocking;
      if (blocking) {
        const chip = move.key === 'special' ? 4 : move.key === 'heavy' ? 2 : 1;
        this.health = Math.max(0, this.health - chip);
        this.state = 'blockstun';
        this.stateFrame = 0;
        this.stunFrames = move.blockstun;
        this.meter = Math.min(MAX_METER, this.meter + 3);
        this.vx = attacker.facing * 130;
        return 'blocked';
      }
      this.health = Math.max(0, this.health - move.damage);
      this.state = 'hit';
      this.stateFrame = 0;
      this.stunFrames = move.hitstun;
      this.attack = null;
      this.meter = Math.min(MAX_METER, this.meter + 4);
      this.vx = attacker.facing * move.pushback * 0.55;
      return 'hit';
    },

    /** One fixed step. `input` is { left, right, jump, crouch, light, heavy, special } */
    step(input, frame) {
      this.stateFrame += 1;

      // Attacks pressed while busy are buffered for a few frames.
      if (input.light || input.heavy || input.special) {
        const move = input.special ? 'special' : input.heavy ? 'heavy' : 'light';
        this.buffer = move;
        this.bufferFrame = frame;
      }

      if (this.state === 'ko' || this.state === 'win') {
        this.vx = 0;
        return;
      }

      if (this.state === 'hit' || this.state === 'blockstun') {
        // Knockback slides along the ground, then stops. A fighter hit
        // mid-jump keeps falling: gravity still applies up here.
        if (!this.grounded) {
          this.vy += GRAVITY * (1 / 60);
          this.y += this.vy * (1 / 60);
          if (this.y >= GROUND_Y) {
            this.y = GROUND_Y;
            this.vy = 0;
            this.grounded = true;
            this.justLanded = true;
          }
        }
        this.x += this.vx * (1 / 60);
        this.vx *= 0.82;
        if (Math.abs(this.vx) < 8) this.vx = 0;
        if (this.stateFrame >= this.stunFrames) {
          this.state = 'idle';
          this.stateFrame = 0;
          this.vx = 0;
        }
        this.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, this.x));
        return;
      }

      if (this.state === 'attack') {
        const move = this.moves[this.attack];
        const total = move.startup + move.active + move.recovery;
        // The special lunges forward through its active frames.
        if (this.attack === 'special' && this.stateFrame >= move.startup && this.stateFrame < move.startup + move.active) {
          this.x += this.facing * 560 * (1 / 60);
        }
        // An air light keeps its jump momentum.
        if (!this.grounded) {
          this.vy += GRAVITY * (1 / 60);
          this.y += this.vy * (1 / 60);
          this.x += this.vx * (1 / 60);
          if (this.y >= GROUND_Y) {
            this.y = GROUND_Y;
            this.vy = 0;
            this.grounded = true;
            this.justLanded = true;
            if (this.stateFrame >= total) {
              this.state = 'idle';
              this.stateFrame = 0;
              this.attack = null;
            }
          } else if (this.stateFrame >= total) {
            // The swing finished mid-air: keep falling as a jump, not idle.
            this.state = 'jump';
            this.stateFrame = 0;
            this.attack = null;
          }
        } else if (this.stateFrame >= total) {
          this.state = 'idle';
          this.stateFrame = 0;
          this.attack = null;
        }
        this.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, this.x));
        return;
      }

      if (this.state === 'jump') {
        // A light press in the air becomes a jump kick.
        if (this.buffer === 'light' && frame - this.bufferFrame <= 8) {
          this.buffer = null;
          this.startAttack('airLight');
          return;
        }
        this.vy += GRAVITY * (1 / 60);
        this.y += this.vy * (1 / 60);
        this.x += this.vx * (1 / 60);
        if (this.y >= GROUND_Y) {
          this.y = GROUND_Y;
          this.vy = 0;
          this.grounded = true;
          this.justLanded = true;
          this.state = 'idle';
          this.stateFrame = 0;
        }
        this.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, this.x));
        return;
      }

      // Free states: idle, walk, crouch, block.
      // Classic fighting-game guard: holding away from the opponent blocks;
      // holding toward the opponent walks forward. Space is made by jumping back.
      const screenDir = input.right ? 1 : input.left ? -1 : 0;
      const pressingBack = this.facing === 1 ? input.left : input.right;
      const pressingForward = this.facing === 1 ? input.right : input.left;

      if (input.jump && this.grounded) {
        this.state = 'jump';
        this.stateFrame = 0;
        this.grounded = false;
        this.vy = -JUMP_SPEED;
        this.vx = screenDir * this.def.walkSpeed * 0.85;
        return;
      }

      if (this.buffer && frame - this.bufferFrame <= 8) {
        const move = this.buffer;
        this.buffer = null;
        if (move === 'light' && input.crouch && this.grounded) {
          this.startAttack('crouchLight');
          return;
        }
        if (move === 'light' && !this.grounded) {
          this.startAttack('airLight');
          return;
        }
        if (this.startAttack(move)) return;
        // Special with no meter: the buffer fizzles, the fighter stays free.
      }

      if (input.crouch) {
        // Crouching while holding back guards low as well as high.
        this.state = pressingBack ? 'block' : 'crouch';
        this.crouchBlock = pressingBack;
        this.vx = 0;
      } else if (pressingBack) {
        this.state = 'block';
        this.crouchBlock = false;
        this.vx = 0;
      } else if (pressingForward) {
        this.state = 'walk';
        this.crouchBlock = false;
        this.walkCycle += 1;
        // Forward is always toward the opponent.
        this.vx = this.facing * this.def.walkSpeed;
        this.x += this.vx * (1 / 60);
      } else {
        this.state = 'idle';
        this.crouchBlock = false;
        this.vx = 0;
      }
      this.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, this.x));
    },
  };
  return f;
}
