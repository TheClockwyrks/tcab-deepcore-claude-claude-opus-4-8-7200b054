// The animated prospector — the headline asset. A parametric rig keeps the
// silhouette, suit, drill and jetpack consistent across every cycle; each state
// varies limb angles, bob, drill bite and jetpack flame. Faces east (+x); the
// game mirrors it to face west. One PNG per frame under assets/miner/<state>/.
import { Ops, sprite, shade } from "./assetlib.mjs";

const S = 80;
// Suit / gear palette (consistent across all frames)
const C = {
  body: "#d98f52",
  bodyLt: "#ffcf9a",
  bodyDk: "#8a4f28",
  bodyShad: "#6e3d1f",
  helmet: "#c76b3a",
  helmetLt: "#f2955a",
  helmetDk: "#7d3d1c",
  visor: "#123038",
  visorLt: "#46d6e6",
  lamp: "#fff2c8",
  lampGlow: "#ffe38a",
  metal: "#93a2b2",
  metalDk: "#4c5360",
  metalLt: "#cdd6e0",
  tank: "#5a6472",
  boot: "#242a30",
  glove: "#33291f",
  drill: "#aab4c0",
  drillDk: "#5a6472",
  bit: "#e6ecf3",
  bitTip: "#ffcf4a",
  flame1: "#ffe6a0",
  flame2: "#ffa63a",
  flame3: "#ff6a2a",
};

// deg -> unit vector
const V = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];

// a limb drawn as a tapered capsule between two joints
function limb(o, x0, y0, x1, y1, w0, w1, color) {
  const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const r = (w0 + (w1 - w0) * t) / 2;
    o.circle(x, y, r, color);
  }
}

// The jetpack tank sits on the back (west side = left of center).
function jetpack(o, cx, cy, flame) {
  // straps
  o.rect(cx - 2, cy - 4, 18, 3, C.bodyDk);
  o.rect(cx - 2, cy + 6, 18, 3, C.bodyDk);
  // tank body
  o.bar(cx - 8, cy - 8, 12, 24, C.tank);
  o.bar(cx - 8, cy - 8, 5, 24, C.metalDk);
  o.rect(cx - 5, cy - 5, 2, 18, C.metalLt); // highlight
  o.circle(cx - 2, cy - 4, 2, C.metal); // valve
  // twin nozzles at base
  o.rect(cx - 7, cy + 15, 4, 4, C.metalDk);
  o.rect(cx - 1, cy + 15, 4, 4, C.metalDk);
  o.rect(cx - 7, cy + 18, 4, 2, C.metal);
  o.rect(cx - 1, cy + 18, 4, 2, C.metal);
  if (flame > 0) {
    for (const nx of [cx - 5, cx + 1]) {
      const h = 6 + flame * 20;
      const w = 3 + flame * 2;
      o.ellipse(nx, cy + 22 + h * 0.35, w + 1, h * 0.55, C.flame3);
      o.ellipse(nx, cy + 21 + h * 0.28, w, h * 0.45, C.flame2);
      o.ellipse(nx, cy + 20 + h * 0.18, w - 1, h * 0.3, C.flame1);
    }
  }
}

