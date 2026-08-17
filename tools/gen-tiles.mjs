// Band rock tiles (3 variants each), bedrock border, unbreakable stone, tunnel
// interior fill, and the drill-damage crack overlay frames. Fine, even grain
// per the spec — many tiny specks, not a few big blotches.
import { Ops, sprite, shade, mix, withAlpha, mulberry32, P } from "./assetlib.mjs";

const T = 80;

function grainTile(base, seed, { emberColor = null, clumpAmt = 0.06 } = {}) {
  const o = new Ops();
  const rng = mulberry32(seed);
  o.bg(base);
  // dense fine grain: an even field of tiny specks across the whole tile
  for (let i = 0; i < 520; i++) {
    const x = rng() * T, y = rng() * T;
    const a = 0.14 + rng() * 0.24;
    const dark = rng() < 0.6;
    const c = withAlpha(shade(base, dark ? -(0.16 + rng() * 0.2) : 0.1 + rng() * 0.16), a);
    const roll = rng();
    if (roll < 0.12) o.rect(x, y, 2, 1, c);
    else if (roll < 0.2) o.rect(x, y, 1, 2, c);
    else o.px(x, y, c);
  }
  // a scattering of tiny even pebbles for grain, low contrast
  for (let i = 0; i < 26; i++) {
    const x = rng() * T, y = rng() * T;
    o.circle(x, y, 1, withAlpha(shade(base, rng() < 0.5 ? -0.22 : 0.14), 0.3));
  }
  // a few short hairline cracks
  for (let i = 0; i < 4; i++) {
    let x = rng() * T, y = rng() * T;
    const c = withAlpha(shade(base, -0.35), 0.4);
    const steps = 3 + Math.floor(rng() * 4);
    for (let s = 0; s < steps; s++) {
      const nx = x + (rng() - 0.5) * 8, ny = y + (rng() - 0.5) * 8;
      o.line(x, y, nx, ny, c);
      x = nx; y = ny;
    }
  }
  // ember flecks for coreshell
  if (emberColor) {
    for (let i = 0; i < 14; i++) {
      const x = rng() * T, y = rng() * T;
      o.px(x, y, withAlpha(emberColor, 0.4 + rng() * 0.4));
      if (rng() < 0.3) o.circle(x, y, 1, withAlpha(emberColor, 0.3));
    }
  }
  return o;
}

const bands = [
  { name: "topsoil", base: P.topsoil },
  { name: "rockbed", base: P.rockbed },
  { name: "deepstone", base: P.deepstone },
  { name: "coreshell", base: P.coreshell, ember: P.coreGlow },
];

for (const b of bands) {
  for (let v = 0; v < 3; v++) {
    sprite(`assets/tiles/${b.name}_${v}.png`, T, T, grainTile(b.base, 1000 + v * 97 + b.name.length * 13, { emberColor: b.ember }), b.base);
  }
}

// Bedrock border — near-black, hard, riveted
{
  const o = new Ops();
  const rng = mulberry32(555);
  o.bg(P.bedrock);
  for (let i = 0; i < 120; i++) o.px(rng() * T, rng() * T, withAlpha(shade(P.bedrock, rng() < 0.5 ? -0.4 : 0.25), 0.4));
  // blocky masonry seams
  for (let y = 0; y <= T; y += 20) o.rect(0, y, T, 1, withAlpha("#000000", 0.5));
  for (let x = 0; x <= T; x += 20) o.rect(x, 0, 1, T, withAlpha("#000000", 0.4));
  o.srect(1, 1, T - 2, T - 2, withAlpha(shade(P.bedrock, 0.3), 0.3));
  sprite("assets/tiles/bedrock.png", T, T, o, P.bedrock);
}

