// VOID LANTERN — world state and rules. This module owns every
// entity (player, orbs, wisps, bolts, particles, popups), the wave
// machine, the per-wave contract, the combo multiplier, lives and
// upgrades. It never touches the DOM or the canvas: updateWorld takes
// input + a fixed timestep and returns the list of sound names the
// audio module should play. Rendering lives in render.js.

import { CONFIG } from './config.js';
import { makeRng, range, intRange, pick, shuffled, angle } from './random.js';

const TAU = Math.PI * 2;

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    rng,
    phase: 'title',
    time: 0,
    player: freshPlayer(),
    orbs: [],
    wisps: [],
    bolts: [],
    particles: [],
    popups: [],
    score: 0,
    best: 0,
    combo: 0,
    comboTimer: 0,
    comboBest: 0,
    lives: CONFIG.player.startLives,
    wave: 0,
    waveState: 'idle',
    spawnQueue: [],
    spawnTimer: 0,
    orbTimer: 0,
    contract: null,
    contractProgress: 0,
    contractDone: false,
    contractFailed: false,
    offered: [],
    takenUpgrades: [],
    fireRate: CONFIG.player.fireCooldown,
    magnetRadius: CONFIG.player.magnetRadius,
    moveSpeed: CONFIG.player.maxSpeed,
    twinShot: false,
    boltDamage: 1,
    boltRadius: CONFIG.player.bulletRadius,
    stats: freshStats(),
    death: null,
    trauma: 0,
    hitstop: 0,
    flash: 0,
    banner: null,
    intermission: 0,
    waveHits: 0,
  };
  return world;
}

function freshPlayer() {
  return {
    x: CONFIG.width / 2,
    y: CONFIG.height / 2,
    vx: 0,
    vy: 0,
    radius: CONFIG.player.radius,
    aim: -Math.PI / 2,
    fireTimer: 0,
    invuln: 0,
    alive: true,
  };
}

function freshStats() {
  return { orbs: 0, kills: 0, shots: 0, hits: 0, wavesCleared: 0, timeSurvived: 0 };
}

// ---- run lifecycle -------------------------------------------------------

export function startRun(world) {
  world.phase = 'playing';
  world.time = 0;
  world.player = freshPlayer();
  world.orbs = [];
  world.wisps = [];
  world.bolts = [];
  world.particles = [];
  world.popups = [];
  world.score = 0;
  world.combo = 0;
  world.comboTimer = 0;
  world.comboBest = 0;
  world.lives = CONFIG.player.startLives;
  world.wave = 0;
  world.takenUpgrades = [];
  world.fireRate = CONFIG.player.fireCooldown;
  world.magnetRadius = CONFIG.player.magnetRadius;
  world.moveSpeed = CONFIG.player.maxSpeed;
  world.twinShot = false;
  world.boltDamage = 1;
  world.boltRadius = CONFIG.player.bulletRadius;
  world.stats = freshStats();
  world.death = null;
  world.trauma = 0;
  world.hitstop = 0;
  world.flash = 0;
  world.banner = null;
  world.contract = null;
  beginWave(world, 1);
}

export function beginWave(world, number) {
  world.wave = number;
  world.waveState = 'spawning';
  world.waveHits = 0;
  world.spawnQueue = buildSpawnQueue(world, number);
  world.spawnTimer = 0.4;
  world.orbTimer = 0.2;
  world.contract = CONFIG.contracts[(number - 1) % CONFIG.contracts.length];
  world.contractProgress = 0;
  world.contractDone = false;
  world.contractFailed = false;
  world.banner = {
    text: `WAVE ${number}`,
    sub: world.contract.label,
    timer: 2.2,
  };
  // Seed the arena with a few orbs so the first decision is immediate.
  for (let i = 0; i < 5; i++) spawnOrb(world);
}

