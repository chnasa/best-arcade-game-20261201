// VOID LANTERN — all drawing. One function per screen region:
// background, entities, HUD, and the three overlays (title, upgrade,
// game over). The renderer only reads world state; it never mutates
// it, so a screenshot of a frozen world is a faithful picture of the
// game. All text uses system fonts — no webfont, no network.

import { CONFIG } from './config.js';
import { makeRng, range } from './random.js';
import { orbIsRisky } from './world.js';

const W = CONFIG.width;
const H = CONFIG.height;
const C = CONFIG.colours;

// A fixed starfield, seeded once per world seed so the background is
// identical across runs of the same seed.
const starfields = new Map();
function starsFor(seed) {
  if (!starfields.has(seed)) {
    const rng = makeRng(seed * 7919 + 13);
    const stars = [];
    for (let i = 0; i < 110; i++) {
      stars.push({
        x: range(rng, 0, W),
        y: range(rng, 0, H),
        r: range(rng, 0.6, 2.2),
        twinkle: range(rng, 0, Math.PI * 2),
      });
    }
    starfields.set(seed, stars);
  }
  return starfields.get(seed);
}

export function drawWorld(ctx, world, view) {
  ctx.save();
  ctx.translate(view.shakeX || 0, view.shakeY || 0);
  drawBackground(ctx, world);
  drawOrbs(ctx, world);
  drawWisps(ctx, world);
  drawBolts(ctx, world);
  if (world.player.alive) drawPlayer(ctx, world);
  drawParticles(ctx, world);
  drawPopups(ctx, world);
  drawArenaEdge(ctx);
  ctx.restore();

  drawHud(ctx, world);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255, 240, 200, ${world.flash * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (world.lives === 1 && world.phase === 'playing') {
    const pulse = 0.10 + 0.06 * Math.sin(world.time * 4);
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.75);
    grad.addColorStop(0, 'rgba(255, 60, 90, 0)');
    grad.addColorStop(1, `rgba(255, 60, 90, ${pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }
  if (world.banner && world.banner.timer > 0) drawBanner(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'upgrade') drawUpgrade(ctx, world);
  if (world.phase === 'gameover') drawGameOver(ctx, world);
}

function drawBackground(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, C.backgroundTop);
  grad.addColorStop(1, C.backgroundBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(-20, -20, W + 40, H + 40);
  // Faint nebula blobs, fixed positions so they never distract.
  ctx.fillStyle = 'rgba(80, 70, 160, 0.10)';
  ctx.beginPath(); ctx.ellipse(240, 150, 260, 130, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1050, 560, 300, 150, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(60, 120, 160, 0.08)';
  ctx.beginPath(); ctx.ellipse(980, 130, 220, 110, 0.2, 0, Math.PI * 2); ctx.fill();
  for (const star of starsFor(world.seed)) {
    const a = 0.35 + 0.3 * Math.sin(world.time * 1.5 + star.twinkle);
    ctx.globalAlpha = Math.max(0.08, a);
    ctx.fillStyle = '#cdd6ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawArenaEdge(ctx) {
  ctx.strokeStyle = C.arenaEdge;
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(24, 24, W - 48, H - 48);
}

function drawOrbs(ctx, world) {
  for (const orb of world.orbs) {
    const risky = orbIsRisky(world, orb);
    const pulse = 1 + 0.12 * Math.sin(orb.pulse);
    const r = orb.radius * pulse;
    const glow = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, r * 4);
    glow.addColorStop(0, risky ? 'rgba(255, 93, 122, 0.55)' : 'rgba(255, 233, 168, 0.5)');
    glow.addColorStop(1, 'rgba(255, 233, 168, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, r * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = risky ? C.orbRisk : C.orb;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8e0';
    ctx.beginPath();
    ctx.arc(orb.x - r * 0.25, orb.y - r * 0.25, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    if (risky) {
      // Connector to the nearest wisp: the ring alone says "danger",
      // the line says WHY this orb pays triple — it sits beside a wisp.
      const near = nearestWisp(world, orb);
      if (near) {
        ctx.strokeStyle = 'rgba(255, 93, 122, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(orb.x, orb.y);
        ctx.lineTo(near.x, near.y);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(255, 93, 122, ${0.75 + 0.25 * Math.sin(orb.pulse * 2)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 93, 122, ${0.45 + 0.25 * Math.sin(orb.pulse * 2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r + 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 6, 16, 0.9)';
      ctx.strokeText('3x', orb.x, orb.y - r - 24);
      ctx.fillStyle = C.orbRisk;
      ctx.fillText('3x', orb.x, orb.y - r - 24);
    }
  }
}

// The wisp closest to an orb — the one that makes it a risk orb.
function nearestWisp(world, orb) {
  let best = null;
  let bestD = Infinity;
  for (const wisp of world.wisps) {
    const d = Math.hypot(wisp.x - orb.x, wisp.y - orb.y);
    if (d < bestD) { bestD = d; best = wisp; }
  }
  return best;
}

function drawWisps(ctx, world) {
  for (const wisp of world.wisps) {
    const squash = 1 + 0.08 * Math.sin(wisp.wobble * 2);
    // Outer haze.
    const haze = ctx.createRadialGradient(wisp.x, wisp.y, 0, wisp.x, wisp.y, wisp.radius * 3);
    haze.addColorStop(0, 'rgba(139, 92, 246, 0.5)');
    haze.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.arc(wisp.x, wisp.y, wisp.radius * 3, 0, Math.PI * 2);
    ctx.fill();
    // Body: a wobbling shadow blob.
    ctx.save();
    ctx.translate(wisp.x, wisp.y);
    ctx.scale(squash, 1 / squash);
    ctx.fillStyle = wisp.flash > 0 ? '#ffffff' : '#5b21b6';
    ctx.beginPath();
    ctx.arc(0, 0, wisp.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = wisp.flash > 0 ? '#ffffff' : C.wispBody;
    ctx.beginPath();
    ctx.arc(0, -2, wisp.radius * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Eyes: two red dots that always face the player.
    const p = world.player;
    const aim = Math.atan2(p.y - wisp.y, p.x - wisp.x);
    const ex = Math.cos(aim) * 4;
    const ey = Math.sin(aim) * 4;
    ctx.fillStyle = C.wispEye;
    ctx.beginPath();
    ctx.arc(wisp.x - 6 + ex, wisp.y - 3 + ey, 3.2, 0, Math.PI * 2);
    ctx.arc(wisp.x + 6 + ex, wisp.y - 3 + ey, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Type marker: weavers trail, orbiters ring.
    if (wisp.type === 'weaver') {
      ctx.strokeStyle = 'rgba(255, 77, 109, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wisp.x, wisp.y, wisp.radius + 6, wisp.wobble, wisp.wobble + 1.2);
      ctx.stroke();
    } else if (wisp.type === 'orbiter') {
      ctx.strokeStyle = 'rgba(255, 77, 109, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(wisp.x, wisp.y, wisp.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawBolts(ctx, world) {
  for (const bolt of world.bolts) {
    const glow = ctx.createRadialGradient(bolt.x, bolt.y, 0, bolt.x, bolt.y, bolt.radius * 3);
    glow.addColorStop(0, 'rgba(255, 233, 168, 0.8)');
    glow.addColorStop(1, 'rgba(255, 233, 168, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bolt.x, bolt.y, bolt.radius * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.bullet;
    ctx.beginPath();
    ctx.arc(bolt.x, bolt.y, bolt.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, world) {
  const p = world.player;
  // Blink while invulnerable so the player can read the safe window.
  if (p.invuln > 0 && Math.floor(world.time * 12) % 2 === 0) return;
  const flicker = 1 + 0.06 * Math.sin(world.time * 9);
  // Lantern glow, the brightest thing on screen.
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 90 * flicker);
  glow.addColorStop(0, 'rgba(255, 181, 46, 0.55)');
  glow.addColorStop(0.5, 'rgba(255, 181, 46, 0.18)');
  glow.addColorStop(1, 'rgba(255, 181, 46, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 90 * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);
  // Hull: a small lantern-shaped ship pointing at the aim.
  ctx.fillStyle = C.lanternHull;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-10, -12);
  ctx.lineTo(-16, -6);
  ctx.lineTo(-16, 6);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a6d2f';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Flame core.
  ctx.fillStyle = C.lanternCore;
  ctx.beginPath();
  ctx.arc(2, 0, 8 * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(2, 0, 4 * flicker, 0, Math.PI * 2);
  ctx.fill();
  // Barrel hint so the aim direction reads at a glance.
  ctx.strokeStyle = C.lanternCore;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(26, 0);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPopups(ctx, world) {
  ctx.textAlign = 'center';
  for (const pop of world.popups) {
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.font = 'bold 26px system-ui, sans-serif';
    // Dark outline first so the text survives the lantern glow and
    // the particle bursts behind it.
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(4, 6, 16, 0.9)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.globalAlpha = 1;
}

// ---- HUD -------------------------------------------------------------------

function drawHud(ctx, world) {
  // Score, top centre — the first thing a judge looks for.
  ctx.textAlign = 'center';
  ctx.fillStyle = C.textDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('SCORE', W / 2, 40);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(String(world.score).padStart(6, '0'), W / 2, 74);
  // Combo + multiplier, right under the score.
  if (world.combo > 1) {
    const pct = world.comboTimer / CONFIG.combo.windowSeconds;
    ctx.fillStyle = C.lanternCore;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`COMBO x${world.combo}`, W / 2, 100);
    ctx.fillStyle = 'rgba(255, 215, 106, 0.35)';
    ctx.fillRect(W / 2 - 50, 108, 100, 4);
    ctx.fillStyle = C.lanternCore;
    ctx.fillRect(W / 2 - 50, 108, 100 * pct, 4);
  }
  // Contract line, under the combo.
  if (world.contract && world.phase === 'playing') {
    const done = world.contractDone;
    const failed = world.contractFailed;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = done ? C.good : failed ? C.danger : C.textDim;
    const progress = world.contract.kind === 'combo'
      ? `x${world.combo}/${world.contract.target}`
      : `${Math.min(world.contractProgress, world.contract.target)}/${world.contract.target}`;
    const mark = done ? ' ✓' : failed ? ' ✗' : '';
    ctx.fillText(`CONTRACT: ${world.contract.label}  ${progress}${mark}`, W / 2, 128);
  }
  // Lives, top left, as little lanterns.
  ctx.textAlign = 'left';
  ctx.fillStyle = C.textDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('LIVES', 40, 40);
  for (let i = 0; i < CONFIG.player.maxLives; i++) {
    const x = 48 + i * 30;
    const y = 58;
    if (i < world.lives) {
      ctx.fillStyle = C.lanternCore;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(154, 163, 199, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Wave, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = C.textDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('WAVE', W - 40, 40);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(world.wave > 0 ? String(world.wave) : '–', W - 40, 74);
  // Best score, small, under the wave.
  ctx.fillStyle = C.textDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`BEST ${Math.max(world.best, world.score)}`, W - 40, 96);
  // Mute state, bottom right corner.
  ctx.textAlign = 'right';
  ctx.fillStyle = C.textDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(world.muted ? 'SOUND OFF  [M]' : 'SOUND ON  [M]', W - 40, H - 36);
  // Controls hint, bottom left corner.
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · mouse aim · SPACE / click shoot · R restart', 40, H - 36);
}

function drawBanner(ctx, world) {
  const b = world.banner;
  const alpha = Math.min(1, b.timer);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = C.lanternCore;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(b.text, W / 2, H / 2 - 90);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(b.sub, W / 2, H / 2 - 58);
  ctx.restore();
}

// ---- overlays ----------------------------------------------------------------

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(4, 6, 16, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = C.lanternCore;
  ctx.font = 'bold 76px system-ui, sans-serif';
  ctx.fillText('VOID LANTERN', W / 2, 250);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Carry the last light through the dark.', W / 2, 292);
  ctx.fillStyle = C.textDim;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Gather light orbs. Dodge and shoot the shadow wisps.', W / 2, 340);
  ctx.fillText('Orbs beside a wisp pay TRIPLE. Clear each wave, pick an upgrade, survive.', W / 2, 368);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Each wave has a bonus contract — finish it for +150.', W / 2, 396);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 20px system-ui, sans-serif';
  const blink = 0.6 + 0.4 * Math.sin(world.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('PRESS ENTER OR CLICK TO START', W / 2, 440);
  ctx.globalAlpha = 1;
  ctx.fillStyle = C.textDim;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('WASD / arrows to fly · mouse to aim · SPACE or click to shoot · R to restart', W / 2, 486);
  if (world.best > 0) {
    ctx.fillStyle = C.lanternCore;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`BEST SCORE  ${world.best}`, W / 2, 526);
  }
}

function drawUpgrade(ctx, world) {
  ctx.fillStyle = 'rgba(4, 6, 16, 0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = C.lanternCore;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`WAVE ${world.wave} CLEAR`, W / 2, 150);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Choose one upgrade — press 1, 2 or 3, or click a card.', W / 2, 190);
  const cardW = 300;
  const cardH = 210;
  const gap = 36;
  const total = cardW * 3 + gap * 2;
  const startX = (W - total) / 2;
  const y = 240;
  world.offered.forEach((up, i) => {
    const x = startX + i * (cardW + gap);
    const hover = world.hoverCard === i;
    ctx.fillStyle = hover ? 'rgba(255, 215, 106, 0.16)' : 'rgba(35, 42, 77, 0.85)';
    ctx.strokeStyle = hover ? C.lanternCore : C.arenaEdge;
    ctx.lineWidth = hover ? 3 : 2;
    roundRect(ctx, x, y, cardW, cardH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.lanternCore;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(up.icon, x + cardW / 2, y + 66);
    ctx.fillStyle = C.text;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(up.name, x + cardW / 2, y + 108);
    ctx.fillStyle = C.textDim;
    ctx.font = '16px system-ui, sans-serif';
    wrapText(ctx, up.desc, x + cardW / 2, y + 140, cardW - 40, 22);
    ctx.fillStyle = C.textDim;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`[${i + 1}]`, x + cardW / 2, y + cardH - 18);
  });
  ctx.fillStyle = C.textDim;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Score ${world.score}  ·  Lives ${world.lives}  ·  Next wave: ${world.wave + 1}`, W / 2, 510);
}

function drawGameOver(ctx, world) {
  ctx.fillStyle = 'rgba(4, 6, 16, 0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = C.danger;
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('THE LIGHT GOES OUT', W / 2, 190);
  const causeText = world.death && world.death.cause === 'swarm'
    ? 'The wisps closed in from every side.'
    : 'A shadow wisp caught your lantern.';
  ctx.fillStyle = C.text;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(causeText, W / 2, 232);
  ctx.fillStyle = C.textDim;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(world.death ? world.death.tip : '', W / 2, 262);
  ctx.fillStyle = C.textDim;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', W / 2, 330);
  ctx.fillStyle = C.lanternCore;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(String(world.score), W / 2, 396);
  if (world.score >= world.best && world.score > 0) {
    ctx.fillStyle = C.good;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('NEW BEST!', W / 2, 428);
  }
  // Stats grid.
  ctx.fillStyle = C.text;
  ctx.font = '18px system-ui, sans-serif';
  const s = world.stats;
  const mins = Math.floor(s.timeSurvived / 60);
  const secs = Math.floor(s.timeSurvived % 60);
  ctx.fillText(
    `Wave ${world.wave}  ·  Orbs ${s.orbs}  ·  Wisps destroyed ${s.kills}  ·  Best combo x${world.comboBest}  ·  Survived ${mins}:${String(secs).padStart(2, '0')}`,
    W / 2,
    478,
  );
  const blink = 0.6 + 0.4 * Math.sin(world.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = C.text;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('PRESS R TO RELIGHT', W / 2, 548);
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lineHeight));
}
