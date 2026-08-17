// The deterministic, fixed-timestep simulation core (specs/controls.md,
// specs/character.md, specs/hazards.md). Render-free: advances purely from state
// and injected input, so the debug API can step it in whole ticks. Emits events
// the presentation layer consumes; never reads the renderer.
import {
  TILE, MINER_W, MINER_H, GRAVITY, WALK_SPEED, LATERAL_AIR_SPEED, TICK,
  FALL_TERMINAL_EMPTY, FALL_TERMINAL_FULL, FALL_SAFE_THRESHOLD, IMPACT_RATE,
  DRILL_HIT_INTERVAL, FUEL_PER_HIT, DRILL_DAMAGE, FUEL_MAX, HULL_MAX,
  THRUST_FULL_BURN, THRUST_CRUISE_BURN, LATERAL_AIR_BURN, LIFE_SUPPORT_BURN,
  JET_LIFT_KG, JET_EMPTY_CLIMB, JET_EMPTY_ACCEL, JET_TOPSPEED_LOAD_FLOOR, CRUISE_FRAC,
  CARGO_CAP, SCANNER_RANGE, ORE_BY_KEY, ORES, GEM_KEYS, GAS_SLOPE, GAS_BASE, CORE_TIMER,
  CORE_JETTISON_BLAST_TILES, LAVA_CONTACT_DPS, LAVA_DRILL_LUMP, RADIATOR_EFF,
  THRUST_SIZE_FACTOR, Track, Band, M_PER_ROW,
} from "./config";
import { World, K, CORE_COL } from "./world";
import { WorldSize } from "./config";

export type MinerState = "idle" | "walk" | "drill-down" | "drill-side" | "jetpack" | "fall" | "hurt" | "fuel-out";
export type DeathCause = "fuel-out" | "hull-destroyed" | "core-detonation";

export interface SimInput { left: boolean; right: boolean; down: boolean; thrust: boolean; }

export interface SimEvent {
  type: string;
  x?: number; y?: number; col?: number; row?: number;
  band?: Band; ore?: string; material?: string; amount?: number; cause?: DeathCause; hazard?: string;
}

export interface CargoEntry { key: string; count: number; }

export class Sim {
  world: World;
  size: WorldSize;
  tiers: Record<Track, number> = { fuel: 1, drill: 1, cargo: 1, hull: 1, jetpack: 1, radiator: 1, scanner: 1 };

  // miner
  x = 0; y = 0; vx = 0; vy = 0;
  facing: "east" | "west" = "east";
  grounded = false;
  state: MinerState = "idle";
  hurtTimer = 0;
  fuel = 100; hull = 100;

  // drilling
  activeDrill: { col: number; row: number; dir: "down" | "left" | "right"; preSink: boolean; sinkStartFeet: number } | null = null;
  hitTimer = DRILL_HIT_INTERVAL;

  // cargo & satchel
  cargo: CargoEntry[] = [];
  satchel = { resonite: 0, cryenite: 0, coreSample: false };
  items: Record<string, number> = { dynamite: 0, "plastic-explosives": 0, "quantum-teleporter": 0, "matter-transmitter": 0, nanobots: 0, "emergency-fuel": 0 };

  // core sample
  coreTimer: number | null = null;
  coreGround: { col: number; row: number; timer: number } | null = null;

  // run stats
  simTime = 0;
  creditsEarnedRef = { v: 0 };
  deepestRow = 0;

  // death
  alive = true;
  deathCause: DeathCause | null = null;

  // hazard tips
  firstGasHurt = false;
  firstLavaHurt = false;

  events: SimEvent[] = [];
  cargoFullNote = 0;

  constructor(world: World, size: WorldSize) {
    this.world = world;
    this.size = size;
    this.spawnAtSurface();
  }

