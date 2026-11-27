// Keyboard and mouse. Keys ease the stick toward full deflection rather than snapping, so the
// controls answer softly at speed; holding the left mouse button and dragging flies the stick
// directly (a virtual yoke), and the wheel sets the throttle.
//
//   W / S or ↑ / ↓  pitch (W pushes the nose down)     A / D or ← / →  roll
//   Q / E           rudder                              R / F or wheel  throttle up / down
//   G               flaps (up, half, full)              B or Space      wheel brakes
//   C               chase / cockpit view                P or Esc        pause
//   M               sound on / off                      Enter           confirm
import { clamp } from './noise.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CAMERA = 4;
export const ACTION_FLAPS = 8;
export const ACTION_MUTE = 16;
export const ACTION_UP = 32;
export const ACTION_DOWN = 64;
export const ACTION_RESTART = 128;
export const ACTION_MENU = 256;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyC: ACTION_CAMERA,
  KeyG: ACTION_FLAPS,
  KeyM: ACTION_MUTE,
  ArrowUp: ACTION_UP,
  ArrowDown: ACTION_DOWN,
  KeyT: ACTION_RESTART,
  Backspace: ACTION_MENU,
};

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let throttle = 0;
  let wheelDelta = 0;
  const stick = { pitch: 0, roll: 0, yaw: 0 };
  const yoke = { active: false, x0: 0, y0: 0, x: 0, y: 0 };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat && KEY_ACTIONS[e.code]) actions |= KEY_ACTIONS[e.code];
    if (!e.repeat && e.code === 'Space') actions |= ACTION_CONFIRM;
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    yoke.active = true;
    yoke.x0 = yoke.x = e.clientX;
    yoke.y0 = yoke.y = e.clientY;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('mousemove', (e) => {
    yoke.x = e.clientX;
    yoke.y = e.clientY;
  });
  window.addEventListener('mouseup', () => {
    yoke.active = false;
  });
  target.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheelDelta += e.deltaY;
  }, { passive: false });
  target.addEventListener('contextmenu', (e) => e.preventDefault());

  const axis = (neg, pos) => (held.has(pos[0]) || held.has(pos[1]) ? 1 : 0) - (held.has(neg[0]) || held.has(neg[1]) ? 1 : 0);
  const ease = (value, wanted, dt, rate) => {
    const d = wanted - value;
    const stepSize = (wanted === 0 ? rate * 1.6 : rate) * dt;
    return Math.abs(d) <= stepSize ? wanted : value + Math.sign(d) * stepSize;
  };

  return {
    /** Read this frame's controls: stick -1..1 (pitch +1 = nose up), throttle 0..1, brakes. */
    read(dt) {
      let pitch = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
      let roll = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
      const yaw = axis(['KeyQ', 'KeyQ'], ['KeyE', 'KeyE']);
      if (yoke.active) {
        const span = Math.min(window.innerWidth, window.innerHeight) * 0.25;
        pitch = clamp((yoke.y - yoke.y0) / span, -1, 1);
        roll = clamp((yoke.x - yoke.x0) / span, -1, 1);
        stick.pitch = pitch;
        stick.roll = roll;
      } else {
        stick.pitch = ease(stick.pitch, pitch, dt, 3.2);
        stick.roll = ease(stick.roll, roll, dt, 4.5);
      }
      stick.yaw = ease(stick.yaw, yaw, dt, 3);
      const t = axis(['KeyF', 'KeyF'], ['KeyR', 'ShiftLeft']);
      throttle = clamp(throttle + t * dt * 0.55 - wheelDelta * 0.0009, 0, 1);
      wheelDelta = 0;
      return {
        pitch: stick.pitch,
        roll: stick.roll,
        yaw: stick.yaw,
        throttle,
        brakes: held.has('KeyB') || held.has('Space'),
      };
    },
    setThrottle(value) {
      throttle = value;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
