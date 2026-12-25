// Renders the ocean off the main thread: surf from the wave sim at the top,
// then the water column and everything living in it, then glow and tint.
import { createSim, type Geometry } from "../waves/sim.ts";
import { createHalo } from "../waves/halo.ts";
import { clear, type Grid } from "../field/paint.ts";
import { cast } from "./cast.ts";
import { quieten } from "./quiet.ts";
import { tint, water } from "./water.ts";
import { createSecrets } from "./secrets.ts";
import type { Pointer, World } from "./world.ts";

export type ToWorker =
  | { type: "init"; data: ArrayBuffer }
  | { type: "layout"; geometry: Geometry; coverage: Float32Array }
  | { type: "world"; world: World }
  | { type: "tap"; c: number; row: number } // world cells
  | { type: "frame"; t: number; now: number; top: number; pointer: Pointer; still: boolean };

export type FromWorker = Frame | { type: "found"; name: string };

export type Frame = {
  type: "frame";
  top: number; // integer world row the frame starts at
  hot: boolean; // the pointer is over something clickable
  ms: number;
  letters: Uint8Array;
  rgb: Uint8Array;
  halo: Uint8Array;
};

let data: Float32Array | null = null;
let geometry: Geometry | null = null;
let sim: ReturnType<typeof createSim> | null = null;
let halo: ReturnType<typeof createHalo> | null = null;
let coverage: Float32Array = new Float32Array(128);
let world: World | null = null;
let simKey = "";
const secrets = createSecrets((name) => (self as unknown as Worker).postMessage({ type: "found", name } satisfies FromWorker));

/** The surf is precomputed from the top of the page down to the waterline. */
function buildSim() {
  if (!data || !geometry || !world) return;
  const extra = Math.ceil(world.waterline) + 8;
  const key = JSON.stringify([geometry, extra]);
  if (key === simKey) return;
  simKey = key;
  sim = createSim(data, { ...geometry, extra });
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === "init") data = new Float32Array(msg.data);
  else if (msg.type === "layout") {
    geometry = msg.geometry;
    coverage = msg.coverage;
    halo = createHalo(geometry.cols, geometry.rows);
    buildSim();
  } else if (msg.type === "world") {
    world = msg.world;
    buildSim();
  } else if (msg.type === "tap") {
    if (world) secrets.tap(msg.c, msg.row, world);
  } else if (sim && halo && world && geometry) {
    const t0 = performance.now();
    const { cols, rows } = geometry;
    const { top, t } = msg;
    const g: Grid = { cols, rows, letters: new Uint8Array(cols * rows), rgb: new Uint8Array(cols * rows * 3) };
    if (top < world.waterline + 6) {
      const f = sim.frame(t, top);
      g.letters.set(f.letters);
      g.rgb.set(f.rgb);
    } else clear(g);
    const m = { t, top, world, pointer: msg.pointer, touch: secrets.begin(msg.now, top, msg.still) };
    water(g, m);
    for (const layer of cast) layer(g, m);
    secrets.draw(g, m);
    quieten(g, top, world.quiet);
    const h = halo(g.letters, g.rgb, coverage, new Uint8Array(g.rgb.length));
    tint(g, h, top, world, t);
    const reply: Frame = { type: "frame", top, hot: secrets.over(msg.pointer), ms: performance.now() - t0, letters: g.letters, rgb: g.rgb, halo: h };
    (self as unknown as Worker).postMessage(reply, [g.letters.buffer, g.rgb.buffer, h.buffer]);
  }
};