// A wave is a staged queue of wisp types. Early waves are chasers
// only; weavers join at wave 2, orbiters at wave 3, and the mix grows
// heavier as the count rises — escalation is a new pattern, not just
// a bigger number.
function buildSpawnQueue(world, number) {
  const count = CONFIG.wave.baseCount + CONFIG.wave.perWave * number;
  const queue = [];
  for (let i = 0; i < count; i++) {
    let type = 'chaser';
    const roll = world.rng();
    if (number >= 3 && roll < 0.15) type = 'dasher';
    else if (number >= 3 && roll < 0.35) type = 'orbiter';
    else if (number >= 2 && roll < 0.55) type = 'weaver';
    queue.push(type);
  }
  return shuffled(world.rng, queue);
}

function spawnWisp(world, type) {
  const edge = intRange(world.rng, 0, 3);
  const m = CONFIG.wisp.spawnEdge;
  let x = 0;
  let y = 0;
  if (edge === 0) { x = range(world.rng, m, CONFIG.width - m); y = m; }
  if (edge === 1) { x = range(world.rng, m, CONFIG.width - m); y = CONFIG.height - m; }
  if (edge === 2) { x = m; y = range(world.rng, m, CONFIG.height - m); }
  if (edge === 3) { x = CONFIG.width - m; y = range(world.rng, m, CONFIG.height - m); }
  world.wisps.push({
    type,
    x, y,
    vx: 0, vy: 0,
    radius: CONFIG.wisp.radius,
    hp: 1,
    wobble: range(world.rng, 0, TAU),
    orbitCentre: { x: world.player.x, y: world.player.y },
    orbitAngle: angle(world.rng),
    orbitRadius: range(world.rng, 110, 190),
    flash: 0,
    // Dasher cycle: stalk (drift) -> telegraph (aim line, 0.7s) ->
    // lunge (fast straight dash) -> stalk again.
    dasherState: 'stalk',
    dasherTimer: range(world.rng, 0.8, 1.6),
    lungeX: 0,
    lungeY: 0,
  });
}

function spawnOrb(world) {
  if (world.orbs.length >= CONFIG.orb.maxAlive) return;
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 12; tries++) {
    x = range(world.rng, 70, CONFIG.width - 70);
    y = range(world.rng, 90, CONFIG.height - 70);
    const d = Math.hypot(x - world.player.x, y - world.player.y);
    if (d > 170) break;
  }
  world.orbs.push({
    x, y,
    vx: range(world.rng, -CONFIG.orb.drift, CONFIG.orb.drift),
    vy: range(world.rng, -CONFIG.orb.drift, CONFIG.orb.drift),
    radius: CONFIG.orb.radius,
    age: 0,
    lifetime: CONFIG.orb.lifetime,
    pulse: range(world.rng, 0, TAU),
  });
}

// ---- upgrades ------------------------------------------------------------

export function offerUpgrades(world) {
  const pool = CONFIG.upgrades.filter((u) => {
    if (u.id === 'life' && world.lives >= CONFIG.player.maxLives) return false;
    if (u.id === 'twin' && world.twinShot) return false;
    return true;
  });
  world.offered = shuffled(world.rng, pool).slice(0, 3);
}

export function applyUpgrade(world, index) {
  const pickUp = world.offered[index];
  if (!pickUp) return null;
  world.takenUpgrades.push(pickUp.id);
  if (pickUp.id === 'rapid') world.fireRate = Math.max(0.08, world.fireRate * 0.75);
  if (pickUp.id === 'magnet') world.magnetRadius *= 1.6;
  if (pickUp.id === 'life') world.lives = Math.min(CONFIG.player.maxLives, world.lives + 1);
  if (pickUp.id === 'twin') world.twinShot = true;
  if (pickUp.id === 'swift') world.moveSpeed *= 1.15;
  if (pickUp.id === 'wide') { world.boltDamage = 2; world.boltRadius = 7; }
  world.offered = [];
  world.phase = 'playing';
  beginWave(world, world.wave + 1);
  return pickUp;
}

// ---- scoring ---------------------------------------------------------------

