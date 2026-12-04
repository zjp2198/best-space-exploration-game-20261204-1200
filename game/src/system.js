// Builds the Aurelia system from a seed: the star, its planets on their orbits, the
// home station, the asteroid belt and the background stars. Pure data — no DOM, no
// drawing — so the same module drives the game, the screenshots and a headless test.

import { BELT, PLANETS, STATION, WORLD } from './config.js';

export function createSystem(random) {
  const star = { x: 0, y: 0, radius: 120 };
  const planets = PLANETS.map((def, index) => {
    const angle = random() * Math.PI * 2;
    return {
      ...def,
      index,
      angle,
      x: Math.cos(angle) * def.orbit,
      y: Math.sin(angle) * def.orbit,
      scanned: false,
      harvested: 0,
      remaining: def.amount,
      surveyed: false,
    };
  });
  const stationAngle = random() * Math.PI * 2;
  const station = {
    ...STATION,
    angle: stationAngle,
    x: Math.cos(stationAngle) * STATION.orbit,
    y: Math.sin(stationAngle) * STATION.orbit,
  };
  const belt = [];
  for (let i = 0; i < BELT.count; i += 1) {
    const angle = random() * Math.PI * 2;
    const orbit = BELT.inner + random() * (BELT.outer - BELT.inner);
    belt.push({
      angle,
      orbit,
      radius: 6 + random() * 14,
      speed: 0.012 + random() * 0.01,
      spin: random() * Math.PI * 2,
      x: Math.cos(angle) * orbit,
      y: Math.sin(angle) * orbit,
    });
  }
  // Background stars: fixed points in a wide field, drawn with parallax.
  const stars = [];
  for (let i = 0; i < 420; i += 1) {
    stars.push({
      x: (random() - 0.5) * WORLD.radius * 3,
      y: (random() - 0.5) * WORLD.radius * 3,
      size: 0.6 + random() * 1.8,
      depth: 0.15 + random() * 0.5,
      twinkle: random() * Math.PI * 2,
    });
  }
  return { star, planets, station, belt, stars };
}

/** Move every orbiting body forward by `dt` seconds. */
export function stepSystem(system, dt) {
  for (const planet of system.planets) {
    planet.angle += planet.speed * dt;
    planet.x = Math.cos(planet.angle) * planet.orbit;
    planet.y = Math.sin(planet.angle) * planet.orbit;
  }
  const station = system.station;
  station.angle += station.speed * dt;
  station.x = Math.cos(station.angle) * station.orbit;
  station.y = Math.sin(station.angle) * station.orbit;
  for (const rock of system.belt) {
    rock.angle += rock.speed * dt;
    rock.x = Math.cos(rock.angle) * rock.orbit;
    rock.y = Math.sin(rock.angle) * rock.orbit;
    rock.spin += dt * 0.2;
  }
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest planet within `range` of a point, or null. */
export function nearestPlanet(system, x, y, range) {
  let best = null;
  let bestD = range;
  for (const planet of system.planets) {
    const d = distance(x, y, planet.x, planet.y) - planet.radius;
    if (d < bestD) {
      bestD = d;
      best = planet;
    }
  }
  return best;
}
