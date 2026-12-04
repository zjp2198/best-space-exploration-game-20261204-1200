// The survey ship: position, heading, velocity, fuel, hull and cargo, and the one
// physics step that moves it. Thrust burns fuel and builds real drift — stopping takes
// as much planning as going — and the brake is the pilot's best friend.

import { SHIP } from './config.js';

export function createShip() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: SHIP.fuelTank,
    fuelMax: SHIP.fuelTank,
    hull: SHIP.hull,
    hullMax: SHIP.hull,
    cargo: 0,
    cargoMax: SHIP.cargoHold,
    thrustMul: 1,
    scanRange: SHIP.scanRange,
    thrusting: false,
    braking: false,
    invulnerable: 0,
    fireCooldown: 0,
    upgrades: [],
  };
}

/**
 * Advance the ship one step. `control` is { turn: -1|0|1, thrust: boolean,
 * brake: boolean }. Returns the fuel burned this step.
 */
export function stepShip(ship, control, dt) {
  ship.angle += control.turn * SHIP.turn * dt;
  let burned = 0;
  ship.thrusting = false;
  ship.braking = false;
  if (control.thrust && ship.fuel > 0) {
    const accel = SHIP.thrust * ship.thrustMul;
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    burned = SHIP.fuelBurn * dt;
    ship.thrusting = true;
  }
  if (control.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
    ship.braking = true;
  }
  // Gentle drag keeps a runaway ship recoverable; a hard cap keeps speeds sane.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The system's edge pushes back: the void beyond the last orbit is not surveyed.
  const dist = Math.hypot(ship.x, ship.y);
  if (dist > 3300) {
    ship.x = (ship.x / dist) * 3300;
    ship.y = (ship.y / dist) * 3300;
    ship.vx *= -0.3;
    ship.vy *= -0.3;
  }
  if (ship.invulnerable > 0) ship.invulnerable -= dt;
  if (ship.fireCooldown > 0) ship.fireCooldown -= dt;
  return burned;
}