function awardScore(world, base, x, y) {
  if (world.comboTimer > 0) world.combo = Math.min(world.combo + 1, CONFIG.combo.maxMultiplier);
  else world.combo = 1;
  world.comboTimer = CONFIG.combo.windowSeconds;
  world.comboBest = Math.max(world.comboBest, world.combo);
  const gained = base * world.combo;
  world.score += gained;
  world.popups.push({
    x, y,
    text: `+${gained}${world.combo > 1 ? ' x' + world.combo : ''}`,
    life: 0.9,
    maxLife: 0.9,
    color: world.combo > 1 ? CONFIG.colours.lanternCore : CONFIG.colours.text,
  });
  return gained;
}

function contractBump(world, kind, amount) {
  if (!world.contract || world.contractDone || world.contractFailed) return false;
  if (world.contract.kind !== kind) return false;
  if (kind === 'combo') {
    if (world.combo >= world.contract.target) return finishContract(world);
    return false;
  }
  world.contractProgress += amount;
  if (world.contractProgress >= world.contract.target) return finishContract(world);
  return false;
}

function finishContract(world) {
  world.contractDone = true;
  world.score += CONFIG.wave.contractBonus;
  world.popups.push({
    x: CONFIG.width / 2,
    y: 150,
    text: `CONTRACT COMPLETE  +${CONFIG.wave.contractBonus}`,
    life: 1.6,
    maxLife: 1.6,
    color: CONFIG.colours.good,
  });
  return true;
}

// ---- combat ----------------------------------------------------------------

function fireBolt(world) {
  const p = world.player;
  const aim = p.aim;
  const speed = CONFIG.player.bulletSpeed;
  const spawnOne = (offset) => {
    const perp = aim + Math.PI / 2;
    world.bolts.push({
      x: p.x + Math.cos(aim) * 22 + Math.cos(perp) * offset,
      y: p.y + Math.sin(aim) * 22 + Math.sin(perp) * offset,
      vx: Math.cos(aim) * speed,
      vy: Math.sin(aim) * speed,
      damage: world.boltDamage,
      radius: world.boltRadius,
      life: 0.9,
    });
  };
  if (world.twinShot) {
    spawnOne(-8);
    spawnOne(8);
  } else {
    spawnOne(0);
  }
  world.stats.shots += 1;
  p.fireTimer = world.fireRate;
}

function killWisp(world, index, sounds) {
  const wisp = world.wisps[index];
  world.wisps.splice(index, 1);
  world.stats.kills += 1;
  awardScore(world, CONFIG.wisp.killValue, wisp.x, wisp.y);
  burst(world, wisp.x, wisp.y, CONFIG.colours.wispBody, 14, 170);
  world.trauma = Math.min(1, world.trauma + 0.18);
  world.hitstop = Math.max(world.hitstop, 0.045);
  sounds.push('wispDie');
  contractBump(world, 'kills', 1);
  contractBump(world, 'combo', 0);
}

function hurtPlayer(world, wisp, sounds) {
  const p = world.player;
  if (p.invuln > 0 || world.phase !== 'playing') return;
  world.lives -= 1;
  world.waveHits += 1;
  world.combo = 0;
  world.comboTimer = 0;
  if (world.contract && world.contract.kind === 'nohit') world.contractFailed = true;
  p.invuln = CONFIG.player.invulnerableSeconds;
  const dx = p.x - wisp.x;
  const dy = p.y - wisp.y;
  const d = Math.hypot(dx, dy) || 1;
  p.vx += (dx / d) * 420;
  p.vy += (dy / d) * 420;
  world.trauma = Math.min(1, world.trauma + 0.7);
  world.hitstop = Math.max(world.hitstop, 0.12);
  world.flash = 0.55;
  burst(world, p.x, p.y, CONFIG.colours.lanternCore, 26, 260);
  sounds.push('hit');
  if (world.lives <= 0) endRun(world, sounds);
}