  // ---- derived ----
  get maxFuel() { return FUEL_MAX[this.tiers.fuel - 1]; }
  get maxHull() { return HULL_MAX[this.tiers.hull - 1]; }
  get slotCap() { return CARGO_CAP[this.tiers.cargo - 1]; }
  get slotsUsed() { return this.cargo.reduce((s, e) => s + e.count, 0); }
  get loadKg() { return this.cargo.reduce((s, e) => s + e.count * ORE_BY_KEY[e.key].weight, 0); }
  get liftLimit() { return JET_LIFT_KG[this.tiers.jetpack - 1]; }
  get loadFrac() { const l = this.liftLimit; return l > 0 ? this.loadKg / l : 0; }
  get overloaded() { return this.loadKg > this.liftLimit; }
  get occCol() { return Math.floor((this.x + MINER_W / 2) / TILE); }
  get occRow() { return Math.floor((this.y + MINER_H / 2) / TILE); }
  get centerX() { return this.x + MINER_W / 2; }
  get feetY() { return this.y + MINER_H; }
  get depthRow() { return Math.max(0, Math.floor(this.feetY / TILE)); }
  get depthMeters() { return this.depthRow * M_PER_ROW; }

  spawnAtSurface() {
    // stand on the surface ground (top of row 1) near the cave mouth (center)
    this.x = CORE_COL * TILE + (TILE - MINER_W) / 2;
    this.y = 1 * TILE - MINER_H; // feet at top of row 1
    this.vx = 0; this.vy = 0;
    this.grounded = true;
    this.deepestRow = this.depthRow;
  }

  emit(e: SimEvent) { this.events.push(e); }

  // ---- helpers ----
  private solid(col: number, row: number) { return this.world.isSolid(col, row); }

  private boxTiles() {
    const c0 = Math.floor(this.x / TILE), c1 = Math.floor((this.x + MINER_W - 1) / TILE);
    const r0 = Math.floor(this.y / TILE), r1 = Math.floor((this.y + MINER_H - 1) / TILE);
    return { c0, c1, r0, r1 };
  }

  // ---- main step ----
  // frozen: a panel/inventory is open — physics halts but the Core Sample timer
  // (and simTime) keep running (specs/mining.md, specs/hazards.md).
  step(input: SimInput, frozen = false) {
    if (!this.alive) return;
    this.simTime += TICK;
    if (this.cargoFullNote > 0) this.cargoFullNote -= TICK;
    if (this.hurtTimer > 0) this.hurtTimer -= TICK;

    this.tickCore();
    if (!this.alive) return;
    if (frozen) { this.updateState(input, null); return; }

    const underground = this.depthRow >= 1;
    if (underground) {
      this.fuel -= LIFE_SUPPORT_BURN * TICK;
    }

    // determine grounded pre-move
    this.updateGrounded();

    let drillingDir: "down" | "left" | "right" | null = null;

    // ----- drilling decisions -----
    // continue a locked down-drill through the same tile until it breaks (so the
    // sink stays glued to one tile and never retargets mid-sink)
    if (this.activeDrill && this.activeDrill.dir === "down" && input.down &&
        (this.world.isMinable(this.activeDrill.col, this.activeDrill.row) || this.world.kindAt(this.activeDrill.col, this.activeDrill.row) === K.core)) {
      drillingDir = "down";
    } else if (this.grounded) {
      if (input.down) {
        const fr = this.occRow + 1;
        const fc = this.occCol;
        if (this.canDrill(fc, fr)) drillingDir = "down";
        else if (this.world.kindAt(fc, fr) === K.core) drillingDir = "down"; // core
      }
      if (!drillingDir && (input.left || input.right)) {
        const dir = input.right ? 1 : -1;
        // must be flush against the side wall (leading edge at tile boundary)
        const bodyRow = this.occRow;
        const sideCol = this.occCol + dir;
        const flush = dir > 0
          ? this.x + MINER_W >= (this.occCol + 1) * TILE - 0.5
          : this.x <= this.occCol * TILE + 0.5;
        if (flush && (this.canDrill(sideCol, bodyRow) || this.world.kindAt(sideCol, bodyRow) === K.core)) {
          drillingDir = dir > 0 ? "right" : "left";
        }
      }
    }

    // ----- apply drilling -----
    if (drillingDir) {
      this.doDrill(drillingDir, input);
    } else {
      this.activeDrill = null;
      this.hitTimer = DRILL_HIT_INTERVAL;
    }

    // ----- horizontal movement (unless bracing on a down-drill) -----
    if (drillingDir === "down") {
      this.vx = 0;
    } else {
      const speed = this.grounded ? WALK_SPEED : LATERAL_AIR_SPEED;
      if (input.left && !input.right) { this.vx = -speed; this.facing = "west"; }
      else if (input.right && !input.left) { this.vx = speed; this.facing = "east"; }
      else this.vx = 0;
      // lateral air-drift fuel
      if (!this.grounded && this.vx !== 0) this.fuel -= LATERAL_AIR_BURN * TICK;
      this.moveX();
    }

    // ----- vertical movement -----
    if (drillingDir === "down" && this.activeDrill && this.activeDrill.preSink) {
      // sinking is handled inside doDrill via y; keep vy 0, no gravity
      this.vy = 0;
    } else if (drillingDir === "down") {
      // drilling down into open space below (no pre-sink): brace, no fall yet
      this.vy = 0;
    } else {
      this.applyVertical(input, underground);
      this.moveY();
    }

    // ----- lava contact -----
    this.lavaContact(drillingDir);

    // ----- fuel/hull bounds & death -----
    this.fuel = Math.max(0, Math.min(this.maxFuel, this.fuel));
    this.hull = Math.max(0, Math.min(this.maxHull, this.hull));
    if (this.hull <= 0) { this.die("hull-destroyed"); return; }
    if (this.fuel <= 0 && underground) { this.die("fuel-out"); return; }

    // ----- stats -----
    if (this.depthRow > this.deepestRow) this.deepestRow = this.depthRow;

    // ----- animation state -----
    this.updateState(input, drillingDir);
  }

