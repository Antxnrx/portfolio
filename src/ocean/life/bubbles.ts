// Strings of bubbles that wobble up towards the surface and grow as they rise.
import { FLASH, FOAM, hash, mix, pick, put, ramp, type Grid } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const SIZES = ramp(".:oO0");

/** A column of bubbles rising `height` rows from (x, y). */
export function bubbles(g: Grid, p: Pose & { height: number; count?: number }) {
  const n = p.count ?? 14, seed = p.seed ?? 0;
  for (let i = 0; i < n; i++) {
    const speed = 5 + 5 * hash(i, seed + 1);
    const up = (p.t * speed + hash(i, seed + 2) * p.height) % p.height;
    const k = up / p.height;
    const x = p.x + (1 + 3 * k) * p.size * Math.sin(p.t * 1.7 + i * 2.4 + up * 0.18) + 5 * (hash(i, seed + 3) - 0.5) * p.size;
    const fade = Math.min(1, k * 8) * Math.min(1, (1 - k) * 4);
    const s = 0.25 * hash(i, seed + 4) + 0.7 * k;
    put(g, x, p.y - up, pick(SIZES, s), mix(FLASH, FOAM, s), p.lit * fade * (0.5 + 0.5 * s));
  }
}

export const lab: Record<string, Painter> = {
  bubbles: (g, { t }) => bubbles(g, { x: g.cols / 2, y: g.rows - 2, size: 1, t, lit: 1, height: g.rows - 4, count: 24 }),
};
