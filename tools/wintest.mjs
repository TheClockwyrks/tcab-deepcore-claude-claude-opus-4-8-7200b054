import { chromium } from "playwright";
const URL = "http://localhost:5178/runs/testrun/build/";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on("pageerror", (e) => console.log("PAGEERR", e.message));
await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.__deepcore);

const win = await page.evaluate(() => {
  const d = window.__deepcore;
  d.reset({ seed: 5 });
  d.startExpedition("standard", "standard");
  d.grantCredits(40000);
  d.giveMaterial("resonite");
  d.giveMaterial("cryenite");
  d.spawnCoreSample();
  const chain = [];
  for (let i = 0; i < 5; i++) { const ok = d.fabricate(); chain.push({ i, ok, installed: d.snapshot().rocket.installed.length }); }
  const before = d.snapshot();
  const launched = d.launch();
  const after = d.snapshot();
  return { chain, launched, screen: after.screen, summary: after.summary, credits: after.credits };
});
console.log("WIN:", JSON.stringify(win, null, 1));

const death = await page.evaluate(() => {
  const d = window.__deepcore;
  d.reset({ seed: 9 });
  d.startExpedition("hardcore", "standard");
  d.save();
  const hadSave = d.snapshot().hasSave;
  d.teleport(15, 40); d.setTile(15, 40, { kind: "tunnel" });
  d.setHull(5);
  d.setTile(15, 41, { kind: "gas" });
  d.keyDown("KeyS");
  for (let i = 0; i < 400 && d.snapshot().screen === "in-mine"; i++) d.step(1);
  d.keyUp("KeyS");
  const s = d.snapshot();
  return { screen: s.screen, cause: s.summary?.deathCause, hasSaveAfter: d.snapshot().hasSave, hadSave };
});
console.log("DEATH:", JSON.stringify(death));

// standard death keeps save
const std = await page.evaluate(() => {
  const d = window.__deepcore;
  d.reset({ seed: 11 });
  d.startExpedition("standard", "standard");
  d.save();
  d.teleport(15, 30); d.setTile(15, 30, { kind: "tunnel" });
  d.setFuel(0);
  d.step(3);
  const s = d.snapshot();
  return { screen: s.screen, cause: s.summary?.deathCause, hasSave: d.snapshot().hasSave };
});
console.log("STD DEATH:", JSON.stringify(std));

await browser.close();
