// Silat Duel — the match: two fighters, best-of-three rounds, a 60-second clock.
// Owns hit resolution, hitstop, screen shake, sparks and the round flow.
// No DOM access: the logic self-check imports this in plain Node.

import {
  GROUND_Y, MAX_HEALTH, MAX_METER, MAX_ROUNDS_TO_WIN, MIN_FIGHTER_GAP,
  ROUND_TIME_SECONDS, STAGE_LEFT, STAGE_RIGHT,
} from './config.js';
import { createFighter } from './fighters.js';

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_ROUND_END = 'roundEnd';
export const PHASE_MATCH_END = 'matchEnd';

const INTRO_FRAMES = 150; // "ROUND 1" (90) then "FIGHT!" (60)
const ROUND_END_FRAMES = 170; // "K.O.!" banner, then the winner's pose

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function createMatch(seed = 1) {
  const match = {
    seed,
    frame: 0,
    phase: PHASE_INTRO,
    phaseFrame: 0,
    round: 1,
    roundWinner: null, // 0, 1, or 'draw'
    matchWinner: null, // 0 or 1
    timerFrames: ROUND_TIME_SECONDS * 60,
    hitstop: 0,
    shake: 0,
    slowmo: 0,
    fighters: [createFighter('bara', 460, 1), createFighter('bayu', 820, -1)],
    particles: [],
    rings: [], // expanding shockwave rings from specials and KOs
    events: [], // { type, ... } consumed by main.js for sound + announcements
    lastHit: null, // { move, by, blocked } of the most recent landed hit

    reset() {
      this.frame = 0;
      this.phase = PHASE_INTRO;
      this.phaseFrame = 0;
      this.round = 1;
      this.roundWinner = null;
      this.matchWinner = null;
      this.timerFrames = ROUND_TIME_SECONDS * 60;
      this.hitstop = 0;
      this.shake = 0;
      this.slowmo = 0;
      this.particles = [];
      this.rings = [];
      this.events = [];
      this.lastHit = null;
      this.fighters[0].reset(460, 1);
      this.fighters[1].reset(820, -1);
      this.fighters[0].roundsWon = 0;
      this.fighters[1].roundsWon = 0;
    },

    startRound() {
      this.phase = PHASE_INTRO;
      this.phaseFrame = 0;
      this.roundWinner = null;
      this.timerFrames = ROUND_TIME_SECONDS * 60;
      this.hitstop = 0;
      this.shake = 0;
      this.particles = [];
      this.rings = [];
      const won0 = this.fighters[0].roundsWon;
      const won1 = this.fighters[1].roundsWon;
      this.fighters[0].reset(460, 1);
      this.fighters[1].reset(820, -1);
      this.fighters[0].roundsWon = won0;
      this.fighters[1].roundsWon = won1;
    },

    /** Sparks at (x, y): count particles, coloured, with random-ish spread. */
    spawnSparks(x, y, count, color, speed) {
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + this.frame * 0.13;
        const v = speed * (0.4 + ((i * 37) % 10) / 14);
        this.particles.push({
          // A small deterministic scatter so the burst reads even on the
          // very frame it spawns, before the velocities have spread it.
          x: x + ((i * 53) % 28) - 14,
          y: y + ((i * 29) % 28) - 14,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v - 60,
          life: 14 + ((i * 13) % 12),
          maxLife: 26,
          size: 3 + ((i * 7) % 5),
          color,
          hot: true, // a white-hot core, drawn by the renderer
          gravity: 500,
        });
      }
    },

    spawnDust(x, y, count) {
      for (let i = 0; i < count; i += 1) {
        this.particles.push({
          x: x + ((i * 29) % 40) - 20,
          y: y - ((i * 11) % 6),
          vx: ((i * 53) % 120) - 60,
          vy: -((i * 17) % 50) - 10,
          life: 18 + ((i * 7) % 10),
          maxLife: 28,
          size: 3 + ((i * 5) % 4),
          color: '#c9a06a',
          hot: false,
          gravity: -40,
        });
      }
    },

    takeEvents() {
      const out = this.events;
      this.events = [];
      return out;
    },

    /** Resolve one landed attack. Returns 'hit', 'blocked' or null. */
    resolveHit(attacker, defender) {
      const move = attacker.activeMove();
      if (!move || attacker.attackHasHit) return null;
      const hitbox = attacker.attackHitbox();
      const hurt = defender.hurtbox();
      if (!hitbox || !rectsOverlap(hitbox, hurt)) return null;
      attacker.attackHasHit = true;
      const result = defender.takeHit(move, attacker);
      const impactX = defender.x - defender.facing * 30;
      const impactY = defender.y - 130;
      if (result === 'blocked') {
        this.spawnSparks(impactX, impactY, 8, '#9fe8ff', 180);
        this.hitstop = 3;
        this.shake = Math.max(this.shake, 3);
        attacker.meter = Math.min(MAX_METER, attacker.meter + 2);
        this.events.push({ type: 'block', by: attacker === this.fighters[0] ? 0 : 1 });
      } else {
        const power = move.damage / 20;
        this.spawnSparks(impactX, impactY, move.key === 'special' ? 34 : 16, move.key === 'special' ? attacker.def.colors.glow : '#ffd94d', 300 + 160 * power);
        if (move.key === 'special') {
          this.rings.push({ x: impactX, y: impactY, r: 12, maxR: 190, life: 22, maxLife: 22, color: attacker.def.colors.glow });
        }
        this.hitstop = move.hitstop;
        this.shake = Math.max(this.shake, move.key === 'special' ? 12 : move.key === 'heavy' ? 8 : 4);
        attacker.meter = Math.min(MAX_METER, attacker.meter + move.meter);
        this.events.push({ type: 'hit', by: attacker === this.fighters[0] ? 0 : 1, power, move: move.key });
      }
      this.lastHit = { move: move.key, by: attacker === this.fighters[0] ? 0 : 1, blocked: result === 'blocked' };
      if (defender.health <= 0) this.endRound(attacker === this.fighters[0] ? 0 : 1, move.key === 'special');
      return result;
    },

    endRound(winnerIndex, dramatic) {
      if (this.phase !== PHASE_FIGHT) return;
      this.roundWinner = winnerIndex;
      this.phase = PHASE_ROUND_END;
      this.phaseFrame = 0;
      const loser = this.fighters[1 - winnerIndex];
      const winner = this.fighters[winnerIndex];
      loser.state = 'ko';
      loser.stateFrame = 0;
      loser.attack = null;
      loser.vx = 0;
      winner.state = 'win';
      winner.stateFrame = 0;
      winner.attack = null;
      winner.vx = 0;
      winner.roundsWon += 1;
      this.slowmo = dramatic ? 50 : 30;
      this.hitstop = 0;
      this.shake = Math.max(this.shake, 14);
      this.rings.push({ x: loser.x, y: loser.y - 90, r: 10, maxR: 260, life: 30, maxLife: 30, color: '#ffffff' });
      this.events.push({ type: 'ko', winner: winnerIndex });
    },

    endRoundByTimeout() {
      if (this.phase !== PHASE_FIGHT) return;
      const [a, b] = this.fighters;
      if (a.health === b.health) {
        this.roundWinner = 'draw';
        this.phase = PHASE_ROUND_END;
        this.phaseFrame = 0;
        a.state = 'win';
        b.state = 'win';
        a.stateFrame = 0;
        b.stateFrame = 0;
        this.events.push({ type: 'timeoutDraw' });
        return;
      }
      this.endRound(a.health > b.health ? 0 : 1, false);
      this.events.push({ type: 'timeout' });
    },

    /** One fixed step. `inputs` is [p1input, p2input] in the fighter input shape. */
    step(inputs) {
      this.frame += 1;

      // Particles and rings always animate, even through hitstop.
      for (const p of this.particles) {
        p.life -= 1;
        p.vy += p.gravity * (1 / 60);
        p.x += p.vx * (1 / 60);
        p.y += p.vy * (1 / 60);
      }
      this.particles = this.particles.filter((p) => p.life > 0 && p.y < GROUND_Y + 30);
      for (const r of this.rings) {
        r.life -= 1;
        r.r += (r.maxR - r.r) * 0.18;
      }
      this.rings = this.rings.filter((r) => r.life > 0);
      if (this.shake > 0) this.shake *= 0.86;
      if (this.shake < 0.4) this.shake = 0;
      for (const f of this.fighters) if (f.specialFlash > 0) f.specialFlash -= 1;

      if (this.phase === PHASE_INTRO) {
        this.phaseFrame += 1;
        if (this.phaseFrame === 92) this.events.push({ type: 'fight' });
        if (this.phaseFrame >= INTRO_FRAMES) {
          this.phase = PHASE_FIGHT;
          this.phaseFrame = 0;
        }
        return;
      }

      if (this.phase === PHASE_ROUND_END) {
        this.phaseFrame += 1;
        if (this.slowmo > 0) {
          this.slowmo -= 1;
          // During the slow beat after a KO, the world barely moves.
          if (this.slowmo % 3 !== 0) return;
        }
        if (this.phaseFrame >= ROUND_END_FRAMES) {
          if (this.roundWinner === 'draw') {
            this.startRound();
            return;
          }
          if (this.fighters[this.roundWinner].roundsWon >= MAX_ROUNDS_TO_WIN) {
            this.matchWinner = this.roundWinner;
            this.phase = PHASE_MATCH_END;
            this.phaseFrame = 0;
            this.events.push({ type: 'matchEnd', winner: this.matchWinner });
          } else {
            this.round += 1;
            this.startRound();
          }
        }
        return;
      }

      if (this.phase === PHASE_MATCH_END) {
        this.phaseFrame += 1;
        return;
      }

      // PHASE_FIGHT
      if (this.hitstop > 0) {
        this.hitstop -= 1;
        return; // the freeze: nobody moves, the spark hangs in the air
      }

      this.timerFrames -= 1;
      if (this.timerFrames <= 0) {
        this.timerFrames = 0;
        this.endRoundByTimeout();
        return;
      }

      const [a, b] = this.fighters;
      // Face each other while free on the ground.
      for (const [self, foe] of [[a, b], [b, a]]) {
        if (self.grounded && (self.state === 'idle' || self.state === 'walk' || self.state === 'crouch' || self.state === 'block')) {
          self.facing = foe.x >= self.x ? 1 : -1;
        }
      }

      a.step(inputs[0], this.frame);
      b.step(inputs[1], this.frame);

      // Landing dust.
      for (const f of this.fighters) {
        if (f.justLanded) {
          f.justLanded = false;
          this.spawnDust(f.x, GROUND_Y, 6);
        }
      }

      // Bodies cannot pass through each other.
      const gap = b.x - a.x;
      if (Math.abs(gap) < MIN_FIGHTER_GAP) {
        const push = (MIN_FIGHTER_GAP - Math.abs(gap)) / 2;
        const dir = gap >= 0 ? 1 : -1;
        a.x = Math.max(STAGE_LEFT, a.x - push * dir);
        b.x = Math.min(STAGE_RIGHT, b.x + push * dir);
      }

      this.resolveHit(a, b);
      this.resolveHit(b, a);
    },
  };
  return match;
}
