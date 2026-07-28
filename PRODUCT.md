# Product

## Register

brand

## Users

A first-time visitor arriving at a personal portfolio, almost always from a link someone sent them — a recruiter, a collaborator, a friend of a friend. They arrive with roughly four seconds of patience and no reason to care yet. They are usually on a laptop, often with the tab already competing with six others, frequently at night.

The job to be done is not informational. They are not looking for a fact. They are deciding, pre-consciously, whether the person behind this site is worth their attention. The intro exists to answer that in the first breath, before a single project has been read.

## Product Purpose

A ten-second cinematic threshold that sits in front of the portfolio. The viewport is black. A living, molten border clings to all four screen edges and breathes inward in response to whatever audio is present — microphone now, an mp3 later. Six lines of lowercase text pass through the centre. Then the glow retracts, and the homepage arrives.

Success is a visitor who sits through all ten seconds without reaching for the skip, and who arrives at the homepage already convinced. Failure is a visitor who reads it as a loading screen.

## Brand Personality

**Molten. Hushed. Deliberate.**

The voice is a house-lights-down announcement, not a greeting. It addresses a room, not a person. Copy is lowercase, terminal-punctuated, and short enough to read in one glance from the back of a venue. It never explains itself, never says "welcome to my portfolio," never uses an exclamation mark.

The emotional target is anticipation under restraint — the specific feeling of a crowd going quiet. Heat is present but banked; nothing flares, nothing strobes. The screen behaves like a kiln window: enormous energy on the other side of the glass, only a glow reaching you.

## Anti-references

- **Music visualizers.** No equalizer bars, no spectrum columns, no radial FFT rings, no waveform lines. The audio drives an organic field, never a chart of itself.
- **Winamp / Butterchurn / generic WebGL demo.** Neon, RGB, pure red, chromatic aberration, kaleidoscopes, particle fields, starfields.
- **CSS-blur fakes.** `box-shadow` glow, `filter: blur()` on a rectangle, a radial-gradient vignette. The heat must be computed per-pixel in a fragment shader or it reads as cheap.
- **Agency loader screens.** Percentage counters, progress bars, "loading experience", horizontal wipe reveals, letter-by-letter typing.
- **The centre lighting up.** Whatever the audio does, the middle of the screen stays black. Energy belongs to the perimeter.
- **Editorial-typographic portfolio.** Display serif in italic, mono metadata labels, ruled three-column grids, `01 / 02 / 03` section numbers. Saturated lane; not this brand.

## Design Principles

1. **The edge is the instrument.** Every visual decision serves the perimeter. The outer boundary is welded to the viewport and perfectly straight; only the inner boundary is allowed to be alive. A gap between glow and screen edge is a bug, not a style.

2. **Silence is black.** With no audio there is no glow — not a dim idle shimmer, not a resting pulse. Absolute black. This is what makes the first sound land; an idle state would spend the effect before it fires.

3. **Heat has a direction.** Colour travels one way: white-hot at the edge, through gold and amber and orange, into deep ember at the inward tips, then nothing. Depth of colour reports depth of sound. Never pure red, never neon.

4. **Breathe, don't beat.** Motion comes from procedural noise on a slow clock, never from keyframes and never from the beat directly. The border should look like weather, not like a metronome. Smoothing is mandatory; a raw FFT value never reaches a uniform.

5. **The GPU does the work.** State that changes every frame lives in a uniform, not in React. Sixty frames a second is the floor, not the target.

## Accessibility & Inclusion

- **WCAG 2.2 AA** for all text. The centre text is `#FFFFFF` on `#000000` (21:1). The homepage stub holds ≥4.5:1 for body and ≥3:1 for large text; muted greys are checked, not eyeballed.
- **`prefers-reduced-motion: reduce` is honoured, not ignored.** Under reduced motion the border holds a steady, gentle glow with the noise clock stopped and audio reactivity damped hard; text crossfades on opacity alone with no blur and no scale. The intro still communicates, it just stops moving.
- **The intro is always skippable.** Any key, `Escape`, or a second click cuts to the homepage. Nobody is held for ten seconds against their will.
- **No strobing.** Brightness changes are spring-smoothed and rate-limited by design; the effect cannot flash at seizure-inducing frequencies even on percussive audio.
- **Audio is never required.** Microphone permission is requested, never demanded. If it is denied or unavailable, the text sequence plays over black and the site proceeds normally.
- **Text is real DOM.** The centre copy is selectable, screen-reader-addressable HTML in a live region — not geometry in the canvas. The canvas itself is `aria-hidden`, being purely decorative.
