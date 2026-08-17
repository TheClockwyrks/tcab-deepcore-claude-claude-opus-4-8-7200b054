// Game orchestrator: the state machine, the Credits economy, upgrades, the
// rocket, saving/continuing, and per-tick advancement. Owns the live Sim.
import {
  WorldSize, Track, TRACKS, MAX_TIER, UPGRADE_PRICES, SCANNER_PRICES, FUEL_MAX, HULL_MAX,
  CARGO_CAP, ORE_BY_KEY, ROCKET, ITEM_BY_ID, FUEL_PRICE, REPAIR_PRICE, TILE, COLS,
} from "./config";
import { World, K } from "./world";
import { Sim, SimInput, DeathCause } from "./sim";

export type Screen = "title" | "mode-select" | "size-select" | "how-to-play" | "in-mine" | "paused" | "victory" | "game-over";
export type Panel = null | "fuel-depot" | "ore-market" | "upgrade-shop" | "supply-depot" | "launch-pad" | "inventory";
export type Mode = "standard" | "hardcore";

export interface Summary {
  deepestDepthMeters: number; creditsEarned: number; elapsedSeconds: number;
  mode: Mode; componentsInstalled: number; deathCause: DeathCause | null;
}

const SAVE_KEY = "deepcore.save.v1";

export interface Building { id: string; x: number; y: number; w: number; h: number; }

// Surface building layout (world-space footprints; base rests at ground line y=TILE)
export const BUILDINGS_LAYOUT: { id: Panel | "save-pad"; x: number; w: number; h: number }[] = [
  { id: "fuel-depot", x: 620, w: 120, h: 136 },
  { id: "ore-market", x: 780, w: 120, h: 136 },
  { id: "save-pad", x: 940, w: 120, h: 136 },
  { id: "upgrade-shop", x: 1100, w: 120, h: 136 },
  { id: "supply-depot", x: 1260, w: 120, h: 136 },
  { id: "launch-pad", x: 1560, w: 120, h: 136 },
];
export const ROCKET_POS = { x: 1440, groundY: TILE }; // rocket base at ground line, left of the launch-pad gantry
export const CAVE_COL = 5; // cave-mouth decoration, off to the side of the camp

export class Game {
  screen: Screen = "title";
  panel: Panel = null;
  mode: Mode = "standard";
  worldSize: WorldSize = "standard";
  seed = 1;
  credits = 0;
  creditsEarned = 0;
  rocketInstalled: string[] = [];
  sim: Sim | null = null;
  world: World | null = null;
  summary: Summary | null = null;
  muted = false;
  autoStep = true;
  hasSave = false;
  launching = false;
  launchTimer = 0;

  input: SimInput = { left: false, right: false, down: false, thrust: false };

  // presentation hooks (set by the app; sim is otherwise render-free)
  onEvent: ((e: any) => void) | null = null;
  onScreenChange: ((s: Screen) => void) | null = null;

  constructor() { this.hasSave = this.saveExists(); }

  // ---------- lifecycle ----------
  reset(seed?: number) {
    if (seed != null) this.seed = seed >>> 0;
    this.screen = "title";
    this.panel = null;
    this.sim = null;
    this.world = null;
    this.summary = null;
    this.launching = false;
    this.autoStep = false;
    this.hasSave = this.saveExists();
  }

  startExpedition(mode: Mode, size: WorldSize, seed?: number) {
    if (seed != null) this.seed = seed >>> 0;
    this.mode = mode;
    this.worldSize = size;
    this.credits = 0;
    this.creditsEarned = 0;
    this.rocketInstalled = [];
    this.world = new World(this.seed, size);
    this.sim = new Sim(this.world, size);
    this.panel = null;
    this.launching = false;
    this.setScreen("in-mine");
  }

  setScreen(s: Screen) { this.screen = s; this.onScreenChange?.(s); }

  // ---------- per-tick advance ----------
  advanceTick() {
    if (this.screen === "victory" && this.launching) {
      this.launchTimer -= 1 / 60;
      return;
    }
    if (this.screen !== "in-mine" || !this.sim) return;
    const frozen = this.panel !== null;
    this.sim.step(this.input, frozen);
    this.drainEvents();
  }

  drainEvents() {
    if (!this.sim) return;
    const evs = this.sim.events;
    for (const e of evs) {
      if (e.type === "orePickup") this.creditsEarned += 0; // credited on sell
      if (e.type === "death") this.handleDeath(e.cause as DeathCause);
      this.onEvent?.(e);
    }
    this.sim.events = [];
  }