  private canDrill(col: number, row: number) {
    return this.world.isMinable(col, row);
  }

  private updateGrounded() {
    // grounded if a solid tile is directly beneath the feet (within 1px)
    const feet = this.y + MINER_H;
    const belowRow = Math.floor((feet + 1) / TILE);
    const { c0, c1 } = this.boxTiles();
    let g = false;
    for (let c = c0; c <= c1; c++) if (this.solid(c, belowRow)) g = true;
    // only grounded if feet essentially resting on it
    this.grounded = g && Math.abs(feet - belowRow * TILE) < 2 && this.vy >= -0.001;
  }

  private doDrill(dir: "down" | "left" | "right", input: SimInput) {
    let col: number, row: number;
    if (dir === "down" && this.activeDrill && this.activeDrill.dir === "down") {
      // continue the locked tile
      col = this.activeDrill.col; row = this.activeDrill.row;
    } else if (dir === "down") { col = this.occCol; row = this.occRow + 1; }
    else { col = this.occCol + (dir === "right" ? 1 : -1); row = this.occRow; }
    if (dir === "left") this.facing = "west"; else if (dir === "right") this.facing = "east";

    const isCore = this.world.kindAt(col, row) === K.core;
    // establish/refresh active drill
    if (!this.activeDrill || this.activeDrill.col !== col || this.activeDrill.row !== row || this.activeDrill.dir !== dir) {
      const belowSolid = dir === "down" ? this.solid(col, row + 1) && this.world.kindAt(col, row + 1) !== K.lava : false;
      this.activeDrill = { col, row, dir, preSink: dir === "down" && belowSolid, sinkStartFeet: this.y + MINER_H };
    }

    // hit cadence
    this.hitTimer += TICK;
    let broke = false;
    while (this.hitTimer >= DRILL_HIT_INTERVAL && this.fuel > 0) {
      this.hitTimer -= DRILL_HIT_INTERVAL;
      this.fuel -= FUEL_PER_HIT;
      const dmg = DRILL_DAMAGE[this.tiers.drill - 1];
      const i = this.world.idx(col, row);
      this.world.damage[i] += dmg;
      this.emit({ type: "drillHit", col, row, band: this.world.bandOf(row), x: (col + 0.5) * TILE, y: (row + 0.5) * TILE });
      if (this.world.damage[i] >= this.world.maxHealthAt(col, row)) { broke = true; break; }
    }

    // sink smoothly while down-drilling into a solid-backed tile
    if (dir === "down" && this.activeDrill.preSink && !isCore) {
      const prog = Math.min(1, this.world.damage[this.world.idx(col, row)] / this.world.maxHealthAt(col, row));
      const startFeet = row * TILE; // feet begin at the top of the tile being cut
      this.y = startFeet + prog * TILE - MINER_H;
    }

    if (broke) {
      this.breakTile(col, row, dir, isCore);
      this.hitTimer = DRILL_HIT_INTERVAL;
      if (!isCore) this.activeDrill = null; // re-derive the next target next tick
    }
  }

