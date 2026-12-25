// A small, round, shy lantern fish: one big soft eye, a closed smile and stubby
// fins that never stop paddling. It carries its own warm light, and the light
// breathing in and out is what makes the rest of it brighter or dimmer.
import { bell, clamp01, FLASH, FOAM, hash, mix, noise, pick, put, ramp, SAND, SEA, SPACE, STONE, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const SKIN = ramp(".:-~+oxO08@");
const TAU = Math.PI * 2;
const LONG = 40; // columns from tail to lure, roughly, at size 1
const BREATH = 7.4; // seconds for the lure to dim and brighten once
const HEART = [" # # ", "#####", " ### ", "  #  "];
const PETAL = "@".charCodeAt(0);

const EYE = { u: 0.12, w: -0.05 };
const STEM = { u: 0.03, w: -0.27 };

/** Dome of the stalk, k = 0 on the forehead to 1 at the lure. */
const stalk = (k: number, end: number) => STEM.w + (end - STEM.w) * k - 0.19 * Math.sin(Math.PI * k);

/** Eyelid: 0 open, 1 closed. A blink now and then, and a slow one when clicked. */
function lid(t: number, poke: number) {
  const u = ((t % 6.3) + 6.3) % 6.3;
  const idle = step(5.6, 5.72, u) * (1 - step(5.8, 5.95, u));
  return Math.max(idle, step(0, 0.25, poke) * (1 - step(0.75, 1.1, poke)));
}

/** Little hearts that leave the lure one after another and fade on the way up. */
function hearts(g: Grid, x: number, y: number, poke: number, dir: number, size: number, lit: number) {
  for (let i = 0; i < 4; i++) {
    const age = poke - 0.15 - i * 0.55;
    if (age <= 0 || age >= 2.9) continue;
    const c = Math.round(x + dir * ((i % 2 ? -7 : 5) - 2 * i) * size + 1.5 * Math.sin(age * 1.8 + i * 2));
    const r = Math.round(y - 5 - age * 4.2);
    const k = step(0, 0.4, age) * (1 - step(1.7, 2.9, age)) * lit;
    if (k < 0.05) continue;
    HEART.forEach((row, j) => {
      for (let n = 0; n < row.length; n++) if (row[n] === "#") put(g, c + n - 2, r + j - 2, PETAL, mix(SAND, FOAM, 0.15 + 0.12 * i), k);
    });
  }
}

/**
 * (x, y) is the body centre, facing 1 looks right and -1 left. reveal sets how
 * brightly the lure burns, 0 dim to 1 full; leave it out and it breathes.
 * The body can always be seen a little. A poke is over by 5 s.
 */
export function angler(g: Grid, p: Pose & { facing?: 1 | -1; reveal?: number }) {
  const L = LONG * p.size, dir = p.facing ?? 1, { t, lit } = p;
  const poke = p.poke ?? Infinity;
  const joy = poke < 5 ? step(0, 0.9, poke) * (1 - step(3, 4.9, poke)) : 0;
  const breath = clamp01(p.reveal ?? 0.5 + 0.5 * Math.sin((TAU * t) / BREATH));
  const glow = Math.max(breath, joy);

  const cy = p.y + 0.6 * p.size * Math.sin(t * 0.8);
  const sway = 0.012 * Math.sin(t * 0.9);
  const lu = 0.4 + sway, lw = -0.33 + 0.01 * Math.sin(t * 1.2);
  // Small round things are snapped to whole cells, or they come out ragged.
  const lureC = Math.round(p.x + dir * lu * L), lureR = Math.round(cy + (lw * L) / 1.5);
  const eyeC = Math.round(p.x + dir * EYE.u * L), eyeR = Math.round(cy + (EYE.w * L) / 1.5);
  const bulb = Math.max(1.6, 2.5 * Math.sqrt(p.size)) + 0.9 * joy;
  const eye = Math.max(2.4, 0.108 * L);
  const shut = lid(t, poke);

  const c0 = Math.max(0, Math.floor(p.x - L * 0.75)), c1 = Math.min(g.cols - 1, Math.ceil(p.x + L * 0.75));
  const r0 = Math.max(0, Math.floor(cy - L * 0.45)), r1 = Math.min(g.rows - 1, Math.ceil(cy + L * 0.28));
  const paddle = Math.sin(t * 2.4), wag = 0.035 * Math.sin(t * 1.9);

  for (let r = r0; r <= r1; r++) {
    const w = ((r - cy) * 1.5) / L;
    for (let c = c0; c <= c1; c++) {
      const u = ((c - p.x) * dir) / L;
      const far = Math.hypot(c - lureC, (r - lureR) * 1.5);
      if (far < bulb) {
        const core = 1 - far / bulb;
        g.letters[r * g.cols + c] = SPACE;
        put(g, c, r, core > 0.35 ? PETAL : 111, mix(SAND, FOAM, 0.75 * core), (0.7 + 0.45 * glow) * lit);
        continue;
      }

      const near = bell(far / (p.size * (17 + 7 * glow)));
      const light = 0.42 + 0.34 * glow + (0.2 + 0.45 * glow) * near;
      const b = Math.hypot(u / 0.33, (w - 0.01) / 0.285);
      let v = 0, k = light, ink: RGB = TQ;

      if (b < 1) {
        g.letters[r * g.cols + c] = SPACE; // solid: hides what is behind
        const ex = (c - eyeC) * dir, ey = (r - eyeR) * 1.5, e = Math.hypot(ex, ey);
        const pu = u + 0.09, pw = w - 0.09 - 0.02 * paddle * clamp01(-pu / 0.1);
        const fin = Math.hypot((pu + 0.06) / 0.085, pw / 0.06);
        const smile = Math.abs(w - 0.15 + 0.06 * ((u - 0.2) / 0.085) ** 2) * L;
        const grin = Math.abs(u - 0.2) < 0.09;
        if (e < eye) {
          if (shut > 0.5) {
            // Closed, the eye is a contented little arch.
            if (Math.abs(ey + 0.5 - 1.6 * (ex / eye) ** 2 * 1.5) > 0.8) continue;
            v = 0.8;
            ink = FOAM;
          } else if (Math.hypot(ex - 0.16 * eye, ey) > Math.max(1.2, 0.62 * eye)) {
            v = 0.66;
            ink = mix(FLASH, FOAM, 0.55);
          } else if (ex > 0.16 * eye && ex < 0.16 * eye + 0.45 * eye && ey < 0 && ey > -0.5 * eye) {
            v = 1; // a big dark pupil with a highlight is what makes the eye soft
            ink = FOAM;
          } else continue;
          k = 0.85 * k + 0.15;
        } else if (e < eye + 0.9) continue;
        else if (grin && smile < 0.8) {
          v = 0.75;
          ink = mix(FLASH, FOAM, 0.7);
          k += 0.15;
        } else if (grin && smile < 1.7) continue;
        else if (fin < 1) {
          v = 0.35 + 0.4 * fin;
          ink = mix(TQ, FLASH, 0.5);
          k *= 1.05;
        } else if (fin < 1.25) continue;
        else {
          const rim = step(0.8, 1, b), soft = noise(u * L * 0.35, w * L * 0.35 + 9);
          const top = clamp01(0.5 - w * 1.8); // darker back, pale tummy
          const spot = top > 0.62 && hash(Math.floor((u * L) / 3), Math.floor((w * L) / 3)) > 0.75 ? 0.22 : 0;
          const blush = bell((u - 0.055) / 0.04) * bell((w - 0.12) / 0.04);
          v = 0.14 + 0.16 * soft + 0.38 * rim + spot + 0.12 * near + 0.35 * blush;
          ink = mix(mix(mix(SEA, TQ, 0.75 - 0.5 * top), STONE, 0.25), FLASH, 0.35 * rim);
          ink = mix(ink, SAND, clamp01(0.45 * near * glow + 0.9 * blush));
          k *= 0.75 + 0.45 * v;
        }
      } else {
        const s = (u - STEM.u) / (lu - STEM.u);
        const slope = (stalk(s + 0.02, lw) - stalk(s, lw)) / (0.02 * (lu - STEM.u));
        const tu = -u - 0.3; // behind the body
        const fan = Math.hypot((tu - 0.09) / 0.1, (w - wag * clamp01(tu * 8)) / 0.13);
        const crest = Math.hypot((u + 0.11) / 0.13, (w + 0.27) / 0.075);
        const foot = Math.hypot((u + 0.05 + 0.02 * paddle) / 0.07, (w - 0.3) / 0.05);
        if (s > 0 && s < 1 && far > bulb + 0.9 && (Math.abs(w - stalk(s, lw)) * L) / Math.hypot(1, slope) < 0.7) {
          v = 0.3 + 0.1 * near;
          ink = mix(TQ, SAND, near);
        } else if (tu > -0.03 && fan < 1) {
          v = 0.25 + 0.2 * fan + 0.2 * Math.cos(Math.atan2(w - wag, tu + 0.05) * 14);
          ink = mix(TQ, FLASH, 0.4 * fan);
        } else if (crest < 1 || foot < 1) {
          v = 0.3 + 0.3 * Math.min(crest, foot) + 0.12 * Math.cos(u * L * 2.1);
          ink = mix(TQ, FLASH, 0.3);
        } else {
          // Specks in the water, warm because the lure is what lights them.
          const near = bell(far / (9 * p.size)) * (0.45 + 0.45 * glow);
          const h = hash(c, r + Math.floor(t * 0.7));
          if (h > 0.93 && near > 0.12) put(g, c, r, h > 0.98 ? 43 : 46, mix(SAND, FOAM, 0.3), near * lit);
          continue;
        }
        g.letters[r * g.cols + c] = SPACE;
      }
      put(g, c, r, pick(SKIN, clamp01(v)), ink, k * lit);
    }
  }
  if (poke < 5) hearts(g, lureC, lureR, poke, dir, p.size, lit);
}

const mid = (g: Grid, t: number, size = 1) => ({ x: g.cols / 2, y: g.rows / 2, size, t, lit: 1 });

export const lab: Record<string, Painter> = {
  angler: (g, { t }) => angler(g, mid(g, t)),
  anglerPoke: (g, { t }) => angler(g, { ...mid(g, t), poke: t % 10 }),
  anglerDim: (g, { t }) => angler(g, { ...mid(g, t), reveal: 0, facing: -1 }),
  anglerSizes: (g, { t }) => {
    angler(g, { ...mid(g, t, 0.5), x: g.cols * 0.15 });
    angler(g, { ...mid(g, t, 1.6), x: g.cols * 0.65 });
  },
};
