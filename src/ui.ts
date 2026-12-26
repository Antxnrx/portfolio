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

/** What each hidden thing says when it is found. The order is the order of the dive. */
const SECRETS: Record<string, string> = {
  crab: "a crab. it is very busy.",
  shoal: "the shoal noticed you.",
  turtle: "an old friend, going the other way.",
  clownfish: "someone is home.",
  seahorse: "a bow, for a guest.",
  manta: "the manta dips a wing.",
  jellyfish: "you lit one up.",
  octopus: "it waves. with one of eight.",
  lantern: "he was just shy.",
  scallop: "a pearl. finders keepers.",
  chest: "treasure. it was the friends we shipped with.",
  whale: "you called, and she came.",
};

/** A quiet line in the corner that counts what the visitor has found, kept for this visit. */
export function setupSecrets() {
  const line = document.querySelector<HTMLElement>(".finds")!;
  const total = Object.keys(SECRETS).length;
  const found = new Set<string>();
  let timer = 0;
  return (name: string) => {
    const says = SECRETS[name];
    if (!says) return;
    found.add(name);
    line.textContent = `${says} [${found.size}/${total}]${found.size === total ? " that is all of them." : ""}`;
    line.classList.add("is-on");
    clearTimeout(timer);
    timer = window.setTimeout(() => line.classList.remove("is-on"), 5000);
  };
}

/** A switch that holds the water still, remembered between visits. */
export function setupPause() {
  const button = document.querySelector<HTMLButtonElement>(".pause")!;
  let paused = false;
  try {
    paused = localStorage.getItem("paused") === "1";
  } catch {} // storage can be blocked; the switch still works for this visit
  const show = () => {
    button.textContent = paused ? "[ play ]" : "[ pause ]";
    button.setAttribute("aria-label", paused ? "Play background motion" : "Pause background motion");
    document.documentElement.classList.toggle("is-paused", paused);
  };
  button.addEventListener("click", () => {
    paused = !paused;
    try {
      localStorage.setItem("paused", paused ? "1" : "0");
    } catch {}
    show();
  });
  show();
  button.hidden = false;
  return () => paused;
}
