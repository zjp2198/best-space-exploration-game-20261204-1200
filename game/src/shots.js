// The screenshot scenes behind ?shot=start|play|survey|end. Each one plays the real
// rules forward from a fresh world, steered by an autopilot that flies the same
// expedition a player flies — scan, harvest, sell, refuel, upgrade, fight off pirates
// — so every frame is what a real game looks like and the same seed always gives the
// same frame. The autopilot is also the headless proof the mission can be won.

import { STATION, STEP } from './config.js';
import { stepWorld, EVENT_SCAN } from './world.js';
import { SCREEN_COMPLETE, SCREEN_DOCKED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { distance } from './system.js';

const START_SECONDS = 5;

/**
 * Steer toward a point with a velocity-error controller: the ship wants the
 * velocity that carries it at the target (the target's own velocity, plus an
 * approach speed that shrinks to zero as it arrives), and thrusts along the
 * difference between that and its real velocity. Steering by position alone
 * lets old momentum drag the ship sideways — into Aurelia — while the nose
 * points the right way; steering by velocity kills the sideways drift first.
 * `cap` bounds the approach speed; (tvx, tvy) is the target's own velocity.
 */
function steer(world, tx, ty, cap, tvx, tvy) {
  const ship = world.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const wantSpeed = Math.min(cap ?? 300, dist * 0.45);
  const dvx = (dx / (dist || 1)) * wantSpeed + (tvx ?? 0) - ship.vx;
  const dvy = (dy / (dist || 1)) * wantSpeed + (tvy ?? 0) - ship.vy;
  const dMag = Math.hypot(dvx, dvy);
  const want = Math.atan2(dvy, dvx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.abs(diff) < 0.1 ? 0 : diff > 0 ? 1 : -1;
  const speed = Math.hypot(ship.vx, ship.vy);
  return {
    turn,
    thrust: dMag > 15 && Math.abs(diff) < 0.9,
    brake: dist < 130 && speed > 70,
    dist,
  };
}

/** A body's orbital velocity: tangential, speed = orbit * angular speed. */
function orbitVelocity(body) {
  const speed = body.orbit * body.speed;
  return { x: -Math.sin(body.angle) * speed, y: Math.cos(body.angle) * speed };
}

/**
 * A waypoint for a long leg: if the straight line from the ship to the target
 * passes within the keep-out circle around Aurelia (radius 260, outside the
 * 190 scorching halo but inside Harbor Ring's 380 orbit, so the station itself
 * never triggers a detour), aim at the tangent point of that circle on the side
 * nearer the target. The tangent point slides smoothly along the circle as the
 * ship moves, so the ship rounds the star instead of cutting through it.
 */
function waypointFor(world, tx, ty) {
  const ship = world.ship;
  const R = 260;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const len = Math.hypot(dx, dy) || 1;
  const t = Math.max(0, Math.min(1, -(ship.x * dx + ship.y * dy) / (len * len)));
  const cx = ship.x + dx * t;
  const cy = ship.y + dy * t;
  if (Math.hypot(cx, cy) >= R) return { x: tx, y: ty };
  const d = Math.hypot(ship.x, ship.y);
  if (d <= R) return { x: ship.x * 1.6, y: ship.y * 1.6 }; // inside: fly out radially
  const a = Math.atan2(ship.y, ship.x);
  const theta = Math.acos(R / d);
  const t1 = { x: R * Math.cos(a + theta), y: R * Math.sin(a + theta) };
  const t2 = { x: R * Math.cos(a - theta), y: R * Math.sin(a - theta) };
  const d1 = Math.hypot(t1.x - tx, t1.y - ty);
  const d2 = Math.hypot(t2.x - tx, t2.y - ty);
  return d1 < d2 ? t1 : t2;
}

/**
 * Where the station will be when the ship gets there: Harbor Ring crawls along
 * its orbit, and aiming at where it is now means chasing it forever. The ship
 * closes at roughly 260 px/s, so lead the station by that long.
 */
function stationAim(station, homeD) {
  const speed = STATION.orbit * STATION.speed;
  const eta = homeD / 260;
  return {
    x: station.x - Math.sin(station.angle) * speed * eta,
    y: station.y + Math.cos(station.angle) * speed * eta,
  };
}

/** The nearest pirate drone, or null. */
function nearestDrone(world) {
  let best = null;
  let bestD = 460;
  for (const drone of world.drones) {
    const d = distance(world.ship.x, world.ship.y, drone.x, drone.y);
    if (d < bestD) {
      bestD = d;
      best = drone;
    }
  }
  return best;
}

/**
 * One autopilot decision: the full expedition loop. Fly to the nearest unscanned
 * world, scan it, harvest it, and when the hold is full (or the fuel runs low) fly
 * home, sell, refuel, upgrade and go out again. Pirates get shot on sight.
 */
export function autopilot(world) {
  const ship = world.ship;
  const system = world.system;
  const c = {
    turn: 0, thrust: false, brake: false, scan: false, harvest: false,
    fire: false, dock: false, rescue: false, upgrade: null, confirm: false,
  };
  if (world.phase === 'docked') {
    // Fill the tank when the station will still sell (cash or tab). If the tab
    // is maxed out and the tank is short, undock anyway with what it holds —
    // waiting for fuel that will never come strands the expedition at home.
    const needFuel = ship.fuel < ship.fuelMax - 1;
    const canRefuel = world.credits > 0 || world.debt < 60;
    if (needFuel && canRefuel) {
      c.rescue = true; // docked: R refuels (on credit if broke)
      return c;
    }
    if (world.credits >= 300 && !ship.upgrades.includes('tank')) {
      c.upgrade = '1';
      return c;
    }
    if (world.credits >= 350 && !ship.upgrades.includes('engine')) {
      c.upgrade = '2';
      return c;
    }
    c.dock = true; // undock
    return c;
  }
  if (world.phase !== 'play') return c;
  if (ship.fuel <= 0) {
    c.rescue = true;
    return c;
  }

  // Hard safety rule, above everything else: never linger near Aurelia.
  // Fly radially outward until well clear of the scorching halo.
  const starD = distance(ship.x, ship.y, 0, 0);
  if (starD < 300) {
    const s = steer(world, ship.x * 2, ship.y * 2);
    c.turn = s.turn;
    c.thrust = s.thrust;
    c.brake = false;
    return c;
  }

  // Fuel is the leash: head home when the tank cannot cover the return leg
  // (about a second of thrust per 43 px home, plus reserve). This runs before
  // any fight — a drone battle is never worth stranding over.
  const station = system.station;
  const homeD = distance(ship.x, ship.y, station.x, station.y);
  const allSurveyed = world.surveyedCount >= 8;
  // Never let the tank fall near empty away from home: 45 is the hard floor,
  // and the distance term covers the return leg from the far worlds.
  if (ship.fuel < Math.max(45, homeD / 43 + 22) || ship.cargo >= ship.cargoMax - 2 || allSurveyed) {
    const aim = stationAim(station, homeD);
    const wp = waypointFor(world, aim.x, aim.y);
    // Come in slow near the station: a 400 px/s flyby cannot dock.
    const sv = orbitVelocity(station);
    const s = steer(world, wp.x, wp.y, homeD < 600 ? 150 : 300, sv.x, sv.y);
    c.turn = s.turn;
    c.thrust = s.thrust;
    c.brake = s.brake;
    if (homeD < station.radius + 105) c.dock = true;
    return c;
  }

  // Pirates next: stop, track the closest one and shoot it down. A moving
  // ship's own velocity bends its shots, so the pilot brakes to a halt and lets
  // the turn rate do the aiming; one hit kills a drone.
  const drone = nearestDrone(world);
  if (drone) {
    const speed = Math.hypot(ship.vx, ship.vy);
    const dist = distance(ship.x, ship.y, drone.x, drone.y);
    const lead = dist / 620;
    const aim = Math.atan2(drone.y + drone.vy * lead - ship.y, drone.x + drone.vx * lead - ship.x);
    let diff = aim - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    c.turn = Math.abs(diff) < 0.08 ? 0 : diff > 0 ? 1 : -1;
    c.brake = speed > 40;
    c.thrust = false;
    if (Math.abs(diff) < 0.07) c.fire = true;
    return c;
  }

  // Find work: finish the world under the nose first (the one just surveyed),
  // else the nearest unscanned world, else the nearest world with ore left.
  let target = null;
  let bestD = Infinity;
  for (const planet of system.planets) {
    if (!planet.scanned || planet.remaining <= 0) continue;
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    if (d < 700 && d < bestD) {
      bestD = d;
      target = planet;
    }
  }
  if (!target) {
    bestD = Infinity;
    for (const planet of system.planets) {
      if (planet.scanned) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < bestD) {
        bestD = d;
        target = planet;
      }
    }
  }
  if (!target) {
    bestD = Infinity;
    for (const planet of system.planets) {
      if (planet.remaining <= 0) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < bestD) {
        bestD = d;
        target = planet;
      }
    }
  }
  if (!target) {
    const aim = stationAim(system.station, distance(ship.x, ship.y, system.station.x, system.station.y));
    const wp = waypointFor(world, aim.x, aim.y);
    const sv0 = orbitVelocity(system.station);
    const s = steer(world, wp.x, wp.y, 300, sv0.x, sv0.y);
    c.turn = s.turn;
    c.thrust = s.thrust;
    c.brake = s.brake;
    if (distance(ship.x, ship.y, system.station.x, system.station.y) < system.station.radius + 105) c.dock = true;
    return c;
  }

  const surfaceD = distance(ship.x, ship.y, target.x, target.y) - target.radius;
  if (!target.scanned) {
    if (surfaceD < ship.scanRange - 20) {
      // Track the moving world while the scan runs — it drifts, and the scan
      // resets if the ship falls out of range.
      const pv = orbitVelocity(target);
      const s = steer(world, target.x, target.y, 300, pv.x, pv.y);
      c.turn = s.turn;
      c.thrust = s.thrust;
      c.brake = s.brake;
      c.scan = true;
      return c;
    }
    const wp = waypointFor(world, target.x, target.y);
    const pv2 = orbitVelocity(target);
    const s = steer(world, wp.x, wp.y, 300, pv2.x, pv2.y);
    c.turn = s.turn;
    c.thrust = s.thrust;
    c.brake = s.brake;
    return c;
  }
  // Scanned: close in, track the world and harvest.
  if (surfaceD < 55) {
    const pv3 = orbitVelocity(target);
    const s = steer(world, target.x, target.y, 300, pv3.x, pv3.y);
    c.turn = s.turn;
    c.thrust = s.thrust;
    c.brake = s.brake;
    c.harvest = true;
    return c;
  }
  const pv4 = orbitVelocity(target);
  const s = steer(world, target.x, target.y, 300, pv4.x, pv4.y);
  c.turn = s.turn;
  c.thrust = s.thrust;
  c.brake = s.brake;
  return c;
}

