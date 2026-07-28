# ember-intro

A ten-second cinematic threshold for a portfolio. The viewport is black, a molten border clings to all four screen edges and breathes inward in response to whatever audio is present, six lines of lowercase text pass through the centre, and then the glow retracts and the homepage arrives.

Modelled on the pre-show screen at a Neighbourhood concert.

```bash
npm install
npm run dev
```

Click anywhere (or press any key) to start — browsers will not open an `AudioContext` or grant a microphone without a gesture.

## Swapping the microphone for an mp3

One line, in [`src/config.ts`](src/config.ts). Drop the file in `public/audio/` and:

```ts
export const AUDIO_SOURCE: AudioSource = {
  kind: 'file',
  url: '/audio/intro.mp3',
  volume: 0.9,
  loop: false,
};
```

Nothing else changes. The analyser, band splitting, smoothing and shader are identical either way — the only difference is that file playback is routed to the speakers and microphone input is not, because that would be a feedback loop.

## Tuning without making noise

Shouting at a laptop to check a shader is miserable and not repeatable. Three query flags:

| Flag | Effect |
|---|---|
| `?sim=0.45` | Synthetic audio at that intensity instead of a microphone, and it starts without a gesture. `0.15` is a quiet room, `0.45` conversational, `0.85` a loud passage. |
| `?hold` | Freezes the cue timeline so the border runs indefinitely. |
| `?freeze` | Pins the simulated oscillators to a fixed phase, so every frame is identical and two captures are actually comparable. |

Combine them: `http://localhost:5173/?sim=0.85&hold&freeze`.

In `?sim` mode the live uniform values are on `window.__ember`.

## How it works

**The border** is one fragment shader on a fullscreen quad. Every pixel knows two things about the nearest viewport edge: how far in it sits, and how far along the edge it sits. Thickness is a function of the second alone and is only ever compared against the first — that asymmetry is what welds the outer boundary to the viewport while letting the inner one move.

The noise field is sampled on a circle whose angle wraps exactly where the perimeter coordinate wraps, so the shape is continuous through all four corners with no seam to hide. Edges combine by screen blend rather than `max()`, which would leave a diagonal crease running out of every corner.

**The audio** is split into three bands — bass drives how far the heat reaches inward, mids drive how much the inner edge writhes, highs drive rim brightness and shimmer. Silence detection runs on time-domain RMS rather than the spectrum, because a byte FFT has a floor that never quite reaches zero. Nothing reaches a uniform without passing through a damped spring first.

**Performance:** no React state changes per frame; the analyser is pumped and its output written straight into uniforms inside `useFrame`. An interior early-out means the large black middle of the screen costs one comparison rather than sixteen noise evaluations.

See [DESIGN.md](DESIGN.md) for the palette, the two-curve falloff that the whole look depends on, and the linear-colour requirement. See [PRODUCT.md](PRODUCT.md) for what this is trying to be.

## Accessibility

- `prefers-reduced-motion: reduce` stops the noise clock, damps reactivity hard, and holds a steady glow; text crossfades on opacity alone.
- Any key or a second click skips straight to the homepage.
- The canvas is `aria-hidden`; the cues are a real `role="status"` live region.
- Microphone permission is requested, never required. If it is denied the sequence plays over black and the site proceeds — silence is already a valid input.

## Editing the intro

Copy and timing live in [`src/intro/cues.ts`](src/intro/cues.ts). Total duration and the retract point are in [`src/config.ts`](src/config.ts).

[`src/home/Homepage.tsx`](src/home/Homepage.tsx) is a deliberate stub, there so the fade has somewhere to land. Replace it wholesale; nothing in the intro depends on its contents.
