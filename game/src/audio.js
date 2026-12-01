// VOID LANTERN — procedural sound. Every effect is synthesized with
// the Web Audio API (oscillators + a noise buffer); there are no
// audio files, no downloads, no network. Pitch varies a few percent
// per play from a seeded generator so repeated effects never sound
// like the exact same sample. The context is created lazily on the
// first user gesture; if audio is unavailable the module is a no-op.

import { makeRng } from './random.js';

const PITCH_JITTER = 0.06;

export function createAudio(seed) {
  const rng = makeRng(seed * 31 + 7);
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
      const length = ctx.sampleRate * 0.5;
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = rng() * 2 - 1;
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      const jitter = 1 + (rng() * 2 - 1) * PITCH_JITTER;
      osc.frequency.setValueAtTime(freq * jitter, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo * jitter, t0 + duration);
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      // A failed blip must never break the game loop.
    }
  }

  function noise(duration, volume, filterFreq) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
      src.stop(t0 + duration + 0.02);
    } catch {
      // See above.
    }
  }

  const voices = {
    shoot() { tone(720, 0.09, 'square', 0.16, 340); },
    pickup() { tone(660, 0.12, 'sine', 0.22, 990); },
    risk() { tone(520, 0.14, 'sine', 0.24, 1040); tone(780, 0.16, 'sine', 0.18, 1560); },
    wispDie() { noise(0.18, 0.3, 900); tone(220, 0.16, 'sawtooth', 0.14, 70); },
    wispHit() { tone(300, 0.06, 'square', 0.1, 200); },
    hit() { noise(0.3, 0.4, 500); tone(140, 0.35, 'sawtooth', 0.28, 45); },
    waveClear() { tone(523, 0.16, 'sine', 0.2); tone(659, 0.16, 'sine', 0.2); tone(784, 0.28, 'sine', 0.22); },
    upgrade() { tone(880, 0.1, 'sine', 0.2, 1320); tone(1174, 0.18, 'sine', 0.18, 1760); },
    gameover() { tone(392, 0.4, 'triangle', 0.24, 196); tone(262, 0.7, 'triangle', 0.22, 98); },
    click() { tone(880, 0.05, 'sine', 0.12); },
  };

  return {
    get muted() { return muted; },
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.35;
      return muted;
    },
    play(name) {
      const voice = voices[name];
      if (voice) voice();
    },
  };
}
