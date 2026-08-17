// Shared asset-generation helpers. Wraps the on-PATH tools (draw, particle-2d,
// sfx-synth, sfx-sample, music) so generator scripts stay declarative.
//
// Sprites: build an action-log array and call `draw render` once (fast, one spawn).
// Sheets:  each frame is its own sprite PNG (one file per frame), exactly as the
//          contract wants ("frames are separate files, never regions of one image").
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { tmpdir } from "node:os";

export const ROOT = resolve(process.cwd());
export const ASSETS = resolve(ROOT, "assets");
const SAMPLE_PACK = process.env.TCAB_SAMPLE_PACK || "combat-core@0.1.0";
const SAMPLE_PACK_DIR = process.env.TCAB_SAMPLE_PACK_DIR || "/opt/sample-packs/pack";
const BANK = process.env.TCAB_INSTRUMENT_BANK || "gm-lite";
const BANK_DIR = process.env.TCAB_INSTRUMENT_BANK_DIR || "/opt/instrument-banks/gm-lite";

// ---- Canonical palette (specs/overview.md) --------------------------------
export const P = {
  void: "#05070a",
  sky: "#1b2536",
  camp: "#2c2620",
  topsoil: "#3a2c1f",
  rockbed: "#3a3d44",
  deepstone: "#20242c",
  coreshell: "#3a1512",
  coreGlow: "#ff6a2a",
  bedrock: "#0c0f14",
  stone: "#4c5360",
  tunnel: "#0a0d12",
  lip: "#171b22",
  ferron: "#b8794a",
  marlite: "#c9a24a",
  cuprite: "#4fb0a0",
  argenite: "#cdd6e0",
  cobaltine: "#6a72c8",
  voltite: "#5a8cff",
  halcite: "#b6e34a",
  pyronium: "#ff8a3a",
  cindrite: "#ff5230",
  adamite: "#8affda",
  verdite: "#3fd07a",
  roselite: "#ff5f8f",
  aurite: "#ffcf4a",
  resonite: "#4ad0ff",
  cryenite: "#b98cff",
  coreSample: "#ff4a2a",
  gas: "#9ad24a",
  lava: "#ff5220",
  fuel: "#ffcf4a",
  hull: "#46d6e6",
  cargo: "#c48a52",
  credits: "#ffd23a",
  suit: "#ffcf9a",
  flame: "#ffa63a",
  alert: "#ff5a52",
  panel: "#141a20",
  text: "#e8eef5",
  text2: "#93a2b2",
  text3: "#5d6b7a",
};

let TMP = resolve(tmpdir(), "deepcore-assets");
mkdirSync(TMP, { recursive: true });
let counter = 0;

// ---- color math -----------------------------------------------------------
function hexToRgb(h) {
  h = h.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}
