# Deepcore

A subterranean dig-and-build game that runs entirely in the browser. You are a
lone prospector stranded on Vhera Deep, a dead mining world. Dig down through four
depth bands, haul ore back to the surface to sell, gear up at the camp, and
fabricate the five-part escape rocket at the launch pad — then fly home.

The loop is a fuel-budgeted descent: **digging down is cheap** (you fall through the
tunnels you carve), but **climbing back burns jetpack fuel**, and a heavy haul climbs
slower and burns far more. Every trip is a gamble on depth. Go deep enough to reach
the richer ore, the buried exotic materials, and finally the unstable Core Sample —
but keep enough fuel and hull to make it home.

Everything the game draws and plays — the animated miner, the band tiles, ore veins,
materials, hazards, the surface buildings, the assembling rocket, every particle
effect, and all the sound and music — is **produced from the project's own asset
tools** and committed under `assets/`.

## Playing

- **Move / drill:** `A` `D` (left/right), `S` (down) — or the arrow keys. You drill
  **down, left, and right, never up**. Drilling only happens while standing on solid
  ground.
- **Jetpack thrust:** `W`, `Up`, or `Space`. The only way to gain height; it burns
  fuel. A heavy cargo climbs slowly and can be too heavy to lift at all.
- **Activate a building:** stand at it and press `E` / `Enter`, or click it.
- **Inventory (drop ore to shed weight):** `I` or the bag icon.
- **Field supplies 1–6:** number keys `1`–`6`.
- **Jettison the Core Sample:** `J`.
- **Pause:** `Esc` · **Mute:** `M` · **Debug overlay:** backtick `` ` ``.

The surface camp has six buildings: **Fuel Depot** (buy fuel & hull repair), **Ore
Market** (sell cargo), **Save Pad** (save — the only way), **Upgrade Shop** (seven
upgrade tracks), **Supply Depot** (single-use field supplies), and the **Launch Pad**
(fabricate rocket components and launch).

Two of the rocket's parts need only Credits; two need exotic materials (Resonite in
the rockbed, Cryenite in the deepstone — buy the **Scanner** to find them); and the
last needs the **Core Sample**, cut from the planet's core and hauled up before its
90-second timer detonates. Install all five and launch to win.

Choose **Standard** (a death restores your last save) or **Hardcore** (a death
deletes it), and a world size (**Quick / Standard / Marathon**) that scales only how
deep the mine goes.

## Running it

Requires only Node.js and npm.

```bash
npm ci            # install dependencies (uses the committed package-lock.json)
npm run dev       # start the Vite dev server, then open the printed URL
```

Production build:

```bash
npm run build     # emits the static site to dist/ (index.html at its root)
npm run preview   # serve the built dist/ to check it
```

The build is self-contained and path-relative (Vite `base: './'`), so serving `dist/`
from any base path — including a per-run sub-path — works with no further steps. The
build only bundles the committed files under `assets/`; it never invokes the asset
tools.

## Producing the assets (one-time, not part of the build)

The art, animation, particle systems, and audio under `assets/` were produced with
the on-`PATH` asset tools (`draw`, `draw-sheet`, `particle-2d`, `sfx-synth`,
`sfx-sample`, `music`) via the generator scripts in `tools/`:

| Script | Produces |
| --- | --- |
| `tools/gen-miner.mjs` | the animated miner's cycles (idle, walk, drill, jetpack, fall, hurt, fuel-out) |
| `tools/gen-tiles.mjs` | band rock tiles, bedrock, stone, tunnel fill, crack overlays |
| `tools/gen-ore.mjs` | the ten ore veins, three gems, two material nodes, the core, lava shimmer |
| `tools/gen-surface.mjs` | the six buildings, cave mouth, rocket assembly stages, HUD icons |
| `tools/gen-audio.mjs` | every sound cue and the music bed |
| `tools/gen-particles.mjs` | the particle systems (`assets/fx/*.system.json`) |

These are provided for reproducibility; they are **not** run by `npm run build`. The
committed files under `assets/` are the shipped assets.

## Debug & automation API

The game exposes a deterministic, steppable core through `window.__deepcore`
(`specs/instrumentation.md`): `reset({seed})`, `step(ticks)`, `snapshot()`,
`tileAt`, `findTile`, `startExpedition`, `teleport`, input injection
(`keyDown`/`keyUp`/`press`), and control ops to fund, gear, and pose a scenario. A
read-only debug overlay toggles with the backtick key.

## Project layout

- `src/` — the game (TypeScript + Canvas 2D). `sim.ts` is the deterministic 60 Hz
  simulation core; `world.ts` the mine generation; `render.ts`/`ui.ts` the drawing;
  `state.ts` the state machine, economy, and save/continue; `debug.ts` the automation
  API.
- `assets/` — the produced sprites, animation frames, particle systems, and audio.
- `tools/` — the asset generators and Playwright capture scripts.
- `specs/` — the authoritative specification.
- `proof/` — proof-of-implementation screenshots and clips.
