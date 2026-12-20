// Glyph atlas built the way waves.py's glyphs() does it: draw each character
// at 140px on a 136x192 plate, crop, place it in a 96x144 cell (with the
// script's special placement for . , ' and - ~ + = *), area-downsample to the
// on-screen cell size, then lift with a 0.7 gamma.
// The atlas is 16 x 8 cells, one per ASCII code.

export const FONT = '500 140px "IBM Plex Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

export interface Atlas {
  pixels: Uint8Array; // (16*cw) x (8*ch), single channel
  width: number;
  height: number;
  coverage: Float32Array; // per ASCII code: mean tile value / 255
}

// Area-average resample (PIL BOX for integer ratios, sensible otherwise).
function resampleArea(src: Float32Array, sw: number, sh: number, dw: number, dh: number) {
  const axis = (n: number, m: number) => {
    // weights[i] = list of [srcIndex, weight] for destination i
    const out: [number, number][][] = [];
    const scale = n / m;
    for (let i = 0; i < m; i++) {
      const a = i * scale, b = (i + 1) * scale, ws: [number, number][] = [];
      for (let s = Math.floor(a); s < Math.ceil(b); s++) {
        const w = Math.min(b, s + 1) - Math.max(a, s);
        if (w > 0) ws.push([s, w / scale]);
      }
      out.push(ws);
    }
    return out;
  };
  const wx = axis(sw, dw), wy = axis(sh, dh);
  const tmp = new Float32Array(dw * sh);
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < dw; x++) {
      let v = 0;
      for (const [s, w] of wx[x]) v += src[y * sw + s] * w;
      tmp[y * dw + x] = v;
    }
  const dst = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++)
    for (let x = 0; x < dw; x++) {
      let v = 0;
      for (const [s, w] of wy[y]) v += tmp[s * dw + x] * w;
      dst[y * dw + x] = v;
    }
  return dst;
}

export function buildAtlas(cw: number, ch: number): Atlas {
  const plate = document.createElement("canvas");
  plate.width = 136;
  plate.height = 192;
  const pc = plate.getContext("2d", { willReadFrequently: true })!;
  const cell = document.createElement("canvas");
  cell.width = 96;
  cell.height = 144;
  const cc = cell.getContext("2d", { willReadFrequently: true })!;
  cc.imageSmoothingQuality = "high";

  const width = 16 * cw, height = 8 * ch;
  const pixels = new Uint8Array(width * height);
  const coverage = new Float32Array(128);

  for (let n = 33; n < 127; n++) {
    const chr = String.fromCharCode(n);
    pc.fillStyle = "#000";
    pc.fillRect(0, 0, 136, 192);
    pc.font = FONT;
    pc.textAlign = "center";
    pc.textBaseline = "alphabetic";
    pc.fillStyle = pc.strokeStyle = "#fff";
    pc.lineWidth = 4; // PIL stroke_width=2 grows the outline 2px each side
    pc.lineJoin = "round";
    pc.fillText(chr, 68, 140);
    pc.strokeText(chr, 68, 140);

    // getbbox(): tight box of non-zero pixels
    const img = pc.getImageData(0, 0, 136, 192).data;
    let x0 = 136, y0 = 192, x1 = -1, y1 = -1;
    for (let y = 0; y < 192; y++)
      for (let x = 0; x < 136; x++)
        if (img[(y * 136 + x) * 4] > 0) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) continue;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const w = Math.min(87, bw), h = Math.min(128, bh);
    let top = Math.max(4, Math.min(141 - h, y0 - 15));
    if (".,'".includes(chr)) top = 66;
    if ("-~+=*".includes(chr)) top = Math.floor((144 - h) / 2);

    cc.fillStyle = "#000";
    cc.fillRect(0, 0, 96, 144);
    cc.drawImage(plate, x0, y0, bw, bh, Math.floor((96 - w) / 2), top, w, h);
    const big = cc.getImageData(0, 0, 96, 144).data;
    const src = new Float32Array(96 * 144);
    for (let i = 0; i < src.length; i++) src[i] = big[i * 4];

    const small = resampleArea(src, 96, 144, cw, ch);
    const ax = (n % 16) * cw, ay = Math.floor(n / 16) * ch;
    let sum = 0;
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const v = Math.round(255 * Math.pow(small[y * cw + x] / 255, 0.7));
        pixels[(ay + y) * width + ax + x] = v;
        sum += v;
      }
    coverage[n] = sum / (cw * ch) / 255;
  }
  return { pixels, width, height, coverage };
}
