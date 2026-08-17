// window.__deepcore: the deterministic debug + automation surface
// (specs/instrumentation.md). All ops route through the real systems.
import type { App } from "./main";
import { TILE, FUEL_MAX, HULL_MAX, Track, TRACKS, ORE_BY_KEY, ORES } from "./config";
import { World, K, CORE_COL } from "./world";
import { Mode } from "./state";
import { WorldSize } from "./config";

const KIND_STR: Record<number, string> = { 0: "bedrock", 1: "rock", 2: "ore", 3: "material", 4: "gas", 5: "lava", 6: "stone", 7: "tunnel", 8: "core" };

export function installDebug(app: App) {
  const g = app.game;
  const sim = () => g.sim;

  function tierSet(track: Track, tier: number) {
    const s = sim(); if (!s) return;
    tier = Math.max(1, Math.min(track === "scanner" ? 3 : 5, Math.floor(tier)));
    const old = s.tiers[track];
    s.tiers[track] = tier;
    if (track === "fuel" && tier > old) s.fuel += FUEL_MAX[tier - 1] - FUEL_MAX[old - 1];
    if (track === "hull" && tier > old) s.hull += HULL_MAX[tier - 1] - HULL_MAX[old - 1];
  }

  const api = {
    version: 1,

    reset(options?: { seed?: number }) {
      g.reset(options?.seed);
      app.camera = null;
    },

    step(ticks: number) {
      if (!Number.isInteger(ticks) || ticks < 0) throw new Error("step(ticks): ticks must be a non-negative integer");
      g.autoStep = false;
      if (g.screen !== "in-mine" && !(g.screen === "victory" && g.launching)) return;
      for (let i = 0; i < ticks; i++) {
        g.advanceTick();
        if (app.camera && g.sim && g.panel === null) app.camera.update(1 / 60, g.sim);
        if (g.screen !== "in-mine" && !(g.screen === "victory" && g.launching)) break;
      }
    },

    setAutoStep(enabled: boolean) { g.autoStep = !!enabled; },

    snapshot() { return snapshot(); },

    tileAt(col: number, row: number) {
      const w = g.world; if (!w || !w.inBounds(col, row)) return null;
      const k = w.kindAt(col, row);
      const i = w.idx(col, row);
      const minable = w.isMinable(col, row);
      return {
        kind: KIND_STR[k],
        band: w.bandOf(row),
        ore: k === K.ore ? (w.oreIdx[i] >= 0 ? ORES[w.oreIdx[i]].key : null) : null,
        material: k === K.material ? (w.matl[i] === 1 ? "resonite" : "cryenite") : null,
        health: minable ? w.healthAt(col, row) : null,
        maxHealth: minable ? w.maxHealthAt(col, row) : null,
      };
    },

    findTile(kind: string) {
      const w = g.world, s = g.sim; if (!w) return null;
      const wantCore = kind === "core";
      let best: { col: number; row: number } | null = null, bestD = Infinity;
      const mc = s ? s.occCol : CORE_COL, mr = s ? s.occRow : 0;
      const target = ({ rock: K.rock, ore: K.ore, material: K.material, gas: K.gas, lava: K.lava, stone: K.stone, bedrock: K.bedrock, tunnel: K.tunnel, core: K.core } as any)[kind];
      if (wantCore) return { col: CORE_COL, row: w.coreRow };
      for (let r = 0; r < w.rows; r++) for (let c = 0; c < 32; c++) {
        if (w.kind[w.idx(c, r)] === target) { const d = Math.abs(c - mc) + Math.abs(r - mr); if (d < bestD) { bestD = d; best = { col: c, row: r }; } }
      }
      return best;
    },

    buildings() { return g.buildings(); },

    // ---- control ops ----
    startExpedition(mode: Mode, size: WorldSize) { g.startExpedition(mode, size); if (g.world) { app.camera = null; app.onScreenChange("in-mine"); } },
    teleport(col: number, row: number) { const s = sim(); if (!s) return; s.teleport(col, row); if (app.camera) app.camera.snapTo(s); },
    setFuel(v: number) { const s = sim(); if (s) s.fuel = Math.max(0, Math.min(s.maxFuel, v)); },
    setHull(v: number) { const s = sim(); if (s) s.hull = Math.max(0, Math.min(s.maxHull, v)); },
    grantCredits(a: number) { g.credits += a; },
    grantGear(tiers: number | Partial<Record<Track, number>>) {
      if (typeof tiers === "number") { for (const t of TRACKS) tierSet(t, tiers); }
      else { for (const k of Object.keys(tiers) as Track[]) tierSet(k, (tiers as any)[k]); }
    },
    addCargo(ore: string, count: number) { const s = sim(); if (!s || !ORE_BY_KEY[ore]) return; for (let i = 0; i < count; i++) if (!s.addOre(ore)) break; },
    giveMaterial(kind: string) { sim()?.giveMaterial(kind); },
    dropOre(ore: string) { sim()?.dropOre(ore); },
    spawnCoreSample() { sim()?.spawnCoreSample(); },
    setTile(col: number, row: number, spec: { kind: string; ore?: string; material?: string }) {
      const w = g.world; if (!w || !w.inBounds(col, row)) return;
      const i = w.idx(col, row);
      w.damage[i] = 0; w.oreIdx[i] = -1; w.matl[i] = 0;
      switch (spec.kind) {
        case "rock": w.kind[i] = K.rock; break;
        case "tunnel": w.kind[i] = K.tunnel; break;
        case "gas": w.kind[i] = K.gas; break;
        case "lava": w.kind[i] = K.lava; break;
        case "stone": w.kind[i] = K.stone; break;
        case "core": w.kind[i] = K.core; break;
        case "ore": { w.kind[i] = K.ore; const idx = ORES.findIndex((o) => o.key === spec.ore); w.oreIdx[i] = idx >= 0 ? idx : 0; break; }
        case "material": { w.kind[i] = K.material; w.matl[i] = spec.material === "cryenite" ? 2 : 1; if (spec.material === "cryenite") w.cryenite = { col, row }; else w.resonite = { col, row }; break; }
      }
    },
    sell() { g.sell(); },
    buyUpgrade(track: Track) { return g.buyUpgrade(track); },
    buyFuel(units: number) { return g.buyFuel(units); },
    buyRepair(points: number) { return g.buyRepair(points); },
    buyItem(id: string) { return g.buyItem(id); },
    useItem(id: string) { return sim()?.useItem(id); },
    fabricate() { return g.fabricate(); },
    launch() { return g.launch(); },
    openPanel(panel: string) { if (g.screen === "in-mine") g.panel = panel as any; },
    openInventory() { if (g.screen === "in-mine") g.panel = "inventory"; },
    closePanel() { g.closePanel(); },
    save() { return g.save(); },
    setMuted(m: boolean) { g.muted = !!m; app.audio.setMuted(g.muted); },
    jettison() { sim()?.jettison(); },

    // ---- input ops ----
    keyDown(code: string) { app.keys.add(code); app.handleKeyDown(code); app.syncIntents(); },
    keyUp(code: string) { app.keys.delete(code); app.syncIntents(); },
    press(code: string) { app.keys.add(code); app.handleKeyDown(code); app.syncIntents(); app.keys.delete(code); app.syncIntents(); },
  };

  function snapshot() {
    const s = g.sim, w = g.world;
    const scn = s ? s.scanner() : { locked: false, target: null, dirX: 0, dirY: 0, distanceTiles: null };
    const oreMap: Record<string, number> = {};
    if (s) for (const e of s.cargo) oreMap[e.key] = e.count;
    const next = g.nextComponent();
    return {
      version: 1,
      screen: g.screen,
      panel: g.panel,
      mode: g.mode,
      worldSize: g.worldSize,
      autoStep: g.autoStep,
      muted: g.muted,
      simTime: s ? s.simTime : 0,
      hasSave: g.hasSave,
      credits: g.credits,
      creditsEarned: g.creditsEarned,
      depthMeters: s ? s.depthMeters : 0,
      deepestDepthMeters: s ? s.deepestRow * 5 : 0,
      coreTimer: s ? s.coreTimer : null,
      coreGround: s && s.coreGround ? { col: s.coreGround.col, row: s.coreGround.row } : null,
      camera: app.camera ? { x: app.camera.x, y: app.camera.y } : { x: 0, y: 0 },
      miner: s ? {
        x: s.x, y: s.y, vx: s.vx, vy: s.vy, col: s.occCol, row: s.occRow,
        facing: s.facing, state: s.state, grounded: s.grounded,
        fuel: s.fuel, maxFuel: s.maxFuel, hull: s.hull, maxHull: s.maxHull,
        overloaded: s.overloaded,
        drilling: s.activeDrill ? { col: s.activeDrill.col, row: s.activeDrill.row, dir: s.activeDrill.dir, progress: Math.min(1, w!.damage[w!.idx(s.activeDrill.col, s.activeDrill.row)] / w!.maxHealthAt(s.activeDrill.col, s.activeDrill.row)) } : null,
      } : null,
      cargo: s ? { slotsUsed: s.slotsUsed, slotCap: s.slotCap, loadKg: Math.round(s.loadKg), liftLimitKg: s.liftLimit, ore: oreMap } : { slotsUsed: 0, slotCap: 0, loadKg: 0, liftLimitKg: 0, ore: {} },
      satchel: s ? { resonite: s.satchel.resonite, cryenite: s.satchel.cryenite, coreSample: s.satchel.coreSample } : { resonite: 0, cryenite: 0, coreSample: false },
      tiers: s ? { ...s.tiers } : { fuel: 1, drill: 1, cargo: 1, hull: 1, jetpack: 1, radiator: 1, scanner: 1 },
      items: s ? { ...s.items } : {},
      rocket: { installed: [...g.rocketInstalled], nextComponent: next ? next.id : null },
      scanner: scn,
      summary: g.summary,
    };
  }

  (window as any).__deepcore = api;
}
