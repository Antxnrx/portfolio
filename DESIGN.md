# Design

## Theme

Dark, and not by default. The scene sentence: *a visitor opens this at 1am on a laptop in an unlit room, and the screen is the only light source in front of them.* That forces black — not dark grey, not `#0a0a0a`, but true `#000000`, because the effect depends on the glow being the sole emitter. Any lift in the background floor turns the molten edge into a sticker on a card instead of light coming through glass.

Colour strategy: **Drenched, inverted.** The surface is the absence of colour, and one saturated ramp owns the perimeter. Named reference: the house-lights-down screen at a Neighbourhood show — a black field with heat bleeding in from the frame.

## Color

**Working space is linear, and this is not optional.** The postprocessing composer applies an sRGB encode on final output. Dropping the hex values straight into the shader gets them encoded a second time, which lifts green far more than red and turns the entire ramp to mustard — measured, not guessed: at one sample the intended `#E84A00` ember rendered as `#6b3b00`, an R/G ratio of 1.8 against the intended 3.1. Every constant below is therefore stored pre-converted, `((c + 0.055) / 1.055)^2.4`, and lands on its sRGB target after the pipeline's encode.

Linear is also the correct space for this shader on the merits: the falloff is light attenuation and bloom sums energy, and neither operation means anything in a gamma space.

Tone mapping is `NoToneMapping`. ACES would be the reflex choice and it shifts saturated oranges toward yellow, which is the one thing this palette cannot afford.

### Surface

| Token | Value | Role |
|---|---|---|
| `--void` | `#000000` | The entire viewport. Non-negotiable. |
| `--ink` | `#FFFFFF` | Centre intro text. 21:1. |

### The molten ramp

Ordered from the viewport edge inward. Consumed in GLSL as `lavaRamp(t)` where `t = 1` at the screen edge and `t = 0` at the inward tip.

| Stop | Target hex | Stored (linear) | Position |
|---|---|---|---|
| Cream | `#FFF6D5` | `1.0000, 0.9217, 0.6655` | outermost, hottest |
| Gold | `#FFD56A` | `1.0000, 0.6655, 0.1442` | |
| Amber | `#FFA31A` | `1.0000, 0.3663, 0.0103` | |
| Orange | `#FF7800` | `1.0000, 0.1879, 0.0000` | the broad visible band |
| Ember | `#E84A00` | `0.8070, 0.0685, 0.0000` | inward tip |
| Deep | `#C63200` | `0.5648, 0.0319, 0.0000` | loud-only, mixed in by bass |
| — | `#000000` | | fade to void |

Measured down the centre column at a loud frame: `#ffffc1` at the edge, `#ec7114` by 10px, `#912500` by 40px, `#2a0000` by 150px, black beyond. Cream to ember to void, with no pure red anywhere on the ramp.

`Deep` is the only stop that is not always present: it is blended toward as bass rises, so the tips of the deepest incursions read redder than the shallow ones. This is the depth cue. It stops well short of pure red (`#FF0000` is banned) and never enters neon.

### Homepage stub

| Token | Value | Contrast on `--void` |
|---|---|---|
| `--ink` | `#FFFFFF` | 21:1 |
| `--ink-dim` | `#8A8A8A` | 5.3:1 — body, passes AA |
| `--ink-faint` | `#6E6E6E` | 3.5:1 — large text only |
| `--ember-line` | `#E84A00` | hairline rules, never text |

## Typography

Three brand-voice words: **stamped, industrial, patient.** The physical object is a message struck into hot metal and read from the back of a room.

Reflex picks were Inter, Space Grotesk, DM Sans — all rejected as training-data defaults. The chosen face is **Archivo** (Omnibus-Type), a grotesque descended from American wayfinding and highway gothics: squared shoulders, high x-height, wide apertures, engineered to hold up at distance and at small optical sizes. It reads as signage rather than as a UI font, which is exactly the register of a supertitle projected over a crowd.

Single family, deliberately. The contrast comes from weight and tracking, not from a second face — a display pairing would introduce a magazine voice this brand does not have.

Self-hosted via `@fontsource-variable/archivo`. No network font request at runtime, no FOUT from a third-party origin.

| Role | Family | Weight | Size | Tracking | Line height |
|---|---|---|---|---|---|
| Intro cue | Archivo Variable | 600 | `clamp(1.5rem, 3.4vw, 2.75rem)` | `0.11em` | 1.15 |
| Home name | Archivo Variable | 600 | `clamp(2rem, 6vw, 4.5rem)` | `-0.02em` | 1.0 |
| Home body | Archivo Variable | 400 | `clamp(0.9375rem, 1.4vw, 1.0625rem)` | `0.01em` | 1.65 |
| Home meta | Archivo Variable | 500 | `0.8125rem` | `0.08em` | 1.4 |

