// Keyboard + mouse. One job: turn raw device events into the game's controls —
// a ring direction, an orbit direction, an aim point, an overcharge hold, and
// edge-triggered actions (confirm / pause / restart / mute).
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const CONFIRM_KEYS = new Set(['Enter', ' ', 'Spacebar']);
const PAUSE_KEYS = new Set(['p', 'P', 'Escape']);
const RESTART_KEYS = new Set(['r', 'R']);
const MUTE_KEYS = new Set(['m', 'M']);

/** Map a client (CSS pixel) pointer position onto the 1280x720 field. */
function toField(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * FIELD.width,
    y: ((clientY - rect.top) / rect.height) * FIELD.height,
  };
}

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  // The beam always follows the cursor; the keeper starts aimed up-field.
  const aim = { x: FIELD.width / 2, y: 120 };
  let mouseDown = false;
  let dragging = false;

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.key);
    if (CONFIRM_KEYS.has(event.key)) actions |= ACTION_CONFIRM;
    else if (PAUSE_KEYS.has(event.key)) actions |= ACTION_PAUSE;
    else if (RESTART_KEYS.has(event.key)) actions |= ACTION_RESTART;
    else if (MUTE_KEYS.has(event.key)) actions |= ACTION_MUTE;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault(); // keep the page from scrolling while playing
    }
  }

  function keyUp(event) {
    keys.delete(event.key);
  }

  function pointerMove(event) {
    const p = toField(canvas, event.clientX, event.clientY);
    aim.x = p.x;
    aim.y = p.y;
  }

  function pointerDown(event) {
    const p = toField(canvas, event.clientX, event.clientY);
    aim.x = p.x;
    aim.y = p.y;
    mouseDown = true;
    dragging = true;
    // A click is a confirm on the title / game-over screens; the game reads
    // the flag and clears it, so a held button never double-confirms.
    actions |= ACTION_CONFIRM;
  }

  function pointerUp() {
    mouseDown = false;
    dragging = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  // Losing the window mid-press must not leave a key or the mouse button stuck.
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
    dragging = false;
  });
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** -1 / 0 / +1 around the ring: A/Left counter-clockwise, D/Right clockwise. */
    ringDirection() {
      const left = keys.has('a') || keys.has('A') || keys.has('ArrowLeft');
      const right = keys.has('d') || keys.has('D') || keys.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** -1 / 0 / +1 on the orbit: W/Up in toward the light, S/Down out. */
    orbitDirection() {
      const inward = keys.has('w') || keys.has('W') || keys.has('ArrowUp');
      const outward = keys.has('s') || keys.has('S') || keys.has('ArrowDown');
      return (outward ? 1 : 0) - (inward ? 1 : 0);
    },
    /** Click-drag steers the keeper: the ring angle of the pointer, or null. */
    dragAngle() {
      if (!dragging) return null;
      return Math.atan2(aim.y - FIELD.height / 2, aim.x - FIELD.width / 2);
    },
    aimPoint() {
      return aim;
    },
    /** Overcharge while Space or the mouse button is held. */
    overchargeHeld() {
      return keys.has(' ') || keys.has('Spacebar') || mouseDown;
    },
    /** Edge-triggered actions since the last call; reading clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
