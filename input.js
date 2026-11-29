// Silat Duel — keyboard and mouse input for both players.
// Player 1: A/D move, W jump, S crouch, F light, G heavy, H special.
// Player 2: Arrow keys move/jump/crouch, Comma light, Period heavy, Slash special
// (Numpad1/2/3 work too). Enter/Space confirms, P or Escape pauses, M mutes.
// Attacks and jumps are edge-triggered (a fresh press), movement is held state.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const P1_KEYS = {
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['KeyW'],
  crouch: ['KeyS'],
  light: ['KeyF'],
  heavy: ['KeyG'],
  special: ['KeyH'],
};

const P2_KEYS = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  crouch: ['ArrowDown'],
  light: ['Comma', 'Numpad1'],
  heavy: ['Period', 'Numpad2'],
  special: ['Slash', 'Numpad3'],
};

const PREVENT_DEFAULT = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Slash',
]);

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set(); // codes pressed since the last take()
  let click = null; // { x, y } in canvas CSS pixels, since the last take()
  let actions = 0;

  function onKeyDown(event) {
    if (PREVENT_DEFAULT.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);

  function readPlayer(map) {
    const has = (names) => names.some((code) => held.has(code));
    const hit = (names) => names.some((code) => pressed.has(code));
    return {
      left: has(map.left),
      right: has(map.right),
      jump: hit(map.jump),
      crouch: has(map.crouch),
      light: hit(map.light),
      heavy: hit(map.heavy),
      special: hit(map.special),
    };
  }

  return {
    /** Read both players' inputs for this frame and clear the edge presses. */
    take() {
      const out = { p1: readPlayer(P1_KEYS), p2: readPlayer(P2_KEYS) };
      pressed.clear();
      return out;
    },
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    takeClick() {
      const out = click;
      click = null;
      return out;
    },
    /** True while the named P1/P2 action key is held (for menus). */
    anyKeyPressed() {
      return pressed.size > 0;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
    },
  };
}
