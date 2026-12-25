// The reef: giant kelp, three corals and the rock ledges they grow from.
// Coral and rock never change shape, so each is shaded once into a stamp and
// copied to the grid per frame. Only the kelp is worked out live.
import { bell, clamp01, DEEP, EMBER, FOAM, hash, mix, noise, pick, put, ramp, SAND, SEA, SPACE, STONE, step, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const BODY = ramp(".:;=+xoO08@"); // no blank: solid things stay opaque
const LEAF = ramp(".:-=+xoO0");

/** Pre-shaded cells. (ox, oy) is the cell that lands on the pose's x, y. */
export interface Stamp {
  w: number;
  h: number;
  ox: number;
  oy: number;
  code: Uint8Array; // SPACE = see-through
  rgb: Uint8Array;
}

type Dot = (code: number, ink: RGB, k: number) => void;

const stamps = new Map<string, Stamp>();

/** Shade a stamp once. `shade` gets cell offsets from the anchor and calls `dot` where there is something. */
export function stamp(key: string, w: number, h: number, ox: number, oy: number, shade: (x: number, y: number, dot: Dot) => void): Stamp {
  const old = stamps.get(key);
  if (old) return old;
  // Keys only change when the page is resized, so this is a cap, not a policy.
  if (stamps.size > 80) stamps.clear();
  const s: Stamp = { w, h, ox, oy, code: new Uint8Array(w * h).fill(SPACE), rgb: new Uint8Array(w * h * 3) };
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++)
      shade(c - ox, r - oy, (code, ink, k) => {
        const i = r * w + c;
        s.code[i] = code;
        for (let n = 0; n < 3; n++) s.rgb[i * 3 + n] = Math.min(255, Math.max(0, ink[n] * k));
      });
  stamps.set(key, s);
  return s;
}

/** Copy a stamp to the grid. `lean` shifts each row sideways, for things that sway. */
export function blit(g: Grid, s: Stamp, x: number, y: number, lit: number, lean?: (row: number) => number) {
  const left = Math.round(x) - s.ox, top = Math.round(y) - s.oy;
  if (left - 8 >= g.cols || left + s.w + 8 < 0) return;
  for (let r = Math.max(0, -top); r < Math.min(s.h, g.rows - top); r++) {
    const at = left + (lean ? Math.round(lean(r - s.oy)) : 0);
    for (let c = Math.max(0, -at); c < Math.min(s.w, g.cols - at); c++) {
      const j = r * s.w + c;
      if (s.code[j] === SPACE) continue;
      const i = (r + top) * g.cols + at + c;
      g.letters[i] = s.code[j];
      for (let n = 0; n < 3; n++) g.rgb[i * 3 + n] = Math.min(255, s.rgb[j * 3 + n] * lit);
    }
  }
}

const OLIVE = mix(SAND, TQ, 0.32);
const GREEN = mix(SAND, TQ, 0.62);
const SHADE = mix(GREEN, DEEP, 0.55);

