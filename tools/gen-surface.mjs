// Surface buildings (6 + cave mouth), the cumulative escape-rocket assembly
// stages, and the small HUD icons. Palette per specs/overview.md.
import { Ops, sprite, shade, mix, withAlpha, mulberry32, P } from "./assetlib.mjs";

const W = 120, H = 136, G = H - 2; // ground contact line

// shared: a scrapped metal base plate under each structure
function basePlate(o, w = W) {
  o.rect(6, G - 6, w - 12, 8, shade(P.camp, 0.15));
  o.rect(6, G - 6, w - 12, 2, shade(P.camp, 0.35));
  o.rect(4, G - 2, w - 8, 4, shade(P.camp, -0.3));
}
function panelBox(o, x, y, w, h, col) {
  o.rect(x, y, w, h, col);
  o.rect(x, y, w, 2, shade(col, 0.25));
  o.rect(x, y, 2, h, shade(col, 0.18));
  o.rect(x, y + h - 2, w, 2, shade(col, -0.3));
  o.rect(x + w - 2, y, 2, h, shade(col, -0.25));
}
function rivets(o, x, y, w, h, col) {
  for (const [rx, ry] of [[x + 3, y + 3], [x + w - 4, y + 3], [x + 3, y + h - 4], [x + w - 4, y + h - 4]]) o.circle(rx, ry, 1, col);
}

// ---- Fuel Depot: tanks + pump, fuel yellow ----
{
  const o = new Ops(); o.bg("#00000000"); basePlate(o);
  const steel = P.stone;
  // two upright fuel tanks
  for (const tx of [16, 40]) {
    o.bar(tx, 40, 22, G - 46, steel);
    o.rect(tx + 3, 44, 3, G - 54, shade(steel, 0.3));
    o.rect(tx, 52, 22, 4, P.fuel);
    o.rect(tx, 74, 22, 4, shade(P.fuel, -0.2));
    o.circle(tx + 11, 40, 11, shade(steel, 0.1));
    rivets(o, tx, 44, 22, G - 50, shade(steel, -0.25));
  }
  // pump unit
  panelBox(o, 74, 66, 34, G - 66, shade(steel, -0.1));
  o.rect(78, 72, 26, 16, "#0a0d12"); // display
  o.rect(80, 74, 22, 3, P.fuel);
  o.rect(80, 79, 14, 3, shade(P.fuel, -0.2));
  o.circle(91, 97, 4, P.fuel); // fuel drop logo
  // hose + nozzle
  o.line(108, 84, 116, 100, "#1a1a1a"); o.line(108, 85, 116, 101, "#1a1a1a");
  o.rect(112, 98, 6, 8, shade(steel, 0.2));
  // top glow lamp
  o.circle(91, 60, 3, P.fuel); o.circle(91, 60, 5, withAlpha(P.fuel, 0.3));
  sprite("assets/surface/fuel_depot.png", W, H, o);
}

// ---- Ore Market: stall with balance scale + ore crates ----
{
  const o = new Ops(); o.bg("#00000000"); basePlate(o);
  const wood = "#5a4128";
  // posts + awning
  o.rect(12, 46, 5, G - 46, wood); o.rect(W - 17, 46, 5, G - 46, wood);
  // striped awning
  for (let x = 8; x < W - 8; x += 12) { o.rect(x, 38, 6, 12, P.cargo); o.rect(x + 6, 38, 6, 12, shade(P.cargo, -0.3)); }
  o.rect(8, 36, W - 16, 4, shade(wood, 0.2));
  // counter
  o.rect(14, 92, W - 28, G - 92, wood);
  o.rect(14, 92, W - 28, 3, shade(wood, 0.25));
  // ore crates with colored ore
  const oreCols = [P.ferron, P.cuprite, P.voltite];
  oreCols.forEach((c, i) => { const x = 20 + i * 26; o.rect(x, 74, 20, 18, shade(wood, -0.15)); o.srect(x, 74, 20, 18, shade(wood, 0.2)); for (let k = 0; k < 5; k++) o.circle(x + 4 + (k % 3) * 6, 78 + Math.floor(k / 3) * 6, 3, c); });
  // balance scale on counter
  o.rect(58, 60, 2, 16, P.metalLt || "#cdd6e0"); o.line(50, 60, 68, 60, "#cdd6e0");
  o.ellipse(50, 64, 5, 2, P.credits); o.ellipse(68, 64, 5, 2, P.credits);
  o.circle(59, 58, 2, P.credits);
  sprite("assets/surface/ore_market.png", W, H, o);
}

