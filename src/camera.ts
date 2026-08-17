// Camera: follows the miner in both axes. Horizontally centred; vertically it
// leads by time-in-direction (specs/world.md) — the lead ramps up over ~2s of
// sustained travel, decays to centre at rest, and unwinds faster on a reversal.
import { STAGE_W, VIEW_H, TILE, COLS } from "./config";
import { Sim } from "./sim";

const MAX_LEAD = 232; // brings the leading edge to ~1 char height from the edge
const RAMP = 1 / 2.0; // full lead after ~2s
const DECAY = 3.5; // per-second decay toward target lead
const REVERSE = 3.0; // faster unwind on reversal
const EASE = 8; // per-second ease of camera toward target

export class Camera {
  x = 0; y = 0;
  private lead = 0; // signed accumulated lead (+ down)
  private dir = 0;

  constructor(private worldRows: number) {}

  get worldW() { return COLS * TILE; }
  get worldH() { return this.worldRows * TILE; }

  snapTo(sim: Sim) {
    this.lead = 0; this.dir = 0;
    this.x = this.clampX(sim.centerX - STAGE_W / 2);
    this.y = this.clampY(sim.centerY() - VIEW_H / 2);
  }

  update(dt: number, sim: Sim) {
    // vertical direction: braced down-drill or near-rest counts as still
    const drillingDown = sim.state === "drill-down";
    let d = 0;
    if (!drillingDown) {
      if (sim.vy > 60) d = 1; else if (sim.vy < -60) d = -1;
    }
    const targetLeadMag = MAX_LEAD;
    if (d === 0) {
      // decay to centre
      this.lead += (0 - this.lead) * Math.min(1, DECAY * dt);
      this.dir = 0;
    } else if (d === this.dir) {
      // continue building lead in the same direction
      const target = d * targetLeadMag;
      const rate = RAMP * dt * MAX_LEAD;
      this.lead += Math.sign(target - this.lead) * Math.min(Math.abs(target - this.lead), rate);
    } else {
      // reversal: unwind toward centre faster, then adopt new dir
      if (Math.sign(this.lead) !== 0 && Math.sign(this.lead) !== d) {
        this.lead += (0 - this.lead) * Math.min(1, REVERSE * dt);
        if (Math.abs(this.lead) < 6) this.dir = d;
      } else {
        this.dir = d;
      }
    }
    // when descending (lead>0) miner rides up toward the top: cameraY larger
    const targetY = sim.centerY() - VIEW_H / 2 + this.lead;
    const targetX = sim.centerX - STAGE_W / 2;
    this.x += (this.clampX(targetX) - this.x) * Math.min(1, EASE * dt);
    this.y += (this.clampY(targetY) - this.y) * Math.min(1, EASE * dt);
  }

  private clampX(x: number) { return Math.max(0, Math.min(this.worldW - STAGE_W, x)); }
  private clampY(y: number) {
    const minY = -VIEW_H * 0.65; // allow the open sky above the camp
    const maxY = this.worldH - VIEW_H;
    return Math.max(minY, Math.min(maxY, y));
  }
}
