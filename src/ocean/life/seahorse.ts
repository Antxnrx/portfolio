// A seahorse, upright and unhurried. The body is a tube around a curved spine,
// from the neck over a round belly to a curled tail, and the bony rings are
// bands of light across it. The head is built from a few simple shapes in its
// own frame so it can nod. Clicked, it bows while its rings light up in turn.
import { bell, clamp01, EMBER, FLASH, FOAM, mix, pick, put, R_FOAM, SAND, smooth, step, TQ, type Grid } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

// Spine from the neck to the tail tip: x (towards the snout), y (down), radius, in cells.
const KNOTS = [
  [-0.5, -16, 2.8], [-1.8, -12, 2.6], [0, -7, 3.9], [1.8, -1.5, 4.9], [1.2, 4, 4.1], [-1.2, 9, 2.7],
  [-3.2, 13.5, 2], [-3.2, 18, 1.8], [-0.4, 21.3, 1.6], [3.8, 21.3, 1.4], [6.6, 18.4, 1.25], [5.9, 15, 1.1], [3.1, 14.3, 0.95], [2, 16.8, 0.8],
] as const;
const N = 84;
const RING = 3; // cells between rings, two rows so they stay legible
const HIP = [0.5, 5] as const; // the bow bends from here
const NECK = [-1, -13] as const;

// Catmull-Rom through the knots: x, y, radius, distance from the neck.
const SPINE = (() => {
  const out = new Float32Array(N * 4);
  let s = 0;
  for (let i = 0; i < N; i++) {
    const f = (i / (N - 1)) * (KNOTS.length - 1), j = Math.min(KNOTS.length - 2, Math.floor(f)), k = f - j;
    const at = (n: number) => KNOTS[Math.min(KNOTS.length - 1, Math.max(0, n))];
    for (let a = 0; a < 3; a++) {
      const p0 = at(j - 1)[a], p1 = at(j)[a], p2 = at(j + 1)[a], p3 = at(j + 2)[a];
      out[i * 4 + a] = 0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k ** 3);
    }
    if (i) s += Math.hypot(out[i * 4] - out[i * 4 - 4], out[i * 4 + 1] - out[i * 4 - 3]);
    out[i * 4 + 3] = s;
  }
  return out;
})();
const TIP = SPINE[N * 4 - 1];

/** Distance from (x, y) to a tapering stick, as a share of its radius there. */
function stick(x: number, y: number, ax: number, ay: number, ar: number, bx: number, by: number, br: number) {
  const dx = bx - ax, dy = by - ay;
  const k = clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(x - ax - dx * k, y - ay - dy * k) / (ar + (br - ar) * k);
}

