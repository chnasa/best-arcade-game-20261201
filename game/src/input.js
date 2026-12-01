// Keyboard + mouse input for VOID LANTERN. One object owns every
// listener so the game loop can poll "is this key held right now" and
// "was it pressed since the last frame" without touching DOM events
// anywhere else. Mouse coordinates are converted into logical arena
// coordinates (the canvas is 1280x720 internally, CSS scales it).

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 640, y: 360, down: false, clicked: false };

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 720,
    };
  }

  function onKeyDown(event) {
    // Ignore repeats: a held key counts as pressed once, on its first
    // keydown, so menus do not skip past on a held Enter.
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    const p = canvasPoint(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  }

  function onMouseDown(event) {
    const p = canvasPoint(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function onBlur() {
    held.clear();
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    // Held right now (movement, firing).
    isDown(code) {
      return held.has(code);
    },
    // Pressed since the last beginFrame (menus, restart, mute).
    wasPressed(code) {
      return pressed.has(code);
    },
    // Any of these codes pressed since the last frame.
    anyPressed(codes) {
      return codes.some((c) => pressed.has(c));
    },
    mouse,
    // Call once per frame, after the game has read the pressed set.
    beginFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}

// Movement intent from the held keys: a unit-ish vector plus aim.
// The ship always aims at the mouse; keyboard-only players aim with
// the last movement direction, kept by main.js.
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.isDown('KeyA') || input.isDown('ArrowLeft')) x -= 1;
  if (input.isDown('KeyD') || input.isDown('ArrowRight')) x += 1;
  if (input.isDown('KeyW') || input.isDown('ArrowUp')) y -= 1;
  if (input.isDown('KeyS') || input.isDown('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

export function wantsFire(input) {
  return input.isDown('Space') || input.mouse.down;
}
