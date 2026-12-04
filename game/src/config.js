// Every tuning number, colour and name in one place. The playfield is a fixed logical
// area the renderer scales to the window, so no rule below depends on the screen size.
// The Aurelia system: one star, eight planets, a home station and an asteroid belt.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { radius: 3400 };
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  turn: 3.4, // radians per second
  thrust: 260, // px per second squared
  drag: 0.06, // velocity lost per second while coasting
  brake: 200,
  maxSpeed: 420,
  fuelBurn: 3.5, // fuel per second of thrust
  scanCost: 0,
  hull: 100,
  fuelTank: 120,
  cargoHold: 12,
  scanRange: 190,
  fireCooldown: 0.28,
  bulletSpeed: 620,
  bulletLife: 1.1,
};

export const FUEL = {
  pricePerUnit: 1, // credits per unit of fuel at the station
  rescueCost: 40, // emergency rescue when stranded
  lowWarn: 25,
};

export const UPGRADES = [
  { id: 'tank', key: '1', name: 'Extended Tanks', desc: '+50 max fuel', cost: 300, apply: (s) => { s.fuelMax += 50; } },
  { id: 'engine', key: '2', name: 'Ion Thrusters', desc: '+35% thrust', cost: 350, apply: (s) => { s.thrustMul += 0.35; } },
  { id: 'hull', key: '3', name: 'Ablative Plating', desc: 'repair 50 hull, +25 max hull', cost: 250, apply: (s) => { s.hullMax += 25; s.hull = Math.min(s.hullMax, s.hull + 50); } },
  { id: 'scanner', key: '4', name: 'Deep Scanner', desc: '+90 scan range', cost: 200, apply: (s) => { s.scanRange += 90; } },
  { id: 'cargo', key: '5', name: 'Cargo Racks', desc: '+8 cargo space', cost: 250, apply: (s) => { s.cargoMax += 8; } },
];

// Planets of the Aurelia system, in orbit order from the star. `rich` planets pay more;
// Veyl, the far one, hides the Elder Signal — the find that completes the expedition.
export const PLANETS = [
  { name: 'Cindral', kind: 'rock', color: '#c96a3b', radius: 46, orbit: 520, resource: 'Ferric Ore', value: 12, amount: 6, speed: 0.050 },
  { name: 'Mirell', kind: 'ocean', color: '#3f8fd2', radius: 58, orbit: 780, resource: 'Brine Ice', value: 10, amount: 7, speed: 0.038 },
  { name: 'Kessho', kind: 'crystal', color: '#8f7fe8', radius: 42, orbit: 1050, resource: 'Shard Crystal', value: 22, amount: 5, speed: 0.030 },
  { name: 'Tharn', kind: 'desert', color: '#d2a24a', radius: 52, orbit: 1330, resource: 'Silicate Sand', value: 14, amount: 6, speed: 0.024 },
  { name: 'Zephyrus', kind: 'gas', color: '#e8b478', radius: 96, orbit: 1680, resource: 'Helium-3', value: 18, amount: 8, speed: 0.018 },
  { name: 'Ostrova', kind: 'ice', color: '#a8d8e8', radius: 48, orbit: 2050, resource: 'Glacier Ice', value: 16, amount: 6, speed: 0.014 },
  { name: 'Nerys', kind: 'jungle', color: '#4fae62', radius: 60, orbit: 2450, resource: 'Bio Spores', value: 26, amount: 5, speed: 0.011 },
  { name: 'Veyl', kind: 'relic', color: '#c05a8f', radius: 54, orbit: 2900, resource: 'Elder Signal', value: 120, amount: 1, speed: 0.008 },
];

export const STATION = { name: 'Harbor Ring', orbit: 380, radius: 34, speed: 0.062 };
export const BELT = { inner: 1480, outer: 1600, count: 30 };
export const DRONE = { radius: 12, speed: 170, hull: 1, salvage: 45, fireRange: 320, fireCooldown: 3.5 };

export const SCORE = { survey: 150, artifact: 600, sellBonus: 0, timePar: 480 };

export const PALETTE = {
  backdrop: '#05060f',
  star: '#ffd9a0',
  panel: 'rgba(8, 12, 26, 0.82)',
  panelEdge: '#2a3a5c',
  text: '#e8eefc',
  muted: '#8fa0c0',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  hull: '#7ee081',
  danger: '#e5534b',
  accent: '#8f7fe8',
  ship: '#dfe8ff',
  flame: '#ffb347',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'aurelia-drift.best';
