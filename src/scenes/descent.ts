// A water column beside the log that deepens as you read down it: light
// rays fade out, bubbles rise faster, and bioluminescence takes over near
// the bottom. A depth gauge tracks the scroll.
import { bell, DEEP, FLASH, FOAM, hash, mix, pick, put, ramp, SEA, STONE, step, text, TQ } from "../field/paint.ts";
import type { Painter } from "../field/field.ts";

const RAY = ramp(" .':|");
const BUBBLE = ramp(".oO0");

export const descent: Painter = (g, { t, progress: p }) => {
  const { cols, rows } = g;
  const surfaceLight = 1 - step(0, 0.65, p);
  const dark = step(0.45, 1, p);

  // Light rays slanting down from the surface; they fade with depth.
  if (surfaceLight > 0.02)
    for (let i = 0; i < 5; i++) {
      const x0 = cols * (0.1 + 0.8 * hash(i, 1)) + 2.5 * Math.sin(t * 0.25 + i * 2);
      const slant = 0.18 + 0.12 * hash(i, 2);
      for (let r = 0; r < rows; r++) {
        const fall = Math.exp(-r / (rows * (0.25 + 0.4 * surfaceLight)));
        for (let c = 0; c < cols; c++) {
          const k = bell((c - x0 - r * slant) / (1 + r * 0.06)) * fall * surfaceLight;
          if (k > 0.1 && hash(c, r + ((t * 3) | 0)) < 0.3 + k) put(g, c, r, pick(RAY, k), mix(SEA, FLASH, k), 0.3 + 0.7 * k);
        }
      }
    }

  // Marine snow sinking.
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (hash(c, Math.floor(r - t * 0.8)) > 0.992) put(g, c, r, 46, STONE, 0.6 + 0.4 * dark);

  // Bioluminescence, only in the deep.
  if (dark > 0)
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const h = hash(c * 5, r * 3);
        if (h < 0.985) continue;
        const pulse = 0.5 + 0.5 * Math.sin(t * (0.8 + 1.5 * hash(r, c)) + h * 90);
        put(g, c, r, pulse > 0.8 ? 42 : 43, mix(TQ, FOAM, pulse * 0.4), dark * (0.2 + 0.9 * pulse));
      }

  // Bubbles rising, each wobbling, faster the deeper you are.
  const lanes = Math.max(6, Math.round(cols / 3));
  for (let j = 0; j < lanes; j++) {
    const speed = (3 + 5 * hash(j, 7)) * (1 + 1.5 * p);
    const y = rows + 2 - ((t * speed + hash(j, 9) * (rows + 6)) % (rows + 6));
    const x = hash(j, 11) * (cols - 2) + 1 + 0.9 * Math.sin(t * 2 + j);
    const size = hash(j, 13);
    put(g, x, y, pick(BUBBLE, size), mix(FLASH, FOAM, size), 0.55 + 0.5 * size);
    if (size > 0.4) put(g, x + (Math.sin(t * 3 + j) > 0 ? 1 : -1), y + 1.6, 46, FLASH, 0.4);
  }

  // Depth gauge on the right edge: ticks plus a live readout.
  const depth = Math.round(12 + p * 328);
  for (let r = 1; r < rows - 1; r++) put(g, cols - 1, r, r % 4 === 0 ? 43 : 58, STONE, r % 4 === 0 ? 1.1 : 0.6);
  const mark = Math.round(1 + p * (rows - 3));
  put(g, cols - 2, mark, 60, TQ, 1.2); // '<'
  const label = `-${String(depth).padStart(3, "0")}m`;
  text(g, Math.max(0, cols - 3 - label.length), mark, label, mix(TQ, FOAM, 0.4), 1.1);
  text(g, 0, rows - 1, p > 0.97 ? "keep going" : "descending", mix(DEEP, STONE, 0.6), 1.6);
};
