// Silat Duel — the screenshot scenes behind ?shot=start|fight|special|winner.
// Each one plays the real rules forward from a fresh match for a fixed number
// of steps, steered by scripted inputs, and stops on a chosen frame: a clash
// frozen in hitstop, a special mid-flight, a KO banner with the winner's pose.
// No randomness beyond the seeded match, so the same seed always gives the
// same frame.

import { PHASE_ROUND_END } from './match.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { left: false, right: false, jump: false, crouch: false, light: false, heavy: false, special: false };
const MAX_STEPS = 60 * 45;

function gap(match) {
  return Math.abs(match.fighters[1].x - match.fighters[0].x);
}

/** Walk-toward input for a fighter: P1 walks right, P2 walks left. */
function approach(match, index) {
  const input = { ...IDLE };
  if (index === 0) input.right = true;
  else input.left = true;
  return input;
}

/**
 * Set `match` to the named scene and return the screen to draw over it.
 * Unknown names stage the title screen.
 */
export function stageShot(name, match) {
  match.reset();
  if (name === 'start') {
    // Title screen over the live stage, both fighters in guard.
    return { screen: SCREEN_TITLE };
  }

  if (name === 'cover') {
    // The cover: a clash about to happen, health bars still full. Bara winds
    // up a heavy roundhouse while Bayu holds his guard — frozen one frame
    // before the kick's active frames, so nothing has landed yet.
    let pressed = false;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const close = gap(match) <= 115;
      const p1 = close ? { ...IDLE } : approach(match, 0);
      const p2 = close ? { ...IDLE, right: true } : approach(match, 1);
      if (close && !pressed && match.phase === 'fight') {
        p1.heavy = true;
        pressed = true;
      }
      match.step([p1, p2]);
      const bara = match.fighters[0];
      if (bara.state === 'attack' && bara.attack === 'heavy' && bara.stateFrame >= 11) {
        return { screen: SCREEN_PLAY };
      }
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'fight') {
    let pressed = false;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const p1 = gap(match) > 120 ? approach(match, 0) : { ...IDLE };
      if (gap(match) <= 120 && !pressed && match.phase === 'fight') {
        p1.light = true;
        pressed = true;
      }
      const p2 = gap(match) > 120 ? approach(match, 1) : { ...IDLE };
      match.step([p1, p2]);
      // Freeze on the hitstop frame: sparks hanging, both fighters mid-pose.
      // Two extra steps let the burst spread while the fighters stay frozen.
      if (match.lastHit && match.hitstop > 0) {
        match.step([IDLE, IDLE]);
        match.step([IDLE, IDLE]);
        return { screen: SCREEN_PLAY };
      }
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'special') {
    match.fighters[0].meter = 100;
    let pressed = false;
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const p1 = gap(match) > 150 ? approach(match, 0) : { ...IDLE };
      if (gap(match) <= 150 && !pressed && match.phase === 'fight') {
        p1.special = true;
        pressed = true;
      }
      const p2 = gap(match) > 150 ? approach(match, 1) : { ...IDLE };
      match.step([p1, p2]);
      if (match.lastHit && match.lastHit.move === 'special' && match.hitstop > 0) {
        match.step([IDLE, IDLE]);
        match.step([IDLE, IDLE]);
        return { screen: SCREEN_PLAY };
      }
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'winner') {
    // Bayu stands still; Bara walks in and works him over with heavies
    // until the KO, then the banner and the victory pose settle in.
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const p1 = { ...IDLE };
      const p2 = { ...IDLE };
      if (match.phase === 'fight') {
        if (gap(match) > 120) p1.right = true;
        else if (match.fighters[0].state !== 'attack') p1.heavy = true;
      }
      match.step([p1, p2]);
      if (match.phase === PHASE_ROUND_END && match.phaseFrame >= 45) {
        return { screen: SCREEN_PLAY };
      }
    }
    return { screen: SCREEN_PLAY };
  }

  return { screen: SCREEN_TITLE };
}

// Re-exported for main.js so the shot runner can paint the match-end screen.
export { SCREEN_OVER };
