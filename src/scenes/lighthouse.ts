// A lighthouse on a rock, its beam sweeping the water: stars, a turning lamp,
// a glint column on the sea under it and surf breaking on the rock.
import {
  bell, DEEP, EMBER, FLASH, FOAM, hash, mix, noise, pick, put, ramp, R_FOAM, R_MARKS,
  SAND, SEA, STONE, step, text, TQ,
} from "../field/paint.ts";
import type { Painter } from "../field/field.ts";

const BEAM = ramp(" .-:=");
const ROCK = ramp("%#&@");
const STARS = ramp(".+*");

export const lighthouse: Painter = (g, { t }) => {
  const { cols, rows } = g;
  const hz = Math.round(rows * 0.68); // sea level
  const lx = Math.round(cols * 0.66); // tower centre column
  const towerH = Math.max(8, Math.round(rows * 0.4));
  const lamp = hz - 2 - towerH; // lantern row
  const ang = t * 0.85;
  const side = Math.cos(ang); // +: beam points right, -: left
  const facing = Math.max(0, Math.sin(ang)); // 1 when the lamp looks at us
  const flare = step(0.82, 1, facing);

  // Sky: sparse stars that twinkle.
  for (let r = 0; r < hz; r++)
    for (let c = 0; c < cols; c++) {
      const h = hash(c, r);
      if (h < 0.982) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * (1 + 2 * hash(r, c)) + h * 60);
      put(g, c, r, pick(STARS, tw * hash(c + 7, r)), FOAM, 0.15 + 0.45 * tw);
    }

  // Sea: long, low swell with marks fading toward the horizon.
  for (let r = hz; r < rows; r++) {
    const near = (r - hz) / Math.max(1, rows - hz); // 0 at the horizon
    for (let c = 0; c < cols; c++) {
      const s = noise(c * 0.09 - t * 0.35, r * 0.8 + t * 0.15) + 0.35 * Math.sin(c * 0.21 + r * 1.3 - t * 1.4);
      const k = (0.12 + 0.55 * near) * (0.5 + 0.7 * s);
      if (k > 0.2 && hash(c, r * 3 + 1) < 0.45 + 0.5 * near)
        put(g, c, r, pick(R_MARKS, 0.05 + 0.8 * k), mix(DEEP, SEA, 0.3 + 0.6 * s), 0.3 + 0.6 * k);
      // The lamp's reflection: a wobbling column of sand glints under the tower.
      const wob = c - lx - 1.6 * Math.sin(r * 0.9 - t * 2.3) * near;
      const glint = bell(wob / (0.8 + 2.6 * near)) * (0.3 + 0.7 * Math.max(flare, Math.abs(side) * 0.4));
      if (glint > 0.25 && hash(c, r + ((t * 6) | 0)) < 0.25 + 0.5 * glint)
        put(g, c, r, pick(BEAM, 0.2 + 0.8 * glint), SAND, 0.3 + 0.6 * glint);
    }
  }

  // The beam: a cone out of the lantern, longest when side-on, dipping to the water.
  const reach = cols * 0.95 * Math.abs(side);
  for (let r = 0; r < hz; r++)
    for (let c = 0; c < cols; c++) {
      const dx = c - lx;
      if (dx * side <= 1) continue;
      const along = Math.abs(dx);
      if (along > reach) continue;
      const dy = (r - lamp) * 1.5 - along * 0.07;
      const half = 0.9 + along * 0.11;
      const across = Math.abs(dy) / half;
      if (across > 1) continue;
      const k = (1 - across * across) * (1 - along / (reach + 1)) * (0.4 + 0.6 * Math.abs(side));
      if (k < 0.08) continue;
      put(g, c, r, pick(BEAM, 0.15 + k * 1.1), mix(SAND, FOAM, 0.4 * k), 0.35 + 0.9 * k);
    }

  // Rock: a low mound the tower stands on.
  const rockW = Math.max(6, Math.round(cols * 0.12));
  for (let r = hz - 3; r < Math.min(rows, hz + 2); r++)
    for (let c = lx - rockW - 2; c <= lx + rockW + 2; c++) {
      const e = ((c - lx) / rockW) ** 2 + ((r - hz + 0.3) / 2.6) ** 2;
      if (e < 1) put(g, c, r, pick(ROCK, hash(c, r)), STONE, 0.7 + 0.5 * noise(c * 0.5, r));
    }

  // Surf breaking on either side of the rock, a beat apart.
  for (const dir of [-1, 1]) {
    const beat = 0.5 + 0.5 * Math.sin(t * 1.3 + (dir > 0 ? 0 : 2.2));
    const base = lx + dir * (rockW + 1);
    for (let i = 0; i < 6; i++) {
      const c = base + dir * i, k = beat * (1 - i / 6);
      if (k < 0.12) continue;
      put(g, c, hz, pick(R_FOAM, 0.3 + 0.7 * k), mix(TQ, FOAM, k), 0.6 + 0.6 * k);
      const up = Math.round(k * 3 * hash(c, (t * 5) | 0));
      for (let y = 1; y <= up; y++) put(g, c + dir * (hash(c, y) > 0.5 ? 1 : 0), hz - y, 46, FLASH, 0.5 * k);
    }
  }

  // Tower: tapered, striped sand and foam, with two small windows.
  for (let r = lamp + 2; r < hz - 2; r++) {
    const f = (r - lamp - 2) / Math.max(1, hz - 4 - lamp);
    const hw = Math.round(1.4 + 2.2 * f);
    const stripe = Math.floor((r - lamp) / 3) % 2 === 0;
    for (let c = lx - hw; c <= lx + hw; c++) {
      if (c === lx - hw) put(g, c, r, 47, FOAM, 0.85); // '/'
      else if (c === lx + hw) put(g, c, r, 92, FOAM, 0.85); // '\'
      else if (stripe) put(g, c, r, 61, EMBER, 1.1); // '='
      else put(g, c, r, 58, FOAM, 0.55); // ':'
    }
  }
  const win = Math.round(lamp + 2 + towerH * 0.35);
  text(g, lx, win, "#", SAND, 0.6 + 0.4 * flare);
  text(g, lx, win + 4, "#", SAND, 0.5);

  // Lantern and roof; the lamp flares when it turns to face us.
  text(g, lx - 1, lamp - 2, "/^\\", FOAM, 0.9);
  text(g, lx - 2, lamp - 1, "[___]", FOAM, 0.8);
  text(g, lx - 2, lamp, "|", FOAM, 0.8);
  text(g, lx + 2, lamp, "|", FOAM, 0.8);
  text(g, lx - 1, lamp, flare > 0.5 ? "@@@" : side > 0 ? " O@" : "@O ", mix(SAND, FOAM, flare), 1 + flare);
  text(g, lx - 2, lamp + 1, "=====", EMBER, 1);
  if (flare > 0.05)
    for (let r = lamp - 4; r <= lamp + 3; r++)
      for (let c = lx - 9; c <= lx + 9; c++) {
        const d = Math.hypot((c - lx) / 1.6, r - lamp);
        if (d > 1.8 && d < 4.5 && hash(c, r + ((t * 9) | 0)) < 0.35 * flare) put(g, c, r, 46, SAND, flare * (1 - d / 5));
      }

  // A whisper of tq on the horizon line.
  for (let c = 0; c < cols; c++) if (Math.abs(c - lx) > rockW + 7 && hash(c, 991) > 0.6) put(g, c, hz - 1, 95, TQ, 0.12);
};
