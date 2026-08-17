// Drive the built game in headless Chromium: load under the sub-path, check for
// console errors, and exercise the __deepcore automation surface.
import { chromium } from "playwright";

const URL = "http://localhost:5178/runs/testrun/build/";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.__deepcore, { timeout: 8000 });

// title snapshot
let snap = await page.evaluate(() => window.__deepcore.snapshot());
console.log("title screen:", snap.screen, "hasSave:", snap.hasSave);

// start a scripted expedition and dig
const result = await page.evaluate(async () => {
  const d = window.__deepcore;
  d.reset({ seed: 1234 });
  d.startExpedition("standard", "standard");
  const s0 = d.snapshot();
  // dig straight down for a while
  d.teleport(15, 1);
  d.keyDown("KeyS");
  for (let i = 0; i < 600; i++) d.step(1);
  d.keyUp("KeyS");
  const s1 = d.snapshot();
  // thrust up
  d.keyDown("Space");
  for (let i = 0; i < 200; i++) d.step(1);
  d.keyUp("Space");
  const s2 = d.snapshot();
  const core = d.findTile("core");
  const res = d.findTile("material");
  return { s0Depth: s0.depthMeters, afterDig: { depth: s1.depthMeters, state: s1.miner.state, fuel: s1.miner.fuel, cargo: s1.cargo }, afterThrust: { depth: s2.depthMeters, vy: s2.miner.vy, state: s2.miner.state }, core, res };
});
console.log(JSON.stringify(result, null, 2));

// scanner test: teleport near resonite, grant scanner
const scan = await page.evaluate(async () => {
  const d = window.__deepcore;
  const node = d.findTile("material");
  d.grantGear({ scanner: 3, fuel: 5, drill: 5, jetpack: 5, hull: 5, cargo: 5 });
  d.teleport(node.col, node.row - 3);
  d.setTile(node.col, node.row - 3, { kind: "tunnel" });
  d.step(2);
  return { snapshotScanner: d.snapshot().scanner, node };
});
console.log("scanner:", JSON.stringify(scan));

console.log("CONSOLE ERRORS:", errors.length ? errors : "none");
await browser.close();
process.exit(errors.length ? 1 : 0);
