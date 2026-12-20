// Page behaviour around the scene: ascii frames, decoding headings, reveals,
// the log line, the active nav item and the scroll meter. Everything here
// enhances real HTML; with JS off the page is complete, just still.
import { BANNER_STACKED, BANNER_WIDE } from "./content/banner.ts";

// The foam ramp from waves.py: text decodes through the same glyphs the surf is drawn with.
const FOAM = ".:~+oxO08@";

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function fillBanners() {
  for (const pre of document.querySelectorAll<HTMLElement>("[data-banner]")) {
    pre.textContent = pre.dataset.banner === "stacked" ? BANNER_STACKED : BANNER_WIDE;
  }
}

/** Draw a + - | frame around each [data-frame] element, as text. */
export function drawFrames() {
  const dashes = "-".repeat(400);
  const pipes = "|\n".repeat(200);
  for (const el of document.querySelectorAll<HTMLElement>("[data-frame]")) {
    const f = document.createElement("span");
    f.className = "frame";
    f.setAttribute("aria-hidden", "true");
    f.innerHTML =
      `<span class="t">${dashes}</span><span class="b">${dashes}</span>` +
      `<span class="l">${pipes}</span><span class="r">${pipes}</span>` +
      `<span class="c c1">+</span><span class="c c2">+</span><span class="c c3">+</span><span class="c c4">+</span>`;
    el.prepend(f);
    el.classList.add("is-framed");
  }
}

/**
 * Headings resolve out of surf: each character starts as foam and settles
 * left to right. Screen readers get the real text from the start.
 */
function decode(el: HTMLElement) {
  const text = el.dataset.text!;
  const shown = el.querySelector<HTMLElement>(".decode")!;
  const start = performance.now();
  const perChar = 28, settle = 260;
  const frame = (now: number) => {
    const t = now - start;
    let out = "";
    let done = true;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const at = i * perChar + settle;
      if (ch === " " || t >= at) out += ch;
      else {
        done = false;
        out += t < i * perChar ? " " : FOAM[(Math.random() * FOAM.length) | 0];
      }
    }
    shown.textContent = out;
    if (!done) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export function setupDecoding() {
  const els = [...document.querySelectorAll<HTMLElement>("[data-decode]")];
  for (const el of els) {
    const text = el.textContent!.trim();
    el.dataset.text = text;
    el.textContent = "";
    const real = document.createElement("span");
    real.className = "sr-only";
    real.textContent = text;
    const shown = document.createElement("span");
    shown.className = "decode";
    shown.setAttribute("aria-hidden", "true");
    shown.textContent = reducedMotion.matches ? text : "";
    el.append(real, shown);
  }
  if (reducedMotion.matches) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        decode(e.target as HTMLElement);
      }
    },
    { rootMargin: "0px 0px -15% 0px" },
  );
  els.forEach((el) => io.observe(el));
}

export function setupReveals() {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        e.target.classList.add("is-in");
      }
    },
    { rootMargin: "0px 0px -10% 0px" },
  );
  document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
}

/** Per-frame scroll work, batched into one rAF read. */
export function setupScrollUI() {
  const log = document.querySelector<HTMLElement>(".log")!;
  const logItems = [...log.querySelectorAll<HTMLElement>("li")];
  const bar = document.querySelector<HTMLElement>(".meter__bar")!;
  const pct = document.querySelector<HTMLElement>(".meter__pct")!;
  const navLinks = [...document.querySelectorAll<HTMLAnchorElement>(".bar__nav a")];
  const sections = navLinks.map((a) => document.querySelector<HTMLElement>(a.hash)!);

  let last = -1;
  const update = () => {
    const y = scrollY, vh = innerHeight;
    if (y !== last) {
      last = y;
      const max = Math.max(1, document.documentElement.scrollHeight - vh);
      const p = clamp01(y / max);
      const cells = 10, full = Math.round(p * cells);
      bar.textContent = `[${"#".repeat(full)}${"-".repeat(cells - full)}]`;
      pct.textContent = `${String(Math.round(p * 100)).padStart(3, "0")}%`;

      // The log line follows a point 60% down the viewport.
      const mark = vh * 0.6;
      const r = log.getBoundingClientRect();
      log.style.setProperty("--p", clamp01((mark - r.top) / r.height).toFixed(4));
      for (const li of logItems) li.classList.toggle("is-past", li.getBoundingClientRect().top < mark);

      let current = -1;
      sections.forEach((s, i) => {
        if (s.getBoundingClientRect().top < vh * 0.4) current = i;
      });
      navLinks.forEach((a, i) => a.setAttribute("aria-current", String(i === current)));
    }
    requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}

/**
 * Scroll -> scene. Leaving the hero drifts the view out to sea and quietens it
 * so text reads; the final screen brings the shore back up behind the contact.
 */
export function sceneState() {
  const vh = innerHeight, y = scrollY;
  const max = document.documentElement.scrollHeight - vh;
  const ease = (v: number) => 1 - (1 - v) ** 3;
  const leave = ease(clamp01(y / (vh * 0.9)));
  // The return only plays across the final ~70% of a screen, so it lands
  // behind the contact block and never under the studio text above it.
  const back = ease(clamp01((y - (max - vh * 0.7)) / (vh * 0.7)));
  const out = leave * (1 - back);
  const dim = (1 - 0.74 * leave) * (1 - back) + 0.72 * back;
  return { pan: out, dim };
}