// Compose the miner from a pose descriptor.
function drawMiner(pose) {
  const o = new Ops();
  const p = Object.assign({
    ox: 0, oy: 0, lean: 0,
    // legs: forward/back offsets and knee bend
    legFrontX: 4, legFrontY: 0, legBackX: -4, legBackY: 0, legBend: 0,
    // front arm + drill
    armDeg: 55, drillReach: 0, drillDeg: 90, drillLen: 16, drillShake: 0,
    backArmDeg: 100,
    flame: 0, lampBright: 1, brace: 0,
  }, pose);

  const cx = 38 + p.ox; // torso center x
  const hipY = 52 + p.oy;
  const shoulderY = 36 + p.oy;
  const headCy = 24 + p.oy + Math.round(p.lean * 0.2);
  const leanShift = Math.round(p.lean);

  // ---- back leg (west) ----
  const bkKneeX = cx + p.legBackX;
  limb(o, cx - 2, hipY, bkKneeX, hipY + 10 + p.legBackY, 8, 6, shade(C.body, -0.18));
  limb(o, bkKneeX, hipY + 10 + p.legBackY, bkKneeX - 1, hipY + 19 + p.legBackY - p.legBend, 6, 5, shade(C.body, -0.22));
  o.bar(bkKneeX - 5, hipY + 18 + p.legBackY - p.legBend, 9, 5, shade(C.boot, -0.1)); // boot

  // ---- jetpack (behind torso) ----
  jetpack(o, cx - 10 + leanShift, shoulderY + 2 + p.oy, p.flame);

  // ---- back arm (west) ----
  const [bax, bay] = V(p.backArmDeg);
  limb(o, cx - 4 + leanShift, shoulderY + 1, cx - 4 + leanShift + bax * 12, shoulderY + 1 + bay * 12, 6, 5, shade(C.body, -0.14));
  o.circle(cx - 4 + leanShift + bax * 12, shoulderY + 1 + bay * 12, 3, C.glove);

  // ---- torso ----
  o.bar(cx - 8 + leanShift, shoulderY - 2, 18, 20, C.body);
  o.bar(cx - 8 + leanShift, shoulderY - 2, 8, 20, shade(C.body, -0.16)); // shaded back
  // chest plate
  o.bar(cx - 3 + leanShift, shoulderY + 1, 11, 12, C.bodyLt);
  o.rect(cx - 1 + leanShift, shoulderY + 3, 7, 2, C.bodyDk);
  o.rect(cx - 1 + leanShift, shoulderY + 7, 7, 2, C.bodyDk);
  // belt
  o.rect(cx - 8 + leanShift, hipY - 4, 18, 3, C.bodyShad);
  o.rect(cx + 2 + leanShift, hipY - 4, 4, 3, C.bitTip); // buckle

  // ---- front leg (east) ----
  const ftKneeX = cx + p.legFrontX;
  limb(o, cx + 4, hipY, ftKneeX, hipY + 10 + p.legFrontY, 8, 6, C.body);
  limb(o, ftKneeX, hipY + 10 + p.legFrontY, ftKneeX + 1, hipY + 19 + p.legFrontY - p.legBend, 6, 5, shade(C.body, -0.05));
  o.bar(ftKneeX - 4, hipY + 18 + p.legFrontY - p.legBend, 10, 5, C.boot);
  o.rect(ftKneeX + 3, hipY + 18 + p.legFrontY - p.legBend, 3, 2, shade(C.boot, 0.25));

  // ---- helmet + head ----
  o.circle(cx + 2 + leanShift, headCy, 11, C.helmet);
  o.circle(cx - 2 + leanShift, headCy - 4, 4, C.helmetLt); // top-left sheen
  o.circle(cx - 4 + leanShift, headCy - 5, 2, shade(C.helmetLt, 0.25));
  // neck seal
  o.rect(cx - 4 + leanShift, headCy + 9, 12, 4, C.metalDk);
  o.rect(cx - 4 + leanShift, headCy + 9, 12, 1, C.metal);
  // visor (front/east)
  o.bar(cx + 3 + leanShift, headCy - 5, 11, 12, C.visorLt);
  o.bar(cx + 4 + leanShift, headCy - 4, 9, 10, C.visor);
  o.rect(cx + 5 + leanShift, headCy - 3, 2, 7, shade(C.visorLt, 0.15)); // glass glint
  o.px(cx + 10 + leanShift, headCy - 4, shade(C.visorLt, 0.35));
  // suit lamp on the crown
  const lc = p.lampBright;
  o.circle(cx + 1 + leanShift, headCy - 10, 3, C.metalDk);
  o.circle(cx + 1 + leanShift, headCy - 11, 2, lc > 0.4 ? C.lamp : shade(C.lamp, -0.55));
  if (lc > 0.4) {
    o.circle(cx + 1 + leanShift, headCy - 11, 3, "#fff2c855"); // lamp halo
    o.circle(cx + 13 + leanShift, headCy - 7, 3, "#fff2c840"); // forward glow cone hint
  }

  // ---- front arm + drill (east) ----
  const shX = cx + 6 + leanShift, shY = shoulderY + 1;
  const [ax, ay] = V(p.armDeg);
  const elbowX = shX + ax * 10, elbowY = shY + ay * 10;
  const shk = p.drillShake ? (Math.random() - 0.5) * p.drillShake : 0;
  const [dx, dy] = V(p.drillDeg);
  const handX = elbowX + dx * (6 + p.drillReach), handY = elbowY + dy * (6 + p.drillReach);
  limb(o, shX, shY, elbowX, elbowY, 7, 5, C.bodyLt);
  limb(o, elbowX, elbowY, handX, handY, 5, 4, shade(C.body, 0.05));
  o.circle(handX, handY, 3, C.glove);
  // drill: body from hand along drillDeg
  const bodyX = handX + dx * 5, bodyY = handY + dy * 5 + shk;
  limb(o, handX, handY, bodyX, bodyY, 7, 8, C.drillDk);
  limb(o, handX + dx * 2, handY + dy * 2, bodyX, bodyY, 5, 6, C.drill);
  o.circle(handX + dx * 2, handY + dy * 2, 2, C.metalLt);
  // chuck + bit
  const tipX = bodyX + dx * p.drillLen, tipY = bodyY + dy * p.drillLen;
  limb(o, bodyX, bodyY, bodyX + dx * 4, bodyY + dy * 4, 6, 5, C.metalDk);
  // conical bit
  const bx = bodyX + dx * 4, by = bodyY + dy * 4;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const w = 5 * (1 - t) + 1;
    o.circle(bx + dx * (p.drillLen - 4) * t, by + dy * (p.drillLen - 4) * t + (i % 2 ? shk : 0), w / 2, i < 5 ? C.bit : C.bitTip);
  }
  // bit flutes
  o.line(bx, by - 2, tipX, tipY, C.drillDk);

  return o;
}

