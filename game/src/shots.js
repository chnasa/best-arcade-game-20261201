// VOID LANTERN — scripted screenshot states. Each shot name maps to
// one frozen world state so the four screenshots are reproducible
// from a URL alone: ?shot=start&seed=7, ?shot=play&seed=7, and so
// on. Positions come from the world's seeded RNG in a fixed order,
// so the same seed always draws the same frame. Nothing here runs
// the live game loop; it only arranges entities and HUD numbers.

import { CONFIG } from './config.js';
import { range, intRange } from './random.js';
import { startRun, beginWave, offerUpgrades } from './world.js';

export const SHOT_NAMES = ['start', 'play', 'upgrade', 'gameover'];

function scatterOrbs(world, count) {
  for (let i = 0; i < count; i++) {
    world.orbs.push({
      x: range(world.rng, 90, CONFIG.width - 90),
      y: range(world.rng, 110, CONFIG.height - 90),
      vx: range(world.rng, -20, 20),
      vy: range(world.rng, -20, 20),
      radius: CONFIG.orb.radius,
      age: range(world.rng, 0, 4),
      lifetime: CONFIG.orb.lifetime,
      pulse: range(world.rng, 0, Math.PI * 2),
    });
  }
}

function scatterWisps(world, specs) {
  for (const type of specs) {
    world.wisps.push({
      type,
      x: range(world.rng, 120, CONFIG.width - 120),
      y: range(world.rng, 120, CONFIG.height - 120),
      vx: range(world.rng, -40, 40),
      vy: range(world.rng, -40, 40),
      radius: CONFIG.wisp.radius,
      hp: 1,
      wobble: range(world.rng, 0, Math.PI * 2),
      orbitCentre: { x: CONFIG.width / 2, y: CONFIG.height / 2 },
      orbitAngle: range(world.rng, 0, Math.PI * 2),
      orbitRadius: range(world.rng, 110, 190),
      flash: 0,
    });
  }
}

function scatterBolts(world, count) {
  for (let i = 0; i < count; i++) {
    const a = range(world.rng, 0, Math.PI * 2);
    world.bolts.push({
      x: range(world.rng, 300, CONFIG.width - 300),
      y: range(world.rng, 200, CONFIG.height - 200),
      vx: Math.cos(a) * CONFIG.player.bulletSpeed,
      vy: Math.sin(a) * CONFIG.player.bulletSpeed,
      damage: 1,
      radius: CONFIG.player.bulletRadius,
      life: 0.7,
    });
  }
}

function scatterParticles(world, count, cx, cy) {
  for (let i = 0; i < count; i++) {
    const a = range(world.rng, 0, Math.PI * 2);
    const s = range(world.rng, 40, 200);
    world.particles.push({
      x: cx + range(world.rng, -30, 30),
      y: cy + range(world.rng, -30, 30),
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: range(world.rng, 0.3, 0.8),
      maxLife: 0.8,
      size: range(world.rng, 2, 5),
      color: i % 2 ? CONFIG.colours.wispBody : CONFIG.colours.lanternCore,
    });
  }
}

// Title screen: the lantern idles in a drifting field of orbs and
// wisps behind the title overlay, best score on display.
function shotStart(world) {
  world.phase = 'title';
  world.time = 8.0;
  world.best = 1250;
  world.player.x = CONFIG.width / 2;
  world.player.y = 430;
  world.player.aim = -Math.PI / 2;
  scatterOrbs(world, 7);
  scatterWisps(world, ['chaser', 'weaver', 'chaser']);
}

// Mid-action, wave 2: score and combo on the board, a contract in
// progress, wisps closing in, bolts in flight, one orb sitting in
// the red 3x ring beside a wisp.
function shotPlay(world) {
  startRun(world);
  world.time = 42.6;
  world.wave = 2;
  world.score = 1250;
  world.combo = 3;
  world.comboTimer = 1.8;
  world.comboBest = 3;
  world.lives = 3;
  world.waveState = 'fighting';
  world.spawnQueue = ['weaver', 'chaser'];
  world.contract = CONFIG.contracts[1];
  world.contractProgress = 5;
  world.player.x = 430;
  world.player.y = 380;
  world.player.vx = 120;
  world.player.vy = -40;
  world.player.aim = 0.5;
  world.banner = null;
  scatterOrbs(world, 8);
  // Force one orb to sit inside a wisp's risk ring: the 3x moment.
  if (world.wisps.length === 0) scatterWisps(world, ['chaser', 'weaver', 'chaser', 'orbiter', 'chaser', 'weaver']);
  const anchor = world.wisps[1];
  world.orbs[0].x = anchor.x + 60;
  world.orbs[0].y = anchor.y + 30;
  scatterBolts(world, 3);
  scatterParticles(world, 10, 700, 300);
  world.popups.push({
    x: 700, y: 300,
    text: '+90 x3', life: 0.7, maxLife: 0.9,
    color: CONFIG.colours.lanternCore,
  });
}

// Between waves: three upgrade cards, the middle one hovered, wave 2
// just cleared.
function shotUpgrade(world) {
  startRun(world);
  world.time = 5.0;
  world.wave = 2;
  world.score = 1840;
  world.lives = 3;
  world.stats.orbs = 19;
  world.stats.kills = 11;
  world.stats.wavesCleared = 2;
  world.phase = 'upgrade';
  world.banner = null;
  offerUpgrades(world);
  // Deterministic offer for the screenshot: the three classic picks.
  world.offered = [
    CONFIG.upgrades[0],
    CONFIG.upgrades[1],
    CONFIG.upgrades[2],
  ];
  world.hoverCard = 1;
  scatterOrbs(world, 4);
}

// Game over: final score, cause, tip, and the run's stats.
function shotGameOver(world) {
  startRun(world);
  world.time = 6.68; // blink phase where PRESS R reads at full alpha
  world.wave = 3;
  world.score = 2480;
  world.best = 2480;
  world.lives = 0;
  world.comboBest = 4;
  world.stats = {
    orbs: 34, kills: 18, shots: 96, hits: 61,
    wavesCleared: 2, timeSurvived: 187,
  };
  world.player.alive = false;
  world.player.x = 640;
  world.player.y = 360;
  world.phase = 'gameover';
  world.banner = null;
  world.death = {
    cause: 'wisp',
    tip: CONFIG.deathTips.wisp,
  };
  scatterWisps(world, ['chaser', 'weaver', 'chaser']);
  scatterParticles(world, 18, 640, 360);
}

const SHOTS = { start: shotStart, play: shotPlay, upgrade: shotUpgrade, gameover: shotGameOver };

// Apply a named shot to a fresh world. Throws on an unknown name so
// a typo in a screenshot URL fails loudly instead of silently
// rendering the title screen.
export function applyShot(world, name) {
  const shot = SHOTS[name];
  if (!shot) throw new Error(`unknown shot: ${name} (want one of ${SHOT_NAMES.join(', ')})`);
  shot(world);
}