// ---- Save Pad: lit checkpoint dais + beacon ----
{
  const o = new Ops(); o.bg("#00000000");
  const steel = shade(P.stone, -0.1);
  // dais base (stepped)
  o.ellipse(60, G - 2, 46, 9, shade(steel, -0.2));
  o.ellipse(60, G - 6, 42, 8, steel);
  o.ellipse(60, G - 10, 34, 7, shade(steel, 0.12));
  // glowing ring
  o.ellipse(60, G - 12, 26, 5, withAlpha(P.hull, 0.25));
  o.ellipse(60, G - 12, 22, 4, withAlpha(P.hull, 0.5));
  o.ellipse(60, G - 12, 16, 3, withAlpha(P.hull, 0.8));
  // beacon post
  o.rect(57, 52, 6, G - 66, steel);
  o.rect(58, 52, 2, G - 66, shade(steel, 0.3));
  // beacon lamp
  o.circle(60, 48, 8, withAlpha(P.hull, 0.25));
  o.circle(60, 48, 5, P.hull);
  o.circle(60, 46, 2, "#dffbff");
  // upward light beam hint
  o.rect(58, 20, 4, 26, withAlpha(P.hull, 0.18));
  o.rect(59, 12, 2, 34, withAlpha(P.hull, 0.12));
  // corner marker lights
  for (const dx of [-30, 30]) { o.circle(60 + dx, G - 12, 2, P.hull); o.circle(60 + dx, G - 12, 3, withAlpha(P.hull, 0.3)); }
  sprite("assets/surface/save_pad.png", W, H, o);
}

// ---- Upgrade Shop: workshop with gear/wrench sign ----
{
  const o = new Ops(); o.bg("#00000000"); basePlate(o);
  const wall = shade(P.stone, -0.2), roof = "#2a2f38";
  // hut body
  panelBox(o, 14, 52, W - 28, G - 54, wall);
  // slanted roof
  for (let i = 0; i < 20; i++) o.rect(10 + i * 5, 44 + i, W - 20 - i * 10, 2, shade(roof, i % 2 ? 0.1 : -0.1));
  o.rect(8, 50, W - 16, 4, roof);
  // door
  o.rect(52, 84, 18, G - 84, "#0a0d12");
  o.rect(52, 84, 18, 3, shade(wall, 0.2));
  o.circle(66, 100, 1, P.credits);
  // big gear sign
  const gx = 40, gy = 68;
  o.circle(gx, gy, 12, shade(P.metalLt || "#cdd6e0", -0.2));
  for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2; o.rect(gx + Math.cos(ang) * 11 - 2, gy + Math.sin(ang) * 11 - 2, 4, 4, "#cdd6e0"); }
  o.circle(gx, gy, 9, "#cdd6e0"); o.circle(gx, gy, 4, wall);
  // wrench crossed
  o.line(76, 60, 92, 78, "#cdd6e0"); o.line(77, 60, 93, 78, shade("#cdd6e0", -0.2));
  o.circle(76, 60, 3, "#cdd6e0"); o.circle(76, 60, 1, wall);
  // window glow + anvil sparks
  o.rect(78, 84, 14, 12, withAlpha(P.fuel, 0.6)); o.srect(78, 84, 14, 12, shade(wall, 0.2));
  o.circle(85, 90, 1, "#fff2c8");
  sprite("assets/surface/upgrade_shop.png", W, H, o);
}

