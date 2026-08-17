// All code-drawn chrome: the HUD status bar, over-world cues (scanner, core
// countdown, hazard tip, notes), every menu/state screen, and the building +
// inventory panels. Palette/type per specs/overview.md. Mouse hit-testing via
// the Hit collector; keyboard menu nav via selection index.
import {
  STAGE_W, STAGE_H, STATUS_H, VIEW_H, PAL, FONT, TILE, TRACKS, Track, MAX_TIER, UPGRADE_PRICES,
  SCANNER_PRICES, FUEL_MAX, HULL_MAX, CARGO_CAP, JET_LIFT_KG, JET_EMPTY_CLIMB, DRILL_DAMAGE,
  RADIATOR_EFF, SCANNER_RANGE, ITEMS, ITEM_BY_ID, ROCKET, ORE_BY_KEY, ORES, GEM_KEYS, CORE_ROW,
  FUEL_BUY_INCREMENT, REPAIR_BUY_INCREMENT, LOW_FUEL_FRAC, LOW_HULL_FRAC,
} from "./config";
import { Game } from "./state";
import { Assets } from "./assets";

export interface Region { id: string; x: number; y: number; w: number; h: number; cb: () => void; }
export class Hit {
  regions: Region[] = [];
  add(id: string, x: number, y: number, w: number, h: number, cb: () => void) { this.regions.push({ id, x, y, w, h, cb }); }
  test(mx: number, my: number): boolean {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) { r.cb(); return true; }
    }
    return false;
  }
  clear() { this.regions = []; }
}

export interface Transient { note: { text: string; t: number } | null; tip: { hazard: string; age: number; show: boolean } | null; }

export class UI {
  selection = 0;
  menuItems: { label: string; enabled: boolean; cb: () => void }[] = [];
  mouseX = 0; mouseY = 0;

  constructor(private assets: Assets) {}

