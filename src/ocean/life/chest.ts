// A small treasure chest, half settled into the sand. Shut, it gives itself
// away only by a warm line of light breathing along the seam. Clicked, the lid
// eases back on its hinge over gold and pearls, then shuts again by itself.
//
// The chest is a real (if tiny) solid: every sample casts a parallel ray at a
// box and a half-barrel lid. That keeps planks, bands and the turning lid in
// one honest perspective, which hand-placed shapes would lose as it opens.
import { bell, clamp01, EMBER, FLASH, FOAM, hash, mix, noise, pick, put, ramp, R_FOAM, SAND, SPACE, step, STONE, TQ, type Grid, type RGB } from "../../field/paint.ts";
import type { Painter } from "../../field/field.ts";
import type { Pose } from "../world.ts";
import { sandAt, seabed } from "./seabed.ts";

const TAU = Math.PI * 2;
const BLACK: RGB = [0, 0, 0];
const SOOT = mix(EMBER, BLACK, 0.45);
const HONEY = mix(EMBER, SAND, 0.45);
const GOLD = mix(SAND, FOAM, 0.25);
const PEARL = mix(FOAM, TQ, 0.12);
const HAZE = ramp(" ..:;+");

// Natural size in cell widths. x runs along the front, y up, z away from us.
const A = 15.5; // half width
const H = 10.5; // height of the box
const D = 7; // half depth
const DOME = 8; // height of the lid
const YAW = 0.52, PITCH = 0.3;
const OPEN = 1.8; // radians the lid swings back
const SX = 2, SY = 2; // samples per cell

// Camera: rays run along F, the picture plane is spanned by R and U.
const F = [Math.sin(YAW) * Math.cos(PITCH), -Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)];
const R = [Math.cos(YAW), 0, -Math.sin(YAW)];
const U = [Math.sin(YAW) * Math.sin(PITCH), Math.cos(PITCH), Math.cos(YAW) * Math.sin(PITCH)];
/** Light from above, in front and a little to the left. */
const lightOn = (nx: number, ny: number, nz: number) => clamp01(-0.2 * nx + 0.74 * ny - 0.64 * nz);

/** 0 shut, 1 wide open. */
const opening = (poke: number) => (poke < 0 ? 0 : step(-0.05, 1.2, poke) * (1 - step(8, 10, poke)));

/** Where the sand meets the wood, in picture-plane height. Banked on the right. */
const sandLine = (sx: number) => -3.3 + 5.2 * bell((sx - 17) / 5.5) + 1.4 * bell((sx + 17) / 5) + 0.5 * Math.sin(sx * 0.55);

const PEARLS = [[-6.5, 1.5, -2.6], [4.2, 2.4, -1.4], [8.4, 1.2, -3.4]] as const; // x, height over the rim, z
const heap = (x: number, z: number) => H - 1.6 + 4 * bell(x / 10) * bell((z - 1) / 6) + 0.7 * Math.sin(x * 1.1 + z);

// Ink of the last sample shaded, kept out here as a second return value.
let ink: RGB = EMBER;