  handleDeath(cause: DeathCause) {
    this.buildSummary(cause);
    if (this.mode === "hardcore") this.deleteSave();
    this.setScreen("game-over");
  }

  buildSummary(cause: DeathCause | null) {
    const s = this.sim!;
    this.summary = {
      deepestDepthMeters: s.deepestRow * 5,
      creditsEarned: this.creditsEarned,
      elapsedSeconds: s.simTime,
      mode: this.mode,
      componentsInstalled: this.rocketInstalled.length,
      deathCause: cause,
    };
  }

  // ---------- economy ----------
  sell() {
    const s = this.sim!;
    let total = 0;
    for (const e of s.cargo) total += e.count * ORE_BY_KEY[e.key].value;
    if (total > 0) { this.credits += total; this.creditsEarned += total; s.cargo = []; this.emitSelf("confirm"); }
  }

  buyUpgrade(track: Track): boolean {
    const s = this.sim!;
    const tier = s.tiers[track];
    const maxT = track === "scanner" ? 3 : MAX_TIER;
    if (tier >= maxT) return false;
    const price = track === "scanner" ? SCANNER_PRICES[tier - 1] : UPGRADE_PRICES[tier - 1];
    if (this.credits < price) return false;
    this.credits -= price;
    s.tiers[track] = tier + 1;
    // grant added capacity immediately for fuel/hull
    if (track === "fuel") s.fuel += FUEL_MAX[tier] - FUEL_MAX[tier - 1];
    if (track === "hull") s.hull += HULL_MAX[tier] - HULL_MAX[tier - 1];
    this.emitSelf("confirm");
    return true;
  }

  buyFuel(units: number): boolean {
    const s = this.sim!;
    const need = Math.min(units, s.maxFuel - s.fuel);
    if (need <= 0) return false;
    const cost = Math.min(need * FUEL_PRICE, this.credits);
    const bought = cost / FUEL_PRICE;
    if (bought <= 0) return false;
    this.credits -= Math.round(cost);
    s.fuel = Math.min(s.maxFuel, s.fuel + bought);
    this.emitSelf("confirm");
    return true;
  }
  buyRepair(points: number): boolean {
    const s = this.sim!;
    const need = Math.min(points, s.maxHull - s.hull);
    if (need <= 0) return false;
    const cost = Math.min(need * REPAIR_PRICE, this.credits);
    const bought = cost / REPAIR_PRICE;
    if (bought <= 0) return false;
    this.credits -= Math.round(cost);
    s.hull = Math.min(s.maxHull, s.hull + bought);
    this.emitSelf("confirm");
    return true;
  }
  fillFuel() { const s = this.sim!; return this.buyFuel(s.maxFuel - s.fuel); }
  fullRepair() { const s = this.sim!; return this.buyRepair(s.maxHull - s.hull); }

  buyItem(id: string): boolean {
    const def = ITEM_BY_ID[id]; if (!def) return false;
    if (this.credits < def.price) return false;
    this.credits -= def.price;
    this.sim!.items[id]++;
    this.emitSelf("confirm");
    return true;
  }

  // ---------- rocket ----------
  nextComponent() { return ROCKET.find((c) => !this.rocketInstalled.includes(c.id)) || null; }
  canFabricate(): { ok: boolean; reason: string } {
    const c = this.nextComponent();
    if (!c) return { ok: false, reason: "complete" };
    if (this.credits < c.credits) return { ok: false, reason: "credits" };
    const s = this.sim!;
    if (c.material === "resonite" && s.satchel.resonite < 1) return { ok: false, reason: "resonite" };
    if (c.material === "cryenite" && s.satchel.cryenite < 1) return { ok: false, reason: "cryenite" };
    if (c.material === "coreSample" && !s.satchel.coreSample) return { ok: false, reason: "coreSample" };
    return { ok: true, reason: "" };
  }
  fabricate(): boolean {
    const chk = this.canFabricate();
    if (!chk.ok) return false;
    const c = this.nextComponent()!;
    this.credits -= c.credits;
    const s = this.sim!;
    if (c.material === "resonite") s.satchel.resonite--;
    else if (c.material === "cryenite") s.satchel.cryenite--;
    else if (c.material === "coreSample") { s.satchel.coreSample = false; s.coreTimer = null; }
    this.rocketInstalled.push(c.id);
    this.emitSelf("confirm");
    return true;
  }
  launch(): boolean {
    if (this.rocketInstalled.length < 5) return false;
    this.buildSummary(null);
    this.deleteSave();
    this.launching = true;
    this.launchTimer = 2.6;
    this.emitSelf("launch");
    this.setScreen("victory");
    return true;
  }

