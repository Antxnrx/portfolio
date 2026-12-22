import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./style.css";
import { startScene } from "./scene.ts";
import { mountScenes } from "./scenes/index.ts";
import {
  drawFrames,
  fillBanners,
  reducedMotion,
  sceneState,
  setupDecoding,
  setupReveals,
  setupScrollUI,
} from "./ui.ts";

document.documentElement.classList.add("js");

const params = new URLSearchParams(location.search);
// ?t=6 freezes the scene at that second; ?debug shows grid size and timings.
const frozenAt = params.has("t") ? Number(params.get("t")) : null;
const stats = document.querySelector<HTMLElement>("#stats")!;

fillBanners();
drawFrames();
setupDecoding();
setupReveals();
setupScrollUI();
mountScenes({ still: () => frozenAt !== null || reducedMotion.matches, stillTime: frozenAt ?? 4 });

startScene({
  canvas: document.querySelector<HTMLCanvasElement>("#shore")!,
  state: sceneState,
  still: () => frozenAt !== null || reducedMotion.matches,
  stillTime: frozenAt ?? 6.4,
  onStats: params.has("debug") ? (s) => (stats.textContent = s) : undefined,
}).catch((err) => {
  // No WebGL2 (or the data failed to load): the page is still whole on black.
  console.warn("shore scene unavailable:", err);
});