// ---- Frame poses per state -----------------------------------------------
const walkCycle = (ph) => {
  const s = Math.sin((ph / 4) * Math.PI * 2);
  return {
    oy: -Math.round(Math.abs(Math.cos((ph / 4) * Math.PI * 2)) * 1.5),
    lean: 3,
    legFrontX: Math.round(6 + s * 6), legFrontY: Math.round(-Math.max(0, s) * 3),
    legBackX: Math.round(-4 - s * 6), legBackY: Math.round(-Math.max(0, -s) * 3),
    armDeg: 60 + s * 12, backArmDeg: 100 - s * 14, drillDeg: 90, drillReach: 0, drillLen: 14,
  };
};

const states = {
  idle: [
    { oy: 0, armDeg: 62, drillDeg: 92, drillLen: 15, lampBright: 1 },
    { oy: -1, armDeg: 60, drillDeg: 92, drillLen: 15, lampBright: 1 },
    { oy: -1, armDeg: 61, drillDeg: 92, drillLen: 15, lampBright: 0.5 },
    { oy: 0, armDeg: 62, drillDeg: 92, drillLen: 15, lampBright: 1 },
  ],
  walk: [walkCycle(0), walkCycle(1), walkCycle(2), walkCycle(3), walkCycle(4), walkCycle(5), walkCycle(6), walkCycle(7)],
  "drill-down": [
    { lean: 8, armDeg: 78, drillDeg: 90, drillReach: 6, drillLen: 18, drillShake: 0, legBend: 3, legFrontX: 5, legBackX: -5, brace: 1 },
    { lean: 8, armDeg: 80, drillDeg: 90, drillReach: 8, drillLen: 18, drillShake: 2.5, legBend: 3, legFrontX: 5, legBackX: -5, brace: 1 },
    { lean: 9, armDeg: 79, drillDeg: 90, drillReach: 7, drillLen: 18, drillShake: 3, legBend: 4, legFrontX: 5, legBackX: -5, brace: 1 },
    { lean: 8, armDeg: 80, drillDeg: 90, drillReach: 8, drillLen: 18, drillShake: 2.5, legBend: 3, legFrontX: 5, legBackX: -5, brace: 1 },
  ],
  "drill-side": [
    { lean: 10, armDeg: 20, drillDeg: 0, drillReach: 6, drillLen: 18, drillShake: 0, legFrontX: 7, legBackX: -6, legBend: 2 },
    { lean: 11, armDeg: 18, drillDeg: 0, drillReach: 9, drillLen: 18, drillShake: 2.5, legFrontX: 7, legBackX: -6, legBend: 2 },
    { lean: 10, armDeg: 20, drillDeg: -2, drillReach: 7, drillLen: 18, drillShake: 3, legFrontX: 7, legBackX: -6, legBend: 2 },
    { lean: 11, armDeg: 18, drillDeg: 0, drillReach: 9, drillLen: 18, drillShake: 2.5, legFrontX: 7, legBackX: -6, legBend: 2 },
  ],
  jetpack: [
    { oy: -2, lean: -6, flame: 0.7, armDeg: 45, drillDeg: 70, drillLen: 14, backArmDeg: 120, legFrontX: 3, legFrontY: 2, legBackX: -3, legBackY: 3, legBend: -2 },
    { oy: -3, lean: -6, flame: 1.0, armDeg: 44, drillDeg: 70, drillLen: 14, backArmDeg: 122, legFrontX: 3, legFrontY: 2, legBackX: -3, legBackY: 3, legBend: -2 },
    { oy: -2, lean: -6, flame: 0.85, armDeg: 46, drillDeg: 70, drillLen: 14, backArmDeg: 120, legFrontX: 3, legFrontY: 2, legBackX: -3, legBackY: 3, legBend: -2 },
    { oy: -3, lean: -6, flame: 1.0, armDeg: 44, drillDeg: 70, drillLen: 14, backArmDeg: 122, legFrontX: 3, legFrontY: 2, legBackX: -3, legBackY: 3, legBend: -2 },
  ],
  fall: [
    { oy: -1, lean: -3, armDeg: 30, backArmDeg: 135, drillDeg: 55, drillLen: 13, legFrontX: 8, legFrontY: -2, legBackX: -7, legBackY: -1, legBend: -3 },
    { oy: 0, lean: -2, armDeg: 26, backArmDeg: 140, drillDeg: 50, drillLen: 13, legFrontX: 9, legFrontY: -3, legBackX: -8, legBackY: -2, legBend: -4 },
    { oy: -1, lean: -4, armDeg: 33, backArmDeg: 132, drillDeg: 58, drillLen: 13, legFrontX: 7, legFrontY: -1, legBackX: -6, legBackY: -1, legBend: -2 },
  ],
  hurt: [
    { oy: -2, lean: -12, armDeg: 10, backArmDeg: 150, drillDeg: 40, drillLen: 13, lampBright: 1, legFrontX: 9, legBackX: -8, legBend: 4 },
    { oy: -1, lean: -16, armDeg: 5, backArmDeg: 158, drillDeg: 30, drillLen: 13, lampBright: 1, legFrontX: 10, legBackX: -9, legBend: 5 },
    { oy: -2, lean: -10, armDeg: 12, backArmDeg: 148, drillDeg: 42, drillLen: 13, lampBright: 0.3, legFrontX: 8, legBackX: -7, legBend: 3 },
  ],
  "fuel-out": [
    { oy: 3, lean: 22, armDeg: 100, backArmDeg: 80, drillDeg: 120, drillReach: -2, drillLen: 13, lampBright: 0, legFrontX: 6, legFrontY: 2, legBackX: -5, legBackY: 2, legBend: 6 },
    { oy: 4, lean: 24, armDeg: 104, backArmDeg: 78, drillDeg: 124, drillReach: -2, drillLen: 13, lampBright: 0, legFrontX: 6, legFrontY: 3, legBackX: -5, legBackY: 3, legBend: 7 },
  ],
};

