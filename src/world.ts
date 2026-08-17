// The tiled mine: generation and grid access. Deterministic given a seed.
import {
  COLS, PLAY_MIN_COL, PLAY_MAX_COL, TILE, Band, BANDS, BAND_HEALTH, WorldSize, CORE_ROW,
  ORES, ORE_BY_KEY, ORE_DENSITY, STONE_PROB, GAS_PROB, LAVA_PROB, NO_SPAWN_TOP_ROWS,
} from "./config";
import { Rng } from "./rng";

export enum K { bedrock = 0, rock = 1, ore = 2, material = 3, gas = 4, lava = 5, stone = 6, tunnel = 7, core = 8 }

export const CORE_COL = 15;

export class World {
  size: WorldSize;
  coreRow: number;
  rows: number; // total rows including core chamber
  seed: number;
  kind!: Uint8Array;
  oreIdx!: Int16Array; // index into ORES, or -1
  matl!: Uint8Array; // 0 none, 1 resonite, 2 cryenite
  damage!: Float32Array; // accrued drill damage
  resonite = { col: 0, row: 0 };
  cryenite = { col: 0, row: 0 };

  constructor(seed: number, size: WorldSize) {
    this.seed = seed;
    this.size = size;
    this.coreRow = CORE_ROW[size];
    this.rows = this.coreRow + 1;
    this.generate();
  }

  idx(col: number, row: number): number { return row * COLS + col; }
  inBounds(col: number, row: number): boolean { return col >= 0 && col < COLS && row >= 0 && row < this.rows; }

  bandOf(row: number): Band {
    if (row <= 0) return "topsoil";
    const q = this.coreRow / 4;
    return BANDS[Math.max(0, Math.min(3, Math.floor((row - 1) / q)))];
  }

  kindAt(col: number, row: number): K {
    if (col < 0 || col >= COLS || row >= this.rows) return K.bedrock;
    if (row < 0) return K.tunnel; // open sky above surface
    return this.kind[this.idx(col, row)] as K;
  }
  maxHealthAt(col: number, row: number): number { return BAND_HEALTH[this.bandOf(row)]; }
  healthAt(col: number, row: number): number {
    return this.maxHealthAt(col, row) - this.damage[this.idx(col, row)];
  }

  // A cell is solid (blocks the miner) if not tunnel and not open sky.
  isSolid(col: number, row: number): boolean {
    const k = this.kindAt(col, row);
    return k !== K.tunnel;
  }
  // Minable by the drill (breaks with damage). Stone/bedrock/core are not (core is special-cased).
  isMinable(col: number, row: number): boolean {
    const k = this.kindAt(col, row);
    return k === K.rock || k === K.ore || k === K.material || k === K.gas || k === K.lava;
  }

