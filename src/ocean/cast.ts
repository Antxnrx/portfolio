// Who lives where. Every creature is placed against a section of the page, so
// the story keeps its order at any width: shoals in the light, a reef beside
// the work, a manta in open water, jellyfish in the dark, shells on the floor.
import { bell, FLASH, SAND, SEA, TQ, type Grid } from "../field/paint.ts";
import { onGrid, type Box, type Layer, type Moment } from "./world.ts";
import { angler } from "./life/angler.ts";
import { bubbles } from "./life/bubbles.ts";
import { shoal, stream } from "./life/fish.ts";
import { jellyfish } from "./life/jellyfish.ts";
import { manta } from "./life/manta.ts";
import { brainCoral, kelp, rockShelf, seaFan, shelfTop, staghorn } from "./life/reef.ts";
import { sandAt, seabed } from "./life/seabed.ts";
import { auger, nautilus, scallop, starfish } from "./life/shells.ts";

const NARROW = 170; // columns; below this the text fills the width and life moves to the gaps

/** What every placement needs: section boxes in grid rows, and sizes for this width. */
function stage(m: Moment) {
  const { cols, anchors } = m.world;
  const at = (name: string): Box | null => {
    const b = anchors[name];
    return b ? { ...b, top: b.top - m.top, bottom: b.bottom - m.top } : null;
  };
  return { cols, at, narrow: cols < NARROW, size: Math.min(1.15, Math.max(0.6, cols / 250)) };
}

const mid = (b: Box) => (b.top + b.bottom) / 2;

/** A ledge from one side of the page with things growing on it. */
function reef(g: Grid, t: number, y: number, side: 1 | -1, size: number, seed: number, tall = 0) {
  if (!onGrid(g, y, 130)) return;
  const width = 82 * size;
  const spot = (from: number) => ({
    x: side < 0 ? from : g.cols - 1 - from,
    y: y + shelfTop(from, width, seed) + 1,
    t,
    lit: 0.9,
    seed: seed + from,
  });
  if (tall) {
    kelp(g, { ...spot(6 * size), size, height: tall });
    kelp(g, { ...spot(20 * size), size: size * 0.8, height: tall * 0.7, flip: true });
  } else seaFan(g, { ...spot(20 * size), size });
  rockShelf(g, { x: 0, y, size, t, lit: 0.85, seed, width, side });
  brainCoral(g, { ...spot(tall ? 34 * size : 42 * size), size: Math.max(0.8, size) });
  staghorn(g, { ...spot(60 * size), size: size * 0.8 });
}

const sunlit: Layer = (g, m) => {
  const { t, world: w, pointer } = m;
  const { cols, at, narrow, size } = stage(m);
  const crossing = at("waterline"), about = at("about"), gap = at("above-work");
  if (!crossing || !about || !gap) return;
  // The plunge: air dragged under where you went in.
  for (let i = 0; i < 4; i++) {
    const y = crossing.top + 34 + 5 * i;
    bubbles(g, { x: cols * (0.16 + 0.23 * i), y, size: 1, t, lit: 1, seed: i, height: y - crossing.top - 2, count: 16 });
  }
  const y = narrow ? mid(crossing) + 8 : mid(about);
  if (onGrid(g, y, 60))
    shoal(g, { x: cols * (narrow ? 0.5 : 0.8), y, size, t, lit: 1, kind: "sardine", count: narrow ? 40 : 80, spanX: cols * (narrow ? 0.22 : 0.08), spanY: 9, pointer });
  // Kelp climbs from the first ledge back up past the about text.
  reef(g, t, gap.bottom - 14, 1, size, 3, w.viewRows * 0.72);
};

const reefside: Layer = (g, m) => {
  const { t, pointer } = m;
  const { cols, at, narrow, size } = stage(m);
  if (narrow) {
    const gap = at("above-work");
    if (gap) shoal(g, { x: cols * 0.4, y: mid(gap) - 8, size, t, lit: 1, kind: "fusilier", count: 8, spanX: cols * 0.2, spanY: 6, pointer });
    return;
  }
  // Each card leaves the other half of the row open; something passes there.
  for (let i = 0; i < 10; i++) {
    const card = at(`card${i}`);
    if (!card || !onGrid(g, mid(card), 90)) continue;
    const side = card.left > cols * 0.4 ? -1 : 1; // which side is open
    const pose = { x: cols * (0.5 + 0.26 * side), y: mid(card), size, t, lit: 1, seed: i };
    const swim = { ...pose, spanX: cols * 0.1, spanY: 6, pointer };
    if (i === 0 || i === 7) shoal(g, { ...swim, kind: "fusilier", count: 11 });
    else if (i === 1 || i === 8) shoal(g, { ...swim, kind: "sardine", count: 60 });
    else if (i === 2) reef(g, t, card.bottom - 6, side, size, 11);
    else if (i === 3 || i === 9) shoal(g, { ...swim, kind: "grouper", count: 1 });
    else if (i === 5) reef(g, t, card.bottom, side, size, 23, 60 * size);
    else if (i === 6)
      nautilus(g, { ...pose, y: pose.y + 3 * Math.sin(t * 0.35), size: size * 1.35, lit: 0.85, tilt: 0.12 * Math.sin(t * 0.27) });
  }
};