/** One frond: a stipe with floats and blades, `tall` rows high. */
function frond(g: Grid, p: Pose, tall: number, count: number, dir: number, id: number, back: number) {
  const { t, size } = p;
  const k0 = p.lit * (1 - 0.45 * back);
  const late = id * 0.9; // fronds of one plant do not move in step
  const lean = dir * (id ? 9 + 5 * hash(id, 7) : 0) * size;
  const stem = (h: number) =>
    p.x + lean * Math.sqrt(h) + size * (6 * h ** 1.5 * Math.sin((2 * Math.PI * t) / 7 - 1.8 * h - late) + 2 * h * Math.sin((2 * Math.PI * t) / 19 + late));
  const reach = 16 * size;

  for (let b = 0; b < count; b++) {
    const j = hash(b, id * 31 + 5), j2 = hash(b, id * 31 + 6);
    // Spacing is jittered and tightens to a tuft at the top, so it never reads as rungs.
    const h = Math.min(1, 0.05 + 0.95 * ((b + 0.8 * j) / count) ** 0.86);
    const y0 = p.y - h * tall;
    if (y0 - reach > g.rows || y0 + reach < 0) continue;
    const side = (b & 1 ? 1 : -1) * dir;
    const x0 = stem(h);
    const len = (11 + 7 * j2) * size * (0.65 + 0.35 * step(0, 0.25, h));
    const wide = (1.05 + 0.4 * j) * Math.max(0.75, size);
    // Blades leave the stem nearly level and are drawn upward by the light.
    let a = 0.1 + 0.6 * j2 + 0.2 * Math.sin(1.1 * t - 5 * h + b) + 0.6 * step(0.85, 1, h);
    const curl = (0.55 + 0.6 * j) / len;
    let x = side * 1.2 * size, y = 0;
    const ds = 0.5;
    for (let s = 0; s < len; s += ds) {
      a += curl * ds;
      const ca = Math.cos(a) * side, sa = Math.sin(a);
      x += ca * ds;
      y += sa * ds;
      const u = s / len;
      const w = wide * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * u) ** 0.75) + 0.15;
      const rip = 0.4 * Math.sin(1.8 * s - 2 * t + b) * size;
      for (let q = -w; q <= w; q += 0.45) {
        const e = q / w;
        const o = q + rip * e * e;
        // Lit upper half, dark lower half, pale midrib.
        const v = clamp01(0.34 + 0.4 * e + 0.45 * bell(q / 0.5) * (1 - u) - 0.12 * u);
        put(g, Math.floor(x0 + x - sa * side * o), Math.floor(y0 - (y + Math.abs(ca) * o) / 1.5), pick(LEAF, 0.12 + 0.85 * v), mix(mix(SHADE, OLIVE, clamp01(v * 1.7)), GREEN, 0.25 + 0.5 * j), k0 * (0.5 + 0.75 * v));
      }
    }
  }
  const lo = Math.max(0, Math.floor(p.y - tall)), hi = Math.min(g.rows - 1, Math.floor(p.y));
  for (let r = lo; r <= hi; r++) {
    const h = clamp01((p.y - r) / tall);
    const x = stem(h), slope = stem(clamp01(h + 1 / tall)) - x;
    // Slanted strokes keep a one-cell stem smooth while it sways.
    const code = slope > 0.3 ? 47 : slope < -0.3 ? 92 : 124;
    const n = Math.max(1, Math.round((2.6 - 2.2 * h) * size));
    for (let i = 0; i < n; i++) put(g, Math.floor(x - n / 2 + i + 0.5), r, code, mix(EMBER, SAND, 0.55 - (0.4 * i) / n), k0 * (0.95 - (0.35 * i) / n));
  }
  for (let b = 0; b < count; b++) {
    const j = hash(b, id * 31 + 5);
    const h = Math.min(1, 0.05 + 0.95 * ((b + 0.8 * j) / count) ** 0.86);
    const side = (b & 1 ? 1 : -1) * dir;
    const x = Math.floor(stem(h) + side * 1.3 * size), r = Math.floor(p.y - h * tall);
    put(g, x, r, 111, SAND, k0 * 0.95);
    if (size > 0.85) put(g, x + side, r, 58, SAND, k0 * 0.6);
  }
}

/** Giant kelp. (x, y) is the holdfast, height in rows, blades counts the leaves on the main frond. */
export function kelp(g: Grid, p: Pose & { height: number; blades?: number; flip?: boolean }) {
  const { height, size } = p;
  const wide = 30 * size;
  if (p.y + 3 < 0 || p.y - height - 12 * size > g.rows || p.x + wide < 0 || p.x - wide > g.cols) return;
  const dir = p.flip ? -1 : 1, seed = (p.seed ?? 0) * 8;
  const count = p.blades ?? Math.round(height / (3.2 * size));
  // Two shorter fronds behind fill the gaps between the leaves of the main one.
  frond(g, p, height * 0.62, Math.round(count * 0.55), -dir, seed + 2, 1);
  frond(g, p, height * 0.8, Math.round(count * 0.72), dir, seed + 1, 0.6);
  frond(g, p, height, count, dir, seed, 0);
  // Holdfast: a small knot of roots gripping the ground.
  const w = 5.5 * size;
  for (let r = -Math.ceil(2.4 * size); r <= 1; r++)
    for (let c = -Math.ceil(w); c <= w; c++) {
      const d = Math.abs(c) / w + Math.max(0, -r) / (2.8 * size);
      if (d > 0.75 + 0.3 * hash(c, seed + 9)) continue;
      const v = clamp01(0.3 + 0.5 * Math.abs(Math.sin(c * 1.3 + r * 0.9 + seed)) - 0.2 * d);
      put(g, Math.floor(p.x + c), Math.floor(p.y + r), pick(BODY, v), mix(STONE, EMBER, 0.3 + 0.6 * v), p.lit * (0.35 + 0.7 * v));
    }
}