All intro copy is lowercase. This is a content rule, not a `text-transform` — the strings are authored lowercase so screen readers and selection get real text.

Light-on-dark line-height carries a `+0.05` correction per the register guidance; the values above already include it.

## Motion

Two clocks, deliberately unsynchronised.

**The noise clock** drives the border. It accumulates as `flow += dt × (0.055 + 0.34 × mid)` — a base rate slow enough to read as breathing, accelerated only by mid frequencies. Accumulating rather than multiplying `uTime` means a change in speed never causes a phase jump. Three octaves of 3D simplex noise are sampled on a circle whose circumference maps to the rectangle's perimeter, so the field is seamless around all four corners with no visible join.

**The text clock** is a fixed ten-second timeline. Cues crossfade on `opacity`, `filter: blur(7px → 0)`, and `scale(0.98 → 1)` over 900ms with `cubic-bezier(0.22, 1, 0.36, 1)` — an ease-out-quart. No bounce, no elastic, no typing, no stagger. Exits mirror entrances.

Audio never reaches a uniform raw. Every band passes through a critically-damped spring (`ζ = 1.0` for mid and high, `0.85` for bass so it retains a little push). The level gate has asymmetric stiffness — fast attack, slow release — so the border blooms on a transient and settles rather than chattering.

Retraction at `t = 9.0s` drives a master `uIntro` uniform from 1 → 0 through an exponential ease with `τ = 0.42s`. The glow pulls back into the edges; there is no cut.

### Reduced motion

Under `prefers-reduced-motion: reduce`: the noise clock stops advancing, audio reactivity is damped to a fraction, and the border holds a steady soft glow. Text crossfades on opacity alone. The composition survives; the movement does not.

## Layout

- The intro owns the viewport with `position: fixed; inset: 0`. There is no scroll, no nav, no chrome, no vignette, no particles, no background texture.
- Three layers on a semantic z-scale: `--z-canvas: 0`, `--z-text: 10`, `--z-overlay: 20`. No arbitrary `9999`.
- Centre text is optically centred with flexbox and given `padding-inline: 8vw` so long cues never touch the glow at narrow widths.
- The canvas is `aria-hidden="true"`; the cue text is a `role="status"` live region so the sequence is announced.

## Rendering

- One fullscreen triangle-equivalent quad. The vertex shader bypasses the projection matrix entirely (`gl_Position = vec4(position.xy, 0.0, 1.0)`), so the mesh is resolution- and camera-independent.
- `uResolution` is passed in **CSS pixels**, not device pixels, so the depth constants below hold their intended physical size at any DPR.
- Per-edge glow is combined with a screen blend (`1 − Π(1 − gᵢ)`) rather than `max()`. `max()` leaves a visible diagonal crease at each corner; the screen blend rounds the corners the way the reference does.
- DPR is clamped to `[1, 2]`. Antialiasing is off — there is no geometry to alias, only a gradient.
- The dither is **relative** (`col × (1 + d × 0.012)`), not a fixed `1/255` offset. A constant offset is added in linear space, and the sRGB encode expands it to as much as 8/255 of visible grain in the darks — the exact region this effect lives in. Scaling by the value tracks the encode curve and leaves true black exactly black.
- Bloom: `intensity 0.3`, `luminanceThreshold 0.7`, `luminanceSmoothing 0.25`, `radius 0.3`, `mipmapBlur`. Deliberately restrained: bloom adds *cream* light, so a generous setting lifts green across the whole band and quietly undoes the ramp. High threshold keeps it on the hot rim, which is the only place it earns anything.
- The material is built imperatively (`new THREE.ShaderMaterial`) and attached with `<primitive>`. The declarative `<shaderMaterial uniforms={…} />` form does not hand the GPU the same uniforms object it is given — writes land on a copy, every uniform stays at its initial value, and the screen renders black while JS reports correct numbers.

### The two-curve falloff

The single decision the look depends on. Each edge computes one exponential decay, `exp(-dist / (thickness × 0.40))`, and derives two quantities from it:

- **Luminance** takes it raw, so the glow fades the whole way to black.
- **Colour** takes it to the power of 3.4, so the ramp has already reached orange while the glow is still at 70% brightness.