export function shade(hex, amt) {
  // amt in [-1,1]; negative darkens, positive lightens toward white
  const [r, g, b] = hexToRgb(hex);
  if (amt >= 0) return rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
  return rgbToHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export function withAlpha(hex, a) {
  const al = Math.max(0, Math.min(255, Math.round(a * 255))).toString(16).padStart(2, "0");
  return hex + al;
}

// ---- deterministic RNG for texture scatter --------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- op builder -----------------------------------------------------------
export class Ops {
  constructor() { this.list = []; }
  bg(color) { this.list.push({ op: "fill_background", color }); return this; }
  px(x, y, color) { this.list.push({ op: "set_pixel", x: Math.round(x), y: Math.round(y), color }); return this; }
  rect(x, y, w, h, color) { this.list.push({ op: "fill_rect", x: Math.round(x), y: Math.round(y), width: Math.max(0, Math.round(w)), height: Math.max(0, Math.round(h)), color }); return this; }
  srect(x, y, w, h, color) { this.list.push({ op: "stroke_rect", x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h), color }); return this; }
  line(x0, y0, x1, y1, color) { this.list.push({ op: "line", x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), color }); return this; }
  circle(cx, cy, r, color) { this.list.push({ op: "fill_circle", cx: Math.round(cx), cy: Math.round(cy), r: Math.max(0, Math.round(r)), color }); return this; }
  scircle(cx, cy, r, color) { this.list.push({ op: "stroke_circle", cx: Math.round(cx), cy: Math.round(cy), r: Math.round(r), color }); return this; }
  flood(x, y, color) { this.list.push({ op: "flood_fill", x: Math.round(x), y: Math.round(y), color }); return this; }
  mirror(axisX) { this.list.push({ op: "mirror_horizontal", axis_x: Math.round(axisX) }); return this; }
  // rounded filled bar (capsule-ish) via rect + end circles
  bar(x, y, w, h, color) {
    const r = Math.floor(Math.min(w, h) / 2);
    this.rect(x + r, y, w - 2 * r, h, color);
    this.rect(x, y + r, w, h - 2 * r, color);
    this.circle(x + r, y + r, r, color);
    this.circle(x + w - r - 1, y + r, r, color);
    this.circle(x + r, y + h - r - 1, r, color);
    this.circle(x + w - r - 1, y + h - r - 1, r, color);
    return this;
  }
  // filled ellipse approximated by stacked rows
  ellipse(cx, cy, rx, ry, color) {
    for (let dy = -ry; dy <= ry; dy++) {
      const t = 1 - (dy * dy) / (ry * ry);
      if (t < 0) continue;
      const w = Math.round(rx * Math.sqrt(t));
      this.rect(cx - w, cy + dy, 2 * w + 1, 1, color);
    }
    return this;
  }
  add(other) { this.list.push(...other.list); return this; }
}

// ---- render a single sprite -----------------------------------------------
export function sprite(outPath, w, h, ops, background = "transparent") {
  const list = ops instanceof Ops ? ops.list : ops;
  const actions = resolve(TMP, `a${counter++}.json`);
  writeFileSync(actions, JSON.stringify(list));
  const abs = resolve(ROOT, outPath);
  mkdirSync(dirname(abs), { recursive: true });
  execFileSync("draw", ["render", "--actions", actions, "--out", abs, "--width", String(w), "--height", String(h), "--background", background], { stdio: ["ignore", "ignore", "inherit"] });
}

