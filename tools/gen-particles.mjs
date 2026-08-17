// Deepcore particle-system asset generator.
// One-time asset production: emits committed `assets/fx/*.system.json` files
// via the on-PATH `particle-2d` tool, wrapped by tools/assetlib.mjs.
//
// Coordinate note (verified against particle-2d + particle-runtime simulator):
//   --dir-y default +1 = UP. dirY:1 => up, dirY:-1 => down.
//   Default gravityDir is [0,-1,0] (down), so a POSITIVE gravity pulls DOWN.
import { particleSystem, P } from "./assetlib.mjs";

const OUT = "assets/fx";

// ---------------------------------------------------------------------------
// 1. gas_seep — LOOP, subtle pale-green wisp rising off rock.
particleSystem(`${OUT}/gas_seep.system.json`, {
  width: 80, height: 120, durationMs: 2000, fps: 30, loop: true,
  emitters: [{
    name: "wisp", shape: "disc", x: 40, y: 22, radius: 7,
    rate: 6, lifetime: 1200, lifetimeSpread: 220,
    speed: 18, speedSpread: 6, dirX: 0, dirY: 1, coneAngle: 22, seed: 11,
    forces: { turbulence: "5,0.03", wind: "0,6", drag: 0.4 },
    particle: {
      sizeCurve: "ease-in-out", sizeFrom: 2, sizeTo: 9,
      opacityCurve: "ease-in-out", opacityFrom: 0.35, opacityTo: 0.0,
      color: "#9ad24a@0,#c9e88a@0.5,#3a2c1f@1",
    },
  }],
});

// ---------------------------------------------------------------------------
// 2-5. Drill debris sprays (short one-shots). Shared shape, different palettes.
function debris(name, seed, cInner, cOuter, extra = []) {
  particleSystem(`${OUT}/${name}.system.json`, {
    width: 160, height: 160, durationMs: 450, fps: 30, loop: false,
    emitters: [
      {
        name: "chips", shape: "point", x: 80, y: 92,
        burst: 18, at: 0, lifetime: 400, lifetimeSpread: 110,
        speed: 230, speedSpread: 90, dirX: 0, dirY: 1, coneAngle: 72, seed,
        forces: { gravity: 620, drag: 2.2 },
        particle: {
          sizeCurve: "ease-out", sizeFrom: 3.5, sizeTo: 1,
          opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
          color: `${cInner}@0,${cOuter}@1`, stretch: 0.4,
        },
      },
      ...extra,
    ],
  });
}
debris("debris_topsoil", 21, "#6e4a2a", P.topsoil);
debris("debris_rockbed", 22, "#6a7078", P.rockbed);
debris("debris_deepstone", 23, "#4a5058", P.deepstone);
debris("debris_coreshell", 24, "#5a2018", P.coreshell, [{
  // ember flecks glowing off the hot core shell
  name: "embers", shape: "point", x: 80, y: 90,
  burst: 8, at: 0, lifetime: 460, lifetimeSpread: 140,
  speed: 180, speedSpread: 80, dirX: 0, dirY: 1, coneAngle: 90, seed: 240,
  forces: { gravity: 300, drag: 1.4 },
  particle: {
    sizeCurve: "ease-out", sizeFrom: 2.5, sizeTo: 0.5,
    opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
    color: `#ffd08a@0,${P.coreGlow}@0.5,#ff5220@1`,
  },
}]);

