// Bioluminescence for the studio: two jellyfish pulsing through dark water,
// and a field of plankton that lights up around the pointer (or around a slow
// wandering glow when there is no pointer, as on touch screens).
import { bell, DEEP, FLASH, FOAM, hash, mix, noise, pick, put, ramp, SAND, SEA, TQ } from "../field/paint.ts";
import type { Painter } from "../field/field.ts";

const BODY = ramp(" .:o");
const PLANKTON = ramp(".:+*");

export const jelly: Painter = (g, { t, pointer }) => {
  const { cols, rows } = g;
  const lc = pointer.on ? pointer.c : cols * (0.5 + 0.35 * Math.sin(t * 0.21));
  const lr = pointer.on ? pointer.r : rows * (0.5 + 0.3 * Math.sin(t * 0.33 + 1));

  // Plankton: always faintly there, bright near the light.
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const h = hash(c, r);
      if (h < 0.955) continue;
      const near = bell(Math.hypot(c - lc, (r - lr) * 1.5) / 9);
      const tw = 0.5 + 0.5 * Math.sin(t * 1.7 + h * 80);
      const k = 0.08 + 0.25 * tw + 1.1 * near;
      if (k < 0.15) continue;
      put(g, c, r, pick(PLANKTON, near * 0.8 + 0.3 * tw), mix(SEA, near > 0.4 ? FOAM : TQ, near), k);
    }

  for (let i = 0; i < 2; i++) {
    const size = i === 0 ? 1 : 0.72;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.5 + i * 2.1);
    const jx = cols * (i === 0 ? 0.34 : 0.72) + 3 * Math.sin(t * 0.21 + i * 2);
    const jy = rows * (i === 0 ? 0.32 : 0.48) - 2.2 * pulse + 1.5 * Math.sin(t * 0.3 + i);
    const rx = (Math.min(17, cols * 0.19) + 2 * pulse) * size;
    const ry = (Math.min(7, rows * 0.2) - 1.1 * pulse) * size;
    const lit = 0.65 + 0.35 * pulse + 0.6 * bell(Math.hypot(jx - lc, (jy - lr) * 1.5) / 12);
    const ink = i === 0 ? TQ : mix(TQ, SAND, 0.65);

    // Bell: an outlined dome with soft speckle inside.
    for (let r = Math.floor(jy - ry - 1); r <= Math.ceil(jy); r++)
      for (let c = Math.floor(jx - rx - 1); c <= Math.ceil(jx + rx + 1); c++) {
        const dx = (c - jx) / rx, dy = (r - jy) / ry;
        const e = dx * dx + dy * dy;
        if (e > 1.05 || r > jy) continue;
        if (e > 0.72) {
          const code = Math.abs(dx) > 0.7 ? (dx < 0 ? 40 : 41) : dy < -0.6 ? 95 : 126; // ( ) _ ~
          put(g, c, r, code, mix(ink, FOAM, 0.5), lit);
        } else {
          const k = (1 - e) * (0.4 + 0.6 * noise(c * 0.5 + t, r * 0.8));
          if (k > 0.25) put(g, c, r, pick(BODY, k), mix(DEEP, ink, 0.4 + 0.6 * k), lit * (0.4 + 0.5 * k));
        }
      }
    // Skirt: a rippling rim along the bottom of the bell.
    const rim = Math.round(jy);
    for (let c = Math.round(jx - rx); c <= Math.round(jx + rx); c++)
      put(g, c, rim + (Math.sin(c * 0.9 - t * 4) > 0.6 ? 1 : 0), 126, FOAM, lit * 0.8);

    // Tentacles: thin trailing threads that drift and taper, each on its own
    // rhythm, plus two frilly oral arms close to the centre.
    const strands = 6;
    const length = (rows * 0.5 + 4 * pulse) * size;
    const at = (k: number, s: number) => {
      const ox = ((k + 0.5) / strands - 0.5) * 2 * rx * 0.62;
      const amp = 0.4 + s * 0.11;
      return jx + ox * (1 - s / (length * 2.2)) + amp * Math.sin(s * 0.3 - t * (1.6 + 0.3 * hash(k, i)) + k * 1.9 + i);
    };
    for (let k = 0; k < strands; k++) {
      const len = length * (0.7 + 0.3 * hash(k, i + 4));
      for (let s = 1; s < len; s++) {
        if (hash(k * 13 + s, i) > 0.92) continue; // threads break up, like they catch the light
        const x = at(k, s), slope = at(k, s + 1) - x;
        const code = slope > 0.45 ? 92 : slope < -0.45 ? 47 : slope > 0.15 ? 41 : slope < -0.15 ? 40 : 124; // \ / ) ( |
        const fade = 1 - s / len;
        put(g, x, rim + s, code, mix(SEA, ink, fade), lit * (0.15 + 0.7 * fade));
      }
    }
    for (const side of [-1, 1]) {
      const len = length * 0.45;
      for (let s = 1; s < len; s++) {
        const x = jx + side * (1.2 + 0.6 * Math.sin(s * 0.7 - t * 2 + side)) + 0.3 * s * Math.sin(t * 0.8 + side);
        const fade = 1 - s / len;
        put(g, x, rim + s, s % 2 ? 126 : 58, mix(ink, FOAM, 0.5 * fade), lit * (0.3 + 0.6 * fade)); // ~ :
      }
    }
  }

  // A faint ring where the light is, so the pointer feels felt.
  if (pointer.on)
    for (let s = 0; s < 20; s++) {
      const q = (s / 20) * Math.PI * 2 + t;
      put(g, lc + Math.cos(q) * 4, lr + (Math.sin(q) * 4) / 1.5, 46, FLASH, 0.5);
    }
};
