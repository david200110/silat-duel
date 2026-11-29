// Silat Duel — logic self-check: runs the real match code in plain Node and
// verifies the rules (hits, blocking, specials, rounds, timeout, shots).
// Run: node check-logic.mjs
import { createMatch, PHASE_FIGHT, PHASE_MATCH_END, PHASE_ROUND_END } from './game/src/match.js';
import { stageShot } from './game/src/shots.js';
import { GROUND_Y } from './game/src/config.js';

const IDLE = { left: false, right: false, jump: false, crouch: false, light: false, heavy: false, special: false };
const P1_RIGHT = { ...IDLE, right: true };
const P1_LIGHT = { ...IDLE, light: true };
const P1_HEAVY = { ...IDLE, heavy: true };

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function skipIntro(match) {
  for (let i = 0; i < 151; i += 1) match.step([IDLE, IDLE]);
}

function walkTogether(match, frames) {
  for (let i = 0; i < frames; i += 1) match.step([P1_RIGHT, { ...IDLE, left: true }]);
}

// 1. Intro flows into the fight.
{
  const m = createMatch(7);
  check('starts in intro', m.phase === 'intro');
  skipIntro(m);
  check('intro ends in fight', m.phase === PHASE_FIGHT, m.phase);
}

// 2. Walking closes the gap; a light punch lands and hurts.
{
  const m = createMatch(7);
  skipIntro(m);
  walkTogether(m, 60);
  const before = m.fighters[1].health;
  m.step([P1_LIGHT, IDLE]);
  for (let i = 0; i < 12; i += 1) m.step([IDLE, IDLE]);
  check('light punch damages', m.fighters[1].health === before - 5, `health ${before} -> ${m.fighters[1].health}`);
  check('lastHit recorded', m.lastHit && m.lastHit.move === 'light' && m.lastHit.by === 0);
  check('attacker gains meter', m.fighters[0].meter > 0, `meter ${m.fighters[0].meter}`);
}

// 3. Holding back blocks: chip damage only, defender in blockstun.
{
  const m = createMatch(7);
  skipIntro(m);
  walkTogether(m, 60);
  const before = m.fighters[1].health;
  const p2Block = { ...IDLE, right: true }; // Bayu faces left; right is away
  m.step([P1_LIGHT, p2Block]);
  for (let i = 0; i < 12; i += 1) m.step([IDLE, p2Block]);
  check('block takes chip only', m.fighters[1].health === before - 1, `health ${before} -> ${m.fighters[1].health}`);
  check('blocked hit recorded', m.lastHit && m.lastHit.blocked === true);
}

// 4. Special needs 50 meter; with meter it fires, costs 50, and hits hard.
{
  const m = createMatch(7);
  skipIntro(m);
  m.fighters[0].meter = 0;
  m.step([{ ...IDLE, special: true }, IDLE]);
  check('special fizzles with no meter', m.fighters[0].state !== 'attack' || m.fighters[0].attack !== 'special');
  m.fighters[0].meter = 100;
  walkTogether(m, 55);
  const before = m.fighters[1].health;
  m.step([{ ...IDLE, special: true }, IDLE]);
  check('special costs 50 meter', m.fighters[0].meter === 50, `meter ${m.fighters[0].meter}`);
  for (let i = 0; i < 25; i += 1) m.step([IDLE, IDLE]);
  check('special hits for 22', m.fighters[1].health <= before - 22, `health ${before} -> ${m.fighters[1].health}`);
}