function endRun(world, sounds) {
  world.phase = 'gameover';
  world.player.alive = false;
  const near = world.wisps.filter((w) => Math.hypot(w.x - world.player.x, w.y - world.player.y) < 220).length;
  const cause = near >= 3 ? 'swarm' : 'wisp';
  world.death = {
    cause,
    tip: CONFIG.deathTips[cause],
  };
  world.best = Math.max(world.best, world.score);
  sounds.push('gameover');
  burst(world, world.player.x, world.player.y, CONFIG.colours.lanternCore, 40, 320);
}

// ---- particles ---------------------------------------------------------------

function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    if (world.particles.length >= 240) return;
    const a = angle(world.rng);
    const s = range(world.rng, speed * 0.3, speed);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: range(world.rng, 0.35, 0.8),
      maxLife: 0.8,
      size: range(world.rng, 2, 5),
      color,
    });
  }
}

// ---- per-frame update ---------------------------------------------------------

export function updateWorld(world, input, dt, sounds) {
  // Hit-stop freezes the world but the frame keeps rendering.
  if (world.hitstop > 0) {
    world.hitstop -= dt;
    return;
  }
  world.time += dt;
  world.stats.timeSurvived += dt;
  if (world.trauma > 0) world.trauma = Math.max(0, world.trauma - dt * 1.2);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 2.2);
  if (world.banner && world.banner.timer > 0) world.banner.timer -= dt;
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }
  updateParticles(world, dt);
  updatePopups(world, dt);
  if (world.phase !== 'playing') return;

  const p = world.player;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.fireTimer > 0) p.fireTimer -= dt;

  // Aim follows the mouse; the ship turns toward it every frame.
  p.aim = Math.atan2(input.mouse.y - p.y, input.mouse.x - p.x);

  // Movement: acceleration + drag, clamped inside the arena.
  const mv = input.move;
  p.vx += mv.x * CONFIG.player.accel * dt;
  p.vy += mv.y * CONFIG.player.accel * dt;
  const drag = Math.max(0, 1 - CONFIG.player.drag * dt);
  p.vx *= drag;
  p.vy *= drag;
  const speed = Math.hypot(p.vx, p.vy);
  const cap = world.moveSpeed;
  if (speed > cap) {
    p.vx = (p.vx / speed) * cap;
    p.vy = (p.vy / speed) * cap;
  }
  p.x = clamp(p.x + p.vx * dt, CONFIG.arenaMargin, CONFIG.width - CONFIG.arenaMargin);
  p.y = clamp(p.y + p.vy * dt, CONFIG.arenaMargin, CONFIG.height - CONFIG.arenaMargin);

  if (input.firing && p.fireTimer <= 0) {
    fireBolt(world);
    sounds.push('shoot');
  }

  // Wave spawner: bursts of up to 3 wisps, then the fighting state.
  if (world.waveState === 'spawning') {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      const burstCount = Math.min(3, world.spawnQueue.length);
      for (let i = 0; i < burstCount; i++) spawnWisp(world, world.spawnQueue.shift());
      world.spawnTimer = CONFIG.wisp.burstGap;
      if (world.spawnQueue.length === 0) world.waveState = 'fighting';
    }
  }

  // Orbs keep arriving while the wave runs.
  world.orbTimer -= dt;
  if (world.orbTimer <= 0) {
    spawnOrb(world);
    world.orbTimer = CONFIG.orb.spawnInterval;
  }

  updateOrbs(world, dt, sounds);
  updateWisps(world, dt);
  updateBolts(world, dt, sounds);
  checkPlayerHits(world, sounds);
  checkWaveClear(world, sounds);
}

