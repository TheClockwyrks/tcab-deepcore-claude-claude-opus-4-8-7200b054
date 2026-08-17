// Deepcore audio asset generator. Produces every committed .wav (+ music.mid)
// via the shared helper in assetlib.mjs, which wraps sfx-synth/sfx-sample/music.
//
// Run from /work:  node tools/gen-audio.mjs
import { synth, sample, music } from "./assetlib.mjs";

const REVERB = (size, mix, bus = "master") => ["add-reverb", "--bus", bus, "--size", String(size), "--mix", String(mix)];

// 1. drill_loop — gritty sustained mechanical grind, seamless loop (no attack/decay).
synth("assets/audio/drill_loop.wav", {
  durationMs: 600, seed: 11, channels: "mono",
  voices: [
    { name: "body", wave: "saw", freq: 92, gain: -3, dur: 600,
      filter: { type: "bandpass", cutoff: 700, resonance: 3 },
      bitcrush: { bits: 7, rate: 9000 } },
    { name: "grit", wave: "saw", freq: 138, gain: -9, dur: 600,
      filter: { type: "bandpass", cutoff: 1300, resonance: 2 } },
    { name: "hiss", wave: "noise", gain: -13, dur: 600,
      filter: { type: "bandpass", cutoff: 1600, resonance: 1.5 } },
  ],
});

// 2. thrust_loop — jetpack burner hiss, seamless loop (steady, no envelope).
synth("assets/audio/thrust_loop.wav", {
  durationMs: 520, seed: 22, channels: "mono",
  voices: [
    { name: "burn", wave: "noise", gain: -4, dur: 520,
      filter: { type: "highpass", cutoff: 900, resonance: 1 } },
    { name: "air", wave: "noise", gain: -8, dur: 520,
      filter: { type: "lowpass", cutoff: 4500, resonance: 1 } },
    { name: "rumble", wave: "sine", freq: 68, gain: -7, dur: 520 },
  ],
});

// 3. pickup — short bright rising ore blip.
synth("assets/audio/pickup.wav", {
  durationMs: 190, seed: 33, channels: "mono",
  voices: [
    { name: "blip", wave: "sine", freq: 680, gain: -3, dur: 165, env: "gate",
      pitch: { to: 1240, over: 150 } },
    { name: "spark", wave: "triangle", freq: 1360, gain: -12, dur: 120, env: "pluck",
      pitch: { to: 2480, over: 110 } },
  ],
});

// 4. material — richer magical exotic-material chime (bell + shimmer + reverb).
sample("assets/audio/material.wav", {
  durationMs: 720, seed: 44, channels: "mono",
  samples: [
    { name: "clang_metal", t: 0, gain: -16, fadeOut: 400 },
  ],
  voices: [
    { name: "bell", wave: "sine", freq: 1318, gain: -5, dur: 650, env: "pluck",
      fm: { modulator: 2.01, index: 3 }, vibrato: { rate: 5, depth: 6 } },
    { name: "shine", wave: "sine", freq: 2637, gain: -14, dur: 600, env: "pluck" },
    { name: "sub", wave: "triangle", freq: 659, gain: -10, dur: 500, env: "pluck" },
  ],
  busFx: [REVERB(0.75, 0.4)],
});

// 5. explosion — punchy gas detonation.
sample("assets/audio/explosion.wav", {
  durationMs: 900, seed: 55, channels: "mono",
  samples: [
    { name: "boom_low_kick", t: 0, gain: 0 },
    { name: "cannon_body_heavy", t: 0, gain: -3 },
    { name: "debris_rubble", t: 40, gain: -7, fadeOut: 500 },
  ],
  voices: [
    { name: "burst", wave: "noise", gain: -6, dur: 300, env: "punch",
      filter: { type: "lowpass", cutoff: 5000, sweepTo: 900, over: 280 } },
  ],
  busFx: [REVERB(0.6, 0.28)],
});

// 6. lava — sizzle/hiss.
sample("assets/audio/lava.wav", {
  durationMs: 620, seed: 66, channels: "mono",
  samples: [
    { name: "fire_crackle", t: 0, gain: -3, trim: "0,620", fadeIn: 40, fadeOut: 120 },
  ],
  voices: [
    { name: "steam", wave: "noise", gain: -12, dur: 620,
      filter: { type: "bandpass", cutoff: 3200, resonance: 1.2 } },
  ],
});

// 7. impact — hard-landing thud.
sample("assets/audio/impact.wav", {
  durationMs: 500, seed: 77, channels: "mono",
  samples: [
    { name: "impact_metal_hollow", t: 0, gain: -5, fadeOut: 300 },
  ],
  voices: [
    { name: "thump", wave: "sine", freq: 68, gain: 0, dur: 320, env: "punch",
      pitch: { to: 42, over: 300 } },
  ],
});

// 8. confirm — satisfying two-note rising UI chime.
synth("assets/audio/confirm.wav", {
  durationMs: 420, seed: 88, channels: "mono",
  voices: [
    { name: "n1", wave: "triangle", freq: 523, gain: -4, dur: 180, env: "pluck" },
    { name: "n1h", wave: "sine", freq: 1046, gain: -14, dur: 160, start: 0, env: "pluck" },
    { name: "n2", wave: "triangle", freq: 784, gain: -3, dur: 260, start: 150, env: "pluck" },
    { name: "n2h", wave: "sine", freq: 1568, gain: -13, dur: 240, start: 150, env: "pluck" },
  ],
  busFx: [REVERB(0.4, 0.2)],
});

