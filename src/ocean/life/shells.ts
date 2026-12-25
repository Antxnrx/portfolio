// Things that lie on the sand: a ribbed scallop that keeps a pearl, and a
// starfish. They never move by themselves; a soft band of light crosses each
// one every nine seconds. Clicked, the scallop opens to show what it has.
//
// The shapes are static, so each is shaded once per size, tilt and step of opening into a stamp
// and copied from there. Stamps land on whole cells: a drifting shell steps
// cleanly instead of shimmering as its fine lines slide between cells.
import { bell, clamp01, EMBER, FOAM, hash, mix, pick, R_FOAM, SAND, put, SPACE, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

type Shell = Pose & { tilt?: number };

const TAU = Math.PI * 2;
const SWEEP = 9; // seconds between passes of light
const RUST = mix(EMBER, [0, 0, 0], 0.35);
const CREAM = mix(SAND, FOAM, 0.55);

/** Shade one point. Returns the light level, or -1 outside; sets `ink`. */
type Shade = (x: number, y: number) => number;
let ink: RGB = SAND; // second return value of a Shade, kept out of the hot loop's garbage

/** Dark to pale through one warm set, so every shell belongs together. */
const WARM: readonly RGB[] = [RUST, EMBER, SAND, CREAM, FOAM];
function warm(k: number): RGB {
  const s = clamp01(k) * (WARM.length - 1), i = Math.min(WARM.length - 2, s | 0);
  return mix(WARM[i], WARM[i + 1], s - i);
}

// --- stamps -----------------------------------------------------------------

interface Stamp {
  hw: number; // half width and height in cells
  hh: number;
  level: Float32Array; // -1 = outside
  rgb: Uint8Array;
}

const stamps = new Map<string, Stamp>();
const KEEP = 60;
const SX = 2, SY = 3; // samples per cell, enough to keep one-cell walls even

function stampOf(kind: string, size: number, tilt: number, reach: number, make: (size: number) => Shade): Stamp {
  // A turn of 0.03 rad moves the rim of the largest shell by about one cell.
  const turn = Math.round(tilt / 0.03), scale = Math.round(size * 50);
  const key = `${kind}/${scale}/${turn}`;
  const old = stamps.get(key);
  if (old) return old;

  const shade = make(scale / 50);
  const hw = Math.ceil(reach) + 1, hh = Math.ceil(reach / 1.5) + 1;
  const w = 2 * hw + 1, h = 2 * hh + 1;
  const level = new Float32Array(w * h).fill(-1), rgb = new Uint8Array(w * h * 3);
  const cos = Math.cos(turn * 0.03), sin = Math.sin(turn * 0.03);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      let n = 0, sum = 0, cr = 0, cg = 0, cb = 0, weight = 0;
      for (let j = 0; j < SY; j++)
        for (let i = 0; i < SX; i++) {
          const x = c - hw + (i + 0.5) / SX - 0.5, y = (r - hh + (j + 0.5) / SY - 0.5) * 1.5;
          const v = shade(x * cos + y * sin, y * cos - x * sin);
          if (v < 0) continue;
          const q = v + 0.02; // bright samples own the colour of a shared cell
          n++;
          sum += v;
          weight += q;
          cr += ink[0] * q;
          cg += ink[1] * q;
          cb += ink[2] * q;
        }
      if (n < (SX * SY) / 2) continue;
      const i = r * w + c;
      level[i] = sum / n;
      rgb[i * 3] = cr / weight;
      rgb[i * 3 + 1] = cg / weight;
      rgb[i * 3 + 2] = cb / weight;
    }
  if (stamps.size >= KEEP) stamps.delete(stamps.keys().next().value!);
  const s = { hw, hh, level, rgb };
  stamps.set(key, s);
  return s;
}

function lay(g: Grid, p: Shell, kind: string, reach: number, make: (size: number) => Shade) {
  const x = Math.round(p.x), y = Math.round(p.y);
  const hw = Math.ceil(reach) + 1, hh = Math.ceil(reach / 1.5) + 1;
  const c0 = Math.max(0, x - hw), c1 = Math.min(g.cols - 1, x + hw);
  const r0 = Math.max(0, y - hh), r1 = Math.min(g.rows - 1, y + hh);
  if (c0 > c1 || r0 > r1) return;

  const s = stampOf(kind, p.size, p.tilt ?? 0, reach, make);
  const w = 2 * hw + 1;
  // The light crosses in the first 45% of the cycle, then rests out of sight.
  const phase = (((p.t / SWEEP + hash(p.seed ?? 0, 41)) % 1) + 1) % 1;
  const band = -1.6 + (3.2 * phase) / 0.45;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const j = (r - y + hh) * w + (c - x + hw);
      const base = s.level[j];
      if (base < 0) continue;
      const shine = bell(((c - x) * 0.8 + (r - y) * 0.9) / reach / 0.32 - band / 0.32);
      // Hollows catch little of it, so the relief survives the highlight.
      const v = base + shine * (0.03 + 0.25 * base);
      const k = p.lit * (0.42 + 0.68 * v) * (1 + 0.3 * shine);
      const pale = 0.35 * shine * clamp01(base * 1.4);
      const i = r * g.cols + c;
      // Written directly: a blank still has to hide what is behind the shell.
      g.letters[i] = v < 0.05 ? SPACE : pick(R_FOAM, Math.max(0.1, v));
      for (let q = 0; q < 3; q++) {
        const a = s.rgb[j * 3 + q];
        g.rgb[i * 3 + q] = v < 0.05 ? 0 : Math.min(255, Math.max(0, (a + (FOAM[q] - a) * pale) * k));
      }
    }
}

