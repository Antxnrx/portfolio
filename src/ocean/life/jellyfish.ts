// A jellyfish: a translucent pulsing bell with radial canals, four glowing
// horseshoe gonads and a scalloped margin, trailing ruffled oral arms and long
// thin tentacles. The bell squeezes fast and refills slowly, and everything
// that trails repeats the motion late, so the pulse seems to travel down it.
// Now and then a ring of light runs from the crown to the tentacle tips.
import { bell, clamp01, DEEP, EMBER, FLASH, FOAM, hash, mix, noise, pick, put, ramp, SAND, SEA, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import { onGrid, type Pose } from "../world.ts";

const TAU = Math.PI * 2;
const PERIOD = 2.8, SQUEEZE = 0.63, REFILL = 1.89; // seconds; what is left is a pause
const ARM = 1.9, THREAD = 2.6; // lengths in bell radii
const FLASH_EVERY = 11; // seconds between unprompted rings of light

const FLASH_CORE = mix(FLASH, FOAM, 0.4); // paler than the turquoise, or the ring would not show

const R_BODY = ramp(".,:;~+=xoO08@");
const R_FRILL = ramp(".:;~+*xo%8@");
const R_THREAD = ramp(".':;!|");
const R_BEAD = ramp(".:+*o");

/** Gonad centres across the bell and their widths, in bell half widths. */
const GONADS = [[-0.47, 0.085], [-0.165, 0.11], [0.165, 0.11], [0.47, 0.085]] as const;
/** Under about 16 cells four rings blur into a smear, so show the two nearest. */
const GONADS_FEW = [[-0.27, 0.17], [0.27, 0.17]] as const;

/** How squeezed the bell is at time t: 0 relaxed, 1 fully contracted. */
function squeeze(t: number) {
  const q = ((t % PERIOD) + PERIOD) % PERIOD;
  if (q < SQUEEZE) return 0.5 - 0.5 * Math.cos((Math.PI * q) / SQUEEZE);
  if (q < SQUEEZE + REFILL) return 0.5 + 0.5 * Math.cos((Math.PI * (q - SQUEEZE)) / REFILL);
  return 0;
}

export type Jelly = Pose & {
  detail?: boolean; // false = a small distant one
  warm?: number; // 0 turquoise .. 1 sand-tinted
  disturb?: number; // 0..1, how close the pointer is
};

/** A jellyfish with the centre of its bell margin at (x, y). */
export function jellyfish(g: Grid, p: Jelly) {
  const detail = p.detail ?? true, warm = clamp01(p.warm ?? 0), disturb = clamp01(p.disturb ?? 0);
  const R0 = (detail ? 22 : 9) * p.size;
  const below = THREAD * R0, above = R0;
  if (R0 < 2 || !onGrid(g, p.y + (below - above) / 3, (below + above) / 3 + 4 * p.size + 2)) return;
  if (p.x + R0 * 1.6 < 0 || p.x - R0 * 1.6 >= g.cols) return;

  const seed = p.seed ?? 0;
  const t = p.t + hash(seed, 71) * PERIOD * 5; // no two pulse together
  // The squeeze starts at the crown and reaches the margin a moment later.
  const sTop = squeeze(t), sRim = squeeze(t - 0.16);
  const h = R0 * (0.72 + 0.16 * sTop);
  const aTop = R0 * (1 - 0.31 * sTop), aRim = R0 * (1 - 0.31 * sRim);

  // Each squeeze lifts the body, then it sinks back while the bell refills.
  const cx = p.x, cy = p.y - (R0 / 22) * 3 * squeeze(t - 0.2) + (R0 / 22) * 1.5;
  const tilt = 0.09 * Math.sin(t * 0.37 + seed * 1.9) + 0.03 * Math.sin(t * 0.83 + seed);
  const cos = Math.cos(tilt), sin = Math.sin(tilt);

  // Light: a slow regular ring, plus one per pulse while something is close.
  const since = (t + 3) % FLASH_EVERY, sincePulse = ((t % PERIOD) + PERIOD) % PERIOD;
  const slow = (0.85 + 0.15 * disturb) * Math.exp(-since / 1.4), quick = disturb * Math.exp(-sincePulse / 1.4);
  // It starts just above the crown, so it fades in instead of popping.
  const glow = (d: number) => {
    let v = 0;
    if (slow > 0.02) v += slow * bell((d + 1.25 - 1.6 * since) / 0.22);
    if (quick > 0.02) v += quick * bell((d + 1.25 - 1.6 * sincePulse) / 0.22);
    return v > 1 ? 1 : v;
  };

  const rim = mix(TQ, SAND, warm * 0.6), body = mix(mix(DEEP, SEA, 0.45), EMBER, warm * 0.4);
  const organ = mix(SAND, EMBER, 0.25), arm = mix(mix(FLASH, FOAM, 0.35), SAND, warm * 0.7);
  const lit = p.lit * (1 + 0.25 * disturb);

  /** Visit every grid row a strand crosses, giving its body-space depth and screen column. */
  const strand = (root: number, length: number, at: (y: number) => number, draw: (r: number, c: number, y: number, slope: number) => void) => {
    const top = cy + (root * sin) / 1.5, r0 = Math.max(0, Math.ceil(top));
    const r1 = Math.min(g.rows - 1, Math.floor(top + (length * cos) / 1.5));
    let last = NaN;
    for (let r = r0; r <= r1; r++) {
      const y = ((r - top) * 1.5) / cos, c = cx + at(y) * cos - y * sin;
      draw(r, c, y, Number.isNaN(last) ? 0 : c - last);
      last = c;
    }
  };

  // Tentacles first: they hang behind the arms. The -d term is the lag.
  const threads = detail ? 8 : 5;
  for (let k = 0; k < threads; k++) {
    const len = THREAD * R0 * (0.82 + 0.18 * hash(k, seed + 5));
    const root = aRim * Math.sin(((k + 0.5) / threads) * Math.PI - Math.PI / 2);
    const at = (y: number) => {
      const d = y / R0, q = y / len;
      return root * (1 - 0.2 * q) + 0.16 * R0 * Math.pow(q, 1.2) * Math.sin(TAU * (t / PERIOD - 0.42 * d) + 0.8 * k);
    };
    strand(root, len, at, (r, c, y) => {
      const q = y / len, f = glow(y / R0);
      // Beads of light sit at fixed places along the thread.
      const bead = detail && (Math.round(y / 1.5) + k * 3) % 7 === 0;
      const v = 0.42 * (1 - q) + (bead ? 0.3 : 0.08);
      put(g, Math.round(c), r, bead || f > 0.4 ? pick(R_BEAD, 0.45 + 0.5 * (1 - q) + f) : pick(R_THREAD, 1 - q), mix(mix(SEA, rim, bead ? 1 : 0.5), FLASH, f), lit * (0.38 + v + 0.8 * f));
    });
  }

  // Oral arms: thick, ruffled ribbons, outer pair behind the inner pair.
  for (const k of detail ? [0, 3, 1, 2] : [0, 2]) {
    const slot = detail ? -0.33 + 0.22 * k : -0.12 + 0.12 * k;
    const len = ARM * R0 * (0.85 + 0.15 * hash(k, seed + 9)), root = aRim * slot;
    const at = (y: number) => {
      const d = y / R0, q = y / len;
      return root * (1 + 1.3 * q) + 0.13 * R0 * q * Math.sin(TAU * (t / PERIOD - 0.55 * d) + 1.7 * k);
    };
    strand(root, len, at, (r, c, y) => {
      const d = y / R0, q = y / len, f = glow(d);
      const base = 0.1 * R0 * (1 - q), ruffle = 22 * d + 2 * k;
      // The two edges ruffle out of step, which is what makes it a ribbon.
      const wl = base * (1 + 0.45 * Math.sin(ruffle)) + 0.4, wr = base * (1 + 0.45 * Math.sin(ruffle + 2.2)) + 0.4;
      for (let i = Math.ceil(c - wl); i <= c + wr; i++) {
        const n = (i - c) / (i < c ? wl : wr);
        const v = (0.12 + 0.75 * n * n + 0.12 * Math.sin(ruffle + 3 * n)) * (1 - 0.45 * q);
        put(g, i, r, pick(R_FRILL, v + 0.4 * f), mix(mix(body, arm, clamp01(0.25 + v)), FLASH_CORE, f), lit * (0.5 + 0.75 * v + 0.9 * f));
      }
    });
  }

  const organs = R0 < 17 ? GONADS_FEW : GONADS;

  // The bell, over the roots of everything that trails.
  const lapMax = detail ? 2.3 * Math.max(0.7, p.size) : 0.8, spanX = R0 + 1, spanY = h + 2;
  const c0 = Math.max(0, Math.floor(cx - spanX - spanY * 0.13)), c1 = Math.min(g.cols - 1, Math.ceil(cx + spanX + spanY * 0.13));
  const rTop = Math.max(0, Math.floor(cy - (spanY + spanX * 0.13) / 1.5)), rBot = Math.min(g.rows - 1, Math.ceil(cy + (lapMax + spanX * 0.13) / 1.5) + 1);
  for (let r = rTop; r <= rBot; r++) {
    for (let c = c0; c <= c1; c++) {
      const sx = c - cx, sy = (r - cy) * 1.5;
      const x = sx * cos + sy * sin, y = sy * cos - sx * sin;
      const e = -y / h, E = e < 0 ? 0 : e;
      const X = x / (aRim + (aTop - aRim) * E);
      const rr = Math.hypot(X, E);
      if (rr > 1) continue;
      const lap = lapMax * Math.abs(Math.cos(8 * Math.asin(X)));
      if (y > lap) continue;

      const edge = step(0.82, 0.99, rr);
      let v = 0.1 + 0.12 * (1 - rr) + 0.12 * noise(x * 0.35 + 40, y * 0.35 + seed * 7 + 40) + 0.75 * edge;
      let warmth = 0, canal = 0;
      if (detail) {
        const lon = Math.asin(Math.max(-1, Math.min(1, X / Math.sqrt(1 - Math.min(0.99, E * E)))));
        const line = Math.cos(8 * lon) ** 2, l4 = line * line;
        canal = l4 * l4 * line * step(0.95, 0.4, E);
        v += 0.32 * canal;
      }
      for (const [gx, w] of organs) {
        const gy = (E - 0.5) / 0.17;
        // Open at the bottom, so each one is a horseshoe and not a closed ring.
        const ring = bell((Math.hypot((X - gx) / w, gy) - 1) / 0.38) * (detail && gy < -0.5 && Math.abs(X - gx) < w * 0.45 ? 0.25 : 1);
        if (ring > warmth) warmth = ring;
      }
      v += 0.6 * warmth;
      const margin = y > lap - 1.6 ? 1 : 0; // follows the scallops
      v += 0.35 * margin;

      const f = glow(y / R0);
      const code = pick(R_BODY, v * 0.85 + 0.35 * f);
      let ink: RGB = mix(body, rim, clamp01(Math.max(edge, margin, v * 0.9, canal * 0.8)));
      if (warmth > 0.05) ink = mix(ink, organ, clamp01(warmth * 1.3));
      if (edge > 0.9) ink = mix(ink, FOAM, 0.25);
      if (f > 0.02) ink = mix(ink, FLASH_CORE, f);
      put(g, c, r, code, ink, lit * (0.6 + 0.6 * clamp01(v) + 0.9 * f));
    }
  }
}

export const lab: Record<string, Painter> = {
  jellyfish: (g, { t }) => jellyfish(g, { x: g.cols / 2, y: g.rows * 0.3, size: Math.min(1.4, g.cols / 60), t, lit: 1 }),
  jellyWarm: (g, { t }) => jellyfish(g, { x: g.cols / 2, y: g.rows * 0.3, size: 1, t, lit: 1, warm: 1, disturb: 1, seed: 3 }),
  jellies: (g, { t }) => {
    for (let i = 0; i < 5; i++) jellyfish(g, { x: g.cols * (0.12 + 0.19 * i), y: g.rows * (0.25 + 0.3 * hash(i, 1)), size: 0.8 + 0.2 * i, t, lit: 0.8, seed: i, detail: false });
    jellyfish(g, { x: g.cols * 0.3, y: g.rows * 0.3, size: 0.5, t, lit: 1, seed: 9 });
    jellyfish(g, { x: g.cols * 0.7, y: g.rows * 0.3, size: 0.75, t, lit: 1, seed: 8, warm: 0.6 });
  },
};
