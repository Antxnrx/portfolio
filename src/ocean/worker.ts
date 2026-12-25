// Renders the ocean off the main thread: surf from the wave sim at the top,
// then the water column and everything living in it, then glow and tint.
import { createSim, type Geometry } from "../waves/sim.ts";
import { createHalo } from "../waves/halo.ts";
import { clear, type Grid } from "../field/paint.ts";
import { cast } from "./cast.ts";
import { quieten } from "./quiet.ts";
import { tint, water } from "./water.ts";
import type { World } from "./world.ts";

export type ToWorker =
  | { type: "init"; data: ArrayBuffer }
  | { type: "layout"; geometry: Geometry; coverage: Float32Array }
  | { type: "world"; world: World }
  | { type: "frame"; t: number; top: number; pointer: { c: number; r: number; on: boolean } };

export type FromWorker = {
  type: "frame";
  top: number; // integer world row the frame starts at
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
    const m = { t, top, world, pointer: msg.pointer };
    water(g, m);
    for (const layer of cast) layer(g, m);
    quieten(g, top, world.quiet);
    const h = halo(g.letters, g.rgb, coverage, new Uint8Array(g.rgb.length));
    tint(g, h, top, world, t);
    const reply: FromWorker = { type: "frame", top, ms: performance.now() - t0, letters: g.letters, rgb: g.rgb, halo: h };
    (self as unknown as Worker).postMessage(reply, [g.letters.buffer, g.rgb.buffer, h.buffer]);
  }
};
