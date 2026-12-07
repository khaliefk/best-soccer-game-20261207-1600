// Keyboard and mouse input for Kampung Cup. Held keys give a movement direction; one-shot
// presses (pass, through ball, switch, tackle, pause, confirm) are queued as edge flags and
// taken once per simulation step, so a press between frames is never lost or counted twice.
// The mouse aims passes and shots: moving it shows an aim arrow, a click passes toward the
// aim point, and holding then releasing the button charges and fires a shot.

export const EDGE_PASS = 1;
export const EDGE_THROUGH = 2;
export const EDGE_SWITCH = 4;
export const EDGE_PAUSE = 8;
export const EDGE_CONFIRM = 16;
export const EDGE_RESTART = 32;
export const EDGE_MUTE = 64;
export const EDGE_SHOT_RELEASE = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const PASS = new Set(['KeyJ', 'KeyZ']);
const SHOOT = new Set(['KeyK', 'KeyX']);
const THROUGH = new Set(['KeyC']);
const SWITCH = new Set(['KeyL', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CONFIRM = new Set(['Enter']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

/**
 * Creates the input reader. `toLogical(clientX, clientY)` converts a mouse position into the
 * game's 1280x720 logical coordinates (the renderer owns that transform).
 */
export function createInput(canvas, toLogical) {
  const held = { up: false, down: false, left: false, right: false, sprint: false, shoot: false };
  const mouse = { x: 640, y: 360, down: false, downAt: 0, moved: false, clickX: 0, clickY: 0, clicked: false };
  let edges = 0;
  let lastKey = '';

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (UP.has(code)) held.up = true;
    else if (DOWN.has(code)) held.down = true;
    else if (LEFT.has(code)) held.left = true;
    else if (RIGHT.has(code)) held.right = true;
    else if (SPRINT.has(code)) held.sprint = true;
    else if (PASS.has(code)) { if (!event.repeat) edges |= EDGE_PASS; }
    else if (SHOOT.has(code)) { held.shoot = true; }
    else if (THROUGH.has(code)) { if (!event.repeat) edges |= EDGE_THROUGH; }
    else if (SWITCH.has(code)) { if (!event.repeat) edges |= EDGE_SWITCH; }
    else if (PAUSE.has(code)) { if (!event.repeat) edges |= EDGE_PAUSE; }
    else if (CONFIRM.has(code)) { if (!event.repeat) edges |= EDGE_CONFIRM; }
    else if (RESTART.has(code)) { if (!event.repeat) edges |= EDGE_RESTART; }
    else if (MUTE.has(code)) { if (!event.repeat) edges |= EDGE_MUTE; }
    else if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      if (!event.repeat) { lastKey = code; edges |= EDGE_CONFIRM; }
    } else return;
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    const code = event.code;
    if (UP.has(code)) held.up = false;
    else if (DOWN.has(code)) held.down = false;
    else if (LEFT.has(code)) held.left = false;
    else if (RIGHT.has(code)) held.right = false;
    else if (SPRINT.has(code)) held.sprint = false;
    else if (SHOOT.has(code)) {
      held.shoot = false;
      edges |= EDGE_SHOT_RELEASE;
    }
  });

  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.sprint = held.shoot = false;
    mouse.down = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.moved = true;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.downAt = performance.now();
    mouse.clickX = p.x;
    mouse.clickY = p.y;
    mouse.clicked = true;
    canvas.setPointerCapture?.(event.pointerId);
  });

  canvas.addEventListener('pointerup', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = false;
    edges |= EDGE_SHOT_RELEASE;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Movement direction from held keys: x and y each in [-1, 1]. */
    move() {
      return { x: (held.right ? 1 : 0) - (held.left ? 1 : 0), y: (held.down ? 1 : 0) - (held.up ? 1 : 0) };
    },
    sprinting() { return held.sprint; },
    shootHeld() { return held.shoot || mouse.down; },
    /** The one-shot presses since the last call, as EDGE_* flags. */
    takeEdges() {
      const taken = edges;
      edges = 0;
      return taken;
    },
    /** The last digit key pressed ('Digit1'..'Digit3'), taken once; used on the title screen. */
    takeDigit() {
      const taken = lastKey;
      lastKey = '';
      return taken;
    },
    /** Mouse aim in logical coordinates; `active` once the mouse has moved this visit. */
    aim() {
      return { x: mouse.x, y: mouse.y, active: mouse.moved, down: mouse.down };
    },
    /** A fresh mouse click (position), taken once; drives buttons and click-to-pass. */
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.clickX, y: mouse.clickY, heldMs: 0 };
    },
    /** Milliseconds the mouse button has been held, for click-vs-charge-shot decisions. */
    mouseHeldMs() {
      return mouse.down ? performance.now() - mouse.downAt : 0;
    },
  };
}