// 9. launch — grand rocket-launch roar, victory payoff.
sample("assets/audio/launch.wav", {
  durationMs: 2500, seed: 99, channels: "mono",
  samples: [
    { name: "engine_diesel_idle", t: 0, gain: -3, fadeIn: 100, fadeOut: 300 },
    { name: "boom_sub_rumble", t: 200, gain: -2 },
    { name: "boom_sub_rumble", t: 1300, gain: -4 },
  ],
  voices: [
    { name: "roar", wave: "noise", gain: -5, dur: 2500, env: "swell",
      filter: { type: "lowpass", cutoff: 400, sweepTo: 6500, over: 2000 } },
    { name: "sub", wave: "sine", freq: 44, gain: -2, dur: 2500, env: "swell" },
  ],
  busFx: [REVERB(0.85, 0.3)],
});

// 10. death — somber death cue: falling pitch + venting hiss.
synth("assets/audio/death.wav", {
  durationMs: 1200, seed: 101, channels: "mono",
  voices: [
    { name: "fall", wave: "sine", freq: 300, gain: -3, dur: 1050, env: "swell",
      pitch: { to: 70, over: 1050 } },
    { name: "under", wave: "saw", freq: 200, gain: -12, dur: 1000, env: "swell",
      pitch: { to: 55, over: 1000 },
      filter: { type: "lowpass", cutoff: 1400, resonance: 1 } },
    { name: "vent", wave: "noise", gain: -14, dur: 1200, env: "linear",
      filter: { type: "highpass", cutoff: 2200, resonance: 1 } },
  ],
  busFx: [REVERB(0.6, 0.25)],
});

// 11. alarm_fuel — low-fuel two-pulse warning tone.
synth("assets/audio/alarm_fuel.wav", {
  durationMs: 420, seed: 111, channels: "mono",
  voices: [
    { name: "p1", wave: "square", freq: 660, gain: -6, dur: 120, start: 0, env: "gate",
      filter: { type: "lowpass", cutoff: 2600, resonance: 1 } },
    { name: "p2", wave: "square", freq: 660, gain: -6, dur: 120, start: 210, env: "gate",
      filter: { type: "lowpass", cutoff: 2600, resonance: 1 } },
  ],
});

// 12. alarm_core — sharp single high countdown blip.
synth("assets/audio/alarm_core.wav", {
  durationMs: 200, seed: 121, channels: "mono",
  voices: [
    { name: "beep", wave: "square", freq: 880, gain: -5, dur: 150, env: "gate",
      filter: { type: "lowpass", cutoff: 4000, resonance: 1.2 } },
  ],
});

// 13. core_detonation — HUGE lethal core explosion, bigger than explosion.wav.
sample("assets/audio/core_detonation.wav", {
  durationMs: 1800, seed: 131, channels: "mono",
  samples: [
    { name: "boom_sub_rumble", t: 0, gain: 0 },
    { name: "cannon_body_heavy", t: 0, gain: -1 },
    { name: "boom_low_kick", t: 0, gain: -2 },
    { name: "debris_rubble", t: 120, gain: -4, fadeOut: 900 },
  ],
  voices: [
    { name: "tail", wave: "noise", gain: -6, dur: 1800, env: "swell",
      filter: { type: "lowpass", cutoff: 6000, sweepTo: 500, over: 1600 } },
    { name: "deepsub", wave: "sine", freq: 33, gain: -1, dur: 1500, env: "punch" },
  ],
  busFx: [REVERB(0.92, 0.45)],
});

// 14. music — lonely industrial descent bed, stereo, ~30s, loops.
// A-minor, ~64 bpm, i–VI–III–VII (Am–F–C–G) x2 over 8 bars (4/4).
// Smooth-voiced pad + slow bass roots + sparse vibraphone/music_box pings.
const BAR = 4; // beats per bar
const pad = [];   // long held triads (voice-led)
const bass = [];  // slow low roots
const voicings = [
  ["A3", "C4", "E4"], // Am
  ["A3", "C4", "F4"], // F
  ["G3", "C4", "E4"], // C
  ["G3", "B3", "D4"], // G
];
const roots = ["A1", "F1", "C2", "G1"];
for (let bar = 0; bar < 8; bar++) {
  const t = bar * BAR;
  const v = voicings[bar % 4];
  for (const p of v) pad.push({ p, t, d: BAR, v: 52 });
  const r = roots[bar % 4];
  bass.push({ p: r, t, d: BAR - 0.25, v: 70 });
}
// sparse isolated melodic pings (vibraphone / music_box) — leave lots of space.
const pings = [
  { p: "E5", t: 1.5, d: 2, v: 60 },
  { p: "A5", t: 6.5, d: 2, v: 48, box: true },
  { p: "C5", t: 11, d: 2, v: 58 },
  { p: "G5", t: 15.5, d: 1.5, v: 50, box: true },
  { p: "E5", t: 19, d: 2, v: 56 },
  { p: "D5", t: 23.5, d: 2, v: 46, box: true },
  { p: "C5", t: 27, d: 3, v: 54 },
  { p: "A4", t: 30, d: 2, v: 44 },
];
music("assets/audio/music.wav", "assets/audio/music.mid", {
  bpm: 64, seed: 141, channels: "stereo", durationMs: 34000, timeSig: [4, 4],
  tracks: [
    { name: "pad", instrument: "synth_pad", fx: { gain: -6, reverb: 0.5, env: "swell" }, notes: pad },
    { name: "bass", instrument: "bass_electric", fx: { gain: -5, reverb: 0.2 }, notes: bass },
    { name: "vibes", instrument: "vibraphone", fx: { gain: -4, reverb: 0.6, pan: -0.2 },
      notes: pings.filter((n) => !n.box) },
    { name: "box", instrument: "music_box", fx: { gain: -6, reverb: 0.65, pan: 0.25 },
      notes: pings.filter((n) => n.box) },
  ],
});

console.log("All Deepcore audio assets generated.");
