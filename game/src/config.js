// Starlight Survey — sector data: the Veyl Reach.
// Three star systems, 24 named destinations, 8 resources, 12 missions.
// All names, places and flavour are original to this game.

// Canvas and world geometry.
export const VIEW = { width: 1280, height: 800 };
export const WORLD = { width: 2600, height: 1000 };
export const SHIP = {
  radius: 13,
  accel: 260, // px per second squared while thrusting
  maxSpeed: 330,
  drag: 0.14, // velocity lost per second when not thrusting
  fuelBurn: 1.1, // fuel per second of thrust
  fuelMax: 100,
  hullMax: 100,
  cargoMax: 60,
};
export const GAME = {
  solSeconds: 18, // one sol passes every 18 seconds of play
  solLimit: 60, // the expedition is recalled after sol 60
  scanSeconds: 1.6,
  scanRange: 78, // extra reach beyond a destination's radius
  dockRange: 64,
  mineRate: 1.6, // resource units per second while mining
  surveyBonus: 25, // credits paid for charting a new destination
  startCredits: 120,
};

// The 8 resources a surveyor can carry and sell.
export const RESOURCES = {
  helium3: { name: 'Helium-3', short: 'He-3', price: 14, color: '#ffd76a' },
  titanium: { name: 'Titanium Ore', short: 'Ti', price: 9, color: '#b8c4d4' },
  xenocrystal: { name: 'Xenocrystal', short: 'Xe', price: 26, color: '#7fe7ff' },
  voidspore: { name: 'Void Spores', short: 'Vs', price: 19, color: '#b78cff' },
  aetherium: { name: 'Aetherium', short: 'Ae', price: 34, color: '#ff9de2' },
  icewater: { name: 'Frozen Water', short: 'H2O', price: 6, color: '#9fd8ff' },
  kelp: { name: 'Plasma Kelp', short: 'Pk', price: 16, color: '#7dff9e' },
  relic: { name: 'Relic Shards', short: 'Rx', price: 42, color: '#ffb37f' },
};
export const RESOURCE_KEYS = Object.keys(RESOURCES);

// Hazards a destination can carry. Each hurts the hull while the ship is
// inside the hazard radius; the Maw also tugs the ship toward it.
export const HAZARDS = {
  asteroids: { name: 'Asteroid drift', dps: 2.2, color: '#c9a06a' },
  storm: { name: 'Ion storm', dps: 3.0, color: '#7fb2ff' },
  radiation: { name: 'Radiation', dps: 1.6, color: '#b78cff' },
  gravity: { name: 'Gravity well', dps: 2.6, color: '#ff9de2' },
};

