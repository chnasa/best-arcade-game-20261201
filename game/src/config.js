// VOID LANTERN — tuning constants. One place for every number the
// designers tune: arena size, ship feel, orb and wisp behaviour, wave
// pacing, contract rewards and upgrade effects. Nothing here imports
// anything; every other module reads from this table.

export const CONFIG = {
  // Logical arena. The canvas is always this size internally and CSS
  // scales it to the window, so screenshots and play look identical.
  width: 1280,
  height: 720,
  arenaMargin: 36,

  player: {
    radius: 22,
    accel: 2400,
    maxSpeed: 340,
    drag: 3.2,
    fireCooldown: 0.22,
    bulletSpeed: 620,
    bulletRadius: 7,
    startLives: 3,
    maxLives: 5,
    invulnerableSeconds: 2.0,
    magnetRadius: 70,
  },

  orb: {
    radius: 13,
    baseValue: 10,
    riskValue: 30,
    riskDistance: 150,
    spawnInterval: 1.1,
    maxAlive: 18,
    drift: 26,
    lifetime: 14,
  },

  wisp: {
    radius: 22,
    chaserSpeed: 92,
    weaverSpeed: 120,
    orbiterSpeed: 150,
    dasherLungeSpeed: 460,
    dasherTelegraphSeconds: 0.7,
    dasherLungeSeconds: 0.35,
    killValue: 25,
    spawnEdge: 30,
    // Wisps arrive in staged bursts so a wave reads as a pattern,
    // not a single dump of enemies.
    burstGap: 0.9,
  },

  wave: {
    baseCount: 4,
    perWave: 2,
    clearBonus: 100,
    contractBonus: 150,
    // Seconds of calm between the wave-clear banner and the upgrade
    // cards appearing.
    intermission: 1.4,
  },

  combo: {
    windowSeconds: 2.5,
    maxMultiplier: 5,
  },

  // Contracts: one bonus job per wave, picked in rotation. Each entry
  // states what to count and the target; world.js tracks progress.
  contracts: [
    { id: 'gather', label: 'Gather 8 light orbs', target: 8, kind: 'orbs' },
    { id: 'hunt', label: 'Destroy 6 wisps', target: 6, kind: 'kills' },
    { id: 'clean', label: 'Clear the wave without taking a hit', target: 1, kind: 'nohit' },
    { id: 'streak', label: 'Reach combo x3', target: 3, kind: 'combo' },
  ],

  // Upgrade pool. Each wave offers three distinct picks; a pick may
  // repeat across waves but never twice in one offer.
  upgrades: [
    { id: 'rapid', name: 'Rapid Wick', desc: 'Shoot 25% faster', icon: '»' },
    { id: 'magnet', name: 'Magnet Glow', desc: 'Orbs drift to you from farther away', icon: '◎' },
    { id: 'life', name: 'Spare Wick', desc: '+1 life (max 5)', icon: '+' },
    { id: 'twin', name: 'Twin Flame', desc: 'Fire two bolts side by side', icon: '‖' },
    { id: 'swift', name: 'Swift Hull', desc: 'Move 15% faster', icon: '›' },
    { id: 'wide', name: 'Wide Beam', desc: 'Bolts fly wider and hit harder (+1 dmg)', icon: '≡' },
  ],

  // Death tips, one per cause, shown on the game-over screen.
  deathTips: {
    wisp: 'Wisps telegraph their turn — cut across their path, not away from it.',
    swarm: 'When three wisps close in, shoot the nearest one first and slip through the gap.',
    orb: 'A risk orb pays triple, but only grab it when the wisp beside it is turning away.',
  },

  colours: {
    backgroundTop: '#2a1a63',
    backgroundBottom: '#4d2378',
    arenaEdge: '#6b5ce7',
    lanternCore: '#ffd76a',
    lanternGlow: '#ffb52e',
    lanternHull: '#f4e3b2',
    orb: '#ffe9a8',
    orbRisk: '#ff5d7a',
    wispBody: '#8b5cf6',
    wispEye: '#ff4d6d',
    bullet: '#ffe9a8',
    text: '#f2ead8',
    textDim: '#9aa3c7',
    danger: '#ff5d7a',
    good: '#7ee2a8',
  },
};