  private breakTile(col: number, row: number, dir: string, isCore: boolean) {
    const i = this.world.idx(col, row);
    const kind = this.world.kind[i] as K;
    const band = this.world.bandOf(row);
    const wx = (col + 0.5) * TILE, wy = (row + 0.5) * TILE;

    if (isCore || kind === K.core) {
      // inexhaustible: regenerate, grant a sample if none live
      this.world.damage[i] = 0;
      if (!this.coreSampleLive()) {
        this.satchel.coreSample = true;
        this.coreTimer = CORE_TIMER;
        this.emit({ type: "coreExtract", x: wx, y: wy });
      }
      return;
    }

    if (kind === K.gas) {
      this.world.clearToTunnel(col, row);
      this.detonateGas(col, row);
      return;
    }

    if (kind === K.ore) {
      const oreKey = this.world.oreIdx[i] >= 0 ? ORES[this.world.oreIdx[i]].key : "ferron";
      this.world.clearToTunnel(col, row);
      if (this.addOre(oreKey)) this.emit({ type: "orePickup", ore: oreKey, x: wx, y: wy });
      else { this.cargoFullNote = 2; this.emit({ type: "cargoFull" }); }
      return;
    }

    if (kind === K.material) {
      const m = this.world.matl[i] === 1 ? "resonite" : "cryenite";
      this.world.clearToTunnel(col, row);
      (this.satchel as any)[m]++;
      this.emit({ type: "materialPickup", material: m, x: wx, y: wy });
      return;
    }

    if (kind === K.lava) {
      this.world.clearToTunnel(col, row);
      const lump = LAVA_DRILL_LUMP[band] * (1 - RADIATOR_EFF[this.tiers.radiator - 1]);
      if (lump > 0) { this.hull -= lump; this.hurt(); this.emit({ type: "lavaBurn", x: wx, y: wy }); this.tipLava(); }
      return;
    }

    // plain rock
    this.world.clearToTunnel(col, row);
    this.emit({ type: "tileBroken", col, row, band, x: wx, y: wy });
  }

  private detonateGas(col: number, row: number) {
    const wx = (col + 0.5) * TILE, wy = (row + 0.5) * TILE;
    const depthM = row * M_PER_ROW * (500 / this.world.coreRow); // proportional equiv depth (standard scale)
    const dmg = Math.max(GAS_BASE, GAS_BASE + GAS_SLOPE * (depthM - 630));
    this.emit({ type: "gasExplosion", x: wx, y: wy, amount: dmg });
    // hull hit if adjacent (within ~1.5 tiles of the miner center)
    const dist = Math.hypot(this.centerX - wx, this.centerY() - wy);
    if (dist < TILE * 1.6) {
      this.hull -= dmg;
      this.hurt();
      // knockback away from blast
      const dx = this.centerX - wx, dy = this.centerY() - wy;
      const d = Math.max(1, Math.hypot(dx, dy));
      this.vx += (dx / d) * 420;
      this.vy += (dy / d) * 420 - 120;
      this.grounded = false;
      this.tipGas();
    }
  }
  centerY() { return this.y + MINER_H / 2; }

  private tipGas() { if (!this.firstGasHurt) { this.firstGasHurt = true; this.emit({ type: "hazardTip", hazard: "gas" }); } }
  private tipLava() { if (!this.firstLavaHurt) { this.firstLavaHurt = true; this.emit({ type: "hazardTip", hazard: "lava" }); } }