function updateOrbs(world, dt, sounds) {
  const p = world.player;
  for (let i = world.orbs.length - 1; i >= 0; i--) {
    const orb = world.orbs[i];
    orb.age += dt;
    orb.pulse += dt * 3;
    if (orb.age > orb.lifetime) {
      world.orbs.splice(i, 1);
      continue;
    }
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    if (orb.x < 50 || orb.x > CONFIG.width - 50) orb.vx *= -1;
    if (orb.y < 70 || orb.y > CONFIG.height - 50) orb.vy *= -1;
    // Magnet: orbs inside the pickup radius drift toward the lantern.
    const dx = p.x - orb.x;
    const dy = p.y - orb.y;
    const d = Math.hypot(dx, dy);
    if (d < world.magnetRadius && d > 1) {
      const pull = 520 * (1 - d / world.magnetRadius);
      orb.x += (dx / d) * pull * dt;
      orb.y += (dy / d) * pull * dt;
    }
    // Collect.
    if (d < p.radius + orb.radius + 6) {
      const risky = world.wisps.some((w) => Math.hypot(w.x - orb.x, w.y - orb.y) < CONFIG.orb.riskDistance);
      const value = risky ? CONFIG.orb.riskValue : CONFIG.orb.baseValue;
      awardScore(world, value, orb.x, orb.y);
      world.stats.orbs += 1;
      burst(world, orb.x, orb.y, risky ? CONFIG.colours.orbRisk : CONFIG.colours.orb, 8, 120);
      world.orbs.splice(i, 1);
      sounds.push(risky ? 'risk' : 'pickup');
      contractBump(world, 'orbs', 1);
      contractBump(world, 'combo', 0);
    }
  }
}

function updateWisps(world, dt) {
  const p = world.player;
  for (const wisp of world.wisps) {
    wisp.wobble += dt * 2;
    wisp.flash = Math.max(0, wisp.flash - dt * 6);
    const dx = p.x - wisp.x;
    const dy = p.y - wisp.y;
    const d = Math.hypot(dx, dy) || 1;
    if (wisp.type === 'chaser') {
      const speed = CONFIG.wisp.chaserSpeed + world.wave * 6;
      wisp.vx += (dx / d) * speed * dt * 3;
      wisp.vy += (dy / d) * speed * dt * 3;
    } else if (wisp.type === 'weaver') {
      const speed = CONFIG.wisp.weaverSpeed + world.wave * 5;
      const px = -dy / d;
      const py = dx / d;
      const sway = Math.sin(wisp.wobble) * 0.9;
      wisp.vx += ((dx / d) * 0.7 + px * sway) * speed * dt * 3;
      wisp.vy += ((dy / d) * 0.7 + py * sway) * speed * dt * 3;
    } else if (wisp.type === 'dasher') {
      // Stalk slowly, freeze to aim (telegraph), then lunge straight
      // at where the player was when the telegraph started.
      wisp.dasherTimer -= dt;
      if (wisp.dasherState === 'stalk') {
        wisp.vx += (dx / d) * 60 * dt * 3;
        wisp.vy += (dy / d) * 60 * dt * 3;
        if (wisp.dasherTimer <= 0) {
          wisp.dasherState = 'telegraph';
          wisp.dasherTimer = CONFIG.wisp.dasherTelegraphSeconds;
          wisp.lungeX = dx / d;
          wisp.lungeY = dy / d;
          wisp.vx = 0;
          wisp.vy = 0;
        }
      } else if (wisp.dasherState === 'telegraph') {
        wisp.vx = 0;
        wisp.vy = 0;
        if (wisp.dasherTimer <= 0) {
          wisp.dasherState = 'lunge';
          wisp.dasherTimer = CONFIG.wisp.dasherLungeSeconds;
        }
      } else { // lunge
        wisp.vx = wisp.lungeX * CONFIG.wisp.dasherLungeSpeed;
        wisp.vy = wisp.lungeY * CONFIG.wisp.dasherLungeSpeed;
        if (wisp.dasherTimer <= 0) {
          wisp.dasherState = 'stalk';
          wisp.dasherTimer = range(world.rng, 1.2, 2.0);
          wisp.vx = 0;
          wisp.vy = 0;
        }
      }
    } else {
      // Orbiter: circles its centre, which itself drifts at the player.
      wisp.orbitCentre.x += (dx / d) * 34 * dt;
      wisp.orbitCentre.y += (dy / d) * 34 * dt;
      wisp.orbitAngle += dt * 1.6;
      const tx = wisp.orbitCentre.x + Math.cos(wisp.orbitAngle) * wisp.orbitRadius;
      const ty = wisp.orbitCentre.y + Math.sin(wisp.orbitAngle) * wisp.orbitRadius;
      wisp.vx += (tx - wisp.x) * dt * 4;
      wisp.vy += (ty - wisp.y) * dt * 4;
    }
    // Damp velocity so wisps steer instead of orbiting out of control.
    wisp.vx *= Math.max(0, 1 - 2.4 * dt);
    wisp.vy *= Math.max(0, 1 - 2.4 * dt);
    wisp.x += wisp.vx * dt;
    wisp.y += wisp.vy * dt;
    wisp.x = clamp(wisp.x, 20, CONFIG.width - 20);
    wisp.y = clamp(wisp.y, 20, CONFIG.height - 20);
  }
}

