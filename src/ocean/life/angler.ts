// An anglerfish. Most of the time there is only its lure, a small friendly
// light in the dark. Now and then the light swells and shows who is holding it.
import { bell, clamp01, DEEP, FLASH, FOAM, hash, mix, noise, pick, put, ramp, SPACE, STONE, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const SKIN = ramp(".,:;+xoO08@");
const TAU = Math.PI * 2;
const LONG = 40; // body length in columns at size 1
const DARK = 6, SHOWN = 3; // seconds

/** 0 while only the lure shows, easing up to 1 and back for each reveal. */
function cycle(t: number) {
  const u = ((t % (DARK + SHOWN)) + DARK + SHOWN) % (DARK + SHOWN);
  return step(DARK, DARK + 0.9, u) * (1 - step(DARK + SHOWN - 0.9, DARK + SHOWN, u));
}

/** The stalk, from the forehead (k = 0) up and over to the lure (k = 1). */
const stalkU = (k: number) => 0.12 + 0.5 * k;
const stalkW = (k: number) => -0.3 - 0.36 * Math.sin(Math.PI * 0.74 * k) + 0.1 * k * k;

/**
 * (x, y) is the body centre, facing 1 looks right and -1 left. reveal runs
 * from 0, only the lure, to 1, body lit; leave it out to run the cycle.
 */
export function angler(g: Grid, p: Pose & { facing?: 1 | -1; reveal?: number }) {
  const L = LONG * p.size, dir = p.facing ?? 1, { t, lit } = p;
  const show = clamp01(p.reveal ?? cycle(t));
  const cy = p.y + 0.6 * p.size * Math.sin(t * 0.8);
  const c0 = Math.max(0, Math.floor(p.x - L * 0.85)), c1 = Math.min(g.cols - 1, Math.ceil(p.x + L * 0.85));
  const r0 = Math.max(0, Math.floor(cy - L * 0.56)), r1 = Math.min(g.rows - 1, Math.ceil(cy + L * 0.32));
  if (c0 > c1 || r0 > r1) return;

  const sway = 0.018 * Math.sin(t * 1.3);
  const lu = stalkU(1) + sway, lw = stalkW(1) + 0.012 * Math.sin(t * 1.9);
  const pulse = 0.7 + 0.3 * Math.sin((TAU * t) / 3.7);
  const bulb = Math.max(1.6, 2.5 * Math.sqrt(p.size));
  const carry = 18 * p.size * (1 + 0.55 * show); // how far the light reaches
  const gape = 0.17 + 0.012 * Math.sin(t * 1.1); // it breathes through that mouth
  const pitch = Math.max(3, 0.078 * L), tooth = Math.max(3, 0.13 * L);
  const eyeR = Math.max(1.6, 0.058 * L);
  // Snapped to whole cells, or so small a circle would come out ragged.
  const eyeC = Math.round(p.x + dir * 0.1 * L), eyeRow = Math.round(cy - (0.17 * L) / 1.5);
  const lureC = Math.round(p.x + dir * lu * L), lureR = Math.round(cy + (lw * L) / 1.5);

  for (let r = r0; r <= r1; r++) {
    const w = ((r - cy) * 1.5) / L;
    for (let c = c0; c <= c1; c++) {
      const u = ((c - p.x) * dir) / L;
      const far = Math.hypot(c - lureC, (r - lureR) * 1.5);
      if (far < bulb) {
        g.letters[r * g.cols + c] = SPACE;
        put(g, c, r, far < bulb * 0.65 ? 64 : 111, mix(FLASH, FOAM, 0.6 * pulse), (0.75 + 0.5 * pulse) * lit);
        continue;
      }

      // Light is what makes anything here visible: near the lure first.
      const near = bell(far / carry);
      const light = show * (0.42 + 0.95 * near) * (0.8 + 0.2 * pulse);

      let v = 0, ink: RGB = STONE, k = light, hollow = false;
      const b = Math.hypot(u / 0.42, w / 0.33);
      const jaw = Math.hypot((u - 0.27) / 0.23, (w - 0.15) / 0.16); // the underbite
      const snout = Math.hypot((u - 0.24) / 0.19, (w + 0.14) / 0.13);
      const edge = Math.min(b, jaw, snout);
      const mu = (u - 0.4) / 0.24, mw = (w + 0.01 + 0.16 * (u - 0.4)) / gape;
      const m = Math.hypot(mu, mw);
      const eye = Math.hypot(c - eyeC, (r - eyeRow) * 1.5);

      if (edge < 1) {
        if (m < 1) {
          // Teeth hang from the lips into the black, never past the body edge.
          const saw = Math.abs((((u * L) / pitch) % 1 + 1.25) % 1 - 0.5) * 2;
          const gap = (Math.sqrt(1 - mu * mu) - Math.abs(mw)) * gape * L;
          const long = tooth * (0.75 + 0.25 * hash(Math.floor((u * L) / pitch), mw < 0 ? 1 : 2));
          if (gap < long * saw) {
            v = 0.72 + 0.2 * (1 - gap / long);
            ink = FOAM;
            k = light * 1.25;
          } else hollow = true;
        } else if (eye < eyeR) {
          // One tiny eye, fixed on its own lure.
          const pupil = Math.hypot(c - eyeC - (eyeR > 3 ? dir : 0), (r - eyeRow) * 1.5) < Math.max(0.6, 0.45 * eyeR);
          if (pupil) hollow = true;
          else {
            v = 0.85;
            ink = FOAM;
            k = 0.2 * show + light;
          }
        } else if (eye < eyeR + 1.2) hollow = true;
        else {
          const lip = bell(((m - 1) * gape * L) / 1.5);
          const rough = noise(u * L * 0.55, w * L * 0.55 + 9);
          const wart = hash(Math.round(u * L), Math.round(w * L)) > 0.94 ? 0.25 : 0;
          const rim = step(0.8, 1, edge);
          v = 0.1 + 0.3 * rough + 0.25 * rim + 0.4 * lip + wart + 0.2 * near;
          ink = mix(mix(DEEP, STONE, 0.6 + 0.4 * rough), TQ, clamp01(0.12 + 0.4 * near + 0.3 * rim + 0.35 * lip));
          k = light * (0.75 + 0.7 * v);
          // Side fin, paddling.
          const fu = (u + 0.13) / 0.12, fw = (w - 0.08 - 0.05 * Math.sin(t * 3) * -fu) / 0.075;
          const fin = Math.hypot(fu, fw);
          if (fin < 1) {
            v = 0.3 + 0.45 * (0.5 + 0.5 * Math.cos(Math.atan2(fw, 1 - fu) * 12)) * fin;
            ink = mix(STONE, TQ, 0.4);
            k = light * 1.3;
          }
        }
      } else {
        const s = clamp01((u - 0.12) / (lu - 0.12));
        const line = stalkW(s) + (lw - stalkW(1)) * s;
        const slope = (stalkW(s + 0.02) - stalkW(s)) / (0.02 * (lu - 0.12));
        const stem = (Math.abs(w - line) * L) / Math.hypot(1, slope);
        const back = -u - 0.36;
        const wag = 0.05 * Math.sin(t * 2.2) * clamp01(back * 4);
        const ray = 0.5 + 0.5 * Math.cos(((w - wag) / (0.07 + Math.max(0, back))) * 16);
        if (u > 0.12 && u < lu && stem < 0.7 && far > bulb + 0.9) {
          v = 0.22 + 0.16 * near;
          ink = mix(STONE, FLASH, 0.3 + 0.6 * near);
          // The last stretch is lit by the lure even in the dark.
          k = Math.max(light, 0.75 * pulse * bell(far / (6 * p.size)));
        } else if (back > 0 && back < 0.24 - 0.03 * ray && Math.abs(w - wag) < 0.05 + 0.5 * Math.max(0, back - 0.05)) {
          v = 0.25 + 0.4 * ray;
          ink = mix(STONE, TQ, 0.3);
          k = light * 1.4;
        } else if (u < -0.06 && u > -0.34 && w < 0 && w > -0.33 * Math.sqrt(1 - (u / 0.42) ** 2) - 0.07 - 0.03 * Math.cos(u * 90)) {
          v = 0.4; // spiny back fin
          ink = mix(STONE, TQ, 0.3);
          k = light * 1.2;
        } else {
          // Specks in the water that only show because of the lure.
          const h = hash(c, r + Math.floor(t * 0.7));
          const glow = bell(far / (9 * p.size)) * pulse;
          if (h > 0.93 && glow > 0.12) put(g, c, r, h > 0.98 ? 43 : 46, mix(TQ, FLASH, glow), glow * lit);
          continue;
        }
      }
      // The body dissolves in and out cell by cell instead of popping.
      if (k < 0.04 || (k === light && show < 0.35 && hash(c + 5, r) > show * 3)) continue;
      g.letters[r * g.cols + c] = SPACE;
      if (!hollow) put(g, c, r, pick(SKIN, clamp01(v)), ink, k * lit);
    }
  }
}

const mid = (g: Grid, t: number, size = 1) => ({ x: g.cols / 2, y: g.rows / 2, size, t, lit: 1 });

export const lab: Record<string, Painter> = {
  angler: (g, { t }) => angler(g, mid(g, t)),
  anglerLit: (g, { t }) => angler(g, { ...mid(g, t), reveal: 1, facing: -1 }),
  anglerSizes: (g, { t }) => {
    angler(g, { ...mid(g, t, 0.5), x: g.cols * 0.15, reveal: 1 });
    angler(g, { ...mid(g, t, 1.6), x: g.cols * 0.65, reveal: 1 });
  },
};
