// The world renderer: background, banded tiles with carved-tunnel/lava shaping,
// ore/material overlays, drill-damage cracks, surface camp + assembling rocket,
// ground items, the animated miner, and over-world HUD cues (scanner, core
// countdown, hazard tip). HUD status bar and menus live in hud.ts / ui.ts.
import {
  TILE, COLS, STAGE_W, STAGE_H, STATUS_H, VIEW_H, PAL, BAND_FILL, BANDS, M_PER_ROW, ORES, GEM_KEYS, FONT,
} from "./config";
import { World, K, CORE_COL } from "./world";
import { Sim } from "./sim";
import { Camera } from "./camera";
import { Assets } from "./assets";
import { Game, BUILDINGS_LAYOUT, ROCKET_POS, CAVE_COL } from "./state";

const FOOT = 75; // sprite pixel row the miner's feet sit at within the 80px frame
const LIP = 9;

interface Anim { state: string; t: number; frame: number; }

export class Renderer {
  shake = 0;
  private anim: Anim = { state: "idle", t: 0, frame: 0 };
  private lavaClock = 0;
  private seepAcc = 0;
  private seepIndex = 0;

  constructor(private assets: Assets) {}

  addShake(mag: number) { this.shake = Math.max(this.shake, mag); }

  private hash(c: number, r: number) { return (((c * 73856093) ^ (r * 19349663)) >>> 0); }