type Limb = [number, number, number, number, number, number, number]; // x0 y0 x1 y1 r0 r1 tip

function limbs(seed: number): Limb[] {
  const out: Limb[] = [];
  let n = seed * 97;
  const grow = (x: number, y: number, a: number, len: number, level: number) => {
    const l = len * (0.85 + 0.3 * hash(n++, 11));
    const x1 = x + Math.sin(a) * l, y1 = y + Math.cos(a) * l;
    const r = (i: number) => 2 - (1.2 * i) / 4;
    out.push([x, y, x1, y1, r(level), r(level + 1), level === 3 ? 1 : 0]);
    if (level === 3) return;
    for (const s of [-1, 1]) {
      const turn = (28 * Math.PI) / 180;
      // Bend back upright a little, or outer branches would droop to the floor.
      grow(x1, y1, a * 0.88 + s * turn * (0.7 + 0.6 * hash(n++, 12)), len * 0.72, level + 1);
    }
  };
  // Three stems that start one level in: a full tree each would fill every gap.
  grow(-2.2, -1, -0.95, 9.5, 1);
  grow(0, -1, 0.04, 10.5, 1);
  grow(2.2, -1, 0.92, 9.5, 1);
  return out;
}

/** Staghorn coral, about 42 wide by 16 rows. (x, y) is the base centre. */
export function staghorn(g: Grid, p: Pose) {
  const { size } = p, seed = p.seed ?? 0;
  if (p.y + 2 < 0 || p.y - 24 * size > g.rows) return;
  const hw = Math.ceil(25 * size), up = Math.ceil(24 * size);
  const key = `stag ${size} ${seed}`;
  const tree = stamps.has(key) ? [] : limbs(seed);
  const s = stamp(key, hw * 2 + 1, up + 2, hw, up, (c, r, dot) => {
    const x = c / size, y = (-r * 1.5) / size;
    let best = 0, v = 0, tip = 0;
    const px = 0.6 / size; // about half a cell, so thin tips never drop out
    for (const [x0, y0, x1, y1, r0, r1, end] of tree) {
      const dx = x1 - x0, dy = y1 - y0;
      const u = clamp01(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy));
      const nx = x - x0 - dx * u, ny = y - y0 - dy * u;
      const rad = r0 + (r1 - r0) * u, d = Math.hypot(nx, ny);
      const cover = clamp01((rad + px - d) / (2 * px));
      // Nearest limb wins, which leaves a dark seam where branches cross.
      const front = cover * (1.2 - d / (rad + px));
      if (cover < 0.2 || front <= best) continue;
      best = front;
      const side = (-0.62 * nx + 0.78 * ny) / (rad + px); // light from the upper left
      v = (0.25 + 0.6 * clamp01(0.5 + 0.62 * side)) * (0.55 + 0.45 * cover);
      tip = end * step(0.35, 1, u);
    }
    if (!best) return;
    // Corallites: the small cups that roughen the branch.
    v = clamp01(v + 0.14 * (hash(c, r + 50) - 0.5) - 0.14 * (1 - step(0, 7, y)) + 0.25 * tip);
    dot(pick(BODY, v), mix(mix(EMBER, SAND, clamp01(v * 1.25 - 0.1)), FOAM, 0.75 * tip), 0.38 + 0.75 * v);
  });
  blit(g, s, p.x, p.y, p.lit);
}

/** Brain coral, a dome 25 wide by 10 rows. (x, y) is the base centre. */
export function brainCoral(g: Grid, p: Pose) {
  const { size } = p, seed = p.seed ?? 0;
  if (p.y + 2 < 0 || p.y - 11 * size > g.rows) return;
  const hw = Math.ceil(14 * size), up = Math.ceil(10 * size);
  const s = stamp(`brain ${size} ${seed}`, hw * 2 + 1, up + 1, hw, up, (c, r, dot) => {
    const x = c / size / 13, y = -r / size / 10;
    const d = Math.hypot(x, y * 0.98 + 0.02);
    if (d > 0.985) return; // a full 1 leaves a lone cell on top
    const z = Math.sqrt(1 - d * d);
    // Spread the pattern over the dome so grooves crowd together at the rim.
    const bend = 1 / (0.55 + 0.45 * z);
    const bx = x * 13 * bend, by = y * 15 * bend;
    // An even set of stripes pushed around by noise: folds of one width that wander like a maze.
    const wind = 8 * noise(0.13 * bx + 40 + seed * 9, 0.13 * by + 7) + 1.5 * noise(0.3 * bx + 9, 0.3 * by + seed);
    const ridge = step(0.2, 0.75, Math.abs(Math.sin(0.36 * bx + 0.2 * by + wind)));
    const light = clamp01(0.2 + 0.42 * z + 0.5 * y - 0.3 * x);
    const rim = step(0.86, 0.98, d) * step(0.1, 0.5, y);
    const v = clamp01((0.1 + 0.95 * ridge) * light + 0.2 * rim);
    dot(pick(BODY, v), mix(mix(STONE, TQ, clamp01(0.15 + 1.1 * v)), FOAM, 0.25 * v * v), 0.3 + 0.75 * v);
  });
  blit(g, s, p.x, p.y, p.lit);
}

