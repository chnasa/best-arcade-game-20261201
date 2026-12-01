// Seeded random numbers for VOID LANTERN. Every random choice in the
// game (spawns, patterns, wisp wobble, particle drift, sound pitch)
// goes through one of these generators so a run with a fixed seed
// plays out the same way every time. Nothing here calls Math.random.

export function makeRng(seed) {
  // Mulberry32: small, fast, and its first outputs are easy to lock
  // in a test, so a future change that alters the stream is caught.
  let state = (seed >>> 0) || 1;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uniform float in [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Uniform integer in [min, max] inclusive.
export function intRange(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// One element of an array, uniformly.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A shuffled copy of an array (Fisher-Yates, driven by the same rng).
export function shuffled(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

// Angle in radians, uniform over the full circle.
export function angle(rng) {
  return rng() * Math.PI * 2;
}
