// Line-for-line port of waves.py's simulation (shoreline, beach, sea, spray).
// Pure math, no DOM: runs in the browser and in Node for the parity test.
// Each frame yields a cols x rows grid of ASCII codes plus per-cell RGB ink.

export const COLS = 135;
export const ROWS = 160;
export const N = COLS * ROWS;
export const PERIOD = 14;

const SWELL_SMALL = 2;
const SWELL_LARGE = 47;
const PARTICLES = 940;
const TAU = 2 * Math.PI;
const SPACE = 32;

const ramp = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const FOAM = ramp(" .:~+oxO08@");
const BED = ramp(" ...'.,.:;+x");
const SAND_SPARK = ramp("+:o*");
const MARKS = ramp("  .'.-~=:+ix");
const CRESTS = ramp("oO8@%#*");
const STREAKS = ramp("-=~");
const MOTES = ramp(".:+*o");
const FLECKS = ramp(".:o+");
const SPRAY = ramp("..:+*o");

const smooth = (v: number) => {
  v = v < 0 ? 0 : v > 1 ? 1 : v;
  return v * v * (3 - 2 * v);
};
const step = (a: number, b: number, v: number) => smooth((v - a) / (b - a));
const bell = (x: number) => Math.exp(-x * x);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
// Python's float % takes the divisor's sign; JS's takes the dividend's.
const pmod = (a: number, n: number) => {
  const r = a % n;
  return r < 0 ? r + n : r;
};
// numpy.rint: round half to even.
const rint = (x: number) => {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
};
const pick = (r: Uint8Array, level: number) => {
  let i = level * r.length;
  i = i < 0 ? 0 : i > r.length - 1 ? r.length - 1 : i;
  return r[i | 0];
};

/**
 * How the grid maps onto the scene. The script's maths lives in rotated
 * shoreline coordinates (S along the shore, D toward the beach), so the frame
 * can be reshaped: X = (col - cx) * scale, Y = (row - cy) * 1.5 * scale,
 * S = u*X - v*Y, D = v*X + u*Y. On screen, D (toward the beach) points along
 * (v, u) and S (along the shore) along (u, -v).
 * `extra` precomputes that many more rows below the frame, so the view can
 * slide down through the world (scroll parallax) without recomputing it.
 */
export interface Geometry {
  cols: number;
  rows: number;
  cx: number;
  cy: number;
  scale: number;
  u: number;
  v: number;
  extra?: number;
}

/** The original 1080x1920 framing, exactly as in waves.py. */
export const PORTRAIT: Geometry = { cols: COLS, rows: ROWS, cx: 67, cy: 79.5, scale: 1, u: 0.607, v: 0.795 };

/**
 * The portfolio's framing, for any viewport. The grid takes the viewport's
 * aspect ratio; the beach sits top-right and open sea fills the bottom-left,
 * so scrolling down drifts out to sea. On wide screens the shore runs as a
 * shallow diagonal; on tall ones it tilts steeper and the view zooms in.
 * `extra` rows of world are precomputed below the frame for the scroll.
 */
export function shore(aspect: number, extra = 0): Geometry {
  const wide = aspect >= 1;
  const rows = wide ? 112 : 150;
  const cols = Math.max(40, Math.round(rows * 1.5 * aspect));
  const halfWidth = wide ? 112 : 62; // world units visible either side of centre
  const beach = ((wide ? 63 : 40) * Math.PI) / 180; // beach direction, degrees above horizontal
  return {
    cols,
    rows,
    // Push the shore up and right, leaving the bottom-left (where the name sits) as open water.
    cx: (cols - 1) / 2 + (wide ? 0.1 : 0.14) * cols,
    cy: (rows - 1) / 2 - (wide ? 0.12 : 0.08) * rows,
    scale: halfWidth / (cols / 2),
    u: -Math.sin(beach),
    v: Math.cos(beach),
    extra,
  };
}

export interface Frame {
  letters: Uint8Array; // N ASCII codes, row-major from the top
  rgb: Uint8Array; // N*3 ink, zero where the letter is a space
}

