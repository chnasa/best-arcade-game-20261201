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
      dasherState: 'stalk',
      dasherTimer: 1.0,
      lungeX: 0,
      lungeY: 0,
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
  world.player.y = 590;
  world.player.aim = -Math.PI / 2;
  scatterOrbs(world, 12);
  scatterWisps(world, ['chaser', 'weaver', 'chaser', 'orbiter', 'weaver', 'dasher']);
  // Keep the title text block clear: any orb/wisp that landed on
  // the subtitle lines is pushed to the left/right margin instead.
  // The rect is generous because a risk orb's "3x" label sits ~40px
  // above the orb itself and can strike a line the orb clears.
  for (const list of [world.orbs, world.wisps]) {
    for (const e of list) {
      if (e.x > 350 && e.x < 930 && e.y > 230 && e.y < 470) {
        e.x = e.x < 640 ? 170 : 1110;
      }
    }
  }
}

// Mid-action, wave 3: score and combo on the board, a contract in
// progress, wisps closing in, bolts in flight, orbs everywhere —
// the frame must read as a fight already happening, not a calm arena.
function shotPlay(world) {
  startRun(world);
  world.time = 42.6;
  world.wave = 3;
  world.score = 1250;
  world.combo = 3;
  world.comboTimer = 1.8;
  world.comboBest = 3;
  world.lives = 3;
  world.waveState = 'fighting';
  world.spawnQueue = ['weaver', 'chaser', 'dasher'];
  world.contract = CONFIG.contracts[1];
  world.contractProgress = 5;
  world.player.x = 640;
  world.player.y = 600;
  world.player.vx = 120;
  world.player.vy = -40;
  world.player.aim = 0.5;
  world.banner = null;
  scatterOrbs(world, 16);
  // Ten wisps of four types, one dasher frozen mid-telegraph so its
  // aim line shows in the shot.
  scatterWisps(world, ['chaser', 'weaver', 'chaser', 'orbiter', 'chaser', 'weaver', 'dasher', 'orbiter', 'weaver', 'chaser']);
  const dasher = world.wisps.find((w) => w.type === 'dasher');
  if (dasher) {
    // Park the dasher in the open upper-right arena with a long,
    // clear aim line down to the player — the telegraph must read
    // at thumbnail size, not hide inside the orb cluster.
    dasher.x = 920;
    dasher.y = 280;
    dasher.dasherState = 'telegraph';
    dasher.dasherTimer = 0.5;
    // Keep the other wisps from piling onto the dasher's spot.
    for (const w of world.wisps) {
      if (w !== dasher && Math.hypot(w.x - dasher.x, w.y - dasher.y) < 70) {
        w.x = Math.min(CONFIG.width - 120, Math.max(120, w.x + 140));
        w.y = Math.min(CONFIG.height - 120, Math.max(120, w.y - 90));
      }
    }
  }
  const anchor = world.wisps[1];
  world.orbs[0].x = anchor.x + 60;
  world.orbs[0].y = anchor.y + 30;
  // Clear a pocket around the player: any orb that landed within
  // 150px of the ship is shoved sideways so no yellow orb can sit
  // on top of the lantern and camouflage it.
  for (const orb of world.orbs) {
    if (Math.hypot(orb.x - world.player.x, orb.y - world.player.y) < 150) {
      orb.x = Math.min(CONFIG.width - 90, Math.max(90,
        orb.x + (orb.x < world.player.x ? -210 : 210)));
    }
  }
  scatterBolts(world, 8);
  scatterParticles(world, 22, 700, 300);
  scatterParticles(world, 14, 950, 480);
  world.popups.push({
    x: 700, y: 300,
    text: '+90 x3', life: 0.7, maxLife: 0.9,
    color: CONFIG.colours.lanternCore,
  });
  world.popups.push({
    x: 950, y: 480,
    text: '+25', life: 0.6, maxLife: 0.9,
    color: CONFIG.colours.text,
  });
  world.popups.push({
    x: 430, y: 300,
    text: '+150', life: 0.8, maxLife: 0.9,
    color: CONFIG.colours.good,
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
  scatterOrbs(world, 8);
  scatterWisps(world, ['weaver', 'chaser', 'orbiter']);
  scatterParticles(world, 12, 640, 200);
  // Keep the three cards clean: anything that landed on the card
  // band is pushed above or below it, never onto a card.
  for (const list of [world.orbs, world.wisps]) {
    for (const e of list) {
      if (e.x > 140 && e.x < 1140 && e.y > 230 && e.y < 460) {
        e.y = e.y < 345 ? 170 : 600;
      }
    }
  }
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
  scatterWisps(world, ['chaser', 'weaver', 'chaser', 'dasher', 'orbiter']);
  scatterOrbs(world, 6);
  scatterParticles(world, 30, 640, 360);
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