/** Sea fan, about 47 wide by 22 rows, one flat net on a short stalk. (x, y) is the base centre. */
export function seaFan(g: Grid, p: Pose) {
  const { size, t } = p, seed = p.seed ?? 0;
  if (p.y + 2 < 0 || p.y - 25 * size > g.rows) return;
  const hw = Math.ceil(29 * size), up = Math.ceil(24 * size);
  const s = stamp(`fan ${size} ${seed}`, hw * 2 + 1, up + 1, hw, up, (c, r, dot) => {
    const x = c / size, y = (-r * 1.5) / size - 4;
    const a = Math.atan2(x, Math.max(0.01, y + 1)), d = Math.hypot(x, y);
    let v = 0;
    if (y < 1.5) v = Math.abs(x) < 1.3 + 0.5 * bell((y + 4) / 1.5) * 2 ? 0.8 - 0.2 * x : 0;
    // Widest at the sides and open below, so it is a fan and not a treetop.
    const edge = (26 + 4 * bell((Math.abs(a) - 0.75) / 0.35) + 5 * (noise(a * 4 + 20, seed) - 0.5)) * Math.sqrt(clamp01((1.22 - Math.abs(a)) * 5));
    if (y > 0 && d < edge) {
      // Ribs fork: their number doubles each time the fan has doubled in width.
      const wob = a + 0.16 * (noise(d * 0.17, a * 2 + 30 + seed) - 0.5);
      const level = Math.log2(1 + d / 6.5);
      const l = Math.floor(level), f = level - l;
      const rib = (n: number) => {
        const q = wob * n * 1.7;
        return Math.abs(q - Math.round(q)) / (n * 1.7) * d; // distance to the rib in cells
      };
      const w = 0.62 / size ** 0.5;
      const coarse = bell(rib(2 ** l) / (w * 1.25)), fine = bell(rib(2 ** (l + 1)) / w) * step(0.05, 0.4, f);
      // Short cross links, staggered between ribs, close it into a net.
      const lane = Math.floor(wob * 2 ** (l + 1) * 1.7);
      const q = d / 4.6 + 0.5 * (lane & 1) + 0.3 * hash(lane, seed + 3);
      const link = 0.42 * bell(((q - Math.round(q)) * 4.6) / (w * 1.1));
      v = Math.max(v, (1 - 0.3 * (d / edge)) * coarse, 0.62 * fine, link);
    }
    if (v < 0.24) return;
    const out = clamp01(d / 26);
    dot(pick(BODY, 0.1 + 0.75 * v), mix(mix(EMBER, SAND, 0.15 + 0.6 * out * v), FOAM, 0.15 * out), 0.3 + 0.75 * v);
  });
  const phase = p.x * 0.05 + seed;
  blit(g, s, p.x, p.y, p.lit, (row) => {
    const h = Math.min(1, -row / up);
    return size * 2.4 * h * h * Math.sin((2 * Math.PI * t) / 6.5 - 0.8 * h + phase);
  });
}

/** Rows the top of a ledge sits below its y, `from` cells in from the page edge. */
export function shelfTop(from: number, width: number, seed = 0) {
  const u = clamp01(from / width);
  return 3.2 * (noise(from * 0.07 + seed * 5, 2.5) - 0.35) + 1.2 * (noise(from * 0.3, seed + 8) - 0.5) + 5 * step(0.72, 1, u) * u;
}

