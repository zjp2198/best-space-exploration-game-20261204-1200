// Keyboard and mouse input. Held keys steer and thrust; one-shot presses (scan is
// held, dock, refuel, rescue, upgrades, pause, confirm) are queued as flags and taken
// once by the loop, so a press between two frames is never lost or counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DOCK = 4;
export const ACTION_REFUEL = 8;
export const ACTION_RESCUE = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const SCAN = new Set(['KeyE']);
const HARVEST = new Set(['KeyF']);
const FIRE = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const DOCK = new Set(['KeyE']);
const REFUEL = new Set(['KeyR']);
const UPGRADE = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);

export function createInput(target) {
  let left = false;
  let right = false;
  let thrust = false;
  let brake = false;
  let scan = false;
  let harvest = false;
  let fire = false;
  let actions = 0;
  let upgradeKey = null;
  let mouse = { x: 0, y: 0, down: false };

  function clear() {
    left = false;
    right = false;
    thrust = false;
    brake = false;
    scan = false;
    harvest = false;
    fire = false;
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (SCAN.has(event.code)) {
      scan = true;
      // E does double duty: hold it to scan a planet, tap it to dock at the station.
      if (!event.repeat) actions |= ACTION_DOCK;
    }
    else if (HARVEST.has(event.code)) harvest = true;
    else if (FIRE.has(event.code)) fire = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (DOCK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DOCK;
    } else if (REFUEL.has(event.code)) {
      if (!event.repeat) actions |= ACTION_REFUEL;
    } else if (UPGRADE.has(event.code)) {
      if (!event.repeat) upgradeKey = event.code.replace('Digit', '');
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (BRAKE.has(event.code)) brake = false;
    else if (SCAN.has(event.code)) scan = false;
    else if (HARVEST.has(event.code)) harvest = false;
    else if (FIRE.has(event.code)) fire = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', clear);
  target.addEventListener('pointerdown', (event) => {
    mouse = { x: event.clientX, y: event.clientY, down: true };
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', () => { mouse.down = false; });
  target.addEventListener('pointermove', (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
  });

  return {
    /** The controls for this frame: steering, held keys and one-shot flags. */
    controls() {
      return {
        turn: (right ? 1 : 0) - (left ? 1 : 0),
        thrust,
        brake,
        scan,
        harvest,
        fire,
        mouse,
      };
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** An upgrade key (1-5) pressed since the last call, or null. */
    takeUpgrade() {
      const key = upgradeKey;
      upgradeKey = null;
      return key;
    },
  };
}
