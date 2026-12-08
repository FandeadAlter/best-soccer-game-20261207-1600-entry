// Keyboard and mouse state. Movement keys are held; action keys are queued
// as one-shot presses the match loop drains each frame, so a tap between
// frames is never lost.

export const keys = new Set();
export const presses = [];
export const mouse = { x: 900, y: 386, down: false, rightDown: false };
export let chargeHeld = false;

const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

export function moveVector() {
  let x = 0, y = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) y -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) y += 1;
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

export function sprintHeld() {
  return keys.has("ShiftLeft") || keys.has("ShiftRight");
}

export function drainPresses() {
  return presses.splice(0, presses.length);
}

export function installInput(canvas, onPointer) {
  window.addEventListener("keydown", (e) => {
    if (MOVE_KEYS.includes(e.code) || e.code === "Space" || e.code === "Tab") {
      e.preventDefault();
    }
    if (!e.repeat) {
      presses.push(e.code);
      if (e.code === "KeyK") chargeHeld = true;
    }
    keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
    if (e.code === "KeyK") chargeHeld = false;
  });
  window.addEventListener("blur", () => {
    keys.clear();
    chargeHeld = false;
    mouse.down = false;
    mouse.rightDown = false;
  });

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  }
  canvas.addEventListener("mousemove", toCanvas);
  canvas.addEventListener("mousedown", (e) => {
    toCanvas(e);
    if (e.button === 0) { mouse.down = true; chargeHeld = true; }
    if (e.button === 2) mouse.rightDown = true;
    onPointer("down", e.button);
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) { mouse.down = false; if (!keys.has("KeyK")) chargeHeld = false; }
    if (e.button === 2) mouse.rightDown = false;
    onPointer("up", e.button);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
}
