// A jellyfish: a translucent pulsing bell with radial canals, four glowing
// horseshoe gonads and a scalloped margin, trailing ruffled oral arms and long
// thin tentacles. It hangs and breathes: the bell squeezes a little, refills
// slowly, and everything that trails repeats the motion late, so the pulse
// seems to travel down it. Now and then, and whenever it is clicked, a ring of
// light runs from the crown to the tentacle tips.
import { bell, clamp01, DEEP, EMBER, FLASH, FOAM, hash, mix, noise, pick, put, ramp, SAND, SEA, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import { onGrid, type Pose } from "../world.ts";

const TAU = Math.PI * 2;
const PERIOD = 5.6, SQUEEZE = 1.5, REFILL = 3.5; // seconds; what is left is a pause
const ARM = 1.9, THREAD = 2.6; // lengths in bell radii
const FLASH_EVERY = 14; // seconds between unprompted rings of light

const POKE_ENDS = 6; // seconds until a clicked one is back to normal

export type Hue = "aqua" | "rose" | "violet" | "amber" | "mint";

/** The inks of one animal. Gonads sit across the wheel from the rim, so each has contrast inside it. */
interface Tones {
  rim: RGB;
  body: RGB;
  organ: RGB;
  arm: RGB;
  thread: RGB;
  flash: RGB; // paler than the rim, or the ring of light would not show
}

// The shared palette has no rose, violet or mint, so those tones live here.
// They are kept a little chalky: lit from inside, not neon.
const ROSE: RGB = [255, 132, 164], PLUM: RGB = [132, 42, 104], GOLD: RGB = [255, 216, 140];
const VIOLET: RGB = [172, 144, 255], INDIGO: RGB = [70, 54, 170], PINK: RGB = [255, 146, 196];
const CORAL: RGB = [255, 104, 92], UMBER: RGB = [136, 74, 44];
const MINT: RGB = [138, 246, 172], PINE: RGB = [16, 104, 84], LILAC: RGB = [200, 160, 255];

const TONES: Record<Hue, Tones> = {
  aqua: { rim: TQ, body: mix(DEEP, SEA, 0.45), organ: mix(SAND, EMBER, 0.25), arm: mix(FLASH, FOAM, 0.35), thread: SEA, flash: mix(FLASH, FOAM, 0.4) },
  rose: { rim: ROSE, body: PLUM, organ: GOLD, arm: mix(ROSE, FOAM, 0.6), thread: mix(PLUM, ROSE, 0.5), flash: mix(ROSE, FOAM, 0.25) },
  violet: { rim: VIOLET, body: INDIGO, organ: PINK, arm: mix(VIOLET, FOAM, 0.55), thread: mix(INDIGO, VIOLET, 0.4), flash: mix(VIOLET, FOAM, 0.25) },
  amber: { rim: SAND, body: UMBER, organ: CORAL, arm: mix(SAND, FOAM, 0.55), thread: mix(EMBER, SAND, 0.2), flash: mix(SAND, FOAM, 0.25) },
  mint: { rim: MINT, body: PINE, organ: LILAC, arm: mix(MINT, FOAM, 0.6), thread: mix(PINE, MINT, 0.4), flash: mix(MINT, FOAM, 0.25) },
};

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
  hue?: Hue; // default aqua
  lean?: number; // radians, about -0.3..0.3; positive tips the crown right, for travelling right
};

