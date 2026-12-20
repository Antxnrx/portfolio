// The live ASCII shore behind the page. A worker simulates; this module lays
// out the canvas, picks which slice of the world to show for the current
// scroll position, and draws.
import { shore, type Geometry } from "./waves/sim.ts";
import { buildAtlas, FONT } from "./waves/glyphs.ts";
import { createRenderer } from "./waves/renderer.ts";
import type { FromWorker, ToWorker } from "./waves/worker.ts";

/** What the page wants from the scene right now. */
export interface SceneState {
  pan: number; // 0 = the shore, 1 = as far out to sea as the world goes
  dim: number; // 1 = full brightness
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  state: () => SceneState;
  still: () => boolean; // true: hold a single frame (reduced motion, or ?t=)
  stillTime: number;
  onStats?: (text: string) => void;
}

const SPARE_ROWS = 2; // rendered below the viewport so sub-row scroll never shows a gap

export async function startScene(o: SceneOptions) {
  await document.fonts.load(FONT);
  const renderer = createRenderer(o.canvas);
  const worker = new Worker(new URL("./waves/worker.ts", import.meta.url), { type: "module" });
  const send = (m: ToWorker, transfer: Transferable[] = []) => worker.postMessage(m, transfer);
  const data = await (await fetch(`${import.meta.env.BASE_URL}data/waves.bin`)).arrayBuffer();
  send({ type: "init", data }, [data]);

  let g: Geometry;
  let maxPan = 0; // rows the view can slide
  let cellCssH = 0;
  let cellCount = 0;
  let atlas: ReturnType<typeof buildAtlas> | null = null;
  let layoutKey = "";
  let laidOutFor = { w: 0, h: 0 };

  function layout(force = false) {
    const w = document.documentElement.clientWidth, h = innerHeight;
    // Mobile browsers change innerHeight as the URL bar slides; only rebuild
    // the world when the shape really changes.
    if (!force && w === laidOutFor.w && Math.abs(h - laidOutFor.h) < h * 0.15) return;
    laidOutFor = { w, h };

    const base = shore(w / h);
    const extra = Math.round(base.rows * 0.45); // drift far enough to clear the text, not so far the surf disappears
    g = { ...base, rows: base.rows + SPARE_ROWS, extra };
    maxPan = extra;

    const dpr = window.devicePixelRatio || 1;
    const fit = Math.max((h * dpr) / base.rows, ((w * dpr) / base.cols) * 1.5);
    const k = Math.max(3, Math.ceil(fit / 3));
    const cw = 2 * k, ch = 3 * k;

    const key = `${g.cols}x${g.rows} cells of ${cw}x${ch}`;
    if (key === layoutKey) return;
    layoutKey = key;
    if (!atlas || atlas.width !== 16 * cw) atlas = buildAtlas(cw, ch);
    renderer.setAtlas(atlas, cw, ch, g.cols, g.rows);
    // Cover the viewport width; height follows the grid (a little taller than the screen).
    const cssW = w, cssH = (w * o.canvas.height) / o.canvas.width;
    o.canvas.style.width = `${cssW}px`;
    o.canvas.style.height = `${cssH}px`;
    cellCssH = cssH / g.rows;
    send({ type: "layout", geometry: g, coverage: atlas.coverage });
    cellCount = g.cols * g.rows;
    latest = null;
    request(); // no-op if a frame is in flight; its (stale) reply re-requests
  }

  const epoch = performance.now();
  let latest: FromWorker | null = null;
  let fresh = false, inFlight = false;
  let frames = 0, statsAt = performance.now(), simMs = 0;
  let drawnDim = -1;

  const targetRow = () => (o.still() ? 0 : Math.min(maxPan, Math.max(0, o.state().pan * maxPan)));

  function request() {
    if (inFlight) return;
    inFlight = true;
    const t = o.still() ? o.stillTime : (performance.now() - epoch) / 1000;
    send({ type: "frame", t, row: Math.floor(targetRow()) });
  }

  worker.onmessage = (e: MessageEvent<FromWorker>) => {
    inFlight = false;
    if (e.data.letters.length !== cellCount) return void request(); // made before a resize
    latest = e.data;
    fresh = true;
    simMs = e.data.ms;
    if (!o.still() && !document.hidden) request(); // keep the worker busy while this frame is drawn
    else if (e.data.row !== Math.floor(targetRow())) request();
  };

  function tick() {
    if (latest) {
      const { dim } = o.state();
      if (fresh || Math.abs(dim - drawnDim) > 0.002) {
        renderer.draw(latest.letters, latest.rgb, latest.halo, dim);
        drawnDim = dim;
        fresh = false;
        frames++;
      }
      // Sub-row smoothness: the frame was rendered from an integer row, so slide
      // the canvas by the remaining fraction (bounded by the spare rows).
      const shift = Math.min(SPARE_ROWS, Math.max(0, targetRow() - latest.row));
      o.canvas.style.transform = `translate3d(0, ${(-shift * cellCssH).toFixed(2)}px, 0)`;
      if (o.still() && latest.row !== Math.floor(targetRow())) request();
    }
    if (o.onStats) {
      const now = performance.now();
      if (now - statsAt > 500) {
        o.onStats(`${layoutKey}  sim+halo ${simMs.toFixed(1)}ms  ${((frames * 1000) / (now - statsAt)).toFixed(0)}fps`);
        frames = 0;
        statsAt = now;
      }
    }
    requestAnimationFrame(tick);
  }

  layout(true);
  let timer = 0;
  addEventListener("resize", () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => layout(), 150);
  });
  document.addEventListener("visibilitychange", request);
  requestAnimationFrame(tick);
  return { relayout: () => layout(true) };
}
