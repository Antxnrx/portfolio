// Who lives where. Every creature is placed against a section of the page, so
// the story keeps its order at any width: shoals in the light, a reef beside
// the work, a manta in open water, jellyfish in the dark, a chest on the floor.
import { bell, FLASH, SAND, SEA, step, TQ, type Grid } from "../field/paint.ts";
import { onGrid, type Box, type Layer, type Moment } from "./world.ts";
import { angler } from "./life/angler.ts";
import { bubbles } from "./life/bubbles.ts";
import { chest } from "./life/chest.ts";
import { crab, crabAt } from "./life/crab.ts";
import { anemoneHome, shoal, stream } from "./life/fish.ts";
import { jellyfish, type Jelly } from "./life/jellyfish.ts";
import { manta } from "./life/manta.ts";
import { octopus } from "./life/octopus.ts";
import { brainCoral, kelp, rockShelf, seaFan, shelfTop, staghorn } from "./life/reef.ts";
import { sandAt, seabed } from "./life/seabed.ts";
import { seahorse } from "./life/seahorse.ts";
import { scallop, starfish } from "./life/shells.ts";
import { turtle } from "./life/turtle.ts";

type Hue = NonNullable<Jelly["hue"]>;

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

/** A ledge from one side of the page with things growing, and living, on it. */
function reef(
  g: Grid, m: Moment, y: number, side: 1 | -1, size: number, seed: number,
  o: { tall?: number; home?: boolean; seahorse?: boolean; octopus?: boolean } = {},
) {
  if (!onGrid(g, y, 130)) return;
  const { t } = m;
  const width = 82 * size;
  const spot = (from: number) => ({
    x: side < 0 ? from : g.cols - 1 - from,
    y: y + shelfTop(from, width, seed) + 1,
    size, t, lit: 0.9, seed: seed + from,
  });
  if (o.tall) {
    kelp(g, { ...spot(6 * size), height: o.tall });
    kelp(g, { ...spot(20 * size), size: size * 0.8, height: o.tall * 0.7, flip: true });
  } else if (!o.octopus && !o.home) seaFan(g, spot(16 * size));
  rockShelf(g, { x: 0, y, size, t, lit: 0.85, seed, width, side });
  // Orange animals get teal neighbours, or they vanish into the coral.
  if (!o.tall && (o.octopus || o.home)) brainCoral(g, { ...spot(12 * size), size: Math.max(0.8, size) });
  if (o.octopus) {
    const at = { ...spot(46 * size), size: size * 0.95 };
    octopus(g, { ...at, lit: 1, poke: m.touch("octopus", at.x, at.y - 9 * size, 22 * size, 12 * size) });
    return;
  }
  if (o.home) {
    const at = spot(40 * size);
    anemoneHome(g, { ...at, lit: 1, poke: m.touch("clownfish", at.x, at.y - 9 * size, 18 * size, 11 * size) });
  } else brainCoral(g, { ...spot((o.tall ? 34 : 42) * size), size: Math.max(0.8, size) });
  staghorn(g, { ...spot(66 * size), size: size * 0.8 });
  if (o.seahorse) {
    const at = { ...spot(52 * size), y: y - 36 * size, size: Math.max(0.75, size) };
    seahorse(g, { ...at, lit: 1, facing: side < 0 ? 1 : -1, poke: m.touch("seahorse", at.x, at.y, 12 * size, 16 * size) });
  }
}

/** A school you can greet. */
function school(g: Grid, m: Moment, name: string, p: Parameters<typeof shoal>[1]) {
  const big = p.kind === "grouper";
  const poke = m.touch(`shoal:${name}`, p.x, p.y, p.spanX + (big ? 14 : 30) * p.size, p.spanY + (big ? 5 : 9) * p.size);
  shoal(g, { ...p, pointer: m.pointer, poke });
}

