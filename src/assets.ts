// Loads every produced asset via Vite globs (page-relative URLs, so it resolves
// under any base path). Images decoded upfront; audio buffers decoded lazily on
// first user gesture; particle system.json parsed eagerly.

const pngUrls = import.meta.glob("../assets/**/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const wavUrls = import.meta.glob("../assets/**/*.wav", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const fxJson = import.meta.glob("../assets/fx/*.system.json", { eager: true, import: "default" }) as Record<string, any>;

function keyOf(path: string, ext: string) {
  const m = path.replace(/^.*\/assets\//, "").replace(new RegExp("\\." + ext + "$"), "");
  return m;
}

export class Assets {
  images = new Map<string, HTMLImageElement>();
  fx = new Map<string, any>();
  wavUrl = new Map<string, string>();
  minerFrames = new Map<string, HTMLImageElement[]>();

  async load(): Promise<void> {
    const promises: Promise<void>[] = [];
    for (const [path, url] of Object.entries(pngUrls)) {
      const key = keyOf(path, "png");
      const img = new Image();
      const p = new Promise<void>((res) => { img.onload = () => res(); img.onerror = () => res(); });
      img.src = url;
      this.images.set(key, img);
      promises.push(p);
    }
    for (const [path, obj] of Object.entries(fxJson)) this.fx.set(keyOf(path, "system.json"), obj);
    for (const [path, url] of Object.entries(wavUrls)) this.wavUrl.set(keyOf(path, "wav"), url);
    await Promise.all(promises);

    // group miner frames by state, ordered by frame index
    const states = new Map<string, { i: number; img: HTMLImageElement }[]>();
    for (const [key, img] of this.images) {
      const m = key.match(/^miner\/([^/]+)\/f(\d+)$/);
      if (m) {
        const arr = states.get(m[1]) || [];
        arr.push({ i: parseInt(m[2]), img });
        states.set(m[1], arr);
      }
    }
    for (const [state, arr] of states) {
      arr.sort((a, b) => a.i - b.i);
      this.minerFrames.set(state, arr.map((a) => a.img));
    }
  }

  img(key: string): HTMLImageElement | undefined { return this.images.get(key); }
  miner(state: string): HTMLImageElement[] { return this.minerFrames.get(state) || this.minerFrames.get("idle") || []; }
  fxSystem(name: string): any { return this.fx.get(name); }
}
