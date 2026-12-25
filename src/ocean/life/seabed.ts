// The seabed: rippled sand under near-black water, where the page ends.
// The floor is shaded once into a stamp. Only its few sparkles move.
import { bell, clamp01, DEEP, EMBER, FOAM, hash, mix, noise, pick, put, ramp, SAND, STONE, step, type Grid } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";
import { blit, brainCoral, stamp, staghorn } from "./reef.ts";

const GRAIN = ramp(".,:;~=+oxO");

/** Rows from the average sand line to the sand at column c. Negative is higher. */
export const sandAt = (c: number) =>
  7 * (noise(c * 0.021 + 4, 1.7) - 0.5) + 2.4 * (noise(c * 0.055, 8.2) - 0.5) + 0.7 * (noise(c * 0.19, 5.1) - 0.5);

/** Two nearer dunes in front of the far one: rows below the far edge where each begins. */
const DUNES = [
  (c: number) => 6 + 9 * noise(c * 0.018 + 31, 4.4) + 1.2 * noise(c * 0.09, 6.6),
  (c: number) => 17 + 12 * noise(c * 0.015 + 57, 7.9) + 1.5 * noise(c * 0.08, 3.3),
];

/** A full-width sand floor. y is the average sand line, `depth` the rows of sand below it. */
export function seabed(g: Grid, p: Pose & { depth: number }) {
  const { t, depth } = p;
  if (p.y - 6 > g.rows || p.y + depth < 0) return;
  const cols = g.cols, cx = cols / 2, over = 6;
  const s = stamp(`sand ${cols} ${depth}`, cols, Math.ceil(depth) + over, 0, over, (c, r, dot) => {
    const d = r - sandAt(c);
    if (d < 0) return;
    const x = c - cx;
    const near = clamp01(d / Math.max(12, depth));
    // The dune this cell lies on, how far below its brow, and how soon the next one starts.
    let ridge = 0, next = 99, dune = 0;
    for (const line of DUNES) {
      const at = line(c) - sandAt(c) * 0.6;
      if (d >= at) (ridge = at), dune++;
      else {
        next = at - d;
        break;
      }
    }
    const e = d - ridge;
    // Ripples run obliquely across each dune and close up towards its brow, as they would on a flat floor.
    const lambda = 15 + 9 * near;
    const f = (x + 26 * noise(0.035 * x + 50 + dune * 9, 0.09 * r)) / lambda + (5 - dune) * Math.log(1 + e * 0.075);
    const u = f - Math.floor(f);
    const crest = 0.12 + 0.58 * (0.5 - 0.5 * Math.cos(2 * Math.PI * u ** 1.15));
    // Broad dunes: pools of light and shadow that break up the pattern.
    const swell = 0.45 + 0.9 * noise(x * 0.03 + 11, r * 0.11 + 3);
    const side = 1 - 0.7 * step(0.55, 1.05, Math.abs(x) / cx);
    const far = step(-1, 9, d);
    const v = clamp01(crest * swell * (0.55 + 0.45 * far) + 0.3 * bell((e - 0.5) / 1.1) - 0.3 * bell(next / 2.5) + 0.16 * (hash(c, r) - 0.5));
    const lost = 1 - (0.35 + 0.65 * far) * side;
    dot(pick(GRAIN, v * 1.15), mix(mix(EMBER, SAND, clamp01(v * 1.5 - 0.1)), DEEP, 0.75 * lost), (0.26 + 0.7 * v) * (1 - 0.45 * lost));
    // Pebbles: one candidate per 9 x 4 block, bigger when nearer.
    const bx = Math.floor(c / 9), by = Math.floor(r / 4);
    if (hash(bx, by + 300) < 0.13 && d > 2) {
      const q = Math.hypot(c - bx * 9 - 4 - 2 * hash(bx, by), (r - by * 4 - 1.7) * 1.5) / (0.9 + 1.7 * near);
      if (q < 1) {
        const top = clamp01(0.75 - 0.3 * (r - by * 4 - 1.7) - 0.4 * q);
        dot(pick(GRAIN, 0.4 + 0.6 * top), mix(STONE, SAND, 0.3 * top), (0.4 + 0.7 * top) * (1 - 0.5 * lost));
      }
    }
  });
  blit(g, s, 0, p.y, p.lit);

  // Grains of quartz that catch the light, one at a time.
  for (let i = 0; i < cols / 12; i++) {
    const beat = t / (3 + 3 * hash(i, 61)) + hash(i, 62), n = Math.floor(beat);
    const c = Math.floor(hash(i, n + 63) * cols), d = 2 + hash(i, n + 64) * (depth - 3);
    const k = Math.sin(Math.PI * (beat - n)) ** 6;
    if (k > 0.15) put(g, c, Math.floor(p.y + sandAt(c) + d), k > 0.6 ? 43 : 46, mix(SAND, FOAM, k), p.lit * 0.85 * k);
  }
}

export const lab: Record<string, Painter> = {
  seabed: (g, { t }) => {
    const depth = 34, y = g.rows - depth;
    seabed(g, { x: 0, y, size: 1, t, lit: 1, depth });
  },
  seabedPlanted: (g, { t }) => {
    const depth = 34, y = g.rows - depth;
    seabed(g, { x: 0, y, size: 1, t, lit: 0.8, depth });
    const a = Math.round(g.cols * 0.2), b = Math.round(g.cols * 0.8);
    brainCoral(g, { x: a, y: y + sandAt(a) + 6, size: 0.8, t, lit: 0.6 });
    staghorn(g, { x: b, y: y + sandAt(b) + 5, size: 0.8, t, lit: 0.6 });
  },
};
