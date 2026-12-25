// Fish, from finger-long sardines to a grouper with a face. Every fish is one
// implicit shape: a midline that waves from nose to tail, a tapering body, a
// narrow tail stem and a forked tail. Schools hold no state: each fish follows
// the same looping path a little later than its neighbour, so a turn, and the
// silver flash that comes with it, travels through the school as a wave.
import {
  bell, clamp01, DEEP, FLASH, FOAM, hash, mix, noise, pick, put, R_FOAM, SAND, SEA, step, TQ,
  type Grid, type RGB,
} from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const TAU = Math.PI * 2;

// Body half height along the fish (nose to tail), 1 at its deepest point.
const TAPER = Float32Array.from({ length: 257 }, (_, i) =>
  Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, i / 256 / 0.86), 0.62))), 0.8),
);

interface Body {
  length: number; // nose to tail tip, in cells
  depth: number; // body height as a share of length
  beat: number; // tail beats per second
  heading: number; // 0 = right, PI = left; in between it is turning and looks shorter
  stripe?: boolean;
  flash?: number; // 0..1, light caught by the flank in a turn
  tilt?: number; // nose down (+) or up (-) on screen, radians
  ink?: RGB; // flank colour
}

/** One fish centred on (x, y). */
export function fish(g: Grid, p: Pose & Body) {
  const L = p.length * p.size;
  const cos = Math.cos(p.heading), side = cos < 0 ? -1 : 1;
  const Ld = L * Math.max(0.35, Math.abs(cos)); // drawn length
  const tilt = p.tilt ?? 0, ca = Math.cos(tilt) * side, sa = Math.sin(tilt);
  const bx = -sa * side, by = Math.cos(tilt); // towards the belly
  const small = L < 12; // too few cells for a drawn tail or fins
  const deep = small ? (p.depth * 0.5 + 0.06) * L + 0.3 : Math.max(p.depth * 0.5 + 0.12, 0.27) * L + 1;
  const reachX = Math.abs(ca) * Ld * 0.5 + Math.abs(bx) * deep + 1;
  const reachY = (Math.abs(sa) * Ld * 0.5 + by * deep) / 1.5 + 1;
  const c0 = Math.max(0, Math.floor(p.x - reachX)), c1 = Math.min(g.cols - 1, Math.ceil(p.x + reachX));
  const r0 = Math.max(0, Math.floor(p.y - reachY)), r1 = Math.min(g.rows - 1, Math.ceil(p.y + reachY));
  if (c0 > c1 || r0 > r1 || p.lit <= 0.02) return;

  const seed = p.seed ?? 0, flash = p.flash ?? 0;
  const phase = p.beat * p.t + hash(seed, 11);
  const finned = L > 11, detailed = L > 22;
  const side3 = Math.abs(cos) > 0.55; // markings only read from the side
  const tail = small ? 0.8 : 0.82;
  const sway = L * (small ? 0.6 : 0.7); // side to side seen at an angle, so less than the full wave
  const D = (p.depth * L) / 2;
  const flap = 0.45 + 0.3 * Math.sin(p.t * p.beat * 2.6 + seed);
  const fc = Math.cos(flap), fs = Math.sin(flap);
  const flank = p.ink ?? TQ;
  let half = 1; // half height at the last sampled point

  // Brightness at one point of the fish, 0 outside. q is cells below the midline.
  const shade = (u: number, y: number): number => {
    if (u < 0 || u > 1) return 0;
    const q = y - sway * (0.02 - 0.0825 * u + 0.1625 * u * u) * Math.sin(TAU * (u - phase));
    if (u > tail) {
      if (small) return 0;
      const k = (u - tail) / (1 - tail);
      half = L * (0.03 + 0.13 * k);
      const a = Math.abs(q);
      if (a > Math.max(0.5, half) || (k > 0.55 && a < (L * 0.13 * (k - 0.55)) / 0.45)) return 0;
      // Rays fan out towards a bright trailing edge.
      const ray = detailed ? 0.16 * Math.cos((q / half) * 16) : 0;
      return 0.42 + 0.3 * k + ray + 0.3 * flash;
    }
    half = Math.max(D * TAPER[(u * 256) | 0], u > 0.5 ? 0.022 * L : 0, small ? 0.62 : 0.4);
    const v = q / half;
    if (v < -1 || v > 1) {
      if (!finned) return 0;
      const out = Math.abs(q) - half;
      let fin = 0;
      if (v < 0) {
        // Spiny front half, soft rounded back half.
        if (u > 0.3 && u < 0.76) {
          fin = u < 0.56 ? 0.075 * step(0.3, 0.38, u) * (0.72 + 0.28 * Math.cos(u * TAU * 11)) : 0.085 * Math.sin((Math.PI * (u - 0.5)) / 0.29);
        }
      } else if (u > 0.6 && u < 0.76) fin = 0.085 * Math.sin((Math.PI * (u - 0.57)) / 0.21);
      else if (u > 0.36 && u < 0.5) fin = 0.1 * step(0.36, 0.46, u) * step(0.5, 0.46, u);
      const f = out / Math.max(0.01, fin * L);
      return f < 1 ? 0.24 + 0.32 * f + (detailed ? 0.12 * Math.cos(u * TAU * 11) : 0) : 0;
    }
    let s = (small ? 0.42 : 0.3) + 0.6 * step(-0.6, 0.35, v) * (1 - 0.5 * step(0.5, 1, v)) + 0.5 * flash;
    if (!finned || !side3) return s;
    s += 0.35 * step(1.5, 0.4, half - Math.abs(q)) * (v < 0 ? 1 : 0.35); // light from above on the back
    if (p.stripe && u > 0.12) s += 0.25 * bell((v + 0.25) / 0.24);
    if (detailed) {
      // Broad bars and mottling, the seam of the gill cover, the mouth.
      if (u > 0.3) {
        s -= 0.42 * step(-0.1, 0.7, Math.cos(u * TAU * 6.4 + 0.9 * v * v)) * step(1, 0.45, v);
        s -= 0.16 * step(0.5, 0.72, noise(u * 13 + seed * 7, (q / L + 1) * 15));
      }
      s -= 0.6 * bell(((u - 0.285 + 0.05 * v * v) * L) / 0.75);
      if (u < 0.15) s -= 0.9 * bell((q - (0.015 + 0.25 * u) * L) / 0.8);
    }
    // Pectoral fin: a paddle hinged behind the gill, sculling slowly.
    const ax = (u - 0.33) * L, ay = q - 0.25 * D;
    const along = ax * fc + ay * fs, across = ay * fc - ax * fs;
    const len = 0.17 * L;
    if (along > 0 && along < len) {
      const e = Math.abs(across) / (0.32 * len * Math.sqrt(Math.sin((Math.PI * (along + 0.12 * len)) / (1.2 * len))));
      if (e < 1) s = 0.22 + 0.7 * step(0.5, 0.95, e) + 0.15 * (along / len);
      else if (e < 1.6) s *= 0.4; // its shadow, so the edge separates from the flank
    }
    return Math.max(0.1, s);
  };

  const nx = L < 22 ? 2 : 1, ny = L < 22 ? 3 : 2;
  const eyeU = 0.135, eyeR = Math.max(0.75, L * 0.026);
  const eyeQ = -0.02 * L - 0.28 * D * (detailed ? 1 : 0.3);
  const eyeWave = sway * (0.02 - 0.0825 * eyeU + 0.1625 * eyeU * eyeU) * Math.sin(TAU * (eyeU - phase));
  // The eye sits on whole cells, so it never smears into two while the fish drifts.
  const eyeX = (0.5 - eyeU) * Ld, eyeY = eyeWave + eyeQ;
  const eyeC = Math.floor(p.x + eyeX * ca + eyeY * bx), eyeRow = Math.floor(p.y + (eyeX * sa + eyeY * by) / 1.5);
  let endU = 0, endC = 0, endR = 0; // rearmost cell drawn
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const X = c + 0.5 - p.x, Y = (r + 0.5 - p.y) * 1.5;
      let sum = 0, hits = 0;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const x = X + (i + 0.5) / nx - 0.5, y = Y + ((j + 0.5) / ny - 0.5) * 1.5;
          const s = shade(0.5 - (x * ca + y * sa) / Ld, x * bx + y * by);
          if (s > 0) { sum += s; hits++; }
        }
      }
      const cover = hits / (nx * ny);
      const u = 0.5 - (X * ca + Y * sa) / Ld, y = X * bx + Y * by;
      // Tiny fish stay crisp, except at the stem, which must reach the tail.
      if (cover < (small && u < 0.55 ? 0.5 : 0.34)) continue;
      if (u > endU) { endU = u; endC = c; endR = r; }
      const s = clamp01((sum / hits) * (0.45 + 0.55 * cover));
      shade(clamp01(u), y); // leaves the half height of this column behind
      const q = y - sway * (0.02 - 0.0825 * u + 0.1625 * u * u) * Math.sin(TAU * (u - phase));
      const v = q / half;
      if (L > 14 && side3) {
        const e = Math.hypot(c - eyeC, (r - eyeRow) * 1.5) / eyeR;
        // A bright eye in a dark socket.
        if (e < 1) { put(g, c, r, 64, mix(SAND, FOAM, 0.6), p.lit * 1.15); continue; }
        if (detailed && e < 2.1) { put(g, c, r, 46, SEA, p.lit * 0.5); continue; }
      }
      // Dark back, bright flank; a flash bleaches it to foam.
      let ink = v < -0.25 ? mix(DEEP, SEA, step(small ? -2 : -1.2, -0.25, v)) : mix(SEA, flank, step(-0.25, 0.4, v));
      if (u > tail || v < -1 || v > 1) ink = mix(SEA, flank, 0.35);
      else if (v < 0 && finned) ink = mix(ink, FLASH, 0.6 * step(1.7, 0.5, half + q)); // rim along the back
      if (p.stripe && u > 0.12) ink = mix(ink, SAND, u > tail ? 0.75 : bell((v + 0.25) / 0.34));
      if (flash > 0.01) ink = mix(ink, FOAM, flash);
      put(g, c, r, pick(R_FOAM, Math.max(0.1, s)), ink, p.lit * (0.45 + 0.75 * s));
    }
  }
  if (small && endU > 0) {
    // The fork sits right behind the last body cell and opens away from it.
    const steep = Math.abs(sa) > 0.8;
    const code = steep ? (sa > 0 ? 118 : 94) : side > 0 ? 62 : 60; // v ^ > <
    put(g, steep ? endC : endC - side, steep ? endR - Math.sign(sa) : endR, code, mix(mix(SEA, flank, 0.6), FOAM, flash), p.lit * 1.05);
  }
}

