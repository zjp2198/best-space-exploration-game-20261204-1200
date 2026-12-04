// The expedition itself: what the ship can do, what it costs, and how the run ends.
// One fixed step moves the system, the ship, the drones and the bullets, and answers
// with event flags the loop turns into sounds and announcements. No DOM in here.

import { DRONE, FUEL, SCORE, SHIP, UPGRADES } from './config.js';
import { createShip, stepShip } from './ship.js';
import { createSystem, distance, nearestPlanet, stepSystem } from './system.js';

export const EVENT_SCAN = 1;
export const EVENT_HARVEST = 2;
export const EVENT_SOLD = 4;
export const EVENT_HIT = 8;
export const EVENT_DRONE_DOWN = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_LOG = 128;
export const EVENT_UPGRADE = 256;
export const EVENT_RESCUE = 512;

const HARVEST_SECONDS = 0.45;
const SCAN_SECONDS = 1.5;
const DOCK_RANGE = 110;
const STRANDED_SECONDS = 10;

export function createWorld(random) {
  const world = {
    random,
    system: null,
    ship: null,
    phase: 'title', // title | play | docked | over | complete
    credits: 0,
    time: 0,
    log: [],
    bullets: [],
    enemyBullets: [],
    drones: [],
    droneTimer: 26,
    scanTarget: null,
    scanProgress: 0,
    harvestTarget: null,
    harvestProgress: 0,
    banner: null,
    strandedTimer: 0,
    overReason: '',
    finalScore: 0,
    surveyedCount: 0,
    artifactFound: false,
    cargoValue: 0,
    earned: 0,
    debt: 0,
  };
  world.reset = () => resetWorld(world);
  resetWorld(world);
  return world;
}

export function resetWorld(world) {
  world.system = createSystem(world.random);
  world.ship = createShip();
  // The ship starts moored at Harbor Ring.
  const station = world.system.station;
  world.ship.x = station.x + 70;
  world.ship.y = station.y + 40;
  world.ship.angle = Math.atan2(station.y - world.ship.y, station.x - world.ship.x);
  world.phase = 'title';
  world.credits = 0;
  world.time = 0;
  world.log = [];
  world.bullets = [];
  world.enemyBullets = [];
  world.drones = [];
  world.droneTimer = 26;
  world.scanTarget = null;
  world.scanProgress = 0;
  world.harvestTarget = null;
  world.harvestProgress = 0;
  world.banner = null;
  world.strandedTimer = 0;
  world.overReason = '';
  world.finalScore = 0;
  world.surveyedCount = 0;
  world.artifactFound = false;
  world.cargoValue = 0;
  world.earned = 0;
  world.debt = 0;
  addLog(world, 'Expedition launched from Harbor Ring. Survey all 8 worlds.');
}

export function addLog(world, text) {
  world.log.push({ time: world.time, text });
  if (world.log.length > 40) world.log.shift();
}

export function setBanner(world, text, sub) {
  world.banner = { text, sub: sub ?? '', until: world.time + 3.2 };
}

export function liveScore(world) {
  return world.credits + world.surveyedCount * SCORE.survey + (world.artifactFound ? SCORE.artifact : 0);
}

function surveyPlanet(world, planet) {
  planet.scanned = true;
  world.surveyedCount += 1;
  const artifact = planet.name === 'Veyl';
  if (artifact) {
    world.artifactFound = true;
    addLog(world, `ELDER SIGNAL found on Veyl — an alien beacon, older than the system. Return home.`);
    setBanner(world, 'ELDER SIGNAL FOUND', 'Veyl hides a beacon older than the Aurelia system. Bring it home.');
  } else {
    addLog(world, `Surveyed ${planet.name}: ${planet.resource} worth ${planet.value}cr a unit.`);
    setBanner(world, `${planet.name.toUpperCase()} SURVEYED`, `${planet.resource} · ${planet.value}cr per unit · ${planet.remaining} units`);
  }
}