  // ---------- buildings ----------
  buildings(): Building[] {
    return BUILDINGS_LAYOUT.map((b) => ({ id: b.id as string, x: b.x, y: TILE - b.h, w: b.w, h: b.h }));
  }
  // building the miner is currently standing at (for activation), or null
  buildingAt(): string | null {
    const s = this.sim!;
    if (s.depthRow > 0) return null; // must be at surface
    const cx = s.centerX;
    let best: string | null = null, bestD = 90;
    for (const b of this.buildings()) {
      const bx = b.x + b.w / 2;
      const d = Math.abs(cx - bx);
      if (d < bestD) { bestD = d; best = b.id; }
    }
    return best;
  }
  activateBuilding(id: string) {
    if (id === "save-pad") { this.save(); return; }
    this.panel = id as Panel;
  }

  // ---------- save/continue ----------
  saveExists() { try { return localStorage.getItem(SAVE_KEY) !== null; } catch { return false; } }
  canSave(): { ok: boolean; reason: string } {
    const s = this.sim;
    if (!s) return { ok: false, reason: "no-run" };
    if (s.coreSampleLive()) return { ok: false, reason: "core-live" };
    return { ok: true, reason: "" };
  }
  save(): boolean {
    const chk = this.canSave();
    if (!chk.ok) { this.emitSelf("save-blocked"); return false; }
    const s = this.sim!, w = this.world!;
    // diff of dug cells (turned to tunnel) + damaged cells
    const tunnels: number[] = [];
    const dmg: number[] = [];
    const fresh = new World(this.seed, this.worldSize);
    for (let i = 0; i < w.kind.length; i++) {
      if (w.kind[i] === K.tunnel && fresh.kind[i] !== K.tunnel) tunnels.push(i);
      if (w.damage[i] > 0) { dmg.push(i, Math.round(w.damage[i] * 10)); }
    }
    const data = {
      seed: this.seed, size: this.worldSize, mode: this.mode,
      credits: this.credits, creditsEarned: this.creditsEarned,
      tiers: s.tiers, rocket: this.rocketInstalled, items: s.items,
      cargo: s.cargo, satchel: { resonite: s.satchel.resonite, cryenite: s.satchel.cryenite },
      fuel: s.fuel, hull: s.hull, tunnels, dmg,
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); this.hasSave = true; this.emitSelf("save-ok"); return true; }
    catch { this.emitSelf("save-fail"); return false; }
  }
  deleteSave() { try { localStorage.removeItem(SAVE_KEY); } catch {} this.hasSave = false; }
  loadSave(): boolean {
    let data: any;
    try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return false; data = JSON.parse(raw); } catch { return false; }
    this.seed = data.seed; this.worldSize = data.size; this.mode = data.mode;
    this.credits = data.credits; this.creditsEarned = data.creditsEarned;
    this.rocketInstalled = data.rocket || [];
    this.world = new World(this.seed, this.worldSize);
    for (const i of data.tunnels || []) { this.world.kind[i] = K.tunnel; this.world.oreIdx[i] = -1; this.world.matl[i] = 0; }
    const dmg = data.dmg || [];
    for (let k = 0; k < dmg.length; k += 2) this.world.damage[dmg[k]] = dmg[k + 1] / 10;
    this.sim = new Sim(this.world, this.worldSize);
    this.sim.tiers = data.tiers;
    this.sim.items = data.items;
    this.sim.cargo = data.cargo || [];
    this.sim.satchel.resonite = data.satchel?.resonite || 0;
    this.sim.satchel.cryenite = data.satchel?.cryenite || 0;
    this.sim.fuel = Math.min(this.sim.maxFuel, data.fuel);
    this.sim.hull = Math.min(this.sim.maxHull, data.hull);
    this.sim.spawnAtSurface();
    this.panel = null;
    this.setScreen("in-mine");
    return true;
  }

  // ---------- helpers ----------
  emitSelf(type: string) { this.onEvent?.({ type }); }
  closePanel() { this.panel = null; }
}