/** Run the autopilot for up to `maxSeconds` (or until `stop` says so). Returns events. */
function runAutopilot(world, maxSeconds, stop) {
  let events = 0;
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const c = autopilot(world);
    events = stepWorld(world, STEP, c);
    if (stop && stop(world, events)) break;
    if (world.phase === 'over' || world.phase === 'complete') break;
  }
  return events;
}

function screenFor(world) {
  if (world.phase === 'complete') return SCREEN_COMPLETE;
  if (world.phase === 'over') return SCREEN_OVER;
  if (world.phase === 'docked') return SCREEN_DOCKED;
  return SCREEN_PLAY;
}

/**
 * Set `world` to the named scene (start, play, survey or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'survey' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) stepWorld(world, STEP, { turn: 0, thrust: false, brake: false, scan: false, harvest: false, fire: false, dock: false, rescue: false, upgrade: null, confirm: false });
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.phase = 'play';
  if (name === 'play') {
    runAutopilot(world, 90, (w) => w.surveyedCount >= 1 && w.time > 25);
    return { screen: screenFor(world), best: 0 };
  }
  if (name === 'survey') {
    runAutopilot(world, 240, (w, events) => (events & EVENT_SCAN) !== 0);
    return { screen: screenFor(world), best: 0 };
  }
  // end: play the whole expedition until it is won, lost, or the clock runs out.
  runAutopilot(world, 1500, null);
  return { screen: screenFor(world), best: world.finalScore };
}
