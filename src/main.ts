import "@fontsource/ibm-plex-mono/500.css";
import "./style.css";
import { COLS, ROWS } from "./waves/sim.ts";
import { buildAtlas, FONT } from "./waves/glyphs.ts";
import { createRenderer } from "./waves/renderer.ts";
import type { FromWorker, ToWorker } from "./waves/worker.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#waves")!;
const params = new URLSearchParams(location.search);
const debug = params.has("debug");
// ?t=6 freezes the loop at that second (for comparing against the original's frames).
const frozenAt = params.has("t") ? Number(params.get("t")) : null;
const stats = document.querySelector<HTMLElement>("#stats")!;
const still = matchMedia("(prefers-reduced-motion: reduce)");

// Cells keep the original's exact 2:3 shape and never drop below its 8x12px,
// so glyphs stay legible; when the screen has fewer device pixels than that,
// the canvas is scaled down smoothly, the way the 1080x1920 video would be.
function cellSize() {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min((innerHeight * dpr) / ROWS, ((innerWidth * dpr) / COLS) * 1.5);
  const k = Math.max(4, Math.ceil(fit / 3));
  return { cw: 2 * k, ch: 3 * k, key: `${2 * k}x${3 * k}` };
}

// Contain-fit the canvas in the viewport (CSS px).
function fitCanvas() {
  const scale = Math.min(innerWidth / canvas.width, innerHeight / canvas.height);
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
}

async function start() {
  await document.fonts.load(FONT);
  const renderer = createRenderer(canvas);
  const worker = new Worker(new URL("./waves/worker.ts", import.meta.url), { type: "module" });
  const send = (m: ToWorker, transfer: Transferable[] = []) => worker.postMessage(m, transfer);

  const data = await (await fetch(`${import.meta.env.BASE_URL}data/waves.bin`)).arrayBuffer();
  send({ type: "init", data }, [data]);

  let layout = "";
  function layoutCanvas() {
    const { cw, ch, key } = cellSize();
    if (key === layout) return fitCanvas();
    layout = key;
    const atlas = buildAtlas(cw, ch);
    renderer.setAtlas(atlas, cw, ch);
    fitCanvas();
    send({ type: "coverage", coverage: atlas.coverage });
    if (latest) renderer.draw(latest.letters, latest.rgb, latest.halo);
  }

  const epoch = performance.now();
  let latest: FromWorker | null = null;
  let fresh = false, inFlight = false;
  let frames = 0, statsAt = performance.now(), simMs = 0;

  const animating = () => frozenAt === null && !still.matches && document.visibilityState === "visible";
  function request() {
    if (inFlight) return;
    inFlight = true;
    send({ type: "frame", t: animating() ? (performance.now() - epoch) / 1000 : frozenAt ?? 6.4 });
  }
  worker.onmessage = (e: MessageEvent<FromWorker>) => {
    latest = e.data;
    fresh = true;
    inFlight = false;
    simMs = e.data.ms;
    if (animating()) request(); // keep the worker busy on the next frame while this one is drawn
  };

  function tick() {
    if (fresh && latest) {
      renderer.draw(latest.letters, latest.rgb, latest.halo);
      fresh = false;
      frames++;
    }
    if (debug) {
      const now = performance.now();
      if (now - statsAt > 500) {
        stats.textContent = `${layout}  sim+halo ${simMs.toFixed(1)}ms  ${((frames * 1000) / (now - statsAt)).toFixed(0)}fps`;
        frames = 0;
        statsAt = now;
      }
    }
    requestAnimationFrame(tick);
  }

  layoutCanvas();
  let resizeTimer = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(layoutCanvas, 120);
  });
  document.addEventListener("visibilitychange", request);
  still.addEventListener("change", request);
  request();
  requestAnimationFrame(tick);
}

start().catch((err) => {
  console.error(err);
  document.body.dataset.error = String(err);
});
