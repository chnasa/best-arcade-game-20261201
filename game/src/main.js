// VOID LANTERN — entry point. Wires the canvas, the fixed-timestep
// loop, the screen state machine (title / playing / upgrade /
// gameover), and the test hooks a playtest bot uses. All simulation
// lives in world.js, all drawing in render.js, all sound in audio.js;
// this file only moves data between them.
//
// Screenshot mode: ?shot=start|play|upgrade|gameover&seed=N renders
// one frozen, deterministic frame for the bounty screenshots.

import { CONFIG } from './config.js';
import { createWorld, startRun, updateWorld, applyUpgrade, intermissionDone } from './world.js';
import { drawWorld } from './render.js';
import { createInput, moveVector, wantsFire } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const STEP = 1 / 60;
const BEST_KEY = 'void-lantern-best-score';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.width;
canvas.height = CONFIG.height;

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') || '7', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const shotName = params.get('shot');
const shotMode = shotName !== null;

const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio(seed);
let paused = false;
let frame = 0;
let lastTime = 0;
let accumulator = 0;
let shakeTime = 0;

// Best score survives across sessions; the game runs fine without
// storage (private mode, blocked cookies) — it just starts at 0.
try {
  const saved = window.localStorage.getItem(BEST_KEY);
  if (saved !== null) world.best = Math.max(0, Number.parseInt(saved, 10) || 0);
} catch {
  world.best = 0;
}

function saveBest() {
  try {
    window.localStorage.setItem(BEST_KEY, String(world.best));
  } catch {
    // Storage unavailable: the run still counts, it just is not kept.
  }
}

if (shotMode) {
  applyShot(world, shotName);
} else {
  world.phase = 'title';
}

// ---- test hooks (playtest bot + visual regression) -------------------------
window.__GAME_DIAGNOSTICS__ = {};
window.__GAME_TEST_HOOKS__ = {
  seed(nextSeed) {
    const fresh = createWorld(nextSeed);
    Object.assign(world, fresh);
    world.phase = 'title';
  },
  setState(name) {
    if (name === 'title') {
      const fresh = createWorld(world.seed);
      Object.assign(world, fresh);
      world.phase = 'title';
    } else if (name === 'playing') {
      startRun(world);
    } else if (name === 'upgrade' || name === 'gameover') {
      applyShot(world, name);
    } else {
      throw new Error(`unknown state: ${name}`);
    }
  },
  get world() { return world; },
};

function updateDiagnostics() {
  window.__GAME_DIAGNOSTICS__ = {
    frame,
    phase: world.phase,
    score: world.score,
    wave: world.wave,
    lives: world.lives,
    combo: world.combo,
    orbs: world.orbs.length,
    wisps: world.wisps.length,
    player: { x: Math.round(world.player.x), y: Math.round(world.player.y) },
    gameOver: world.phase === 'gameover',
  };
  const status = document.getElementById('status');
  if (status) {
    status.textContent = `Void Lantern: ${world.phase}, score ${world.score}, wave ${world.wave}, lives ${world.lives}.`;
  }
}

// Trauma shake: offset from layered sines of accumulated game time,
// magnitude trauma squared, so small hits barely move the screen and
// a death shakes it hard. Shake moves the view only, never the ship.
function shakeOffset(dt) {
  shakeTime += dt * 30;
  const s = world.trauma * world.trauma;
  if (s <= 0) return { x: 0, y: 0 };
  const axis = (seedNum, t) => 0.6 * Math.sin(t * 11 + seedNum) + 0.4 * Math.sin(t * 23 + seedNum * 2);
  return {
    x: 12 * s * axis(1.7, shakeTime),
    y: 8 * s * axis(2.3, shakeTime),
  };
}

// Upgrade card geometry, shared with render.js's card layout.
function cardRects() {
  const cardW = 300;
  const cardH = 210;
  const gap = 36;
  const total = cardW * 3 + gap * 2;
  const startX = (CONFIG.width - total) / 2;
  const y = 240;
  return [0, 1, 2].map((i) => ({
    x: startX + i * (cardW + gap),
    y,
    w: cardW,
    h: cardH,
  }));
}

function playSounds(sounds) {
  for (const name of sounds) audio.play(name);
}

function stepGame(dt) {
  frame += 1;
  // Global keys, valid on every screen.
  if (input.wasPressed('KeyM')) {
    world.muted = audio.toggleMute();
  }
  if (world.phase === 'title') {
    if (input.anyPressed(['Enter', 'Space']) || input.mouse.clicked) {
      audio.unlock();
      audio.play('click');
      startRun(world);
    }
  } else if (world.phase === 'playing') {
    if (paused) {
      if (input.wasPressed('KeyP') || input.wasPressed('Escape')) paused = false;
      return;
    }
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      paused = true;
      return;
    }
    if (input.wasPressed('KeyR')) {
      startRun(world);
      return;
    }
    const frameInput = {
      move: moveVector(input),
      firing: wantsFire(input),
      mouse: input.mouse,
    };
    const sounds = [];
    updateWorld(world, frameInput, dt, sounds);
    playSounds(sounds);
    if (world.phase === 'playing') intermissionDone(world, dt);
    if (world.phase === 'gameover') saveBest();
  } else if (world.phase === 'upgrade') {
    // Hover highlight follows the mouse; click or keys 1-3 pick.
    const rects = cardRects();
    world.hoverCard = -1;
    rects.forEach((r, i) => {
      if (input.mouse.x >= r.x && input.mouse.x <= r.x + r.w
        && input.mouse.y >= r.y && input.mouse.y <= r.y + r.h) {
        world.hoverCard = i;
      }
    });
    let picked = -1;
    if (input.wasPressed('Digit1')) picked = 0;
    if (input.wasPressed('Digit2')) picked = 1;
    if (input.wasPressed('Digit3')) picked = 2;
    if (input.mouse.clicked && world.hoverCard >= 0) picked = world.hoverCard;
    if (picked >= 0 && picked < world.offered.length) {
      audio.unlock();
      const up = applyUpgrade(world, picked);
      if (up) {
        audio.play('upgrade');
        world.banner = { text: up.name, sub: up.desc, timer: 1.8 };
      }
    }
  } else if (world.phase === 'gameover') {
    if (input.anyPressed(['KeyR', 'Enter', 'Space']) || input.mouse.clicked) {
      audio.unlock();
      audio.play('click');
      startRun(world);
    }
  }
  input.beginFrame();
}

function draw() {
  const view = shotMode ? { shakeX: 0, shakeY: 0 } : shakeOffset(STEP);
  world.muted = audio.muted;
  ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);
  drawWorld(ctx, world, view);
  if (paused && world.phase === 'playing') {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.7)';
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = CONFIG.colours.text;
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', CONFIG.width / 2, CONFIG.height / 2);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to resume', CONFIG.width / 2, CONFIG.height / 2 + 40);
  }
  updateDiagnostics();
}

function loop(timestamp) {
  requestAnimationFrame(loop);
  if (lastTime === 0) lastTime = timestamp;
  let dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;
  if (dt > 0.1) dt = 0.1;
  if (shotMode) {
    // Frozen frame: render once per animation frame, never advance.
    draw();
    input.beginFrame();
    return;
  }
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    stepGame(STEP);
    accumulator -= STEP;
    steps += 1;
  }
  if (steps === 5) accumulator = 0;
  draw();
}

requestAnimationFrame(loop);
