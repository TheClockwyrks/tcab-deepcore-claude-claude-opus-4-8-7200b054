import { chromium } from "playwright";
const URL = "http://localhost:5178/runs/testrun/build/";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await page.goto(URL, { waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.__deepcore);

const r = await page.evaluate(() => {
  const d = window.__deepcore;
  const out = {};

  // overload + drop
  d.reset({ seed: 1 }); d.startExpedition("standard", "standard");
  d.addCargo("adamite", 5); // 5*84 = 420kg > tier1 lift 350
  let s = d.snapshot();
  out.overload = { loadKg: s.cargo.loadKg, lift: s.cargo.liftLimitKg, overloaded: s.miner.overloaded };
  d.dropOre("adamite"); d.dropOre("adamite");
  s = d.snapshot();
  out.afterDrop = { loadKg: s.cargo.loadKg, overloaded: s.miner.overloaded };

  // explosives clear a block; gas immunity of material node
  d.reset({ seed: 2 }); d.startExpedition("standard", "standard");
  d.grantCredits(2000); d.buyItem("dynamite");
  d.teleport(15, 40); d.setTile(15, 40, { kind: "tunnel" });
  d.setTile(16, 40, { kind: "stone" }); d.setTile(14, 40, { kind: "rock" });
  d.useItem("dynamite");
  out.blast = { right: d.tileAt(16, 40).kind, left: d.tileAt(14, 40).kind, held: d.snapshot().items.dynamite };

  // gas explosion damages hull
  d.reset({ seed: 3 }); d.startExpedition("standard", "standard");
  d.grantGear({ hull: 5, drill: 5 });
  d.teleport(15, 200); d.setTile(15, 200, { kind: "tunnel" }); d.setTile(15, 201, { kind: "gas" });
  const hullBefore = d.snapshot().miner.hull;
  d.keyDown("KeyS"); for (let i = 0; i < 120 && d.snapshot().screen === "in-mine"; i++) d.step(1); d.keyUp("KeyS");
  out.gas = { hullBefore, hullAfter: d.snapshot().miner.hull, damaged: d.snapshot().miner.hull < hullBefore };

  // nanobots + emergency fuel
  d.reset({ seed: 4 }); d.startExpedition("standard", "standard");
  d.grantCredits(20000); d.buyItem("nanobots"); d.buyItem("emergency-fuel");
  d.setHull(50); d.setFuel(20);
  d.useItem("nanobots"); d.useItem("emergency-fuel");
  s = d.snapshot();
  out.supplies = { hull: s.miner.hull, fuel: s.miner.fuel };

  // save / load round trip
  d.reset({ seed: 55 }); d.startExpedition("standard", "standard");
  d.grantCredits(1234); d.grantGear({ drill: 3, cargo: 2 }); d.addCargo("ferron", 4); d.giveMaterial("resonite");
  d.save();
  const saved = d.snapshot();
  d.reset({ seed: 999 });
  const loaded = window.__deepcore; // reload path: startExpedition fresh then loadSave via continue
  // simulate CONTINUE from title
  d.reset();
  const beforeLoad = d.snapshot().hasSave;
  // trigger load through the real path
  window.__deepcore; d.press("Enter"); // hmm — instead call loadSave via app? use continue by pressing Enter on title CONTINUE
  return out; // save/load checked separately below
});
console.log("MECH:", JSON.stringify(r, null, 1));

// save/load via reload
const sl = await page.evaluate(() => {
  const d = window.__deepcore;
  d.reset({ seed: 77 }); d.startExpedition("standard", "standard");
  d.grantCredits(4321); d.grantGear({ drill: 4 }); d.addCargo("cuprite", 3); d.giveMaterial("cryenite");
  d.save();
  const before = { credits: d.snapshot().credits, drill: d.snapshot().tiers.drill, cargo: d.snapshot().cargo.ore, cry: d.snapshot().satchel.cryenite, hasSave: d.snapshot().hasSave };
  return before;
});
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.__deepcore);
const after = await page.evaluate(() => {
  const d = window.__deepcore;
  // main menu should offer CONTINUE (index 0). Press Enter to load.
  const s0 = d.snapshot();
  d.press("Enter");
  const s = d.snapshot();
  return { hasSaveOnBoot: s0.hasSave, screen: s.screen, credits: s.credits, drill: s.tiers.drill, cargo: s.cargo.ore, cry: s.satchel.cryenite };
});
console.log("SAVE/LOAD:", JSON.stringify({ after }));
console.log("ERRORS:", errs.length ? errs : "none");
await browser.close();
process.exit(errs.length ? 1 : 0);
