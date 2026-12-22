// Finds every <canvas data-scene> on the page and mounts its painter.
// Scenes that depend on page content (project names, stack groups) read it
// from the real HTML, so copy edits never drift from what the scenes draw.
import { mountField, type Painter } from "../field/field.ts";
import { currents } from "./currents.ts";
import { descent } from "./descent.ts";
import { jelly } from "./jelly.ts";
import { lighthouse } from "./lighthouse.ts";
import { sonar } from "./sonar.ts";
import { swell } from "./swell.ts";

type Made = { paint: Painter; cell?: number; track?: HTMLElement };
type Make = (el: HTMLCanvasElement) => Made;

const textOf = (sel: string) => [...document.querySelectorAll(sel)].map((n) => n.textContent!.trim().toLowerCase());

/** Index of the last card whose top has passed 55% of the viewport (-1: none yet). */
function activeCard(cards: HTMLElement[]) {
  const mark = innerHeight * 0.55;
  let now = -1;
  cards.forEach((c, i) => {
    if (c.getBoundingClientRect().top < mark) now = i;
  });
  return Math.max(0, now);
}

const scenes: Record<string, Make> = {
  lighthouse: () => ({ paint: lighthouse, cell: 6 }),
  swell: (el) => ({ paint: swell(Number(el.dataset.depth ?? 0)), cell: 8 }),
  sonar: () => {
    const cards = [...document.querySelectorAll<HTMLElement>(".work .card")];
    return { paint: sonar(textOf(".work .card__name"), () => activeCard(cards)), cell: 7 };
  },
  currents: () => {
    const cargo = textOf(".stack dd").map((d) => d.split(",").map((w) => w.trim()));
    return { paint: currents(textOf(".stack dt"), cargo), cell: 7 };
  },
  descent: (el) => ({ paint: descent, cell: 7, track: el.closest("section")?.querySelector<HTMLElement>(".log") ?? undefined }),
  jelly: () => ({ paint: jelly, cell: 7 }),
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
