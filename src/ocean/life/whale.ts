// A humpback whale from the side: the rarest visitor on the page. It is mostly
// a dim, soft mass with one thin line of surface light along its back, so it
// feels vast instead of bright. The body is an implicit shape in its own frame
// (nose forward, back up) and a slow wave runs down its rear half into the
// flukes. Clicked, it sings: three rings of light leave its head.
import { bell, clamp01, DEEP, FLASH, FOAM, hash, mix, noise, pick, put, ramp, SAND, SEA, SPACE, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const SKIN = ramp(".:-~+=xoO08@");
const RING = ramp("..:~+");
const TAU = Math.PI * 2;
const LENGTH = 190; // columns from nose to fluke tips at size 1
const BEAT = 7; // seconds per tail stroke
const SWEEP = 11; // seconds per sweep of the long fins
const TAIL = 0.89; // where the body ends and the flukes begin, in lengths
const RING_STARTS = [0, 0.8, 1.6] as const;
const RING_LIFE = 5; // seconds, so the last ring is gone by 6.6

/** Smooth curve through (x, y) knots, sampled once into a table over 0..1. */
const N = 256;
function curve(knots: readonly (readonly [number, number])[]) {
  const out = new Float32Array(N + 2);
  const last = knots.length - 1;
  for (let i = 0, k = 0; i < out.length; i++) {
    const x = Math.min(1, i / N);
    while (k < last - 1 && x > knots[k + 1][0]) k++;
    const [x0, y0] = knots[k], [x1, y1] = knots[k + 1];
    const before = knots[Math.max(0, k - 1)], after = knots[Math.min(last, k + 2)];
    const m0 = (y1 - before[1]) / (x1 - before[0]), m1 = (after[1] - y0) / (after[0] - x0);
    const w = x1 - x0, q = (x - x0) / w, q2 = q * q, q3 = q2 * q;
    out[i] = (2 * q3 - 3 * q2 + 1) * y0 + (q3 - 2 * q2 + q) * w * m0 + (3 * q2 - 2 * q3) * y1 + (q3 - q2) * w * m1;
  }
  return out;
}
const read = (table: Float32Array, u: number) => {
  const f = clamp01(u) * N, i = f | 0;
  return table[i] + (table[i + 1] - table[i]) * (f - i);
};

// Heights are in body lengths, up is positive, u runs 0 at the nose to 1 at the tail.
const BACK = curve([[0, 0.002], [0.015, 0.016], [0.06, 0.029], [0.14, 0.044], [0.22, 0.063], [0.32, 0.081], [0.44, 0.088], [0.56, 0.08], [0.655, 0.069], [0.7, 0.078], [0.725, 0.076], [0.75, 0.052], [0.84, 0.034], [0.93, 0.021], [1, 0.017]]);
const KEEL = curve([[0, -0.004], [0.015, -0.022], [0.06, -0.046], [0.14, -0.075], [0.23, -0.096], [0.33, -0.104], [0.44, -0.097], [0.56, -0.076], [0.68, -0.052], [0.8, -0.032], [0.92, -0.018], [1, -0.014]]);
/** The mouth, then behind the jaw corner the border of the pale belly. */
const LIP = curve([[0, -0.001], [0.07, 0.003], [0.15, 0], [0.21, -0.012], [0.25, -0.03], [0.34, -0.034], [0.48, -0.038], [0.6, -0.046], [0.7, -0.05], [1, -0.03]]);
const JAW = 0.25; // the mouth ends here
const EYE = [0.262, -0.014] as const;

/** Barnacles and the knobs on the head: u, height from keel (0) to back (1). */
const KNOBS = [[0.035, 0.8], [0.07, 0.84], [0.105, 0.82], [0.14, 0.86], [0.18, 0.84], [0.05, 0.3], [0.09, 0.36], [0.13, 0.4]] as const;
const BARNACLES = [[0.028, 0.2], [0.04, 0.12], [0.3, 0.72], [0.312, 0.68], [0.5, 0.83], [0.69, 0.8], [0.88, 0.6]] as const;

/** Tail stroke at u, in lengths. The delay along u makes the wave travel back. */
function stroke(u: number, t: number) {
  const k = u < 0.35 ? 0 : (u - 0.35) / 0.65;
  return (0.004 + 0.05 * k * k) * Math.sin((TAU * t) / BEAT - 2.6 * u);
}

/** One long fin from (s, y), hanging down and back. Returns brightness, or -1 outside. */
function fin(s: number, y: number, rootS: number, rootY: number, angle: number, bend: number, long: number, minHalf: number) {
  const ds = s - rootS, dy = rootY - y;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const a = (ds * cos + dy * sin) / long;
  if (a < -0.04 || a > 1) return -1;
  // The tip trails the root, so the blade curves as it sweeps.
  const e = dy * cos - ds * sin + bend * long * a * a;
  // Knobs along the leading edge are the humpback's signature.
  const lead = 0.03 * Math.pow(1 - a * a, 0.6) + 0.0035 * Math.sin(a * 38) * (1 - a);
  const trail = 0.036 * Math.pow(Math.max(0, 1 - a), 0.75) * step(-0.3, 0.3, a);
  if (e > Math.max(lead, minHalf) || e < -Math.max(trail, minHalf)) return -1;
  const edge = bell((Math.max(lead, minHalf) - e) / Math.max(0.007, minHalf));
  return 0.17 + 0.1 * a + 0.5 * edge * (0.45 + 0.55 * step(0, 0.35, a));
}

/** (x, y) is the body centre. heading is radians: 0 swims right, PI swims left. */
export function whale(g: Grid, p: Pose & { heading?: number }) {
  const L = LENGTH * p.size, heading = p.heading ?? 0;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const flip = cos < 0 ? -1 : 1; // mirrored, never upside down
  const poke = p.poke ?? Infinity;
  const singing = poke >= 0 && poke < 7;

  // Bounding box of the leaning body, flukes and fins included.
  const midY = 0.075 * L * flip, halfX = 0.53 * L, halfY = 0.265 * L; // the fins hang below
  const bx = p.x - midY * sin, by = p.y + (midY * cos) / 1.5;
  const ex = halfX * Math.abs(cos) + halfY * Math.abs(sin), ey = (halfX * Math.abs(sin) + halfY * Math.abs(cos)) / 1.5;
  const c0 = Math.max(0, Math.floor(bx - ex)), c1 = Math.min(g.cols - 1, Math.ceil(bx + ex));
  const r0 = Math.max(0, Math.floor(by - ey)), r1 = Math.min(g.rows - 1, Math.ceil(by + ey));

  if (c0 <= c1 && r0 <= r1) {
    const t = p.t, glow = singing ? step(0, 0.6, poke) * (1 - step(3.5, 6.9, poke)) : 0;
    const lit = p.lit * (1 + 0.4 * glow);
    const cell = 1.5 / L; // one row, in lengths

    // The tail end carries the flukes, tilted the way the body leaves it.
    const endY = stroke(1, t) + 0.001;
    const slope = (stroke(1, t) - stroke(0.94, t)) / (0.06 * TAIL);
    // Flukes are flat blades. Their roll and pitch show us a little of the top.
    const pitch = Math.cos((TAU * t) / BEAT - 2.9);
    const spanY = 0.07 + 0.016 * pitch;

    const sweep = Math.sin((TAU * t) / SWEEP), late = Math.sin((TAU * t) / SWEEP - 0.9);
    const nearAngle = 0.98 + 0.2 * sweep, nearBend = 0.3 + 0.12 * late;
    const farAngle = 1.15 - 0.16 * late, farBend = 0.26;
    const minHalf = 0.5 * cell;
    const shoulder = stroke(0.34, t);

    // As many grooves as the rows can carry, or they turn to noise.
    const grooves = Math.max(1.5, Math.min(6, (0.06 / cell) / 2.1));

    for (let r = r0; r <= r1; r++) {
      const dy = (r - p.y) * 1.5;
      for (let c = c0; c <= c1; c++) {
        const dx = c - p.x;
        const s = 0.5 - (dx * cos + dy * sin) / L; // 0 nose .. 1 fluke tips
        const y = (-(dy * cos - dx * sin) * flip) / L; // up
        if (s < -0.01 || s > 1.04) continue;

        let v = -1, ink: RGB = SEA, k = 1;

        const u = s / TAIL, Y = y - stroke(u, t);
        if (u >= 0 && u <= 1) {
          let top = read(BACK, u);
          const keel = read(KEEL, u);
          if (u < 0.19) top += 0.0028 * Math.max(0, Math.sin(u * 175)) * step(0, 0.03, u);
          if (Y <= top && Y >= keel) {
            const lip = read(LIP, u), h = (Y - keel) / (top - keel);
            const rim = bell((top - Y) / (1.05 * cell));
            const pale = step(lip + 0.5 * cell, lip - 0.5 * cell, Y) * (1 - step(0.6, 0.8, u));
            // Light ripples on the back: thin bright seams between two drifting noises.
            const seam = noise(s * 34 + t * 0.16, y * 52 + 20) - noise(s * 27 - t * 0.12 + 50, y * 44 + 60);
            const ripple = bell(seam / 0.09) * step(0.42, 0.95, h);
            v = 0.07 + 0.13 * h * h + 0.2 * ripple + 0.04 * hash(c, r);
            ink = mix(DEEP, SEA, 0.42 + 0.35 * h + 0.3 * ripple);
            k = 0.72 + 0.2 * h + 0.35 * ripple;
            if (pale > 0) {
              const w = (Y - keel) / Math.max(1e-4, lip - keel);
              const line = 0.5 + 0.5 * Math.cos(TAU * grooves * w);
              const run = 1 - step(0.5, 0.66, u); // the grooves end at the navel
              const soft = 0.24 + 0.3 * line * run - 0.1 * run;
              v += (soft - v) * pale;
              ink = mix(ink, mix(SEA, FOAM, 0.32 + 0.2 * line * run), pale * 0.85);
              k += (0.5 + 0.3 * line * run - k) * pale;
            }
            if (u < JAW) {
              // The mouth is a dark seam with a faint lit lower lip.
              const gap = (Y - lip) / cell;
              const seamline = bell(gap / 0.5), under = bell((gap + 1.1) / 0.6);
              v = v * (1 - 0.8 * seamline) + 0.22 * under;
              k *= 1 - 0.6 * seamline;
            }
            // A breath of light from below keeps the tail stock from sinking into the dark.
            const under = bell((Y - keel) / (0.8 * cell)) * step(0.4, 0.7, u);
            v += 0.5 * rim + 0.14 * under;
            k += 0.25 * under;
            ink = mix(ink, mix(TQ, FLASH, 0.6), rim * 0.85);
            k += 0.3 * rim;
          }
        }

        if (v < 0 && s > 0.8) {
          // Undo the skew: b runs from the near tip (-1) to the far tip (1).
          const fs = s - TAIL + 0.012, fy = y - endY - slope * fs;
          const b = fy / spanY, e = Math.abs(b);
          if (e < 1) {
            // Seen from behind and above: the far blade reaches back, the near one
            // comes towards us, so the tail lies flat instead of standing like a fish's.
            const a = fs - 0.035 * e - 0.04 * b;
            const lead = 0.022 * e * e, trail = 0.066 * Math.pow(1 - e, 0.6) - 0.022 * bell(e / 0.14);
            if (a >= lead - 0.2 * cell && a <= lead + Math.max(trail, 0.9 * cell)) {
              const edge = bell((a - lead) / (0.9 * cell));
              v = 0.16 + 0.1 * e + 0.4 * edge;
              ink = mix(mix(DEEP, SEA, 0.65), mix(TQ, FLASH, 0.6), 0.75 * edge);
              k = (b > 0 ? 0.8 : 0.95) + 0.2 * edge;
            }
          }
        }

        // The far fin only shows where the body does not hide it.
        if (v < 0 && y < 0) {
          const f = fin(s, y - shoulder, 0.25, -0.07, farAngle, farBend, 0.2, minHalf);
          if (f >= 0) {
            v = f * 0.7;
            ink = mix(DEEP, SEA, 0.4 + 0.5 * f);
            k = 0.65;
          }
        }
        if (y < 0 && s > 0.27) {
          const f = fin(s, y - shoulder, 0.315, -0.045, nearAngle, nearBend, 0.31, minHalf);
          if (f >= 0) {
            v = f;
            ink = mix(mix(DEEP, SEA, 0.8), FOAM, clamp01(1.15 * f - 0.1));
            k = 0.7 + 0.45 * f;
          } else if (v >= 0 && fin(s - 0.008, y - shoulder + 0.012, 0.315, -0.045, nearAngle, nearBend, 0.31, minHalf) >= 0) {
            k *= 0.6; // its soft shadow lifts it off the flank
          }
        }

        if (v < 0) continue;
        g.letters[r * g.cols + c] = SPACE;
        put(g, c, r, pick(SKIN, clamp01(v + 0.07 * glow)), ink, k * lit);
      }
    }

    // Small fixed marks, placed in the body frame so they ride along with it.
    const mark = (u: number, Y: number, code: string, ink: RGB, bright: number, dc = 0, dr = 0) => {
      const X = (0.5 - u * TAIL) * L, up = (Y + stroke(u, t)) * L * flip;
      put(g, Math.round(p.x + X * cos + up * sin) + dc, Math.round(p.y + (X * sin - up * cos) / 1.5) + dr, code.charCodeAt(0), ink, bright * lit);
    };
    const at = (u: number, h: number) => read(KEEL, u) + (read(BACK, u) - read(KEEL, u)) * h;
    const small = p.size < 0.7;
    KNOBS.forEach(([u, h], i) => {
      if (!small || i % 2 === 0) mark(u, at(u, h), small ? "+" : "o", mix(SEA, FLASH, 0.45), 0.8);
    });
    BARNACLES.forEach(([u, h], i) => {
      if (small && i % 2) return;
      mark(u, at(u, h), i % 2 ? "*" : "o", mix(FOAM, SAND, 0.35), 0.62 + 0.2 * Math.sin(t * 0.7 + i * 2.1));
    });

    // The eye: dark, with one glint, and a soft lid curved like a smile above it.
    const [eu, ey0] = EYE, ahead = cos < 0 ? -1 : 1;
    const blink = step(0.12, 0, Math.abs(((t + 3) % 9) - 4.5) - 0.06); // a slow, rare blink
    const lid = mix(SEA, FLASH, 0.55);
    if (small) mark(eu, ey0, blink > 0.5 ? "-" : "@", FOAM, 0.95);
    else {
      for (let i = -3; i <= 3; i++) {
        const far = Math.abs(i);
        if (far < 3) mark(eu, ey0, far === 2 ? "-" : "=", lid, far === 2 ? 0.75 : 0.95, i, -1);
        mark(eu, ey0, far === 3 ? "-" : ".", far === 3 ? lid : DEEP, far === 3 ? 0.75 : 0.4, i, 0);
        if (far < 3) mark(eu, ey0, far === 2 ? "." : "-", lid, 0.6, i, 1);
      }
      if (blink > 0.5) for (let i = -2; i <= 2; i++) mark(eu, ey0, "-", lid, 0.8, i, 0);
      else {
        mark(eu, ey0, "0", mix(SEA, FOAM, 0.3), 0.7, -ahead, 0);
        mark(eu, ey0, "@", mix(SEA, FOAM, 0.3), 0.7);
        mark(eu, ey0, "O", FOAM, 1.05, ahead, 0);
      }
    }
  }

  if (singing) song(g, p.x + 0.4 * L * cos, p.y + (0.4 * L * sin) / 1.5, p.size, poke, p.lit);
}

/** Rings of light that brighten the water they cross instead of covering it. */
function song(g: Grid, x: number, y: number, size: number, poke: number, lit: number) {
  const ink = mix(TQ, FLASH, 0.5);
  for (const start of RING_STARTS) {
    const age = poke - start;
    if (age <= 0 || age >= RING_LIFE) continue;
    const R = size * (10 + 80 * (1 - Math.exp(-age / 2.6))), w = Math.max(1.3, size * (1.8 + 0.5 * age));
    const power = step(0, 0.35, age) * (1 - step(0.8, RING_LIFE, age)) * lit * 0.8;
    const out = R + 2 * w, inner = Math.max(0, R - 2 * w);
    const r0 = Math.max(0, Math.ceil(y - out / 1.5)), r1 = Math.min(g.rows - 1, Math.floor(y + out / 1.5));
    const c0 = Math.max(0, Math.ceil(x - out)), c1 = Math.min(g.cols - 1, Math.floor(x + out));
    for (let r = r0; r <= r1; r++) {
      const dy = (r - y) * 1.5;
      for (let c = c0; c <= c1; c++) {
        const d2 = (c - x) * (c - x) + dy * dy;
        if (d2 > out * out || d2 < inner * inner) continue;
        const v = power * bell((Math.sqrt(d2) - R) / w);
        if (v < 0.06) continue;
        const i = r * g.cols + c;
        if (g.letters[i] === SPACE) put(g, c, r, pick(RING, v), ink, 0.75 * v);
        else for (let j = 0; j < 3; j++) g.rgb[i * 3 + j] = Math.min(255, g.rgb[i * 3 + j] + ink[j] * 0.4 * v);
      }
    }
  }
}

const mid = (g: Grid, t: number, size = Math.min(1, g.cols / 215)) => ({ x: g.cols / 2, y: g.rows * 0.42, size, t, lit: 1 });

export const lab: Record<string, Painter> = {
  whale: (g, { t }) => whale(g, mid(g, t)),
  whaleLeft: (g, { t }) => whale(g, { ...mid(g, t), heading: Math.PI + 0.12 }),
  whalePoke: (g, { t }) => whale(g, { ...mid(g, t), poke: t % 10 }),
  whaleSmall: (g, { t }) => whale(g, { ...mid(g, t, 0.45), heading: -0.08 }),
};
