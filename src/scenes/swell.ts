// A thin band of live water between sections. `depth` (0..1) calms it and
// darkens it, so each divider reads a little further out to sea than the last.
import { bell, DEEP, FLASH, FOAM, hash, mix, noise, pick, put, R_FOAM, R_MARKS, SEA, TQ } from "../field/paint.ts";
import type { Painter } from "../field/field.ts";

export const swell =
  (depth: number): Painter =>
  (g, { t }) => {
    const calm = 1 - 0.55 * depth;
    const fade = 1 - 0.45 * depth;
    const mid = g.rows * 0.42;
    for (let c = 0; c < g.cols; c++) {
      const surface =
        mid +
        calm *
          (1.1 * Math.sin(c * 0.11 - t * 1.1 + depth * 3) +
            0.6 * Math.sin(c * 0.037 + t * 0.6) +
            1.6 * (noise(c * 0.05 + t * 0.3, depth * 7) - 0.5));
      const crest = 0.5 + 0.5 * Math.sin(c * 0.29 - t * 2.1 + 2 * noise(c * 0.1, t * 0.4));
      for (let r = 0; r < g.rows; r++) {
        const z = r - surface; // > 0 under the surface
        if (z < -0.7) {
          // Spray thrown off the crests, a few cells for a few frames.
          if (z > -2.6 && crest > 0.8 && hash(c, Math.floor(t * 7) + r * 31) > 0.93 - 0.05 * calm)
            put(g, c, r, 46, FLASH, 0.8 * fade);
          continue;
        }
        if (z < 0.7) {
          const k = 0.45 + 0.55 * crest * bell(z);
          if (k < 0.5 && hash(c, r) > 0.6) continue; // broken, not a solid line
          put(g, c, r, pick(R_FOAM, 0.15 + 0.5 * k * calm), mix(TQ, FOAM, crest * calm), fade * (0.35 + 0.55 * k));
          continue;
        }
        const body = Math.exp(-z * 0.33) * (0.45 + 0.55 * noise(c * 0.18 - t * 0.5, r * 0.7 + t * 0.2));
        if (body < 0.2 || hash(c * 3, r) > 0.35 + 0.6 * body) continue;
        put(g, c, r, pick(R_MARKS, 0.1 + 0.8 * body), mix(DEEP, SEA, body), fade * (0.3 + 0.6 * body));
      }
    }
  };
