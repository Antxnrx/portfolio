// A small live ASCII scene inside the page, drawn with the same glyph atlas,
// halo and WebGL pass as the shore. A scene is a painter: a function that
// fills a grid of letters and ink for a moment in time. The field sizes the
// grid to its box, only animates while on screen, and holds one still frame
// for reduced motion.
import { buildAtlas, FONT, type Atlas } from "../waves/glyphs.ts";
import { createRenderer } from "../waves/renderer.ts";
import { createHalo } from "../waves/halo.ts";
import { clear, type Grid } from "./paint.ts";

export interface FieldInput {
  t: number; // seconds
  progress: number; // 0..1 through the tracked element (see FieldOptions.track)
  pointer: { c: number; r: number; on: boolean }; // in cells
}

export type Painter = (g: Grid, i: FieldInput) => void;

export interface FieldOptions {
  /** Target css width of one cell; height is 1.5x, like the shore's cells. */
  cell?: number;
  /** Element whose scroll position drives `progress` (defaults to the canvas's parent). */
  track?: HTMLElement;
  /** Frames per second cap; the scenes are calm, 30 is plenty. */
  fps?: number;
  still?: () => boolean;
  stillTime?: number;
}

const atlases = new Map<string, Atlas>();
const atlasFor = (cw: number, ch: number) => {
  const key = `${cw}x${ch}`;
  let a = atlases.get(key);
  if (!a) atlases.set(key, (a = buildAtlas(cw, ch)));
  return a;
};

let fontsReady: Promise<unknown> | null = null;

export async function mountField(canvas: HTMLCanvasElement, paint: Painter, o: FieldOptions = {}) {
  fontsReady ??= document.fonts.load(FONT);
  await fontsReady;
  const renderer = createRenderer(canvas, { transparent: true });
  const box = canvas.parentElement!;
  const track = o.track ?? box;
  const fps = o.fps ?? 30;
  const still = o.still ?? (() => false);

  let g: Grid | null = null;
  let halo: ReturnType<typeof createHalo> | null = null;
  let haloOut = new Uint8Array(0);
  let coverage: Float32Array = new Float32Array(128);
  let cellCss = 0;
  let key = "";

  function layout() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return false;
    const target = o.cell ?? 7;
    const cols = Math.max(8, Math.round(w / target));
    cellCss = w / cols;
    const rows = Math.max(3, Math.floor(h / (cellCss * 1.5)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = Math.max(2, Math.round((cellCss * dpr) / 2));
    const next = `${cols}x${rows}@${k}`;
    if (next === key) return true;
    key = next;
    const atlas = atlasFor(2 * k, 3 * k);
    coverage = atlas.coverage;
    renderer.setAtlas(atlas, 2 * k, 3 * k, cols, rows);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${rows * cellCss * 1.5}px`;
    const n = cols * rows;
    g = { cols, rows, letters: new Uint8Array(n), rgb: new Uint8Array(n * 3) };
    halo = createHalo(cols, rows);
    haloOut = new Uint8Array(n * 3);
    return true;
  }

  const pointer = { c: -99, r: -99, on: false };
  addEventListener(
    "pointermove",
    (e) => {
      if (!g) return;
      const r = canvas.getBoundingClientRect();
      pointer.c = (e.clientX - r.left) / cellCss;
      pointer.r = (e.clientY - r.top) / (cellCss * 1.5);
      pointer.on = pointer.c >= -6 && pointer.r >= -6 && pointer.c < g.cols + 6 && pointer.r < g.rows + 6;
    },
    { passive: true },
  );

  const progress = () => {
    const r = track.getBoundingClientRect();
    const mark = innerHeight * 0.6;
    const p = (mark - r.top) / Math.max(1, r.height);
    return p < 0 ? 0 : p > 1 ? 1 : p;
  };

  const epoch = performance.now();
  let visible = false, raf = 0, last = 0, lastP = -1;

  function draw(t: number) {
    if (!g || !halo) return;
    clear(g);
    paint(g, { t, progress: progress(), pointer });
    halo(g.letters, g.rgb, coverage, haloOut);
    renderer.draw(g.letters, g.rgb, haloOut, 1);
  }

  function tick(now: number) {
    raf = 0;
    if (!visible) return;
    if (still()) {
      // One frame per meaningful scroll change, never a loop of motion.
      const p = progress();
      if (Math.abs(p - lastP) > 0.01) {
        lastP = p;
        draw(o.stillTime ?? 4);
      }
    } else if (now - last >= 1000 / fps - 2) {
      last = now;
      draw((now - epoch) / 1000);
    }
    raf = requestAnimationFrame(tick);
  }

  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        lastP = -1;
        raf = requestAnimationFrame(tick);
      }
    },
    { rootMargin: "80px 0px" },
  ).observe(canvas);

  let timer = 0;
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (layout()) {
        lastP = -1;
        draw(still() ? (o.stillTime ?? 4) : (performance.now() - epoch) / 1000);
      }
    }, 120);
  }).observe(box);

  layout();
}