// --- scallop ----------------------------------------------------------------

const HALF = 1.15; // the fan spreads this far either side of straight up
const fanEdge = (R: number, a: number) => 1.6 * R * Math.pow(Math.max(0, Math.cos(a * 1.05)), 0.42) * (1 + 0.03 * Math.cos(a * 17));

/**
 * `open` runs 0..1. The hinge is at the bottom, so the ribbed front valve tips
 * towards us and foreshortens into a low cup, uncovering the smooth inside of
 * the back valve and the pearl resting between them.
 */
const scallopShade = (open: number) => (size: number): Shade => {
  const R = 17 * size;
  const low = 1 - 0.62 * open, wide = 1 + 0.05 * open;
  const pr = 0.36 * R, py0 = 0.88 * R; // the pearl
  return (px, py) => {
    const up = R * 0.68 - py; // up from the hinge
    // Front valve, in its own foreshortened frame.
    const x = px / wide, y = up > 0 ? up / low : up;
    const r = Math.hypot(x, y), a = Math.atan2(x, y);
    const fan = Math.abs(a) < HALF;
    const edge = fan ? fanEdge(R, a) : 0;
    if (fan && r < edge) {
      const d = r / edge, rib = 0.5 + 0.5 * Math.cos(a * 17);
      // Growth rings crowd together towards the edge, as they do on the real thing.
      const ring = Math.pow(0.5 + 0.5 * Math.cos(TAU * 5 * d * d), 4) * step(0.25, 0.5, d) * (1 - open);
      const round = 1 - 0.3 * step(-0.2, 1.1, a); // light from the upper left
      let v = (0.16 + 0.7 * Math.pow(rib, 0.9) * (0.5 + 0.5 * d)) * round;
      v *= 1 - 0.3 * ring;
      const rim = step(1 - 2 / R / low, 1 - 0.8 / R / low, d);
      v += (0.3 + 0.25 * (1 - rib)) * rim;
      ink = warm(0.18 + 0.44 * rib + 0.32 * d * d * rib - 0.2 * ring * (1 - rim) + 0.4 * (1 - rib) * rim);
      // A cool gleam at the top of the lip: the only hint of the pearl while shut.
      ink = mix(ink, TQ, 0.22 * rim * bell(a / 0.35));
      return clamp01(v);
    }
    if (open > 0) {
      const qx = px / pr, qy = (up - py0) / pr, q = Math.hypot(qx, qy);
      if (q < 1) {
        const nz = Math.sqrt(1 - q * q), n = clamp01(-0.42 * qx + 0.5 * qy + 0.76 * nz);
        // Nacre: warm where the shell bounces light up, a thin cool ring near the edge.
        ink = mix(mix(SAND, FOAM, clamp01(0.25 + n)), TQ, 0.45 * bell((q - 0.78) / 0.16) * step(-0.6, 0.6, qx));
        return clamp01(0.5 + 0.42 * n + 0.3 * bell(Math.hypot(qx + 0.34, qy - 0.36) / 0.24));
      }
      const b = Math.atan2(px, up), e = Math.abs(b) < HALF ? fanEdge(R, b) : 0, s = Math.hypot(px, up);
      if (s < e) {
        // Lining: smooth, only faintly fluted, lit by the pearl and dark behind it.
        const d = s / e, rim = step(1 - 2 / R, 1 - 0.8 / R, d);
        const shine = bell((q - 1) / 0.75), seat = 1 - 0.75 * bell((q - 1) / 0.13);
        const v = (0.14 + 0.05 * Math.cos(b * 17) * d + 0.26 * shine) * seat;
        ink = mix(mix(mix(EMBER, SAND, 0.6), FOAM, 0.2 + 0.45 * shine), TQ, 0.4 * bell((d - 0.72) / 0.13));
        if (rim > 0) ink = mix(ink, CREAM, rim);
        return clamp01(v + 0.55 * rim);
      }
    }
    // Hinge ears: two flat wings either side of the point, with fine upright ribs.
    const ear = R * (0.56 - 0.5 * (up / R));
    if (up > -0.09 * R && up < R * 0.3 && Math.abs(px) < ear) {
      const lip = Math.max(step(0.04 * R, -0.05 * R, up), step(ear - 1.6, ear - 0.5, Math.abs(px)));
      const v = 0.3 + 0.12 * Math.cos((px * TAU) / (0.17 * R)) + 0.4 * lip;
      return (ink = warm(0.3 + 0.45 * lip)), v;
    }
    return -1;
  };
};