// 5. A KO ends the round, awards it, and two rounds end the match.
{
  const m = createMatch(7);
  skipIntro(m);
  walkTogether(m, 60);
  m.fighters[1].health = 5;
  m.step([P1_HEAVY, IDLE]);
  for (let i = 0; i < 25; i += 1) m.step([IDLE, IDLE]);
  check('KO ends round', m.phase === PHASE_ROUND_END, m.phase);
  check('round awarded to Bara', m.roundWinner === 0 && m.fighters[0].roundsWon === 1);
  check('loser is KO pose', m.fighters[1].state === 'ko');
  // Play round 2 the same way: round end (170) + intro (150) before the fight.
  for (let i = 0; i < 340; i += 1) m.step([IDLE, IDLE]);
  check('round 2 starts', m.round === 2 && m.phase === PHASE_FIGHT, `round ${m.round} ${m.phase}`);
  walkTogether(m, 60);
  m.fighters[1].health = 5;
  m.step([P1_HEAVY, IDLE]);
  for (let i = 0; i < 25; i += 1) m.step([IDLE, IDLE]);
  for (let i = 0; i < 340; i += 1) m.step([IDLE, IDLE]);
  check('match ends after 2 rounds', m.phase === PHASE_MATCH_END && m.matchWinner === 0, m.phase);
}

// 6. Timeout: the healthier fighter takes the round.
{
  const m = createMatch(7);
  skipIntro(m);
  m.fighters[0].health = 80;
  m.fighters[1].health = 60;
  m.timerFrames = 3;
  for (let i = 0; i < 10; i += 1) m.step([IDLE, IDLE]);
  check('timeout awards healthier fighter', m.phase === PHASE_ROUND_END && m.roundWinner === 0, `${m.phase} winner ${m.roundWinner}`);
}

// 7. Jump and crouch change the body.
{
  const m = createMatch(7);
  skipIntro(m);
  m.step([{ ...IDLE, jump: true }, IDLE]);
  m.step([IDLE, IDLE]); // physics applies on the step after the jump starts
  check('jump leaves the ground', m.fighters[0].state === 'jump' && m.fighters[0].y < GROUND_Y, `${m.fighters[0].state} y=${m.fighters[0].y}`);
  for (let i = 0; i < 90; i += 1) m.step([IDLE, IDLE]);
  check('jump lands back', m.fighters[0].grounded && m.fighters[0].y === GROUND_Y, `y=${m.fighters[0].y}`);
  m.step([{ ...IDLE, crouch: true }, IDLE]);
  check('crouch lowers hurtbox', m.fighters[0].state === 'crouch' && m.fighters[0].hurtbox().h === 122, `h=${m.fighters[0].hurtbox().h}`);
}

// 8. Deterministic screenshot scenes.
{
  const m = createMatch(3);
  const fight = stageShot('fight', m);
  check('fight shot lands a hit', !!m.lastHit && m.hitstop > 0, `lastHit ${JSON.stringify(m.lastHit)} hitstop ${m.hitstop}`);
  check('fight shot is play screen', fight.screen === 'play');
  const m2 = createMatch(3);
  stageShot('special', m2);
  check('special shot fires a special', m2.lastHit && m2.lastHit.move === 'special', JSON.stringify(m2.lastHit));
  const m3 = createMatch(3);
  stageShot('winner', m3);
  check('winner shot reaches KO', m3.phase === PHASE_ROUND_END && m3.roundWinner === 0, `${m3.phase} winner ${m3.roundWinner}`);
  check('winner shot shows the KO banner frame', m3.phaseFrame >= 45, `phaseFrame ${m3.phaseFrame}`);
  const m4 = createMatch(3);
  const start = stageShot('start', m4);
  check('start shot is the title', start.screen === 'title');
  const m5 = createMatch(3);
  stageShot('cover', m5);
  check('cover shot freezes before the hit lands', m5.fighters[0].health === 100 && m5.fighters[1].health === 100 && !m5.lastHit, `health ${m5.fighters[0].health}/${m5.fighters[1].health}`);
  check('cover shot shows the heavy windup', m5.fighters[0].state === 'attack' && m5.fighters[0].attack === 'heavy', `${m5.fighters[0].state} ${m5.fighters[0].attack}`);
}

console.log(`\nlogic self-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