const sunlit: Layer = (g, m) => {
  const { t, world: w } = m;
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
    school(g, m, "about", { x: cols * (narrow ? 0.5 : 0.8), y, size, t, lit: 1, kind: "sardine", count: narrow ? 34 : 80, spanX: cols * (narrow ? 0.18 : 0.08), spanY: 9 });
  // Kelp climbs from the first ledge back up past the about text.
  reef(g, m, gap.bottom - 14, 1, size, 3, { tall: w.viewRows * 0.72, seahorse: true, home: narrow });
};

const reefside: Layer = (g, m) => {
  const { t } = m;
  const { cols, at, narrow, size } = stage(m);
  if (narrow) return;
  // Each card leaves the other half of the row open; something passes there.
  for (let i = 0; i < 10; i++) {
    const card = at(`card${i}`);
    if (!card || !onGrid(g, mid(card), 90)) continue;
    const side = card.left > cols * 0.4 ? -1 : 1; // which side is open
    const pose = { x: cols * (0.5 + 0.26 * side), y: mid(card), size, t, lit: 1, seed: i };
    const swim = { ...pose, spanX: cols * 0.1, spanY: 6 };
    if (i === 0 || i === 7) school(g, m, `c${i}`, { ...swim, kind: "fusilier", count: 11 });
    else if (i === 1) school(g, m, `c${i}`, { ...swim, kind: "sardine", count: 60 });
    else if (i === 3 || i === 9) school(g, m, `c${i}`, { ...swim, kind: "grouper", count: 1 });
    else if (i === 2) reef(g, m, card.bottom - 6, side, size, 11, { home: true });
    else if (i === 5) reef(g, m, card.bottom, side, size, 23, { tall: 60 * size });
    else if (i === 6) swimBy(g, m, pose.x, pose.y, cols * 0.09, size);
    else if (i === 8) reef(g, m, card.bottom - 4, side, size, 31, { octopus: true });
  }
};

/** The turtle, idling back and forth around a point. */
function swimBy(g: Grid, m: Moment, x: number, y: number, span: number, size: number) {
  if (!onGrid(g, y, 40)) return;
  const w = (Math.PI * 2) / 70; // one unhurried lap
  const px = x + span * Math.sin(w * m.t), py = y + 4 * Math.sin(w * 2 * m.t);
  // Face the way it is going; it eases round rather than flipping.
  const c = Math.cos(w * m.t);
  const heading = Math.PI * (1 - step(-0.25, 0.25, c)) + 0.1 * Math.sin(m.t * 0.23);
  turtle(g, { x: px, y: py, size, t: m.t, lit: 1, heading, poke: m.touch("turtle", px, py, 30 * size, 11 * size) });
}