function dockShip(world) {
  const ship = world.ship;
  world.phase = 'docked';
  ship.vx = 0;
  ship.vy = 0;
  let events = 0;
  // Harbor Ring's crews patch the hull a little on every docking, free.
  if (ship.hull < ship.hullMax) {
    const patched = Math.min(15, ship.hullMax - ship.hull);
    ship.hull += patched;
    addLog(world, `Harbor Ring patched ${patched} hull.`);
  }
  if (ship.cargo > 0) {
    let paid = world.cargoValue;
    if (world.debt > 0) {
      const repaid = Math.min(world.debt, paid);
      world.debt -= repaid;
      paid -= repaid;
      addLog(world, `Harbor Ring kept ${repaid}cr against your fuel tab.`);
    }
    world.credits += paid;
    world.earned += world.cargoValue;
    addLog(world, `Sold ${ship.cargo} units of cargo for ${world.cargoValue}cr at Harbor Ring.`);
    ship.cargo = 0;
    world.cargoValue = 0;
    events |= EVENT_SOLD;
  }
  if (world.surveyedCount >= 8 && world.artifactFound) {
    const timeBonus = Math.max(0, Math.round((SCORE.timePar - world.time) * 2));
    world.finalScore = liveScore(world) + timeBonus;
    world.phase = 'complete';
    addLog(world, `Expedition complete. Time bonus +${timeBonus}. Final score ${world.finalScore}.`);
    return events | EVENT_WIN;
  }
  addLog(world, 'Docked at Harbor Ring. R refuels, 1-5 buys upgrades, E undocks.');
  return events;
}

function buyUpgrade(world, key) {
  const def = UPGRADES.find((u) => u.key === key);
  if (!def) return 0;
  const ship = world.ship;
  if (ship.upgrades.includes(def.id)) return 0;
  if (world.credits < def.cost) {
    addLog(world, `Cannot afford ${def.name} (${def.cost}cr).`);
    return EVENT_LOG;
  }
  world.credits -= def.cost;
  def.apply(ship);
  ship.upgrades.push(def.id);
  addLog(world, `Installed ${def.name} for ${def.cost}cr. ${def.desc}.`);
  return EVENT_UPGRADE | EVENT_LOG;
}

function refuel(world) {
  const ship = world.ship;
  const missing = Math.round(ship.fuelMax - ship.fuel);
  if (missing <= 0) return 0;
  // Pay what you can; Harbor Ring fronts up to 30 fuel on credit (repaid from
  // your next sale, at most 60 owed) so a broke pilot is never stranded at home.
  const affordable = Math.min(world.credits, missing * FUEL.pricePerUnit);
  const bought = Math.floor(affordable / FUEL.pricePerUnit);
  const front = Math.min(missing - bought, 30, Math.max(0, 60 - world.debt));
  if (bought <= 0 && front <= 0) {
    addLog(world, 'Not enough credits to refuel, and the fuel tab is full.');
    return EVENT_LOG;
  }
  world.credits -= bought * FUEL.pricePerUnit;
  world.debt += front;
  ship.fuel += bought + front;
  addLog(world, front > 0
    ? `Refuelled ${bought + front} units (${front} on credit — Harbor Ring collects on your next sale).`
    : `Refuelled ${bought} units for ${bought * FUEL.pricePerUnit}cr.`);
  return EVENT_LOG;
}

function rescue(world) {
  const ship = world.ship;
  if (world.credits < FUEL.rescueCost) return 0;
  world.credits -= FUEL.rescueCost;
  const station = world.system.station;
  ship.x = station.x + 70;
  ship.y = station.y + 40;
  ship.vx = 0;
  ship.vy = 0;
  ship.fuel = Math.max(ship.fuel, 40);
  world.strandedTimer = 0;
  addLog(world, `Rescue tug hauled you to Harbor Ring (-${FUEL.rescueCost}cr).`);
  return EVENT_RESCUE | EVENT_LOG;
}

function spawnDrone(world) {
  const ship = world.ship;
  const angle = world.random() * Math.PI * 2;
  const dist = 700 + world.random() * 300;
  world.drones.push({
    x: ship.x + Math.cos(angle) * dist,
    y: ship.y + Math.sin(angle) * dist,
    vx: 0,
    vy: 0,
    hull: DRONE.hull,
    fireCooldown: 1 + world.random(),
    angle: 0,
  });
  addLog(world, 'Pirate drone on scope — it wants your cargo. SPACE fires back.');
}

/**
 * One fixed step. `c` is the pilot's controls:
 * { turn, thrust, brake, scan, harvest, fire, dock, rescue, upgrade, confirm }.
 * Returns event flags.
 */
