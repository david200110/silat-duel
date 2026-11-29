// Silat Duel — boot and the one loop: input is read every frame, the match
// advances in fixed 1/60 s steps, and the renderer paints what is there.
// Screens: title, how to play, fight, paused, match over.
//
// ?seed=N fixes the match. ?shot=start|fight|special|winner (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createMatch, PHASE_MATCH_END } from './match.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, layoutButtons, SCREEN_HOWTO, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const rng = createRandom(seed);
void rng;
const match = createMatch(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

// Read-only handle for automated play-testing (no gameplay effect).
window.__silat = { match };

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let muted = false;
  let hover = null; // { x, y } in canvas coordinates, from the last pointer move

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    match.reset();
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.startMusic();
    announce('Round 1. Bara versus Bayu. Fight!');
  }

  function toTitle() {
    match.reset();
    screen = SCREEN_TITLE;
    announce('Silat Duel. Press Enter or click Start Fight.');
  }

  function handleEvents() {
    for (const event of match.takeEvents()) {
      if (event.type === 'hit') audio.hit(event.power ?? 1);
      else if (event.type === 'block') audio.block();
      else if (event.type === 'fight') audio.gong(0.3);
      else if (event.type === 'ko') audio.ko();
      else if (event.type === 'timeout') audio.gong(0.4);
      else if (event.type === 'matchEnd') audio.gong(0.5);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = !muted;
      audio.setMuted(muted);
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_HOWTO) startMatch();
      else if (screen === SCREEN_OVER) startMatch();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = click.x * scaleX;
    const y = click.y * scaleY;
    for (const button of layoutButtons(screen)) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        audio.unlock();
        audio.select();
        if (button.id === 'start' || button.id === 'rematch') startMatch();
        else if (button.id === 'howto') {
          screen = SCREEN_HOWTO;
          announce('How to play.');
        } else if (button.id === 'back') screen = SCREEN_TITLE;
        else if (button.id === 'resume') {
          screen = SCREEN_PLAY;
          announce('Playing.');
        } else if (button.id === 'quit') toTitle();
        else if (button.id === 'title') toTitle();
        return;
      }
    }
  }

  function hoverId() {
    if (!hover) return null;
    for (const button of layoutButtons(screen)) {
      if (hover.x >= button.x && hover.x <= button.x + button.w && hover.y >= button.y && hover.y <= button.y + button.h) {
        return button.id;
      }
    }
    return null;
  }

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    hover = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  });

  // The match's own sounds for swings and jumps, from state changes.
  let prevStates = ['', ''];
  function handleFighterSounds() {
    match.fighters.forEach((f, i) => {
      const key = `${f.state}:${f.attack ?? ''}:${f.stateFrame}`;
      if (key !== prevStates[i]) {
        if (f.state === 'attack' && f.stateFrame === 1) {
          if (f.attack === 'special') audio.special();
          else audio.swing();
        }
        if (f.state === 'jump' && f.stateFrame === 1) audio.jump();
        prevStates[i] = key;
      }
    });
  }

  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_PLAY) {
      const both = input.take();
      let firstStep = true;
      while (accumulator >= STEP) {
        const stepInput = firstStep
          ? [both.p1, both.p2]
          : [
              { ...both.p1, jump: false, light: false, heavy: false, special: false },
              { ...both.p2, jump: false, light: false, heavy: false, special: false },
            ];
        firstStep = false;
        match.step(stepInput);
        handleEvents();
        handleFighterSounds();
        accumulator -= STEP;
        if (match.phase === PHASE_MATCH_END) {
          screen = SCREEN_OVER;
          const winner = match.fighters[match.matchWinner];
          announce(`${winner.def.name} wins the duel. Press Enter for a rematch.`);
          break;
        }
      }
    } else {
      accumulator = 0;
      // Keep the edge presses fresh on menus so a stale press cannot start a fight.
      input.take();
    }
    renderer.draw(match, screen, hoverId());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Silat Duel. Two players, one keyboard. Press Enter or click Start Fight.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
