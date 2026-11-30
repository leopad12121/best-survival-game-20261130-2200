// Input: keyboard and mouse, read every frame into one small object
// the player step consumes. Clicking also works on the craft buttons
// the painter draws, so the whole game is playable by mouse alone.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const KEY_CRAFT = { Digit1: 'campfire', Digit2: 'shelter', Digit3: 'torch' };
const KEY_UPGRADE = { Digit4: 'axe', Digit5: 'knife', Digit6: 'lantern', Digit7: 'snare' };

export function createControls(canvas, getView) {
  const keys = new Set();
  const presses = new Set();
  let mouseX = 640;
  let mouseY = 360;
  let mouseDown = false;
  let clickedButton = null;

  function keyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) presses.add(event.code);
    keys.add(event.code);
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }

  function mouseDownAt(event) {
    pointer(event);
    mouseDown = true;
    // A click on a craft button crafts instead of swinging.
    const view = getView();
    if (view && view.craftButtons) {
      for (const button of view.craftButtons) {
        if (mouseX >= button.x && mouseX <= button.x + button.w && mouseY >= button.y && mouseY <= button.y + button.h) {
          clickedButton = button.kind;
          return;
        }
      }
    }
  }

  function mouseUpAt() {
    mouseDown = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', mouseDownAt);
  window.addEventListener('pointerup', mouseUpAt);
  // A right-click mid-fight must never open the browser menu.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Read this frame's input, in world coordinates, then clear one-shots. */
  function read(view) {
    let moveX = 0;
    let moveY = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    const camera = view.camera;
    const input = {
      moveX,
      moveY,
      aimX: camera.x + mouseX,
      aimY: camera.y + mouseY,
      action: mouseDown || keys.has('Space'),
      eat: presses.has('KeyE'),
      feed: presses.has('KeyF'),
      fish: presses.has('KeyG'),
      rest: presses.has('KeyR'),
      craft: clickedButton,
      upgrade: null,
      pause: presses.has('KeyP') || presses.has('Escape'),
      mute: presses.has('KeyM'),
      confirm: presses.has('Space') || presses.has('Enter') || mouseDown,
    };
    for (const code of Object.keys(KEY_CRAFT)) {
      if (presses.has(code)) input.craft = KEY_CRAFT[code];
    }
    for (const code of Object.keys(KEY_UPGRADE)) {
      if (presses.has(code)) input.upgrade = KEY_UPGRADE[code];
    }
    presses.clear();
    clickedButton = null;
    return input;
  }

  return { read };
}
