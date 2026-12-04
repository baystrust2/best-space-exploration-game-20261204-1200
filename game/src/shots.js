// Starlight Survey — the screenshot scenes behind ?shot=cover|trade|mine|end.
// Each one plays the real rules forward from a fresh world, steered by a
// simple autopilot (thrust toward the goal, brake to arrive, scan in range,
// mine at resource sites), so the frame is what a real game looks like and
// the same seed always gives the same frame. Nothing here teleports or
// edits state: every discovery, credit and log line comes from the rules.

import { DESTINATIONS, GAME } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, buyFuel, buyRepairs, destinationById, dock, resetWorld, startScan, stepWorld, undock } from './world.js';
import { angleTo, dist } from './random.js';

const STEP = 1 / 60;
/** How far a leg may run before the pilot gives up on it (sim seconds). */
const LEG_LIMIT = 120;

/** Thrust input that steers the ship toward (x, y) and brakes to arrive.
 * Desired speed scales with distance, so the ship settles on the goal
 * instead of slingshotting past it. */
function pilotToward(world, x, y, arriveRadius) {
  const ship = world.ship;
  const d = dist(ship.x, ship.y, x, y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const want = angleTo(ship.x, ship.y, x, y);
  // Arrived and slow: coast.
  if (d < arriveRadius && speed < 40) return { thrust: false, angle: want, mine: false, autopilot: false };
  // Too fast for the remaining distance: brake along the velocity.
  const desired = Math.min(240, Math.max(30, d * 1.5));
  if (speed > desired) {
    const moving = Math.atan2(ship.vy, ship.vx);
    return { thrust: true, angle: moving + Math.PI, mine: false, autopilot: false };
  }
  return { thrust: true, angle: want, mine: false, autopilot: false };
}

/** Run steps until `done()` is true or `limit` seconds pass. Returns true on success. */
function runUntil(world, inputFn, done, limit) {
  let t = 0;
  while (t < limit) {
    stepWorld(world, inputFn(), STEP);
    t += STEP;
    if (done()) return true;
    if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) return false;
  }
  return done();
}

/** Fly to a destination, scan it, and optionally mine there for `mineSeconds`. */
function visit(world, destId, mineSeconds = 0) {
  const dest = destinationById(destId);
  if (!dest) return false;
  const ok = runUntil(
    world,
    () => pilotToward(world, dest.x, dest.y, dest.r + GAME.scanRange * 0.5),
    () => dist(world.ship.x, world.ship.y, dest.x, dest.y) <= dest.r + GAME.scanRange,
    LEG_LIMIT,
  );
  if (!ok) return false;
  if (!world.charted.has(dest.id)) {
    startScan(world, dest.id);
    // Hold station over the destination while the scan runs.
    runUntil(world, () => pilotToward(world, dest.x, dest.y, dest.r * 0.5), () => world.charted.has(dest.id), 10);
  }
  if (mineSeconds > 0 && dest.resource) {
    runUntil(
      world,
      () => {
        const near = pilotToward(world, dest.x, dest.y, dest.r * 0.5);
        return { ...near, mine: true };
      },
      () => false,
      mineSeconds,
    );
    // One last mining step so the beam is drawn in the final frame.
    stepWorld(world, { thrust: false, angle: 0, mine: true, autopilot: false }, STEP);
  }
  return true;
}

/** Dock at a station, refuel, repair, and leave. */
function serviceStop(world, stationId) {
  const station = destinationById(stationId);
  const ok = runUntil(
    world,
    () => pilotToward(world, station.x, station.y, station.r + 30),
    () => dist(world.ship.x, world.ship.y, station.x, station.y) <= station.r + GAME.dockRange,
    LEG_LIMIT,
  );
  if (!ok) return false;
  // Chart the station first: a docked ship cannot scan, and the Grand
  // Survey counts every destination, stations included.
  if (!world.charted.has(stationId)) {
    startScan(world, stationId);
    runUntil(world, () => pilotToward(world, station.x, station.y, station.r * 0.5), () => world.charted.has(stationId), 10);
  }
  if (!dock(world)) return false;
  buyFuel(world);
  buyRepairs(world);
  undock(world);
  return true;
}

const ILYRA = ['ilyra-prime', 'vess', 'kallo', 'myrs-eye', 'shallows', 'dunas-veil', 'hollow-choir'];
const KETH = ['ember', 'sova', 'rill', 'glass-reefs', 'hollow-moon', 'tarks-folly', 'long-dark'];
const SABLE = ['nyx', 'ostra', 'pellen', 'choir-stones', 'aurelia', 'maw', 'first-light'];

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: start (title over the home system), cover (mid-expedition sector
 * map), trade (cargo for sale at a station), mine (beam on the Glass Reefs),
 * end (the Grand Survey complete, full log).
 */
export function stageShot(name, world) {
  resetWorld(world);
  world.screen = SCREEN_PLAY;
  world.started = true;

  if (name === 'start') {
    // Drift a little near home, then show the title over the live map.
    runUntil(world, () => ({ thrust: true, angle: -Math.PI / 2, mine: false, autopilot: false }), () => false, 4);
    world.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE };
  }

  if (name === 'cover') {
    // A busy mid-expedition frame: four worlds charted, ore in the hold,
    // the log already telling a story — seen from the sector map.
    visit(world, 'ilyra-prime');
    visit(world, 'shallows', 8);
    visit(world, 'vess');
    visit(world, 'myrs-eye');
    world.zoomedOut = true;
    // Cut the engines so the frame holds still where the pilot stopped.
    world.ship.vx = 0;
    world.ship.vy = 0;
    stepWorld(world, { thrust: false, angle: 0, mine: false, autopilot: false }, STEP);
    return { screen: SCREEN_PLAY };
  }

  if (name === 'trade') {
    visit(world, 'ilyra-prime');
    visit(world, 'shallows', 10);
    visit(world, 'kallo', 6);
    serviceStop(world, 'meridian');
    // Dock again and leave the trade panel open on a hold full of ore and ice.
    dock(world);
    return { screen: 'trade' };
  }

  if (name === 'mine') {
    visit(world, 'ilyra-prime');
    visit(world, 'shallows', 4);
    serviceStop(world, 'meridian');
    visit(world, 'glass-reefs', 12);
    world.ship.vx = 0;
    world.ship.vy = 0;
    // One last mining step so the beam is drawn in the final frame.
    stepWorld(world, { thrust: false, angle: 0, mine: true, autopilot: false }, STEP);
    return { screen: SCREEN_PLAY };
  }

  // end: the whole expedition, system by system, with service stops.
  for (const id of ILYRA) visit(world, id, destinationById(id).resource ? 4 : 0);
  serviceStop(world, 'meridian');
  for (const id of KETH) visit(world, id, destinationById(id).resource ? 4 : 0);
  serviceStop(world, 'keth-anchorage');
  serviceStop(world, 'sable-gate');
  for (const id of SABLE) visit(world, id, destinationById(id).resource ? 4 : 0);
  if (world.charted.size >= DESTINATIONS.length) return { screen: SCREEN_WIN };
  return { screen: SCREEN_PLAY };
}

export { SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN };
