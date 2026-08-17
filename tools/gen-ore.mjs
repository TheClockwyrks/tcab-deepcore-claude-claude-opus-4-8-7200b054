// Ore vein overlays (10), gemstones (3), material nodes (2), the Core tile, the
// Core Sample icon, and the animated lava shimmer. Ore = a smear that reaches the
// tile edges so adjacent cells read continuous; gems = cut faceted jewels;
// materials = raw crystal clusters. All overlays transparent except lava/core.
import { Ops, sprite, shade, mix, withAlpha, mulberry32, P } from "./assetlib.mjs";

const T = 80;

// A translucent mineral smear spanning the tile on a diagonal, feathering at edges.
function smear(o, color, seed, { density = 1, alpha = 0.7 } = {}) {
  const rng = mulberry32(seed);
  // main vein: overlapping discs along a diagonal that runs off both edges
  const angle = (rng() * 0.6 - 0.3) + (rng() < 0.5 ? 0.9 : 2.2);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const cx = 40 + (rng() - 0.5) * 16, cy = 40 + (rng() - 0.5) * 16;
  for (let t = -50; t <= 50; t += 4) {
    const x = cx + dx * t, y = cy + dy * t;
    const edge = Math.min(x, T - x, y, T - y);
    const fade = Math.max(0.12, Math.min(1, edge / 22));
    const r = (10 + Math.sin(t * 0.2) * 4) * density;
    o.circle(x, y, r, withAlpha(color, alpha * fade * 0.5));
    o.circle(x, y, r * 0.6, withAlpha(color, alpha * fade * 0.7));
  }
  // a shorter cross vein for spread toward edges
  for (let t = -40; t <= 40; t += 5) {
    const x = cx - dy * t * 0.6, y = cy + dx * t * 0.6;
    const edge = Math.min(x, T - x, y, T - y);
    const fade = Math.max(0.1, Math.min(1, edge / 20));
    o.circle(x, y, 6 * density, withAlpha(color, alpha * fade * 0.4));
  }
  return { cx, cy, dx, dy, rng };
}

function fleck(o, color, seed, n, sz = 1) {
  const rng = mulberry32(seed + 7);
  for (let i = 0; i < n; i++) {
    const x = 6 + rng() * 68, y = 6 + rng() * 68;
    const edge = Math.min(x, T - x, y, T - y);
    if (rng() > Math.min(1, edge / 10 + 0.3)) continue;
    o.circle(x, y, sz * (0.6 + rng() * 0.8), withAlpha(color, 0.6 + rng() * 0.35));
    if (rng() < 0.4) o.px(x - 1, y - 1, withAlpha(shade(color, 0.5), 0.7));
  }
}

// crystal shards for crystalline ores
function shards(o, color, seed, n) {
  const rng = mulberry32(seed + 3);
  for (let i = 0; i < n; i++) {
    const x = 12 + rng() * 56, y = 12 + rng() * 56;
    const h = 5 + rng() * 8, w = 2 + rng() * 2;
    const ang = rng() * Math.PI;
    const tx = x + Math.cos(ang) * h, ty = y + Math.sin(ang) * h;
    o.line(x, y, tx, ty, withAlpha(shade(color, -0.1), 0.85));
    o.line(x - 1, y, tx - 1, ty, withAlpha(color, 0.8));
    o.line(x + 1, y, tx + 1, ty, withAlpha(shade(color, 0.35), 0.7));
    o.circle(tx, ty, 1, withAlpha(shade(color, 0.6), 0.9));
  }
}

const ores = {
  ferron: (o) => { smear(o, P.ferron, 11, { alpha: 0.62 }); fleck(o, shade(P.ferron, 0.2), 11, 40, 1); fleck(o, shade(P.ferron, -0.3), 12, 22, 1); },
  marlite: (o) => { smear(o, P.marlite, 21, { alpha: 0.6 }); fleck(o, shade(P.marlite, 0.28), 21, 44, 1); fleck(o, "#8a6a2a", 22, 18, 1); },
  cuprite: (o) => { smear(o, P.cuprite, 31, { alpha: 0.68 }); const r = mulberry32(35); for (let i = 0; i < 16; i++) { const x = 10 + r() * 60, y = 10 + r() * 60; o.circle(x, y, 2.5 + r() * 2, withAlpha(P.cuprite, 0.85)); o.circle(x - 1, y - 1, 1, withAlpha(shade(P.cuprite, 0.5), 0.9)); } },
  argenite: (o) => { smear(o, P.argenite, 41, { alpha: 0.5 }); const r = mulberry32(43); for (let i = 0; i < 10; i++) { let x = 8 + r() * 64, y = 8 + r() * 64; for (let s = 0; s < 4; s++) { const nx = x + (r() - 0.5) * 22, ny = y + (r() - 0.5) * 22; o.line(x, y, nx, ny, withAlpha(P.argenite, 0.9)); o.line(x, y + 1, nx, ny + 1, withAlpha(shade(P.argenite, -0.3), 0.5)); x = nx; y = ny; } } },
  cobaltine: (o) => { smear(o, P.cobaltine, 51, { alpha: 0.6 }); shards(o, P.cobaltine, 51, 14); },
  voltite: (o) => { smear(o, P.voltite, 61, { alpha: 0.62 }); shards(o, P.voltite, 61, 16); const r = mulberry32(66); for (let i = 0; i < 8; i++) o.circle(12 + r() * 56, 12 + r() * 56, 1, withAlpha("#cfe0ff", 0.9)); },
  halcite: (o) => { smear(o, P.halcite, 71, { alpha: 0.6 }); const r = mulberry32(75); for (let i = 0; i < 18; i++) { const x = 10 + r() * 60, y = 10 + r() * 60; o.circle(x, y, 2.5 + r() * 2, withAlpha(P.halcite, 0.8)); o.circle(x - 1, y - 1, 1, withAlpha("#e8ffb0", 0.9)); } },
  pyronium: (o) => { smear(o, P.pyronium, 81, { alpha: 0.5 }); const r = mulberry32(85); for (let i = 0; i < 14; i++) { const x = 10 + r() * 60, y = 10 + r() * 60; o.circle(x, y, 4, withAlpha(P.pyronium, 0.35)); o.circle(x, y, 2, withAlpha("#ffd28a", 0.9)); o.circle(x, y, 1, withAlpha("#fff2c8", 1)); } },
  cindrite: (o) => { smear(o, P.cindrite, 91, { alpha: 0.5 }); const r = mulberry32(95); for (let i = 0; i < 14; i++) { const x = 10 + r() * 60, y = 10 + r() * 60; o.circle(x, y, 4.5, withAlpha(P.cindrite, 0.38)); o.circle(x, y, 2, withAlpha("#ff8a4a", 0.9)); o.circle(x, y, 1, withAlpha("#ffe0a0", 1)); } },
  adamite: (o) => { smear(o, P.adamite, 101, { alpha: 0.4, density: 0.8 }); shards(o, P.adamite, 101, 8); const r = mulberry32(105); for (let i = 0; i < 6; i++) { const x = 16 + r() * 48, y = 16 + r() * 48; o.circle(x, y, 2, withAlpha("#d8fff0", 0.95)); o.circle(x, y, 4, withAlpha(P.adamite, 0.3)); } },
};
for (const [name, fn] of Object.entries(ores)) { const o = new Ops(); o.bg("#00000000"); fn(o); sprite(`assets/ore/${name}.png`, T, T, o); }

// ---- Gemstones: brilliant-cut faceted jewels ------------------------------
function gem(color) {
  const o = new Ops();
  o.bg("#00000000");
  const cx = 40, cy = 42;
  // subtle glow in rock
  o.circle(cx, cy, 22, withAlpha(color, 0.12));
  o.circle(cx, cy, 16, withAlpha(color, 0.16));
  const dark = shade(color, -0.4), lt = shade(color, 0.45), bright = shade(color, 0.7);
  // crown table (top) + girdle + pavilion (point)
  // top table
  o.rect(cx - 10, cy - 14, 20, 8, mix(color, lt, 0.4));
  o.line(cx - 10, cy - 14, cx + 10, cy - 14, bright);
  // crown facets
  const gx = 18; // girdle half-width
  // left/right crown slants
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    o.line(cx - 10 - (gx - 10) * t, cy - 6, cx - 10, cy - 14, mix(dark, color, 0.5));
    o.line(cx + 10 + (gx - 10) * t, cy - 6, cx + 10, cy - 14, mix(color, lt, 0.4));
  }
  // girdle band
  o.rect(cx - gx, cy - 6, gx * 2, 3, mix(color, dark, 0.3));
  // pavilion (triangle down to a point)
  for (let y = 0; y <= 26; y++) {
    const t = y / 26;
    const w = Math.round(gx * (1 - t));
    const face = y < 13 ? (y % 3 === 0 ? shade(color, 0.15) : color) : shade(color, -0.15 - t * 0.2);
    o.rect(cx - w, cy - 3 + y, 2 * w + 1, 1, face);
  }
  // facet lines on pavilion
  o.line(cx, cy - 3, cx, cy + 22, mix(color, dark, 0.5));
  o.line(cx - gx, cy - 3, cx, cy + 22, mix(color, dark, 0.4));
  o.line(cx + gx, cy - 3, cx, cy + 22, mix(color, lt, 0.3));
  o.line(cx - gx / 2, cy - 3, cx, cy + 12, withAlpha(bright, 0.5));
  // bright glint
  o.circle(cx - 5, cy - 11, 2, "#ffffff");
  o.px(cx - 3, cy - 9, withAlpha("#ffffff", 0.7));
  // dark outline for pop
  o.line(cx - 10, cy - 14, cx + 10, cy - 14, withAlpha("#000000", 0.3));
  return o;
}
sprite("assets/gems/verdite.png", T, T, gem(P.verdite));
sprite("assets/gems/roselite.png", T, T, gem(P.roselite));
sprite("assets/gems/aurite.png", T, T, gem(P.aurite));

