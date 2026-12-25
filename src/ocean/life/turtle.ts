// A sea turtle seen from the side and slightly above. Two things say turtle
// from across the page: the plated dome of the shell, and the long front
// flippers that sweep back together and then rest while it glides.
import { bell, clamp01, EMBER, FLASH, FOAM, hash, mix, pick, put, ramp, SAND, SEA, SPACE, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const SKIN = ramp(".:-~+oxO08@");
const BUBBLE = ramp(".:oO0");
const LONG = 60; // nose to rear flippers in columns at size 1
const STROKE = 5; // seconds
const EYE = { x: 0.425, y: -0.035 };
const NOSE = { x: 0.5, y: -0.01 };

/** 0 = flippers reaching forward, 1 = swept back. Pull, rest, slow return. */
function sweep(t: number) {
  const u = (((t / STROKE) % 1) + 1) % 1;
  return step(0, 0.36, u) * (1 - step(0.56, 1, u));
}

interface Flipper {
  x: number; // shoulder
  y: number;
  cos: number;
  sin: number;
  long: number;
  wide: number;
  bend: number; // the tip trails the way it came
}

const flipper = (x: number, y: number, angle: number, long: number, wide: number, bend: number): Flipper => ({
  x, y, cos: Math.cos(angle), sin: Math.sin(angle), long, wide, bend,
});

/** Position on a flipper, or null off it: s runs root to tip, n is -1..1 across. */
function on(f: Flipper, x: number, y: number): { s: number; n: number } | null {
  const dx = x - f.x, dy = y - f.y;
  const s = (dx * f.cos + dy * f.sin) / f.long;
  if (s < 0 || s > 1) return null;
  const across = dy * f.cos - dx * f.sin - f.bend * f.long * s * s;
  // Broad at the wrist, drawn out to a rounded point.
  const half = f.wide * (0.62 + 1.5 * s * (1 - s)) * Math.sqrt(1 - s * s * s);
  const n = across / half;
  return Math.abs(n) > 1 ? null : { s, n };
}

/**
 * (x, y) is the middle of the shell. heading is the way it swims in radians on
 * screen, clockwise: 0 = right, PI = left, a little more than 0 noses down.
 * It is mirrored when it swims left, so the shell is always on top.
 * A poke is over by 5 s.
 */
export function turtle(g: Grid, p: Pose & { heading?: number }) {
  const S = LONG * p.size, { t, lit } = p;
  const poke = p.poke ?? Infinity;
  const joy = poke < 5 ? step(0, 1.1, poke) * (1 - step(2.9, 4.9, poke)) : 0;
  const heading = p.heading ?? 0;
  const flip = Math.cos(heading) < 0 ? -1 : 1;
  const pull = sweep(t);
  // It noses up a touch on the pull, and leans back happily when greeted.
  const turn = heading - flip * (0.05 * pull + 0.2 * joy);
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const cy = p.y - 1.4 * p.size * (pull - 0.5);

  const reach = S * 0.64;
  const c0 = Math.max(0, Math.floor(p.x - reach)), c1 = Math.min(g.cols - 1, Math.ceil(p.x + reach));
  const r0 = Math.max(0, Math.floor(cy - reach / 1.5)), r1 = Math.min(g.rows - 1, Math.ceil(cy + reach / 1.5));

  /** Body frame (units of S) to grid cells. */
  const place = (x: number, y: number) => ({
    c: p.x + (x * cos - y * flip * sin) * S,
    r: cy + ((x * sin + y * flip * cos) * S) / 1.5,
  });

  const deep = 1 + 0.3 * joy;
  const arm = 1.45 + (1.5 * pull - 0.75) * deep;
  const curl = 0.32 - 0.45 * pull;
  const kick = 0.18 * Math.sin((Math.PI * 2 * t) / STROKE + 1);
  const nearArm = flipper(0.17, 0.05, arm, 0.42, 0.052, curl);
  const farArm = flipper(0.17, -0.05, -0.35 - 0.72 * arm, 0.36, 0.044, -curl);
  const nearLeg = flipper(-0.22, 0.05, 2.6 + kick, 0.2, 0.034, 0.15);
  const farLeg = flipper(-0.22, -0.01, 3.35 - kick, 0.18, 0.028, -0.15);
  const eye = place(EYE.x, EYE.y), eyeC = Math.round(eye.c), eyeR = Math.round(eye.r);
  const pupil = Math.max(1.3, 0.032 * S);
  const content = step(0.1, 0.4, poke) * (1 - step(1.2, 1.5, poke)); // eye closed
  const idle = ((t % 7.1) + 7.1) % 7.1 < 0.16;

  for (let r = r0; r <= r1; r++) {
    const dy = ((r - cy) * 1.5) / S;
    for (let c = c0; c <= c1; c++) {
      const dx = (c - p.x) / S;
      const x = dx * cos + dy * sin, y = (dy * cos - dx * sin) * flip;
      let v = -1, k = 1, ink: RGB = SEA;

      const limb = (f: Flipper, dim: number) => {
        const h = on(f, x, y);
        if (!h) return false;
        const lead = f.sin > 0 ? -h.n : h.n; // the edge that meets the water
        const rim = step(0.45, 0.95, Math.abs(h.n)) * (lead > 0 ? 1 : 0.45);
        // Scales: a mosaic of pale lines, fixed to the flipper.
        const a = (h.s * f.long * S) / 3.2, q = (h.n + 1) * 1.5;
        const seam = hash(Math.floor(a + 0.5 * (Math.floor(q) % 2)) + 7, Math.floor(q)) * 0.22;
        v = 0.22 + seam + 0.42 * rim;
        ink = mix(mix(SEA, TQ, 0.35 + 0.5 * rim), FLASH, 0.45 * rim);
        k = dim * (0.78 + 0.35 * rim);
        return true;
      };

      const q = (x + 0.02) / 0.275;
      const arch = Math.abs(q) < 1 ? Math.pow(1 - q * q, 0.62) : 0;
      const roof = -0.185 * arch * (1 + 0.12 * q), hem = 0.075 * Math.sqrt(arch);
      const inShell = arch > 0 && y > roof && y < hem;
      const head = Math.hypot((x - 0.415) / (x > 0.415 ? 0.092 : 0.1), (y + 0.02) / 0.072);
      const neck = x > 0.18 && x < 0.38 && Math.abs(y - 0.012 + 0.1 * (x - 0.18)) < 0.045;

      if (limb(nearArm, 1)) {
        // nearest to us, over everything
      } else if (head < 1) {
        const ex = (c - eyeC) * flip, ey = (r - eyeR) * 1.5;
        const mouth = x > 0.425 && Math.abs(y - 0.022 + 5 * (x - 0.455) ** 2) * S < 0.75;
        if (Math.hypot(ex, ey) < pupil) {
          // A dark eye with one glint; closed, it is a single pale line.
          if (content > 0.5 || idle) v = Math.abs(ey) < 0.7 ? 0.8 : -2;
          else v = ex >= 0 && ex < pupil * 0.6 && ey <= 0 && ey > -0.7 * pupil ? 1 : -2;
          ink = FOAM;
          k = 1.1;
        } else if (mouth) v = -2;
        else {
          const rim = step(0.72, 1, head);
          v = 0.3 + 0.14 * hash(Math.floor(x * S * 0.4), Math.floor(y * S * 0.4)) + 0.3 * rim;
          ink = mix(mix(SEA, TQ, 0.65), FLASH, 0.4 * rim);
          k = 0.9 + 0.2 * rim;
        }
      } else if (inShell) {
        const d = (y - roof) / (hem - roof);
        const lon = Math.asin(q); // plates narrow towards the ends of the dome
        const px = S * 0.275 * Math.cos(lon), py = (hem - roof) * S;
        // Three rows: along the spine, the big side plates, and the rim.
        const zig = 0.3 + 0.05 * Math.cos(lon * 4 + 0.4);
        const row = d < zig ? 0 : d < 0.78 ? 1 : 2;
        const across = row === 0 ? 1.62 : row === 1 ? 1.35 : 3.4;
        const f = lon * across + (row === 1 ? 0.5 : 0) + (row < 2 ? 0.18 * (d - 0.5) * q : 0);
        const cell = Math.abs(f - Math.round(f));
        const gap = Math.min((cell / across) * px, Math.min(Math.abs(d - zig), Math.abs(d - 0.78)) * py);
        const plate = hash(Math.round(f + 0.5) + 20, row);
        const edge = Math.min(d, 1 - d) * py;
        if (edge < 1.1) {
          v = 0.72;
          ink = mix(TQ, FOAM, 0.35 * (1 - d));
        } else if (gap < 0.75) {
          v = 0.05;
          ink = EMBER;
          k = 0.7;
        } else {
          const sun = 1 - 0.55 * d + 0.12 * q;
          v = 0.28 + 0.32 * sun + 0.16 * (plate - 0.5) + 0.12 * bell((gap - 1.6) / 0.8);
          ink = mix(EMBER, SAND, clamp01(0.2 + 0.75 * sun * (0.75 + 0.5 * plate)));
          k = 0.6 + 0.45 * sun;
        }
      } else if (neck) {
        v = 0.3;
        ink = mix(SEA, TQ, 0.4);
        k = 0.75;
      } else if (!limb(nearLeg, 0.9) && !limb(farArm, 0.68)) limb(farLeg, 0.6);

      if (v === -1) continue;
      g.letters[r * g.cols + c] = SPACE;
      if (v >= 0) put(g, c, r, pick(SKIN, clamp01(v)), ink, k * lit);
    }
  }

  if (poke < 5) {
    const nose = place(NOSE.x + 0.02, NOSE.y);
    for (let i = 0; i < 9; i++) {
      const age = poke - 0.1 - i * 0.27;
      if (age <= 0 || age >= 2.4) continue;
      const grow = age / 2.4, k = Math.min(1, age * 6) * (1 - step(1.5, 2.4, age));
      const x = nose.c + (0.6 + 2.2 * grow) * Math.sin(age * 2.4 + i * 1.9);
      put(g, x, nose.r - 1 - age * (5 + 2 * hash(i, 3)), pick(BUBBLE, 0.25 + 0.6 * grow), mix(FLASH, FOAM, grow), k * lit);
    }
  }
}

const mid = (g: Grid, t: number, size = 1) => ({ x: g.cols / 2, y: g.rows / 2, size, t, lit: 1 });

export const lab: Record<string, Painter> = {
  turtle: (g, { t }) => turtle(g, mid(g, t)),
  turtlePoke: (g, { t }) => turtle(g, { ...mid(g, t), poke: t % 10 }),
  turtleLeft: (g, { t }) => turtle(g, { ...mid(g, t), heading: Math.PI + 0.25 }),
  turtleSizes: (g, { t }) => {
    turtle(g, { ...mid(g, t, 0.5), x: g.cols * 0.15, heading: 0.2 });
    turtle(g, { ...mid(g, t, 1.6), x: g.cols * 0.62 });
  },
};