const openWater: Layer = (g, m) => {
  const { t } = m;
  const { cols, at, narrow, size } = stage(m);
  const gap = at("above-stack"), stack = at("stack");
  if (gap && onGrid(g, mid(gap), 70)) {
    // One slow pass from edge to edge, then back the other way.
    const lap = (t + 9) / 38, dir = Math.floor(lap) % 2 ? -1 : 1, p = lap % 1;
    const reach = 46 * size;
    const x = dir > 0 ? -reach + p * (cols + 2 * reach) : cols + reach - p * (cols + 2 * reach);
    const y = mid(gap) + 12 * (0.5 - p) + 3 * Math.sin(t * 0.3);
    const poke = m.touch("manta", x, y, 26 * size, 30 * size);
    const dip = poke < 5 ? 0.45 * Math.sin((Math.PI * poke) / 5) ** 2 : 0; // it dips a wing back at you
    manta(g, { x, y, size: size * 1.15, t, lit: 1.1 + dip * 0.5, heading: dir * 1.25, bank: 0.12 * Math.sin(t * 0.4) + dip });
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
  // Jellyfish do not hold station: each wanders a long, slow loop and leans the way it is going.
  const jelly = (x: number, y: number, s: number, seed: number, hue: Hue, o: { detail?: boolean; lit?: number; roam?: number } = {}) => {
    const roam = o.roam ?? 12, w = (Math.PI * 2) / (64 + 9 * (seed % 4));
    if (!onGrid(g, y, 60 * s + 16)) return;
    x += roam * Math.sin(w * t + seed * 1.7);
    y += roam * 0.45 * Math.sin(w * 1.4 * t + seed);
    const near = pointer.on ? pointer.ease * bell(Math.hypot(pointer.c - x, (pointer.r - y) * 1.5) / (34 * s)) : 0;
    const wide = (o.detail === false ? 10 : 22) * s;
    const poke = m.touch(`jellyfish:${seed}`, x, y + wide * 0.3, wide, wide * 0.95);
    jellyfish(g, { x, y, size: s, t, seed, lit: o.lit ?? 1, detail: o.detail, hue, disturb: near * 0.5, lean: 0.16 * Math.cos(w * t + seed * 1.7), poke });
  };
  const above = at("above-log"), log = at("log"), deep = at("above-studio"), studio = at("studio"), last = at("above-contact");
  if (above) {
    if (narrow) {
      swimBy(g, m, cols * 0.5, above.top + 26, cols * 0.14, size);
      reef(g, m, above.bottom - 8, 1, size, 31, { octopus: true });
    } else jelly(cols * 0.3, mid(above), size * 0.9, 1, "violet", { detail: false, lit: 0.7, roam: 20 });
  }
  if (log && !narrow) {
    const h = log.bottom - log.top;
    jelly(cols * 0.86, log.top + h * 0.26, size, 2, "mint", { detail: false, lit: 0.75 });
    jelly(cols * 0.72, log.top + h * 0.56, size * 1.3, 3, "rose", { detail: false, lit: 0.85 });
    jelly(cols * 0.87, log.top + h * 0.84, size * 0.8, 4, "amber", { lit: 0.85, roam: 8 });
  }
  if (deep && studio) {
    // The one the whole descent has been leading to.
    if (narrow) jelly(cols * 0.52, deep.top + 24, size * 1.35, 5, "aqua", { roam: 8 });
    else {
      jelly(cols * 0.79, mid(studio) - 22, size * 1.9, 5, "aqua", { lit: 1.1, roam: 7 });
      jelly(cols * 0.52, mid(deep) - 8, size * 0.95, 6, "violet", { lit: 0.9 });
    }
  }
  if (last && onGrid(g, mid(last), 40)) {
    const s = Math.max(0.8, size * 1.1);
    const x = cols * (narrow ? 0.45 : 0.3) + 6 * Math.sin(t * 0.13), y = mid(last) + 4 + 1.5 * Math.sin(t * 0.21);
    angler(g, { x, y, size: s, t, lit: 1, poke: m.touch("lantern", x + 4 * s, y - 3 * s, 26 * s, 13 * s) });
  }
};

const floor: Layer = (g, m) => {
  const { t, world: w } = m;
  const { cols, narrow, size } = stage(m);
  const y = w.rows - m.top - (narrow ? 26 : 24);
  if (!onGrid(g, y, 60)) return;
  seabed(g, { x: 0, y, size: 1, t, lit: 0.9, depth: 40 });
  const on = (k: number, up: number, s: number, seed: number) => ({ x: cols * k, y: y + sandAt(cols * k) + 5 - up * s, size: s, t, lit: 1, seed });
  const box = on(narrow ? 0.68 : 0.82, -1, size * 1.15, 1);
  chest(g, { ...box, poke: m.touch("chest", box.x, box.y - 8 * box.size, 22 * box.size, 11 * box.size) });
  const shell = on(narrow ? 0.24 : 0.6, 4, size * 0.95, 2);
  scallop(g, { ...shell, tilt: 0.2, poke: m.touch("scallop", shell.x, shell.y, 18 * shell.size, 10 * shell.size) });
  if (!narrow) starfish(g, { ...on(0.95, -6, size * 0.6, 4), tilt: 0.4 });
  const crabby = on(0.46, -7, Math.max(0.75, size * 0.85), 3), walk = cols * 0.04;
  crab(g, { ...crabby, walk, poke: m.touch("crab", crabby.x + crabAt(t, walk, crabby.seed), crabby.y - 4, 14, 7) });
};

export const cast: Layer[] = [sunlit, reefside, openWater, twilight, floor];