for (const [state, frames] of Object.entries(states)) {
  frames.forEach((pose, i) => {
    // hurt has a red flash tint handled in-engine; here keep the pose
    sprite(`assets/miner/${state}/f${i}.png`, S, S, drawMiner(pose));
  });
  console.log(`miner: ${state} (${frames.length} frames)`);
}

// ---- inspection montage (not shipped): one representative frame per state ----
if (process.env.INSPECT) {
  const picks = [
    ["idle", 0], ["walk", 2], ["walk", 6], ["drill-down", 1], ["drill-side", 1],
    ["jetpack", 1], ["fall", 1], ["hurt", 1], ["fuel-out", 0],
  ];
  const cols = picks.length;
  const big = new Ops();
  big.bg("#20242c");
  picks.forEach(([st, fr], k) => {
    const dx = k * S;
    big.rect(dx, 0, 1, S, "#3a3d44");
    const ops = drawMiner(states[st][fr]).list;
    for (const op of ops) {
      const s = { ...op };
      for (const key of ["x", "cx", "x0", "x1"]) if (key in s) s[key] += dx;
      big.list.push(s);
    }
  });
  sprite("/tmp/miner-montage.png", cols * S, S, big, "#20242c");
  console.log("wrote /tmp/miner-montage.png");
}
