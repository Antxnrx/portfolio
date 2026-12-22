// Small helpers shared by the inline scenes: the shore's palette, glyph ramps,
// cheap hash noise and grid writers. Scenes are pure functions of
// (time, cell) in the same spirit as waves/sim.ts.

export type RGB = readonly [number, number, number];

// Colours lifted straight from the wave sim so every scene shares one ink set.
export const DEEP: RGB = [20, 35, 102];
export const SEA: RGB = [14, 147, 217];
export const TQ: RGB = [29, 231, 224];
export const FLASH: RGB = [117, 236, 255];
export const FOAM: RGB = [240, 253, 255];
export const SAND: RGB = [255, 184, 90];
export const EMBER: RGB = [189, 104, 61];
export const STONE: RGB = [74, 98, 104];

export const SPACE = 32;
export const ramp = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
export const R_FOAM = ramp(" .:~+oxO08@");
export const R_MARKS = ramp("  .'.-~=:+ix");
export const R_STREAK = ramp(" .-~=");
export const R_MOTE = ramp(" ..:+*o");

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (v: number) => {
  v = clamp01(v);
  return v * v * (3 - 2 * v);
};
export const step = (a: number, b: number, v: number) => smooth((v - a) / (b - a));
export const bell = (x: number) => Math.exp(-x * x);
export const pick = (r: Uint8Array, level: number) => r[Math.min(r.length - 1, Math.max(0, (level * r.length) | 0))];
export const mix = (a: RGB, b: RGB, k: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Integer hash -> [0, 1). Stable per cell, so scenes need no stored state. */
export function hash(x: number, y: number) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1). */
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y);
  let a = x - i, b = y - j;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * a;
  const bot = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * a;
  return top + (bot - top) * b;
}

export interface Grid {
  cols: number;
  rows: number;
  letters: Uint8Array; // ASCII codes, row-major from the top; 32 = empty
  rgb: Uint8Array; // ink per cell, 0..255
}

/** Write one glyph; brightness k scales the ink. */
export function put(g: Grid, c: number, r: number, code: number, ink: RGB, k = 1) {
  c |= 0;
  r |= 0;
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows || code === SPACE) return;
  const i = r * g.cols + c;
  g.letters[i] = code;
  g.rgb[i * 3] = Math.min(255, Math.max(0, ink[0] * k));
  g.rgb[i * 3 + 1] = Math.min(255, Math.max(0, ink[1] * k));
  g.rgb[i * 3 + 2] = Math.min(255, Math.max(0, ink[2] * k));
}

/** Write a string left to right; spaces leave what is underneath. */
export function text(g: Grid, c: number, r: number, s: string, ink: RGB, k = 1) {
  for (let i = 0; i < s.length; i++) put(g, c + i, r, s.charCodeAt(i), ink, k);
}

export function clear(g: Grid) {
  g.letters.fill(SPACE);
  g.rgb.fill(0);
}