// One destination: a place worth reaching. `resource` is what mining there
// yields (null for stations and worlds with nothing to mine); `hazard` is
// the danger inside its radius. `blurb` is the line the discovery log
// records when the place is first charted.
export const DESTINATIONS = [
  // ---- Ilyra system (home) ----
  { id: 'meridian', system: 'Ilyra', name: 'Port Meridian', kind: 'station', x: 430, y: 640, r: 34, color: '#ffd76a', resource: null, hazard: null, blurb: 'Home port. Fuel, repairs and a market that never sleeps.' },
  { id: 'ilyra-prime', system: 'Ilyra', name: 'Ilyra Prime', kind: 'terran', x: 300, y: 380, r: 30, color: '#6fc98a', resource: null, hazard: null, blurb: 'Green continents under thin cloud. The Reach\u2019s only garden world.' },
  { id: 'vess', system: 'Ilyra', name: 'Vess', kind: 'desert', x: 570, y: 330, r: 24, color: '#e0a55c', resource: null, hazard: null, blurb: 'Dune seas and buried riverbeds. Old water, long gone.' },
  { id: 'kallo', system: 'Ilyra', name: 'Kallo', kind: 'ice', x: 280, y: 660, r: 22, color: '#bfe6ff', resource: 'icewater', hazard: null, blurb: 'Glacier fields of frozen water, clean enough to drink.' },
  { id: 'myrs-eye', system: 'Ilyra', name: 'Myr\u2019s Eye', kind: 'gas', x: 630, y: 560, r: 40, color: '#e8b06a', resource: 'helium3', hazard: null, blurb: 'A banded giant. Its upper clouds are thick with Helium-3.' },
  { id: 'shallows', system: 'Ilyra', name: 'The Shallows', kind: 'asteroids', x: 170, y: 480, r: 46, color: '#c9a06a', resource: 'titanium', hazard: 'asteroids', blurb: 'A shattered moon, still falling. Titanium in every fragment.' },
  { id: 'dunas-veil', system: 'Ilyra', name: 'Duna\u2019s Veil', kind: 'nebula', x: 520, y: 720, r: 44, color: '#b78cff', resource: 'voidspore', hazard: null, blurb: 'A violet veil. Spores drift here that glow when touched.' },
  { id: 'hollow-choir', system: 'Ilyra', name: 'Wreck of the Hollow Choir', kind: 'derelict', x: 710, y: 420, r: 26, color: '#9aa7b8', resource: 'relic', hazard: 'radiation', blurb: 'A dead choir-ship, singing static. Relic shards in its hold.' },
  // ---- Keth system ----
  { id: 'keth-anchorage', system: 'Keth', name: 'Keth Anchorage', kind: 'station', x: 1300, y: 640, r: 34, color: '#ffd76a', resource: null, hazard: null, blurb: 'A rough frontier dock. Everything here costs double — except fuel.' },
  { id: 'ember', system: 'Keth', name: 'Ember', kind: 'volcanic', x: 1170, y: 360, r: 26, color: '#ff7a4d', resource: null, hazard: null, blurb: 'Lava rivers under a black sky. Beautiful, from far away.' },
  { id: 'sova', system: 'Keth', name: 'Sova', kind: 'ocean', x: 1430, y: 340, r: 28, color: '#4db8e8', resource: 'kelp', hazard: null, blurb: 'One endless ocean. Plasma kelp blooms where the currents meet.' },
  { id: 'rill', system: 'Keth', name: 'Rill', kind: 'ash', x: 1180, y: 660, r: 22, color: '#8a8f98', resource: null, hazard: 'storm', blurb: 'Ash falls like snow. Ion storms rake the lowlands.' },
  { id: 'glass-reefs', system: 'Keth', name: 'The Glass Reefs', kind: 'crystals', x: 1560, y: 480, r: 46, color: '#7fe7ff', resource: 'xenocrystal', hazard: null, blurb: 'Crystal spires taller than cities, humming in the dark.' },
  { id: 'hollow-moon', system: 'Keth', name: 'Hollow Moon', kind: 'moon', x: 1440, y: 650, r: 20, color: '#c7ccd6', resource: null, hazard: null, blurb: 'Cratered and quiet. Something hollow knocks back when you tap.' },
  { id: 'tarks-folly', system: 'Keth', name: 'Tark\u2019s Folly', kind: 'derelict', x: 1080, y: 500, r: 24, color: '#9aa7b8', resource: 'relic', hazard: 'radiation', blurb: 'Captain Tark flew in chasing a signal. The signal is still here.' },
  { id: 'long-dark', system: 'Keth', name: 'The Long Dark', kind: 'anomaly', x: 1300, y: 280, r: 30, color: '#b78cff', resource: 'aetherium', hazard: 'radiation', blurb: 'A patch of sky with no stars in it. Aetherium condenses at its edge.' },
  // ---- Sable system ----
  { id: 'sable-gate', system: 'Sable', name: 'Sable Gate', kind: 'station', x: 2170, y: 640, r: 34, color: '#ffd76a', resource: null, hazard: null, blurb: 'The last lit window before the dark. The Gate keeps the lamps on.' },
  { id: 'nyx', system: 'Sable', name: 'Nyx', kind: 'dark', x: 2040, y: 360, r: 26, color: '#5a6b8c', resource: null, hazard: null, blurb: 'A world that never sees its sun. Its night side is warmer than its day.' },
  { id: 'ostra', system: 'Sable', name: 'Ostra', kind: 'jungle', x: 2300, y: 340, r: 28, color: '#4da66a', resource: 'kelp', hazard: null, blurb: 'Jungle down to the shore. Kelp forests ring the whole planet.' },
  { id: 'pellen', system: 'Sable', name: 'Pellen', kind: 'storm', x: 2050, y: 660, r: 26, color: '#7fb2ff', resource: null, hazard: 'storm', blurb: 'One storm, planet-wide, that has never stopped turning.' },
  { id: 'choir-stones', system: 'Sable', name: 'The Choir Stones', kind: 'monoliths', x: 2420, y: 480, r: 44, color: '#ffb37f', resource: 'relic', hazard: null, blurb: 'Twelve stones, each taller than a ship, each humming one note.' },
  { id: 'aurelia', system: 'Sable', name: 'Aurelia', kind: 'gold', x: 2310, y: 650, r: 24, color: '#ffd76a', resource: 'titanium', hazard: null, blurb: 'Gold-veined cliffs. Prospectors dream about this place.' },
  { id: 'maw', system: 'Sable', name: 'The Maw', kind: 'blackhole', x: 2170, y: 260, r: 32, color: '#ff9de2', resource: 'aetherium', hazard: 'gravity', blurb: 'A small black hole, patient as stone. It pulls at more than ships.' },
  { id: 'first-light', system: 'Sable', name: 'First Light', kind: 'beacon', x: 1950, y: 500, r: 24, color: '#fff3c4', resource: null, hazard: null, blurb: 'An ancient beacon, still flashing the same three words: WE WERE HERE.' },
];