  drawMine(ctx: CanvasRenderingContext2D, game: Game, cam: Camera, dt: number, spawnSeep: (name: string, x: number, y: number) => void) {
    const sim = game.sim!, world = game.world!;
    this.lavaClock += dt;
    // screen shake offset
    let ox = 0, oy = 0;
    if (this.shake > 0.2) {
      ox = (Math.random() * 2 - 1) * this.shake;
      oy = (Math.random() * 2 - 1) * this.shake;
      this.shake *= Math.pow(0.001, dt); // fast decay
      if (this.shake < 0.2) this.shake = 0;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, STATUS_H, STAGE_W, VIEW_H);
    ctx.clip();
    ctx.translate(ox, oy);

    this.drawBackground(ctx, cam, world);

    // visible tile range
    const c0 = Math.max(0, Math.floor(cam.x / TILE));
    const c1 = Math.min(COLS - 1, Math.floor((cam.x + STAGE_W) / TILE));
    const r0 = Math.max(0, Math.floor(cam.y / TILE));
    const r1 = Math.min(world.rows - 1, Math.floor((cam.y + VIEW_H) / TILE) + 1);

    // surface structures (behind tiles at the surface so tunnels overlay correctly)
    if (r0 <= 2) this.drawSurface(ctx, game, cam);

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        this.drawCell(ctx, world, c, r, cam, sim);
      }
    }

    // faint grid over the tiles
    ctx.strokeStyle = PAL.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = c0; c <= c1 + 1; c++) { const x = Math.round(c * TILE - cam.x); ctx.moveTo(x + 0.5, STATUS_H); ctx.lineTo(x + 0.5, STATUS_H + VIEW_H); }
    for (let r = r0; r <= r1 + 1; r++) { const y = Math.round(r * TILE - cam.y + STATUS_H); ctx.moveTo(0, y + 0.5); ctx.lineTo(STAGE_W, y + 0.5); }
    ctx.stroke();

    // round-robin gas seep over on-screen pockets
    this.emitSeeps(ctx, world, cam, c0, c1, r0, r1, dt, spawnSeep);

    // ground item: jettisoned core sample
    if (sim.coreGround) this.drawGroundCore(ctx, sim, cam);

    // the miner
    this.drawMiner(ctx, sim, cam, dt);

    ctx.restore();
  }

  private worldToScreen(cam: Camera, col: number, row: number) {
    return { x: Math.round(col * TILE - cam.x), y: Math.round(row * TILE - cam.y + STATUS_H) };
  }

  private drawBackground(ctx: CanvasRenderingContext2D, cam: Camera, world: World) {
    // void base
    ctx.fillStyle = PAL.void;
    ctx.fillRect(-40, STATUS_H - 40, STAGE_W + 80, VIEW_H + 80);
    const groundScreenY = 1 * TILE - cam.y + STATUS_H;
    // dusk sky above the ground line
    if (groundScreenY > STATUS_H) {
      const g = ctx.createLinearGradient(0, STATUS_H, 0, Math.min(groundScreenY, STATUS_H + VIEW_H));
      g.addColorStop(0, "#141d2c");
      g.addColorStop(1, PAL.sky);
      ctx.fillStyle = g;
      ctx.fillRect(-40, STATUS_H - 40, STAGE_W + 80, Math.min(groundScreenY, STATUS_H + VIEW_H) - (STATUS_H - 40));
      // a few dim stars
      ctx.fillStyle = "#2a3648";
      for (let i = 0; i < 30; i++) { const x = (i * 137) % STAGE_W; const y = STATUS_H + ((i * 89) % Math.max(1, Math.floor(groundScreenY - STATUS_H))); ctx.fillRect(x, y, 1, 1); }
    }
    // underground dark fill + core glow near the bottom
    if (groundScreenY < STATUS_H + VIEW_H) {
      const top = Math.max(STATUS_H, groundScreenY);
      ctx.fillStyle = PAL.tunnel;
      ctx.fillRect(-40, top, STAGE_W + 80, STATUS_H + VIEW_H - top + 40);
      // core glow when near the bottom
      const coreScreenY = world.coreRow * TILE - cam.y + STATUS_H;
      if (coreScreenY < STATUS_H + VIEW_H + 400) {
        const gg = ctx.createRadialGradient(STAGE_W / 2, coreScreenY, 20, STAGE_W / 2, coreScreenY, 600);
        gg.addColorStop(0, "rgba(255,106,42,0.35)");
        gg.addColorStop(1, "rgba(255,106,42,0)");
        ctx.fillStyle = gg;
        ctx.fillRect(0, STATUS_H, STAGE_W, VIEW_H);
      }
    }
  }

  private drawCell(ctx: CanvasRenderingContext2D, world: World, col: number, row: number, cam: Camera, sim: Sim) {
    const kind = world.kindAt(col, row);
    if (kind === K.tunnel && row >= 1) { this.drawTunnel(ctx, world, col, row, cam); return; }
    if (kind === K.tunnel) return; // open sky, background already drawn
    const { x, y } = this.worldToScreen(cam, col, row);
    const band = world.bandOf(row);
    const h = this.hash(col, row);
    const img = this.assets.img.bind(this.assets);

    if (kind === K.bedrock) { this.blit(ctx, img("tiles/bedrock"), x, y); return; }
    if (kind === K.core) { this.drawCore(ctx, x, y); return; }
    if (kind === K.stone) { this.blit(ctx, img("tiles/stone_" + (h % 2)), x, y); return; }

    // band rock base
    this.blit(ctx, img(`tiles/${band}_${h % 3}`), x, y);

    if (kind === K.lava) { this.drawLava(ctx, world, col, row, cam); return; }
    if (kind === K.ore) {
      const i = world.idx(col, row);
      const oi = world.oreIdx[i];
      const key = oi >= 0 ? ORES[oi].key : "ferron";
      const folder = GEM_KEYS.has(key) ? "gems" : "ore";
      this.blit(ctx, img(`${folder}/${key}`), x, y);
    } else if (kind === K.material) {
      const m = world.matl[i2(world, col, row)] === 1 ? "resonite" : "cryenite";
      this.blit(ctx, img(`materials/${m}`), x, y);
    }
    // gas is drawn as plain band rock (hidden) — no overlay

    // drill-damage crack overlay (persists on the tile)
    if (world.isMinable(col, row)) {
      const dmg = world.damage[world.idx(col, row)];
      if (dmg > 0) {
        const frac = dmg / world.maxHealthAt(col, row);
        const f = Math.min(3, Math.floor(frac * 4));
        this.blit(ctx, img("cracks/crack_" + f), x, y);
      }
    }
  }

  // carved tunnel: band-dirt lip + dark interior, joined orthogonally, separate diagonally
  private drawTunnel(ctx: CanvasRenderingContext2D, world: World, col: number, row: number, cam: Camera) {
    const { x, y } = this.worldToScreen(cam, col, row);
    const band = world.bandOf(row);
    const h = this.hash(col, row);
    // dirt backdrop (the lip is real band dirt showing through)
    this.blit(ctx, this.assets.img(`tiles/${band}_${h % 3}`), x, y);
    const open = (dc: number, dr: number) => !world.isSolid(col + dc, row + dr);
    const oL = open(-1, 0), oR = open(1, 0), oU = open(0, -1), oD = open(0, 1);
    const insL = oL ? 0 : LIP, insR = oR ? 0 : LIP, insU = oU ? 0 : LIP, insD = oD ? 0 : LIP;
    ctx.save();
    const path = this.insetPath(x, y, insL, insR, insU, insD);
    ctx.clip(path);
    const tf = this.assets.img("tiles/tunnel_fill");
    if (tf) ctx.drawImage(tf, x, y, TILE, TILE); else { ctx.fillStyle = PAL.tunnel; ctx.fillRect(x, y, TILE, TILE); }
    ctx.restore();
    // subtle inner shadow at the lip
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke(path);
  }

  private drawLava(ctx: CanvasRenderingContext2D, world: World, col: number, row: number, cam: Camera) {
    const { x, y } = this.worldToScreen(cam, col, row);
    const same = (dc: number, dr: number) => world.kindAt(col + dc, row + dr) === K.lava;
    const fL = same(-1, 0) ? 0 : LIP, fR = same(1, 0) ? 0 : LIP, fU = same(0, -1) ? 0 : LIP, fD = same(0, 1) ? 0 : LIP;
    const frame = Math.floor(this.lavaClock * 8 + (col + row)) % 4;
    ctx.save();
    const path = this.insetPath(x, y, fL, fR, fU, fD);
    ctx.clip(path);
    const img = this.assets.img("hazards/lava_" + frame);
    if (img) ctx.drawImage(img, x, y, TILE, TILE); else { ctx.fillStyle = PAL.lava; ctx.fillRect(x, y, TILE, TILE); }
    ctx.restore();
    // glow
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(x + TILE / 2, y + TILE / 2, 4, x + TILE / 2, y + TILE / 2, TILE * 0.7);
    g.addColorStop(0, "rgba(255,120,40,0.25)");
    g.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = g; ctx.fillRect(x - 10, y - 10, TILE + 20, TILE + 20);
    ctx.restore();
  }

  private drawCore(ctx: CanvasRenderingContext2D, x: number, y: number) {
    this.blit(ctx, this.assets.img("tiles/bedrock"), x, y);
    const pulse = 0.7 + 0.3 * Math.sin(this.lavaClock * 4);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(x + TILE / 2, y + TILE / 2, 4, x + TILE / 2, y + TILE / 2, TILE * 1.1);
    g.addColorStop(0, `rgba(255,120,40,${0.5 * pulse})`);
    g.addColorStop(1, "rgba(255,60,20,0)");
    ctx.fillStyle = g; ctx.fillRect(x - TILE, y - TILE, TILE * 3, TILE * 3);
    ctx.restore();
    this.blit(ctx, this.assets.img("materials/core"), x, y);
  }

  private insetPath(x: number, y: number, l: number, r: number, u: number, d: number): Path2D {
    const p = new Path2D();
    const x0 = x + l, x1 = x + TILE - r, y0 = y + u, y1 = y + TILE - d;
    // corner radii: round where both adjacent sides have a lip (exterior corner)
    const rad = LIP;
    const tl = l > 0 && u > 0 ? rad : 0;
    const tr = r > 0 && u > 0 ? rad : 0;
    const br = r > 0 && d > 0 ? rad : 0;
    const bl = l > 0 && d > 0 ? rad : 0;
    p.moveTo(x0 + tl, y0);
    p.lineTo(x1 - tr, y0);
    if (tr) p.arcTo(x1, y0, x1, y0 + tr, tr); else p.lineTo(x1, y0);
    p.lineTo(x1, y1 - br);
    if (br) p.arcTo(x1, y1, x1 - br, y1, br); else p.lineTo(x1, y1);
    p.lineTo(x0 + bl, y1);
    if (bl) p.arcTo(x0, y1, x0, y1 - bl, bl); else p.lineTo(x0, y1);
    p.lineTo(x0, y0 + tl);
    if (tl) p.arcTo(x0, y0, x0 + tl, y0, tl); else p.lineTo(x0, y0);
    p.closePath();
    return p;
  }

  private emitSeeps(ctx: CanvasRenderingContext2D, world: World, cam: Camera, c0: number, c1: number, r0: number, r1: number, dt: number, spawn: (n: string, x: number, y: number) => void) {
    // collect on-screen undrilled gas pockets
    const pockets: { col: number; row: number }[] = [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (world.kindAt(c, r) === K.gas) pockets.push({ col: c, row: r });
    if (pockets.length === 0) return;
    this.seepAcc += dt;
    if (this.seepAcc >= 0.5) {
      this.seepAcc = 0;
      const p = pockets[this.seepIndex % pockets.length];
      this.seepIndex++;
      spawn("gas_seep", (p.col + 0.5) * TILE, (p.row + 0.35) * TILE);
    }
  }

  private drawGroundCore(ctx: CanvasRenderingContext2D, sim: Sim, cam: Camera) {
    const g = sim.coreGround!;
    const x = g.col * TILE - cam.x + TILE / 2, y = g.row * TILE - cam.y + STATUS_H + TILE / 2;
    const img = this.assets.img("materials/core_sample");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const pulse = 0.5 + 0.5 * Math.abs(Math.sin(this.lavaClock * 6));
    const gr = ctx.createRadialGradient(x, y, 2, x, y, 40);
    gr.addColorStop(0, `rgba(255,74,42,${0.5 * pulse})`); gr.addColorStop(1, "rgba(255,74,42,0)");
    ctx.fillStyle = gr; ctx.fillRect(x - 40, y - 40, 80, 80);
    ctx.restore();
    if (img) ctx.drawImage(img, x - 14, y - 14, 28, 28);
  }

  private drawSurface(ctx: CanvasRenderingContext2D, game: Game, cam: Camera) {
    // ground strip
    const groundY = 1 * TILE - cam.y + STATUS_H;
    ctx.fillStyle = PAL.camp;
    ctx.fillRect(0, groundY, STAGE_W, 14);
    ctx.fillStyle = "#221d17";
    ctx.fillRect(0, groundY + 14, STAGE_W, 6);
    // cave mouth near center
    const cm = this.assets.img("surface/cave_mouth");
    if (cm) { const cx = CAVE_COL * TILE + TILE / 2 - cam.x; ctx.drawImage(cm, cx - 80, groundY - 100, 160, 120); }
    // buildings
    const near = game.buildingAt();
    for (const b of BUILDINGS_LAYOUT) {
      const id = b.id === "save-pad" ? "save_pad" : (b.id as string).replace(/-/g, "_");
      const img = this.assets.img("surface/" + id);
      const sx = b.x - cam.x, sy = groundY - b.h;
      if (img) ctx.drawImage(img, sx, sy, b.w, b.h);
      // activation highlight + label
      if (near === b.id) {
        ctx.strokeStyle = PAL.fuel; ctx.lineWidth = 2;
        ctx.strokeRect(sx - 2, sy - 2, b.w + 4, b.h + 4);
        ctx.fillStyle = PAL.text; ctx.font = `12px ${FONT}`;
        ctx.textAlign = "center";
        const label = (b.id as string).replace(/-/g, " ").toUpperCase();
        ctx.fillText("[E] " + label, sx + b.w / 2, sy - 8);
        ctx.textAlign = "left";
      }
    }
    // the assembling rocket on the pad
    const stage = game.rocketInstalled.length;
    const rk = this.assets.img("rocket/stage_" + stage);
    if (rk) {
      let ry = groundY - 210;
      if (game.launching && game.screen === "victory") {
        const t = 2.6 - game.launchTimer;
        ry -= t * t * 120; // accelerating lift-off
      }
      ctx.drawImage(rk, ROCKET_POS.x - cam.x - 48, ry, 96, 210);
    }
  }

  private drawMiner(ctx: CanvasRenderingContext2D, sim: Sim, cam: Camera, dt: number) {
    if (!sim.alive && this.anim.state !== "death") { /* still draw last pose during burst */ }
    let state = sim.state;
    // advance animation clock; reset frame on state change
    if (state !== this.anim.state) { this.anim.state = state; this.anim.t = 0; this.anim.frame = 0; }
    const fps = ({ idle: 4, walk: 12, "drill-down": 16, "drill-side": 16, jetpack: 16, fall: 8, hurt: 14, "fuel-out": 3 } as any)[state] || 8;
    this.anim.t += dt;
    const frames = this.assets.miner(state);
    if (frames.length) this.anim.frame = Math.floor(this.anim.t * fps) % frames.length;
    const img = frames[this.anim.frame];
    if (!img) return;
    const sx = sim.centerX - cam.x - 40;
    const sy = (sim.y + 60) - cam.y + STATUS_H - FOOT; // feet at box bottom
    ctx.save();
    // hurt flash tint
    if (sim.hurtTimer > 0 && Math.floor(sim.hurtTimer * 20) % 2 === 0) ctx.globalAlpha = 0.85;
    if (sim.facing === "west") {
      ctx.translate(sx + 40, 0); ctx.scale(-1, 1); ctx.drawImage(img, -40, sy, 80, 80);
    } else {
      ctx.drawImage(img, sx, sy, 80, 80);
    }
    ctx.restore();
    if (sim.hurtTimer > 0) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = sim.hurtTimer * 1.5;
      ctx.fillStyle = "rgba(255,90,80,0.5)"; ctx.fillRect(sx + 20, sy + 8, 40, 60); ctx.restore();
    }
  }

  private blit(ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, x: number, y: number) {
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, x, y, TILE, TILE);
  }
}

function i2(world: World, col: number, row: number) { return world.idx(col, row); }
