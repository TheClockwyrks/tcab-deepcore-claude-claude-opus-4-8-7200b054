// App bootstrap: canvas + uniform scaling, the fixed-timestep loop, input
// routing (keyboard + mouse, shared with the debug API), and dispatch of sim
// events to audio + particles. Installs window.__deepcore.
import { STAGE_W, STAGE_H, STATUS_H, TILE, PAL, FONT } from "./config";
import { Assets } from "./assets";
import { Audio } from "./audio";
import { Particles } from "./particles";
import { Game, Screen } from "./state";
import { Camera } from "./camera";
import { Renderer } from "./render";
import { UI, Hit, Transient } from "./ui";
import { installDebug } from "./debug";

const HELD_LEFT = new Set(["KeyA", "ArrowLeft"]);
const HELD_RIGHT = new Set(["KeyD", "ArrowRight"]);
const HELD_DOWN = new Set(["KeyS", "ArrowDown"]);
const HELD_THRUST = new Set(["KeyW", "ArrowUp", "Space"]);

export class App {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  assets = new Assets();
  audio = new Audio(this.assets);
  particles = new Particles(this.assets);
  game = new Game();
  ui = new UI(this.assets);
  renderer = new Renderer(this.assets);
  camera: Camera | null = null;
  hit = new Hit();
  transient: Transient = { note: null, tip: null };
  keys = new Set<string>();
  debugOverlay = false;
  private acc = 0;
  private last = 0;
  private debrisAcc = 0;
  private lavaSoundAcc = 0;
  private cameraWorldRows = -1;
  private pendingTip: { hazard: string; delay: number } | null = null;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = STAGE_W; this.canvas.height = STAGE_H;
    document.getElementById("app")!.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.game.onEvent = (e) => this.handleEvent(e);
    this.game.onScreenChange = (s) => this.onScreenChange(s);
    this.bindInput();
  }

  async start() {
    await this.assets.load();
    installDebug(this);
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- scaling ----------
  resize() {
    const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    this.canvas.style.width = STAGE_W * scale + "px";
    this.canvas.style.height = STAGE_H * scale + "px";
  }
  private toStage(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * STAGE_W, y: ((clientY - r.top) / r.height) * STAGE_H };
  }

  // ---------- input ----------
  bindInput() {
    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (e.repeat) { this.syncIntents(); return; }
      this.keys.add(e.code);
      this.handleKeyDown(e.code);
      this.syncIntents();
    });
    window.addEventListener("keyup", (e) => { this.keys.delete(e.code); this.syncIntents(); });
    this.canvas.addEventListener("mousemove", (e) => { const p = this.toStage(e.clientX, e.clientY); this.ui.mouseX = p.x; this.ui.mouseY = p.y; });
    this.canvas.addEventListener("mousedown", (e) => {
      const p = this.toStage(e.clientX, e.clientY);
      this.ui.mouseX = p.x; this.ui.mouseY = p.y;
      this.audio.ensure().then(() => this.audio.startMusic());
      this.audio.resume();
      this.hit.test(p.x, p.y);
    });
  }

  syncIntents() {
    const has = (set: Set<string>) => [...set].some((k) => this.keys.has(k));
    this.game.input.left = has(HELD_LEFT);
    this.game.input.right = has(HELD_RIGHT);
    this.game.input.down = has(HELD_DOWN);
    this.game.input.thrust = has(HELD_THRUST);
  }

  // one-shot key actions (also used by the debug press())
  handleKeyDown(code: string) {
    const g = this.game;
    // audio unlock on first key
    this.audio.ensure().then(() => this.audio.startMusic());
    this.audio.resume();
    if (code === "Backquote") { this.debugOverlay = !this.debugOverlay; return; }
    if (code === "KeyM") { g.muted = !g.muted; this.audio.setMuted(g.muted); return; }

    const menuScreens: Screen[] = ["title", "mode-select", "size-select", "victory", "game-over", "paused"];
    if (menuScreens.includes(g.screen)) {
      const m = this.ui.buildMenu(g);
      if (code === "ArrowUp" || code === "KeyW") this.ui.selection = (this.ui.selection - 1 + m.items.length) % m.items.length;
      else if (code === "ArrowDown" || code === "KeyS") this.ui.selection = (this.ui.selection + 1) % m.items.length;
      else if (code === "Enter" || code === "Space") m.items[this.ui.selection]?.cb();
      else if (code === "Escape") { if (m.back) m.back(); else if (g.screen === "paused") g.setScreen("in-mine"); }
      return;
    }
    if (g.screen === "how-to-play") { if (code === "Escape" || code === "Enter") g.setScreen("title"); return; }

    if (g.screen === "in-mine") {
      // dismiss hazard tip
      if (this.transient.tip && this.transient.tip.show && (code === "Space" || code === "Escape")) { this.transient.tip = null; return; }
      if (code === "Escape") { if (g.panel) g.closePanel(); else g.setScreen("paused"); return; }
      if (code === "KeyI") { g.panel = g.panel === "inventory" ? null : "inventory"; return; }
      if (g.panel) return; // panels are mouse-driven while open
      if (code === "Enter" || code === "KeyE") { const b = g.buildingAt(); if (b) g.activateBuilding(b); return; }
      if (code === "KeyJ") { g.sim?.jettison(); return; }
      if (code.startsWith("Digit")) {
        const n = parseInt(code.slice(5));
        const ids = ["dynamite", "plastic-explosives", "quantum-teleporter", "matter-transmitter", "nanobots", "emergency-fuel"];
        if (n >= 1 && n <= 6) g.sim?.useItem(ids[n - 1]);
        return;
      }
    }
  }

  // ---------- screen changes ----------
  onScreenChange(s: Screen) {
    this.ui.selection = 0;
    if (s !== "in-mine") { this.transient.tip = null; this.transient.note = null; this.pendingTip = null; }
    if (s === "in-mine" && this.game.sim && this.game.world) {
      if (this.cameraWorldRows !== this.game.world.rows || !this.camera) {
        this.camera = new Camera(this.game.world.rows);
        this.cameraWorldRows = this.game.world.rows;
      }
      this.camera!.snapTo(this.game.sim);
    }
    if (s !== "in-mine") { this.audio.stopLoop("drill"); this.audio.stopLoop("thrust"); this.audio.stopLoop("fuel"); this.particles.stopLoop("jet"); }
  }

  // ---------- event dispatch ----------
  handleEvent(e: any) {
    const P = this.particles, A = this.audio;
    switch (e.type) {
      case "orePickup": A.play("audio/pickup", 0.6); P.spawn("ore_sparkle", e.x, e.y); break;
      case "materialPickup": A.play("audio/material", 0.7); P.spawn("material_shimmer", e.x, e.y); break;
      case "gasExplosion": A.play("audio/explosion", 0.8); P.spawn("gas_explosion", e.x, e.y); this.renderer.addShake(16); break;
      case "blast": A.play("audio/explosion", 0.7); P.spawn("gas_explosion", e.x, e.y); this.renderer.addShake(12); break;
      case "lavaBurn": A.play("audio/lava", 0.6); P.spawn("lava_embers", e.x, e.y); break;
      case "lavaTouch": if ((this.lavaSoundAcc -= 0) <= 0) { /* throttled below */ } P.spawn("lava_embers", e.x, e.y); break;
      case "impact": A.play("audio/impact", 0.7); P.spawn("impact_dust", e.x, e.y); this.renderer.addShake(Math.min(18, (e.amount - 700) * 0.02)); break;
      case "coreExtract": A.play("audio/material", 0.8); P.spawn("core_extraction", e.x, e.y); this.renderer.addShake(8); this.audio.resetCoreBeat(); break;
      case "coreDetonation": A.play("audio/core_detonation", 0.9); P.spawn("core_detonation", e.x, e.y); this.renderer.addShake(30); break;
      case "death": A.play("audio/death", 0.8); P.spawn("death_burst", e.x, e.y); this.renderer.addShake(14); break;
      case "confirm": A.play("audio/confirm", 0.6); break;
      case "launch": A.play("audio/launch", 0.9); break;
      case "teleport": A.play("audio/confirm", 0.5); break;
      case "jettison": this.note("Core Sample jettisoned"); break;
      case "cargoFull": this.note("Cargo full!"); break;
      case "save-ok": this.note("Expedition saved."); break;
      case "save-blocked": this.note("Cannot save — Core Sample is unstable."); break;
      case "save-fail": this.note("Save failed (storage unavailable)."); break;
      case "note": this.note(e.hazard === "full-hull" ? "Hull already full." : e.hazard === "full-fuel" ? "Fuel already full." : ""); break;
      case "hazardTip": this.pendingTip = { hazard: e.hazard, delay: 0.9 }; break;
    }
  }
  note(text: string) { if (text) this.transient.note = { text, t: 3 }; }

  // ---------- loop ----------
  frame(t: number) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.update(dt);
    this.render(dt);
    requestAnimationFrame((tt) => this.frame(tt));
  }

  update(dt: number) {
    const g = this.game;
    // fixed-timestep sim advance
    if (g.autoStep && g.screen === "in-mine") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 6) { this.acc -= 1 / 60; g.advanceTick(); steps++; }
    } else if (g.autoStep && g.screen === "victory" && g.launching) {
      g.advanceTick();
    } else {
      this.acc = 0;
    }

    // pending hazard tip beat
    if (this.pendingTip) {
      this.pendingTip.delay -= dt;
      if (this.pendingTip.delay <= 0) { this.transient.tip = { hazard: this.pendingTip.hazard, age: 0, show: true }; this.pendingTip = null; }
    }
    if (this.transient.tip) { this.transient.tip.age += dt; if (this.transient.tip.age > 7) this.transient.tip = null; }
    if (this.transient.note) { this.transient.note.t -= dt; if (this.transient.note.t <= 0) this.transient.note = null; }

    // camera + audio/particle continuous cues
    if (g.screen === "in-mine" && g.sim && this.camera) {
      const frozen = g.panel !== null;
      if (!frozen) this.camera.update(dt, g.sim);
      this.updateContinuous(dt);
    }
    this.particles.update(dt);
    // keep audio mute in sync with the toggle (button or key)
    if (this.audio.muted !== g.muted) this.audio.setMuted(g.muted);
    // lava sound throttle
    this.lavaSoundAcc -= dt;
  }

  updateContinuous(dt: number) {
    const g = this.game, s = g.sim!;
    const drilling = s.state === "drill-down" || s.state === "drill-side";
    const thrusting = s.state === "jetpack";
    // drill loop + debris
    if (drilling && !g.panel) { this.audio.startLoop("drill", "audio/drill_loop", 0.32); } else this.audio.stopLoop("drill");
    if (thrusting && !g.panel) { this.audio.startLoop("thrust", "audio/thrust_loop", 0.3); } else this.audio.stopLoop("thrust");
    // drill debris tinted to band
    if (drilling && !g.panel) {
      this.debrisAcc += dt;
      if (this.debrisAcc > 0.09 && s.activeDrill) {
        this.debrisAcc = 0;
        const band = g.world!.bandOf(s.activeDrill.row);
        const bx = (s.activeDrill.col + 0.5) * TILE, by = (s.activeDrill.row + 0.5) * TILE;
        this.particles.spawn("debris_" + band, bx, by);
      }
    }
    // jetpack exhaust
    if (thrusting && !g.panel) {
      this.particles.ensureLoop("jet", "jetpack_exhaust", () => ({ x: s.centerX + (s.facing === "east" ? -8 : 8), y: s.y + 44 }), 0.15);
    } else this.particles.stopLoop("jet");
    // low-fuel alarm
    if (s.fuel / s.maxFuel < 0.2 && !g.panel) this.audio.startLoop("fuel", "audio/alarm_fuel", 0.3); else this.audio.stopLoop("fuel");
    // core timer beat
    if (s.coreTimer !== null) this.audio.coreBeat(dt, s.coreTimer);
  }

  // ---------- render ----------
  render(dt: number) {
    const ctx = this.ctx, g = this.game;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PAL.void; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.hit.clear();

    if (g.screen === "in-mine" || g.screen === "paused" || (g.screen === "victory" && g.launching) || g.screen === "game-over") {
      if (g.sim && this.camera) {
        this.renderer.drawMine(ctx, g, this.camera, (g.screen === "in-mine" && !g.panel) ? dt : 0, (n, x, y) => this.particles.spawn(n, x, y));
        this.particles.draw(ctx, this.camera);
        this.ui.drawHud(ctx, g, this.hit, this.transient, dt);
      }
    }

    if (g.panel && g.screen === "in-mine") this.ui.drawPanel(ctx, g, this.hit);

    if (g.screen === "title" || g.screen === "mode-select" || g.screen === "size-select" || g.screen === "paused" || g.screen === "victory" || g.screen === "game-over") {
      this.ui.drawMenu(ctx, g, this.hit);
    }
    if (g.screen === "how-to-play") this.ui.drawMenu(ctx, g, this.hit);

    if (this.debugOverlay && g.sim) this.drawDebugOverlay(ctx);
  }

  drawDebugOverlay(ctx: CanvasRenderingContext2D) {
    const snap = (window as any).__deepcore.snapshot();
    const lines = [
      `screen=${snap.screen} panel=${snap.panel} auto=${snap.autoStep}`,
      `mode=${snap.mode} size=${snap.worldSize} simT=${snap.simTime.toFixed(2)}`,
      `pos=(${snap.miner.x.toFixed(0)},${snap.miner.y.toFixed(0)}) v=(${snap.miner.vx.toFixed(0)},${snap.miner.vy.toFixed(0)}) cell=(${snap.miner.col},${snap.miner.row})`,
      `state=${snap.miner.state} facing=${snap.miner.facing} grounded=${snap.miner.grounded}`,
      `fuel=${snap.miner.fuel.toFixed(1)}/${snap.miner.maxFuel} hull=${snap.miner.hull.toFixed(1)}/${snap.miner.maxHull}`,
      `depth=${snap.depthMeters}m deepest=${snap.deepestDepthMeters}m credits=${snap.credits} (earned ${snap.creditsEarned})`,
      `cargo=${snap.cargo.slotsUsed}/${snap.cargo.slotCap} load=${snap.cargo.loadKg}kg lift=${snap.cargo.liftLimitKg} overload=${snap.miner.overloaded}`,
      `drill=${snap.miner.drilling ? snap.miner.drilling.dir + " " + (snap.miner.drilling.progress * 100).toFixed(0) + "%" : "-"}`,
      `satchel R:${snap.satchel.resonite} C:${snap.satchel.cryenite} core:${snap.satchel.coreSample} coreTimer=${snap.coreTimer ?? "-"}`,
      `tiers ${Object.entries(snap.tiers).map(([k, v]) => k[0] + v).join(" ")}`,
      `scanner=${snap.scanner.locked ? snap.scanner.target + " " + (snap.scanner.distanceTiles?.toFixed(1)) + "t" : "-"}`,
    ];
    ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.fillRect(8, STATUS_H + 8, 470, lines.length * 16 + 12);
    ctx.strokeStyle = PAL.gas; ctx.lineWidth = 1; ctx.strokeRect(8.5, STATUS_H + 8.5, 470, lines.length * 16 + 12);
    ctx.font = `12px ${FONT}`; ctx.textAlign = "left"; ctx.fillStyle = PAL.gas;
    lines.forEach((l, i) => ctx.fillText(l, 16, STATUS_H + 26 + i * 16));
  }
}

const app = new App();
app.start();
(window as any).__deepcoreApp = app;
