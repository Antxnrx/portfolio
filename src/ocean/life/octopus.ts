// An octopus at rest: a round mantle, two kind eyes and eight arms that curl
// and uncurl in their own time. Click it and a wash of turquoise crosses its
// skin, the way a real one changes colour, while one arm lifts to wave.
import { bell, clamp01, DEEP, EMBER, FLASH, FOAM, mix, noise, pick, ramp, SAND, SPACE, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const BODY = ramp(".:;=+xoO08@"); // no blank: the body hides what is behind it

/** What a cell belongs to. Each creature chooses its own inks for these. */
export const SKIN = 0, PALE = 1, EYE = 2, DARK = 3, GLINT = 4;

export interface Limb {
  pts: number[]; // x, y pairs, evenly spaced
  r0: number; // radius at the root and at the tip
  r1: number;
  layer: number;
  tone?: number;
  tex?: number; // picks a different strip of skin texture per limb
  suckers?: number; // which side they sit on, -1 or 1; 0 or missing = none
}

/**
 * A jointed creature built from soft solids. Units are cell widths from the
 * pose, y up from the ground. Parts are kept in a small depth buffer and go to
 * the grid once, so overlaps stay clean however they are drawn.
 */
export function sculpt(g: Grid, p: Pose, half: number, up: number) {
  const { size } = p;
  const c0 = Math.max(0, Math.floor(p.x - half * size)), c1 = Math.min(g.cols, Math.ceil(p.x + half * size) + 1);
  const r0 = Math.max(0, Math.floor(p.y - (up * size) / 1.5)), r1 = Math.min(g.rows, Math.floor(p.y) + 2);
  if (c0 >= c1 || r0 >= r1) return null;
  const w = c1 - c0, n = w * (r1 - r0);
  const front = new Float32Array(n), light = new Float32Array(n), skin = new Float32Array(n), kind = new Uint8Array(n);
  const soft = 0.6 / size; // about half a cell, so thin parts never drop out
  const row = Math.floor(p.y);

  /** Visit cells whose centres fall in a box given in body units. */
  const scan = (x0: number, x1: number, y0: number, y1: number, f: (i: number, x: number, y: number) => void) => {
    const a = Math.max(c0, Math.floor(p.x + x0 * size)), b = Math.min(c1 - 1, Math.ceil(p.x + x1 * size));
    const t = Math.max(r0, Math.floor(row - (y1 * size) / 1.5)), u = Math.min(r1 - 1, Math.ceil(row + 1 - (y0 * size) / 1.5));
    for (let r = t; r <= u; r++) for (let c = a; c <= b; c++) f((r - r0) * w + c - c0, (c + 0.5 - p.x) / size, ((row + 0.5 - r) * 1.5) / size);
  };

  return {
    /** An ellipsoid lit from the upper left, turned by `rot`. `fill` lifts its shaded side. */
    blob(x: number, y: number, rx: number, ry: number, layer: number, o: { kind?: number; tone?: number; rot?: number; flat?: boolean; fill?: number } = {}) {
      const { tone = 1, rot = 0, fill = 0 } = o, big = Math.max(rx, ry) + soft, ca = Math.cos(rot), sa = Math.sin(rot);
      scan(x - big, x + big, y - big, y + big, (i, px, py) => {
        const dx = px - x, dy = py - y;
        const u = (dx * ca + dy * sa) / rx, v = (dy * ca - dx * sa) / ry, d = Math.hypot(u, v);
        const cover = clamp01(((1 - d) * Math.min(rx, ry) + soft) / (2 * soft));
        const f = layer + 0.5 * cover;
        if (cover < 0.4 || f <= front[i]) return;
        front[i] = f;
        kind[i] = o.kind ?? SKIN;
        const z = Math.sqrt(Math.max(0, 1 - d * d));
        light[i] = o.flat ? tone : tone * clamp01(0.3 + fill + 0.3 * z + ((0.36 - fill) * dy) / ry - (0.2 * dx) / rx) * (0.6 + 0.4 * cover);
        skin[i] = noise(dx * 0.32 + x + 60, dy * 0.32 + y + 20);
      });
    },
    /** A tapering tube along a line of points. */
    limb(l: Limb) {
      const { pts, tone = 1, tex = 0, suckers = 0 } = l, count = pts.length / 2 - 1;
      for (let k = 0; k < count; k++) {
        const x0 = pts[k * 2], y0 = pts[k * 2 + 1], dx = pts[k * 2 + 2] - x0, dy = pts[k * 2 + 3] - y0;
        const len = Math.hypot(dx, dy) || 0.001, wide = l.r0 + soft;
        scan(Math.min(x0, x0 + dx) - wide, Math.max(x0, x0 + dx) + wide, Math.min(y0, y0 + dy) - wide, Math.max(y0, y0 + dy) + wide, (i, px, py) => {
          const u = clamp01(((px - x0) * dx + (py - y0) * dy) / (len * len));
          const nx = px - x0 - dx * u, ny = py - y0 - dy * u, d = Math.hypot(nx, ny);
          const s = (k + u) / count, rad = l.r0 + (l.r1 - l.r0) * s;
          const cover = clamp01((rad + soft - d) / (2 * soft));
          const f = l.layer + 0.5 * cover * (1.1 - d / (rad + soft));
          if (cover < 0.35 || f <= front[i]) return;
          front[i] = f;
          const under = (suckers * (dx * ny - dy * nx)) / len / (rad + soft);
          const at = (s * count * len) / 2.3;
          const cup = suckers && under > 0.2 && s > 0.12 && at - Math.floor(at) < 0.55;
          kind[i] = cup ? PALE : SKIN;
          const lit = clamp01(0.45 + (0.42 * ny - 0.22 * nx) / (rad + soft) + 0.12 * (1 - d / (rad + soft)));
          light[i] = tone * (cup ? 0.75 : lit) * (0.6 + 0.4 * cover);
          skin[i] = noise(s * count * len * 0.3 + tex * 17, tex + 5);
        });
      }
    },
    /** Send it to the grid. `ink` maps kind, light and skin texture to a colour. */
    paint(ink: (kind: number, v: number, skin: number, x: number, y: number) => { ink: RGB; v: number }) {
      for (let j = 0; j < n; j++) {
        if (!front[j]) continue;
        const c = c0 + (j % w), r = r0 + ((j / w) | 0), i = r * g.cols + c;
        // Pupils are holes: nothing glows there.
        if (kind[j] === DARK) {
          g.letters[i] = SPACE;
          g.rgb[i * 3] = g.rgb[i * 3 + 1] = g.rgb[i * 3 + 2] = 0;
          continue;
        }
        const s = ink(kind[j], light[j], skin[j], (c + 0.5 - p.x) / size, ((row + 0.5 - r) * 1.5) / size);
        const v = clamp01(s.v), k = p.lit * (0.35 + 0.8 * v);
        g.letters[i] = kind[j] === PALE ? 111 : pick(BODY, v);
        for (let q = 0; q < 3; q++) g.rgb[i * 3 + q] = Math.min(255, s.ink[q] * k);
      }
    },
  };
}

// Per side, back to front: length, root x, root y, first bend, layer, brightness.
const ARMS = [
  [23, 6.5, 9, 0.3, 1, 0.72],
  [27, 6, 6.5, -0.75, 3, 0.9],
  [20, 4, 5.5, -1.15, 5, 1],
  [13, 1.6, 5.5, -1.45, 7, 1.05],
] as const;

/** An octopus about 46 wide by 22 rows. (x, y) is the centre of its base. A poke is over by 7 s. */
export function octopus(g: Grid, p: Pose) {
  const { t } = p, seed = p.seed ?? 0, poke = p.poke ?? Infinity;
  const body = sculpt(g, p, 28, 36);
  if (!body) return;
  const wave = poke < 7 ? step(0, 1.3, poke) * (1 - step(4.4, 6.8, poke)) : 0;
  const breath = Math.sin((2 * Math.PI * t) / 5.5);

  for (let a = 0; a < 8; a++) {
    const side = a & 1 ? 1 : -1, [len, rx, ry, bend, layer, tone] = ARMS[a >> 1];
    const lift = a === 1 ? wave : 0;
    const curl = 3.5 + 1.1 * Math.sin((2 * Math.PI * t) / (10 + a) + a * 2.4 + seed);
    const hail = 0.4 * Math.sin((2 * Math.PI * Math.min(poke, 7)) / 2.1);
    const n = 26, pts = [side * rx, ry];
    let x: number = rx, y: number = ry;
    for (let i = 1; i <= n; i++) {
      const u = i / n, rad = 2.2 - 1.6 * u;
      const rest = bend * (1 - step(0.05, 0.42, u)) + curl * step(0.42, 1.05, u) + 0.12 * Math.sin(5 * u - t * 0.7 + a);
      // Out, up, and over at the tip: a hand held up in greeting.
      const up = 0.1 + 1.35 * step(0.05, 0.45, u) - (0.9 + hail) * step(0.55, 1, u) + hail * 0.3 * u;
      const at = rest + (up - rest) * lift;
      x += (Math.cos(at) * len) / n;
      // The floor carries the arm rather than letting it sink in.
      y = Math.max(rad * 0.8, y + (Math.sin(at) * len) / n);
      pts.push(side * x, y);
    }
    body.limb({ pts, r0: 2.3, r1: 0.65 + 0.3 * lift, layer: layer + (lift > 0 ? 0.4 * lift : 0), tone: tone + 0.2 * lift, tex: a, suckers: -side });
  }

  // The mantle leans a little as it breathes; the head below it stays put.
  const lean = 0.5 * Math.sin((2 * Math.PI * t) / 13 + seed);
  body.blob(lean, 21.5, 10 + 0.3 * breath, 10.5 + 0.35 * breath, 9, { fill: 0.1 });
  body.blob(0, 10.5, 7.6, 6.4, 9, { tone: 0.95, fill: 0.1 });

  // A slow blink now and then.
  const beat = (t + seed * 1.7) % 7.3, open = 1 - 0.9 * bell((beat - 6.6) / 0.16);
  for (const side of [-1, 1]) {
    const x = side * 5.2, y = 12.2;
    body.blob(x, y, 3.9, 3.7, 10, { tone: 1.05 });
    if (open < 0.35) continue;
    body.blob(x, y, 2.9, 2.7 * open, 11, { kind: EYE, tone: 0.8, flat: true });
    body.blob(x, y - 0.1, 1.9, 0.95 * open, 12, { kind: DARK, flat: true });
    body.blob(x - 0.8, y + 0.3, 0.5, 0.55, 13, { kind: GLINT, tone: 1, flat: true });
  }

  body.paint((kind, v, skin, x, y) => {
    if (kind === GLINT) return { ink: FOAM, v: 1 };
    // Colour spreads from between the eyes to the arm tips, then drains the same way.
    const d = Math.hypot(x, y - 13) / 16;
    const wash = poke < 7 ? step(d, d + 1.1, poke + 0.05) * (1 - step(3.4 + d, 4.9 + d, poke)) : 0;
    const crest = poke < 7 ? bell((poke - d - 0.7) / 0.45) + 0.6 * bell((poke - d - 4) / 0.5) : 0;
    if (kind === EYE) return { ink: mix(SAND, FOAM, 0.6), v };
    if (kind === PALE) return { ink: mix(mix(SAND, FOAM, 0.45), FLASH, 0.7 * wash), v };
    const spot = step(0.35, 0.72, skin);
    const warm = mix(EMBER, SAND, clamp01(0.75 * v + 0.55 * spot - 0.2));
    const cool = mix(mix(DEEP, TQ, 0.55), TQ, clamp01(0.9 * v + 0.5 * spot));
    return { ink: mix(mix(warm, cool, wash), FLASH, 0.35 * clamp01(crest)), v: v * (0.82 + 0.3 * spot) + 0.12 * crest };
  });
}

export const lab: Record<string, Painter> = {
  octopus: (g, { t }) => octopus(g, { x: g.cols / 2, y: g.rows * 0.65, size: 1, t, lit: 1 }),
  octopusPoke: (g, { t }) => octopus(g, { x: g.cols / 2, y: g.rows * 0.65, size: 1, t, lit: 1, poke: t % 10 }),
  octopusSizes: (g, { t }) => [0.5, 0.8, 1.6].forEach((size, i) => octopus(g, { x: g.cols * [0.12, 0.36, 0.75][i], y: g.rows * 0.65, size, t, lit: 1, seed: i })),
};
