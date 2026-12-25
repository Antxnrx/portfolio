// A manta ray seen from above: swept wings that end in points, two head lobes,
// a whip of a tail and the pale shoulder patches. The body is an implicit shape
// in its own frame, so it can point any way it likes across the page.
import { bell, clamp01, DEEP, FLASH, FOAM, hash, mix, pick, put, ramp, SEA, SPACE, step, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";

const SKIN = ramp(".:-~+oxO08@");
const TAU = Math.PI * 2;
const HALF = 40; // half span in columns at size 1
const BEAT = 1 / 0.3; // seconds per wingbeat

/** Wingbeat strength: two full beats, then one held almost still as a glide. */
function effort(t: number) {
  const u = (((t / BEAT) % 3) + 3) % 3;
  return 1 - 0.85 * step(1.75, 2.15, u) * (1 - step(2.75, 3, u));
}

/**
 * (x, y) is the body centre. heading is radians on screen, 0 = nose up and
 * growing clockwise. bank rolls it: positive drops the right wing away.
 */
export function manta(g: Grid, p: Pose & { heading?: number; bank?: number }) {
  const H = HALF * p.size, L = H * 0.62;
  const reachC = H * 1.06, reachR = reachC / 1.5;
  const c0 = Math.max(0, Math.floor(p.x - reachC)), c1 = Math.min(g.cols - 1, Math.ceil(p.x + reachC));
  const r0 = Math.max(0, Math.floor(p.y - reachR)), r1 = Math.min(g.rows - 1, Math.ceil(p.y + reachR));
  if (c0 > c1 || r0 > r1) return;

  const cos = Math.cos(p.heading ?? 0), sin = Math.sin(p.heading ?? 0), bank = p.bank ?? 0;
  const amp = effort(p.t), beat = TAU * 0.3 * p.t;
  const span = H * (0.9 + 0.1 * Math.cos(bank));
  // Thin parts never get narrower than the cells can show, whichever way they run.
  const thin = Math.max(0.62, 0.02 * H) * (0.8 + 0.2 * Math.abs(cos));

  for (let r = r0; r <= r1; r++) {
    const dy = (r - p.y) * 1.5;
    for (let c = c0; c <= c1; c++) {
      const dx = c - p.x;
      const x = dx * cos + dy * sin, y = dy * cos - dx * sin;
      const e = Math.abs(x) / span;
      if (e > 1) continue;
      const side = x < 0 ? -1 : 1;

      // The tips trail the shoulders, so the beat travels outwards.
      const lag = beat - 1.9 * e;
      const z = 0.3 * amp * Math.pow(e, 1.6) * Math.sin(lag) - 0.3 * bank * side * e;
      const Y = (y / H + z) / 0.62;

      const lead = -0.4 + 0.1 * e + 0.62 * e * e;
      const back = Math.max(lead + 0.03, 0.46 - 0.4 * step(0.02, 0.5, e) + 0.62 * Math.pow(e, 2.2));
      const chord = (back - lead) * Math.pow(1 - e * e * e * e, 0.7);

      let v = 0, ink: RGB = SEA, k = 1;
      const w = (Y - lead) / chord;
      if (w >= 0 && w <= 1) {
        v = 0.2 + 0.24 * bell((w - 0.2) / 0.3) * (1 - 0.35 * e) + 0.1 * bell(e / 0.08);
        // The lifting part of the wing catches the light from above.
        v += 0.12 * amp * e * Math.cos(lag);
        const rim = bell(((Y - lead) * L) / 1.3);
        const patch = bell((e - 0.2 + 0.5 * (Y + 0.12)) / 0.07) * bell((Y + 0.12) / 0.1);
        // Soft ribs run along the wing, the way the muscle shows through the skin.
        const rib = step(0.3, 0.6, e) * bell((w - 0.55) / 0.3) * (0.5 + 0.5 * Math.cos(w * 13 + e * 5));
        const hem = bell(((1 - w) * chord * L) / 0.9) * 0.22;
        v += 0.5 * rim + 0.55 * patch + 0.14 * rib + hem + 0.07 * (hash(c, r) - 0.5);
        ink = mix(mix(DEEP, SEA, clamp01(0.3 + 1.1 * v)), FOAM, clamp01(0.85 * rim + 0.75 * patch));
        k = 0.7 + 0.5 * v;
      } else {
        // Head lobes curl in towards each other in front of the mouth.
        const along = (Y + 0.36) / -0.24;
        const lobe = Math.abs(Math.abs(x) - H * (0.135 - 0.045 * along * along));
        if (along > -0.15 && along < 1 && lobe < Math.max(0.8, H * 0.03 * (1.15 - 0.5 * along))) {
          v = 0.62 + 0.25 * along;
          ink = mix(SEA, FOAM, 0.45 + 0.4 * along);
        } else if (Y > 0.3 && Y < 1.5) {
          const q = (Y - 0.3) / 1.2;
          const sway = H * 0.07 * q * q * Math.sin(beat * 0.5 - 2.2 * q);
          if (Math.abs(x - sway) > thin * (1.25 - 0.4 * q)) continue;
          v = 0.42 - 0.28 * q;
          ink = mix(SEA, FLASH, 0.25);
          k = 0.95 - 0.55 * q;
        } else continue;
      }
      g.letters[r * g.cols + c] = SPACE;
      put(g, c, r, pick(SKIN, clamp01(v)), ink, k * p.lit);
    }
  }
}

const mid = (g: Grid, t: number, size = 1) => ({ x: g.cols / 2, y: g.rows / 2, size, t, lit: 1 });

export const lab: Record<string, Painter> = {
  manta: (g, { t }) => manta(g, mid(g, t)),
  mantaGlide: (g, { t }) => manta(g, { ...mid(g, t), heading: 2.2, bank: 0.25 }),
  mantaSizes: (g, { t }) => {
    manta(g, { ...mid(g, t, 0.5), x: g.cols * 0.16, heading: 0.9 });
    manta(g, { ...mid(g, t, 1.6), x: g.cols * 0.62, heading: -0.7 });
  },
};