// Big fish turn quickly for their size and barely flash; seen end-on for long
// they would be a bright blob. `snap` is how brisk the turn is, `gleam` how much it flashes.
const KINDS = {
  sardine: { length: 8, depth: 0.24, beat: 2.5, snap: 1, gleam: 1 },
  fusilier: { length: 16, depth: 0.28, beat: 1.6, stripe: true, snap: 2.5, gleam: 0.5 },
  grouper: { length: 32, depth: 0.34, beat: 0.7, snap: 4, gleam: 0.12 },
} as const;

/** A school looping around (x, y); spanX (cells) and spanY (rows) are the half extents of its path. */
export function shoal(
  g: Grid,
  p: Pose & {
    kind: keyof typeof KINDS;
    count: number;
    spanX: number;
    spanY: number;
    pointer?: { c: number; r: number; on: boolean };
  },
) {
  const kind = KINDS[p.kind], seed = p.seed ?? 0;
  const L = kind.length * p.size;
  // An ellipse with room for every fish at about 1.3 x 0.6 body lengths apart.
  const area = (p.count * 1.3 * 0.6 * L * L) / Math.PI;
  const a = Math.sqrt(area * 2.2), b = Math.sqrt(area / 2.2);
  const wx = TAU / 38, wy = TAU / 23;

  // Off-grid schools cost nothing.
  const wide = p.spanX + a + L + 20, tall = p.spanY + b / 1.5 + L / 2 + 14;
  if (p.x + wide < 0 || p.x - wide > g.cols || p.y + tall < 0 || p.y - tall > g.rows) return;

  for (let i = 0; i < p.count; i++) {
    // A golden-angle spiral, jittered: even spacing without a visible lattice.
    const turn = i * 2.39996 + seed, far = p.count > 1 ? Math.sqrt((i + 0.5) / p.count) : 0;
    const ox = a * far * Math.cos(turn) + (hash(i, seed + 1) - 0.5) * 0.7 * L;
    const oy = b * far * Math.sin(turn) + (hash(i, seed + 2) - 0.5) * 0.35 * L;
    // Who turns first: a slanted front, so the wave crosses the school whichever way it swims.
    const lag = 3.2 * clamp01(0.5 + 0.38 * (oy / b) + 0.16 * (ox / a) + 0.08 * (hash(i, seed + 3) - 0.5));

    const at = (t: number): [number, number] => {
      let x = p.x + p.spanX * Math.sin(wx * (t - lag)) + ox + 1.5 * (noise(t * 0.5, i * 3.7 + seed) - 0.5);
      let y = p.y + p.spanY * Math.sin(wy * (t - lag)) + oy / 1.5 + 1.5 * (noise(t * 0.5, i * 3.7 + seed + 50) - 0.5);
      if (p.pointer?.on) {
        const dx = x - p.pointer.c, dy = (y - p.pointer.r) * 1.5;
        const d2 = dx * dx + dy * dy;
        const push = (17 * Math.exp(-d2 / 700)) / Math.sqrt(d2 + 6);
        x += dx * push;
        y += (dy * push) / 1.5;
      }
      return [x, y];
    };
    const [x, y] = at(p.t);
    const [x2, y2] = at(p.t + 0.12);
    const phi = Math.PI * step(-1, 1, kind.snap * Math.cos(wx * (p.t - lag))); // 0 = left, PI = right
    const turning = bell((phi - Math.PI / 2) / 0.35), flash = turning * kind.gleam;
    const vx = Math.abs(x2 - x) / 0.12, vy = ((y2 - y) * 1.5) / 0.12;
    const near = p.count > 2 ? i / p.count : 1; // later fish are drawn on top, larger and brighter
    fish(g, {
      ...kind,
      x, y,
      t: p.t,
      seed: seed + i * 13,
      size: p.size * (0.86 + 0.26 * near),
      lit: p.lit * (0.62 + 0.43 * near) * (1 + 0.35 * flash),
      heading: Math.PI - phi,
      // Follow the path, but level off while turning.
      tilt: Math.max(-0.32, Math.min(0.32, 0.6 * Math.atan2(vy, vx + 5))) * (1 - turning),
      flash,
    });
  }
}

