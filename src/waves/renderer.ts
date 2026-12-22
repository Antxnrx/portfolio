// WebGL2 version of print_art(): each pixel looks up its cell's letter and
// ink, samples that glyph from the atlas, then screen-blends the
// bilinearly upscaled halo on top.
import type { Atlas } from "./glyphs.ts";

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uLetters, uInk, uHalo, uAtlas;
uniform ivec2 uCell;
uniform vec2 uSize;
uniform float uDim; // 1 = full scene, lower = quieter behind page content
uniform bool uClear; // transparent canvas: alpha follows brightness (premultiplied)
out vec4 outColor;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y); // top-left origin
  ivec2 px = ivec2(p);
  ivec2 cell = px / uCell;
  ivec2 local = px - cell * uCell;
  int n = int(texelFetch(uLetters, cell, 0).r * 255.0 + 0.5);
  vec3 ink = texelFetch(uInk, cell, 0).rgb;
  float g = texelFetch(uAtlas, ivec2(n % 16, n / 16) * uCell + local, 0).r;
  vec3 paper = g * ink;
  vec3 halo = texture(uHalo, p / uSize).rgb;
  // The glow fades faster than the glyphs, so a dimmed scene reads as
  // calm water and not as a darkened screenshot.
  vec3 lit = 1.0 - (1.0 - paper * uDim) * (1.0 - halo * uDim * uDim);
  // Premultiplied: dark cells let the page show through, lit ones cover it,
  // which composites much like the screen blend used for the halo.
  outColor = uClear ? vec4(lit, max(lit.r, max(lit.g, lit.b))) : vec4(lit, 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
  return s;
}

export function createRenderer(canvas: HTMLCanvasElement, { transparent = false } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: transparent, preserveDrawingBuffer: false });
  if (!gl) throw new Error("WebGL2 is not available");
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error");
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  const tex = (unit: number, name: string, filter: number) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    return t;
  };
  const letters = tex(0, "uLetters", gl.NEAREST);
  const ink = tex(1, "uInk", gl.NEAREST);
  const halo = tex(2, "uHalo", gl.LINEAR);
  const atlas = tex(3, "uAtlas", gl.NEAREST);
  let COLS = 0, ROWS = 0;
  const uCell = gl.getUniformLocation(prog, "uCell");
  const uSize = gl.getUniformLocation(prog, "uSize");
  const uDim = gl.getUniformLocation(prog, "uDim");
  gl.uniform1f(uDim, 1);
  gl.uniform1i(gl.getUniformLocation(prog, "uClear"), transparent ? 1 : 0);

  return {
    /** Resize the backing store to an exact cols x rows grid of cw x ch cells. */
    setAtlas(a: Atlas, cw: number, ch: number, cols: number, rows: number) {
      COLS = cols;
      ROWS = rows;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, letters);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, COLS, ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, null);
      for (const [unit, t] of [[1, ink], [2, halo]] as const) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, COLS, ROWS, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
      }
      canvas.width = COLS * cw;
      canvas.height = ROWS * ch;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2i(uCell, cw, ch);
      gl.uniform2f(uSize, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, atlas);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, a.width, a.height, 0, gl.RED, gl.UNSIGNED_BYTE, a.pixels);
    },
    draw(l: Uint8Array, rgb: Uint8Array, h: Uint8Array, dim = 1) {
      gl.uniform1f(uDim, dim);
      if (l.length !== COLS * ROWS) return; // stale frame from before a resize
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, letters);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RED, gl.UNSIGNED_BYTE, l);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, ink);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RGB, gl.UNSIGNED_BYTE, rgb);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, halo);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RGB, gl.UNSIGNED_BYTE, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