export function chest(g: Grid, p: Pose & { tilt?: number }) {
  const s = p.size, poke = p.poke ?? Infinity, open = opening(poke);
  const reach = 22 * s, up = ((26 + 38 * open) * s) / 1.5, down = 5 * s;
  const c0 = Math.max(0, Math.floor(p.x - reach)), c1 = Math.min(g.cols - 1, Math.ceil(p.x + reach));
  const r0 = Math.max(0, Math.floor(p.y - up)), r1 = Math.min(g.rows - 1, Math.ceil(p.y + down));
  if (c0 > c1 || r0 > r1) return;

  const breath = 0.5 - 0.5 * Math.cos((p.t / 6 + hash(p.seed ?? 0, 5)) * TAU);
  // The seam brightens at once, so a click is answered before the lid has visibly moved.
  const glow = Math.max(0.35 + 0.6 * breath, poke < 0 ? 0 : step(0, 0.25, poke) * (1 - step(9.6, 11, poke)));
  const swing = open * OPEN, cs = Math.cos(swing), sn = -Math.sin(swing);
  const tilt = p.tilt ?? 0, ct = Math.cos(tilt), st = Math.sin(tilt);
  // Fine lines never get thinner than a cell can show.
  const gapW = Math.max(0.5, 0.42 / s), bandW = Math.max(1.15, 1 / s);

  /** Wood, iron and studs. e counts planks, n is how squarely the face meets the light. */
  const timber = (x: number, along: number, e: number, plank: number, n: number, edge: boolean): number => {
    const ax = Math.abs(x);
    if (edge || Math.abs(ax - 9.2) < bandW) {
      const f = along / 3.4 - Math.floor(along / 3.4) - 0.5;
      const stud = !edge && Math.abs(f) * 3.4 < 0.75 && Math.abs(ax - 9.2) < 0.75;
      ink = stud ? FOAM : mix(STONE, FOAM, 0.12 + 0.55 * n);
      return stud ? 0.92 : 0.24 + 0.36 * n;
    }
    const k = e - Math.floor(e);
    if (Math.min(k, 1 - k) * plank < gapW) return (ink = SOOT), 0.08 + 0.08 * n;
    const grain = noise(x * 0.28 + 9 * Math.floor(e), e * 2.6);
    ink = mix(EMBER, SAND, n * (0.15 + 0.6 * grain));
    return 0.19 + 0.42 * n + 0.1 * (grain - 0.5);
  };

  const shade = (sx: number, sy: number): number => {
    const ox = R[0] * sx + U[0] * sy - 60 * F[0], oy = U[1] * sy - 60 * F[1], oz = R[2] * sx + U[2] * sy - 60 * F[2];
    let near = Infinity, v = -1, tone: RGB = EMBER;

    // The box: three faces can be seen, front, left end and top.
    let k = (-D - oz) / F[2], x = ox + k * F[0], y = oy + k * F[1], z = 0;
    if (Math.abs(x) <= A && y >= -4 && y <= H) {
      near = k;
      if (Math.abs(x) < 2.9 && y > H - 5.2) {
        const hole = Math.hypot(x / 0.95, (y - H + 2.6) / 1.25) < 1;
        v = hole ? 0.05 : Math.abs(x) > 2.1 || y < H - 4.3 ? 0.62 : 0.8;
        tone = hole ? SOOT : GOLD;
      } else if (y > H - 1.1) {
        // Light leaks out along the rim.
        tone = mix(EMBER, GOLD, glow);
        v = 0.22 + 0.7 * glow;
      } else {
        v = timber(x, y, y / 5.3 + 0.02, 5.3, 0.6 - 0.45 * step(H - 4.5, H - 1.2, y), A - Math.abs(x) < 1.1); // shaded under the lid
        tone = ink;
      }
    } else {
      k = (-A - ox) / F[0], y = oy + k * F[1], z = oz + k * F[2];
      if (Math.abs(z) <= D && y >= -4 && y <= H) {
        near = k;
        v = y > H - 1.1 ? 0.12 + 0.45 * glow : timber(0, y, y / 5.3 + 0.02, 5.3, 0.24, D - Math.abs(z) < 1.1);
        tone = y > H - 1.1 ? mix(EMBER, SAND, glow) : ink;
      } else if (open > 0) {
        k = (H - oy) / F[1], x = ox + k * F[0], z = oz + k * F[2];
        if (Math.abs(x) <= A && Math.abs(z) <= D) {
          near = k;
          const rim = A - Math.abs(x) < 0.9 || D - Math.abs(z) < 0.9;
          v = rim ? 0.5 : 0.1;
          tone = rim ? HONEY : SOOT;
        }
      }
    }

    // Treasure heaps up past the rim, so it may stand in front of the opening.
    if (open > 0.02) {
      for (let q = (H + 4 - oy) / F[1], n = 0; n < 16; n++, q += 1.1) {
        x = ox + q * F[0], y = oy + q * F[1], z = oz + q * F[2];
        if (Math.abs(x) > A - 1 || Math.abs(z) > D - 1 || y > heap(x, z)) continue;
        if (q > near + 7) break; // behind the front wall
        // Coins are laid out on the picture, where they stay round.
        const row = Math.floor(sy / 1.9), cx = sx / 2.9 + 0.5 * (row & 1), col = Math.floor(cx);
        const d = Math.hypot((cx - col - 0.5) * 2, (sy / 1.9 - row - 0.5) * 1.5);
        const h = hash(col, row + 31);
        const wink = Math.pow(0.5 + 0.5 * Math.sin(p.t * (0.7 + 0.6 * h) + h * 40), 10);
        near = Math.min(near, q) - 0.01;
        tone = mix(mix(EMBER, SAND, 0.55 + 0.45 * h), FOAM, wink * 0.9);
        v = open * (d < 0.85 ? 0.5 + 0.25 * h + 0.3 * wink : 0.2);
        break;
      }
      for (const [bx, by, bz] of PEARLS) {
        const dx = ox - bx, dy = oy - (H + by), dz = oz - bz, b = dx * F[0] + dy * F[1] + dz * F[2];
        const q = b * b - (dx * dx + dy * dy + dz * dz - 3.4);
        if (q < 0) continue;
        const hit = -b - Math.sqrt(q);
        if (hit > near + 2) continue;
        near = Math.min(near, hit);
        const n = lightOn((dx + hit * F[0]) / 1.84, (dy + hit * F[1]) / 1.84, (dz + hit * F[2]) / 1.84);
        tone = PEARL;
        v = open * (0.42 + 0.58 * n);
      }
    }

    // The lid, met in its own frame: swung back about the hinge at the top rear edge.
    const wy = oy - H, wz = oz - D;
    const ly = wy * cs - wz * sn, lz = wy * sn + wz * cs + D;
    const fy = F[1] * cs - F[2] * sn, fz = F[1] * sn + F[2] * cs;
    const qa = (fy / DOME) ** 2 + (fz / D) ** 2, qb = (ly * fy) / DOME ** 2 + (lz * fz) / D ** 2;
    const disc = qb * qb - qa * ((ly / DOME) ** 2 + (lz / D) ** 2 - 1);
    if (disc >= 0) {
      const root = Math.sqrt(disc);
      for (let i = 0; i < 4; i++) {
        const cap = i > 1;
        k = cap ? ((i === 2 ? -A : A) - ox) / F[0] : (-qb + (i ? root : -root)) / qa;
        x = ox + k * F[0], y = ly + k * fy, z = lz + k * fz;
        if (k >= near || y < 0 || (cap ? (y / DOME) ** 2 + (z / D) ** 2 > 1 : Math.abs(x) > A)) continue;
        near = k;
        const ny = y / DOME ** 2, nz = z / D ** 2, m = Math.hypot(ny, nz) || 1;
        if (cap ? i === 3 : ny * fy + nz * fz > 0) {
          // Lining, warmed from below by the gold.
          const warmth = open * (0.35 + 0.65 * bell(x / 11)) * (0.5 + 0.5 * clamp01(z / D + 0.6));
          const e = (Math.atan2(y, -z) / Math.PI) * 6, f = e - Math.floor(e);
          const lip = y < 0.9 || A - Math.abs(x) < 0.8 || z < 1.6 - D;
          v = lip ? 0.5 : 0.08 + (Math.min(f, 1 - f) < 0.12 ? 0.14 : 0.34) * warmth;
          tone = lip ? mix(STONE, SAND, 0.5) : mix(SOOT, HONEY, warmth);
          continue;
        }
        if (cap) {
          // The iron arch around the end is what says "rounded lid" at a glance.
          const arch = Math.hypot(y / DOME, z / D) > 0.84;
          v = timber(0, y, y / 4.4, 4.4, 0.2, arch || y < 0.9);
          if (arch) (v = 0.62), (ink = mix(STONE, FOAM, 0.6));
        } else {
          const ang = Math.atan2(y / DOME, -z / D); // 0 at the front lip, pi at the hinge
          const n = lightOn(0, (ny * cs + nz * sn) / m, (nz * cs - ny * sn) / m);
          // The hasp hangs over the lip and meets the lock plate.
          if (Math.abs(x) < 1.9 && ang < 0.62) (ink = GOLD), (v = 0.78);
          else v = timber(x, ang * 7, (ang / Math.PI) * 5, 4.4, n, A - Math.abs(x) < 1.1 || y < 0.8);
        }
        tone = ink;
      }
    }
    ink = tone;
    return v;
  };

  // Light spilling up, drawn first so the chest stands in front of it.
  if (open > 0) {
    const ty = p.y - ((H * 0.92 + 4) * s) / 1.5;
    for (let r = r0; r <= Math.min(r1, ty); r++) {
      const h = ((ty - r) * 1.5) / (46 * s);
      if (h >= 1) continue;
      for (let c = c0; c <= c1; c++) {
        const i = r * g.cols + c;
        if (g.letters[i] !== SPACE && g.letters[i] !== 46) continue;
        const k = open * (1 - h) ** 1.4 * bell((c - p.x) / s / (11 + 9 * h)) * (0.6 + 0.7 * noise(c * 0.14, r * 0.2 + p.t * 0.35));
        if (k > 0.09 && hash(c, r) < 0.15 + k) put(g, c, r, pick(HAZE, 0.2 + 0.7 * k), mix(EMBER, GOLD, k + 0.3), p.lit * (0.25 + 0.6 * k));
      }
    }
  }

  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      let n = 0, sum = 0, w = 0, cr = 0, cg = 0, cb = 0;
      const mx = (c - p.x) / s, my = ((p.y - r) * 1.5) / s;
      if (my > 25 + 12 * open) continue;
      for (let j = 0; j < SY; j++)
        for (let i = 0; i < SX; i++) {
          const sx = mx + ((i + 0.5) / SX - 0.5) / s, sy = my - (((j + 0.5) / SY - 0.5) * 1.5) / s;
          const bank = sandLine(sx);
          let v: number;
          if (sy < bank) {
            // Only a thin lens of sand is ours; the seabed carries on below.
            if (sy < -4.6 + 0.012 * sx * sx || Math.abs(sx) > 21) continue;
            v = 0.24 + 0.3 * step(-1.6, 0, sy - bank) + 0.14 * (hash(c, r) - 0.5);
            ink = mix(EMBER, SAND, 0.35 + v);
          } else v = shade(sx * ct - sy * st, sy * ct + sx * st);
          if (v < 0) continue;
          const q = v + 0.02;
          n++, (sum += v), (w += q);
          cr += ink[0] * q, cg += ink[1] * q, cb += ink[2] * q;
        }
      if (n * 2 < SX * SY) continue;
      const v = sum / n, k = (p.lit * (0.42 + 0.68 * v)) / w, i = r * g.cols + c;
      // Never blank, so whatever swims behind stays behind.
      g.letters[i] = pick(R_FOAM, Math.max(0.1, v));
      g.rgb[i * 3] = Math.min(255, cr * k);
      g.rgb[i * 3 + 1] = Math.min(255, cg * k);
      g.rgb[i * 3 + 2] = Math.min(255, cb * k);
    }

  // A few flecks of gold light and bubbles let go and drift up.
  if (poke < 11)
    for (let i = 0; i < 13; i++) {
      const age = poke - 0.45 - i * 0.42, life = 3.6 + 1.4 * hash(i, 3);
      if (age <= 0 || age >= life) continue;
      const q = age / life, coin = i % 2 === 0;
      const x = p.x + s * (18 * (hash(i, 11) - 0.5) + (1 + 2 * q) * Math.sin(age * 1.5 + i * 2));
      const y = p.y - (s * (H + 5 + (coin ? 22 : 30) * q)) / 1.5;
      const fade = step(0, 0.12, q) * (1 - step(0.6, 1, q)) * p.lit;
      if (coin) put(g, Math.round(x), Math.round(y), q < 0.55 ? 111 : 42, mix(SAND, FOAM, 0.3 + 0.3 * Math.sin(age * 2 + i)), fade);
      else put(g, Math.round(x), Math.round(y), hash(i, 8) < 0.5 ? 79 : 111, mix(FLASH, FOAM, 0.4), 0.8 * fade);
    }
}

const show = (size: number, poked: boolean): Painter => (g, { t }) =>
  chest(g, { x: g.cols / 2, y: g.rows * 0.65, size, t, lit: 1, poke: poked ? t % 12 : undefined });

export const lab: Record<string, Painter> = {
  chest: show(1, false),
  chestPoke: show(1, true),
  chestOnSand: (g, { t }) => {
    const y = g.rows - 34, x = g.cols * 0.5;
    seabed(g, { x: 0, y, size: 1, t, lit: 0.8, depth: 34 });
    chest(g, { x, y: y + sandAt(Math.round(x)) + 9, size: 1.2, t, lit: 1, poke: t % 12 < 3 ? undefined : (t % 12) - 3 });
  },
  chestSizes: (g, { t }) => {
    [0.7, 1, 1.5].forEach((size, i) => {
      const x = g.cols * [0.14, 0.42, 0.78][i];
      chest(g, { x, y: g.rows * 0.36, size, t, lit: 1, seed: i });
      chest(g, { x, y: g.rows * 0.88, size, t, lit: 1, seed: i, poke: t % 12 });
    });
  },
};