// Unbreakable stone — smooth cold steely boulder, distinct silhouette
function stoneTile(seed) {
  const o = new Ops();
  const rng = mulberry32(seed);
  o.bg("#00000000");
  const base = P.stone;
  // rounded boulder body
  o.circle(40, 42, 34, shade(base, -0.15));
  o.circle(40, 40, 32, base);
  o.rect(6, 40, 68, 34, base);
  o.circle(6, 40, 0, base);
  // smooth top-left sheen
  o.circle(30, 30, 14, shade(base, 0.22));
  o.circle(26, 26, 7, shade(base, 0.38));
  // bottom shadow
  o.ellipse(40, 66, 30, 8, shade(base, -0.28));
  // rivets around the rim
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2 + 0.3;
    const x = 40 + Math.cos(ang) * 27, y = 42 + Math.sin(ang) * 27;
    o.circle(x, y, 2, shade(base, -0.3));
    o.px(x, y - 1, shade(base, 0.3));
  }
  // subtle cool speckle (very fine, low contrast — reads as smooth stone)
  for (let i = 0; i < 40; i++) {
    const x = 10 + rng() * 60, y = 12 + rng() * 56;
    o.px(x, y, withAlpha(shade(base, rng() < 0.5 ? -0.2 : 0.18), 0.3));
  }
  return o;
}
sprite("assets/tiles/stone_0.png", T, T, stoneTile(700));
sprite("assets/tiles/stone_1.png", T, T, stoneTile(701));

// Tunnel interior fill — dark carved rubble (code shapes the lip/rounded region)
{
  const o = new Ops();
  const rng = mulberry32(42);
  o.bg(P.tunnel);
  // faint, low-contrast rubble grain (kept dark so a cavern doesn't read as sky)
  for (let i = 0; i < 70; i++) {
    const x = rng() * T, y = rng() * T;
    o.px(x, y, withAlpha(shade(P.tunnel, rng() < 0.7 ? -0.4 : 0.22), 0.18 + rng() * 0.18));
  }
  // faint rubble on the floor
  for (let i = 0; i < 10; i++) {
    const x = 8 + rng() * 64;
    o.circle(x, 72 + rng() * 4, 1 + rng() * 2, withAlpha(shade(P.lip, 0.4), 0.5));
  }
  sprite("assets/tiles/tunnel_fill.png", T, T, o, P.tunnel);
}

// Drill-damage crack overlay — 4 transparent frames, hairline -> shattered
function crackFrame(level) {
  const o = new Ops();
  const rng = mulberry32(9000 + level);
  o.bg("#00000000");
  const dark = "#0a0a0c";
  const nCracks = [2, 3, 5, 7][level];
  const alpha = [0.4, 0.55, 0.72, 0.9][level];
  const spread = [10, 16, 26, 40][level];
  for (let i = 0; i < nCracks; i++) {
    let x = 40 + (rng() - 0.5) * 20, y = 40 + (rng() - 0.5) * 20;
    const branches = 2 + Math.floor(rng() * (2 + level));
    for (let br = 0; br < branches; br++) {
      let cx = x, cy = y;
      const steps = 3 + Math.floor(rng() * 4);
      for (let s = 0; s < steps; s++) {
        const nx = cx + (rng() - 0.5) * spread, ny = cy + (rng() - 0.5) * spread;
        o.line(cx, cy, nx, ny, withAlpha(dark, alpha));
        if (level >= 2) o.px(cx, cy - 1, withAlpha("#ffffff", 0.12));
        cx = nx; cy = ny;
      }
    }
  }
  if (level === 3) {
    // shattered face — chips popping
    for (let i = 0; i < 10; i++) {
      const x = 12 + rng() * 56, y = 12 + rng() * 56;
      o.circle(x, y, 1 + rng() * 2, withAlpha(dark, 0.5));
    }
  }
  return o;
}
for (let l = 0; l < 4; l++) sprite(`assets/cracks/crack_${l}.png`, T, T, crackFrame(l));

console.log("tiles: bands, bedrock, stone, tunnel, cracks done");