// ---- Supply Depot: reinforced container with hazard stripes ----
{
  const o = new Ops(); o.bg("#00000000"); basePlate(o);
  const cont = "#4a5320"; // olive supply container
  panelBox(o, 12, 50, W - 24, G - 52, cont);
  // corrugation
  for (let x = 16; x < W - 16; x += 8) o.rect(x, 54, 3, G - 60, shade(cont, -0.15));
  // hazard stripe band
  for (let x = 14; x < W - 14; x += 12) { o.rect(x, 62, 6, 8, P.alert); o.rect(x + 6, 62, 6, 8, "#141a20"); }
  // doors
  o.rect(58, 74, 2, G - 74, shade(cont, -0.4));
  o.rect(30, 100, 6, 4, "#141a20"); o.rect(84, 100, 6, 4, "#141a20"); // latches
  // stacked crates on top
  o.rect(24, 38, 18, 14, "#5a4128"); o.srect(24, 38, 18, 14, shade("#5a4128", 0.2));
  o.rect(46, 40, 16, 12, "#5a4128"); o.srect(46, 40, 16, 12, shade("#5a4128", 0.2));
  o.rect(70, 36, 20, 16, shade(cont, 0.1)); o.srect(70, 36, 20, 16, shade(cont, 0.3));
  o.circle(80, 44, 3, P.alert); // supply marker
  sprite("assets/surface/supply_depot.png", W, H, o);
}

// ---- Launch Pad: gantry tower + console (rocket drawn separately) ----
{
  const o = new Ops(); o.bg("#00000000");
  const steel = P.stone;
  // concrete pad
  o.rect(8, G - 8, W - 16, 10, shade(P.camp, 0.1));
  o.rect(8, G - 8, W - 16, 2, shade(P.camp, 0.28));
  for (let x = 14; x < W - 14; x += 14) o.rect(x, G - 6, 2, 6, shade(P.camp, -0.3));
  // gantry tower (right side scaffolding)
  const tx = 84;
  o.rect(tx, 20, 5, G - 22, steel); o.rect(tx + 24, 20, 5, G - 22, steel);
  for (let y = 26; y < G - 8; y += 14) { o.line(tx, y, tx + 28, y + 14, shade(steel, -0.1)); o.line(tx + 28, y, tx, y + 14, shade(steel, -0.1)); o.rect(tx, y, 28, 2, shade(steel, 0.15)); }
  o.rect(tx - 2, 18, 32, 4, shade(steel, 0.2));
  // service arm reaching left toward rocket
  o.rect(60, 40, 26, 4, steel); o.rect(60, 40, 26, 1, shade(steel, 0.3));
  // warning light on tower
  o.circle(tx + 14, 16, 3, P.alert); o.circle(tx + 14, 16, 4, withAlpha(P.alert, 0.3));
  // control console (left)
  panelBox(o, 12, 90, 30, G - 90, shade(steel, -0.15));
  o.rect(16, 94, 22, 10, "#0a0d12"); o.rect(18, 96, 8, 2, P.hull); o.rect(18, 100, 14, 2, P.fuel);
  o.circle(20, 110, 2, P.alert); o.circle(28, 110, 2, P.gas); o.circle(36, 110, 2, P.fuel);
  sprite("assets/surface/launch_pad.png", W, H, o);
}

// ---- Cave mouth: dark hole with rocky arch (drawn into the ground) ----
{
  const cw = 160, ch = 120;
  const o = new Ops(); o.bg("#00000000");
  // rocky rim
  o.ellipse(cw / 2, ch - 20, 66, 40, shade(P.topsoil, -0.2));
  o.ellipse(cw / 2, ch - 16, 58, 34, "#0a0d12"); // hole
  o.ellipse(cw / 2, ch - 12, 48, 28, "#05070a");
  // rubble chunks on the rim
  const rng = mulberry32(88);
  for (let i = 0; i < 14; i++) { const a = rng() * Math.PI; const x = cw / 2 + Math.cos(a) * (56 + rng() * 8), y = ch - 20 + Math.sin(a) * (34); o.circle(x, y, 3 + rng() * 3, shade(P.topsoil, rng() < 0.5 ? -0.1 : 0.12)); }
  // supports (mine shaft timbers)
  o.rect(cw / 2 - 50, ch - 40, 6, 40, "#3a2c1f"); o.rect(cw / 2 + 44, ch - 40, 6, 40, "#3a2c1f");
  o.rect(cw / 2 - 52, ch - 44, 106, 6, "#4a3620");
  sprite("assets/surface/cave_mouth.png", cw, ch, o);
}

