// Starlight Survey — the world: ship physics, scanning, mining, trading,
// missions, the discovery log, and the expedition clock. No rendering here;
// render.js draws the state this module owns.

import { DESTINATIONS, GAME, HAZARDS, MISSIONS, RESOURCES, SHIP, STARS, TRADE, countCharted } from './config.js';
import { clamp, dist } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_TRADE = 'trade';
export const SCREEN_LOG = 'log';
export const SCREEN_MISSIONS = 'missions';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

export const EVENT_OVER = 1;
export const EVENT_WIN = 2;

export function cargoUsed(ship) {
  let n = 0;
  for (const k of Object.keys(ship.cargo)) n += ship.cargo[k];
  return n;
}

export function cargoFree(ship) {
  return SHIP.cargoMax - cargoUsed(ship);
}

/** A fresh expedition. `seed` drives the starfield and the log's first line. */
export function newWorld(seed) {
  return {
    seed,
    screen: SCREEN_TITLE,
    time: 0, // seconds of play since launch
    sol: 1,
    ship: {
      x: 430, y: 700, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax, credits: GAME.startCredits, cargo: {},
    },
    charted: new Set(),
    visitedStations: new Set(['meridian']),
    log: [],
    missionsDone: new Set(),
    missions: MISSIONS.map((m) => ({ ...m, completed: false })),
    scan: null, // { destId, t } while a scan is running
    mining: null, // { destId, t } while the mining beam is on
    target: null, // destination id the autopilot / click-to-fly is steering to
    dockedAt: null, // station id while the trade panel is open
    zoomedOut: false,
    cam: { x: 430, y: 560 },
    flash: null, // { text, t } — a short banner (discovery, mission, warning)
    stats: { scanned: 0, mined: 0, earned: 0, docked: 0 },
    over: null, // { kind: 'lost' | 'recalled' } once the expedition ends
    won: false,
    started: false,
  };
}

export function addLog(world, text) {
  world.log.unshift({ sol: world.sol, text });
  if (world.log.length > 40) world.log.length = 40;
}

export function showFlash(world, text) {
  world.flash = { text, t: 0 };
}