/** A seahorse centred on (x, y), about 22 cells wide and 30 rows tall. */
export function seahorse(g: Grid, p: Pose & { facing?: 1 | -1 }) {
  const S = p.size, face = p.facing ?? 1, t = p.t + (p.seed ?? 0) * 3.1;
  const poke = p.poke ?? Infinity;
  const bow = step(0, 1.7, poke) * step(4.8, 2.5, poke);
  const y0 = p.y + 0.8 * Math.sin(t * 0.8) * Math.min(1, S);
  const wide = 17 * S + 1, tall = (25 * S) / 1.5 + 1;
  const c0 = Math.max(0, Math.floor(p.x - wide)), c1 = Math.min(g.cols - 1, Math.ceil(p.x + wide));
  const r0 = Math.max(0, Math.floor(y0 - tall)), r1 = Math.min(g.rows - 1, Math.ceil(y0 + tall));
  if (c0 > c1 || r0 > r1 || p.lit <= 0.02) return;

  // Pose the spine: the upper body leans with the bow, the tail swings a touch.
  const lean = 0.3 * bow + 0.025 * Math.sin(t * 0.55), swing = 0.05 * Math.sin(t * 0.6 + 1);
  const sp = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const x = SPINE[i * 4] - HIP[0], y = SPINE[i * 4 + 1] - HIP[1];
    const a = y < 0 ? lean * smooth(-y / 16) : -swing * smooth(y / 14);
    sp[i * 2] = HIP[0] + x * Math.cos(a) - y * Math.sin(a);
    sp[i * 2 + 1] = HIP[1] + x * Math.sin(a) + y * Math.cos(a);
  }
  // The head follows the neck and nods a little further.
  const nx = NECK[0] - HIP[0], ny = NECK[1] - HIP[1];
  const hx = HIP[0] + nx * Math.cos(lean) - ny * Math.sin(lean), hy = HIP[1] + nx * Math.sin(lean) + ny * Math.cos(lean);
  const nod = lean + 0.28 * bow + 0.03 * Math.sin(t * 0.9), hc = Math.cos(nod), hs = Math.sin(nod);
  const ex = 2.6, ey = -5.2; // eye, in the head's frame
  const eyeC = Math.floor(p.x + face * S * (hx + ex * hc - ey * hs)), eyeR = Math.floor(y0 + (S * (hy + ex * hs + ey * hc)) / 1.5);
  const front = TIP * ((poke - 0.1) / 4); // where the travelling light is
  const lamp = step(0, 0.3, poke) * step(4.9, 4.2, poke);

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const x = ((c + 0.5 - p.x) / S) * face, y = ((r + 0.5 - y0) * 1.5) / S;

      const X = (x - hx) * hc + (y - hy) * hs, Y = (y - hy) * hc - (x - hx) * hs;
      const skull = Math.hypot((X - 1.4) / 4.1, (Y + 4.6) / 3.4);
      const snout = Math.min(stick(X, Y, 3, -3.9, 2, 10, -2.1, 1.05), Math.hypot((X - 10.4) / 1.1, (Y + 2) / 1.6));
      const crown = Math.min(
        stick(X, Y, -0.6, -7, 1.5, -2.4, -11.4, 0.7),
        stick(X, Y, 0.8, -7.2, 1.5, 0.6, -12, 0.7),
        stick(X, Y, 2, -7, 1.3, 3.2, -10.8, 0.7),
      );
      const head = Math.min(skull, snout, crown);
      if (head < 1) {
        if (Math.abs(c - eyeC) < 1.5 * S && Math.abs(r - eyeR) < 1.01) {
          const mid = c === eyeC && r === eyeR;
          put(g, c, r, mid ? 64 : 46, mid ? FOAM : EMBER, p.lit * (mid ? 1.15 : 0.6));
          continue;
        }
        let s = 0.42 + 0.4 * step(0.35, 0.95, head);
        if (snout < 1 && skull > 1) s = 0.55 + 0.35 * step(-1.2, 0.8, -(Y + 3)); // lit from above
        s -= 0.45 * bell((Math.hypot(X - 3.4, Y + 4.4) - 5.2) / 0.6) * (X < 1.5 ? 1 : 0); // cheek
        const tip = crown < 1 && Y < -9 ? 0.7 : 0;
        put(g, c, r, pick(R_FOAM, Math.max(0.12, s)), mix(mix(EMBER, SAND, 0.35 + 0.65 * s), TQ, tip), p.lit * (0.45 + 0.7 * s));
        continue;
      }

      let best = 9, i = 0;
      for (let k = 0; k < N; k++) {
        const dx = x - sp[k * 2], dy = y - sp[k * 2 + 1];
        const d = (dx * dx + dy * dy) / (SPINE[k * 4 + 2] * SPINE[k * 4 + 2]);
        if (d < best) { best = d; i = k; }
      }
      if (best < 1) {
        const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
        const tx = sp[b * 2] - sp[a * 2], ty = sp[b * 2 + 1] - sp[a * 2 + 1];
        // v runs from the back (-1) to the belly (1).
        const v = ((x - sp[i * 2]) * ty - (y - sp[i * 2 + 1]) * tx) / (Math.hypot(tx, ty) * SPINE[i * 4 + 2]);
        const s0 = SPINE[i * 4 + 3];
        const ring = 0.5 + 0.5 * Math.cos((Math.PI * 2 * (s0 + 0.7 * v * v)) / RING);
        const rim = step(0.6, 1, Math.abs(v));
        const light = lamp * bell((s0 - front) / 5) * (0.35 + 0.65 * ring);
        const s = clamp01(0.2 + 0.42 * ring + 0.2 * rim + 0.14 * step(-0.6, 0.7, v) + 0.4 * light);
        let ink = mix(EMBER, SAND, 0.15 + 0.85 * s);
        ink = mix(ink, TQ, 0.75 * ring * step(-0.45, -0.95, v)); // glints along the ridges of the back
        put(g, c, r, pick(R_FOAM, Math.max(0.12, s)), mix(ink, mix(FLASH, FOAM, 0.5), 0.85 * light), p.lit * (0.4 + 0.75 * s + 0.25 * light));
        continue;
      }

      // The back fin: a small fan whose rays ripple from top to bottom.
      const fx = -(x + 2.4), fy = (y - 3.2) / 5.2;
      if (fx > -1.5 && Math.abs(fy) < 1) {
        const edge = 5.2 * Math.sqrt(1 - fy * fy) + 0.5 * Math.sin(y * 1.3 - t * 7);
        if (fx < edge) {
          const ray = 0.5 + 0.5 * Math.sin(y * 2.1 + fx * 0.5 - t * 5);
          const s = 0.2 + 0.35 * ray + 0.25 * step(0.6, 1, fx / edge);
          put(g, c, r, pick(R_FOAM, s), mix(TQ, FLASH, ray), p.lit * (0.35 + 0.6 * s));
        }
      }
    }
  }
}

const mid = (g: Grid, t: number) => ({ x: g.cols / 2, y: g.rows / 2, size: 1, t, lit: 1 });

export const lab: Record<string, Painter> = {
  seahorse: (g, { t }) => seahorse(g, mid(g, t)),
  seahorseSizes: (g, { t }) => {
    seahorse(g, { ...mid(g, t), x: g.cols * 0.2, size: 0.6, facing: -1 });
    seahorse(g, { ...mid(g, t), x: g.cols * 0.7, size: 1.6, facing: -1 });
  },
  seahorsePoke: (g, { t }) => seahorse(g, { ...mid(g, t), poke: t % 10 }),
};
