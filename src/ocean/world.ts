// The ocean behind the page is one tall world measured in glyph cells: row 0
// is the top of the document and it scrolls 1:1 with it. The page tells the
// world where its sections are, so creatures are placed by content, not pixels.
import type { Grid } from "../field/paint.ts";

/** A box in world cells. */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface World {
  cols: number;
  rows: number; // whole document
  viewRows: number; // one screen
  waterline: number; // world row where the sea is entered
  anchors: Record<string, Box>; // [data-anchor] elements by name
  quiet: Box[]; // text the water must stay calm behind
}

/** One rendered moment. The grid covers world rows top .. top + g.rows. */
export interface Moment {
  t: number; // seconds
  top: number; // world row of grid row 0
  world: World;
  pointer: Pointer;
  /**
   * Make a spot clickable for this frame: an ellipse at (x, y) in grid cells,
   * rx cells wide and ry rows tall each way. Returns the seconds since it was
   * last clicked, Infinity if never. Later spots sit on top of earlier ones.
   */
  touch: (name: string, x: number, y: number, rx: number, ry: number) => number;
}

/** The mouse in grid cells. ease ramps 0..1 as it arrives and leaves. */
export interface Pointer {
  c: number;
  r: number;
  on: boolean;
  ease: number;
}

export type Layer = (g: Grid, m: Moment) => void;

/**
 * Where and how to draw one creature. x and y are grid cells (fractions
 * allowed, may be off-grid). Cells are 1.5x taller than wide, so shapes
 * measure vertical distance as (row - y) * 1.5.
 */
export interface Pose {
  x: number;
  y: number;
  size: number; // 1 = the creature's natural size
  t: number;
  lit: number; // overall brightness, 1 = normal
  seed?: number;
  poke?: number; // seconds since the visitor last clicked it; missing or Infinity = not clicked
}

/** 0 at the surface, 1 on the seabed. */
export const depthAt = (w: World, row: number) =>
  Math.min(1, Math.max(0, (row - w.waterline) / Math.max(1, w.rows - w.waterline)));

/** Is any of the span top-reach .. top+reach on the grid? Skip drawing if not. */
export const onGrid = (g: Grid, y: number, reach: number) => y + reach >= 0 && y - reach < g.rows;
