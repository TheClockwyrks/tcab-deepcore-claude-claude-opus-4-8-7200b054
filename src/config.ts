// All fixed numeric constants from the specs. These are authoritative; the
// simulation reads them directly. Values pinned by specs/*.md.

export const TILE = 80;
export const COLS = 32;
export const PLAY_MIN_COL = 1;
export const PLAY_MAX_COL = 30;
export const STAGE_W = 1280;
export const STAGE_H = 720;
export const STATUS_H = 56;
export const VIEW_H = STAGE_H - STATUS_H; // 664
export const TICK = 1 / 60;

export const M_PER_ROW = 5;

export type WorldSize = "quick" | "standard" | "marathon";
export const SIZE_SCALE: Record<WorldSize, number> = { quick: 0.5, standard: 1, marathon: 2 };
export const CORE_ROW: Record<WorldSize, number> = { quick: 250, standard: 500, marathon: 1000 };
// thrust burn multiplier so the fuel clock stays proportional to the descent
export const THRUST_SIZE_FACTOR: Record<WorldSize, number> = { quick: 2, standard: 1, marathon: 0.67 };

export type Band = "topsoil" | "rockbed" | "deepstone" | "coreshell";
export const BANDS: Band[] = ["topsoil", "rockbed", "deepstone", "coreshell"];
export const BAND_HEALTH: Record<Band, number> = { topsoil: 4, rockbed: 8, deepstone: 12, coreshell: 16 };
export const BAND_FILL: Record<Band, string> = {
  topsoil: "#3a2c1f", rockbed: "#3a3d44", deepstone: "#20242c", coreshell: "#3a1512",
};

// ---- physics (logical px, seconds) ----
export const GRAVITY = 1500;
export const WALK_SPEED = 250;
export const LATERAL_AIR_SPEED = 250;
export const FALL_TERMINAL_EMPTY = 950;
export const FALL_TERMINAL_FULL = 1600;
export const FALL_SAFE_THRESHOLD = 720;
export const IMPACT_RATE = 0.1; // hull per px/s of excess landing speed
export const MINER_W = 44;
export const MINER_H = 60;

// ---- drilling ----
export const DRILL_HIT_INTERVAL = 0.125; // s per hit
export const FUEL_PER_HIT = 0.25;
export const DRILL_DAMAGE: number[] = [1, 1.5, 2.5, 3.5, 5]; // per tier index 0..4

// ---- fuel ----
export const FUEL_MAX: number[] = [100, 175, 275, 400, 550];
export const THRUST_FULL_BURN = 5.0;
export const THRUST_CRUISE_BURN = 2.0;
export const LATERAL_AIR_BURN = 2.0;
export const LIFE_SUPPORT_BURN = 0.4;
export const LOW_FUEL_FRAC = 0.2;

// ---- hull ----
export const HULL_MAX: number[] = [100, 150, 220, 320, 450];
export const LOW_HULL_FRAC = 0.25;
export const LAVA_CONTACT_DPS = 32;
export const LAVA_DRILL_LUMP: Record<Band, number> = { topsoil: 0, rockbed: 0, deepstone: 60, coreshell: 100 };
export const RADIATOR_EFF: number[] = [0, 0.25, 0.45, 0.65, 0.8];

// ---- jetpack ----
export const JET_LIFT_KG: number[] = [350, 1100, 2850, 7400, 12700];
export const JET_EMPTY_CLIMB: number[] = [950, 1010, 1080, 1150, 1230];
export const JET_EMPTY_ACCEL: number[] = [1200, 1270, 1350, 1440, 1540];
export const JET_TOPSPEED_LOAD_FLOOR = 0.58; // top speed falls to 58% at lift limit
export const CRUISE_FRAC = 0.72; // fraction of empty cap above which burn eases

// ---- cargo ----
export const CARGO_CAP: number[] = [15, 25, 40, 70, 120];

// ---- scanner ----
export const SCANNER_RANGE: (number | null)[] = [null, 10, 32]; // tiers 1..3 (index 0 = none)

// ---- upgrade prices (index = current tier -> next) ----
export const UPGRADE_PRICES: number[] = [300, 750, 1900, 4100]; // tier1->2 .. tier4->5
export const SCANNER_PRICES: number[] = [300, 750]; // tier1->2, tier2->3
export const MAX_TIER = 5;

export type Track = "fuel" | "drill" | "cargo" | "hull" | "jetpack" | "radiator" | "scanner";
export const TRACKS: Track[] = ["fuel", "drill", "cargo", "hull", "jetpack", "radiator", "scanner"];

