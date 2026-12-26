// The live ASCII ocean behind the page. The canvas sits in the document, not
// the viewport: each frame is placed at the world row it was drawn for, so the
// browser scrolls it natively with the text and only the edges ever refresh.
import { shore, type Geometry } from "./waves/sim.ts";
import { buildAtlas, FONT } from "./waves/glyphs.ts";
import { createRenderer } from "./waves/renderer.ts";
import type { Frame, FromWorker, ToWorker } from "./ocean/worker.ts";
import { ambient } from "./ocean/water.ts";
import type { Box, World } from "./ocean/world.ts";

export interface SceneOptions {
  canvas: HTMLCanvasElement; // inside a wrapper as tall as the page
  still: () => boolean; // true: hold time still (reduced motion, or ?t=)
  stillTime: number;
  paused?: () => boolean; // true: hold the water exactly where it is
  onStats?: (text: string) => void;
  onFound?: (name: string) => void; // the visitor clicked something hidden
}

const SPARE = 14; // rows rendered above and below the screen, so fast scrolls stay covered

/** Everything the water goes calm behind. */
const QUIET = ".banner, .hero__line, [data-quiet], .rule .decode, .depth, .section__note, .about > *, .card, .stack > div, .log li, .studio li, .contact__h, .contact__line, .links, .foot p";

