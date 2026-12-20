// Compares the TS port against frames exported by export_waves_data.py.
// Usage: node scripts/parity.ts <refdir>
import { readFileSync, readdirSync } from "node:fs";
import { createSim, N } from "../src/waves/sim.ts";

const refdir = process.argv[2];
const buf = readFileSync(new URL("../public/data/waves.bin", import.meta.url));
const sim = createSim(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4));

let worst = 1;
for (const file of readdirSync(refdir).filter((f) => f.startsWith("ref_")).sort()) {
  const t = parseFloat(file.slice(4, -4));
  const ref = readFileSync(`${refdir}/${file}`);
  const t0 = performance.now();
  const { letters, rgb } = sim.frame(t);
  const ms = performance.now() - t0;
  let same = 0, big = 0, sum = 0;
  for (let k = 0; k < N; k++) if (letters[k] === ref[k]) same++;
  for (let k = 0; k < N * 3; k++) {
    const d = Math.abs(rgb[k] - ref[N + k]);
    sum += d;
    if (d > 8) big++;
  }
  const match = same / N;
  worst = Math.min(worst, match);
  console.log(`t=${t.toFixed(1)}  letters ${(100 * match).toFixed(3)}%  ` +
    `rgb mean|d| ${(sum / (N * 3)).toFixed(3)}  channels off>8: ${big}  (${ms.toFixed(1)} ms)`);
}
let t0 = performance.now();
for (let i = 0; i < 120; i++) sim.frame(i / 60);
console.log(`avg frame: ${((performance.now() - t0) / 120).toFixed(2)} ms`);
process.exit(worst > 0.995 ? 0 : 1);