/** Small fish following a gentle curve from (x, y) to (toX, toY), fading at both ends. */
export function stream(g: Grid, p: Pose & { count: number; toX: number; toY: number; ink: RGB }) {
  const seed = p.seed ?? 0;
  const dx = p.toX - p.x, dy = (p.toY - p.y) * 1.5;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len, ny = dx / len; // across the current
  const bow = len * 0.16 * (hash(seed, 5) < 0.5 ? -1 : 1);
  const pad = Math.abs(bow) + 14;
  if (Math.max(p.x, p.toX) + pad < 0 || Math.min(p.x, p.toX) - pad > g.cols) return;
  if (Math.max(p.y, p.toY) + pad < 0 || Math.min(p.y, p.toY) - pad > g.rows) return;
  for (let i = 0; i < p.count; i++) {
    const k = (((i + 0.35 * hash(i, seed + 6)) / p.count + (p.t * 9 * p.size) / len) % 1 + 1) % 1;
    const fade = step(0, 0.14, k) * step(1, 0.86, k);
    if (fade < 0.03) continue;
    // Lanes narrow towards the end, so several streams can meet in a point.
    const lane = (hash(i, seed + 7) - 0.5) * 9 * p.size * (1 - 0.65 * k) + Math.sin(p.t * 0.8 + i * 2.1) * 0.7;
    const off = bow * 4 * k * (1 - k) + lane;
    const slope = (bow * 4 * (1 - 2 * k)) / len; // sideways drift per cell of travel
    const vx = dx / len + nx * slope, vy = dy / len + ny * slope;
    fish(g, {
      x: p.x + dx * k + nx * off,
      y: p.y + (dy * k + ny * off) / 1.5,
      t: p.t,
      seed: seed + i * 17,
      size: p.size * (0.85 + 0.3 * hash(i, seed + 8)),
      lit: p.lit * fade,
      length: 8,
      depth: 0.26,
      beat: 2.3,
      heading: vx < 0 ? Math.PI : 0,
      tilt: Math.atan2(vy, Math.abs(vx)),
      ink: p.ink,
    });
  }
}