export async function startScene(o: SceneOptions) {
  await document.fonts.load(FONT);
  const renderer = createRenderer(o.canvas);
  const worker = new Worker(new URL("./ocean/worker.ts", import.meta.url), { type: "module" });
  const send = (m: ToWorker, transfer: Transferable[] = []) => worker.postMessage(m, transfer);
  const data = await (await fetch(`${import.meta.env.BASE_URL}data/waves.bin`)).arrayBuffer();
  send({ type: "init", data }, [data]);

  let g: Geometry;
  let viewRows = 0, worldRows = 0;
  let cellW = 0, cellH = 0; // css px
  let atlas: ReturnType<typeof buildAtlas> | null = null;
  let layoutKey = "", worldKey = "";
  let laidOutFor = { w: 0, h: 0 };

  function layout() {
    const w = document.documentElement.clientWidth, h = innerHeight;
    // Mobile browsers change innerHeight as the URL bar slides; only rebuild
    // when the shape really changes.
    if (w !== laidOutFor.w || Math.abs(h - laidOutFor.h) >= h * 0.15) {
      laidOutFor = { w, h };
      const base = shore(w / h);
      const dpr = window.devicePixelRatio || 1;
      const k = Math.max(3, Math.ceil(Math.max((h * dpr) / base.rows, ((w * dpr) / base.cols) * 1.5) / 3));
      cellW = w / base.cols;
      cellH = cellW * 1.5;
      viewRows = Math.ceil(h / cellH);
      g = { ...base, rows: viewRows + 2 * SPARE };
      const key = `${g.cols}x${g.rows} cells of ${2 * k}x${3 * k}`;
      if (key !== layoutKey) {
        layoutKey = key;
        if (!atlas || atlas.width !== 32 * k) atlas = buildAtlas(2 * k, 3 * k);
        renderer.setAtlas(atlas, 2 * k, 3 * k, g.cols, g.rows);
        send({ type: "layout", geometry: g, coverage: atlas.coverage });
        latest = null;
      }
      o.canvas.style.width = `${w}px`;
      o.canvas.style.height = `${g.rows * cellH}px`;
    }
    survey();
    request();
  }

  /** Tell the world where the page's content sits. */
  function survey() {
    const toBox = (el: Element): Box => {
      // Layout boxes, not getBoundingClientRect: reveal transforms must not count.
      const r = el.getBoundingClientRect();
      const y = r.top + scrollY;
      return { left: r.left / cellW, right: r.right / cellW, top: y / cellH, bottom: (y + r.height) / cellH };
    };
    worldRows = document.documentElement.scrollHeight / cellH;
    const anchors: World["anchors"] = {};
    for (const el of document.querySelectorAll<HTMLElement>("[data-anchor]")) anchors[el.dataset.anchor!] = toBox(el);
    document.querySelectorAll(".card").forEach((el, i) => (anchors[`card${i}`] = toBox(el)));
    const world: World = {
      cols: g.cols,
      rows: worldRows,
      viewRows,
      waterline: anchors.waterline?.top ?? viewRows,
      anchors,
      quiet: [...document.querySelectorAll(QUIET)].map(toBox).filter((b) => b.right > b.left),
    };
    const key = JSON.stringify(world);
    if (key === worldKey) return;
    worldKey = key;
    send({ type: "world", world });
    // The same water as a plain gradient behind the canvas, in case a hard
    // fling outruns the next frame.
    const line = world.waterline * cellH;
    const stops = Array.from({ length: 21 }, (_, i) => {
      const y = line + ((worldRows * cellH - line) * i) / 20;
      return `rgb(${ambient(i / 20).map(Math.round).join(" ")}) ${y.toFixed(0)}px`;
    });
    o.canvas.parentElement!.style.background = `linear-gradient(#000 ${line.toFixed(0)}px, ${stops.join(", ")})`;
  }

  const held = () => o.still() || !!o.paused?.();
  // Water time only runs while nothing holds it, so resuming never jumps.
  let clock = 0, clockAt = performance.now();
  const epoch = performance.now();
  let latest: Frame | null = null;
  let fresh = false, inFlight = false, drawnTop = -1, askedAt = 0;
  let frames = 0, statsAt = performance.now(), simMs = 0;
  const mouse = { x: 0, y: 0, on: false };
  addEventListener("pointermove", (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY, on: e.pointerType === "mouse" }), { passive: true });
  let leaving = false, presence = 0;
  document.documentElement.addEventListener("pointerleave", () => (leaving = true));
  document.documentElement.addEventListener("pointerenter", () => (leaving = false));

  // While scrolling, spend the spare rows on the side the page is heading for.
  let lead = 0, lastY = scrollY;
  const aim = () => {
    const rows = ((scrollY - lastY) / cellH) * 3;
    lastY = scrollY;
    lead = Math.round(Math.max(1 - SPARE, Math.min(SPARE - 1, rows)));
  };
  // Anything that is not a control or selected text belongs to the water.
  let poked = false;
  document.addEventListener("click", (e) => {
    if ((e.target as Element).closest("a, button, input") || String(getSelection())) return;
    send({ type: "tap", c: e.clientX / cellW, row: (e.clientY + scrollY) / cellH });
    poked = true;
  });

  const wantTop = () => {
    const last = Math.max(0, Math.floor(worldRows - g.rows));
    return Math.min(last, Math.max(0, Math.round(scrollY / cellH) - SPARE + lead));
  };

  function request() {
    if (inFlight) return;
    inFlight = true;
    poked = false;
    askedAt = performance.now();
    // Ramp the mouse's presence so nothing in the water reacts with a jolt.
    presence += ((mouse.on && !leaving ? 1 : 0) - presence) * 0.08;
    const top = wantTop();
    if (!held()) clock += Math.min(0.25, (askedAt - clockAt) / 1000);
    clockAt = askedAt;
    const t = o.still() ? o.stillTime : clock;
    const pointer = { c: mouse.x / cellW, r: (mouse.y + scrollY) / cellH - top, on: mouse.on && !leaving, ease: held() ? 0 : presence };
    send({ type: "frame", t, now: (askedAt - epoch) / 1000, top, pointer, still: held() });
  }

  worker.onmessage = (e: MessageEvent<FromWorker>) => {
    if (e.data.type === "found") return void o.onFound?.(e.data.name);
    inFlight = false;
    if (e.data.letters.length !== g.cols * g.rows) return void request(); // made before a resize
    latest = e.data;
    fresh = true;
    simMs = e.data.ms;
  };

  function tick() {
    aim();
    if (latest && fresh) {
      renderer.draw(latest.letters, latest.rgb, latest.halo);
      drawnTop = latest.top;
      o.canvas.style.transform = `translate3d(0, ${(drawnTop * cellH).toFixed(2)}px, 0)`;
      document.documentElement.classList.toggle("is-hot", latest.hot);
      fresh = false;
      frames++;
    }
    // Moving: ask again as soon as the last frame is on screen, at most ~30/s
    // unless the page has scrolled. Still: only when the view moves.
    const moved = wantTop() !== drawnTop || poked;
    if (!fresh && (moved || (!held() && !document.hidden && performance.now() - askedAt > 30))) request();
    if (o.onStats) {
      const now = performance.now();
      if (now - statsAt > 500) {
        o.onStats(`${layoutKey}  frame ${simMs.toFixed(1)}ms  ${((frames * 1000) / (now - statsAt)).toFixed(0)}fps`);
        frames = 0;
        statsAt = now;
      }
    }
    requestAnimationFrame(tick);
  }

  layout();
  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(layout, 150);
  };
  addEventListener("resize", later);
  new ResizeObserver(later).observe(document.body);
  requestAnimationFrame(tick);
}