// ---- particle system ------------------------------------------------------
// spec: array of {name, shape, args:{...}, forces:{...}, particle:{...}}
export function particleSystem(outSystemPath, { width = 160, height = 160, durationMs = 1000, fps = 30, loop = false, emitters, globalForces }) {
  const abs = resolve(ROOT, outSystemPath);
  mkdirSync(dirname(abs), { recursive: true });
  const cfgPath = resolve(TMP, `p${counter++}.config.json`);
  const logPath = resolve(TMP, `p${counter}.log.json`);
  const gifPath = resolve(TMP, `p${counter}.gif`);
  const cfg = { width, height, duration_ms: durationMs, fps, log: logPath, preview: gifPath, system: abs };
  writeFileSync(cfgPath, JSON.stringify(cfg));
  const run = (args) => execFileSync("particle-2d", ["--config", cfgPath, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  run(["init"]);
  if (globalForces) run(["set-forces", ...forceArgs(globalForces)]);
  for (const e of emitters) {
    const a = ["add-emitter", "--name", e.name, "--shape", e.shape, "--x", String(e.x ?? width / 2), "--y", String(e.y ?? height / 2)];
    if (e.radius != null) a.push("--radius", String(e.radius));
    if (e.sizeX != null) a.push("--size-x", String(e.sizeX));
    if (e.sizeY != null) a.push("--size-y", String(e.sizeY));
    if (e.rate != null) a.push("--rate", String(e.rate));
    if (e.burst != null) a.push("--burst", String(e.burst));
    if (e.at != null) a.push("--at", String(e.at));
    a.push("--lifetime", String(e.lifetime));
    if (e.lifetimeSpread != null) a.push("--lifetime-spread", String(e.lifetimeSpread));
    a.push("--speed", String(e.speed));
    if (e.speedSpread != null) a.push("--speed-spread", String(e.speedSpread));
    if (e.dirX != null) a.push("--dir-x", String(e.dirX));
    if (e.dirY != null) a.push("--dir-y", String(e.dirY));
    if (e.coneAngle != null) a.push("--cone-angle", String(e.coneAngle));
    if (e.seed != null) a.push("--seed", String(e.seed));
    run(a);
    if (e.forces) run(["set-forces", "--emitter", e.name, ...forceArgs(e.forces)]);
    if (e.particle) run(["set-particle", "--emitter", e.name, ...particleArgs(e.particle)]);
  }
  run(["set-timeline", "--loop", loop ? "true" : "false"]);
  run(["render"]);
}
function forceArgs(f) {
  const a = [];
  if (f.gravity != null) a.push("--gravity", String(f.gravity));
  if (f.gravityDir) a.push("--gravity-dir", f.gravityDir);
  if (f.drag != null) a.push("--drag", String(f.drag));
  if (f.radial != null) a.push("--radial", String(f.radial));
  if (f.vortex != null) a.push("--vortex", String(f.vortex));
  if (f.turbulence) a.push("--turbulence", f.turbulence);
  if (f.wind) a.push("--wind", f.wind);
  return a;
}
function particleArgs(p) {
  const a = [];
  if (p.sizeCurve) a.push("--size-curve", p.sizeCurve);
  if (p.sizeFrom != null) a.push("--size-from", String(p.sizeFrom));
  if (p.sizeTo != null) a.push("--size-to", String(p.sizeTo));
  if (p.opacityCurve) a.push("--opacity-curve", p.opacityCurve);
  if (p.opacityFrom != null) a.push("--opacity-from", String(p.opacityFrom));
  if (p.opacityTo != null) a.push("--opacity-to", String(p.opacityTo));
  if (p.color) a.push("--color-gradient", p.color);
  if (p.rotation != null) a.push("--rotation", String(p.rotation));
  if (p.stretch != null) a.push("--stretch", String(p.stretch));
  return a;
}

// ---- audio: sfx-synth -----------------------------------------------------
export function synth(outWav, { durationMs = 1200, seed = 1, channels = "mono", voices = [], busFx = [] }) {
  const abs = resolve(ROOT, outWav);
  mkdirSync(dirname(abs), { recursive: true });
  const cfgPath = resolve(TMP, `sy${counter++}.config.json`);
  writeFileSync(cfgPath, JSON.stringify({ sample_rate: 44100, channels, max_duration_ms: durationMs, seed, preview: resolve(TMP, `sy${counter}.png`), wav: abs }));
  const run = (args) => execFileSync("sfx-synth", ["--config", cfgPath, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  run(["init"]);
  for (const v of voices) runVoice("sfx-synth", cfgPath, v);
  for (const fx of busFx) run(fx);
  run(["render"]);
}

// ---- audio: sfx-sample ----------------------------------------------------
export function sample(outWav, { durationMs = 1600, seed = 1, channels = "mono", samples = [], voices = [], busFx = [] }) {
  const abs = resolve(ROOT, outWav);
  mkdirSync(dirname(abs), { recursive: true });
  const cfgPath = resolve(TMP, `sp${counter++}.config.json`);
  writeFileSync(cfgPath, JSON.stringify({ sample_rate: 44100, channels, max_duration_ms: durationMs, seed, sample_pack: SAMPLE_PACK, pack_dir: SAMPLE_PACK_DIR, preview: resolve(TMP, `sp${counter}.png`), wav: abs }));
  const run = (args) => execFileSync("sfx-sample", ["--config", cfgPath, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  run(["init"]);
  for (const s of samples) {
    const a = ["add-sample", "--name", s.name, "--t", String(s.t ?? 0)];
    if (s.gain != null) a.push("--gain", String(s.gain));
    if (s.pitch != null) a.push("--pitch", String(s.pitch));
    if (s.trim) a.push("--trim", s.trim);
    if (s.fadeIn != null) a.push("--fade-in", String(s.fadeIn));
    if (s.fadeOut != null) a.push("--fade-out", String(s.fadeOut));
    if (s.reverse) a.push("--reverse");
    run(a);
  }
  for (const v of voices) runVoice("sfx-sample", cfgPath, v);
  for (const fx of busFx) run(fx);
  run(["render"]);
}

function runVoice(bin, cfgPath, v) {
  const run = (args) => execFileSync(bin, ["--config", cfgPath, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  const a = ["add-voice", "--name", v.name, "--wave", v.wave];
  if (v.freq != null) a.push("--freq", String(v.freq));
  if (v.gain != null) a.push("--gain", String(v.gain));
  if (v.pan != null) a.push("--pan", String(v.pan));
  if (v.start != null) a.push("--start", String(v.start));
  if (v.dur != null) a.push("--dur", String(v.dur));
  run(a);
  if (v.env) {
    const e = ["set-envelope", "--voice", v.name];
    if (typeof v.env === "string") e.push("--env", v.env);
    else { for (const [k, val] of Object.entries(v.env)) e.push("--" + k, String(val)); }
    run(e);
  }
  if (v.pitch) run(["set-pitch", "--voice", v.name, "--slide-to", String(v.pitch.to), "--over", String(v.pitch.over)]);
  if (v.vibrato) run(["add-vibrato", "--voice", v.name, "--rate", String(v.vibrato.rate), "--depth", String(v.vibrato.depth)]);
  if (v.fm) run(["add-fm", "--voice", v.name, "--carrier", String(v.fm.carrier ?? v.freq ?? 440), "--modulator", String(v.fm.modulator), "--index", String(v.fm.index)]);
  if (v.filter) { const fa = ["add-filter", "--voice", v.name, "--type", v.filter.type, "--cutoff", String(v.filter.cutoff)]; if (v.filter.resonance != null) fa.push("--resonance", String(v.filter.resonance)); if (v.filter.sweepTo != null) fa.push("--sweep-to", String(v.filter.sweepTo)); if (v.filter.over != null) fa.push("--over", String(v.filter.over)); run(fa); }
  if (v.distortion != null) run(["add-distortion", "--voice", v.name, "--drive", String(v.distortion)]);
  if (v.bitcrush) run(["add-bitcrush", "--voice", v.name, "--bits", String(v.bitcrush.bits), "--rate", String(v.bitcrush.rate)]);
}

// ---- music ----------------------------------------------------------------
export function music(outWav, outMid, { bpm = 72, seed = 5, channels = "stereo", durationMs = 32000, timeSig, tracks = [] }) {
  const wavAbs = resolve(ROOT, outWav);
  const midAbs = resolve(ROOT, outMid);
  mkdirSync(dirname(wavAbs), { recursive: true });
  const cfgPath = resolve(TMP, `mu${counter++}.config.json`);
  writeFileSync(cfgPath, JSON.stringify({ sample_rate: 44100, channels, max_duration_ms: durationMs, seed, instrument_bank: BANK, bank_dir: BANK_DIR, preview: resolve(TMP, `mu${counter}.png`), wav: wavAbs, mid: midAbs }));
  const run = (args) => execFileSync("music", ["--config", cfgPath, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  run(["init"]);
  run(["set-tempo", "--bpm", String(bpm)]);
  if (timeSig) run(["set-time-signature", "--num", String(timeSig[0]), "--den", String(timeSig[1])]);
  for (const t of tracks) {
    run(["define-track", "--name", t.name, "--instrument", t.instrument]);
    if (t.fx) { const fa = ["set-track-fx", "--track", t.name]; for (const [k, v] of Object.entries(t.fx)) fa.push("--" + k, String(v)); run(fa); }
    for (const n of t.notes) run(["add-note", "--track", t.name, "--pitch", String(n.p), "--t", String(n.t), "--dur", String(n.d), "--velocity", String(n.v ?? 90)]);
  }
  run(["render"]);
}

export function clean() { try { rmSync(TMP, { recursive: true, force: true }); } catch {} }