export function createSim(data: Float32Array, g: Geometry = PORTRAIT) {
  let o = 0;
  const take = (n: number) => data.subarray(o, (o += n));
  const field = take(256 * 256);
  const rand = [0, 0, 0, 0, 0].map(() => take(COLS * ROWS));
  const pos = take(PARTICLES), emission = take(PARTICLES), life = take(PARTICLES);
  const kicks = take(PARTICLES), cross = take(PARTICLES), spark = take(PARTICLES);
  if (o !== data.length) throw new Error(`waves data: expected ${o} floats, got ${data.length}`);

  function noise(x: number, y: number) {
    x += 512;
    y += 512;
    const i = Math.trunc(x), j = Math.trunc(y);
    let a = x - i, b = y - j;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const i0 = i & 255, i1 = (i + 1) & 255;
    const j0 = (j & 255) << 8, j1 = ((j + 1) & 255) << 8;
    return ((1 - a) * field[j0 + i0] + a * field[j0 + i1]) * (1 - b) +
      ((1 - a) * field[j1 + i0] + a * field[j1 + i1]) * b;
  }

  const { cols, rows, cx, cy, scale, u: cu, v: cv } = g;
  const N = cols * rows; // visible cells (shadows the portrait N)
  const extra = g.extra ?? 0;
  const worldRows = rows + extra;
  const W = cols * worldRows; // precomputed cells, visible + below

  // Per-cell white noise from the script, tiled when the grid is bigger than
  // 135x160 (identity for the original framing).
  const [seed, grain, glint, lit, frag] = rand.map((src) => {
    const a = new Float32Array(W);
    for (let r = 0, k = 0; r < worldRows; r++)
      for (let c = 0; c < cols; c++, k++) a[k] = src[(r % ROWS) * COLS + (c % COLS)];
    return a;
  });

  // Static per-cell fields (everything in waves.py computed at import time).
  const S = new Float64Array(W), D = new Float64Array(W);
  const bevel = new Float64Array(W), phase = new Float64Array(W), coarse = new Float64Array(W);
  const dune = new Float64Array(W), sandshine = new Float64Array(W), fringe = new Float64Array(W);
  const bed = new Uint8Array(W);
  for (let r = 0, k = 0; r < worldRows; r++) {
    for (let c = 0; c < cols; c++, k++) {
      const X = (c - cx) * scale, Y = (r - cy) * 1.5 * scale;
      const s = cu * X - cv * Y, d = cv * X + cu * Y;
      S[k] = s;
      D[k] = d;
      bevel[k] = 3.8 * Math.sin(0.083 * s + 0.6) + 2.7 * Math.sin(0.141 * s - 1.7) + 2.3 * noise(s / 14, 4.1);
      phase[k] = 0.0049 * s + 0.16 * Math.sin(s * 0.056 + 1.7) + 0.033 * Math.sin(s * 0.3);
      coarse[k] = noise(s / 6, 2.3);
      const ripples = noise(0.064 * s, 0.28 * d + 0.85 * Math.sin(s * 0.093));
      dune[k] = noise(0.046 * s, 0.075 * d) + 0.41 * ripples + 0.2 * noise(s * 0.15, d * 0.58);
      sandshine[k] = 0.39 + 0.42 * grain[k] + 0.18 * dune[k] + 0.13 * lit[k];
      fringe[k] = step(80, 31, d + 4 * dune[k] + 7 * grain[k]) * step(114, 80, Math.abs(s));
      bed[k] = pick(BED, 0.08 + 0.65 * glint[k] + 0.13 * dune[k]);
    }
  }

  // World (X, Y) -> grid cell, inverse of the mapping above.
  const toCol = (X: number) => rint(X / scale + cx);
  const toRow = (Y: number) => rint(Y / (1.5 * scale) + cy);
  const clampTo = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v);

  // Each particle is emitted from the shoreline point (S = pos, D = 0).
  const col = new Int32Array(PARTICLES), by = new Int32Array(PARTICLES);
  for (let i = 0; i < PARTICLES; i++) {
    col[i] = clampTo(toCol(cu * pos[i]), cols);
    by[i] = clampTo(toRow(-cv * pos[i]), worldRows);
  }

  // pulse() returns two values; avoid per-cell allocation via scratch vars.
  let pReach = 0, pPower = 0;
  function pulse(t: number, top: number, start: number, span: number, retreat: number) {
    const u = (t - start) / span;
    const flow = step(-0.25, 0.22, u);
    const up = 1 - Math.pow(Math.max(0, 1 - u), 1.72);
    const v = (t - start - span) / retreat;
    const fall = step(0, 1.1, v);
    pReach = -17 + (top + 17) * flow * (up - fall);
    pPower = flow * step(0.23, -0.12, v);
  }

  const seaLetters = new Uint8Array(N);
  const seaRGB = new Float64Array(N * 3);
  const beachLetters = new Uint8Array(N);
  const beachRGB = new Float64Array(N * 3);
  const out: Frame = { letters: new Uint8Array(N), rgb: new Uint8Array(N * 3) };
  // Scratch for the two-phase spray write (numpy evaluates `keep` before assigning).
  const wk = new Int32Array(PARTICLES), wc = new Uint8Array(PARTICLES), wrgb = new Float64Array(PARTICLES * 3);

  /** rowOffset: how many rows down the precomputed world the view starts (0..extra). */
  function frame(time: number, rowOffset = 0): Frame {
    const off = Math.max(0, Math.min(extra, Math.round(rowOffset)));
    const base = off * cols;
    const t = pmod(time, PERIOD);
    const w = (TAU * t) / PERIOD;
    const sw = Math.sin(w), cw = Math.cos(w);
    const s2w = Math.sin(2 * w), c2w = Math.cos(2 * w);
    const s3w = Math.sin(3 * w), c3w = Math.cos(3 * w);

    for (let k = 0; k < N; k++) {
      const wi = k + base; // index into the precomputed world
      const s = S[wi], d = D[wi], ph = phase[wi], bv = bevel[wi], co = coarse[wi];
      const gr = grain[wi], gl = glint[wi], li = lit[wi], fr = frag[wi];

      // ---- shoreline / drift ----
      const ts = t + ph;
      pulse(pmod(ts + 3, 14) - 3, SWELL_SMALL, -0.84, 3.02, 3.42);
      const ra = pReach, pa = pPower;
      pulse(pmod(ts + 0.55, 14) - 0.55, SWELL_LARGE, 5.62, 3.13, 4.15);
      const reach = Math.max(ra, pReach);
      const rush = Math.max(pa, pPower);
      const theta = (TAU * ts) / 14;
      const arc = bv + 2.5 * Math.sin(0.23 * s + 2 * theta) + 1.2 * Math.sin(0.59 * s - 4 * theta);
      const shoreLip = noise(s * 0.83, 3 * Math.sin(theta) + s * 0.09 + reach * 0.14);
      const edge = reach + arc + 1.5 * shoreLip + 1.6 * co;

      // ---- beach ----
      {
        const z = d - edge;
        const high = pmod(t - 7.29 + ph, 14);
        const low = pmod(t - 1.12 + ph, 14);
        let wet = step(0.2, 1.19, high) * step(8.4, 1, high) * step(52, 41, d - bv);
        wet = Math.max(wet, step(7, -1, d - bv) * step(0.05, 0.84, low) * step(5.6, 1, low));
        wet = Math.max(wet, 0.8 * step(13, 0, z));
        const light = fringe[wi] * sandshine[wi] * (0.91 + 0.23 * bell((d - 19) / 23));
        const gain = light * (1 - 0.53 * wet);
        let label = gr > 0.93 ? pick(SAND_SPARK, li) : bed[wi];
        if (gain < 0.115 || seed[wi] > fringe[wi] || z <= 0) label = SPACE;
        beachLetters[k] = label;
        if (label !== SPACE) {
          const v1 = clamp01(gr * 0.85 + 0.25 * dune[wi]);
          let r = 129 + 126 * v1, g = 62 + 122 * v1, b = 34 + 56 * v1;
          const v2 = clamp01(wet * 0.49);
          r += (189 - r) * v2;
          g += (104 - g) * v2;
          b += (61 - b) * v2;
          const m = gain * 1.42;
          const refl = wet * (0.6 + 0.37 * Math.sin(s * 0.13 - d * 0.33 + 4 * w)) * step(29, 2, z);
          const g3 = clamp01(gr);
          beachRGB[k * 3] = r * m + (44 + 67 * g3) * refl;
          beachRGB[k * 3 + 1] = g * m + (95 + 131 * g3) * refl;
          beachRGB[k * 3 + 2] = b * m + (138 + 92 * g3) * refl;
        }
      }

      // ---- sea ----
      const z = edge - d;
      const q = s + 0.85 * Math.sin(0.47 * d - 4 * w) + 1.93 * Math.sin(d * 0.21 + 2 * w + s * 0.16);
      const advect = step(-52, -7, d) * 0.74 + 0.12;
      const v = d - advect * edge + 0.065 * d * Math.sin(s * 0.069 + 2 * w);
      const dx = noise(q * 0.124 + 1.12 * c2w, v * 0.103 + 1.07 * s2w);
      const dy = noise(q * 0.084 - 1.7 * sw, v * 0.137 + 1.2 * cw);
      const p = q + dx * 4;
      const rr = v + dy * 3.6;
      const eddy = noise(0.25 * p + sw, rr * 0.27 - c2w);
      const fines = noise(p * 0.59 + c3w, rr * 0.54 + s2w);
      const lace = Math.abs(eddy + 0.24 * fines + 0.37 * dx);
      const net = step(0.27, 0.015, lace);

      const swell = d + 0.9 * Math.sin(s * 0.51 - 3 * w) + 2.4 * Math.sin(0.094 * s + 3 * w) + 1.08 * co;
      const satin = noise(s / 8 + 0.64 * s3w, swell * 0.55 + 3 * c2w);
      const streak = Math.sin(0.81 * swell - 16 * w + 2.4 * satin);
      const ray = bell((s + 11 + 13 * Math.sin(0.068 * d + 2 * w)) / 23);
      const offshore = step(-84, -26, d + 7 * dx) * step(122, 88, Math.abs(s));
      const shallow = step(-40, 8, d - bv);
      const wave = step(0.39, 1, streak) * step(0.04, 0.86, satin + 0.53 * gl);
      let water = 0.16 + 0.26 * shallow + 0.31 * (dy + 0.55) + 0.095 * fines + wave * (0.59 + 0.48 * ray);
      const glints = step(0.31, 0.96, Math.cos(0.36 * swell - 8 * w + dy + dx * 0.83)) *
        step(-0.56, 0.76, dx + 0.43 * eddy);
      water += glints * (0.49 + 0.38 * ray);
      water *= 0.89 + 0.21 * Math.sin(0.22 * swell - 6 * w + 1.1 * dx);

      let trail = 0, lip = 0, glimmer = 0;
      const sAbs = Math.abs(s + 16);
      for (let j = 0; j < 2; j++) {
        const start = j === 0 ? -0.84 : 5.62;
        const speed = j === 0 ? 16 : 19;
        const a = pmod(t + ph - start + 8, 14) - 8;
        const center = -17 + speed * a + bv * 0.75 + 2.3 * Math.sin(s * 0.15 - 3 * w + j) + 1.5 * co;
        const dz = center - d + eddy * 1.7 + fines * 0.7;
        const rising = step(-4.2, -1, a) * step(0.76, -0.04, a);
        const wake = step(0.08, -0.2, a) * step(-5, -0.5, a);
        trail += wake * (0.45 * bell((dz + 3) / 7) + 0.31 * bell((dz + 19) / 3.7));
        const bright = step(-1.15, -0.84, a - sAbs * 0.007);
        lip += rising * bell(dz / (1.8 + 3.2 * bright)) * (0.39 + 1.12 * bright);
        glimmer += step(-0.34, 0.03, a - sAbs * 0.008) * step(2.44, 0.77, a);
      }

      const arrival = 5.68 + 0.0077 * Math.abs(s + 13) + 0.062 * Math.sin(s * 0.19);
      const flash = step(-0.08, 0.17, t - arrival) * step(2.37, 0.32, t - arrival);
      const energy = (0.26 + 0.74 * rush) * (0.7 + 0.6 * glimmer) + 0.59 * flash;

      const band = bell((z - 1.2) / 2.35);
      const bubbly = step(-0.5, 2, z) * bell((z - 5) / (7 + 9 * rush + 5 * dy));
      const veil = bell((z - 11 - 4 * dx - 2 * dy) / (13 + 6 * rush));
      const pocket = step(0.18, 0.73, lace - 0.28 * fines);
      const tidepool = step(-0.72, 0.34, dy + 0.43 * dx + 0.13 * eddy);
      const cord = bell((z - 17 - 7 * dx - 3 * eddy) / (2 + 1.6 * dy));
      let white = band * (0.71 + 0.43 * energy + 0.22 * gr) +
        bubbly * (0.34 + 0.6 * energy) * (1 - 0.88 * pocket);
      white += veil * (0.35 + 0.42 * energy) * (1.08 * net + 0.48 * eddy + 0.44 * dy);
      white += cord * tidepool * (0.29 + 0.45 * rush) + lip + 0.22 * step(0.86, 1.5, water);
      let gainW = 0.76 + 0.52 * eddy + 0.33 * fines + 0.42 * net + 0.34 * gl;
      gainW = gainW < 0.12 ? 0.12 : gainW > 1.44 ? 1.44 : gainW;
      white *= gainW;
      white += flash * bell((z - 6) / 11) * (0.59 * net + 0.18 + 0.25 * eddy);
      white = Math.max(0, white);
      let blue = water + 0.86 * trail + bell((z - 5) / 19) * (0.35 + 0.21 * energy) + lip * 0.31;
      blue *= 1 - 0.57 * pocket * veil;

      const turquoise = step(0.09, 1.2, 0.16 + 0.21 * dy + blue * 0.74);
      let R = 20 + (14 - 20) * turquoise, G = 35 + (147 - 35) * turquoise, B = 102 + (217 - 102) * turquoise;
      let m = clamp01(step(0.1, 0.66, white + 0.29 * tidepool));
      R += (29 - R) * m; G += (231 - G) * m; B += (224 - B) * m;
      m = clamp01(step(0.14, 0.92, flash) * bell((z - 12) / 26) * 0.52);
      R += (117 - R) * m; G += (236 - G) * m; B += (255 - B) * m;
      m = clamp01(step(0.36, 1.04, white));
      R += (240 - R) * m; G += (253 - G) * m; B += (255 - B) * m;
      let power = 0.78 * blue + white;
      power = (power < 0 ? 0 : power > 1.17 ? 1.17 : power) * offshore;
      R *= power; G *= power; B *= power;

      let mark = pick(MARKS, 0.03 + 0.56 * blue + 0.23 * li);
      if (white > 0.21) mark = pick(FOAM, 0.07 + white * 0.61 + 0.24 * li + 0.11 * fines);
      if (white > 0.87 && fr < 0.51) mark = pick(CRESTS, gl);
      if (white < 0.11 && streak > 0.37 && blue > 0.48) mark = pick(STREAKS, fr);
      if (z < 0 || power < 0.083) mark = SPACE;

      const spray = step(0, -1, z) * step(-3.4 - 10 * energy, -0.6, z) * (0.14 + 0.38 * energy) * (0.9 + 0.63 * eddy);
      const mote = fr < spray && z < 0;
      if (mote) {
        mark = pick(MOTES, gr);
        const f = step(-0.01, 0.09, spray - fr), g3 = clamp01(gr);
        R = (37 + 194 * g3) * f; G = (141 + 114 * g3) * f; B = (187 + 66 * g3) * f;
      }
      const film = step(0.05, 1.8, -z) * step(13, 2, -z) * step(0.5, 0.03, rush);
      const fleck = film * step(0.8, 1, gr) * step(-0.39, 0.69, dy + 0.35 * eddy);
      if (fleck > 0.18 && !mote) {
        mark = pick(FLECKS, li);
        const f = clamp01(fleck);
        R = 61 + 106 * f; G = 127 + 109 * f; B = 158 + 97 * f;
      }
      seaLetters[k] = mark;
      seaRGB[k * 3] = R;
      seaRGB[k * 3 + 1] = G;
      seaRGB[k * 3 + 2] = B;
    }

    // ---- spray particles thrown off each breaking wave ----
    for (let j = 0; j < 2; j++) {
      const start = j === 0 ? -0.84 : 5.62;
      const top = (j === 0 ? SWELL_SMALL : SWELL_LARGE) + 17;
      const span = j === 0 ? 3.02 : 3.13;
      let writes = 0;
      for (let i = 0; i < PARTICLES; i++) {
        const a = pmod(t - start - emission[i] + 3, 14) - 3;
        const lf = life[i];
        if (!(a > 0 && a < lf)) continue;
        const pc = by[i] * cols + col[i];
        const location = emission[i] + phase[pc];
        const theta = (TAU * (location + start)) / 14;
        const flow = step(-0.25, 0.22, location / span);
        const run = -17 + top * flow * (1 - Math.pow(Math.max(0, 1 - location / span), 1.72));
        const head = run + bevel[pc] + 2.5 * Math.sin(0.23 * pos[i] + 2 * theta) +
          1.2 * Math.sin(0.59 * pos[i] - 4 * theta) + 1.6 * coarse[pc];
        const speed = (top * 1.72 * Math.pow(1 - location / span, 0.72)) / span;
        const stretch = a / lf;
        const dd = head + a * (speed * 0.8 + kicks[i]) * (1 - 0.36 * stretch);
        const across = pos[i] + a * cross[i];
        const x = toCol(cu * across + cv * dd);
        const y = toRow(-cv * across + cu * dd - 27 * a * (lf - a)) - off;
        if (!(x >= 0 && x < cols && y >= 0 && y < rows)) continue;
        const factor = step(0, 0.14, stretch) * step(1, 0.46, stretch);
        const sp = clamp01(spark[i]);
        const r = (121 + 124 * sp) * factor, g = (219 + 36 * sp) * factor, b = (245 + 10 * sp) * factor;
        const tk = y * cols + x;
        if (Math.max(r, g, b) > Math.max(33, seaRGB[tk * 3 + 1])) {
          wk[writes] = tk;
          wc[writes] = pick(SPRAY, spark[i]);
          wrgb[writes * 3] = r;
          wrgb[writes * 3 + 1] = g;
          wrgb[writes * 3 + 2] = b;
          writes++;
        }
      }
      for (let n = 0; n < writes; n++) {
        const tk = wk[n];
        seaLetters[tk] = wc[n];
        seaRGB[tk * 3] = wrgb[n * 3];
        seaRGB[tk * 3 + 1] = wrgb[n * 3 + 1];
        seaRGB[tk * 3 + 2] = wrgb[n * 3 + 2];
      }
    }

    // ---- composite: sea over beach, page() clip + truncate to u8 ----
    const L = out.letters, O = out.rgb;
    for (let k = 0; k < N; k++) {
      const fromSea = seaLetters[k] !== SPACE;
      const letter = fromSea ? seaLetters[k] : beachLetters[k];
      L[k] = letter;
      const src = fromSea ? seaRGB : beachRGB;
      for (let c = 0; c < 3; c++) {
        const val = letter === SPACE ? 0 : src[k * 3 + c];
        O[k * 3 + c] = val <= 0 ? 0 : val >= 255 ? 255 : val; // Uint8Array truncates
      }
    }
    return out;
  }

  return { frame, geometry: g };
}
