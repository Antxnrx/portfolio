// The stack as four currents: each band flows at its own speed and meanders,
// drawn as dashes with chevron heads, labelled in-grid at the left edge.
import { bell, FOAM, hash, mix, noise, pick, put, ramp, SAND, SEA, STONE, text, TQ, type RGB } from "../field/paint.ts";
import type { Painter } from "../field/field.ts";

const FLOW = ramp(" .-~=");
const INKS: RGB[] = [TQ, FOAM, SAND, SEA];

/**
 * labels: one per band. cargo: the tools in each band, which ride the
 * current as words, so the scene reads as the stack and not only as motion.
 */
export const currents =
  (labels: string[], cargo: string[][] = []): Painter =>
  (g, { t }) => {
    const { cols, rows } = g;
    const n = labels.length;
    const lane = rows / n;
    const pad = Math.max(...labels.map((l) => l.length)) + 4; // keep the labels' column clear

    // Marine snow drifting slowly across everything.
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++)
        if (hash(Math.floor(c + t * 1.5), r * 7) > 0.988) put(g, c, r, 46, STONE, 0.7);

    for (let b = 0; b < n; b++) {
      const speed = 4 + 3.2 * hash(b, 1);
      const period = 9 + Math.round(6 * hash(b, 2));
      const ink = INKS[b % INKS.length];
      for (let c = pad; c < cols; c++) {
        const centre = lane * (b + 0.5) + 0.9 * Math.sin(c * 0.05 + t * 0.45 + b * 1.7) + 0.6 * (noise(c * 0.04, b * 9 + t * 0.2) - 0.5) * 2;
        const width = 0.85 + 0.35 * Math.sin(c * 0.031 + b);
        for (let r = Math.floor(centre - 2.5); r <= Math.ceil(centre + 2.5); r++) {
          const d = (r - centre) / width;
          const core = bell(d);
          if (core < 0.08) continue;
          // Dashes travel right; each row in the band is offset so it shimmers.
          const ph = (c - speed * t + hash(b, r) * period) / period;
          const f = ph - Math.floor(ph);
          const on = f < 0.6;
          const fade = Math.min(1, (c - pad) / 10); // ease in from the label column
          if (on && core > 0.6 && f > 0.52) put(g, c, r, 62, ink, 1.1 * fade); // '>' head
          else if (on) put(g, c, r, pick(FLOW, core * (0.5 + f)), ink, (0.25 + 0.8 * core * f) * fade);
          else if (core > 0.5 && hash(c, r) > 0.8) put(g, c, r, 46, ink, 0.3 * fade);
        }
      }
      // Words riding the flow, spaced evenly and wrapping round.
      const words = cargo[b] ?? [];
      const span = cols - pad;
      if (words.length && span > 20) {
        const gap = Math.max(span / words.length, 14);
        const loop = gap * words.length;
        words.forEach((w, i) => {
          const x = pad + ((i * gap + t * speed * 0.55) % loop);
          if (x + w.length >= cols) return;
          const y = Math.round(lane * (b + 0.5) + 0.9 * Math.sin(x * 0.05 + t * 0.45 + b * 1.7));
          const edge = Math.min(1, (x - pad) / 6, (cols - x - w.length) / 6);
          text(g, x, y, w, mix(ink, FOAM, 0.55), 1.15 * edge);
        });
      }
      const lr = Math.round(lane * (b + 0.5));
      text(g, 0, lr, labels[b], ink, 1);
      text(g, labels[b].length + 1, lr, ">", ink, 0.5 + 0.5 * Math.sin(t * 2 + b));
    }
  };