// ---------------------------------------------------------------------------
// 6. jetpack_exhaust — LOOP, downward hot burner plume + sparks.
particleSystem(`${OUT}/jetpack_exhaust.system.json`, {
  width: 120, height: 160, durationMs: 1200, fps: 30, loop: true,
  emitters: [
    {
      name: "plume", shape: "disc", x: 60, y: 128, radius: 6,
      rate: 40, lifetime: 350, lifetimeSpread: 90,
      speed: 180, speedSpread: 60, dirX: 0, dirY: -1, coneAngle: 16, seed: 61,
      forces: { turbulence: "10,0.05", drag: 1.2 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 9, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#fff2c8@0,#ffa63a@0.4,#ff5220@0.8,#3a1512@1",
      },
    },
    {
      name: "sparks", shape: "point", x: 60, y: 130,
      rate: 16, lifetime: 300, lifetimeSpread: 90,
      speed: 220, speedSpread: 80, dirX: 0, dirY: -1, coneAngle: 28, seed: 62,
      forces: { gravity: -120, drag: 0.6 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 2.2, sizeTo: 0.4,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#fff2c8@0,#ffcf4a@0.6,#ff8a3a@1", stretch: 0.6,
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// 7. ore_sparkle — ONE-SHOT, brief twinkly gold glint.
particleSystem(`${OUT}/ore_sparkle.system.json`, {
  width: 160, height: 160, durationMs: 500, fps: 30, loop: false,
  emitters: [{
    name: "glint", shape: "point", x: 80, y: 80,
    burst: 14, at: 0, lifetime: 380, lifetimeSpread: 150,
    speed: 70, speedSpread: 40, dirX: 0, dirY: 1, coneAngle: 180, seed: 71,
    forces: { radial: 180, drag: 2.5, wind: "0,28" },
    particle: {
      sizeCurve: "ease-out", sizeFrom: 4, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      color: "#ffffff@0,#ffd23a@0.5,#ffcf4a@1", rotation: 240, stretch: 0.5,
    },
  }],
});

// ---------------------------------------------------------------------------
// 8. material_shimmer — ONE-SHOT, rare swirling cyan/violet prize.
particleSystem(`${OUT}/material_shimmer.system.json`, {
  width: 160, height: 160, durationMs: 900, fps: 30, loop: false,
  emitters: [{
    name: "shimmer", shape: "disc", x: 80, y: 80, radius: 18,
    burst: 24, at: 0, lifetime: 780, lifetimeSpread: 200,
    speed: 40, speedSpread: 22, dirX: 0, dirY: 1, coneAngle: 180, seed: 81,
    forces: { vortex: 130, drag: 1.2, turbulence: "5,0.03" },
    particle: {
      sizeCurve: "ease-in-out", sizeFrom: 2, sizeTo: 5,
      opacityCurve: "ease-in-out", opacityFrom: 0.95, opacityTo: 0,
      color: "#ffffff@0,#4ad0ff@0.4,#b98cff@0.8,#4ad0ff@1", rotation: 120,
    },
  }],
});

// ---------------------------------------------------------------------------
// 9. gas_explosion — ONE-SHOT, BIG green-white detonation. Field 320x320.
particleSystem(`${OUT}/gas_explosion.system.json`, {
  width: 320, height: 320, durationMs: 800, fps: 30, loop: false,
  emitters: [
    { // (a) hard white flash core
      name: "flash", shape: "point", x: 160, y: 160,
      burst: 3, at: 0, lifetime: 160, lifetimeSpread: 30,
      speed: 0, dirX: 0, dirY: 1, seed: 90,
      particle: {
        sizeCurve: "ease-out", sizeFrom: 130, sizeTo: 40,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#ffffff@0,#e8ffc0@1",
      },
    },
    { // (b) concussive shockwave ring
      name: "shock", shape: "disc", x: 160, y: 160, radius: 6,
      burst: 44, at: 0, lifetime: 420, lifetimeSpread: 60,
      speed: 40, speedSpread: 20, dirX: 0, dirY: 1, coneAngle: 180, seed: 91,
      forces: { radial: 900, drag: 1.5 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 7, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 0.9, opacityTo: 0,
        color: "#ffffff@0,#e8ffc0@0.3,#9ad24a@0.7,#3a2c1f@1", stretch: 0.5,
      },
    },
    { // (c) flying rock debris
      name: "debris", shape: "point", x: 160, y: 160,
      burst: 32, at: 0, lifetime: 700, lifetimeSpread: 220,
      speed: 260, speedSpread: 120, dirX: 0, dirY: 1, coneAngle: 180, seed: 92,
      forces: { gravity: 700, drag: 1.3 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 5, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#c9e88a@0,#9ad24a@0.5,#3a2c1f@1", stretch: 0.5,
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// 10. lava_embers — short, sizzle of embers + slow smoke at lava contact.
particleSystem(`${OUT}/lava_embers.system.json`, {
  width: 160, height: 160, durationMs: 700, fps: 30, loop: false,
  emitters: [
    {
      name: "embers", shape: "disc", x: 80, y: 44, radius: 8,
      burst: 20, at: 0, lifetime: 600, lifetimeSpread: 160,
      speed: 120, speedSpread: 55, dirX: 0, dirY: 1, coneAngle: 32, seed: 101,
      forces: { gravity: 220, drag: 1.0, turbulence: "6,0.05" },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 3, sizeTo: 0.5,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#fff2c8@0,#ff8a3a@0.5,#ff5220@1", stretch: 0.5,
      },
    },
    {
      name: "smoke", shape: "disc", x: 80, y: 46, radius: 6,
      burst: 6, at: 0, lifetime: 700, lifetimeSpread: 150,
      speed: 30, speedSpread: 12, dirX: 0, dirY: 1, coneAngle: 40, seed: 102,
      forces: { drag: 0.8, turbulence: "5,0.03" },
      particle: {
        sizeCurve: "ease-in-out", sizeFrom: 5, sizeTo: 14,
        opacityCurve: "ease-out", opacityFrom: 0.4, opacityTo: 0,
        color: "#3a1512@0,#20242c@1",
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// 11. impact_dust — ONE-SHOT, low outward puff on a hard landing.
particleSystem(`${OUT}/impact_dust.system.json`, {
  width: 160, height: 160, durationMs: 500, fps: 30, loop: false,
  emitters: [{
    name: "dust", shape: "disc", x: 80, y: 62, radius: 10,
    burst: 20, at: 0, lifetime: 450, lifetimeSpread: 120,
    speed: 100, speedSpread: 40, dirX: 0, dirY: -0.3, coneAngle: 110, seed: 111,
    forces: { gravity: 200, drag: 4.5 },
    particle: {
      sizeCurve: "ease-in-out", sizeFrom: 4, sizeTo: 11,
      opacityCurve: "ease-out", opacityFrom: 0.7, opacityTo: 0,
      color: "#93a2b2@0,#6a5a48@0.6,#3a2c1f@1",
    },
  }],
});

// ---------------------------------------------------------------------------
// 12. core_extraction — ONE-SHOT, ominous slow energy pulse. Field 200x200.
particleSystem(`${OUT}/core_extraction.system.json`, {
  width: 200, height: 200, durationMs: 1200, fps: 30, loop: false,
  emitters: [
    { // expanding menacing ring
      name: "ring", shape: "disc", x: 100, y: 100, radius: 8,
      burst: 36, at: 0, lifetime: 900, lifetimeSpread: 120,
      speed: 28, speedSpread: 12, dirX: 0, dirY: 1, coneAngle: 180, seed: 121,
      forces: { radial: 260, drag: 1.6 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 6, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 0.9, opacityTo: 0,
        color: "#fff2c8@0,#ff6a2a@0.4,#ff4a2a@0.8,#3a1512@1", stretch: 0.5,
      },
    },
    { // rising energy motes
      name: "motes", shape: "disc", x: 100, y: 100, radius: 14,
      burst: 20, at: 0, lifetime: 1000, lifetimeSpread: 250,
      speed: 55, speedSpread: 30, dirX: 0, dirY: 1, coneAngle: 46, seed: 122,
      forces: { radial: 60, drag: 1.0, turbulence: "6,0.04", wind: "0,18" },
      particle: {
        sizeCurve: "ease-in-out", sizeFrom: 2, sizeTo: 4,
        opacityCurve: "ease-in-out", opacityFrom: 0.9, opacityTo: 0,
        color: "#fff2c8@0,#ff6a2a@0.5,#ff4a2a@1",
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// 13. core_detonation — ONE-SHOT, HUGE lethal climax. Field 480x480.
particleSystem(`${OUT}/core_detonation.system.json`, {
  width: 480, height: 480, durationMs: 1400, fps: 30, loop: false,
  emitters: [
    { // white flash core
      name: "flash", shape: "point", x: 240, y: 240,
      burst: 4, at: 0, lifetime: 260, lifetimeSpread: 40,
      speed: 0, dirX: 0, dirY: 1, seed: 130,
      particle: {
        sizeCurve: "ease-out", sizeFrom: 210, sizeTo: 60,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#ffffff@0,#fff2c8@1",
      },
    },
    { // giant expanding shockwave ring
      name: "shock", shape: "disc", x: 240, y: 240, radius: 10,
      burst: 60, at: 0, lifetime: 640, lifetimeSpread: 80,
      speed: 60, speedSpread: 24, dirX: 0, dirY: 1, coneAngle: 180, seed: 131,
      forces: { radial: 1700, drag: 1.4 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 9, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#ffffff@0,#ffcf4a@0.3,#ff6a2a@0.7,#3a1512@1", stretch: 0.6,
      },
    },
    { // big fireball shell
      name: "fireball", shape: "disc", x: 240, y: 240, radius: 20,
      burst: 50, at: 0, lifetime: 900, lifetimeSpread: 220,
      speed: 180, speedSpread: 80, dirX: 0, dirY: 1, coneAngle: 180, seed: 132,
      forces: { drag: 1.1, turbulence: "10,0.04" },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 22, sizeTo: 4,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#fff2c8@0,#ff6a2a@0.4,#ff4a2a@0.8,#3a1512@1",
      },
    },
    { // flying debris under gravity
      name: "debris", shape: "point", x: 240, y: 240,
      burst: 50, at: 0, lifetime: 1200, lifetimeSpread: 320,
      speed: 340, speedSpread: 160, dirX: 0, dirY: 1, coneAngle: 180, seed: 133,
      forces: { gravity: 800, drag: 1.2 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 6, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#ff8a3a@0,#ff4a2a@0.4,#3a1512@1", stretch: 0.5,
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// 14. launch_exhaust — LOOP, roaring downward rocket column. Field 200x320.
particleSystem(`${OUT}/launch_exhaust.system.json`, {
  width: 200, height: 320, durationMs: 1500, fps: 30, loop: true,
  emitters: [
    { // bright fire core
      name: "core", shape: "disc", x: 100, y: 292, radius: 10,
      rate: 80, lifetime: 500, lifetimeSpread: 150,
      speed: 260, speedSpread: 80, dirX: 0, dirY: -1, coneAngle: 12, seed: 141,
      forces: { turbulence: "12,0.04", drag: 0.8 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 12, sizeTo: 44,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#ffffff@0,#ffcf4a@0.3,#ffa63a@0.6,#93a2b2@1",
      },
    },
    { // billowing smoke skirt
      name: "smoke", shape: "disc", x: 100, y: 296, radius: 16,
      rate: 40, lifetime: 800, lifetimeSpread: 200,
      speed: 120, speedSpread: 60, dirX: 0, dirY: -1, coneAngle: 40, seed: 142,
      forces: { turbulence: "16,0.03", drag: 1.0 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 16, sizeTo: 60,
        opacityCurve: "ease-out", opacityFrom: 0.7, opacityTo: 0,
        color: "#ffa63a@0,#c48a52@0.4,#93a2b2@1",
      },
    },
  ],
});

// ---------------------------------------------------------------------------
// 15. death_burst — ONE-SHOT, suit vent spray + dark falling debris.
particleSystem(`${OUT}/death_burst.system.json`, {
  width: 160, height: 160, durationMs: 800, fps: 30, loop: false,
  emitters: [
    { // sharp white/cyan vent spray
      name: "vent", shape: "point", x: 80, y: 80,
      burst: 16, at: 0, lifetime: 400, lifetimeSpread: 110,
      speed: 170, speedSpread: 60, dirX: 0, dirY: 1, coneAngle: 90, seed: 151,
      forces: { drag: 2.2, turbulence: "6,0.04" },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 4, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#ffffff@0,#46d6e6@0.5,#93a2b2@1", stretch: 0.5,
      },
    },
    { // dark debris chunks settling under gravity
      name: "chunks", shape: "point", x: 80, y: 80,
      burst: 14, at: 0, lifetime: 700, lifetimeSpread: 220,
      speed: 180, speedSpread: 80, dirX: 0, dirY: 1, coneAngle: 160, seed: 152,
      forces: { gravity: 700, drag: 1.0 },
      particle: {
        sizeCurve: "ease-out", sizeFrom: 5, sizeTo: 1,
        opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
        color: "#93a2b2@0,#4a5058@0.5,#20242c@1", stretch: 0.5,
      },
    },
  ],
});

console.log("done");