// ---- Rocket assembly stages (cumulative) ----------------------------------
const RW = 96, RH = 210, RB = RH - 4, cxR = RW / 2;
function rocketOps(stage) {
  const o = new Ops(); o.bg("#00000000");
  // launch clamps / mount always present
  o.rect(cxR - 26, RB - 6, 52, 6, shade(P.stone, -0.2));
  o.rect(cxR - 30, RB - 2, 60, 4, shade(P.stone, -0.35));
  o.rect(cxR - 20, RB - 12, 8, 10, P.stone); o.rect(cxR + 12, RB - 12, 8, 10, P.stone);
  if (stage < 1) { // bare pad — a scaffold cradle
    o.line(cxR - 18, RB - 12, cxR - 14, RB - 70, shade(P.stone, -0.1));
    o.line(cxR + 18, RB - 12, cxR + 14, RB - 70, shade(P.stone, -0.1));
    o.rect(cxR - 16, RB - 40, 32, 3, shade(P.stone, 0.1));
    return o;
  }
  const bodyTop = 46, bodyBot = RB - 14, bodyW = 34;
  const hull = "#c9d2dc", hullDk = "#8a94a2", hullSh = "#5a6472";
  // Stage 1: hull frame — body tube + nosecone (bare)
  // body
  o.rect(cxR - bodyW / 2, bodyTop, bodyW, bodyBot - bodyTop, hullDk);
  o.rect(cxR - bodyW / 2, bodyTop, 8, bodyBot - bodyTop, hull); // left highlight
  o.rect(cxR + bodyW / 2 - 6, bodyTop, 6, bodyBot - bodyTop, hullSh); // right shade
  // nosecone
  for (let y = 0; y <= 34; y++) { const t = y / 34; const w = Math.round((bodyW / 2) * t); o.rect(cxR - w, bodyTop - 34 + y, 2 * w + 1, 1, mix(hull, hullDk, t)); }
  o.line(cxR, bodyTop - 34, cxR, bodyTop, withAlpha(hull, 0.5));
  // panel seams
  for (let y = bodyTop + 10; y < bodyBot; y += 16) o.rect(cxR - bodyW / 2, y, bodyW, 1, withAlpha(hullSh, 0.6));
  if (stage >= 2) { // fuel cells — side tanks
    for (const s of [-1, 1]) {
      const bx = cxR + s * (bodyW / 2 + 4) - (s < 0 ? 10 : 0);
      o.bar(bx - 4, bodyTop + 30, 10, bodyBot - bodyTop - 40, s < 0 ? hull : hullDk);
      o.rect(bx - 3, bodyTop + 36, 2, bodyBot - bodyTop - 52, shade(hull, 0.3));
      o.rect(bx - 4, bodyTop + 50, 10, 3, P.fuel);
    }
  }
  if (stage >= 3) { // guidance — nose antenna + fin canards
    o.rect(cxR - 1, bodyTop - 48, 2, 14, P.metalLt || "#cdd6e0");
    o.circle(cxR, bodyTop - 48, 2, P.hull);
    o.circle(cxR, bodyTop - 48, 3, withAlpha(P.hull, 0.4));
    // window
    o.circle(cxR, bodyTop + 14, 5, "#0a0d12"); o.circle(cxR, bodyTop + 14, 4, P.hull); o.circle(cxR - 1, bodyTop + 13, 1, "#dffbff");
  }
  if (stage >= 4) { // thruster — engine bell + main fins
    for (const s of [-1, 1]) {
      o.line(cxR + s * bodyW / 2, bodyBot - 30, cxR + s * (bodyW / 2 + 16), bodyBot, hullDk);
      o.line(cxR + s * bodyW / 2, bodyBot, cxR + s * (bodyW / 2 + 16), bodyBot, hullSh);
      // fill fin
      for (let y = 0; y < 30; y++) { const t = y / 30; o.rect(cxR + (s < 0 ? -(bodyW / 2 + 16 * t) : bodyW / 2), bodyBot - 30 + y, Math.round(16 * t), 1, mix(hullDk, hullSh, t)); }
    }
    // engine bell
    for (let y = 0; y <= 16; y++) { const t = y / 16; const w = 8 + t * 8; o.rect(cxR - w, bodyBot + y, 2 * w, 1, mix(hullSh, "#2a2f38", t)); }
    o.rect(cxR - 8, bodyBot - 2, 16, 3, hullDk);
  }
  if (stage >= 5) { // ignition — lit, glowing, launch-ready
    o.circle(cxR, bodyTop + 14, 4, "#dffbff"); // window lit
    o.rect(cxR - bodyW / 2, bodyTop + 4, bodyW, 2, P.credits); // trim lights
    o.rect(cxR - bodyW / 2, bodyBot - 8, bodyW, 2, P.alert);
    // engine glow
    o.circle(cxR, bodyBot + 16, 10, withAlpha(P.coreGlow, 0.5));
    o.circle(cxR, bodyBot + 14, 6, withAlpha("#fff2c8", 0.8));
    o.circle(cxR, bodyBot + 20, 5, withAlpha(P.flame, 0.6));
    // nose beacon
    o.circle(cxR, bodyTop - 48, 2, "#ffffff");
  }
  return o;
}
for (let s = 0; s <= 5; s++) sprite(`assets/rocket/stage_${s}.png`, RW, RH, rocketOps(s));

