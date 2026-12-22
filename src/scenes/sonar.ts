// A sonar sweep that charts the work. Every project is a contact on the
// scope; contacts you have scrolled past stay lit and labelled, the one you
// are reading glows sand, and the rest are faint returns not yet identified.
import { DEEP, FLASH, FOAM, hash, mix, pick, put, ramp, SAND, STONE, text, TQ } from "../field/paint.ts";
import type { Painter } from "../field/field.ts";

const TAU = Math.PI * 2;
const TRAIL = ramp(" .:+");
const pmod = (a: number, n: number) => ((a % n) + n) % n;

export const sonar =
  (names: string[], active: () => number): Painter =>
  (g, { t }) => {
    const { cols, rows } = g;
    const cx = (cols - 1) / 2, cy = (rows - 1) / 2;
    // Cells are 1.5x taller than wide: measure in widths so the scope is round.
    const R = Math.min(cx - 1, cy * 1.5 - 1.5);
    const sweep = pmod(t * 0.9, TAU);
    const now = active();

    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = c - cx, y = (r - cy) * 1.5;
        const d = Math.hypot(x, y);
        if (d > R + 0.6) continue;
        // Rings and crosshair.
        const ring = Math.min(Math.abs(d - R / 3), Math.abs(d - (2 * R) / 3), Math.abs(d - R));
        if (ring < 0.5) put(g, c, r, d > R - 0.6 ? 58 : 46, STONE, d > R - 0.6 ? 0.9 : 0.6);
        else if (Math.abs(x) < 0.5 || Math.abs(y) < 0.75) put(g, c, r, 46, STONE, 0.45);
        // The sweep and its afterglow.
        const behind = pmod(sweep - Math.atan2(y, x), TAU);
        const k = Math.exp(-behind * 2.4) * (0.55 + 0.45 * (d / R));
        if (behind < 0.07 && d < R) put(g, c, r, 43, mix(TQ, FOAM, 0.5), 1.1);
        else if (k > 0.08 && hash(c, r) < 0.25 + k) put(g, c, r, pick(TRAIL, k * 1.2), mix(DEEP, TQ, k), 0.4 + 0.9 * k);
      }

    // Contacts: golden-angle spiral so they spread evenly over the scope.
    const label: [number, number, string, number, number][] = [];
    names.forEach((name, i) => {
      const a = i * 2.39996 + 0.6;
      const rad = R * (0.22 + 0.7 * ((i + 0.5) / names.length));
      const bc = Math.round(cx + Math.cos(a) * rad), br = Math.round(cy + (Math.sin(a) * rad) / 1.5);
      const ping = Math.exp(-pmod(sweep - a, TAU) * 0.9); // refreshed as the sweep passes
      if (i > now) {
        // Unknown return: only shows when the sweep touches it.
        if (ping > 0.25) put(g, bc, br, 46, TQ, ping);
        return;
      }
      const here = i === now;
      const ink = here ? SAND : TQ;
      put(g, bc, br, here ? 64 : 111, ink, here ? 1.2 : 0.55 + 0.6 * ping);
      if (here) {
        // A ring that pulses out from the current contact.
        const pr = 1 + ((t * 2.2) % 3);
        for (let s = 0; s < 16; s++) {
          const q = (s / 16) * TAU;
          put(g, bc + Math.round(Math.cos(q) * pr), br + Math.round((Math.sin(q) * pr) / 1.5), 46, SAND, 1 - pr / 4);
        }
      }
      label.push([bc, br, name, here ? 1 : 0, ping]);
    });
    // Labels last so the sweep never paints over them.
    for (const [bc, br, name, here, ping] of label) {
      const want = bc < cx ? bc - name.length - 1 : bc + 2; // label on the outward side
      const at = Math.max(0, Math.min(cols - name.length, want));
      text(g, at, br, name, here ? SAND : FOAM, here ? 1.1 : 0.45 + 0.35 * ping);
    }

    const shown = Math.min(names.length, now + 1);
    text(g, 0, 0, "sonar // charted", STONE, 1.2);
    text(g, 0, rows - 1, `contacts ${String(shown).padStart(2, "0")}/${names.length}`, FLASH, 0.8);
    const bearing = String(Math.round((sweep * 360) / TAU)).padStart(3, "0");
    text(g, cols - 8, rows - 1, `brg ${bearing}`, STONE, 1.2);
  };
