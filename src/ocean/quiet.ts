// Text stays readable because the ocean goes calm behind it: ink is dimmed
// inside each text box with a soft edge, so creatures pass behind the words.
import type { Grid } from "../field/paint.ts";
import type { Box } from "./world.ts";

const FEATHER = 7; // cells of falloff around a box
const FLOOR = 0.16; // brightness left directly behind text

export function quieten(g: Grid, top: number, boxes: Box[]) {
  const mask = new Float32Array(g.cols * g.rows).fill(1);
  for (const b of boxes) {
    const t = b.top - top, u = b.bottom - top;
    if (u + FEATHER < 0 || t - FEATHER > g.rows) continue;
    const r0 = Math.max(0, Math.floor(t - FEATHER)), r1 = Math.min(g.rows - 1, Math.ceil(u + FEATHER));
    const c0 = Math.max(0, Math.floor(b.left - FEATHER)), c1 = Math.min(g.cols - 1, Math.ceil(b.right + FEATHER));
    for (let r = r0; r <= r1; r++) {
      const dy = Math.max(0, t - r, r - u) * 1.5;
      for (let c = c0; c <= c1; c++) {
        const d = Math.hypot(Math.max(0, b.left - c, c - b.right), dy) / FEATHER;
        if (d >= 1) continue;
        const k = FLOOR + (1 - FLOOR) * d * d * (3 - 2 * d);
        const i = r * g.cols + c;
        if (k < mask[i]) mask[i] = k;
      }
    }
  }
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 1) continue;
    g.rgb[i * 3] *= mask[i];
    g.rgb[i * 3 + 1] *= mask[i];
    g.rgb[i * 3 + 2] *= mask[i];
  }
}