// ---- HUD icons (20x20) ----------------------------------------------------
const IS = 20;
function icon(name, draw) { const o = new Ops(); o.bg("#00000000"); draw(o); sprite(`assets/icons/${name}.png`, IS, IS, o); }
icon("fuel", (o) => { o.bar(6, 3, 8, 14, P.fuel); o.rect(8, 5, 2, 8, shade(P.fuel, 0.4)); o.circle(10, 14, 3, shade(P.fuel, -0.2)); o.rect(13, 6, 3, 2, shade(P.fuel, -0.2)); });
icon("hull", (o) => { for (let y = 0; y < 16; y++) { const t = y / 16; const w = Math.round(8 * (1 - Math.max(0, t - 0.5) * 2)); o.rect(10 - w, 2 + y, 2 * w, 1, y < 3 ? shade(P.hull, 0.3) : P.hull); } o.line(10, 3, 10, 17, shade(P.hull, -0.3)); o.line(3, 8, 17, 8, shade(P.hull, -0.3)); });
icon("cargo", (o) => { o.rect(3, 6, 14, 11, P.cargo); o.rect(3, 6, 14, 2, shade(P.cargo, 0.3)); o.rect(3, 4, 5, 3, shade(P.cargo, -0.2)); o.rect(9, 9, 2, 8, shade(P.cargo, -0.3)); o.rect(3, 11, 14, 1, shade(P.cargo, -0.3)); });
icon("credits", (o) => { o.circle(10, 10, 8, shade(P.credits, -0.25)); o.circle(10, 10, 7, P.credits); o.circle(9, 9, 3, shade(P.credits, 0.25)); o.rect(9, 5, 2, 10, shade(P.credits, -0.4)); o.rect(6, 8, 8, 2, shade(P.credits, -0.4)); });
icon("depth", (o) => { o.line(10, 3, 10, 16, P.text2); o.line(6, 12, 10, 16, P.text2); o.line(14, 12, 10, 16, P.text2); o.line(6, 6, 14, 6, withAlpha(P.text2, 0.6)); o.line(6, 9, 14, 9, withAlpha(P.text2, 0.5)); });
icon("resonite", (o) => { o.circle(10, 10, 8, withAlpha(P.resonite, 0.25)); for (let y = 3; y < 17; y++) { const t = (y - 3) / 14; const w = Math.round(5 * (1 - Math.abs(t - 0.4) * 1.4)); o.rect(10 - w, y, 2 * w + 1, 1, mix(P.resonite, shade(P.resonite, -0.3), t)); } o.line(10, 3, 10, 16, shade(P.resonite, 0.4)); o.px(8, 7, "#ffffff"); });
icon("cryenite", (o) => { o.circle(10, 10, 8, withAlpha(P.cryenite, 0.25)); for (let y = 3; y < 17; y++) { const t = (y - 3) / 14; const w = Math.round(5 * (1 - Math.abs(t - 0.4) * 1.4)); o.rect(10 - w, y, 2 * w + 1, 1, mix(P.cryenite, shade(P.cryenite, -0.3), t)); } o.line(10, 3, 10, 16, shade(P.cryenite, 0.4)); o.px(8, 7, "#ffffff"); });

console.log("surface, rocket, icons done");
