// The glow from waves.py's print_art(): each cell's light (glyph coverage x ink)
// blurred at two radii and summed. Matches scipy.ndimage.gaussian_filter
// (mode="reflect", truncate=4.0). Sigmas are in cells: (rows, cols).

function kernel(sigma: number) {
  const r = Math.floor(4 * sigma + 0.5);
  const k = new Float64Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp(-0.5 * (i / sigma) ** 2);
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  return k;
}

// scipy "reflect" repeats the edge sample: -1 -> 0, n -> n-1.
const reflect = (i: number, n: number) => (i < 0 ? -i - 1 : i >= n ? 2 * n - i - 1 : i);

function blur(src: Float64Array, dst: Float64Array, tmp: Float64Array, sy: number, sx: number, COLS: number, ROWS: number) {
  const ky = kernel(sy), ry = (ky.length - 1) / 2;
  const kx = kernel(sx), rx = (kx.length - 1) / 2;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let r = 0, g = 0, b = 0;
      for (let i = -ry; i <= ry; i++) {
        const o = (reflect(y + i, ROWS) * COLS + x) * 3, w = ky[i + ry];
        r += w * src[o]; g += w * src[o + 1]; b += w * src[o + 2];
      }
      const o = (y * COLS + x) * 3;
      tmp[o] = r; tmp[o + 1] = g; tmp[o + 2] = b;
    }
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let r = 0, g = 0, b = 0;
      for (let i = -rx; i <= rx; i++) {
        const o = (y * COLS + reflect(x + i, COLS)) * 3, w = kx[i + rx];
        r += w * tmp[o]; g += w * tmp[o + 1]; b += w * tmp[o + 2];
      }
      const o = (y * COLS + x) * 3;
      dst[o] = r; dst[o + 1] = g; dst[o + 2] = b;
    }
  }
}

export function createHalo(cols: number, rows: number) {
  const N = cols * rows;
  const light = new Float64Array(N * 3), lit2 = new Float64Array(N * 3);
  const near = new Float64Array(N * 3), far = new Float64Array(N * 3), tmp = new Float64Array(N * 3);

  /** coverage[code] = mean glyph tile value / 255 for that ASCII code. */
  return function halo(letters: Uint8Array, rgb: Uint8Array, coverage: Float32Array, out: Uint8Array) {
    for (let k = 0; k < N; k++) {
      const cov = coverage[letters[k]];
      for (let c = 0; c < 3; c++) {
        const l = cov * rgb[k * 3 + c];
        light[k * 3 + c] = l;
        lit2[k * 3 + c] = (l * l) / 255;
      }
    }
    blur(light, near, tmp, 0.76, 1.14, cols, rows);
    blur(lit2, far, tmp, 2.7, 4.05, cols, rows);
    for (let i = 0; i < N * 3; i++) {
      const v = 0.42 * near[i] + 1.07 * far[i];
      out[i] = v <= 0 ? 0 : v >= 255 ? 255 : v;
    }
    return out;
  };
}