export function stepWorld(world, dt, c) {
  if (world.phase === 'title') {
    stepSystem(world.system, dt);
    return 0;
  }
  if (world.phase === 'over' || world.phase === 'complete') {
    stepSystem(world.system, dt);
    return 0;
  }
  let events = 0;
  const ship = world.ship;
  const system = world.system;
  world.time += dt;
  stepSystem(system, dt);

  if (world.phase === 'docked') {
    if (c.dock) {
      world.phase = 'play';
      addLog(world, 'Undocked. Fly safe.');
      return EVENT_LOG;
    }
    if (c.rescue) events |= refuel(world);
    if (c.upgrade) events |= buyUpgrade(world, c.upgrade);
    return events;
  }

  // --- flight ---
  stepShip(ship, c, dt);

  // Stranded: no fuel, barely moving, rescue is the only way out.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (ship.fuel <= 0 && speed < 30) {
    world.strandedTimer += dt;
    if (world.strandedTimer > STRANDED_SECONDS) {
      world.phase = 'over';
      world.overReason = 'stranded';
      world.finalScore = liveScore(world);
      addLog(world, 'Out of fuel, adrift in the dark. The expedition ends here.');
      return EVENT_OVER;
    }
  } else {
    world.strandedTimer = 0;
  }
  if (c.rescue && ship.fuel <= 0) events |= rescue(world);
  if (world.phase !== 'play') return events;

  // --- station ---
  const stationD = distance(ship.x, ship.y, system.station.x, system.station.y);
  if (c.dock && stationD < system.station.radius + DOCK_RANGE) {
    return events | dockShip(world);
  }

  // --- planets: scan and harvest ---
  const near = nearestPlanet(system, ship.x, ship.y, ship.scanRange);
  if (near && !near.scanned && c.scan) {
    if (world.scanTarget !== near) {
      world.scanTarget = near;
      world.scanProgress = 0;
    }
    world.scanProgress += dt / SCAN_SECONDS;
    if (world.scanProgress >= 1) {
      surveyPlanet(world, near);
      world.scanTarget = null;
      world.scanProgress = 0;
      events |= EVENT_SCAN;
    }
  } else if (!c.scan) {
    world.scanTarget = null;
    world.scanProgress = 0;
  }
  const close = nearestPlanet(system, ship.x, ship.y, 70);
  if (close && close.scanned && close.remaining > 0 && ship.cargo < ship.cargoMax && c.harvest) {
    if (world.harvestTarget !== close) {
      world.harvestTarget = close;
      world.harvestProgress = 0;
    }
    world.harvestProgress += dt / HARVEST_SECONDS;
    if (world.harvestProgress >= 1) {
      world.harvestProgress = 0;
      close.harvested += 1;
      close.remaining -= 1;
      ship.cargo += 1;
      world.cargoValue += close.value;
      events |= EVENT_HARVEST;
      if (close.remaining === 0) addLog(world, `${close.name} is mined out.`);
    }
  } else if (!c.harvest) {
    world.harvestTarget = null;
    world.harvestProgress = 0;
  }

  // --- asteroids: a hit costs hull and throws the ship ---
  if (ship.invulnerable <= 0) {
    for (const rock of system.belt) {
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius) {
        ship.hull -= 6;
        ship.invulnerable = 1;
        const push = Math.atan2(ship.y - rock.y, ship.x - rock.x);
        ship.vx += Math.cos(push) * 180;
        ship.vy += Math.sin(push) * 180;
        addLog(world, `Asteroid strike! Hull ${Math.max(0, Math.round(ship.hull))}.`);
        events |= EVENT_HIT;
        break;
      }
    }
  }

  // --- pirates: they come once the expedition is worth robbing ---
  if (world.surveyedCount >= 2 || world.earned >= 150) {
    world.droneTimer -= dt;
    if (world.droneTimer <= 0 && world.drones.length < 2) {
      spawnDrone(world);
      world.droneTimer = 40 + world.random() * 20;
      events |= EVENT_LOG;
    }
  }
  for (let i = world.drones.length - 1; i >= 0; i -= 1) {
    const drone = world.drones[i];
    const d = distance(drone.x, drone.y, ship.x, ship.y);
    const angle = Math.atan2(ship.y - drone.y, ship.x - drone.x);
    drone.angle = angle;
    if (d > 300) {
      // Closing in to firing range.
      drone.vx += Math.cos(angle) * DRONE.speed * dt * 2;
      drone.vy += Math.sin(angle) * DRONE.speed * dt * 2;
    } else if (d < 220) {
      // A pirate holds its range and shoots; it does not suicide-ram.
      drone.vx -= Math.cos(angle) * DRONE.speed * dt * 1.4;
      drone.vy -= Math.sin(angle) * DRONE.speed * dt * 1.4;
    } else {
      drone.vx *= 1 - 0.5 * dt;
      drone.vy *= 1 - 0.5 * dt;
    }
    const ds = Math.hypot(drone.vx, drone.vy);
    if (ds > DRONE.speed) {
      drone.vx = (drone.vx / ds) * DRONE.speed;
      drone.vy = (drone.vy / ds) * DRONE.speed;
    }
    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    drone.fireCooldown -= dt;
    if (d < DRONE.fireRange && drone.fireCooldown <= 0) {
      drone.fireCooldown = DRONE.fireCooldown;
      world.enemyBullets.push({
        x: drone.x, y: drone.y,
        vx: Math.cos(angle) * 320, vy: Math.sin(angle) * 320,
        life: 1.6,
      });
    }
    if (d < DRONE.radius + SHIP.radius && ship.invulnerable <= 0) {
      ship.hull -= 6;
      ship.invulnerable = 0.8;
      // The ram throws the drone clear, so it cannot chain-ram every frame.
      const away = Math.atan2(drone.y - ship.y, drone.x - ship.x);
      drone.vx = Math.cos(away) * 260;
      drone.vy = Math.sin(away) * 260;
      addLog(world, `Drone rammed you! Hull ${Math.max(0, Math.round(ship.hull))}.`);
      events |= EVENT_HIT;
    }
  }

  // --- fire ---
  if (c.fire && ship.fireCooldown <= 0) {
    ship.fireCooldown = SHIP.fireCooldown;
    world.bullets.push({
      x: ship.x + Math.cos(ship.angle) * 20,
      y: ship.y + Math.sin(ship.angle) * 20,
      vx: Math.cos(ship.angle) * SHIP.bulletSpeed + ship.vx,
      vy: Math.sin(ship.angle) * SHIP.bulletSpeed + ship.vy,
      life: SHIP.bulletLife,
    });
  }
  for (let i = world.bullets.length - 1; i >= 0; i -= 1) {
    const b = world.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let dead = b.life <= 0;
    if (!dead) {
      for (let j = world.drones.length - 1; j >= 0; j -= 1) {
        const drone = world.drones[j];
        if (distance(b.x, b.y, drone.x, drone.y) < DRONE.radius + 4) {
          drone.hull -= 1;
          dead = true;
          if (drone.hull <= 0) {
            world.drones.splice(j, 1);
            world.credits += DRONE.salvage;
            world.earned += DRONE.salvage;
            addLog(world, `Drone destroyed — salvaged ${DRONE.salvage}cr.`);
            events |= EVENT_DRONE_DOWN;
          }
          break;
        }
      }
    }
    if (dead) world.bullets.splice(i, 1);
  }
  for (let i = world.enemyBullets.length - 1; i >= 0; i -= 1) {
    const b = world.enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let dead = b.life <= 0;
    if (!dead && ship.invulnerable <= 0 && distance(b.x, b.y, ship.x, ship.y) < SHIP.radius) {
      ship.hull -= 3;
      ship.invulnerable = 0.8;
      addLog(world, `Drone fire hit! Hull ${Math.max(0, Math.round(ship.hull))}.`);
      events |= EVENT_HIT;
      dead = true;
    }
    if (dead) world.enemyBullets.splice(i, 1);
  }

  // --- star heat: flying too close to Aurelia scorches the hull ---
  const starD = distance(ship.x, ship.y, 0, 0);
  if (starD < 190 && ship.invulnerable <= 0) {
    ship.hull -= 10 * dt;
    if (world.random() < dt * 2) addLog(world, 'Too close to Aurelia — the hull is scorching!');
    events |= EVENT_HIT;
  }

  // --- destroyed ---
  if (ship.hull <= 0) {
    ship.hull = 0;
    world.phase = 'over';
    world.overReason = 'destroyed';
    world.finalScore = liveScore(world);
    addLog(world, 'The survey ship broke apart. The expedition ends here.');
    return events | EVENT_OVER;
  }

  if (world.banner && world.time > world.banner.until) world.banner = null;
  return events;
}