  // ---------- primitives ----------
  private text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", weight = "") {
    ctx.font = `${weight} ${size}px ${FONT}`.trim();
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
    ctx.fillText(s, x, y);
  }
  private box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill = PAL.panel, border = "#2a333d") {
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = border; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
  private button(hit: Hit, ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number, label: string, enabled: boolean, cb: () => void, accent = PAL.fuel) {
    const hover = enabled && this.mouseX >= x && this.mouseX <= x + w && this.mouseY >= y && this.mouseY <= y + h;
    ctx.fillStyle = enabled ? (hover ? "#26313d" : "#1b2530") : "#12171d";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = enabled ? accent : "#2a333d"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    this.text(ctx, label, x + w / 2, y + h / 2 + 5, 15, enabled ? PAL.text : PAL.text3, "center");
    if (enabled) hit.add(id, x, y, w, h, cb);
  }

  // ---------- HUD status bar ----------
  drawHud(ctx: CanvasRenderingContext2D, game: Game, hit: Hit, tr: Transient, dt: number) {
    const sim = game.sim!;
    // bar background
    ctx.fillStyle = "#0e141a"; ctx.fillRect(0, 0, STAGE_W, STATUS_H);
    ctx.strokeStyle = "#2a333d"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, STATUS_H - 1); ctx.lineTo(STAGE_W, STATUS_H - 1); ctx.stroke();

    const gauge = (x: number, icon: string, cur: number, max: number, color: string, low: boolean, extra?: string) => {
      const img = this.assets.img("icons/" + icon);
      if (img) ctx.drawImage(img, x, 8, 20, 20);
      const bx = x + 26, by = 12, bw = 96, bh = 12;
      ctx.fillStyle = "#05080b"; ctx.fillRect(bx, by, bw, bh);
      const frac = max > 0 ? Math.max(0, Math.min(1, cur / max)) : 0;
      ctx.fillStyle = low ? PAL.alert : color; ctx.fillRect(bx, by, bw * frac, bh);
      ctx.strokeStyle = "#2a333d"; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      this.text(ctx, extra ?? `${Math.round(cur)}/${Math.round(max)}`, bx, by + bh + 12, 11, low ? PAL.alert : PAL.text2);
      return x;
    };

    gauge(12, "fuel", sim.fuel, sim.maxFuel, PAL.fuel, sim.fuel / sim.maxFuel < LOW_FUEL_FRAC);
    gauge(158, "hull", sim.hull, sim.maxHull, PAL.hull, sim.hull / sim.maxHull < LOW_HULL_FRAC);
    // cargo
    const cargoFull = sim.slotsUsed >= sim.slotCap;
    const cx = 304;
    const cimg = this.assets.img("icons/cargo"); if (cimg) ctx.drawImage(cimg, cx, 8, 20, 20);
    this.text(ctx, `${sim.slotsUsed}/${sim.slotCap}`, cx + 26, 20, 13, cargoFull ? PAL.alert : PAL.text);
    this.text(ctx, sim.overloaded ? "OVERLOAD" : `${Math.round(sim.loadKg)}kg`, cx + 26, 36, 11, sim.overloaded ? PAL.alert : PAL.text2);
    if (sim.overloaded && Math.floor(sim.simTime * 3) % 2 === 0) { ctx.fillStyle = PAL.alert; ctx.fillRect(cx + 26, 40, 90, 2); }
    // credits
    const crx = 420;
    const crimg = this.assets.img("icons/credits"); if (crimg) ctx.drawImage(crimg, crx, 8, 20, 20);
    this.text(ctx, `${game.credits}`, crx + 26, 26, 16, PAL.credits, "left", "bold");
    this.text(ctx, "CREDITS", crx + 26, 40, 9, PAL.text3);
    // depth
    const dx = 560;
    const dimg = this.assets.img("icons/depth"); if (dimg) ctx.drawImage(dimg, dx, 8, 20, 20);
    this.text(ctx, `${sim.depthMeters} m`, dx + 26, 26, 16, PAL.text, "left", "bold");
    this.text(ctx, "DEPTH", dx + 26, 40, 9, PAL.text3);
    // materials satchel
    const mx = 690;
    this.text(ctx, "SATCHEL", mx, 14, 9, PAL.text3);
    const drawMat = (key: string, held: boolean, i: number) => {
      const img = this.assets.img("icons/" + key);
      const ix = mx + i * 26;
      ctx.globalAlpha = held ? 1 : 0.22;
      if (img) ctx.drawImage(img, ix, 20, 20, 20);
      ctx.globalAlpha = 1;
    };
    drawMat("resonite", sim.satchel.resonite > 0, 0);
    drawMat("cryenite", sim.satchel.cryenite > 0, 1);
    if (sim.satchel.coreSample) { ctx.fillStyle = PAL.coreSample; ctx.beginPath(); ctx.arc(mx + 52 + 8, 30, 8, 0, 7); ctx.fill(); }

    // right-side buttons: bag / pause / mute
    const bw = 34, by = 11, bh = 34;
    const btn = (id: string, x: number, glyph: string, active = false) => {
      const hover = this.mouseX >= x && this.mouseX <= x + bw && this.mouseY >= by && this.mouseY <= by + bh;
      ctx.fillStyle = hover ? "#26313d" : "#1b2530"; ctx.fillRect(x, by, bw, bh);
      ctx.strokeStyle = active ? PAL.alert : "#2a333d"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, by + 1, bw - 2, bh - 2);
      this.text(ctx, glyph, x + bw / 2, by + 23, 16, PAL.text, "center");
    };
    const x1 = STAGE_W - 3 * (bw + 6);
    btn("bag", x1, "▤"); hit.add("bag", x1, by, bw, bh, () => game.panel = game.panel === "inventory" ? null : "inventory");
    btn("pause", x1 + bw + 6, "II"); hit.add("pause", x1 + bw + 6, by, bw, bh, () => { if (game.screen === "in-mine") game.setScreen("paused"); });
    btn("mute", x1 + 2 * (bw + 6), game.muted ? "🔇" : "♪", game.muted); hit.add("mute", x1 + 2 * (bw + 6), by, bw, bh, () => { game.muted = !game.muted; });

    // ---- over-world cues ----
    this.drawScanner(ctx, game);
    this.drawCoreTimer(ctx, sim);
    if (tr.note && tr.note.t > 0) {
      const a = Math.min(1, tr.note.t);
      ctx.globalAlpha = a;
      this.box(ctx, STAGE_W / 2 - 150, STATUS_H + 14, 300, 30, "#141a20");
      this.text(ctx, tr.note.text, STAGE_W / 2, STATUS_H + 34, 14, PAL.text, "center");
      ctx.globalAlpha = 1;
    }
    if (tr.tip && tr.tip.show) this.drawHazardTip(ctx, tr.tip, hit, () => { tr.tip = null; });
  }

  private drawScanner(ctx: CanvasRenderingContext2D, game: Game) {
    const s = game.sim!.scanner();
    if (!s.locked) return;
    const col = s.target === "resonite" ? PAL.resonite : PAL.cryenite;
    const cx = STAGE_W / 2, cy = STATUS_H + 60;
    ctx.save();
    ctx.translate(cx, cy);
    const ang = Math.atan2(s.dirY, s.dirX);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(6, -9); ctx.lineTo(10, 0); ctx.lineTo(6, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
    this.text(ctx, `${s.target!.toUpperCase()}  ${Math.round((s.distanceTiles || 0) * TILE / 10) / 10 * 10 | 0}m`, cx, cy + 30, 12, col, "center");
  }

  private drawCoreTimer(ctx: CanvasRenderingContext2D, sim: any) {
    const t = sim.coreTimer ?? (sim.coreGround ? sim.coreGround.timer : null);
    if (t === null) return;
    const carried = sim.coreTimer !== null;
    const cx = STAGE_W / 2, y = STATUS_H + (carried ? 100 : 130);
    const flash = t < 10 && Math.floor(t * 4) % 2 === 0;
    this.box(ctx, cx - 130, y, 260, carried ? 54 : 40, flash ? "#3a1512" : "#141a20", PAL.coreSample);
    this.text(ctx, "⚠ CORE SAMPLE UNSTABLE", cx, y + 18, 13, PAL.coreSample, "center", "bold");
    this.text(ctx, `${t.toFixed(1)}s`, cx, y + 40, 20, flash ? PAL.alert : PAL.text, "center", "bold");
    if (carried) this.text(ctx, "[J] JETTISON to flee the blast", cx, y + 52, 10, PAL.text2, "center");
  }

  private drawHazardTip(ctx: CanvasRenderingContext2D, tip: { hazard: string; age: number }, hit: Hit, dismiss: () => void) {
    const fade = tip.age < 0.5 ? tip.age / 0.5 : tip.age > 6 ? Math.max(0, (7 - tip.age)) : 1;
    ctx.globalAlpha = Math.min(1, fade);
    const w = 520, h = 78, x = STAGE_W / 2 - w / 2, y = STAGE_H - 130;
    this.box(ctx, x, y, w, h, "#181f26", PAL.alert);
    const title = tip.hazard === "gas" ? "GAS POCKET!" : "LAVA BURN!";
    const body = tip.hazard === "gas"
      ? "Gas hides as ordinary rock — watch for the faint green seep. Buy HULL to survive the blast."
      : "Lava burns on contact and burns worse if drilled through. Route around it; a RADIATOR softens the burn.";
    this.text(ctx, title, x + 16, y + 24, 15, PAL.alert, "left", "bold");
    this.wrap(ctx, body, x + 16, y + 44, w - 32, 15, PAL.text);
    this.text(ctx, "[click / Space to dismiss]", x + w - 16, y + h - 8, 10, PAL.text3, "right");
    ctx.globalAlpha = 1;
    hit.add("tip", x, y, w, h, dismiss);
  }

  private wrap(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number, color: string) {
    ctx.font = `${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = "left";
    const words = s.split(" "); let line = "", yy = y;
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW) { ctx.fillText(line, x, yy); line = w; yy += size + 3; }
      else line = test;
    }
    if (line) ctx.fillText(line, x, yy);
  }

  // ---------- dim overlay behind panels ----------
  private dim(ctx: CanvasRenderingContext2D, a = 0.55) { ctx.fillStyle = `rgba(5,7,10,${a})`; ctx.fillRect(0, 0, STAGE_W, STAGE_H); }

  // ---------- menus (title / mode / size / howto / victory / gameover / paused) ----------
  buildMenu(game: Game): { title: string; sub?: string; items: { label: string; enabled: boolean; cb: () => void }[]; back?: () => void } {
    switch (game.screen) {
      case "title": {
        const items: any[] = [];
        if (game.hasSave) items.push({ label: "CONTINUE", enabled: true, cb: () => game.loadSave() });
        items.push({ label: "NEW EXPEDITION", enabled: true, cb: () => game.setScreen("mode-select") });
        items.push({ label: "HOW TO PLAY", enabled: true, cb: () => game.setScreen("how-to-play") });
        return { title: "DEEPCORE", sub: "dig down · get rich · fly home", items };
      }
      case "mode-select":
        return {
          title: "SELECT MODE", items: [
            { label: "STANDARD — a death lets you restore your last save and keep going", enabled: true, cb: () => { game.mode = "standard"; game.setScreen("size-select"); } },
            { label: "HARDCORE — a death deletes your save and ends the expedition", enabled: true, cb: () => { game.mode = "hardcore"; game.setScreen("size-select"); } },
          ], back: () => game.setScreen("title"),
        };
      case "size-select":
        return {
          title: "SELECT WORLD SIZE", sub: "size scales only how deep the mine goes", items: [
            { label: `QUICK — Core at ~${CORE_ROW.quick * 5} m (a short expedition)`, enabled: true, cb: () => game.startExpedition(game.mode, "quick") },
            { label: `STANDARD — Core at ${CORE_ROW.standard * 5} m (the reference mine)`, enabled: true, cb: () => game.startExpedition(game.mode, "standard") },
            { label: `MARATHON — Core at ~${CORE_ROW.marathon * 5} m (a long haul)`, enabled: true, cb: () => game.startExpedition(game.mode, "marathon") },
          ], back: () => game.setScreen("mode-select"),
        };
      case "paused":
        return {
          title: "PAUSED", items: [
            { label: "RESUME", enabled: true, cb: () => game.setScreen("in-mine") },
            { label: "RESTART", enabled: true, cb: () => game.startExpedition(game.mode, game.worldSize, (game.seed + 1) >>> 0) },
            { label: "QUIT TO MENU", enabled: true, cb: () => { game.reset(); game.setScreen("title"); } },
          ],
        };
      case "victory": {
        const s = game.summary!;
        return {
          title: "ESCAPE!", sub: "You lifted off Vhera Deep.", items: [
            { label: "PLAY AGAIN", enabled: true, cb: () => game.startExpedition(game.mode, game.worldSize, (game.seed + 1) >>> 0) },
            { label: "MENU", enabled: true, cb: () => { game.reset(); game.setScreen("title"); } },
          ],
        };
      }
      case "game-over": {
        const items: any[] = [];
        if (game.mode === "standard" && game.hasSave) {
          items.push({ label: "CONTINUE FROM SAVE", enabled: true, cb: () => game.loadSave() });
          items.push({ label: "MENU", enabled: true, cb: () => { game.reset(); game.setScreen("title"); } });
        } else {
          items.push({ label: "PLAY AGAIN", enabled: true, cb: () => game.startExpedition(game.mode, game.worldSize, (game.seed + 1) >>> 0) });
          items.push({ label: "MENU", enabled: true, cb: () => { game.reset(); game.setScreen("title"); } });
        }
        return { title: "GAME OVER", items };
      }
      default: return { title: "", items: [] };
    }
  }

  drawMenu(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    if (game.screen === "paused" || game.screen === "victory" || game.screen === "game-over") this.dim(ctx, game.screen === "paused" ? 0.55 : 0.72);
    else { ctx.fillStyle = PAL.void; ctx.fillRect(0, 0, STAGE_W, STAGE_H); this.drawTitleBackdrop(ctx); }

    const m = this.buildMenu(game);
    this.menuItems = m.items;
    const isTitle = game.screen === "title";
    const titleY = isTitle ? 200 : 150;
    this.text(ctx, m.title, STAGE_W / 2, titleY, isTitle ? 84 : 48, isTitle ? PAL.fuel : PAL.text, "center", "bold");
    if (isTitle) { ctx.save(); ctx.globalAlpha = 0.3; this.text(ctx, m.title, STAGE_W / 2 + 3, titleY + 3, 84, PAL.coreGlow, "center", "bold"); ctx.restore(); this.text(ctx, m.title, STAGE_W / 2, titleY, 84, PAL.fuel, "center", "bold"); }
    if (m.sub) this.text(ctx, m.sub, STAGE_W / 2, titleY + 34, 16, PAL.text2, "center");

    // summary for victory/gameover
    if ((game.screen === "victory" || game.screen === "game-over") && game.summary) {
      this.drawSummary(ctx, game);
    }

    const startY = (game.screen === "victory" || game.screen === "game-over") ? 470 : 320;
    const rowH = 54;
    m.items.forEach((it, i) => {
      const w = Math.min(760, 360 + it.label.length * 4);
      const x = STAGE_W / 2 - w / 2, y = startY + i * rowH;
      const hover = this.mouseX >= x && this.mouseX <= x + w && this.mouseY >= y && this.mouseY <= y + 42;
      if (hover) this.selection = i;
      const sel = this.selection === i;
      ctx.fillStyle = sel ? "#1f2a35" : "#141a20";
      ctx.fillRect(x, y, w, 42);
      ctx.strokeStyle = sel ? PAL.fuel : "#2a333d"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, 40);
      this.text(ctx, it.label, x + 20, y + 27, 16, it.enabled ? PAL.text : PAL.text3, "left");
      if (sel) this.text(ctx, "▶", x - 4, y + 27, 16, PAL.fuel, "right");
      hit.add("menu" + i, x, y, w, 42, () => it.cb());
    });

    if (m.back) {
      const x = STAGE_W / 2 - 80, y = startY + m.items.length * rowH + 20;
      this.button(hit, ctx, "back", x, y, 160, 38, "BACK", true, () => m.back!());
    }

    if (game.screen === "how-to-play") this.drawHowTo(ctx, game, hit);
  }

  private drawSummary(ctx: CanvasRenderingContext2D, game: Game) {
    const s = game.summary!;
    const lines = [
      `Deepest depth: ${s.deepestDepthMeters} m`,
      `Credits earned: ${s.creditsEarned}`,
      `Time: ${Math.floor(s.elapsedSeconds / 60)}m ${Math.floor(s.elapsedSeconds % 60)}s`,
      `Mode: ${s.mode}`,
      `Rocket components: ${s.componentsInstalled}/5`,
    ];
    if (s.deathCause) lines.push(`Cause: ${({ "fuel-out": "stranded — out of fuel", "hull-destroyed": "hull destroyed", "core-detonation": "core sample detonation" } as any)[s.deathCause]}`);
    const y0 = 250;
    lines.forEach((l, i) => this.text(ctx, l, STAGE_W / 2, y0 + i * 26, 17, PAL.text2, "center"));
  }

  private drawTitleBackdrop(ctx: CanvasRenderingContext2D) {
    // a dim slice of mine strata behind the menu
    const bands = ["#241a12", "#23262c", "#171a20", "#2a110f"];
    for (let i = 0; i < 4; i++) { ctx.fillStyle = bands[i]; ctx.fillRect(0, STAGE_H * 0.55 + i * 60, STAGE_W, 60); }
    ctx.fillStyle = "rgba(255,106,42,0.1)"; ctx.fillRect(0, STAGE_H - 40, STAGE_W, 40);
    ctx.fillStyle = "rgba(5,7,10,0.5)"; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }

  drawHowTo(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    ctx.fillStyle = PAL.void; ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.text(ctx, "HOW TO PLAY", STAGE_W / 2, 90, 42, PAL.fuel, "center", "bold");
    const col1 = 140, col2 = 680; let y = 150;
    const para = (x: number, yy: number, head: string, body: string[]) => {
      this.text(ctx, head, x, yy, 18, PAL.hull, "left", "bold");
      body.forEach((b, i) => this.wrap(ctx, b, x, yy + 26 + i * 42, 480, 15, PAL.text2));
      return yy;
    };
    para(col1, y, "THE GOAL", ["Build the five-part escape rocket at the Launch Pad and launch. Two parts need Credits, two need exotic materials mined deep, and the last needs the unstable Core Sample from the bottom."]);
    para(col1, y + 120, "THE LOOP", ["Dig DOWN, LEFT, or RIGHT — never up. Fill your cargo with ore, jetpack back up, sell at the Ore Market, then buy fuel/repairs and upgrades. Go a little deeper each trip."]);
    para(col1, y + 260, "FUEL & THE CLIMB", ["Falling is free; climbing burns jetpack fuel. A heavy haul climbs slower and burns far more. Run dry underground and you're stranded — a death."]);
    para(col1, y + 400, "CARGO & WEIGHT", ["Cargo is limited by slots; weight decides if the jetpack can lift it. OVERLOAD? Open the bag (I) and drop ore to fly out."]);
    para(col2, y, "HAZARDS", ["GAS hides as rock — watch for the faint seep; only hull survives the blast. LAVA burns on contact; route around it or buy a radiator. Long falls hurt."]);
    para(col2, y + 130, "MATERIALS & SCANNER", ["Resonite (rockbed) and Cryenite (deepstone) are buried at random spots. Buy the Scanner; it points to the nearest one you still need."]);
    para(col2, y + 250, "THE CORE RUN", ["Drill to the bottom, take the Core Sample, and race its 90-second timer back to the pad. Jettison (J) to flee if it will blow."]);
    para(col2, y + 370, "MODES", ["STANDARD: a death restores your last save (use the Save Pad!). HARDCORE: a death deletes the save and ends the run."]);
    para(col2, y + 470, "CONTROLS", ["Move/drill: WASD or arrows · Thrust: W/Up/Space · Activate: E/Enter · Bag: I · Items: 1-6 · Jettison: J · Pause: Esc · Mute: M · Debug: `"]);
    this.button(hit, ctx, "howtoback", STAGE_W / 2 - 80, STAGE_H - 60, 160, 40, "BACK", true, () => game.setScreen("title"));
  }

  // ---------- building & inventory panels ----------
  drawPanel(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    this.dim(ctx, 0.5);
    switch (game.panel) {
      case "fuel-depot": this.panelFuel(ctx, game, hit); break;
      case "ore-market": this.panelMarket(ctx, game, hit); break;
      case "upgrade-shop": this.panelUpgrade(ctx, game, hit); break;
      case "supply-depot": this.panelSupply(ctx, game, hit); break;
      case "launch-pad": this.panelLaunch(ctx, game, hit); break;
      case "inventory": this.panelInventory(ctx, game, hit); break;
    }
  }

  private panelHeader(ctx: CanvasRenderingContext2D, game: Game, hit: Hit, title: string, w: number, h: number): { x: number; y: number; w: number; h: number } {
    const x = STAGE_W / 2 - w / 2, y = STAGE_H / 2 - h / 2;
    this.box(ctx, x, y, w, h, "#12181e", "#31404d");
    this.text(ctx, title, x + 24, y + 34, 22, PAL.text, "left", "bold");
    this.text(ctx, `Credits: ${game.credits}`, x + w - 58, y + 34, 16, PAL.credits, "right", "bold");
    this.button(hit, ctx, "close", x + w - 42, y + 10, 32, 28, "✕", true, () => game.closePanel(), PAL.alert);
    return { x, y, w, h };
  }

  private panelFuel(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    const p = this.panelHeader(ctx, game, hit, "FUEL DEPOT", 560, 300);
    const s = game.sim!;
    this.text(ctx, `Fuel  ${Math.round(s.fuel)} / ${s.maxFuel}`, p.x + 30, p.y + 84, 17, PAL.fuel);
    this.bar(ctx, p.x + 30, p.y + 92, 380, 14, s.fuel / s.maxFuel, PAL.fuel);
    this.button(hit, ctx, "buyfuel25", p.x + 30, p.y + 118, 180, 34, `+${FUEL_BUY_INCREMENT} fuel (${FUEL_BUY_INCREMENT}c)`, game.credits > 0 && s.fuel < s.maxFuel, () => game.buyFuel(FUEL_BUY_INCREMENT));
    this.button(hit, ctx, "fillfuel", p.x + 220, p.y + 118, 190, 34, "FILL TO FULL", game.credits > 0 && s.fuel < s.maxFuel, () => game.fillFuel());
    this.text(ctx, `Hull  ${Math.round(s.hull)} / ${s.maxHull}`, p.x + 30, p.y + 184, 17, PAL.hull);
    this.bar(ctx, p.x + 30, p.y + 192, 380, 14, s.hull / s.maxHull, PAL.hull);
    this.button(hit, ctx, "buyrep25", p.x + 30, p.y + 218, 180, 34, `+${REPAIR_BUY_INCREMENT} hull (${REPAIR_BUY_INCREMENT}c)`, game.credits > 0 && s.hull < s.maxHull, () => game.buyRepair(REPAIR_BUY_INCREMENT), PAL.hull);
    this.button(hit, ctx, "fullrep", p.x + 220, p.y + 218, 190, 34, "REPAIR TO FULL", game.credits > 0 && s.hull < s.maxHull, () => game.fullRepair(), PAL.hull);
    this.text(ctx, "Fuel 1c/unit · Repair 1c/point — pay only for what's missing", p.x + 30, p.y + 274, 12, PAL.text3);
  }

  private bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frac: number, color: string) {
    ctx.fillStyle = "#05080b"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    ctx.strokeStyle = "#2a333d"; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  private panelMarket(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    const p = this.panelHeader(ctx, game, hit, "ORE MARKET", 560, 420);
    const s = game.sim!;
    let total = 0, y = p.y + 70;
    this.text(ctx, "ORE", p.x + 30, y, 12, PAL.text3); this.text(ctx, "×", p.x + 250, y, 12, PAL.text3); this.text(ctx, "VALUE", p.x + 480, y, 12, PAL.text3, "right");
    y += 8;
    if (s.cargo.length === 0) this.text(ctx, "Cargo is empty — dig up some ore first.", p.x + 30, y + 30, 15, PAL.text2);
    for (const e of s.cargo) {
      y += 26;
      const def = ORE_BY_KEY[e.key];
      const val = def.value * e.count; total += val;
      const isGem = GEM_KEYS.has(e.key);
      this.swatch(ctx, p.x + 30, y - 11, e.key, isGem);
      this.text(ctx, def.name, p.x + 52, y, 15, isGem ? PAL.credits : PAL.text);
      this.text(ctx, `${e.count}`, p.x + 250, y, 15, PAL.text2);
      this.text(ctx, `${val}c`, p.x + 480, y, 15, PAL.credits, "right");
      if (y > p.y + 300) break;
    }
    this.text(ctx, `TOTAL: ${total}c`, p.x + 480, p.y + 350, 18, PAL.credits, "right", "bold");
    this.button(hit, ctx, "sell", p.x + 30, p.y + 366, 200, 40, "SELL ALL", total > 0, () => game.sell(), PAL.credits);
  }

  private swatch(ctx: CanvasRenderingContext2D, x: number, y: number, key: string, gem: boolean) {
    const folder = gem ? "gems" : "ore";
    const img = this.assets.img(`${folder}/${key}`);
    if (img) ctx.drawImage(img, x, y - 4, 18, 18);
  }

  private panelUpgrade(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    const p = this.panelHeader(ctx, game, hit, "UPGRADE SHOP", 720, 480);
    const s = game.sim!;
    const info: Record<Track, (t: number) => string> = {
      fuel: (t) => `Max fuel ${FUEL_MAX[t - 1]}`,
      drill: (t) => `Power ${t} (dmg ${DRILL_DAMAGE[t - 1]})`,
      cargo: (t) => `${CARGO_CAP[t - 1]} slots`,
      hull: (t) => `Max hull ${HULL_MAX[t - 1]}`,
      jetpack: (t) => `Lift ${JET_LIFT_KG[t - 1]}kg`,
      radiator: (t) => `Lava −${Math.round(RADIATOR_EFF[t - 1] * 100)}%`,
      scanner: (t) => (SCANNER_RANGE[t - 1] ? `Range ${SCANNER_RANGE[t - 1]} tiles` : "No scanner"),
    };
    let y = p.y + 62;
    for (const tr of TRACKS) {
      const tier = s.tiers[tr];
      const maxT = tr === "scanner" ? 3 : MAX_TIER;
      const price = tr === "scanner" ? SCANNER_PRICES[tier - 1] : UPGRADE_PRICES[tier - 1];
      const rowH = 56;
      ctx.fillStyle = "#0e141a"; ctx.fillRect(p.x + 20, y, p.w - 40, rowH - 6);
      this.text(ctx, tr.toUpperCase(), p.x + 34, y + 22, 16, PAL.text, "left", "bold");
      this.text(ctx, `Tier ${tier}/${maxT} — ${info[tr](tier)}`, p.x + 34, y + 40, 12, PAL.text2);
      if (tier < maxT) {
        this.text(ctx, `→ ${info[tr](tier + 1)}`, p.x + 300, y + 30, 12, PAL.hull);
        const afford = game.credits >= price;
        this.button(hit, ctx, "up_" + tr, p.x + p.w - 190, y + 10, 160, 34, `BUY  ${price}c`, afford, () => game.buyUpgrade(tr), PAL.credits);
      } else {
        this.text(ctx, "MAX", p.x + p.w - 120, y + 32, 16, PAL.text3, "left");
      }
      y += rowH;
    }
  }

  private panelSupply(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    const p = this.panelHeader(ctx, game, hit, "SUPPLY DEPOT", 640, 460);
    const s = game.sim!;
    let y = p.y + 62;
    ITEMS.forEach((it, i) => {
      const rowH = 60;
      ctx.fillStyle = "#0e141a"; ctx.fillRect(p.x + 20, y, p.w - 40, rowH - 6);
      this.itemIcon(ctx, p.x + 34, y + 14, it.id);
      this.text(ctx, it.name, p.x + 70, y + 22, 16, PAL.text, "left", "bold");
      this.text(ctx, it.desc, p.x + 70, y + 40, 12, PAL.text2);
      this.text(ctx, `Held: ${s.items[it.id]}`, p.x + p.w - 320, y + 32, 13, PAL.text2, "left");
      const afford = game.credits >= it.price;
      this.button(hit, ctx, "buy_" + it.id, p.x + p.w - 190, y + 12, 160, 34, `BUY  ${it.price}c`, afford, () => game.buyItem(it.id), PAL.credits);
      y += rowH;
    });
  }

  private itemIcon(ctx: CanvasRenderingContext2D, x: number, y: number, id: string) {
    const s = 26;
    ctx.save();
    ctx.fillStyle = "#0a0d12"; ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = "#2a333d"; ctx.strokeRect(x + 0.5, y + 0.5, s, s);
    const cx = x + s / 2, cy = y + s / 2;
    if (id === "dynamite") { ctx.fillStyle = PAL.alert; ctx.fillRect(cx - 3, cy - 8, 6, 16); ctx.fillStyle = PAL.fuel; ctx.fillRect(cx - 1, cy - 12, 2, 4); }
    else if (id === "plastic-explosives") { ctx.fillStyle = "#c8a24a"; ctx.fillRect(cx - 8, cy - 5, 16, 10); ctx.fillStyle = PAL.alert; ctx.fillRect(cx - 8, cy - 5, 16, 3); }
    else if (id === "quantum-teleporter") { ctx.strokeStyle = PAL.cryenite; ctx.beginPath(); ctx.arc(cx, cy, 8, 0, 6.28); ctx.stroke(); ctx.fillStyle = PAL.cryenite; ctx.fillRect(cx - 1, cy - 1, 2, 2); }
    else if (id === "matter-transmitter") { ctx.fillStyle = PAL.hull; ctx.beginPath(); ctx.arc(cx, cy, 8, 0, 6.28); ctx.fill(); ctx.fillStyle = "#0a0d12"; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 6.28); ctx.fill(); }
    else if (id === "nanobots") { ctx.fillStyle = PAL.hull; ctx.fillRect(cx - 2, cy - 8, 4, 16); ctx.fillRect(cx - 8, cy - 2, 16, 4); }
    else if (id === "emergency-fuel") { ctx.fillStyle = PAL.fuel; ctx.fillRect(cx - 6, cy - 8, 12, 16); ctx.fillStyle = "#0a0d12"; ctx.fillRect(cx - 3, cy - 5, 6, 6); }
    ctx.restore();
  }

  private panelLaunch(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    const p = this.panelHeader(ctx, game, hit, "LAUNCH PAD", 640, 460);
    const s = game.sim!;
    let y = p.y + 62;
    ROCKET.forEach((c, i) => {
      const installed = game.rocketInstalled.includes(c.id);
      const isNext = game.nextComponent()?.id === c.id;
      const rowH = 58;
      ctx.fillStyle = installed ? "#12241a" : "#0e141a"; ctx.fillRect(p.x + 20, y, p.w - 40, rowH - 6);
      this.text(ctx, `${i + 1}. ${c.name}`, p.x + 40, y + 24, 16, installed ? PAL.hull : PAL.text, "left", "bold");
      const matTxt = c.material === "resonite" ? "1× Resonite" : c.material === "cryenite" ? "1× Cryenite" : c.material === "coreSample" ? "1× Core Sample" : "";
      this.text(ctx, `${c.credits}c${matTxt ? " + " + matTxt : ""}`, p.x + 40, y + 42, 12, PAL.text2);
      if (installed) this.text(ctx, "✓ INSTALLED", p.x + p.w - 60, y + 30, 14, PAL.hull, "right");
      else if (isNext) {
        const chk = game.canFabricate();
        this.button(hit, ctx, "fab", p.x + p.w - 200, y + 12, 170, 34, chk.ok ? "FABRICATE" : this.needLabel(chk.reason), chk.ok, () => game.fabricate(), PAL.credits);
      } else this.text(ctx, "locked", p.x + p.w - 60, y + 30, 12, PAL.text3, "right");
      y += rowH;
    });
    if (game.rocketInstalled.length >= 5) {
      this.button(hit, ctx, "launch", p.x + p.w / 2 - 110, y + 6, 220, 44, "🚀 LAUNCH", true, () => game.launch(), PAL.alert);
    }
  }
  private needLabel(reason: string) {
    return reason === "credits" ? "NEED CREDITS" : reason === "resonite" ? "NEED RESONITE" : reason === "cryenite" ? "NEED CRYENITE" : reason === "coreSample" ? "NEED CORE" : "—";
  }

  private panelInventory(ctx: CanvasRenderingContext2D, game: Game, hit: Hit) {
    const p = this.panelHeader(ctx, game, hit, "CARGO HOLD", 700, 500);
    const s = game.sim!;
    this.text(ctx, `Slots ${s.slotsUsed}/${s.slotCap}    Load ${Math.round(s.loadKg)}kg / lift ${s.liftLimit}kg`, p.x + 30, p.y + 58, 14, PAL.text2);
    if (s.overloaded) this.text(ctx, "OVERLOAD — drop ore to lift off", p.x + p.w - 30, p.y + 58, 14, PAL.alert, "right", "bold");
    let y = p.y + 84;
    // ore rows (left column)
    this.text(ctx, "ORE", p.x + 30, y, 12, PAL.text3); y += 6;
    if (s.cargo.length === 0) this.text(ctx, "empty", p.x + 30, y + 24, 14, PAL.text3);
    for (const e of s.cargo) {
      y += 30;
      const def = ORE_BY_KEY[e.key], gem = GEM_KEYS.has(e.key);
      this.swatch(ctx, p.x + 30, y - 12, e.key, gem);
      this.text(ctx, `${def.name}`, p.x + 54, y, 14, gem ? PAL.credits : PAL.text);
      this.text(ctx, `×${e.count}  ${def.weight * e.count}kg`, p.x + 230, y, 13, PAL.text2);
      this.button(hit, ctx, "drop_" + e.key, p.x + 360, y - 16, 60, 22, "DROP", true, () => game.sim!.dropOre(e.key), PAL.alert);
      if (y > p.y + 400) break;
    }
    // materials + items (right column)
    const rx = p.x + 440; let ry = p.y + 84;
    this.text(ctx, "MATERIALS", rx, ry, 12, PAL.text3); ry += 24;
    this.text(ctx, `Resonite: ${s.satchel.resonite}`, rx, ry, 14, PAL.resonite); ry += 22;
    this.text(ctx, `Cryenite: ${s.satchel.cryenite}`, rx, ry, 14, PAL.cryenite); ry += 22;
    if (s.satchel.coreSample) { this.text(ctx, `Core Sample: LIVE`, rx, ry, 14, PAL.coreSample); this.button(hit, ctx, "jettison", rx, ry + 8, 160, 30, "JETTISON", true, () => game.sim!.jettison(), PAL.coreSample); ry += 46; } else ry += 8;
    this.text(ctx, "FIELD SUPPLIES", rx, ry, 12, PAL.text3); ry += 22;
    for (const it of ITEMS) {
      const held = s.items[it.id];
      this.itemIcon(ctx, rx, ry - 12, it.id);
      this.text(ctx, `${it.name}`, rx + 34, ry, 12, held > 0 ? PAL.text : PAL.text3);
      this.text(ctx, `×${held}`, rx + 190, ry, 12, PAL.text2);
      if (held > 0) this.button(hit, ctx, "use_" + it.id, rx + 220, ry - 14, 54, 22, "USE", true, () => game.sim!.useItem(it.id), PAL.hull);
      ry += 28;
    }
  }
}
