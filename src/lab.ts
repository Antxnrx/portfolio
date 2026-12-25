// Dev only: shows one creature on its own. Each src/ocean/life/*.ts module may
// export `lab`, a record of named painters.
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import { mountField, type Painter } from "./field/field.ts";

const params = new URLSearchParams(location.search);
const all: Record<string, Painter> = {};
const files = import.meta.glob<{ lab?: Record<string, Painter> }>("./ocean/life/*.ts");
const only = params.get("file"); // load a single module, so one broken file can't block the rest
for (const [path, load] of Object.entries(files)) {
  if (only && !path.endsWith(`/${only}.ts`)) continue;
  Object.assign(all, (await load()).lab);
}
const name = params.get("c") ?? Object.keys(all)[0];
const t = params.has("t") ? Number(params.get("t")) : null;
document.querySelector("#list")!.innerHTML = Object.keys(all).map((n) => `<a href="?c=${n}">${n}</a>`).join(" ");
// Redraw constantly even at a fixed ?t=, so a headless screenshot always catches a frame.
if (all[name])
  mountField(document.querySelector("canvas")!, (g, i) => all[name](g, { ...i, t: t ?? i.t }), {
    cell: Number(params.get("cell") ?? 5),
  });
