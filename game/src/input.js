// Keyboard and mouse, read as one driving input. Keys are the precise way to
// drive; the mouse steers toward the pointer while its button is the throttle,
// for players who would rather point than press.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function createInput(canvas) {
  const keys = new Set();
  const actions = { bits: 0 };
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mouseSeen = false;
  let lastMouseMove = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    const mapped = KEYMAP[event.code];
    if (mapped) {
      keys.add(mapped);
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      actions.bits |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions.bits |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions.bits |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions.bits |= ACTION_MUTE;
    }
  }

  function onKeyUp(event) {
    const mapped = KEYMAP[event.code];
    if (mapped) keys.delete(mapped);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseSeen = true;
    lastMouseMove = performance.now();
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouseDown = true;
  }

  function onMouseUp() {
    mouseDown = false;
  }

  function onClick() {
    actions.bits |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('click', onClick);

  return {
    /** One-shot actions since the last call (confirm, pause, restart, mute). */
    takeActions() {
      const bits = actions.bits;
      actions.bits = 0;
      return bits;
    },
    /**
     * The driving input for this frame: throttle 0..1, brake 0..1, steer -1..1,
     * and where the pointer is when the mouse is the wheel. Keyboard wins
     * whenever a driving key is held; otherwise the pointer steers.
     */
    drive(carScreenX, carScreenY) {
      const left = keys.has('left');
      const right = keys.has('right');
      const up = keys.has('up');
      const down = keys.has('down');
      if (left || right || up || down) {
        return {
          throttle: up ? 1 : 0,
          brake: down ? 1 : 0,
          steer: (left ? -1 : 0) + (right ? 1 : 0),
          mouse: false,
        };
      }
      if (mouseSeen && performance.now() - lastMouseMove < 4000) {
        const dx = mouseX - carScreenX;
        const dy = mouseY - carScreenY;
        const steer = Math.max(-1, Math.min(1, dx / 160));
        return {
          throttle: mouseDown ? 1 : 0,
          brake: 0,
          steer: Math.abs(dy) < 12 && Math.abs(dx) < 12 ? 0 : steer,
          mouse: true,
        };
      }
      return { throttle: 0, brake: 0, steer: 0, mouse: false };
    },
  };
}
