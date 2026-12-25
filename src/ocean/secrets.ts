// The hidden layer. Creatures mark where they can be clicked as they are
// drawn; a click wakes the topmost one, and a click on empty water leaves a
// ring of bubbles. Calling into the water often enough brings the whale.
import { FLASH, FOAM, hash, mix, put, type Grid } from "../field/paint.ts";
import { whale } from "./life/whale.ts";
import type { Moment, Pointer, World } from "./world.ts";

const CALLS = 7; // clicks on open water before the whale answers
const PASS = 34; // seconds she takes to cross
const RIPPLE = 2.6; // seconds a ring lasts

interface Spot { name: string; x: number; y: number; rx: number; ry: number }

const inside = (s: Spot, c: number, r: number) => ((c - s.x) / s.rx) ** 2 + ((r - s.y) / s.ry) ** 2 < 1;

export function createSecrets(found: (name: string) => void) {
  let spots: Spot[] = [];
  let top = 0, now = 0, still = false;
  let calls = 0;
  const woken = new Map<string, number>();
  const rings: { c: number; row: number; at: number }[] = [];
  let visit: { at: number; row: number } | null = null;

  // Reduced motion: a click switches a creature to its settled reaction and a
  // second click puts it back, with nothing animated in between.
  const since = (name: string) => {
    const at = woken.get(name);
    return at === undefined ? Infinity : still ? 2 : now - at;
  };

  /** Topmost spot under a cell; names look like "shoal:3", the part before the colon is the secret. */
  const under = (c: number, r: number) => spots.findLast((s) => inside(s, c, r));

  return {
    begin(time: number, topRow: number, isStill: boolean): Moment["touch"] {
      spots = [];
      now = time;
      top = topRow;
      still = isStill;
      return (name, x, y, rx, ry) => {
        spots.push({ name, x, y, rx, ry });
        return since(name);
      };
    },
    over: (p: Pointer) => p.on && under(p.c, p.r) !== undefined,
    tap(c: number, row: number, w: World) {
      const s = under(c, row - top);
      if (s) {
        if (still && woken.has(s.name)) return void woken.delete(s.name);
        woken.set(s.name, now);
        return found(s.name.split(":")[0]);
      }
      if (row < w.waterline + 2) return;
      rings.push({ c, row, at: now });
      if (rings.length > 8) rings.shift();
      if (++calls >= CALLS && !visit) {
        calls = 0;
        visit = { at: now, row: Math.min(row, w.rows - 70) };
        found("whale");
      }
    },
    draw(g: Grid, m: Moment) {
      if (visit) {
        const p = still ? 0.5 : (now - visit.at) / PASS;
        if (p > 1 || (still && now - visit.at > 12)) visit = null;
        else {
          const size = Math.min(1, Math.max(0.42, g.cols / 266));
          const reach = 105 * size;
          whale(g, {
            x: -reach + p * (g.cols + 2 * reach),
            y: visit.row - top - 14 * p + 7,
            size, t: m.t, lit: 0.95, heading: -0.05,
          });
        }
      }
      if (still) return;
      for (const [i, ring] of rings.entries()) {
        const a = now - ring.at;
        if (a > RIPPLE) continue;
        const k = a / RIPPLE, fade = (1 - k) ** 1.5;
        const n = 26;
        for (let j = 0; j < n; j++) {
          const q = (j / n) * Math.PI * 2;
          const rr = 2 + 15 * Math.sqrt(k);
          put(g, ring.c + Math.cos(q) * rr, ring.row - top + (Math.sin(q) * rr) / 1.5, k < 0.4 ? 111 : 46, mix(FLASH, FOAM, 1 - k), fade * 0.8);
        }
        for (let j = 0; j < 5; j++) {
          const h = hash(j, i * 7 + Math.round(ring.c));
          put(g, ring.c + (h - 0.5) * 9 + Math.sin(a * 4 + j), ring.row - top - a * (5 + 7 * h), h > 0.5 ? 111 : 46, FOAM, fade);
        }
      }
    },
  };
}