const STEPS = 24; // of opening; each is one cached stamp
const SHADES = Array.from({ length: STEPS + 1 }, (_, i) => scallopShade(i / STEPS));

/** Ribbed fan with its hinge at the bottom. Natural half width 17 cells. */
export function scallop(g: Grid, p: Shell) {
  const poke = p.poke ?? Infinity;
  const open = poke < 0 ? 0 : step(-0.05, 1.1, poke) * (1 - step(6, 8, poke));
  const i = Math.round(open * STEPS);
  lay(g, p, `scallop${i}`, 19.5 * p.size, SHADES[i]);
  // Three small bubbles slip out as it opens.
  if (poke < 7)
    for (let j = 0; j < 3; j++) {
      const q = (poke - 0.6 - j * 0.7) / 3.5;
      if (q <= 0 || q >= 1) continue;
      const x = p.x + p.size * (6 * (j - 1) + 1.5 * Math.sin(poke * 1.6 + j * 2)), y = p.y - p.size * (7 + 13 * q);
      put(g, Math.round(x), Math.round(y), j === 1 ? 79 : 111, mix(TQ, FOAM, 0.6), p.lit * step(0, 0.15, q) * (1 - step(0.6, 1, q)));
    }
}

// --- starfish ---------------------------------------------------------------

const starfishShade = (size: number): Shade => {
  const R = 18 * size;
  return (x, y) => {
    const r = Math.hypot(x, y);
    if (r > R * 1.1) return -1;
    const a = Math.atan2(x, -y); // 0 = straight up
    let best = -1, along = 0, across = 0;
    // Arms differ a little in length and bend, or it reads as a badge.
    for (let i = 0; i < 5; i++) {
      const bend = (0.16 + 0.3 * (hash(i, 7) - 0.5)) * (r / R) ** 2, len = R * (0.94 + 0.14 * hash(i, 9));
      const d = a - (i * TAU) / 5 - bend;
      const u = r * Math.cos(d), w = r * Math.sin(d);
      if (u < 0 || u > len) continue;
      const k = u / len;
      const half = R * (0.085 + 0.24 * Math.pow(1 - k, 1.6)) * Math.sqrt(1 - Math.pow(clamp01((k - 0.86) / 0.14), 2));
      const inside = 1 - Math.abs(w) / half;
      if (inside > best) (best = inside), (along = u), (across = w / half);
    }
    if (best < 0) return -1;
    const k = along / R, tube = Math.sqrt(1 - across * across);
    const pitch = Math.max(2.4, 0.15 * R);
    const bead = 0.5 + 0.5 * Math.cos((along * TAU) / pitch);
    const spine = bell((across * (0.1 + 0.25 * (1 - k)) * R) / Math.max(0.75, 0.05 * R));
    const edge = bell((Math.abs(across) - 0.74) / 0.16) * (1 - bead); // side rows sit between the spine's beads
    const v = 0.14 + 0.3 * tube * (1 - 0.35 * across) + spine * (0.05 + 0.5 * bead) + 0.28 * edge;
    ink = warm(0.17 + 0.2 * tube + spine * (0.05 + 0.58 * bead) + 0.26 * edge);
    return clamp01(v);
  };
};

/** Five soft arms, each with a beaded ridge. Natural arm length 18 cells. */
export const starfish = (g: Grid, p: Shell) => lay(g, p, "starfish", 19.5 * p.size, starfishShade);

// --- lab --------------------------------------------------------------------

const alone = (draw: (g: Grid, p: Shell) => void, size = 1, tilt = 0): Painter => (g, { t }) =>
  draw(g, { x: g.cols / 2, y: g.rows / 2, size, t, lit: 1, tilt });

export const lab: Record<string, Painter> = {
  scallop: alone(scallop),
  scallopPoke: (g, { t }) => scallop(g, { x: g.cols / 2, y: g.rows / 2, size: 1, t, lit: 1, poke: t % 10 }),
  starfish: alone(starfish),
  shells: (g, { t }) => {
    const { cols: w, rows: h } = g;
    [0.6, 1, 1.5].forEach((size, i) => {
      const x = w * [0.1, 0.27, 0.52][i];
      scallop(g, { x, y: h * 0.27, size, t, lit: 1, seed: i });
      scallop(g, { x, y: h * 0.73, size, t, lit: 1, seed: i, poke: t % 10 });
      starfish(g, { x: w * 0.82, y: h * [0.12, 0.38, 0.76][i], size, t, lit: 1, seed: i, tilt: 0.2 * i });
    });
  },
};
