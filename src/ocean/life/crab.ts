// A small crab on patrol: a few sideways steps, then a long think. Click it
// and it throws up both claws and gives two happy snaps.
import { bell, clamp01, EMBER, FOAM, mix, SAND, step, type Grid } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";
import { DARK, EYE, sculpt } from "./octopus.ts";

const BEAT = 8.5; // seconds per outing, most of it standing still
const STRIDE = 5.5;

/** Where the crab is on its patrol, in cells from the middle, and how briskly it is moving (0..1). */
function patrol(t: number, walk: number, seed: number) {
  if (walk <= 0) return { at: 0, busy: 0 };
  const n = Math.floor(t / BEAT + seed * 0.37), f = t / BEAT + seed * 0.37 - n;
  // Stops are points along a slow sine, so one outing is never more than ten cells.
  const turn = Math.min(0.9, 10 / walk);
  const stop = (i: number) => walk * Math.sin(i * turn + seed);
  return { at: stop(n) + (stop(n + 1) - stop(n)) * step(0, 0.42, f), busy: step(0, 0.06, f) * (1 - step(0.34, 0.42, f)) };
}

/** Cells from the middle of its patrol right now, so a click can be matched to the crab itself. */
export const crabAt = (t: number, walk = 0, seed = 0) => patrol(t, walk, seed).at;

/** A crab about 27 wide by 9 rows. (x, y) is the ground at the middle of a patrol `walk` cells either way. A poke is over by 4 s. */
export function crab(g: Grid, p: Pose & { walk?: number }) {
  const { t, size } = p, seed = p.seed ?? 0, poke = p.poke ?? Infinity;
  const { at, busy } = patrol(t, p.walk ?? 0, seed);
  const body = sculpt(g, { ...p, x: p.x + at }, 15, 20);
  if (!body) return;
  const cheer = poke < 4 ? step(0, 0.7, poke) * (1 - step(3.1, 4, poke)) : 0;
  const snap = poke < 4 ? bell((poke - 1.25) / 0.24) + bell((poke - 2.65) / 0.24) : 0;
  // Breathing, a bob with the steps, and a stretch up on its toes when greeted.
  const gait = at / size / STRIDE;
  const y0 = 0.15 * Math.sin((2 * Math.PI * t) / 4) + 0.3 * busy * Math.sin(4 * Math.PI * gait) + 0.8 * cheer;

  const open = 1 - 0.9 * bell((((t + seed * 2.3) % 6.1) - 5.4) / 0.14); // a blink

  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      // Step phase comes from distance covered, so planted feet stay planted.
      const q = gait + i * 0.27 + (side > 0 ? 0.5 : 0), f = q - Math.floor(q);
      const plant = f < 0.6 ? 0.5 - f / 0.6 : (f - 0.6) / 0.4 - 0.5;
      const lift = f < 0.6 ? 0 : Math.sin(((f - 0.6) / 0.4) * Math.PI) * busy;
      const foot = side * (11.2 - 2.1 * i) + plant * 0.6 * STRIDE * 0.5;
      const hip = side * (6.3 - 1.1 * i), knee = side * (9.6 - 1.7 * i) + plant * 0.7;
      body.limb({ pts: [hip, 4.6 + y0, knee, 5.6 - 0.75 * i + lift + 0.5 * y0, foot, 0.5 + 1.3 * lift], r0: 0.95, r1: 0.45, layer: 1 + i * 0.6, tone: 0.75 + 0.08 * i });
    }
    // Arm and claw: tucked at the side, thrown up when it cheers.
    const wag = 0.25 * Math.sin((2 * Math.PI * t) / 6 + side) * (1 - cheer);
    const cx = side * 10.6, cy = 6.6 + 5 * cheer + wag + y0;
    body.limb({ pts: [side * 6, 6 + y0, side * (9.8 + 1.2 * cheer), 5 + 2.5 * cheer + y0, cx, cy], r0: 1.1, r1: 1.2, layer: 5, tone: 0.9 });
    body.blob(cx, cy + 0.6, 2.5, 2.2, 7, { tone: 1.05, fill: 0.15 });
    const gape = 0.95 + 0.2 * cheer - 0.85 * Math.min(1, snap);
    for (const jaw of [-1, 1]) {
      // Fingers bow out and meet again at the tips, leaving a clear notch between.
      const x1 = cx + jaw * (1.1 + 0.9 * gape), y1 = cy + 3;
      body.limb({ pts: [cx + jaw * 1.1, cy + 1, x1, y1, x1 - jaw * 0.5, y1 + 2.2], r0: 1.05, r1: 0.55, layer: 6, tone: 1.3 });
    }
    // Eyes on stalks, big and close to the shell until it perks up.
    const ex = side * 3.3, ey = 11.3 + 1.2 * cheer + y0;
    body.limb({ pts: [side * 2.8, 8 + y0, ex, ey], r0: 0.8, r1: 0.7, layer: 8, tone: 0.95 });
    body.blob(ex, ey, 2.2, 2.1 * open, 9, { kind: EYE, tone: 0.72, flat: true });
    if (open > 0.5) body.blob(ex, ey - 0.1, 0.75, 0.75, 10, { kind: DARK, flat: true });
  }
  body.blob(0, 5.9 + y0, 8, 4.3, 6.6, { fill: 0.16 });
  // A small smile.
  for (const x of [-2, -1, 0, 1, 2]) body.blob(x, (Math.abs(x) > 1 ? 5.9 : 4.4) + y0, 0.55, 0.65, 7.7, { kind: DARK, flat: true });

  body.paint((kind, v, skin) => {
    if (kind === EYE) return { ink: mix(SAND, FOAM, 0.75), v };
    return { ink: mix(mix(EMBER, SAND, clamp01(1.25 * v - 0.25 + 0.3 * (skin - 0.5))), FOAM, 0.5 * step(0.82, 1, v)), v };
  });
}

export const lab: Record<string, Painter> = {
  crab: (g, { t }) => crab(g, { x: g.cols / 2, y: g.rows * 0.6, size: 1, t, lit: 1, walk: 30 }),
  crabPoke: (g, { t }) => crab(g, { x: g.cols / 2, y: g.rows * 0.6, size: 1, t, lit: 1, poke: t % 10 }),
  crabSizes: (g, { t }) => [0.6, 1, 1.6].forEach((size, i) => crab(g, { x: g.cols * [0.15, 0.4, 0.75][i], y: g.rows * 0.6, size, t, lit: 1, seed: i, walk: 8 })),
};