  addOre(key: string): boolean {
    if (this.slotsUsed >= this.slotCap) return false;
    const e = this.cargo.find((c) => c.key === key);
    if (e) e.count++; else this.cargo.push({ key, count: 1 });
    return true;
  }
  dropOre(key: string) {
    const e = this.cargo.find((c) => c.key === key);
    if (e) { e.count--; if (e.count <= 0) this.cargo = this.cargo.filter((c) => c.key !== key); }
  }

  hurt() { this.hurtTimer = 0.32; }

  private applyVertical(input: SimInput, underground: boolean) {
    const idx = this.tiers.jetpack - 1;
    if (input.thrust && this.fuel > 0) {
      if (!this.overloaded) {
        const accel = JET_EMPTY_ACCEL[idx] * (1 - Math.min(1, this.loadFrac));
        const topSpeed = JET_EMPTY_CLIMB[idx] * (1 - (1 - JET_TOPSPEED_LOAD_FLOOR) * Math.min(1, this.loadFrac));
        this.vy -= accel * TICK;
        if (this.vy < -topSpeed) this.vy = -topSpeed;
      } else {
        // too heavy to lift: thrust only slows descent
        this.vy += (GRAVITY - GRAVITY * 0.82) * TICK;
      }
      // fuel burn scaled by climb speed (cruise efficiency) and world size
      const vUp = Math.max(0, -this.vy);
      const cruiseThreshold = JET_EMPTY_CLIMB[idx] * CRUISE_FRAC;
      const t = Math.min(1, vUp / cruiseThreshold);
      const burn = (THRUST_FULL_BURN + (THRUST_CRUISE_BURN - THRUST_FULL_BURN) * t) * THRUST_SIZE_FACTOR[this.size];
      this.fuel -= burn * TICK;
      this.grounded = false;
    } else {
      // gravity
      this.vy += GRAVITY * TICK;
    }
    const fallTerminal = FALL_TERMINAL_EMPTY + (FALL_TERMINAL_FULL - FALL_TERMINAL_EMPTY) * Math.min(1, this.loadFrac);
    if (this.vy > fallTerminal) this.vy = fallTerminal;
  }

  private moveX() {
    const nx = this.x + this.vx * TICK;
    const { r0, r1 } = this.boxTiles();
    if (this.vx > 0) {
      const col = Math.floor((nx + MINER_W) / TILE);
      for (let r = r0; r <= r1; r++) if (this.solid(col, r)) { this.x = col * TILE - MINER_W; this.vx = 0; return; }
      this.x = nx;
    } else if (this.vx < 0) {
      const col = Math.floor(nx / TILE);
      for (let r = r0; r <= r1; r++) if (this.solid(col, r)) { this.x = (col + 1) * TILE; this.vx = 0; return; }
      this.x = nx;
    }
  }

  private moveY() {
    const ny = this.y + this.vy * TICK;
    const { c0, c1 } = this.boxTiles();
    if (this.vy > 0) {
      const row = Math.floor((ny + MINER_H) / TILE);
      for (let c = c0; c <= c1; c++) if (this.solid(c, row)) {
        // landing
        const landV = this.vy;
        this.y = row * TILE - MINER_H; this.vy = 0; this.grounded = true;
        this.landImpact(landV);
        return;
      }
      this.y = ny;
    } else if (this.vy < 0) {
      const row = Math.floor(ny / TILE);
      for (let c = c0; c <= c1; c++) if (this.solid(c, row)) { this.y = (row + 1) * TILE; this.vy = 0; return; }
      this.y = ny;
    }
  }

  private landImpact(v: number) {
    if (v > FALL_SAFE_THRESHOLD) {
      const dmg = (v - FALL_SAFE_THRESHOLD) * IMPACT_RATE;
      this.hull -= dmg;
      this.hurt();
      this.emit({ type: "impact", x: this.centerX, y: this.feetY, amount: v });
    }
  }

