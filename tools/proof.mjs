// Proof-of-implementation captures (specs/proof.md). Drives the built game with
// the project-local Playwright and writes proof/*.png and proof/*.webm.
import { chromium } from "playwright";
import { mkdirSync, renameSync, rmSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const URL = "http://localhost:5178/runs/testrun/build/";
const PROOF = resolve(process.cwd(), "proof");
mkdirSync(PROOF, { recursive: true });
const VP = { width: 1280, height: 720 };

const browser = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });

// ---------- screenshots ----------
{
  const ctx = await browser.newContext({ viewport: VP });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGEERR", e.message));
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !!window.__deepcore);
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(PROOF, "title.png") });
  console.log("title.png");

  // ---- mine.png: mid-dig, drilling, ore + material, particle, scanner ----
  await page.evaluate(() => {
    const d = window.__deepcore;
    d.reset({ seed: 42 });
    d.startExpedition("standard", "standard");
    d.grantGear({ drill: 3, fuel: 4, jetpack: 3, scanner: 3, hull: 3, cargo: 3 });
    d.grantCredits(1500);
    d.addCargo("argenite", 2); d.addCargo("ferron", 3);
    const row = 126; // topsoil -> rockbed boundary: both bands visible in frame
    const col = 15;
    for (let r = 118; r <= 125; r++) d.setTile(col, r, { kind: "tunnel" }); // a carved shaft to climb
    for (let c = 11; c < 20; c++) d.setTile(c, 118, { kind: "tunnel" });     // a cross tunnel
    d.setTile(13, row - 2, { kind: "ore", ore: "ferron" });   // topsoil ore
    d.setTile(12, row + 1, { kind: "ore", ore: "argenite" }); // rockbed ore
    d.setTile(17, row + 1, { kind: "ore", ore: "cobaltine" });
    d.setTile(17, row + 1, { kind: "material", material: "resonite" }); // scanner target
    d.teleport(col, 124);
    d.setAutoStep(true);
    d.keyDown("Space"); // jetpack up the shaft — plume + jetpack animation
  });
  await page.waitForTimeout(360);
  await page.screenshot({ path: resolve(PROOF, "mine.png") });
  await page.evaluate(() => window.__deepcore.keyUp("Space"));
  console.log("mine.png");

  // ---- surface.png: camp + rocket partway + panel open ----
  await page.evaluate(() => {
    const d = window.__deepcore;
    d.reset({ seed: 7 });
    d.startExpedition("standard", "standard");
    d.setAutoStep(true);
    d.grantCredits(30000);
    d.giveMaterial("resonite");
    d.openPanel("launch-pad"); d.fabricate(); d.fabricate(); d.fabricate(); d.closePanel();
    d.teleport(11, 0); // shift camera so the assembling rocket shows beside the panel
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__deepcore.openPanel("launch-pad"));
  await page.waitForTimeout(200);
  await page.screenshot({ path: resolve(PROOF, "surface.png") });
  console.log("surface.png");

  // ---- game-over.png: victory summary ----
  await page.evaluate(() => {
    const d = window.__deepcore;
    d.reset({ seed: 3 });
    d.startExpedition("standard", "standard");
    d.setAutoStep(true);
    d.grantCredits(40000);
    d.addCargo("voltite", 12); d.sell(); // real earned Credits on the summary
    d.teleport(15, 480); d.step(3); // register a real deepest depth (~2400 m)
    d.teleport(15, 1);
    d.giveMaterial("resonite"); d.giveMaterial("cryenite"); d.spawnCoreSample();
    for (let i = 0; i < 5; i++) d.fabricate();
    d.launch();
  });
  await page.waitForTimeout(3200); // let the launch animation play into victory
  await page.screenshot({ path: resolve(PROOF, "game-over.png") });
  console.log("game-over.png (victory)");
  await ctx.close();
}

