// Starlight Survey — entry: the game loop, the keys and clicks, and the
// ?shot= scenes the screenshots are staged from.

import { VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createBackground, render } from './render.js';
import { stageShot } from './shots.js';
import {
  SCREEN_LOG,
  SCREEN_MISSIONS,
  SCREEN_OVER,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_TRADE,
  SCREEN_WIN,
  buyFuel,
  buyRepairs,
  destinationById,
  dock,
  nearestDestination,
  newWorld,
  resetWorld,
  sellResource,
  startScan,
  stepWorld,
  undock,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const shot = params.get('shot');

const world = newWorld(seed);
const bg = createBackground(seed);
const input = createInput(canvas);
const audio = createAudio();
let buttons = [];
let lastTime = performance.now();
let elapsed = 0;
let thrustSoundOn = false;

// A screenshot scene stages the real rules synchronously before the first
// paint, so a headless capture gets the finished frame.
if (shot) {
  const staged = stageShot(shot, world);
  world.screen = staged.screen;
}

function toWorldCoords(cx, cy) {
  const z = world.zoomedOut ? 0.45 : 1;
  return [
    (cx - VIEW.width / 2) / z + world.cam.x,
    (cy - VIEW.height / 2) / z + world.cam.y,
  ];
}

function handleClick(click) {
  if (!click) return;
  audio.unlock();
  // Panel buttons first: they sit on top of the map.
  for (const b of buttons) {
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
  if (world.screen === SCREEN_TITLE) {
    launch();
    return;
  }
  if (world.screen !== SCREEN_PLAY) return;
  // Click a destination: the autopilot flies there (and scans on arrival).
  const [wx, wy] = toWorldCoords(click.x, click.y);
  const dest = nearestDestination(world, wx, wy, 60);
  if (dest) {
    world.target = dest.id;
    input.autopilot = true;
  } else {
    world.target = null;
    input.autopilot = false;
  }
}

function handleButton(id) {
  if (id === 'launch') {
    launch();
  } else if (id === 'restart') {
    resetWorld(world);
    world.screen = SCREEN_TITLE;
  } else if (id === 'undock') {
    undock(world);
  } else if (id === 'fuel') {
    buyFuel(world);
    audio.coin();
  } else if (id === 'repair') {
    buyRepairs(world);
    audio.coin();
  } else if (id.startsWith('sell:')) {
    sellResource(world, id.slice(5));
    audio.coin();
  }
}

function launch() {
  audio.unlock();
  world.screen = SCREEN_PLAY;
  world.started = true;
  world.target = null;
}

function handleKeys() {
  if (input.wasPressed('Enter')) {
    if (world.screen === SCREEN_TITLE) launch();
    else if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) {
      resetWorld(world);
      world.screen = SCREEN_TITLE;
    }
  }
  if (input.wasPressed('KeyR')) {
    if (world.screen !== SCREEN_TITLE) {
      resetWorld(world);
      world.screen = SCREEN_TITLE;
    }
  }
  if (world.screen === SCREEN_PLAY) {
    if (input.wasPressed('KeyE')) {
      if (startScan(world)) audio.scanPing();
    }
    if (input.wasPressed('KeyF')) {
      if (dock(world)) audio.dock();
    }
    if (input.wasPressed('KeyZ')) world.zoomedOut = !world.zoomedOut;
    if (input.wasPressed('KeyL')) world.screen = SCREEN_LOG;
    if (input.wasPressed('KeyM')) world.screen = SCREEN_MISSIONS;
  } else if (world.screen === SCREEN_LOG && (input.wasPressed('KeyL') || input.wasPressed('Escape'))) {
    world.screen = SCREEN_PLAY;
  } else if (world.screen === SCREEN_MISSIONS && (input.wasPressed('KeyM') || input.wasPressed('Escape'))) {
    world.screen = SCREEN_PLAY;
  } else if (world.screen === SCREEN_TRADE && (input.wasPressed('KeyF') || input.wasPressed('Escape'))) {
    undock(world);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  input.poll();
  handleKeys();
  handleClick(input.click);

  const stepInput = {
    thrust: input.thrust,
    angle: input.angle,
    mine: input.mine,
    autopilot: input.autopilot,
  };
  const wasScanning = Boolean(world.scan);
  const wasMining = Boolean(world.mining);
  stepWorld(world, stepInput, dt);
  if (world.scan && !wasScanning) audio.scanPing();
  if (!world.scan && wasScanning && world.charted.size > 0) audio.discovery();
  if (world.mining && !wasMining) audio.mineTick();

  // Thrust hum follows the engine.
  const thrusting = stepInput.thrust && world.ship.fuel > 0 && world.screen === SCREEN_PLAY;
  world.thrusting = thrusting;
  if (thrusting !== thrustSoundOn) {
    thrustSoundOn = thrusting;
    audio.setThrust(thrusting);
  }

  buttons = render(ctx, world, bg, elapsed);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Test hook: play-tests and the screenshot runner read the live state here.
window.__starlight = { world, input, launch, stageShot };
canvas.setAttribute('aria-label', 'Starlight Survey: chart the Veyl Reach. WASD to fly, E to scan, Space to mine, F to dock.');
requestAnimationFrame(frame);