  private lavaContact(drillingDir: string | null) {
    // touching (adjacent to) a lava tile drains hull, except the tile being drilled
    const pad = 2;
    const c0 = Math.floor((this.x - pad) / TILE), c1 = Math.floor((this.x + MINER_W - 1 + pad) / TILE);
    const r0 = Math.floor((this.y - pad) / TILE), r1 = Math.floor((this.y + MINER_H - 1 + pad) / TILE);
    let touching = false;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (this.world.kindAt(c, r) === K.lava) {
        if (this.activeDrill && this.activeDrill.col === c && this.activeDrill.row === r) continue;
        touching = true;
      }
    }
    if (touching) {
      const drain = LAVA_CONTACT_DPS * (1 - RADIATOR_EFF[this.tiers.radiator - 1]) * TICK;
      this.hull -= drain;
      if (drain > 0) { this.hurt(); this.tipLava(); this.emit({ type: "lavaTouch", x: this.centerX, y: this.centerY() }); }
    }
  }

  private tickCore() {
    if (this.coreTimer !== null) {
      this.coreTimer -= TICK;
      if (this.coreTimer <= 0) {
        this.coreTimer = null;
        this.satchel.coreSample = false;
        this.emit({ type: "coreDetonation", x: this.centerX, y: this.centerY() });
        this.die("core-detonation");
      }
    }
    if (this.coreGround) {
      this.coreGround.timer -= TICK;
      if (this.coreGround.timer <= 0) {
        const gx = (this.coreGround.col + 0.5) * TILE, gy = (this.coreGround.row + 0.5) * TILE;
        this.emit({ type: "coreDetonation", x: gx, y: gy });
        const dist = Math.hypot(this.centerX - gx, this.centerY() - gy);
        this.coreGround = null;
        if (dist <= CORE_JETTISON_BLAST_TILES * TILE) { this.die("core-detonation"); }
      }
    }
  }

  coreSampleLive() { return this.satchel.coreSample || this.coreGround !== null; }

  jettison() {
    if (!this.satchel.coreSample || this.coreTimer === null) return;
    this.coreGround = { col: this.occCol, row: this.occRow, timer: this.coreTimer };
    this.satchel.coreSample = false;
    this.coreTimer = null;
    this.emit({ type: "jettison" });
  }

  die(cause: DeathCause) {
    if (!this.alive) return;
    this.alive = false;
    this.deathCause = cause;
    this.satchel.coreSample = false;
    this.coreTimer = null;
    this.emit({ type: "death", cause, x: this.centerX, y: this.centerY() });
  }

  private updateState(input: SimInput, drillingDir: string | null) {
    let s: MinerState;
    if (this.hurtTimer > 0.18) s = "hurt";
    else if (drillingDir === "down") s = "drill-down";
    else if (drillingDir === "left" || drillingDir === "right") s = "drill-side";
    else if (input.thrust && this.fuel > 0 && !this.grounded) s = "jetpack";
    else if (this.fuel <= 0 && this.depthRow >= 1 && !this.grounded) s = "fuel-out";
    else if (!this.grounded && this.vy > 40) s = "fall";
    else if (this.grounded && this.vx !== 0) s = "walk";
    else s = "idle";
    this.state = s;
  }

  // ---- scanner ----
  scanner(): { locked: boolean; target: string | null; dirX: number; dirY: number; distanceTiles: number | null } {
    const range = SCANNER_RANGE[this.tiers.scanner - 1];
    if (!range) return { locked: false, target: null, dirX: 0, dirY: 0, distanceTiles: null };
    const candidates: { key: string; col: number; row: number }[] = [];
    if (this.satchel.resonite === 0 && this.world.kind[this.world.idx(this.world.resonite.col, this.world.resonite.row)] === K.material)
      candidates.push({ key: "resonite", ...this.world.resonite });
    if (this.satchel.cryenite === 0 && this.world.kind[this.world.idx(this.world.cryenite.col, this.world.cryenite.row)] === K.material)
      candidates.push({ key: "cryenite", ...this.world.cryenite });
    let best: any = null, bestD = Infinity;
    for (const c of candidates) {
      const dx = (c.col + 0.5) * TILE - this.centerX, dy = (c.row + 0.5) * TILE - this.centerY();
      const d = Math.hypot(dx, dy) / TILE;
      if (d <= range && d < bestD) { bestD = d; best = { c, dx, dy, d }; }
    }
    if (!best) return { locked: false, target: null, dirX: 0, dirY: 0, distanceTiles: null };
    const mag = Math.max(1e-6, Math.hypot(best.dx, best.dy));
    return { locked: true, target: best.c.key, dirX: best.dx / mag, dirY: best.dy / mag, distanceTiles: best.d };
  }

  // ---- field supplies ----
  useItem(id: string): boolean {
    if ((this.items[id] || 0) <= 0) return false;
    let consumed = false;
    switch (id) {
      case "dynamite": consumed = this.blast(1); break;
      case "plastic-explosives": consumed = this.blast(2); break;
      case "quantum-teleporter": this.teleportSurface(true); consumed = true; break;
      case "matter-transmitter": this.teleportSurface(false); consumed = true; break;
      case "nanobots":
        if (this.hull >= this.maxHull) { this.emit({ type: "note", hazard: "full-hull" }); return false; }
        this.hull = Math.min(this.maxHull, this.hull + 20); consumed = true; this.emit({ type: "confirm" }); break;
      case "emergency-fuel":
        if (this.fuel >= this.maxFuel) { this.emit({ type: "note", hazard: "full-fuel" }); return false; }
        this.fuel = Math.min(this.maxFuel, this.fuel + 30); consumed = true; this.emit({ type: "confirm" }); break;
    }
    if (consumed) this.items[id]--;
    return consumed;
  }

  private blast(radius: number): boolean {
    const cc = this.occCol, cr = this.occRow;
    const gasHits: { col: number; row: number }[] = [];
    for (let dr = -radius; dr <= radius; dr++) for (let dc = -radius; dc <= radius; dc++) {
      const col = cc + dc, row = cr + dr;
      if (!this.world.inBounds(col, row)) continue;
      const k = this.world.kindAt(col, row);
      if (k === K.bedrock || k === K.material || k === K.core) continue; // immune
      if (k === K.gas) { gasHits.push({ col, row }); this.world.clearToTunnel(col, row); continue; }
      if (k === K.tunnel) continue;
      this.world.clearToTunnel(col, row);
    }
    this.emit({ type: "blast", x: (cc + 0.5) * TILE, y: (cr + 0.5) * TILE, amount: radius });
    for (const g of gasHits) this.detonateGas(g.col, g.row);
    return true;
  }

  teleportSurface(risky: boolean) {
    if (risky) {
      const h = 1 + Math.random() * 7; // 1..8 tiles above surface (live action, not seeded)
      this.x = this.clampSpawnX();
      this.y = -h * TILE;
      this.vy = 150 + Math.random() * 550;
      this.vx = 0; this.grounded = false;
    } else {
      this.x = this.clampSpawnX();
      this.y = 1 * TILE - MINER_H;
      this.vx = 0; this.vy = 0; this.grounded = true;
    }
    this.emit({ type: "teleport" });
  }
  private clampSpawnX() { return Math.min(Math.max(this.x, TILE + 4), (30) * TILE - MINER_W - 4); }

  // ---- debug/control ops ----
  teleport(col: number, row: number) {
    this.x = col * TILE + (TILE - MINER_W) / 2;
    this.y = row * TILE + (TILE - MINER_H) / 2;
    this.vx = 0; this.vy = 0;
    this.activeDrill = null;
  }
  giveMaterial(kind: string) { if (kind === "resonite") this.satchel.resonite++; else if (kind === "cryenite") this.satchel.cryenite++; }
  spawnCoreSample() { if (!this.coreSampleLive()) { this.satchel.coreSample = true; this.coreTimer = CORE_TIMER; this.emit({ type: "coreExtract", x: this.centerX, y: this.centerY() }); } }
}