One curve driving both gives a bright gold frame with a dim orange fringe nobody can see. Splitting them puts cream and gold in a hairline at the very edge and hands the broad visible band to orange, which is what the reference actually looks like.

Decay rather than a clamped ramp matters just as much: a clamped ramp terminates at exactly one thickness, and that termination reads as a contour line however it is eased — the border ends up looking like a cut-out. Decaying means the noise modulates the *rate* of the fade, and the inner boundary never resolves into an edge.

The tail is cut to true zero: `max(0, exp(…) − 0.004) / 0.996`. An exponential only approaches zero, and a linear value of 0.0025 is invisible right up until the sRGB encode lifts it to 8/255 — at which point the interior early-out appears as a hard black rectangle across the middle of the screen. Subtracting the tail so it vanishes *before* the geometric cutoff (2.5× max thickness) leaves nothing to step down from.

### What drives depth

Not bass. `drive = min(1, 0.60 × bass + 0.55 × mid)`.

The brief specified bass-only, and for a mastered music track that is right. But the effect is driven by a laptop microphone, and a speaking voice carries almost nothing below 200Hz — the fundamental sits around 100–180Hz and the mic's own high-pass removes most of what survives. Bass-only left speech moving the border about 7px. The blend moves it to roughly 44px for the same input. Weights sum past 1.0 deliberately, so material with both bass and mid saturates while either alone still reaches a long way.

`envelope` is the same value through a much slower spring (k = 14). It is used for one thing only — the size of the noise features — because on the fast spring the field visibly zooms on every syllable.

### Shape: two amplitudes with different units

The reason the quiet border used to be a boxy picture frame is that its waviness was purely proportional to depth. At 15px deep the undulation was ±6px over a ~360px wavelength: geometrically present, visually a straight line.

The fix is two terms that do not share units:

- **Swell** — a fraction of depth (`gWobble`, 0.20–0.42), from two octaves whose radii are scaled by `gLobe`. Vanishes with the border.
- **Ripple** — an absolute `6–20 CSS px`, from a single octave at a **fixed** radius. Survives at the thinnest setting, and is what keeps the edge from ever being a straight line.

There is a third term, `gSurge`, and it is deliberately tiny (`0.12 × drive`). Unlike the swell it is **asymmetric** — derived from `smoothstep` of the broadest octave, so it only ever adds. That makes it the single biggest cause of an uneven border: one crest of a slow octave becomes an enormous diffuse intrusion reaching halfway across the screen while the rest of the frame stays a thin line. At 0.50 the deepest lobe measured 2.4× the shallowest; at 0.12 it measures 1.5×. It earns its place only as a hint of directionality.

`gLobe` runs `2.2 → 1.0` as the envelope rises, so the shape *grows* with loudness: a dense fine chop when quiet (~34 lobes around the frame), opening into a few broad slow lobes when loud (~13). The ripple octave is deliberately excluded from that scaling — let it stretch with the others and the quiet state goes flat again.

A floor of `depth × 0.18 + 2px` guarantees the border never opens a gap, however deep a trough the noise asks for.

### Depth response

Measured, not estimated: glow depth in CSS px sampled along all four edges at 1440×900, corner zones excluded (two edges overlap there, so a reading is the sum of both and describes neither), text hidden.

| Input | Mean | Min | Max | max/min |
|---|---|---|---|---|
| silence | `0px` | `0` | `0` | — |
| quiet | `33px` | `23` | `43` | 1.87 |
| speech | `52px` | `35` | `62` | 1.77 |
| medium | `75px` | `59` | `90` | 1.53 |
| loud | `104px` | `85` | `131` | 1.54 |
| full scale | `100px` | `78` | `125` | 1.60 |

**Two numbers matter here, and they pull against each other.**

`max/min` is the evenness metric. Too high and one lobe swallows the frame as diffuse smoke while the opposite edge is a thin line — the border stops reading as a single object. Too close to 1.0 and it is a rectangle again. **1.5–1.9 is the working band**; it was 2.0–2.4 before the surge term was cut back.

Min depth is what stops the shallow stretches looking starved. It rose from 70px to 85px at loud without raising the max, which is the whole point: the change converges the extremes rather than scaling everything.

The falloff coefficient is `0.36 × thickness`, down from `0.40`. Because the falloff scales with thickness, the deepest regions fade over the longest distance and read as smoke rather than as lit waves; tightening it keeps them defined.

At full scale the lit area reaches 39% of the frame and peak luminance 248 — while the centre 30% × 30% box measures exactly `0`. The middle never brightens, whatever the input.