// ---- ore table ----
export interface OreDef {
  key: string; name: string; value: number; weight: number;
  min: number; peak: number; max: number; height: number; // depth-fraction triangular curve
  gemBand?: Band; // gems confined to a band
}
export const ORES: OreDef[] = [
  { key: "ferron", name: "Ferron", value: 28, weight: 10, min: 0.0, peak: 0.02, max: 0.45, height: 1.0 },
  { key: "marlite", name: "Marlite", value: 46, weight: 14, min: 0.0, peak: 0.10, max: 0.55, height: 1.0 },
  { key: "cuprite", name: "Cuprite", value: 65, weight: 18, min: 0.05, peak: 0.20, max: 0.62, height: 0.9 },
  { key: "argenite", name: "Argenite", value: 150, weight: 24, min: 0.18, peak: 0.36, max: 0.72, height: 0.8 },
  { key: "cobaltine", name: "Cobaltine", value: 240, weight: 31, min: 0.30, peak: 0.49, max: 0.82, height: 0.7 },
  { key: "voltite", name: "Voltite", value: 380, weight: 39, min: 0.42, peak: 0.61, max: 0.90, height: 0.6 },
  { key: "halcite", name: "Halcite", value: 560, weight: 48, min: 0.55, peak: 0.72, max: 0.97, height: 0.55 },
  { key: "pyronium", name: "Pyronium", value: 820, weight: 58, min: 0.70, peak: 0.87, max: 1.0, height: 0.5 },
  { key: "cindrite", name: "Cindrite", value: 1250, weight: 70, min: 0.80, peak: 0.94, max: 1.0, height: 0.42 },
  { key: "adamite", name: "Adamite", value: 1900, weight: 84, min: 0.80, peak: 0.97, max: 1.0, height: 0.14 },
  // gems — same weighted roll, tiny band-confined peak
  { key: "verdite", name: "Verdite", value: 450, weight: 48, min: 0.25, peak: 0.375, max: 0.5, height: 0.03, gemBand: "rockbed" },
  { key: "roselite", name: "Roselite", value: 1140, weight: 78, min: 0.5, peak: 0.625, max: 0.75, height: 0.028, gemBand: "deepstone" },
  { key: "aurite", name: "Aurite", value: 2460, weight: 116, min: 0.75, peak: 0.875, max: 1.0, height: 0.026, gemBand: "coreshell" },
];
export const ORE_BY_KEY: Record<string, OreDef> = Object.fromEntries(ORES.map((o) => [o.key, o]));
export const GEM_KEYS = new Set(["verdite", "roselite", "aurite"]);

// ---- generation densities ----
export const ORE_DENSITY = 0.13; // constant fraction of rock cells that are ore
export const STONE_PROB: Record<Band, number> = { topsoil: 0, rockbed: 0.05, deepstone: 0.09, coreshell: 0.14 };
export const GAS_PROB: Record<Band, number> = { topsoil: 0, rockbed: 0.006, deepstone: 0.009, coreshell: 0.013 };
export const LAVA_PROB: Record<Band, number> = { topsoil: 0, rockbed: 0, deepstone: 0.035, coreshell: 0.07 };
export const NO_SPAWN_TOP_ROWS = 3; // rows 1..3 stay plain rock

// ---- gas / core ----
export const GAS_SLOPE = 0.182;
export const GAS_BASE = 60;
export const CORE_TIMER = 90; // seconds
export const CORE_JETTISON_BLAST_TILES = 3;

// ---- items ----
export interface ItemDef { id: string; name: string; price: number; desc: string; }
export const ITEMS: ItemDef[] = [
  { id: "dynamite", name: "Dynamite", price: 300, desc: "Clears a 3×3 block around you." },
  { id: "plastic-explosives", name: "Plastic Explosives", price: 1000, desc: "Clears a 5×5 block around you." },
  { id: "quantum-teleporter", name: "Quantum Teleporter", price: 1500, desc: "Warp to surface — risky drop." },
  { id: "matter-transmitter", name: "Matter Transmitter", price: 8000, desc: "Safe warp to the surface." },
  { id: "nanobots", name: "Regenerative Nanobots", price: 4000, desc: "Repair 20 hull." },
  { id: "emergency-fuel", name: "Emergency Fuel", price: 2000, desc: "Refuel 30 fuel." },
];
export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// ---- rocket ----
export interface RocketComp { id: string; name: string; credits: number; material: string | null; }
export const ROCKET: RocketComp[] = [
  { id: "hull-frame", name: "Hull Frame", credits: 4000, material: null },
  { id: "fuel-cells", name: "Fuel Cells", credits: 7500, material: null },
  { id: "guidance", name: "Guidance Unit", credits: 3000, material: "resonite" },
  { id: "thruster", name: "Thruster Assembly", credits: 6000, material: "cryenite" },
  { id: "ignition", name: "Ignition Core", credits: 5000, material: "coreSample" },
];

// ---- economy ----
export const FUEL_PRICE = 1; // credits per unit at depot
export const REPAIR_PRICE = 1; // credits per hull point
export const FUEL_BUY_INCREMENT = 25;
export const REPAIR_BUY_INCREMENT = 25;

// ---- palette (mirror of specs) ----
export const PAL = {
  void: "#05070a", sky: "#1b2536", camp: "#2c2620",
  bedrock: "#0c0f14", stone: "#4c5360", tunnel: "#0a0d12", lip: "#171b22",
  grid: "#ffffff14", coreGlow: "#ff6a2a",
  fuel: "#ffcf4a", hull: "#46d6e6", cargo: "#c48a52", credits: "#ffd23a",
  suit: "#ffcf9a", flame: "#ffa63a", alert: "#ff5a52", gas: "#9ad24a", lava: "#ff5220",
  panel: "#141a20", text: "#e8eef5", text2: "#93a2b2", text3: "#5d6b7a",
  resonite: "#4ad0ff", cryenite: "#b98cff", coreSample: "#ff4a2a",
};
export const FONT = '"SF Mono", "DejaVu Sans Mono", "Menlo", "Consolas", monospace';
