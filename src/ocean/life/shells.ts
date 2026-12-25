// Things that lie on the sand: a nautilus cut open to show its chambers, a
// ribbed scallop, a stepped auger and a starfish. They never move by
// themselves; a soft band of light crosses each one every nine seconds.
//
// The shapes are static, so each is shaded once per size and tilt into a stamp
// and copied from there. Stamps land on whole cells: a drifting shell steps
// cleanly instead of shimmering as its fine lines slide between cells.
import { bell, clamp01, EMBER, FOAM, hash, mix, pick, R_FOAM, SAND, SPACE, step, type Grid, type RGB } from "../../field/paint.ts";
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

// --- nautilus ---------------------------------------------------------------

const GROW = Math.log(3) / TAU; // each turn is three times the last
const MOUTH = 0.62; // direction of the opening, up from the right
const LIVING = TAU * 0.33; // the open outer room the animal lived in

// The spiral's eye is off-centre in its own outline; shift it so x, y is the middle.
const EYE = (() => {
  let l = 0, r = 0, t = 0, b = 0;
  for (let ph = -TAU; ph <= 0; ph += 0.02) {
    const o = Math.exp(GROW * ph), x = o * Math.cos(ph + MOUTH), y = -o * Math.sin(ph + MOUTH);
    l = Math.min(l, x), r = Math.max(r, x), t = Math.min(t, y), b = Math.max(b, y);
  }
  return { x: (l + r) / 2, y: (t + b) / 2 };
})();

const nautilusShade = (size: number): Shade => {
  const R = 30 * size;
  const wall = Math.max(0.75, 0.034 * R);
  // Radians between chamber walls. A small shell gets fewer, or they fill in.
  const septum = R < 24 ? 0.6 : 0.36;
  return (px, py) => {
    const x = px + EYE.x * R, y = py + EYE.y * R;
    const r = Math.hypot(x, y);
    if (r < R / 24) return (ink = FOAM), 0.9;
    // Angle runs backwards from the mouth: 0 at the lip, more negative inwards.
    let ph = ((((Math.atan2(-y, x) - MOUTH) % TAU) + TAU) % TAU) - TAU;
    let o = R * Math.exp(GROW * ph);
    if (r > o) return -1;
    while (r < o / 3) (o /= 3), (ph -= TAU);
    const w = (o * 2) / 3, q = (r - o / 3) / w; // 0 at the inner wall, 1 at the outer
    const bow = Math.sin(Math.PI * q);
    if (ph > -0.16 * bow - 0.22 * q ** 6) return -1; // the lip curves in and its tip is worn round
    const thin = wall * Math.min(1, 0.45 + (0.75 * o) / R);
    const outer = (1 - q) * w, inner = q * w;
    if (outer < thin || (o >= R * Math.exp(-GROW * TAU) && inner < thin * 0.6)) return (ink = FOAM), 0.95;
    if (ph > -LIVING) {
      // Bare room: darkest in the middle, a little light bouncing off the floor.
      const v = 0.13 + 0.24 * step(0.45, 1, q) + 0.1 * step(0.35, 0, q) + 0.12 * step(-0.6, -0.1, ph);
      return (ink = warm(0.24 + 0.75 * v)), v;
    }
    const s = (ph + 0.45 * bow) / septum, f = s - Math.floor(s);
    const gap = Math.min(f, 1 - f) * septum * r;
    if (o > R * 0.3 && gap < thin * 0.55) return (ink = CREAM), 0.88;
    // The siphon, a fine thread through every chamber. Only noise when small.
    if (R > 38 && o > R * 0.45 && Math.abs(q - 0.42) * w < 0.35 * thin) return (ink = SAND), 0.5;
    // Each chamber is a small bowl: lit on its far side, dark behind its wall.
    const v = 0.08 + 0.26 * Math.pow(f, 1.4) + 0.08 * step(0.65, 1, q);
    return (ink = warm(0.26 + 0.85 * v)), v;
  };
};

/** Cross-section of a nautilus. Natural radius 30 cells. */
export const nautilus = (g: Grid, p: Shell) => lay(g, p, "nautilus", 31 * p.size, nautilusShade);

// --- scallop ----------------------------------------------------------------