/** A reef ledge from the left (side -1) or right (side 1) page edge. y is its top row; x is ignored. */
export function rockShelf(g: Grid, p: Pose & { width: number; side: 1 | -1 }) {
  const { side, size } = p, seed = p.seed ?? 0;
  const width = Math.round(p.width * size);
  const thick = Math.ceil(width * 0.3) + 6;
  if (p.y + thick + 6 < 0 || p.y - 4 > g.rows) return;
  const s = stamp(`shelf ${width} ${side} ${seed}`, width, thick + 10, side < 0 ? 0 : width - 1, 4, (c, r, dot) => {
    const from = Math.abs(c), u = from / width;
    const top = shelfTop(from, width, seed);
    // Hollowed underneath: thick at the wall, a thin lip at the end.
    const under = thick * (1 - u) ** 0.75 + 5 * (noise(from * 0.11, seed + 21) - 0.5) + 2.5 * (noise(from * 0.35, seed + 33) - 0.5) + 1.5;
    if (r < top || r > under) return;
    const deep = r - top, y = r * 1.5;
    // Blocky strata: noise folded into cracks, stretched along the ledge.
    const n = noise(from * 0.09 + 3, y * 0.17 + seed) * 0.65 + noise(from * 0.24, y * 0.4 + seed + 5) * 0.35;
    const crack = Math.abs(Math.sin(n * 13));
    const crust = Math.exp(-deep * 0.55);
    const fade = 1 - 0.75 * step(0, 1, deep / Math.max(3, under - top));
    const v = clamp01((0.12 + 0.5 * crack) * fade + 0.62 * crust * (0.6 + 0.6 * noise(from * 0.5, seed + 2)));
    const moss = noise(from * 0.12 + 60, y * 0.12 + seed);
    const ink = mix(mix(DEEP, STONE, clamp01(0.35 + v)), moss > 0.55 ? TQ : EMBER, crust * 0.6 + 0.35 * step(0.55, 0.8, Math.abs(moss - 0.5) * 2 + 0.2));
    dot(pick(BODY, v), mix(ink, SEA, 0.12), 0.35 + 0.85 * v);
  });
  blit(g, s, side < 0 ? 0 : g.cols - 1, p.y, p.lit);
}

const mid = (g: Grid, t: number): Pose => ({ x: g.cols / 2, y: g.rows * 0.62, size: 1, t, lit: 1 });

export const lab: Record<string, Painter> = {
  kelp: (g, { t }) => {
    const y = g.rows - 3;
    kelp(g, { x: g.cols * 0.5, y, size: 1, t, lit: 1, height: g.rows * 0.85 });
    if (g.cols < 130) return;
    kelp(g, { x: g.cols * 0.18, y, size: 0.7, t: t + 2, lit: 0.8, height: g.rows * 0.5, seed: 1, flip: true });
    kelp(g, { x: g.cols * 0.82, y, size: 1.3, t: t + 4, lit: 1, height: g.rows * 0.7, seed: 2, flip: true });
  },
  staghorn: (g, { t }) => staghorn(g, mid(g, t)),
  brainCoral: (g, { t }) => brainCoral(g, mid(g, t)),
  seaFan: (g, { t }) => seaFan(g, mid(g, t)),
  sizes: (g, { t }) => {
    [0.5, 1, 1.6].forEach((size, i) => {
      const x = g.cols * [0.12, 0.38, 0.78][i];
      staghorn(g, { x, y: g.rows * 0.36, size, t, lit: 1, seed: i });
      brainCoral(g, { x, y: g.rows * 0.58, size, t, lit: 1, seed: i });
      seaFan(g, { x, y: g.rows * 0.97, size, t, lit: 1, seed: i });
    });
  },
  rockShelf: (g, { t }) => {
    const width = Math.min(90, g.cols * 0.6), y = g.rows * 0.5;
    const on = (from: number) => y + shelfTop(from, width) + 1;
    seaFan(g, { x: width * 0.55, y: on(width * 0.55), size: 0.8, t, lit: 1 });
    kelp(g, { x: width * 0.12, y: on(width * 0.12), size: 0.8, t, lit: 0.9, height: 42 });
    rockShelf(g, { x: 0, y, size: 1, t, lit: 1, width, side: -1 });
    staghorn(g, { x: width * 0.32, y: on(width * 0.32), size: 0.8, t, lit: 1 });
    brainCoral(g, { x: width * 0.74, y: on(width * 0.74), size: 0.7, t, lit: 1 });
    if (g.cols > 130) rockShelf(g, { x: 0, y: y + 12, size: 1, t, lit: 1, width: 60, side: 1, seed: 3 });
  },
};
