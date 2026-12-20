// Runs the simulation and halo off the main thread (~15-25ms/frame) so
// scrolling and input stay smooth while the waves animate.
import { createSim, type Geometry } from "./sim.ts";
import { createHalo } from "./halo.ts";

export type ToWorker =
  | { type: "init"; data: ArrayBuffer }
  | { type: "layout"; geometry: Geometry; coverage: Float32Array }
  | { type: "frame"; t: number; row: number };

export type FromWorker = {
  type: "frame";
  t: number;
  row: number; // integer world row the frame was rendered from
  ms: number;
  letters: Uint8Array;
  rgb: Uint8Array;
  halo: Uint8Array;
};

let data: Float32Array | null = null;
let sim: ReturnType<typeof createSim> | null = null;
let halo: ReturnType<typeof createHalo> | null = null;
let coverage: Float32Array = new Float32Array(128);

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === "init") data = new Float32Array(msg.data);
  else if (msg.type === "layout" && data) {
    sim = createSim(data, msg.geometry);
    halo = createHalo(msg.geometry.cols, msg.geometry.rows);
    coverage = msg.coverage;
  } else if (msg.type === "frame" && sim && halo) {
    const t0 = performance.now();
    const row = Math.round(msg.row);
    const f = sim.frame(msg.t, row);
    const letters = f.letters.slice(), rgb = f.rgb.slice();
    const h = halo(letters, rgb, coverage, new Uint8Array(rgb.length));
    const reply: FromWorker = { type: "frame", t: msg.t, row, ms: performance.now() - t0, letters, rgb, halo: h };
    (self as unknown as Worker).postMessage(reply, [letters.buffer, rgb.buffer, h.buffer]);
  }
};