export function nearestDestination(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const d of DESTINATIONS) {
    const dd = dist(x, y, d.x, d.y) - d.r;
    if (dd < bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

export function destinationById(id) {
  return DESTINATIONS.find((d) => d.id === id) ?? null;
}

export function inRange(world, dest) {
  return dist(world.ship.x, world.ship.y, dest.x, dest.y) <= dest.r + GAME.scanRange;
}

export function atStation(world) {
  for (const d of DESTINATIONS) {
    if (d.kind !== 'station') continue;
    if (dist(world.ship.x, world.ship.y, d.x, d.y) <= d.r + GAME.dockRange) return d;
  }
  return null;
}

/** Start a scan of a destination in range; returns false when nothing can be scanned.
 * With `destId`, scan that destination (the staging autopilot's target);
 * without one, scan the nearest destination in range (the player's E key). */
export function startScan(world, destId) {
  if (world.scan || world.screen !== SCREEN_PLAY) return false;
  let dest = null;
  if (destId) {
    dest = destinationById(destId);
    if (!dest || dist(world.ship.x, world.ship.y, dest.x, dest.y) > dest.r + GAME.scanRange) return false;
  } else {
    dest = nearestDestination(world, world.ship.x, world.ship.y, GAME.scanRange);
    if (!dest) return false;
  }
  world.scan = { destId: dest.id, t: 0 };
  return true;
}

function finishScan(world) {
  const dest = destinationById(world.scan.destId);
  world.scan = null;
  if (!dest) return;
  if (world.charted.has(dest.id)) {
    addLog(world, `Re-scanned ${dest.name}. Nothing new — the chart holds.`);
    return;
  }
  world.charted.add(dest.id);
  world.ship.credits += GAME.surveyBonus;
  world.stats.scanned++;
  world.stats.earned += GAME.surveyBonus;
  addLog(world, `Charted ${dest.name} (${dest.system}). ${dest.blurb}`);
  showFlash(world, `DISCOVERED — ${dest.name}  (+${GAME.surveyBonus} cr survey fee)`);
  checkMissions(world);
  if (world.charted.size >= DESTINATIONS.length) {
    world.won = true;
    world.screen = SCREEN_WIN;
    addLog(world, 'GRAND SURVEY COMPLETE — all 24 destinations charted. The Veyl Reach is mapped.');
  }
}

/** Dock at a station in range; opens the trade panel. */
export function dock(world) {
  const station = atStation(world);
  if (!station || world.screen !== SCREEN_PLAY) return false;
  world.dockedAt = station.id;
  world.visitedStations.add(station.id);
  world.screen = SCREEN_TRADE;
  world.stats.docked++;
  world.ship.vx = 0;
  world.ship.vy = 0;
  addLog(world, `Docked at ${station.name}.`);
  checkMissions(world);
  return true;
}

export function undock(world) {
  world.dockedAt = null;
  world.screen = SCREEN_PLAY;
}

/** Sell every unit of one resource at its market price. */
export function sellResource(world, key) {
  const units = world.ship.cargo[key] ?? 0;
  if (units <= 0) return 0;
  const earned = units * RESOURCES[key].price;
  world.ship.cargo[key] = 0;
  if (cargoUsed(world.ship) === 0) world.ship.cargo = {};
  world.ship.credits += earned;
  world.stats.earned += earned;
  addLog(world, `Sold ${units} ${RESOURCES[key].name} for ${earned} cr at ${destinationById(world.dockedAt).name}.`);
  checkMissions(world);
  return earned;
}

/** Fill the fuel tank; returns the credits spent. */
export function buyFuel(world) {
  const missing = SHIP.fuelMax - world.ship.fuel;
  if (missing <= 0.01) return 0;
  const cost = Math.min(world.ship.credits, Math.ceil(missing * TRADE.fuelPrice));
  const bought = cost / TRADE.fuelPrice;
  world.ship.fuel = Math.min(SHIP.fuelMax, world.ship.fuel + bought);
  world.ship.credits -= cost;
  addLog(world, `Bought ${bought.toFixed(0)} fuel for ${cost} cr.`);
  return cost;
}

/** Repair the hull to full; returns the credits spent. */
export function buyRepairs(world) {
  const missing = SHIP.hullMax - world.ship.hull;
  if (missing <= 0.01) return 0;
  const cost = Math.min(world.ship.credits, Math.ceil(missing * TRADE.repairPrice));
  const fixed = cost / TRADE.repairPrice;
  world.ship.hull = Math.min(SHIP.hullMax, world.ship.hull + fixed);
  world.ship.credits -= cost;
  addLog(world, `Repaired ${fixed.toFixed(0)} hull for ${cost} cr.`);
  return cost;
}

function checkMissions(world) {
  for (const m of world.missions) {
    if (m.completed) continue;
    if (m.done(world)) {
      m.completed = true;
      world.missionsDone.add(m.id);
      world.ship.credits += m.reward;
      world.stats.earned += m.reward;
      addLog(world, `MISSION COMPLETE — ${m.name} (+${m.reward} cr).`);
      showFlash(world, `MISSION COMPLETE — ${m.name}  (+${m.reward} cr)`);
    }
  }
}

/** Apply thrust in `angle` for one step; burns fuel, builds velocity. */
function thrust(world, angle, dt, on) {
  const ship = world.ship;
  if (!on) return;
  if (ship.fuel <= 0) return;
  ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
  ship.vx += Math.cos(angle) * SHIP.accel * dt;
  ship.vy += Math.sin(angle) * SHIP.accel * dt;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.angle = angle;
}

/** One fixed step of the simulation. `input` is { thrust, angle, mine, autopilot }.
 * Returns EVENT_OVER / EVENT_WIN when the expedition ends on this step. */
export function stepWorld(world, input, dt) {
  if (world.screen === SCREEN_TITLE || world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) return 0;
  const ship = world.ship;
  world.time += dt;
  const newSol = 1 + Math.floor(world.time / GAME.solSeconds);
  if (newSol !== world.sol) {
    world.sol = newSol;
    if (world.sol > GAME.solLimit && !world.won) {
      world.over = { kind: 'recalled' };
      world.screen = SCREEN_OVER;
      addLog(world, `Sol ${GAME.solLimit} passed. The expedition is recalled — the Reach stays half-mapped.`);
      return EVENT_OVER;
    }
  }
  if (world.flash) {
    world.flash.t += dt;
    if (world.flash.t > 3.2) world.flash = null;
  }
  // The mining beam fades out over 3 s after the beam is released, so the
  // last cut still reads as mining in progress.
  if (world.miningFade) {
    world.miningFade.t += dt;
    if (world.miningFade.t > 3) world.miningFade = null;
  }

  // Thrust: manual keys, or the autopilot steering to the clicked target.
  let thrustOn = false;
  let thrustAngle = ship.angle;
  if (input.autopilot && world.target) {
    const dest = destinationById(world.target);
    if (dest) {
      const d = dist(ship.x, ship.y, dest.x, dest.y);
      const want = Math.atan2(dest.y - ship.y, dest.x - ship.x);
      const speed = Math.hypot(ship.vx, ship.vy);
      // Arrive gently: desired speed scales with distance, and the pilot
      // brakes along its velocity when it is going too fast to stop.
      const desired = Math.min(240, Math.max(30, d * 1.5));
      if (d <= dest.r + 26 && speed < 40) {
        thrustOn = false;
      } else if (speed > desired) {
        thrustOn = true;
        thrustAngle = Math.atan2(ship.vy, ship.vx) + Math.PI;
      } else {
        thrustOn = true;
        thrustAngle = want;
      }
      ship.angle = want;
      if (d <= dest.r + GAME.scanRange && !world.charted.has(dest.id) && !world.scan) startScan(world);
    } else {
      world.target = null;
    }
  } else if (input.thrust) {
    thrustOn = true;
    thrustAngle = input.angle;
  }
  thrust(world, thrustAngle, dt, thrustOn);

  // Drift and drag; keep the ship inside the sector.
  ship.vx *= 1 - SHIP.drag * dt;
  ship.vy *= 1 - SHIP.drag * dt;
  ship.x = clamp(ship.x + ship.vx * dt, 20, 2580);
  ship.y = clamp(ship.y + ship.vy * dt, 20, 980);
  if (ship.x <= 20 || ship.x >= 2580) ship.vx *= -0.4;
  if (ship.y <= 20 || ship.y >= 980) ship.vy *= -0.4;

  // The Maw pulls at anything nearby.
  const maw = destinationById('maw');
  const mawD = dist(ship.x, ship.y, maw.x, maw.y);
  if (mawD < 320 && mawD > 1) {
    const pull = 90 * (1 - mawD / 320) * dt;
    ship.vx += ((maw.x - ship.x) / mawD) * pull;
    ship.vy += ((maw.y - ship.y) / mawD) * pull;
  }

  // Hazards wear the hull down while the ship sits inside one.
  for (const d of DESTINATIONS) {
    if (!d.hazard) continue;
    if (dist(ship.x, ship.y, d.x, d.y) <= d.r + 10) {
      ship.hull -= HAZARDS[d.hazard].dps * dt;
      if (ship.hull <= 0) {
        ship.hull = 0;
        world.over = { kind: 'lost', hazard: d.hazard, where: d.name };
        world.screen = SCREEN_OVER;
        addLog(world, `Hull lost in ${HAZARDS[d.hazard].name} at ${d.name}. The survey ends here.`);
        return EVENT_OVER;
      }
    }
  }

  // Scanning runs its course.
  if (world.scan) {
    world.scan.t += dt;
    if (world.scan.t >= GAME.scanSeconds) finishScan(world);
  }

  // Mining: hold the beam on a resource site in range.
  const mineSite = nearestDestination(world, ship.x, ship.y, 30);
  const canMine = mineSite && mineSite.resource && dist(ship.x, ship.y, mineSite.x, mineSite.y) <= mineSite.r + 30;
  if (input.mine && canMine && cargoFree(ship) > 0) {
    const prev = world.mining && world.mining.destId === mineSite.id ? world.mining : null;
    world.mining = {
      destId: mineSite.id,
      t: (prev ? prev.t : 0) + dt,
      acc: (prev?.acc ?? 0) + GAME.mineRate * dt,
    };
    while (world.mining.acc >= 1 && cargoFree(ship) > 0) {
      world.mining.acc -= 1;
      ship.cargo[mineSite.resource] = (ship.cargo[mineSite.resource] ?? 0) + 1;
      world.stats.mined++;
    }
    if (world.mining.t > 0 && Math.floor(world.mining.t * 2) !== Math.floor((world.mining.t - dt) * 2)) {
      checkMissions(world);
    }
  } else {
    if (world.mining) world.miningFade = { destId: world.mining.destId, t: 0 };
    world.mining = null;
  }

  // Camera follows the ship (clamped so the sector edge never shows void).
  const zoom = world.zoomedOut ? 0.45 : 1;
  const vw = 1280 / zoom;
  const vh = 800 / zoom;
  world.cam.x = clamp(ship.x, vw / 2 - 40, 2600 - vw / 2 + 40);
  world.cam.y = clamp(ship.y, vh / 2 - 40, 1000 - vh / 2 + 40);
  if (vw >= 2600) world.cam.x = 1300;
  if (vh >= 1000) world.cam.y = 500;

  return world.won ? EVENT_WIN : 0;
}

export function resetWorld(world) {
  const fresh = newWorld(world.seed);
  Object.assign(world, fresh);
}

export { DESTINATIONS, STARS, MISSIONS, RESOURCES, countCharted };