const centre = (g: Grid, t: number, lit = 1) => ({ x: g.cols / 2, y: g.rows / 2, size: 1, t, lit });

export const lab: Record<string, Painter> = {
  fish: (g, { t }) => {
    const c = centre(g, t), h = g.rows / 6;
    fish(g, { ...c, y: h, length: 8, depth: 0.24, beat: 2.5, heading: 0 });
    fish(g, { ...c, y: h * 2, length: 16, depth: 0.28, beat: 1.6, heading: Math.PI, stripe: true });
    fish(g, { ...c, y: h * 4, size: 1.6, length: 32, depth: 0.34, beat: 0.7, heading: t % TAU });
  },
  sardines: (g, { t }) => shoal(g, { ...centre(g, t), kind: "sardine", count: 75, spanX: g.cols * 0.27, spanY: g.rows * 0.14 }),
  scatter: (g, { t }) =>
    shoal(g, { ...centre(g, t), kind: "sardine", count: 75, spanX: g.cols * 0.27, spanY: g.rows * 0.14, pointer: { c: g.cols / 2, r: g.rows / 2, on: true } }),
  fusiliers: (g, { t }) => shoal(g, { ...centre(g, t), kind: "fusilier", count: 12, spanX: g.cols * 0.27, spanY: g.rows * 0.14 }),
  groupers: (g, { t }) => shoal(g, { ...centre(g, t), kind: "grouper", count: 2, spanX: g.cols * 0.27, spanY: g.rows * 0.1 }),
  streams: (g, { t }) => {
    const inks = [TQ, SAND, FLASH, SEA];
    for (let i = 0; i < 4; i++)
      stream(g, { x: g.cols * (0.08 + 0.28 * i), y: 6, size: 1, t, lit: 1, seed: i, count: 9, toX: g.cols / 2, toY: g.rows * 0.85, ink: inks[i] });
  },
};