  generate() {
    const n = this.rows * COLS;
    this.kind = new Uint8Array(n);
    this.oreIdx = new Int16Array(n).fill(-1);
    this.matl = new Uint8Array(n);
    this.damage = new Float32Array(n);
    const rng = new Rng(this.seed ^ 0x9e3779b9);
    const coreRow = this.coreRow;

    // borders + fill
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < COLS; col++) {
        const i = this.idx(col, row);
        if (row === 0) { this.kind[i] = K.tunnel; continue; } // surface open
        if (col === 0 || col === COLS - 1) { this.kind[i] = K.bedrock; continue; }
        if (row >= coreRow) { this.kind[i] = K.bedrock; continue; } // core chamber row = bedrock (core placed later)
        this.kind[i] = K.rock;
      }
    }

    // scatter ore / stone / gas / lava per playable cell
    for (let row = 1; row < coreRow; row++) {
      const band = this.bandOf(row);
      const frac = row / coreRow;
      for (let col = PLAY_MIN_COL; col <= PLAY_MAX_COL; col++) {
        const i = this.idx(col, row);
        if (row <= NO_SPAWN_TOP_ROWS) continue; // plain topsoil at the very top
        // ore
        if (rng.chance(ORE_DENSITY)) {
          const oi = this.rollOre(frac, band, rng);
          if (oi >= 0) { this.kind[i] = K.ore; this.oreIdx[i] = oi; continue; }
        }
        // gas (hidden)
        if (rng.chance(GAS_PROB[band])) { this.kind[i] = K.gas; continue; }
        // lava
        if (rng.chance(LAVA_PROB[band])) { this.kind[i] = K.lava; continue; }
        // stone
        if (rng.chance(STONE_PROB[band])) { this.kind[i] = K.stone; continue; }
      }
    }

    // grow small lava pools (clustering) from deepstone down
    for (let row = 1; row < coreRow; row++) {
      const band = this.bandOf(row);
      if (band !== "deepstone" && band !== "coreshell") continue;
      for (let col = PLAY_MIN_COL; col <= PLAY_MAX_COL; col++) {
        if (this.kind[this.idx(col, row)] === K.lava && rng.chance(0.4)) {
          for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 0]] as const) {
            const nc = col + dc, nr = row + dr;
            if (nc >= PLAY_MIN_COL && nc <= PLAY_MAX_COL && nr < coreRow && nr > NO_SPAWN_TOP_ROWS) {
              const j = this.idx(nc, nr);
              if (this.kind[j] === K.rock && rng.chance(0.5)) this.kind[j] = K.lava;
            }
          }
        }
      }
    }

    // guarantee descent: no playable row fully blocked by non-drillable (stone/lava/bedrock)
    for (let row = 1; row < coreRow; row++) {
      let drillable = 0;
      for (let col = PLAY_MIN_COL; col <= PLAY_MAX_COL; col++) {
        const k = this.kind[this.idx(col, row)];
        if (k === K.rock || k === K.ore || k === K.material || k === K.gas) drillable++;
      }
      // keep at least 12 drillable cells per row
      let guard = 0;
      while (drillable < 12 && guard++ < 60) {
        const col = rng.int(PLAY_MIN_COL, PLAY_MAX_COL);
        const j = this.idx(col, row);
        if (this.kind[j] === K.stone || this.kind[j] === K.lava) { this.kind[j] = K.rock; drillable++; }
      }
    }

    // place the two guaranteed exotic material nodes
    this.resonite = this.placeMaterial("rockbed", 1, rng);
    this.cryenite = this.placeMaterial("deepstone", 2, rng);

    // core chamber: a single inexhaustible Core tile at the bottom center
    const ci = this.idx(CORE_COL, coreRow);
    this.kind[ci] = K.core;
    // clear the coreshell approach row above the core of stone/lava so it's reachable
    for (let col = PLAY_MIN_COL; col <= PLAY_MAX_COL; col++) {
      const j = this.idx(col, coreRow - 1);
      if (this.kind[j] === K.stone || this.kind[j] === K.lava) this.kind[j] = K.rock;
    }
  }

  private rollOre(frac: number, band: Band, rng: Rng): number {
    let total = 0;
    const weights: number[] = [];
    for (let i = 0; i < ORES.length; i++) {
      const o = ORES[i];
      let w = 0;
      if (frac >= o.min && frac <= o.max) {
        if (o.gemBand && o.gemBand !== band) w = 0;
        else if (frac < o.peak) w = o.height * (frac - o.min) / Math.max(1e-6, o.peak - o.min);
        else w = o.height * (o.max - frac) / Math.max(1e-6, o.max - o.peak);
      }
      weights.push(Math.max(0, w));
      total += Math.max(0, w);
    }
    if (total <= 0) return 0; // fall back to Ferron-less: just plain (shouldn't happen shallow)
    let r = rng.next() * total;
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
    return 0;
  }

  private placeMaterial(band: Band, matl: number, rng: Rng): { col: number; row: number } {
    const q = this.coreRow / 4;
    const bandIdx = BANDS.indexOf(band);
    const rLo = Math.max(NO_SPAWN_TOP_ROWS + 2, Math.floor(bandIdx * q) + 2);
    const rHi = Math.min(this.coreRow - 2, Math.floor((bandIdx + 1) * q) - 2);
    const row = rng.int(rLo, rHi);
    const col = rng.int(PLAY_MIN_COL + 1, PLAY_MAX_COL - 1);
    const i = this.idx(col, row);
    this.kind[i] = K.material;
    this.matl[i] = matl;
    this.oreIdx[i] = -1;
    // clear the node's whole row of stone/lava so a drillable horizontal corridor always reaches it
    for (let c = PLAY_MIN_COL; c <= PLAY_MAX_COL; c++) {
      const j = this.idx(c, row);
      if (this.kind[j] === K.stone || this.kind[j] === K.lava) this.kind[j] = K.rock;
    }
    return { col, row };
  }

  // Break a minable tile to tunnel (keeps ore/material info for the caller to read first).
  clearToTunnel(col: number, row: number) {
    const i = this.idx(col, row);
    this.kind[i] = K.tunnel;
    this.oreIdx[i] = -1;
    this.matl[i] = 0;
    this.damage[i] = 0;
  }
}