function updateBolts(world, dt, sounds) {
  for (let i = world.bolts.length - 1; i >= 0; i--) {
    const bolt = world.bolts[i];
    bolt.life -= dt;
    bolt.x += bolt.vx * dt;
    bolt.y += bolt.vy * dt;
    let dead = bolt.life <= 0
      || bolt.x < 0 || bolt.x > CONFIG.width
      || bolt.y < 0 || bolt.y > CONFIG.height;
    if (!dead) {
      for (let j = world.wisps.length - 1; j >= 0; j--) {
        const wisp = world.wisps[j];
        const d = Math.hypot(wisp.x - bolt.x, wisp.y - bolt.y);
        if (d < wisp.radius + bolt.radius) {
          wisp.hp -= bolt.damage;
          wisp.flash = 1;
          world.stats.hits += 1;
          if (wisp.hp <= 0) killWisp(world, j, sounds);
          else sounds.push('wispHit');
          dead = true;
          break;
        }
      }
    }
    if (dead) world.bolts.splice(i, 1);
  }
}

function checkPlayerHits(world, sounds) {
  const p = world.player;
  if (p.invuln > 0) return;
  for (const wisp of world.wisps) {
    const d = Math.hypot(wisp.x - p.x, wisp.y - p.y);
    if (d < wisp.radius + p.radius - 2) {
      hurtPlayer(world, wisp, sounds);
      return;
    }
  }
}

function checkWaveClear(world, sounds) {
  if (world.waveState !== 'fighting') return;
  if (world.wisps.length !== 0) return;
  world.waveState = 'clear';
  world.stats.wavesCleared += 1;
  world.score += CONFIG.wave.clearBonus;
  if (world.contract && world.contract.kind === 'nohit' && !world.contractFailed && world.waveHits === 0) {
    finishContract(world);
  }
  world.banner = {
    text: `WAVE ${world.wave} CLEAR`,
    sub: `+${CONFIG.wave.clearBonus} bonus`,
    timer: 2.0,
  };
  world.intermission = CONFIG.wave.intermission;
  sounds.push('waveClear');
}

// Called by main.js during the intermission so the upgrade screen
// opens on a timer, not inside the update loop.
export function intermissionDone(world, dt) {
  if (world.waveState !== 'clear') return false;
  world.intermission -= dt;
  if (world.intermission <= 0) {
    world.phase = 'upgrade';
    offerUpgrades(world);
    return true;
  }
  return false;
}

function updateParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.max(0, 1 - 2 * dt);
    pt.vy *= Math.max(0, 1 - 2 * dt);
    if (pt.life <= 0) world.particles.splice(i, 1);
  }
}

function updatePopups(world, dt) {
  for (let i = world.popups.length - 1; i >= 0; i--) {
    const pop = world.popups[i];
    pop.life -= dt;
    pop.y -= 34 * dt;
    if (pop.life <= 0) world.popups.splice(i, 1);
  }
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

// Risk check used by render.js to draw the red ring on orbs that sit
// close to a wisp: the same rule as the scoring code above.
export function orbIsRisky(world, orb) {
  return world.wisps.some((w) => Math.hypot(w.x - orb.x, w.y - orb.y) < CONFIG.orb.riskDistance);
}
