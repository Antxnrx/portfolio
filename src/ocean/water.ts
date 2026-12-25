// The water itself: the surface seen from below, light shafts that die out
// with depth, marine snow, and the ambient colour of the column.
import { clamp01, FLASH, FOAM, hash, mix, noise, pick, put, ramp, R_FOAM, SEA, SPACE, STONE, step, TQ, type Grid } from "../field/paint.ts";
import { depthAt, type Layer, type World } from "./world.ts";

const RAY = ramp(" .':;|");
const CAUSTIC = ramp(" .-~=");

/** World row of the wavy surface at column c. */
export const surfaceAt = (w: World, c: number, t: number) =>
  w.waterline +
  1.7 * Math.sin(c * 0.07 - t * 0.9) +
  0.8 * Math.sin(c * 0.19 + t * 1.3) +
  2.2 * (noise(c * 0.045 + t * 0.25, 3.3) - 0.5);

export const water: Layer = (g, m) => {
  const { t, top, world: w } = m;
  if (top + g.rows < w.waterline - 6) return;
  const reach = w.viewRows * 1.9; // how far daylight carries
  const base = w.waterline;

  // Shafts are cached per column at the surface and slanted per row.
  for (let c = 0; c < g.cols; c++) {
    const s = surfaceAt(w, c, t);
    const crest = 0.5 + 0.5 * Math.sin(c * 0.23 - t * 1.6 + 3 * noise(c * 0.08, t * 0.3));
    for (let r = Math.max(0, Math.floor(s - top - 1)); r < g.rows; r++) {
      const i = r * g.cols + c;
      const z = r + top - s;
      if (z < -0.6) continue;
      // Below the line the view from above is gone.
      g.letters[i] = SPACE;
      g.rgb[i * 3] = g.rgb[i * 3 + 1] = g.rgb[i * 3 + 2] = 0;
      if (z < 0.9) {
        put(g, c, r, pick(R_FOAM, 0.35 + 0.55 * crest), mix(TQ, FOAM, 0.35 + 0.65 * crest), 0.7 + 0.35 * crest);
        continue;
      }
      const h = hash(c, r + top);
      if (z < 12) {
        // Mirror-bright underside breaking into ripples.
        const k = Math.exp(-z * 0.28) * (0.35 + 0.9 * noise(c * 0.13 - t * 0.6, z * 0.8 + t * 0.35));
        if (k > 0.1 && h < 0.25 + 1.3 * k) {
          put(g, c, r, pick(CAUSTIC, 0.2 + k), mix(SEA, FLASH, k), 0.45 + 0.8 * k);
          continue;
        }
      }
      const fall = 1 - (r + top - base) / reach;
      if (fall > 0) {
        const x = c - z * 0.42;
        const n = noise(x * 0.055 + t * 0.05, 9.1 + t * 0.07) * 0.65 + noise(x * 0.16 - t * 0.09, 4.7) * 0.35;
        const k = step(0.52, 0.8, n) * fall * fall;
        if (k > 0.05 && h < 0.12 + 0.75 * k) {
          put(g, c, r, pick(RAY, 0.15 + k), mix(SEA, FLASH, 0.3 + 0.6 * k), 0.22 + 0.7 * k);
          continue;
        }
      }
    }
  }

  // Marine snow: sinks slowly, thickens with depth.
  for (let r = 0; r < g.rows; r++) {
    const wr = r + top;
    if (wr < base + 4) continue;
    const d = depthAt(w, wr);
    for (let c = 0; c < g.cols; c++) {
      const i = r * g.cols + c;
      if (g.letters[i] !== SPACE) continue;
      const lane = hash(c, 77);
      const h = hash(c, Math.floor(wr - t * (0.4 + 0.9 * lane)));
      if (h > 0.9945 - 0.003 * d) put(g, c, r, h > 0.9985 ? 43 : 46, mix(STONE, TQ, 0.25 + 0.3 * lane), 0.5 + 0.5 * lane);
    }
  }
};

const LIT: readonly (readonly [number, number, number, number])[] = [
  // depth, r, g, b: glow added behind every glyph
  [0, 6, 58, 78],
  [0.08, 3, 42, 66],
  [0.3, 2, 24, 50],
  [0.6, 2, 11, 32],
  [0.85, 1, 4, 15],
  [1, 2, 7, 16],
];

export function ambient(d: number): [number, number, number] {
  let i = 1;
  while (i < LIT.length - 1 && LIT[i][0] < d) i++;
  const a = LIT[i - 1], b = LIT[i];
  const k = clamp01((d - a[0]) / (b[0] - a[0]));
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}

/** Tint the glow buffer with the colour of the water at each depth. */
export function tint(g: Grid, halo: Uint8Array, top: number, w: World, t: number) {
  if (top + g.rows < w.waterline - 4) return;
  const line = new Float32Array(g.cols);
  for (let c = 0; c < g.cols; c++) line[c] = surfaceAt(w, c, t);
  for (let r = 0; r < g.rows; r++) {
    const [ar, ag, ab] = ambient(depthAt(w, r + top));
    for (let c = 0; c < g.cols; c++) {
      if (r + top < line[c]) continue;
      const i = (r * g.cols + c) * 3;
      halo[i] = Math.min(255, halo[i] + ar);
      halo[i + 1] = Math.min(255, halo[i + 1] + ag);
      halo[i + 2] = Math.min(255, halo[i + 2] + ab);
    }
  }
}

