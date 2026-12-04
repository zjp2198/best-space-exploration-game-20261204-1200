// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between six screens: title, play, paused, docked, game over
// and mission complete.
//
// ?seed=N fixes the system's layout. ?shot=start|play|survey|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DRONE_DOWN, EVENT_HIT, EVENT_LOG, EVENT_OVER, EVENT_SCAN, EVENT_SOLD, EVENT_UPGRADE, EVENT_WIN, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_DOCK, ACTION_PAUSE, ACTION_REFUEL, createInput } from './input.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_DOCKED, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { sfx, unlockAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.phase = 'play';
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey all 8 worlds and bring the Elder Signal home.');
  }

  function endRun() {
    if (world.phase === 'complete') {
      screen = SCREEN_COMPLETE;
      sfx.win();
      announce(`Expedition complete. Final score ${world.finalScore}.`);
    } else {
      screen = SCREEN_OVER;
      announce(`Expedition over. Score ${world.finalScore}. Best ${best}.`);
    }
    if (world.finalScore > best) {
      best = world.finalScore;
      saveBest(best);
    }
  }

  function playEvents(events) {
    if (events & EVENT_SCAN) sfx.scan();
    if (events & EVENT_SOLD) sfx.sold();
    if (events & EVENT_HIT) sfx.hit();
    if (events & EVENT_DRONE_DOWN) sfx.droneDown();
    if (events & EVENT_UPGRADE) sfx.upgrade();
    if (events & EVENT_WIN) endRun();
    if (events & EVENT_OVER) endRun();
  }

  function step() {
    const controls = input.controls();
    const actions = input.takeActions();
    const upgrade = input.takeUpgrade();
    const c = {
      turn: controls.turn,
      thrust: controls.thrust,
      brake: controls.brake,
      scan: controls.scan,
      harvest: controls.harvest,
      fire: controls.fire,
      dock: Boolean(actions & ACTION_DOCK),
      rescue: Boolean(actions & ACTION_REFUEL),
      upgrade,
      confirm: Boolean(actions & ACTION_CONFIRM),
    };
    if (screen === SCREEN_TITLE) {
      if (c.confirm) {
        unlockAudio();
        startGame();
        return;
      }
      stepWorld(world, STEP, { ...c, thrust: false, scan: false, harvest: false, fire: false });
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen === SCREEN_OVER || screen === SCREEN_COMPLETE) {
      if (c.confirm) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    const events = stepWorld(world, STEP, c);
    if (world.phase === 'docked') screen = SCREEN_DOCKED;
    else if (world.phase === 'play') screen = SCREEN_PLAY;
    else if (world.phase === 'complete') screen = SCREEN_COMPLETE;
    playEvents(events);
    if (events & EVENT_LOG) {
      const lastLog = world.log[world.log.length - 1];
      if (lastLog) announce(lastLog.text);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
      step();
      accumulator -= STEP;
      if (screen === SCREEN_PAUSED) break;
    }
    if (screen === SCREEN_PAUSED) accumulator = 0;
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting pirates shoot unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aurelia Drift. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
