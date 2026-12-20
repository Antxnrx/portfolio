// Runs the simulation and halo off the main thread (~15ms/frame) so
// scrolling and input stay smooth while the waves animate.
import { createSim, N } from "./sim.ts";
import { createHalo } from "./halo.ts";

export type ToWorker =
  | { type: "init"; data: ArrayBuffer }
  | { type: "coverage"; coverage: Float32Array }
  | { type: "frame"; t: number };

export type FromWorker = {
  type: "frame";
  t: number;
  ms: number;
  letters: Uint8Array;
  rgb: Uint8Array;
  halo: Uint8Array;
};

let sim: ReturnType<typeof createSim> | null = null;
let coverage: Float32Array = new Float32Array(128);
const halo = createHalo();

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === "init") sim = createSim(new Float32Array(msg.data));
  else if (msg.type === "coverage") coverage = msg.coverage;
  else if (msg.type === "frame" && sim) {
    const t0 = performance.now();
    const f = sim.frame(msg.t);
    const letters = f.letters.slice(), rgb = f.rgb.slice();
    const h = halo(letters, rgb, coverage, new Uint8Array(N * 3));
    const reply: FromWorker = { type: "frame", t: msg.t, ms: performance.now() - t0, letters, rgb, halo: h };
    (self as unknown as Worker).postMessage(reply, [letters.buffer, rgb.buffer, h.buffer]);
  }
};