const openWater: Layer = (g, m) => {
  const { t } = m;
  const { cols, at, narrow, size } = stage(m);
  const gap = at("above-stack"), stack = at("stack");
  if (gap && onGrid(g, mid(gap), 70)) {
    // One slow pass from edge to edge, then back the other way.
    const lap = (t + 9) / 38, dir = Math.floor(lap) % 2 ? -1 : 1, p = lap % 1;
    const reach = 46 * size;
    const x = dir > 0 ? -reach + p * (cols + 2 * reach) : cols + reach - p * (cols + 2 * reach);
    manta(g, { x, y: mid(gap) + 12 * (0.5 - p) + 3 * Math.sin(t * 0.3), size: size * 1.15, t, lit: 1.1, heading: dir * 1.25, bank: 0.12 * Math.sin(t * 0.4) });
  }
  // Four currents, one per skill group, running into each other.
  if (stack && !narrow && onGrid(g, mid(stack), 80))
    [TQ, FLASH, SAND, SEA].forEach((ink, i) =>
      stream(g, { x: cols * 1.03, y: stack.top + 4 + i * 17, toX: cols * 0.7, toY: stack.bottom + 14 + i * 1.5, size, t: t + i * 3, lit: 1, seed: i, count: 16, ink }),
    );
};

const twilight: Layer = (g, m) => {
  const { t, pointer } = m;
  const { cols, at, narrow, size } = stage(m);
  const jelly = (x: number, y: number, s: number, seed: number, o: { warm?: number; detail?: boolean; lit?: number } = {}) => {
    if (!onGrid(g, y, 60 * s + 10)) return;
    x += 4 * Math.sin(t * 0.11 + seed);
    const near = pointer.on ? bell(Math.hypot(pointer.c - x, (pointer.r - y) * 1.5) / (34 * s)) : 0;
    jellyfish(g, { x, y, size: s, t, seed, lit: 1, disturb: near, ...o });
  };
  const above = at("above-log"), log = at("log"), deep = at("above-studio"), studio = at("studio"), last = at("above-contact");
  if (above) jelly(cols * (narrow ? 0.7 : 0.3), mid(above), size * 0.9, 1, { detail: false, lit: 0.6 });
  if (log && !narrow) {
    const h = log.bottom - log.top;
    jelly(cols * 0.86, log.top + h * 0.3, size, 2, { detail: false, lit: 0.6 });
    jelly(cols * 0.73, log.top + h * 0.62, size * 1.3, 3, { detail: false, lit: 0.75, warm: 0.4 });
    jelly(cols * 0.88, log.top + h * 0.85, size * 0.8, 4, { lit: 0.8 });
  }
  if (deep && studio) {
    // The one the whole descent has been leading to.
    if (narrow) jelly(cols * 0.52, deep.top + 24, size * 1.35, 5);
    else {
      jelly(cols * 0.79, mid(studio) - 22, size * 1.9, 5, { lit: 1.1 });
      jelly(cols * 0.6, mid(deep) - 6, size * 0.9, 6, { warm: 0.6, lit: 0.8 });
    }
  }
  if (last && onGrid(g, mid(last), 40)) angler(g, { x: cols * (narrow ? 0.45 : 0.3), y: mid(last) + 6, size: Math.max(0.8, size * 1.2), t, lit: 1 });
};

const floor: Layer = (g, m) => {
  const { t, world: w } = m;
  const { cols, narrow, size } = stage(m);
  const y = w.rows - m.top - (narrow ? 26 : 24);
  if (!onGrid(g, y, 60)) return;
  seabed(g, { x: 0, y, size: 1, t, lit: 0.9, depth: 40 });
  const on = (k: number, up: number, s: number, seed: number) => ({ x: cols * k, y: y + sandAt(cols * k) + 5 - up * s, size: s, t, lit: 1, seed });
  nautilus(g, { ...on(narrow ? 0.72 : 0.8, 9, size * 1.6, 1), tilt: -0.15 });
  scallop(g, { ...on(narrow ? 0.3 : 0.6, 5, size * 0.9, 2), tilt: 0.3 });
  if (narrow) return;
  auger(g, { ...on(0.95, -1, size * 0.8, 3), tilt: 0.25 });
  starfish(g, { ...on(0.47, -4, size * 0.7, 4), tilt: 0.4 });
};

export const cast: Layer[] = [sunlit, reefside, openWater, twilight, floor];
