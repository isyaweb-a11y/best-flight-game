// Keyboard and pointer input. Held keys steer the courier; throttle keys nudge the power;
// one-shot presses (start, restart, pause) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CLIMB = new Set(['ArrowUp', 'KeyW']);
const DIVE = new Set(['ArrowDown', 'KeyS']);
const THROTTLE_UP = new Set(['ShiftLeft', 'ShiftRight', 'KeyE']);
const THROTTLE_DOWN = new Set(['ControlLeft', 'ControlRight', 'KeyQ']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let climb = false;
  let dive = false;
  let throttleUp = false;
  let throttleDown = false;
  let actions = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CLIMB.has(event.code)) climb = true;
    else if (DIVE.has(event.code)) dive = true;
    else if (THROTTLE_UP.has(event.code)) throttleUp = true;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (CLIMB.has(event.code)) climb = false;
    else if (DIVE.has(event.code)) dive = false;
    else if (THROTTLE_UP.has(event.code)) throttleUp = false;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = right = climb = dive = throttleUp = throttleDown = false;
    pointerActive = false;
  });
  // Dragging steers: sideways for bank, up and down for pitch. A tap counts as confirm.
  target.addEventListener('pointerdown', (event) => {
    pointerActive = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointermove', (event) => {
    if (!pointerActive) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
  });
  window.addEventListener('pointerup', () => {
    pointerActive = false;
  });

  return {
    /** The stick for this frame: steer -1..1, climb -1..1, throttle -1..1. */
    stick() {
      let steer = (right ? 1 : 0) - (left ? 1 : 0);
      let climbOut = (climb ? 1 : 0) - (dive ? 1 : 0);
      if (pointerActive) {
        const rect = target.getBoundingClientRect();
        steer += Math.max(-1, Math.min(1, ((pointerX - rect.left) / rect.width - 0.5) * 2.4));
        climbOut += Math.max(-1, Math.min(1, (0.5 - (pointerY - rect.top) / rect.height) * 2.4));
      }
      return {
        steer: Math.max(-1, Math.min(1, steer)),
        climb: Math.max(-1, Math.min(1, climbOut)),
        throttle: (throttleUp ? 1 : 0) - (throttleDown ? 1 : 0),
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
