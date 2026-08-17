// Web Audio playback of the produced .wav cues. Created on first user gesture
// (browsers block autoplay). Handles one-shots, seamless loops (drill/thrust/
// music), the low-fuel alarm, and the escalating core-timer beep. Mute toggle.
import { Assets } from "./assets";

interface Loop { src: AudioBufferSourceNode; gain: GainNode; }

export class Audio {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loops = new Map<string, Loop>();
  muted = false;
  private started = false;
  private coreBeatAcc = 0;

  constructor(private assets: Assets) {}

  async ensure() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }

  private async buffer(key: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    if (this.buffers.has(key)) return this.buffers.get(key)!;
    const url = this.assets.wavUrl.get(key);
    if (!url) return null;
    try {
      const res = await fetch(url);
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.buffers.set(key, buf);
      return buf;
    } catch { return null; }
  }

  async startMusic() {
    await this.ensure();
    if (this.started || !this.ctx) return;
    this.started = true;
    this.startLoop("music", "audio/music", 0.5);
  }

  resume() { if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 1;
  }

  async play(key: string, gain = 1, rate = 1) {
    await this.ensure();
    if (!this.ctx || !this.master) return;
    const buf = await this.buffer(key);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g); g.connect(this.master);
    src.start();
  }

  async startLoop(id: string, key: string, gain = 1) {
    await this.ensure();
    if (!this.ctx || !this.master || this.loops.has(id)) return;
    const buf = await this.buffer(key);
    if (!buf || this.loops.has(id)) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g); g.connect(this.master);
    src.start();
    this.loops.set(id, { src, gain: g });
  }
  stopLoop(id: string) {
    const l = this.loops.get(id);
    if (l) { try { l.src.stop(); } catch {} this.loops.delete(id); }
  }
  setLoopGain(id: string, gain: number) { const l = this.loops.get(id); if (l && this.ctx) l.gain.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.05); }
  hasLoop(id: string) { return this.loops.has(id); }

  // escalating core-timer beep: faster as the timer runs down
  coreBeat(dt: number, secsLeft: number) {
    const interval = secsLeft > 30 ? 1.0 : secsLeft > 10 ? 0.5 : 0.25;
    this.coreBeatAcc += dt;
    if (this.coreBeatAcc >= interval) {
      this.coreBeatAcc = 0;
      this.play("audio/alarm_core", 0.5, secsLeft < 10 ? 1.15 : 1);
    }
  }
  resetCoreBeat() { this.coreBeatAcc = 999; }
}