/** A jellyfish with the centre of its bell margin at (x, y). */
export function jellyfish(g: Grid, p: Jelly) {
  const detail = p.detail ?? true, warm = clamp01(p.warm ?? 0), disturb = clamp01(p.disturb ?? 0);
  const R0 = (detail ? 22 : 9) * p.size;
  const below = THREAD * R0, above = R0;
  if (R0 < 2 || !onGrid(g, p.y + (below - above) / 3, (below + above) / 3 + 4 * p.size + 2)) return;
  if (p.x + R0 * 2.4 < 0 || p.x - R0 * 2.4 >= g.cols) return;

  const seed = p.seed ?? 0;
  const t = p.t + hash(seed, 71) * PERIOD * 5; // no two pulse together
  // The squeeze starts at the crown and reaches the margin a moment later.
  const sTop = squeeze(t), sRim = squeeze(t - 0.35);
  const h = R0 * (0.74 + 0.05 * sTop);
  const aTop = R0 * (1 - 0.1 * sTop), aRim = R0 * (1 - 0.1 * sRim);

  // Each squeeze lifts the body by less than a row, then it settles back.
  const cx = p.x, bob = 0.7 * Math.min(1, R0 / 22), cy = p.y + bob * (0.5 - squeeze(t - 0.4));
  const lean = Math.min(0.4, Math.max(-0.4, p.lean ?? 0));
  const tilt = lean + 0.05 * Math.sin(t * 0.19 + seed * 1.9);
  const cos = Math.cos(tilt), sin = Math.sin(tilt);

  // Light: a slow regular ring, plus a faint one per pulse while something is close.
  const since = (t + 3) % FLASH_EVERY, sincePulse = ((t % PERIOD) + PERIOD) % PERIOD;
  const slow = 0.65 * Math.exp(-since / 2), quick = 0.5 * disturb * Math.exp(-sincePulse / 2);
  // A click sends a wider wave down, and what it has passed keeps glowing for a while.
  const poke = p.poke !== undefined && p.poke >= 0 && p.poke < POKE_ENDS ? p.poke : -1;
  const front = 1.15 * poke - 0.95;
  const wave = poke < 0 ? 0 : 0.6 * step(0, 0.4, poke) * (1 - step(2.8, 4.2, poke));
  const held = poke < 0 ? 0 : step(0, 0.4, poke) * (1 - step(3, POKE_ENDS, poke));
  // Rings start just above the crown, so they fade in instead of popping.
  const glow = (d: number) => {
    let v = 0;
    if (slow > 0.02) v += slow * bell((d + 1.25 - 1.1 * since) / 0.25);
    if (quick > 0.02) v += quick * bell((d + 1.25 - 1.1 * sincePulse) / 0.25);
    if (wave > 0.01) v += wave * bell((d - front) / 0.32);
    return v > 1 ? 1 : v;
  };
  const linger = (d: number) => (held > 0.01 ? held * step(0.35, -0.35, d - front) : 0);

  const tone = TONES[p.hue ?? "aqua"], flash = tone.flash;
  const rim = mix(tone.rim, SAND, warm * 0.6), body = mix(tone.body, EMBER, warm * 0.4);
  const organ = tone.organ, arm = mix(tone.arm, SAND, warm * 0.7);
  const lit = p.lit * (1 + 0.15 * disturb);

  /** Visit every grid row a strand crosses, giving its body-space depth and screen column. */
  const strand = (root: number, length: number, at: (y: number) => number, draw: (r: number, c: number, y: number) => void) => {
    const top = cy + (root * sin) / 1.5, r0 = Math.max(0, Math.ceil(top));
    const r1 = Math.min(g.rows - 1, Math.floor(top + (length * cos) / 1.5));
    for (let r = r0; r <= r1; r++) {
      const y = ((r - top) * 1.5) / cos;
      // Travelling, the water also drags the far end back in a curve.
      const drag = 0.09 * lean * R0 * (y / R0) ** 2;
      draw(r, cx + (at(y) - drag) * cos - y * sin, y);
    }
  };

  // Tentacles first: they hang behind the arms. The -d term is the lag.
  const threads = detail ? 8 : 5;
  for (let k = 0; k < threads; k++) {
    const len = THREAD * R0 * (0.82 + 0.18 * hash(k, seed + 5));
    const root = aRim * Math.sin(((k + 0.5) / threads) * Math.PI - Math.PI / 2);
    const at = (y: number) => {
      const d = y / R0, q = y / len;
      return root * (1 - 0.2 * q) + 0.11 * R0 * Math.pow(q, 1.2) * Math.sin(TAU * (t / PERIOD - 0.36 * d) + 0.8 * k);
    };
    strand(root, len, at, (r, c, y) => {
      const q = y / len, f = glow(y / R0), l = linger(y / R0);
      // Beads of light sit at fixed places along the thread.
      const bead = detail && (Math.round(y / 1.5) + k * 3) % 7 === 0;
      const v = 0.42 * (1 - q) + (bead ? 0.3 : 0.08);
      put(g, Math.round(c), r, bead || f > 0.4 ? pick(R_BEAD, 0.45 + 0.5 * (1 - q) + f) : pick(R_THREAD, 1 - q), mix(mix(tone.thread, rim, bead ? 1 : 0.5 + 0.5 * l), flash, f), lit * (0.38 + v + 0.5 * f + 0.35 * l));
    });
  }

  // Oral arms: thick, ruffled ribbons, outer pair behind the inner pair.
  for (const k of detail ? [0, 3, 1, 2] : [0, 2]) {
    const slot = detail ? -0.33 + 0.22 * k : -0.12 + 0.12 * k;
    const len = ARM * R0 * (0.85 + 0.15 * hash(k, seed + 9)), root = aRim * slot;
    const at = (y: number) => {
      const d = y / R0, q = y / len;
      return root * (1 + 1.3 * q) + 0.08 * R0 * q * Math.sin(TAU * (t / PERIOD - 0.42 * d) + 1.7 * k);
    };
    strand(root, len, at, (r, c, y) => {
      const d = y / R0, q = y / len, f = glow(d), l = linger(d);
      const base = 0.1 * R0 * (1 - q), ruffle = 22 * d + 2 * k;
      // The two edges ruffle out of step, which is what makes it a ribbon.
      const wl = base * (1 + 0.45 * Math.sin(ruffle)) + 0.4, wr = base * (1 + 0.45 * Math.sin(ruffle + 2.2)) + 0.4;
      for (let i = Math.ceil(c - wl); i <= c + wr; i++) {
        const n = (i - c) / (i < c ? wl : wr);
        const v = (0.12 + 0.75 * n * n + 0.12 * Math.sin(ruffle + 3 * n)) * (1 - 0.45 * q);
        put(g, i, r, pick(R_FRILL, v + 0.4 * f), mix(mix(body, arm, clamp01(0.25 + v + 0.3 * l)), flash, f), lit * (0.5 + 0.75 * v + 0.3 * f + 0.15 * l));
      }
    });
  }

  const organs = R0 < 17 ? GONADS_FEW : GONADS;

  // The bell, over the roots of everything that trails.
  const lapMax = detail ? 2.3 * Math.max(0.7, p.size) : 0.8, spanX = R0 + 1, spanY = h + 2;
  const slant = Math.abs(sin);
  const c0 = Math.max(0, Math.floor(cx - spanX - spanY * slant)), c1 = Math.min(g.cols - 1, Math.ceil(cx + spanX + spanY * slant));
  const rTop = Math.max(0, Math.floor(cy - (spanY + spanX * slant) / 1.5)), rBot = Math.min(g.rows - 1, Math.ceil(cy + (lapMax + spanX * slant) / 1.5) + 1);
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

      const f = glow(y / R0), l = linger(y / R0);
      const code = pick(R_BODY, v * 0.85 + 0.35 * f);
      let ink: RGB = mix(body, rim, clamp01(Math.max(edge, margin, v * 0.9 + 0.3 * l, canal * 0.8)));
      if (warmth > 0.05) ink = mix(ink, organ, clamp01(warmth * 1.3));
      if (edge > 0.9) ink = mix(ink, FOAM, 0.25);
      if (f > 0.02) ink = mix(ink, flash, f);
      put(g, c, r, code, ink, lit * (0.6 + 0.6 * clamp01(v) + 0.3 * f + 0.15 * l));
    }
  }

  // A few sparks come loose where the wave passes and drift off, fading.
  if (poke < 0) return;
  for (let i = 0; i < (detail ? 12 : 5); i++) {
    const d = -0.5 + 2.2 * hash(i, seed + 21), side = i % 2 ? 1 : -1;
    const born = Math.max(0.1, (d + 0.95) / 1.15), age = (poke - born) / 2.8;
    if (age <= 0 || age >= 1) continue;
    const out = (d < 0 ? 1.02 : 0.75) + 0.4 * age * (0.5 + hash(i, seed + 22));
    const x = side * out * R0 - lean * d * R0, y = (d - 0.3 * age) * R0 + 1.5 * Math.sin(2 * age + i);
    const k = Math.sin(Math.PI * Math.sqrt(age));
    put(g, Math.round(cx + x * cos - y * sin), Math.round(cy + (x * sin + y * cos) / 1.5), pick(R_BEAD, 0.95 * k), mix(rim, flash, k), p.lit * k);
  }
}

