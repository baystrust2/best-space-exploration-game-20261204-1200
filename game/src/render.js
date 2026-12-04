// Starlight Survey — rendering: the sector, the ship, the HUD and every
// panel, all drawn on one canvas. No images: planets, stars, nebulae and
// the ship are drawn procedurally, so the game ships no assets at all.

import { DESTINATIONS, GAME, HAZARDS, RESOURCES, SHIP, STARS, VIEW, WORLD } from './config.js';
import { SCREEN_LOG, SCREEN_MISSIONS, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_TRADE, SCREEN_WIN, cargoUsed, destinationById } from './world.js';
import { mulberry32, range } from './random.js';

const INK = '#dce8ff';
const MUTED = '#8fa8c8';
const ACCENT = '#ffd76a';
const PANEL = 'rgba(8, 14, 28, 0.86)';
const PANEL_LINE = '#3a5a8c';

/** The starfield + nebulae, pre-rendered once to an offscreen canvas the
 * size of the sector, so each frame only blits a window of it. */
export function createBackground(seed) {
  const rng = mulberry32(seed);
  const bg = document.createElement('canvas');
  bg.width = WORLD.width;
  bg.height = WORLD.height;
  const c = bg.getContext('2d');
  c.fillStyle = '#04060d';
  c.fillRect(0, 0, bg.width, bg.height);
  // Nebula washes.
  const washes = [
    { x: 430, y: 480, r: 420, color: 'rgba(90, 70, 160, 0.20)' },
    { x: 1300, y: 480, r: 420, color: 'rgba(160, 70, 60, 0.16)' },
    { x: 2170, y: 480, r: 420, color: 'rgba(60, 110, 180, 0.18)' },
    { x: 520, y: 720, r: 200, color: 'rgba(150, 90, 220, 0.22)' },
    { x: 1950, y: 500, r: 160, color: 'rgba(255, 220, 120, 0.10)' },
  ];
  for (const w of washes) {
    const g = c.createRadialGradient(w.x, w.y, 0, w.x, w.y, w.r);
    g.addColorStop(0, w.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(w.x - w.r, w.y - w.r, w.r * 2, w.r * 2);
  }
  // Stars, two layers of brightness.
  for (let i = 0; i < 900; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    const s = rng();
    c.fillStyle = s > 0.92 ? '#fff3c4' : s > 0.75 ? '#bcd6ff' : '#ffffff';
    c.globalAlpha = 0.25 + rng() * 0.65;
    const r = s > 0.95 ? 2.2 : 1 + rng() * 1.1;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  return bg;
}

function button(buttons, id, x, y, w, h, label, opts = {}) {
  buttons.push({ id, x, y, w, h });
  return { id, x, y, w, h, label, ...opts };
}

function drawButton(ctx, b, active) {
  ctx.fillStyle = active ? 'rgba(255, 215, 106, 0.22)' : 'rgba(58, 90, 140, 0.28)';
  ctx.strokeStyle = active ? ACCENT : PANEL_LINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = active ? ACCENT : INK;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w * Math.max(0, Math.min(1, frac)), h, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,232,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.stroke();
  if (label) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  }
}

function drawStar(ctx, s, sx, sy, z, t) {
  const r = s.r * z;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.2);
  glow.addColorStop(0, s.color);
  glow.addColorStop(0.35, s.color + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8e0';
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = s.color;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `700 ${Math.max(11, 13 * z)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  // Below the star, so the label never collides with a planet's name above it.
  ctx.fillText(s.label, sx, sy + r + 16 * z);
}

function drawDestination(ctx, d, sx, sy, z, world, t) {
  const r = Math.max(4, d.r * z);
  const charted = world.charted.has(d.id);
  const isTarget = world.target === d.id;
  const scanning = world.scan?.destId === d.id;

  // Hazard ring, dashed, so danger reads at a glance.
  if (d.hazard) {
    ctx.save();
    ctx.strokeStyle = HAZARDS[d.hazard].color;
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([6 * z, 6 * z]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, (d.r + 14) * z, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Orbit ring around its sun.
  const star = STARS.find((s) => s.system === d.system);
  if (star && d.kind !== 'station') {
    ctx.strokeStyle = 'rgba(140,170,220,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(
      (star.x - world.cam.x) * z + VIEW.width / 2,
      (star.y - world.cam.y) * z + VIEW.height / 2,
      Math.hypot(d.x - star.x, d.y - star.y) * z, 0, Math.PI * 2,
    );
    ctx.stroke();
  }

  // The body itself, drawn by kind.
  ctx.save();
  ctx.translate(sx, sy);
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.25, d.color);
  g.addColorStop(1, '#0a0e1a');
  if (d.kind === 'gas') {
    // Banded giant with a ring.
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(-r, i * r * 0.32, r * 2, r * 0.14);
    }
    ctx.strokeStyle = 'rgba(220,232,255,0.7)';
    ctx.lineWidth = Math.max(1.5, 3 * z);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  } else if (d.kind === 'station') {
    // A station: hub, ring and docking arms.
    ctx.fillStyle = '#2a3550';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = Math.max(1.5, 2.5 * z);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#8fa8c8';
    ctx.lineWidth = Math.max(1.5, 3 * z);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + t * 0.05;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
      ctx.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25);
      ctx.stroke();
    }
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.kind === 'asteroids' || d.kind === 'crystals' || d.kind === 'monoliths') {
    // A field: many small shapes inside the radius, not one disc.
    const rng = mulberry32(d.x * 7 + d.y);
    ctx.fillStyle = d.color;
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2;
      const rr = rng() * r * 0.9;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      const s = (1.5 + rng() * 4) * z + 1;
      ctx.globalAlpha = 0.55 + rng() * 0.45;
      if (d.kind === 'crystals') {
        ctx.beginPath();
        ctx.moveTo(px, py - s * 2);
        ctx.lineTo(px + s * 0.6, py + s);
        ctx.lineTo(px - s * 0.6, py + s);
        ctx.closePath();
        ctx.fill();
      } else if (d.kind === 'monoliths') {
        ctx.fillRect(px - s * 0.5, py - s * 1.6, s, s * 3.2);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  } else if (d.kind === 'blackhole') {
    const pulse = 1 + Math.sin(t * 2.2) * 0.08;
    const ag = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1 * pulse);
    ag.addColorStop(0, '#000000');
    ag.addColorStop(0.45, '#ff9de2');
    ag.addColorStop(0.7, 'rgba(255,157,226,0.25)');
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.kind === 'nebula') {
    const ng = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    ng.addColorStop(0, d.color + 'cc');
    ng.addColorStop(0.6, d.color + '66');
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.kind === 'beacon') {
    const pulse = 0.6 + Math.sin(t * 3) * 0.4;
    ctx.fillStyle = `rgba(255, 243, 196, ${0.25 + pulse * 0.5})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.6 + pulse * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // A world: shaded disc with kind-specific marks.
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    if (d.kind === 'moon' || d.kind === 'dark') {
      const rng = mulberry32(d.x * 3 + d.y);
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc((rng() - 0.5) * r, (rng() - 0.5) * r, r * (0.12 + rng() * 0.18), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.kind === 'ocean' || d.kind === 'jungle') {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.55, r * 0.2, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 0.35, r * 0.3, r * 0.45, r * 0.18, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'volcanic' || d.kind === 'storm') {
      ctx.strokeStyle = d.kind === 'volcanic' ? '#ff5a2a' : '#cfe6ff';
      ctx.lineWidth = Math.max(1, 1.6 * z);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0.4, 2.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 2.8, 4.6);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Charted tick, target ring, scan progress.
  if (charted) {
    ctx.fillStyle = '#7dff9e';
    ctx.font = `700 ${Math.max(12, 15 * z)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('✓', sx + r + 4, sy - r - 2);
  }
  if (isTarget) {
    ctx.strokeStyle = ACCENT;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, (d.r + 20) * z, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (scanning) {
    const p = world.scan.t / GAME.scanSeconds;
    ctx.strokeStyle = '#7fe7ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, (d.r + 26) * z, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7fe7ff';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SCANNING ${Math.round(p * 100)}%`, sx, sy + (d.r + 40) * z);
  }

  // Name label (and resource hint once charted). Stations label above the
  // body, so the name never collides with a neighbour's label below.
  const labelY = d.kind === 'station' ? sy - (d.r + 16) * z : sy + (d.r + 18) * z;
  ctx.font = `${charted ? 700 : 600} ${Math.max(11, 13 * z)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = charted ? '#ffffff' : 'rgba(220,232,255,0.85)';
  ctx.fillText(d.name.toUpperCase(), sx, labelY);
  if (d.resource && charted) {
    ctx.fillStyle = RESOURCES[d.resource].color;
    ctx.font = `600 ${Math.max(10, 11 * z)}px system-ui, sans-serif`;
    ctx.fillText(`◈ ${RESOURCES[d.resource].name}`, sx, labelY + 16 * z);
  }
}

function drawShip(ctx, world, sx, sy, z, t) {
  const ship = world.ship;
  const r = Math.max(7, SHIP.radius * z);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  // Engine flame while thrusting.
  if (world.thrusting) {
    const flick = 0.7 + Math.random() * 0.5;
    ctx.fillStyle = '#ff9d5c';
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, r * 0.9);
    ctx.lineTo(0, r * (1.7 + flick * 0.7));
    ctx.lineTo(r * 0.45, r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, r * 0.9);
    ctx.lineTo(0, r * (1.3 + flick * 0.4));
    ctx.lineTo(r * 0.25, r * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey-ship silhouette, gold on dark.
  ctx.fillStyle = '#e8eef7';
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.4);
  ctx.lineTo(r * 0.85, r * 0.9);
  ctx.lineTo(r * 0.35, r * 0.45);
  ctx.lineTo(-r * 0.35, r * 0.45);
  ctx.lineTo(-r * 0.85, r * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a3550';
  ctx.beginPath();
  ctx.arc(0, -r * 0.35, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Mining beam: live while mining, then a short fade after release.
  const mineRef = world.mining ?? world.miningFade;
  if (mineRef) {
    const dest = destinationById(mineRef.destId);
    if (dest) {
      const dx = (dest.x - world.cam.x) * z + VIEW.width / 2;
      const dy = (dest.y - world.cam.y) * z + VIEW.height / 2;
      ctx.strokeStyle = 'rgba(127, 231, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(dx, dy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7fe7ff';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MINING…', (sx + dx) / 2, (sy + dy) / 2 - 8);
    }
  }
}

function drawHud(ctx, world) {
  const ship = world.ship;
  ctx.fillStyle = PANEL;
  ctx.fillRect(0, 0, VIEW.width, 52);
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 52.5);
  ctx.lineTo(VIEW.width, 52.5);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('★ STARLIGHT SURVEY', 14, 27);
  ctx.fillStyle = MUTED;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`SOL ${world.sol} / ${GAME.solLimit}`, 232, 27);

  // Fuel, hull, cargo, credits.
  bar(ctx, 330, 19, 130, 15, ship.fuel / SHIP.fuelMax, ship.fuel < 20 ? '#ff7a5c' : '#ffd76a', `FUEL ${Math.round(ship.fuel)}`);
  bar(ctx, 480, 19, 130, 15, ship.hull / SHIP.hullMax, ship.hull < 30 ? '#ff7a5c' : '#7dff9e', `HULL ${Math.round(ship.hull)}`);
  bar(ctx, 630, 19, 130, 15, cargoUsed(ship) / SHIP.cargoMax, '#7fe7ff', `CARGO ${cargoUsed(ship)}/${SHIP.cargoMax}`);
  ctx.fillStyle = INK;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`◈ ${ship.credits.toLocaleString('en-US')} cr`, 1230, 21);
  ctx.fillStyle = MUTED;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`CHARTED ${world.charted.size} / ${DESTINATIONS.length}   MISSIONS ${world.missionsDone.size} / 12`, 1230, 40);
}

function drawLogPanel(ctx, world, full) {
  const w = full ? 760 : 330;
  const h = full ? 560 : 250;
  const x = full ? (VIEW.width - w) / 2 : 14;
  const y = full ? 110 : 66;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('— DISCOVERY LOG —', x + 14, y + 24);
  ctx.fillStyle = MUTED;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(full ? 'every find, newest first  ·  L to close' : `${world.log.length} entries  ·  L for the full log`, x + 14, y + 42);
  const entries = full ? world.log : world.log.slice(0, 7);
  ctx.font = '13px system-ui, sans-serif';
  let ly = y + 66;
  const lineH = full ? 22 : 19;
  const maxLines = full ? 20 : 7;
  for (let i = 0; i < Math.min(entries.length, maxLines); i++) {
    const e = entries[i];
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`SOL ${e.sol}`, x + 14, ly);
    ctx.fillStyle = INK;
    const text = e.text.length > (full ? 96 : 44) ? e.text.slice(0, full ? 96 : 44) + '…' : e.text;
    ctx.fillText(text, x + 66, ly);
    ly += lineH;
  }
  if (entries.length === 0) {
    ctx.fillStyle = MUTED;
    ctx.fillText('Nothing found yet. Fly to a destination and press E to scan.', x + 14, ly);
  }
  return { x, y, w, h };
}

function drawMissionTracker(ctx, world) {
  const current = world.missions.find((m) => !m.completed) ?? null;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(14, VIEW.height - 64, 470, 50, 8);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(current ? `MISSION ${world.missionsDone.size + 1}/12 — ${current.name}` : 'ALL MISSIONS COMPLETE', 28, VIEW.height - 42);
  ctx.fillStyle = INK;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(current ? current.goal : 'The Grand Survey is done. Well flown, Captain.', 28, VIEW.height - 22);
  ctx.fillStyle = MUTED;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD thrust · E scan · SPACE mine · F dock · Z map · L log · M missions', VIEW.width - 14, VIEW.height - 18);
}

function drawFlash(ctx, world) {
  if (!world.flash) return;
  const a = world.flash.t > 2.6 ? (3.2 - world.flash.t) / 0.6 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, a);
  ctx.font = '700 18px system-ui, sans-serif';
  const w = ctx.measureText(world.flash.text).width + 36;
  ctx.fillStyle = 'rgba(8, 14, 28, 0.9)';
  ctx.beginPath();
  ctx.roundRect((VIEW.width - w) / 2, 66, w, 40, 8);
  ctx.fill();
  ctx.strokeStyle = ACCENT;
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(world.flash.text, VIEW.width / 2, 87);
  ctx.restore();
}

function drawTitle(ctx, world, buttons) {
  ctx.fillStyle = 'rgba(3, 5, 10, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 54px system-ui, sans-serif';
  ctx.fillText('STARLIGHT SURVEY', VIEW.width / 2, 210);
  ctx.fillStyle = INK;
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('Chart the Veyl Reach — 24 worlds, 8 resources, 12 missions, 60 sols', VIEW.width / 2, 258);
  ctx.fillStyle = MUTED;
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'You are Captain of the survey ship Kestrel, with one expedition to map a sector',
    'nobody has charted: three suns, 24 destinations, and whatever lives between them.',
    '',
    'Fly with WASD or the arrow keys — or click a destination and the autopilot flies you.',
    'Press E to scan a world, hold SPACE to mine its resources, press F to dock at a station',
    'and sell your cargo. Fuel burns when you thrust; hull breaks in hazards. Chart all 24',
    'destinations before sol 60 and the Grand Survey is yours.',
  ];
  let y = 310;
  for (const line of lines) {
    ctx.fillText(line, VIEW.width / 2, y);
    y += 26;
  }
  const b = button(buttons, 'launch', VIEW.width / 2 - 130, 560, 260, 52, '▶  LAUNCH EXPEDITION');
  drawButton(ctx, b, true);
  ctx.fillStyle = MUTED;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('or press Enter', VIEW.width / 2, 640);
}

function drawTrade(ctx, world, buttons) {
  const station = destinationById(world.dockedAt);
  ctx.fillStyle = 'rgba(3, 5, 10, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 620;
  const h = 560;
  const x = (VIEW.width - w) / 2;
  const y = 100;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`⚓ ${station ? station.name.toUpperCase() : 'STATION'} — TRADE`, x + 24, y + 38);
  ctx.fillStyle = INK;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`Credits: ${world.ship.credits.toLocaleString('en-US')} cr`, x + 24, y + 66);
  ctx.fillStyle = MUTED;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Sell cargo at market price · fuel 2 cr/unit · hull repair 3 cr/point', x + 24, y + 88);

  // Cargo rows with a SELL button each.
  let ry = y + 116;
  ctx.font = '14px system-ui, sans-serif';
  let anyCargo = false;
  for (const key of Object.keys(world.ship.cargo)) {
    const units = world.ship.cargo[key];
    if (units <= 0) continue;
    anyCargo = true;
    const res = RESOURCES[key];
    ctx.fillStyle = res.color;
    ctx.fillText(`◈ ${res.name}`, x + 24, ry);
    ctx.fillStyle = INK;
    ctx.fillText(`${units} units`, x + 260, ry);
    ctx.fillStyle = '#7dff9e';
    ctx.fillText(`${res.price} cr each`, x + 360, ry);
    const b = button(buttons, `sell:${key}`, x + 470, ry - 17, 110, 30, `SELL +${units * res.price} cr`);
    drawButton(ctx, b, false);
    ry += 42;
  }
  if (!anyCargo) {
    ctx.fillStyle = MUTED;
    ctx.fillText('Cargo hold is empty — mine a resource site first (hold SPACE near one).', x + 24, ry);
    ry += 42;
  }

  // Fuel and repair.
  ry += 8;
  ctx.fillStyle = INK;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('Services', x + 24, ry);
  ry += 34;
  const fuelMissing = Math.ceil(SHIP.fuelMax - world.ship.fuel);
  const fuelCost = fuelMissing * 2;
  ctx.fillStyle = INK;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`Fuel ${Math.round(world.ship.fuel)} / 100`, x + 24, ry);
  if (fuelMissing > 0) {
    const b = button(buttons, 'fuel', x + 260, ry - 17, 200, 30, `REFUEL +${fuelMissing}  (${fuelCost} cr)`);
    drawButton(ctx, b, world.ship.credits >= fuelCost);
  } else {
    ctx.fillStyle = '#7dff9e';
    ctx.fillText('Tank full.', x + 260, ry);
  }
  ry += 42;
  const hullMissing = Math.ceil(SHIP.hullMax - world.ship.hull);
  const hullCost = hullMissing * 3;
  ctx.fillStyle = INK;
  ctx.fillText(`Hull ${Math.round(world.ship.hull)} / 100`, x + 24, ry);
  if (hullMissing > 0) {
    const b = button(buttons, 'repair', x + 260, ry - 17, 200, 30, `REPAIR +${hullMissing}  (${hullCost} cr)`);
    drawButton(ctx, b, world.ship.credits >= hullCost);
  } else {
    ctx.fillStyle = '#7dff9e';
    ctx.fillText('Hull sound.', x + 260, ry);
  }
  const leave = button(buttons, 'undock', x + w / 2 - 90, y + h - 58, 180, 40, 'UNDOCK  (F)');
  drawButton(ctx, leave, true);
}

function drawMissionsPanel(ctx, world) {
  ctx.fillStyle = 'rgba(3, 5, 10, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 680;
  const h = 560;
  const x = (VIEW.width - w) / 2;
  const y = 100;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('— MISSIONS —', x + 24, y + 40);
  ctx.fillStyle = MUTED;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`${world.missionsDone.size} of 12 complete  ·  M to close`, x + 24, y + 62);
  let ry = y + 96;
  ctx.font = '14px system-ui, sans-serif';
  for (const m of world.missions) {
    ctx.fillStyle = m.completed ? '#7dff9e' : INK;
    ctx.fillText(m.completed ? '✓' : '○', x + 24, ry);
    ctx.fillStyle = m.completed ? MUTED : INK;
    ctx.fillText(`${m.name} — ${m.goal}`, x + 52, ry);
    ctx.fillStyle = '#ffd76a';
    ctx.textAlign = 'right';
    ctx.fillText(`+${m.reward} cr`, x + w - 24, ry);
    ctx.textAlign = 'left';
    ry += 34;
  }
}

function drawEnd(ctx, world, won, buttons) {
  ctx.fillStyle = 'rgba(3, 5, 10, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dff9e' : '#ff7a5c';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText(won ? '★ GRAND SURVEY COMPLETE ★' : 'EXPEDITION OVER', VIEW.width / 2, 150);
  ctx.fillStyle = INK;
  ctx.font = '18px system-ui, sans-serif';
  if (won) {
    ctx.fillText('All 24 destinations charted. The Veyl Reach is mapped — every world, every wreck, every wonder.', VIEW.width / 2, 196);
  } else if (world.over?.kind === 'lost') {
    ctx.fillText(`The Kestrel was lost in ${world.over.hazard ? HAZARDS[world.over.hazard].name : 'the dark'} at ${world.over.where ?? 'an unknown place'}.`, VIEW.width / 2, 196);
  } else {
    ctx.fillText(`Sol ${GAME.solLimit} passed and the expedition was recalled — the Reach stays half-mapped.`, VIEW.width / 2, 196);
  }
  // Stats row.
  const stats = [
    ['DESTINATIONS CHARTED', `${world.charted.size} / 24`],
    ['MISSIONS COMPLETE', `${world.missionsDone.size} / 12`],
    ['RESOURCES MINED', `${world.stats.mined}`],
    ['CREDITS EARNED', `${world.stats.earned.toLocaleString('en-US')} cr`],
    ['FINAL BALANCE', `${world.ship.credits.toLocaleString('en-US')} cr`],
    ['SOLS FLOWN', `${Math.min(world.sol, GAME.solLimit)}`],
  ];
  let sx = VIEW.width / 2 - 480;
  ctx.font = '700 13px system-ui, sans-serif';
  for (const [label, value] of stats) {
    ctx.fillStyle = MUTED;
    ctx.fillText(label, sx + 80, 260);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(value, sx + 80, 296);
    ctx.font = '700 13px system-ui, sans-serif';
    sx += 160;
  }
  // The log, so the end of the expedition reads as a story.
  const lw = 760;
  const lx = (VIEW.width - lw) / 2;
  const ly = 320;
  const lh = 340;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(lx, ly, lw, lh, 8);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('— DISCOVERY LOG —', lx + 14, ly + 26);
  ctx.font = '13px system-ui, sans-serif';
  let logY = ly + 54;
  for (const e of world.log.slice(0, 12)) {
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`SOL ${e.sol}`, lx + 14, logY);
    ctx.fillStyle = INK;
    const text = e.text.length > 92 ? e.text.slice(0, 92) + '…' : e.text;
    ctx.fillText(text, lx + 66, logY);
    logY += 22;
  }
  if (world.log.length === 0) {
    ctx.fillStyle = MUTED;
    ctx.fillText('Nothing found — the Reach keeps its secrets.', lx + 14, logY);
  }
  const b = button(buttons, 'restart', VIEW.width / 2 - 110, 700, 220, 44, '↻  FLY AGAIN  (R)');
  drawButton(ctx, b, true);
}

/** Draw one frame. Returns the clickable buttons for this frame. */
export function render(ctx, world, bg, t) {
  const buttons = [];
  const z = world.zoomedOut ? 0.45 : 1;
  const cam = world.cam;

  // Sector background, blitted as a window of the pre-rendered canvas.
  const sx0 = cam.x - VIEW.width / 2 / z;
  const sy0 = cam.y - VIEW.height / 2 / z;
  ctx.fillStyle = '#04060d';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.drawImage(bg, sx0, sy0, VIEW.width / z, VIEW.height / z, 0, 0, VIEW.width, VIEW.height);

  const toScreen = (wx, wy) => [(wx - cam.x) * z + VIEW.width / 2, (wy - cam.y) * z + VIEW.height / 2];

  // Suns, then destinations, then the nav line, then the ship.
  for (const s of STARS) {
    const [sx, sy] = toScreen(s.x, s.y);
    drawStar(ctx, s, sx, sy, z, t);
  }
  for (const d of DESTINATIONS) {
    const [sx, sy] = toScreen(d.x, d.y);
    if (sx < -120 || sx > VIEW.width + 120 || sy < -120 || sy > VIEW.height + 120) continue;
    drawDestination(ctx, d, sx, sy, z, world, t);
  }
  if (world.target) {
    const dest = destinationById(world.target);
    if (dest) {
      const [tx, ty] = toScreen(dest.x, dest.y);
      const [hx, hy] = toScreen(world.ship.x, world.ship.y);
      ctx.strokeStyle = 'rgba(255, 215, 106, 0.55)';
      ctx.setLineDash([4, 7]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  const [hx, hy] = toScreen(world.ship.x, world.ship.y);
  drawShip(ctx, world, hx, hy, z, t);

  // HUD + log + mission tracker on play screens.
  if (world.screen !== SCREEN_TITLE) drawHud(ctx, world);
  if (world.screen === SCREEN_PLAY || world.screen === SCREEN_LOG || world.screen === SCREEN_MISSIONS) {
    drawLogPanel(ctx, world, false);
    drawMissionTracker(ctx, world);
  }
  // The flash banner belongs to the play screen; a panel open over it
  // would slice it in half.
  if (world.screen === SCREEN_PLAY) drawFlash(ctx, world);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world, buttons);
  if (world.screen === SCREEN_TRADE) drawTrade(ctx, world, buttons);
  if (world.screen === SCREEN_LOG) drawLogPanel(ctx, world, true);
  if (world.screen === SCREEN_MISSIONS) drawMissionsPanel(ctx, world);
  if (world.screen === SCREEN_OVER) drawEnd(ctx, world, false, buttons);
  if (world.screen === SCREEN_WIN) drawEnd(ctx, world, true, buttons);

  // Sector-view hint, at the bottom centre where the flash banner never is.
  if (world.screen === SCREEN_PLAY && world.zoomedOut) {
    ctx.fillStyle = 'rgba(220,232,255,0.75)';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SECTOR MAP — press Z to zoom back to your ship', VIEW.width / 2, VIEW.height - 78);
  }
  return buttons;
}