// ---------- helper to record a clip ----------
async function clip(name, drive) {
  const ctx = await browser.newContext({ viewport: VP, recordVideo: { dir: PROOF, size: VP } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGEERR", e.message));
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !!window.__deepcore);
  await drive(page);
  await ctx.close();
  // rename the recorded webm to the target name
  const files = readdirSync(PROOF).filter((f) => f.endsWith(".webm"));
  const latest = files.map((f) => resolve(PROOF, f)).sort((a, b) => (a < b ? 1 : -1))[0];
  const target = resolve(PROOF, name);
  try { rmSync(target); } catch {}
  renameSync(latest, target);
  console.log(name);
}

const wait = (p, ms) => p.waitForTimeout(ms);

// ---------- loop.webm: dig -> ore -> jetpack -> sell -> upgrade ----------
await clip("loop.webm", async (page) => {
  await page.evaluate(() => {
    const d = window.__deepcore;
    d.reset({ seed: 21 });
    d.startExpedition("standard", "standard");
    d.grantGear({ drill: 2, jetpack: 2, fuel: 3 });
    d.grantCredits(400);
    // carve a shallow column with ore to dig through, sitting near the surface
    const col = 15;
    for (let r = 2; r <= 9; r++) d.setTile(col, r, { kind: r % 2 === 0 ? "ore" : "rock", ore: "ferron" });
    d.setTile(col, 5, { kind: "ore", ore: "cuprite" });
    d.setTile(col, 7, { kind: "ore", ore: "marlite" });
    d.teleport(col, 1);
    d.setAutoStep(true);
    d.keyDown("KeyS");
  });
  await wait(page, 2600); // drill down through ore
  await page.evaluate(() => { const d = window.__deepcore; d.keyUp("KeyS"); d.keyDown("KeyD"); });
  await wait(page, 700); // drill sideways
  await page.evaluate(() => { const d = window.__deepcore; d.keyUp("KeyD"); d.keyDown("Space"); });
  await wait(page, 2000); // jetpack back up
  await page.evaluate(() => { const d = window.__deepcore; d.keyUp("Space"); d.teleport(13, 1); });
  await wait(page, 500);
  // sell at the ore market, then buy an upgrade
  await page.evaluate(() => { window.__deepcore.openPanel("ore-market"); });
  await wait(page, 900);
  await page.evaluate(() => { window.__deepcore.sell(); });
  await wait(page, 700);
  await page.evaluate(() => { const d = window.__deepcore; d.closePanel(); d.grantCredits(400); d.openPanel("upgrade-shop"); });
  await wait(page, 800);
  await page.evaluate(() => { window.__deepcore.buyUpgrade("drill"); });
  await wait(page, 900);
  await page.evaluate(() => { window.__deepcore.closePanel(); });
  await wait(page, 400);
});

// ---------- core-run.webm: extract core -> ascend past lava -> fabricate -> launch ----------
await clip("core-run.webm", async (page) => {
  await page.evaluate(() => {
    const d = window.__deepcore;
    d.reset({ seed: 8 });
    d.startExpedition("standard", "standard");
    d.grantGear({ drill: 5, fuel: 5, jetpack: 5, hull: 5, radiator: 5, cargo: 5, scanner: 3 });
    d.grantCredits(30000);
    d.giveMaterial("resonite"); d.giveMaterial("cryenite");
    // install the first four so only the ignition core remains
    d.openPanel("launch-pad"); for (let i = 0; i < 4; i++) d.fabricate(); d.closePanel();
    // stand at the core and extract
    d.setTile(15, 499, { kind: "tunnel" });
    d.setTile(14, 498, { kind: "lava" }); d.setTile(16, 498, { kind: "lava" });
    d.teleport(15, 498);
    d.setAutoStep(true);
    d.keyDown("KeyS");
  });
  await wait(page, 900); // drill into the core -> extraction + timer starts
  await page.evaluate(() => { const d = window.__deepcore; d.keyUp("KeyS"); });
  await wait(page, 700);
  // rush to the surface (teleport up in stages to show ascent), then fabricate + launch
  await page.evaluate(() => { const d = window.__deepcore; d.teleport(15, 300); });
  await wait(page, 500);
  await page.evaluate(() => { const d = window.__deepcore; d.teleport(15, 120); d.keyDown("Space"); });
  await wait(page, 900);
  await page.evaluate(() => { const d = window.__deepcore; d.keyUp("Space"); d.teleport(15, 1); });
  await wait(page, 500);
  await page.evaluate(() => { window.__deepcore.openPanel("launch-pad"); });
  await wait(page, 800);
  await page.evaluate(() => { window.__deepcore.fabricate(); }); // ignition core
  await wait(page, 700);
  await page.evaluate(() => { window.__deepcore.launch(); });
  await wait(page, 3000); // launch animation into victory
});

await browser.close();
console.log("proof captures done");
