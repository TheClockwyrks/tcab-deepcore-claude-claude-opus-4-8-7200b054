import { chromium } from "playwright";
const URL = "http://localhost:5178/runs/testrun/build/";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("PAGEERR", e.message));
await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.__deepcore);

async function shot(name) { await page.screenshot({ path: `/tmp/shot_${name}.png` }); console.log("shot", name); }

// title
await page.waitForTimeout(300);
await shot("title");

// surface with upgrade panel + rocket progress
await page.evaluate(() => {
  const d = window.__deepcore;
  d.reset({ seed: 7 });
  d.startExpedition("standard", "standard");
  d.setAutoStep(true);
  d.grantCredits(20000);
  d.grantGear({ scanner: 2, drill: 3, cargo: 3 });
  // fabricate first rocket part
  d.openPanel("launch-pad"); d.fabricate(); d.closePanel();
});
await page.waitForTimeout(300);
await page.evaluate(() => { window.__deepcore.openPanel("upgrade-shop"); });
await page.waitForTimeout(200);
await shot("surface");

// deep mine frame: arrange ore, material, lava, dig with debris
await page.evaluate(async () => {
  const d = window.__deepcore;
  d.reset({ seed: 3 });
  d.startExpedition("standard", "standard");
  d.grantGear({ drill: 3, fuel: 4, jetpack: 3, scanner: 3, hull: 3, cargo: 3 });
  d.grantCredits(2000);
  // go to deepstone
  const row = 300;
  for (let c = 8; c < 24; c++) { d.setTile(c, row, { kind: "tunnel" }); d.setTile(c, row - 1, { kind: "tunnel" }); }
  d.setTile(12, row, { kind: "ore", ore: "voltite" });
  d.setTile(13, row, { kind: "ore", ore: "voltite" });
  d.setTile(18, row, { kind: "lava" });
  d.setTile(19, row, { kind: "lava" });
  d.setTile(16, row + 1, { kind: "material", material: "cryenite" });
  d.teleport(15, row - 1);
  d.setAutoStep(true);
  d.keyDown("KeyS");
});
await page.waitForTimeout(700);
await shot("mine");
await page.evaluate(() => { const d = window.__deepcore; d.keyUp("KeyS"); d.keyDown("Space"); });
await page.waitForTimeout(500);
await shot("mine_thrust");

await browser.close();
console.log("done");
