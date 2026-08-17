// Live particle VFX. Each effect instance simulates on its own offscreen canvas
// (field-sized) via the provided ParticleCanvasPlayer, then composites onto the
// world at the event's camera-transformed position. Systems are the produced
// assets/fx/*.system.json; they vary shot to shot (specs/assets.md).
import { ParticleCanvasPlayer } from "@test-cabinet/particle-runtime/canvas";
import { STATUS_H } from "./config";
import { Assets } from "./assets";
import { Camera } from "./camera";

const SMOKE = new Set(["impact_dust", "death_burst", "debris_topsoil", "debris_rockbed", "debris_deepstone", "debris_coreshell"]);

interface Inst {
  id: string;
  canvas: HTMLCanvasElement;
  player: ParticleCanvasPlayer;
  x: number; y: number;
  follow: (() => { x: number; y: number }) | null;
  loop: boolean;
  age: number; life: number;
  fw: number; fh: number;
  anchorY: number; // 0.5 = centre; 0 = top (for downward plumes anchored at source)
}

export class Particles {
  private list: Inst[] = [];
  private loops = new Map<string, Inst>();

  constructor(private assets: Assets) {}

  private make(name: string, x: number, y: number, follow: (() => { x: number; y: number }) | null, anchorY = 0.5): Inst | null {
    const sys = this.assets.fxSystem(name);
    if (!sys) return null;
    const fw = Math.max(2, sys.field.width | 0), fh = Math.max(2, sys.field.height | 0);
    const canvas = document.createElement("canvas");
    canvas.width = fw; canvas.height = fh;
    const ctx = canvas.getContext("2d")!;
    const composite: GlobalCompositeOperation = SMOKE.has(name) ? "source-over" : "lighter";
    const player = new ParticleCanvasPlayer(sys, ctx, { composite, clear: true });
    return { id: name, canvas, player, x, y, follow, loop: !!sys.loop, age: 0, life: (sys.durationMs || 1000) / 1000, fw, fh, anchorY };
  }

  spawn(name: string, x: number, y: number) {
    const inst = this.make(name, x, y, null);
    if (inst) this.list.push(inst);
  }

  ensureLoop(id: string, name: string, follow: () => { x: number; y: number }, anchorY = 0.5) {
    if (this.loops.has(id)) { this.loops.get(id)!.follow = follow; return; }
    const inst = this.make(name, 0, 0, follow, anchorY);
    if (inst) this.loops.set(id, inst);
  }
  stopLoop(id: string) { this.loops.delete(id); }
  hasLoop(id: string) { return this.loops.has(id); }

  update(dt: number) {
    for (const inst of this.list) {
      inst.player.update(dt);
      inst.age += dt;
    }
    // remove finished one-shots (past life and no live particles)
    this.list = this.list.filter((i) => i.age < i.life * 1.4 || (i.player.simulator as any).capture?.().length > 0);
    for (const inst of this.loops.values()) {
      if (inst.follow) { const p = inst.follow(); inst.x = p.x; inst.y = p.y; }
      inst.player.update(dt);
    }
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera) {
    const drawInst = (inst: Inst) => {
      const sx = inst.x - cam.x - inst.fw / 2;
      const sy = inst.y - cam.y + STATUS_H - inst.fh * inst.anchorY;
      ctx.drawImage(inst.canvas, sx, sy);
    };
    for (const inst of this.list) drawInst(inst);
    for (const inst of this.loops.values()) drawInst(inst);
  }

  clear() { this.list = []; this.loops.clear(); }
}
