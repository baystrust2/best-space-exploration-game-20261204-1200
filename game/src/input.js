// Starlight Survey — keyboard and mouse input.
// Keys: WASD / arrows thrust, E scan, Space mine, F dock, Z zoom, L log,
// M missions, Esc close, R restart, Enter launch. Mouse: click a
// destination to fly there, click panel buttons to trade.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    thrust: false,
    angle: -Math.PI / 2,
    mine: false,
    autopilot: false,
    click: null, // { x, y } in canvas pixels, consumed by main.js
    pressed: new Set(), // keys pressed since the last frame (edge-triggered)
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };
  // Note: KeyD is thrust-right here; docking is KeyF (handled in main.js),
  // so a dock press never fires the engine.

  function onKeyDown(e) {
    if (e.repeat) return;
    input.keys.add(e.code);
    input.pressed.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  }
  function onKeyUp(e) {
    input.keys.delete(e.code);
  }
  function onMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    input.click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);

  // Read the held keys into a thrust vector for this frame.
  input.poll = function poll() {
    let dx = 0;
    let dy = 0;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) dy -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) dy += 1;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) dx -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) dx += 1;
    // Dock is KeyF, not KeyD: D is thrust-right, so it must never dock.
    if (dx === 0 && dy === 0) {
      input.thrust = false;
    } else {
      input.thrust = true;
      input.angle = Math.atan2(dy, dx);
      input.autopilot = false;
    }
    input.mine = input.keys.has('Space');
    return input;
  };

  // Edge-triggered keys, consumed once per frame by main.js.
  input.wasPressed = function wasPressed(code) {
    return input.pressed.has(code);
  };
  input.endFrame = function endFrame() {
    input.pressed.clear();
    input.click = null;
  };

  return input;
}
