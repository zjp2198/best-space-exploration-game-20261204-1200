// Everything the eye sees: the starfield, the Aurelia system, the ship, the HUD with
// its resource figures, the discovery log, the minimap and every screen. All drawing
// is canvas 2D with procedural art — no image files — so the game loads nothing.

import { DRONE, FONT, PALETTE, SHIP, UPGRADES, VIEW } from './config.js';
import { distance } from './system.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_DOCKED = 'docked';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

function fmtTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = Math.round(VIEW.width * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.round(VIEW.height * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${Math.round(VIEW.width * scale)}px`;
    canvas.style.height = `${Math.round(VIEW.height * scale)}px`;
  }
  fit();
  window.addEventListener('resize', fit);

  function scale() {
    return canvas.width / VIEW.width;
  }

  function bar(x, y, w, h, frac, color, label, text) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#1a2236';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y - 9);
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w, y - 9);
  }

  function drawStars(system, camX, camY, time) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const star of system.stars) {
      const x = ((star.x - camX * star.depth) % 2600 + 2600) % 2600 - 660;
      const y = ((star.y - camY * star.depth) % 1600 + 1600) % 1600 - 440;
      if (x < -4 || x > VIEW.width + 4 || y < -4 || y > VIEW.height + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + star.twinkle);
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#cdd8ff';
      ctx.fillRect(x, y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawStarBody(system, camX, camY) {
    const x = -camX;
    const y = -camY;
    const glow = ctx.createRadialGradient(x, y, 20, x, y, 260);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    glow.addColorStop(0.5, 'rgba(255, 140, 60, 0.18)');
    glow.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 260, y - 260, 520, 520);
    ctx.fillStyle = '#ffcf7d';
    ctx.beginPath();
    ctx.arc(x, y, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9b8';
    ctx.beginPath();
    ctx.arc(x - 18, y - 14, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('AURELIA', x, y + 146);
  }

  function drawPlanet(planet, camX, camY, time) {
    const x = planet.x - camX;
    const y = planet.y - camY;
    const r = planet.radius;
    // Orbit ring.
    ctx.strokeStyle = 'rgba(140, 160, 200, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(-camX, -camY, planet.orbit, 0, Math.PI * 2);
    ctx.stroke();
    // Body.
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, planet.color);
    g.addColorStop(1, '#0a0d18');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // Kind-specific surface marks.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    if (planet.kind === 'gas') {
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.ellipse(x, y + i * r * 0.32, r * 0.96, r * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (planet.kind === 'ocean') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.3, y - r * 0.2, r * 0.4, r * 0.16, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + r * 0.35, y + r * 0.3, r * 0.3, r * 0.12, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (planet.kind === 'crystal' || planet.kind === 'relic') {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.6;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3);
        ctx.lineTo(x + Math.cos(a + 0.5) * r * 0.75, y + Math.sin(a + 0.5) * r * 0.75);
        ctx.lineTo(x + Math.cos(a + 1) * r * 0.3, y + Math.sin(a + 1) * r * 0.3);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(x + r * 0.3, y + r * 0.25, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.3, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    // Surveyed marker.
    if (planet.scanned) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('✓', x, y - r - 14);
    }
    // Name label.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(planet.name, x, y + r + 18);
    if (!planet.scanned) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `11px ${FONT}`;
      ctx.fillText('unscanned', x, y + r + 33);
    } else {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `11px ${FONT}`;
      ctx.fillText(`${planet.resource} · ${planet.remaining} left`, x, y + r + 33);
    }
    // Scan progress ring.
    if (planet.scanActive) {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, r + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * planet.scanProgress);
      ctx.stroke();
    }
  }

  function drawStation(station, camX, camY, time) {
    const x = station.x - camX;
    const y = station.y - camY;
    ctx.strokeStyle = '#9fb4dd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.4);
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#c7d4f2';
      ctx.fillRect(-2, -station.radius, 4, station.radius * 2);
    }
    ctx.restore();
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('HARBOR RING', x, y + station.radius + 18);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText('dock · refuel · upgrades', x, y + station.radius + 33);
  }

  function drawShip(ship, camX, camY) {
    const x = ship.x - camX;
    const y = ship.y - camY;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 14 + Math.random() * 10;
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.moveTo(-12, 6);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-12, -6);
      ctx.closePath();
      ctx.fill();
    }
    // A long dart hull with swept wings: one silhouette, readable at a glance.
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-10, -7);
    ctx.lineTo(-16, -16);
    ctx.lineTo(-10, -5);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-10, 5);
    ctx.lineTo(-16, 16);
    ctx.lineTo(-10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a4a7f';
    ctx.beginPath();
    ctx.arc(6, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 12) % 2 === 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, SHIP.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawHud(world, screen) {
    const ship = world.ship;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, VIEW.width, 64);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(VIEW.width, 64);
    ctx.stroke();
    bar(16, 26, 170, 12, ship.fuel / ship.fuelMax, ship.fuel < 25 ? PALETTE.danger : PALETTE.fuel, 'FUEL', `${Math.round(ship.fuel)} / ${Math.round(ship.fuelMax)}`);
    bar(206, 26, 170, 12, ship.hull / ship.hullMax, ship.hull < 30 ? PALETTE.danger : PALETTE.hull, 'HULL', `${Math.round(ship.hull)} / ${Math.round(ship.hullMax)}`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⛁ ${world.credits}cr`, 400, 22);
    ctx.fillText(`▣ Cargo ${ship.cargo}/${ship.cargoMax}`, 520, 22);
    ctx.fillText(`★ Score ${liveScoreText(world)}`, 660, 22);
    ctx.fillText(`◉ Survey ${world.surveyedCount}/8`, 800, 22);
    ctx.fillText(`◷ ${fmtTime(world.time)}`, 940, 22);
    if (world.artifactFound) {
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText('◆ ELDER SIGNAL', 1050, 22);
    }
    if (screen === SCREEN_PLAY && ship.fuel < 25) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('LOW FUEL — return to Harbor Ring or press R for rescue (50cr)', VIEW.width / 2, 52);
    }
  }

  function liveScoreText(world) {
    return String(world.credits + world.surveyedCount * 150 + (world.artifactFound ? 600 : 0));
  }

  function drawLog(world) {
    const entries = world.log.slice(-6);
    if (entries.length === 0) return;
    ctx.font = `13px ${FONT}`;
    ctx.textBaseline = 'middle';
    let y = VIEW.height - 16 - (entries.length - 1) * 20;
    ctx.textAlign = 'left';
    for (const entry of entries) {
      const text = `[${fmtTime(entry.time)}] ${entry.text}`;
      const w = ctx.measureText(text).width + 16;
      ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
      ctx.fillRect(12, y - 10, Math.min(w, VIEW.width - 24), 20);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(text, 20, y);
      y += 20;
    }
  }

  function drawMinimap(world) {
    const size = 150;
    const x0 = VIEW.width - size - 14;
    const y0 = 78;
    const k = size / (2 * 3400);
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x0, y0, size, size);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x0, y0, size, size);
    ctx.fillStyle = '#ffcf7d';
    ctx.beginPath();
    ctx.arc(x0 + size / 2, y0 + size / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    for (const planet of world.system.planets) {
      ctx.fillStyle = planet.scanned ? PALETTE.gold : planet.color;
      ctx.beginPath();
      ctx.arc(x0 + size / 2 + planet.x * k, y0 + size / 2 + planet.y * k, planet.scanned ? 3 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#9fb4dd';
    ctx.fillRect(x0 + size / 2 + world.system.station.x * k - 2, y0 + size / 2 + world.system.station.y * k - 2, 4, 4);
    for (const drone of world.drones) {
      ctx.fillStyle = PALETTE.danger;
      ctx.fillRect(x0 + size / 2 + drone.x * k - 2, y0 + size / 2 + drone.y * k - 2, 4, 4);
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x0 + size / 2 + world.ship.x * k, y0 + size / 2 + world.ship.y * k, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('AURELIA SYSTEM', x0, y0 + size + 14);
  }

  function drawPrompts(world) {
    const ship = world.ship;
    const system = world.system;
    const lines = [];
    const stationD = distance(ship.x, ship.y, system.station.x, system.station.y);
    if (stationD < system.station.radius + 110) lines.push('E — Dock at Harbor Ring');
    const near = nearest(system, ship);
    if (near) {
      if (!near.scanned) lines.push(`E (hold) — Scan ${near.name}`);
      else if (near.remaining > 0 && ship.cargo < ship.cargoMax) lines.push(`F (hold) — Harvest ${near.resource} (${near.remaining} left)`);
      else if (near.remaining === 0) lines.push(`${near.name} mined out`);
      else lines.push('Cargo hold full — sell at Harbor Ring');
    }
    if (ship.fuel <= 0 && world.credits >= 40) lines.push('R — Emergency rescue (40cr)');
    if (lines.length === 0) return;
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 28;
    const y = VIEW.height - 108;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.78)';
    ctx.fillRect(VIEW.width / 2 - w / 2, y - 12 - (lines.length - 1) * 11, w, 24 + (lines.length - 1) * 22);
    ctx.fillStyle = PALETTE.gold;
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + i * 22));
  }

  function nearest(system, ship) {
    let best = null;
    let bestD = ship.scanRange;
    for (const planet of system.planets) {
      const d = distance(ship.x, ship.y, planet.x, planet.y) - planet.radius;
      if (d < bestD) {
        bestD = d;
        best = planet;
      }
    }
    return best;
  }

  function drawBanner(world) {
    const banner = world.banner;
    if (!banner) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 30px ${FONT}`;
    const w = ctx.measureText(banner.text).width + 48;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.85)';
    ctx.fillRect(VIEW.width / 2 - w / 2, 96, w, banner.sub ? 74 : 52);
    ctx.strokeStyle = PALETTE.gold;
    ctx.strokeRect(VIEW.width / 2 - w / 2, 96, w, banner.sub ? 74 : 52);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(banner.text, VIEW.width / 2, 122);
    if (banner.sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(banner.sub, VIEW.width / 2, 152);
    }
  }

  function drawScanProgress(world) {
    if (!world.scanTarget || world.scanProgress <= 0) return;
    const planet = world.scanTarget;
    ctx.save();
    ctx.translate(planet.x - world.camX, planet.y - world.camY);
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, planet.radius + 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * world.scanProgress);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`SCANNING ${planet.name}… ${Math.round(world.scanProgress * 100)}%`, VIEW.width / 2, 200);
  }

  function panel(x, y, w, h, title) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, x + w / 2, y + 42);
  }

  function drawTitle(world, best) {
    const cx = VIEW.width / 2;
    ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText('AURELIA DRIFT', cx, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Chart the unknown. Bring the Elder Signal home.', cx, 232);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Survey all 8 worlds of the Aurelia system — scan them, harvest them,', cx, 300);
    ctx.fillText('sell at Harbor Ring, and return with the beacon from distant Veyl.', cx, 326);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText('W / ↑ thrust · A D steer · S brake · E scan / dock · F harvest · SPACE fire', cx, 392);
    ctx.fillText('R refuel at station · rescue when stranded · 1–5 buy upgrades · P pause', cx, 420);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('Press ENTER or click to launch', cx, 486);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(`Best score: ${best}`, cx, 524);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('Fuel is life: thrust burns it, the belt breaks hulls, and pirates want your cargo.', cx, 580);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or ESC to resume', VIEW.width / 2, VIEW.height / 2 + 30);
  }

  function drawDocked(world) {
    const ship = world.ship;
    panel(290, 110, 700, 470, 'HARBOR RING');
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Credits: ${world.credits}cr    Fuel: ${Math.round(ship.fuel)} / ${Math.round(ship.fuelMax)}    Hull: ${Math.round(ship.hull)} / ${Math.round(ship.hullMax)}`, 330, 172);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Cargo was sold on docking. R refuels (1cr per unit). E undocks.', 330, 200);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText('UPGRADES', 330, 240);
    ctx.font = `15px ${FONT}`;
    UPGRADES.forEach((u, i) => {
      const y = 268 + i * 42;
      const owned = ship.upgrades.includes(u.id);
      const afford = world.credits >= u.cost;
      ctx.fillStyle = owned ? PALETTE.muted : afford ? PALETTE.text : PALETTE.danger;
      ctx.fillText(`${u.key}  ${u.name} — ${u.desc}`, 330, y);
      ctx.textAlign = 'right';
      ctx.fillText(owned ? 'INSTALLED' : `${u.cost}cr`, 950, y);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(`Surveyed: ${world.surveyedCount}/8 worlds${world.artifactFound ? ' · Elder Signal aboard' : ''}`, 330, 500);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Press E to undock and keep exploring', 640, 548);
  }

  function drawOver(world, best) {
    ctx.fillStyle = 'rgba(10, 4, 6, 0.84)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText(world.overReason === 'stranded' ? 'ADRIFT IN THE DARK' : 'SHIP DESTROYED', VIEW.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `18px ${FONT}`;
    ctx.fillText(world.overReason === 'stranded'
      ? 'Out of fuel, too far from home. The expedition ends here.'
      : 'The survey ship broke apart among the stars.', VIEW.width / 2, 296);
    ctx.fillText(`Surveyed ${world.surveyedCount}/8 worlds · Score ${world.finalScore} · Best ${Math.max(best, world.finalScore)}`, VIEW.width / 2, 340);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('Press ENTER to fly again', VIEW.width / 2, 410);
  }

  function drawComplete(world, best) {
    ctx.fillStyle = 'rgba(4, 10, 6, 0.84)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('EXPEDITION COMPLETE', VIEW.width / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `18px ${FONT}`;
    ctx.fillText('All 8 worlds surveyed. The Elder Signal is home.', VIEW.width / 2, 268);
    ctx.fillText(`Time ${fmtTime(world.time)} · Credits earned ${world.earned}cr`, VIEW.width / 2, 306);
    ctx.fillText(`Final score ${world.finalScore} · Best ${Math.max(best, world.finalScore)}`, VIEW.width / 2, 344);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('Press ENTER to fly again', VIEW.width / 2, 414);
  }

  function camera(world) {
    const ship = world.ship;
    const camX = ship.x - VIEW.width / 2;
    const camY = ship.y - VIEW.height / 2;
    return { camX, camY };
  }

  return {
    draw(world, screen, best) {
      const s = scale();
      ctx.setTransform(s, 0, 0, s, 0, 0);
      const { camX, camY } = camera(world);
      world.camX = camX;
      world.camY = camY;
      const time = world.time;
      drawStars(world.system, camX, camY, time);
      drawStarBody(world.system, camX, camY);
      for (const planet of world.system.planets) {
        planet.scanActive = world.scanTarget === planet;
        planet.scanProgress = world.scanProgress;
        drawPlanet(planet, camX, camY, time);
      }
      ctx.fillStyle = '#6a5a44';
      for (const rock of world.system.belt) {
        const x = rock.x - camX;
        const y = rock.y - camY;
        if (x < -30 || x > VIEW.width + 30 || y < -30 || y > VIEW.height + 30) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rock.spin);
        ctx.fillRect(-rock.radius / 2, -rock.radius / 2, rock.radius, rock.radius * 0.8);
        ctx.restore();
      }
      drawStation(world.system.station, camX, camY, time);
      for (const drone of world.drones) {
        const x = drone.x - camX;
        const y = drone.y - camY;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(drone.angle);
        ctx.fillStyle = PALETTE.danger;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-10, -9);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffe9a8';
      for (const b of world.bullets) {
        ctx.fillRect(b.x - camX - 2, b.y - camY - 2, 4, 4);
      }
      ctx.fillStyle = '#ff7a6b';
      for (const b of world.enemyBullets) {
        ctx.beginPath();
        ctx.arc(b.x - camX, b.y - camY, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      drawShip(world.ship, camX, camY);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_DOCKED) {
        drawHud(world, screen);
        drawMinimap(world);
        drawLog(world);
        drawBanner(world);
        drawScanProgress(world);
        if (screen === SCREEN_PLAY) drawPrompts(world);
      }
      if (screen === SCREEN_TITLE) {
        drawHud(world, screen);
        drawTitle(world, best);
      } else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_DOCKED) drawDocked(world);
      else if (screen === SCREEN_OVER) drawOver(world, best);
      else if (screen === SCREEN_COMPLETE) drawComplete(world, best);
    },
  };
}