// ---- Material nodes: raw crystal clusters in rock -------------------------
function materialNode(color) {
  const o = new Ops();
  o.bg("#00000000");
  const cx = 40, cy = 46;
  o.circle(cx, cy, 26, withAlpha(color, 0.14)); // glow
  // rocky socket
  o.ellipse(cx, cy + 14, 24, 8, withAlpha("#0a0d12", 0.5));
  const dark = shade(color, -0.35), lt = shade(color, 0.5), bright = "#ffffff";
  // cluster of angular crystals pointing up/out
  const crystals = [
    [cx, cy + 12, cx - 3, cy - 20, 7],
    [cx - 12, cy + 12, cx - 18, cy - 8, 6],
    [cx + 11, cy + 12, cx + 17, cy - 10, 6],
    [cx - 5, cy + 12, cx - 9, cy - 14, 5],
    [cx + 5, cy + 12, cx + 8, cy - 16, 5],
  ];
  for (const [bx, by, tx, ty, w] of crystals) {
    // body: filled triangle via row scan
    const steps = Math.hypot(tx - bx, ty - by);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = bx + (tx - bx) * t, y = by + (ty - by) * t;
      const ww = w * (1 - t) * 0.5 + 0.5;
      o.rect(x - ww, y, 2 * ww + 1, 2, mix(color, dark, 0.2));
    }
    // lit edge + shaded edge
    o.line(bx - w * 0.4, by, tx, ty, withAlpha(lt, 0.9));
    o.line(bx + w * 0.4, by, tx, ty, withAlpha(dark, 0.8));
    o.circle(tx, ty, 1, bright);
    o.px(tx, ty - 1, bright);
  }
  return o;
}
sprite("assets/materials/resonite.png", T, T, materialNode(P.resonite));
sprite("assets/materials/cryenite.png", T, T, materialNode(P.cryenite));

// ---- The glowing Core tile ------------------------------------------------
{
  const o = new Ops();
  o.bg("#00000000");
  const cx = 40, cy = 40;
  for (let r = 40; r > 0; r -= 2) {
    const t = r / 40;
    o.circle(cx, cy, r, withAlpha(mix("#fff2c8", P.coreSample, t), 1 - t * 0.15));
  }
  o.circle(cx, cy, 40, withAlpha(P.coreGlow, 0.25));
  // molten cracks radiating
  const rng = mulberry32(1234);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + rng() * 0.3;
    o.line(cx, cy, cx + Math.cos(ang) * 38, cy + Math.sin(ang) * 38, withAlpha("#3a1512", 0.4));
  }
  o.circle(cx, cy, 12, "#fff6d8");
  o.circle(cx, cy, 6, "#ffffff");
  sprite("assets/materials/core.png", T, T, o);
}

// ---- Core Sample icon (unstable shard) — for satchel/ground item ----------
{
  const s = 28;
  const o = new Ops();
  o.bg("#00000000");
  const cx = 14, cy = 14;
  o.circle(cx, cy, 13, withAlpha(P.coreSample, 0.3));
  // jagged crystal shard
  const pts = [[cx, cy - 12], [cx + 6, cy - 3], [cx + 4, cy + 10], [cx - 4, cy + 12], [cx - 6, cy - 1]];
  for (let y = -12; y <= 12; y++) {
    o.rect(cx - 6, cy + y, 12, 1, withAlpha(mix(P.coreSample, "#ff8a4a", (y + 12) / 24), 0.9));
  }
  o.line(pts[0][0], pts[0][1], pts[2][0], pts[2][1], "#ffe0a0");
  o.circle(cx, cy - 2, 3, "#fff2c8");
  o.circle(cx - 2, cy - 5, 1, "#ffffff");
  sprite("assets/materials/core_sample.png", s, s, o);
}

// ---- Lava shimmer: 4 full-tile molten frames (code adds the dirt fringe) ---
function lavaFrame(seed) {
  const o = new Ops();
  const rng = mulberry32(seed);
  o.bg(shade(P.lava, -0.35));
  // base molten pool
  o.rect(0, 0, T, T, "#7a1e0a");
  for (let i = 0; i < 60; i++) {
    const x = rng() * T, y = rng() * T, r = 3 + rng() * 8;
    o.circle(x, y, r, withAlpha(mix("#7a1e0a", P.lava, rng()), 0.5));
  }
  // bright churn blobs
  for (let i = 0; i < 22; i++) {
    const x = rng() * T, y = rng() * T, r = 2 + rng() * 5;
    o.circle(x, y, r, withAlpha(mix(P.lava, "#ffb04a", rng()), 0.7));
    o.circle(x, y, r * 0.4, withAlpha("#ffe08a", 0.8));
  }
  // dark crust cracks
  for (let i = 0; i < 8; i++) {
    let x = rng() * T, y = rng() * T;
    for (let s = 0; s < 4; s++) { const nx = x + (rng() - 0.5) * 20, ny = y + (rng() - 0.5) * 20; o.line(x, y, nx, ny, withAlpha("#2a0a04", 0.5)); x = nx; y = ny; }
  }
  return o;
}
for (let f = 0; f < 4; f++) sprite(`assets/hazards/lava_${f}.png`, T, T, lavaFrame(300 + f * 41), "#7a1e0a");

console.log("ore, gems, materials, core, lava done");