const HUES = Object.keys(TONES) as Hue[];

export const lab: Record<string, Painter> = {
  jellyHues: (g, { t }) => HUES.forEach((hue, i) => jellyfish(g, { x: g.cols * (0.1 + 0.2 * i), y: g.rows * 0.3, size: Math.min(1.1, g.cols / 250), t, lit: 1, seed: i, hue })),
  jellyPoke: (g, { t }) => HUES.slice(0, 3).forEach((hue, i) => jellyfish(g, { x: g.cols * (0.2 + 0.3 * i), y: g.rows * 0.3, size: Math.min(1.3, g.cols / 200), t, lit: 1, seed: i, hue, poke: t % 10 })),
  jellyLean: (g, { t }) => [-0.3, 0.3].forEach((lean, i) => jellyfish(g, { x: g.cols * (0.3 + 0.4 * i), y: g.rows * 0.3, size: Math.min(1.3, g.cols / 150), t, lit: 1, seed: i, hue: i ? "mint" : "rose", lean })),
  jellyfish: (g, { t }) => jellyfish(g, { x: g.cols / 2, y: g.rows * 0.3, size: Math.min(1.4, g.cols / 60), t, lit: 1 }),
  jellyWarm: (g, { t }) => jellyfish(g, { x: g.cols / 2, y: g.rows * 0.3, size: 1, t, lit: 1, warm: 1, disturb: 1, seed: 3 }),
  jellies: (g, { t }) => {
    for (let i = 0; i < 5; i++) jellyfish(g, { x: g.cols * (0.12 + 0.19 * i), y: g.rows * (0.25 + 0.3 * hash(i, 1)), size: 0.8 + 0.2 * i, t, lit: 0.8, seed: i, detail: false });
    jellyfish(g, { x: g.cols * 0.3, y: g.rows * 0.3, size: 0.5, t, lit: 1, seed: 9 });
    jellyfish(g, { x: g.cols * 0.7, y: g.rows * 0.3, size: 0.75, t, lit: 1, seed: 8, warm: 0.6 });
  },
};