// The three suns, drawn as glowing stars with orbit rings.
export const STARS = [
  { system: 'Ilyra', x: 430, y: 480, r: 46, color: '#ffd76a', label: 'ILYRA' },
  { system: 'Keth', x: 1300, y: 480, r: 46, color: '#ff9d5c', label: 'KETH' },
  { system: 'Sable', x: 2170, y: 480, r: 46, color: '#9fd8ff', label: 'SABLE' },
];

// The 12 missions. `goal` is a short line shown in the mission tracker;
// `done(state)` is checked after every event; `reward` is paid in credits.
export const MISSIONS = [
  { id: 'm1', name: 'First Light of Ilyra', goal: 'Chart 5 destinations in Ilyra', reward: 150, done: (s) => countCharted(s, 'Ilyra') >= 5 },
  { id: 'm2', name: 'Ore Haul', goal: 'Hold 30 Titanium Ore at once', reward: 120, done: (s) => (s.ship.cargo.titanium ?? 0) >= 30 },
  { id: 'm3', name: 'The Hollow Choir', goal: 'Scan the Wreck of the Hollow Choir', reward: 200, done: (s) => s.charted.has('hollow-choir') },
  { id: 'm4', name: 'Keth Survey', goal: 'Chart 5 destinations in Keth', reward: 180, done: (s) => countCharted(s, 'Keth') >= 5 },
  { id: 'm5', name: 'Crystal Run', goal: 'Hold 20 Xenocrystal at once', reward: 220, done: (s) => (s.ship.cargo.xenocrystal ?? 0) >= 20 },
  { id: 'm6', name: 'Into the Dark', goal: 'Scan The Long Dark', reward: 260, done: (s) => s.charted.has('long-dark') },
  { id: 'm7', name: 'Far Shore', goal: 'Reach Sable Gate station', reward: 200, done: (s) => s.charted.has('sable-gate') || s.visitedStations.has('sable-gate') },
  { id: 'm8', name: 'Aetherium Cache', goal: 'Hold 15 Aetherium at once', reward: 300, done: (s) => (s.ship.cargo.aetherium ?? 0) >= 15 },
  { id: 'm9', name: 'We Were Here', goal: 'Scan First Light', reward: 320, done: (s) => s.charted.has('first-light') },
  { id: 'm10', name: 'The Maw', goal: 'Scan The Maw and live', reward: 400, done: (s) => s.charted.has('maw') },
  { id: 'm11', name: 'Fortune', goal: 'Hold 5,000 credits at once', reward: 250, done: (s) => s.ship.credits >= 5000 },
  { id: 'm12', name: 'The Grand Survey', goal: 'Chart all 24 destinations', reward: 1000, done: (s) => s.charted.size >= 24 },
];

export function countCharted(state, system) {
  let n = 0;
  for (const d of DESTINATIONS) if (d.system === system && state.charted.has(d.id)) n++;
  return n;
}

// Fuel and repair prices at a station.
export const TRADE = { fuelPrice: 2, repairPrice: 3 };
