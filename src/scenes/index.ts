// Finds every <canvas data-scene> on the page and mounts its painter.
import { mountField, type Painter } from "../field/field.ts";
import { lighthouse } from "./lighthouse.ts";
import { swell } from "./swell.ts";

type Make = (el: HTMLCanvasElement) => { paint: Painter; cell?: number; track?: HTMLElement };

const scenes: Record<string, Make> = {
  lighthouse: () => ({ paint: lighthouse, cell: 6 }),
  swell: (el) => ({ paint: swell(Number(el.dataset.depth ?? 0)), cell: 8 }),
};

export function mountScenes(o: { still: () => boolean; stillTime: number }) {
  for (const el of document.querySelectorAll<HTMLCanvasElement>("canvas[data-scene]")) {
    const make = scenes[el.dataset.scene!];
    if (!make) continue;
    const { paint, cell, track } = make(el);
    mountField(el, paint, { cell, track, still: o.still, stillTime: o.stillTime }).catch((err) =>
      console.warn(`scene ${el.dataset.scene} unavailable:`, err),
    );
  }
}