const scallopShade = (size: number): Shade => {
  const R = 17 * size;
  return (x, py) => {
    const y = R * 0.68 - py; // up from the hinge
    const r = Math.hypot(x, y), a = Math.atan2(x, y);
    const fan = Math.abs(a) < 1.15;
    const edge = fan ? 1.6 * R * Math.pow(Math.max(0, Math.cos(a * 1.05)), 0.42) * (1 + 0.03 * Math.cos(a * 17)) : 0;
    if (fan && r < edge) {
      const d = r / edge, rib = 0.5 + 0.5 * Math.cos(a * 17);
      // Growth rings crowd together towards the edge, as they do on the real thing.
      const ring = Math.pow(0.5 + 0.5 * Math.cos(TAU * 5 * d * d), 4) * step(0.25, 0.5, d);
      const round = 1 - 0.3 * step(-0.2, 1.1, a); // light from the upper left
      let v = (0.16 + 0.7 * Math.pow(rib, 0.9) * (0.5 + 0.5 * d)) * round;
      v *= 1 - 0.3 * ring;
      const rim = step(1 - 2 / R, 1 - 0.8 / R, d);
      v += (0.3 + 0.25 * (1 - rib)) * rim;
      ink = warm(0.18 + 0.44 * rib + 0.32 * d * d * rib - 0.2 * ring * (1 - rim) + 0.4 * (1 - rib) * rim);
      return clamp01(v);
    }
    // Hinge ears: two flat wings either side of the point, with fine upright ribs.
    const ear = R * (0.56 - 0.5 * (y / R));
    if (y > -0.09 * R && y < R * 0.3 && Math.abs(x) < ear) {
      const lip = Math.max(step(0.04 * R, -0.05 * R, y), step(ear - 1.6, ear - 0.5, Math.abs(x)));
      const v = 0.3 + 0.12 * Math.cos((x * TAU) / (0.17 * R)) + 0.4 * lip;
      return (ink = warm(0.3 + 0.45 * lip)), v;
    }
    return -1;
  };
};

/** Ribbed fan with its hinge at the bottom. Natural half width 17 cells. */
export const scallop = (g: Grid, p: Shell) => lay(g, p, "scallop", 19.5 * p.size, scallopShade);

// --- auger ------------------------------------------------------------------

const augerShade = (size: number): Shade => {
  const L = 46 * size;
  return (x, y) => {
    const u = x / L + 0.5;
    if (u < 0.01 || u > 1) return -1;
    const cone = Math.max(0.7, 0.18 * L * u) * Math.sqrt(1 - Math.pow(clamp01((u - 0.86) / 0.14), 2.2));
    if (Math.abs(y) > cone) return -1;
    const v = y / cone;
    const turn = Math.log(u) / Math.log(1.24) + 0.45 * v, f = turn - Math.floor(turn);
    const fine = step(1.5, 3.2, u * L * 0.18); // whorls narrower than this blur into the tip
    // Every whorl swells past the seam before it, which steps the outline.
    const swell = u > 0.84 ? 1 : 1 - 0.2 * fine * Math.pow(1 - f, 2);
    if (Math.abs(v) > swell) return -1;

    const mouth = Math.hypot((u - 0.905) / 0.068, (v - 0.36) / 0.5);
    if (mouth < 0.72) return (ink = RUST), 0.06 + 0.1 * step(0.2, 0.72, mouth);
    if (mouth < 1) return (ink = FOAM), 0.92;

    const light = bell((v / swell + 0.35) / 0.5);
    if (f < 0.2 && u < 0.88) return (ink = RUST), 0.08 + 0.3 * (1 - fine) * light;
    // A paler cord under each seam and rust flames below it.
    const cord = bell((f - 0.32) / 0.09) * fine;
    const flame = step(0.45, 0.75, 0.5 + 0.5 * Math.sin(turn * TAU * 0.5 + v * 7)) * step(0.4, 0.6, f) * fine;
    // Light bounced off the sand keeps the lower edge from melting into the water.
    const bounce = 0.2 * step(0.55, 1, v / swell);
    ink = warm(0.28 + 0.38 * light + 0.22 * cord - 0.2 * flame);
    return clamp01(0.24 + 0.6 * light + 0.12 * cord - 0.14 * flame + bounce);
  };
};

/** Tall spiral cone lying on its side, point to the left. Natural length 46 cells. */
export const auger = (g: Grid, p: Shell) => lay(g, p, "auger", 24 * p.size, augerShade);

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
  nautilus: alone(nautilus),
  nautilusBig: alone(nautilus, 1.6),
  scallop: alone(scallop),
  auger: alone(auger),
  starfish: alone(starfish),
  shells: (g, { t }) => {
    const { cols: w, rows: h } = g;
    nautilus(g, { x: w * 0.28, y: h * 0.32, size: 1.5, t, lit: 1, seed: 1 });
    scallop(g, { x: w * 0.6, y: h * 0.25, size: 1.5, t, lit: 1, seed: 2, tilt: -0.2 });
    starfish(g, { x: w * 0.84, y: h * 0.28, size: 1.5, t, lit: 1, seed: 3, tilt: 0.2 });
    auger(g, { x: w * 0.62, y: h * 0.62, size: 1.5, t, lit: 1, seed: 4, tilt: 0.15 });
    nautilus(g, { x: w * 0.12, y: h * 0.82, size: 0.6, t, lit: 1, seed: 5 });
    scallop(g, { x: w * 0.3, y: h * 0.82, size: 0.6, t, lit: 1, seed: 6, tilt: 0.3 });
    auger(g, { x: w * 0.48, y: h * 0.86, size: 0.6, t, lit: 1, seed: 7, tilt: -0.3 });
    starfish(g, { x: w * 0.66, y: h * 0.86, size: 0.6, t, lit: 1, seed: 8 });
    scallop(g, { x: w * 0.82, y: h * 0.8, size: 1, t, lit: 1, seed: 9 });
  },
};
