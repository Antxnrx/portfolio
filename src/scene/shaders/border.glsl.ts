import { simplex3d } from './simplex.glsl';

/**
 * A fullscreen quad that ignores the camera entirely. `position` on a 2x2
 * plane is already in clip space, so there is nothing to project and no
 * resize maths to keep in sync.
 */
export const borderVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * The whole effect.
 *
 * The governing idea: every pixel knows two things about the nearest viewport
 * edge — how far in it sits (`dist`) and how far along that edge it sits
 * (`arc`). Thickness is a function of `arc` alone, and is only ever compared
 * against `dist`. That asymmetry is what welds the outer boundary to the
 * viewport while letting the inner boundary breathe.
 */
export const borderFragmentShader = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform vec2  uResolution;  // CSS pixels, so depth constants keep their size at any DPR
uniform float uFlow;        // accumulated noise clock — not uTime, see GlowBorder
uniform float uBass;        // 20-200Hz
uniform float uMid;         // 200-2000Hz   -> how much the inner edge writhes
uniform float uHigh;        // 2k-16kHz     -> outer rim brightness and shimmer
uniform float uDrive;       // bass+mid blend -> how far the heat reaches inward
uniform float uEnvelope;    // slow-following uDrive -> size of the noise features
uniform float uGate;        // audio presence; 0 means silence means pure black
uniform float uIntro;       // master reveal / retract
uniform float uReduced;     // prefers-reduced-motion

#define TAU 6.28318530718

// Where the exponential tail is cut to zero. Chosen so it lands just inside
// the geometric cutoff below: any smaller and the seam reappears.
#define TAIL 0.004

// Molten ramp, viewport edge inward. See DESIGN.md for the table.
//
// Stored LINEAR, not sRGB. The composer applies an sRGB encode on output, so
// dropping the hex values in directly gets them encoded a second time — which
// lifts green hard and turns the whole ramp to mustard. Each constant is the
// sRGB hex in the comment run through ((c + 0.055) / 1.055)^2.4. Working in
// linear is also simply correct: the falloff below is light attenuation, and
// bloom sums energy, neither of which means anything in a gamma space.
const vec3 C_CREAM  = vec3(1.0000, 0.9217, 0.6655); // #FFF6D5
const vec3 C_GOLD   = vec3(1.0000, 0.6655, 0.1442); // #FFD56A
const vec3 C_AMBER  = vec3(1.0000, 0.3663, 0.0103); // #FFA31A
const vec3 C_ORANGE = vec3(1.0000, 0.1879, 0.0000); // #FF7800
const vec3 C_EMBER  = vec3(0.8070, 0.0685, 0.0000); // #E84A00
const vec3 C_DEEP   = vec3(0.5648, 0.0319, 0.0000); // #C63200, blended in under bass only

${simplex3d}

// Written once at the top of main, read by edgeThickness/accumulate.
float gPerimeter;
float gDepth;
float gMaxDepth;
float gWobble;
float gSurge;
float gRimWidth;
float gRipple;
float gLobe;

/**
 * Inward thickness, in CSS pixels, at perimeter angle theta.
 *
 * The field is sampled on a circle whose angle wraps exactly where the
 * perimeter coordinate wraps, so the shape is continuous through all four
 * corners with no seam to hide. Octave radii are deliberately non-harmonic
 * (1.15 / 2.70 / 6.30) so the loop never settles into a visible period.
 */
float edgeThickness(float theta) {
  vec2 c = vec2(cos(theta), sin(theta));

  // Radius sets how many lobes fit around the perimeter: the circle's
  // circumference is TAU * radius noise units, and simplex features run about
  // one unit. gLobe scales the swell octaves so the shape grows as the room
  // gets louder — a dense fine chop when quiet, opening into a few broad slow
  // lobes when loud. Quiet ends up near 34 lobes round the frame, loud near 13.
  float n1 = snoise(vec3(c * 2.10 * gLobe, uFlow * 0.85));
  float n2 = snoise(vec3(c * 4.30 * gLobe, uFlow * 1.30 + 11.3));

  // The ripple octave is deliberately NOT scaled. It is the term that keeps
  // the edge from ever being a straight line, so its wavelength has to stay
  // put: let it stretch with the others and the quiet state goes flat again,
  // which is the whole problem this is here to solve.
  float n3 = snoise(vec3(c * 6.50, uFlow * 1.70 + 27.7));

  float swell = 0.64 * n1 + 0.36 * n2;

  // Only the crests of the broadest octave become tongues, so the deepest
  // incursions are few and far apart rather than an even ripple.
  float tongue = smoothstep(0.0, 0.9, n1);

  // Two amplitudes with different units, and that is the point. The swell is a
  // fraction of depth, so it vanishes with the border. The ripple is in CSS
  // pixels, so it survives at the thinnest setting — which is what makes the
  // quiet border wavy instead of a boxy picture frame.
  float thickness = gDepth * (1.0 + gWobble * swell + gSurge * tongue) + gRipple * n3;

  // The border is welded to all four edges and must never open a gap, however
  // deep a trough the noise asks for.
  thickness = max(thickness, gDepth * 0.18 + 2.0);

  // Soft ceiling. Linear below the knee, easing asymptotically to gMaxDepth
  // above it, so loud passages round off instead of clipping to a flat plateau
  // — and the middle of the screen can never be reached.
  float t = thickness / gMaxDepth;
  float knee = 0.70;
  t = t < knee ? t : knee + (1.0 - knee) * (1.0 - exp(-(t - knee) / (1.0 - knee)));

  return t * gMaxDepth;
}

/**
 * Fold one edge into the running totals. "body" is the molten field, "rim" is
 * the hairline welded to the viewport edge.
 *
 * Both combine by screen blend rather than max(): max() leaves a visible
 * diagonal crease running out of every corner, this rounds them.
 */
void accumulate(float arc, float dist, float cutoff, inout float body, inout float heat, inout float rim) {
  if (dist > cutoff) return;

  float thickness = edgeThickness(TAU * arc / gPerimeter);

  // Exponential rather than a clamped ramp. A clamped ramp terminates at
  // exactly one thickness, and that termination is visible as a contour no
  // matter how it is eased — the border ends up looking like a cut-out shape.
  // Decaying instead means the noise modulates the *rate* of the fade, which
  // is what heat actually does, and the inner boundary never resolves into an
  // edge at all.
  // The tail is subtracted so the falloff reaches true zero rather than
  // approaching it. An exponential never quite gets there, and a linear value
  // of 0.0025 is invisible right up until the sRGB encode lifts it to 8/255 —
  // which is what makes the interior early-out show up as a hard black
  // rectangle across the middle of the screen. Cutting the tail to zero before
  // the cutoff distance means there is nothing left to step down from.
  // 0.36 rather than 0.40: the falloff scales with thickness, so the deepest
  // regions fade over the longest distance and read as diffuse smoke rather
  // than as a lit wave. Tightening it keeps them defined.
  float falloff = max(0.0, exp(-dist / max(thickness * 0.36, 0.5)) - TAIL) / (1.0 - TAIL);

  // Black point. An exponential has no true zero, and at high levels its tail
  // lifts the middle of the screen to a dim brown — which the brief forbids,
  // and which also makes the interior early-out visible as a hard rectangular
  // seam where a still-perceptible value gets cut to nothing. Clipping the
  // bottom 2.5% forces real black inward of the glow, costs nothing visible,
  // and puts the shader's own zero well inside the early-out radius so the
  // two agree instead of contradicting each other.
  // A soft knee rather than a hard subtract: a hard clip puts a sharp contour
  // where two edges' fields meet, which shows up as angular corners in the
  // black region at high levels.
  falloff *= smoothstep(0.012, 0.075, falloff);

  // Colour runs far ahead of luminance. Raising falloff to 3.4 means the ramp
  // has already reached orange while the glow is still at 70% brightness, so
  // the broad visible band is orange rather than a bright gold frame with a
  // dim orange fringe nobody can see.
  body = 1.0 - (1.0 - body) * (1.0 - falloff);
  heat = max(heat, pow(falloff, 3.4));
  rim = 1.0 - (1.0 - rim) * (1.0 - exp(-dist / gRimWidth));
}

/**
 * t = 1 at the viewport edge, 0 at the inward tip. Deliberately does not fade
 * to black at the bottom — luminance is the caller's job, and doing it twice
 * produces a muddy brown wash instead of a clean fade.
 */
vec3 lavaRamp(float t, float heat) {
  // Weighted hard toward ember and orange. Amber and gold get narrow bands
  // near the very edge only — give them room and the whole frame turns
  // mustard, which is the failure mode this ramp is fighting.
  vec3 c = mix(C_EMBER, C_DEEP, heat * 0.85);
  c = mix(c, C_ORANGE, smoothstep(0.04, 0.20, t));
  c = mix(c, C_AMBER,  smoothstep(0.55, 0.80, t));
  c = mix(c, C_GOLD,   smoothstep(0.80, 0.92, t));
  c = mix(c, C_CREAM,  smoothstep(0.93, 0.99, t));
  return c;
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  float gate = uGate * uIntro;

  // Silence is black. Not a dim idle shimmer, not a resting pulse — black.
  if (gate <= 0.001) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2  px        = vUv * uResolution;
  float W         = uResolution.x;
  float H         = uResolution.y;
  float shortEdge = min(W, H);

  gPerimeter = 2.0 * (W + H);
  // The hard ceiling on reach. Keeps the four edge fields from meeting in the
  // middle even at a sustained maximum, which is what guarantees the centre
  // stays black rather than merely tending to.
  gMaxDepth  = min(shortEdge * 0.26, 340.0);

  float e = clamp(uDrive, 0.0, 1.0);
  e = mix(e, 0.22 + 0.10 * e, uReduced);   // reduced motion: hold a steady glow

  float high = uHigh * (1.0 - uReduced);

  // Floor raised from 5px to 18px and the curve straightened from 1.45 to 1.25.
  // Both serve the same end: the quiet border has to be thick enough that the
  // shape riding on it is legible, and quiet-to-medium has to cover real
  // ground rather than sitting flat until something loud happens.
  gDepth    = (18.0 + (gMaxDepth * 0.76 - 18.0) * pow(e, 1.25)) * gate;
  gWobble   = (0.20 + 0.22 * uMid) * mix(1.0, 0.25, uReduced);
  // Kept small on purpose. Unlike the swell this term only ever adds, so a
  // single crest of the broadest octave becomes one enormous smoky intrusion
  // while the rest of the frame stays thin. It is the single biggest cause of
  // an uneven border, and it earns its place only as a hint.
  gSurge    = 0.12 * uDrive * (1.0 - uReduced);
  gRimWidth = mix(1.6, 4.2, high);
  gRipple   = (6.0 + 14.0 * e) * gate * mix(1.0, 0.3, uReduced);
  // 2.2 rather than 2.6 at the quiet end: any tighter and the swell octaves
  // converge onto the fixed ripple, and three near-identical wavelengths beat
  // against each other into an even scalloped trim.
  gLobe     = mix(2.2, 1.0, clamp(uEnvelope, 0.0, 1.0));

  // Interior early-out. Most pixels are nowhere near an edge and must cost
  // nothing; without this the noise runs across the whole framebuffer.
  // 2.4x the thickest the border can get is where the exponential has decayed
  // below what an 8-bit channel can even represent.
  float reach  = min(gMaxDepth, gDepth * (1.0 + gWobble + gSurge) + gRipple) * 2.5;
  float cutoff = max(reach, gRimWidth * 9.0);

  float dB = px.y;
  float dR = W - px.x;
  float dT = H - px.y;
  float dL = px.x;

  if (min(min(dB, dR), min(dT, dL)) > cutoff) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Arc length runs counter-clockwise from the bottom-left corner. Where two
  // edges meet they resolve to the same arc, so the corner is exact rather
  // than blended: bottom-right is W from both sides, top-right is W+H, and so on.
  float body = 0.0;
  float heat = 0.0;
  float rim  = 0.0;
  accumulate(px.x,                     dB, cutoff, body, heat, rim);
  accumulate(W + px.y,                 dR, cutoff, body, heat, rim);
  accumulate(W + H + (W - px.x),       dT, cutoff, body, heat, rim);
  accumulate(2.0 * W + H + (H - px.y), dL, cutoff, body, heat, rim);

  // Reddening and brightness both track drive rather than bass, so they stay
  // in step with how deep the border actually is. On bass alone a voice would
  // reach far inward and still tint as though it were barely there.
  vec3 col = lavaRamp(heat, e) * body;
  col *= 0.85 + 0.25 * e;

  // Highs live on the rim only — never in the field, or the centre lifts.
  float shimmer = 1.0 + 0.45 * high * snoise(vec3(px / (shortEdge * 0.035), uFlow * 2.6));
  // Kept deliberately low. The ramp already resolves to cream at the very
  // edge, so a strong additive rim on top only pushes the outermost pixels
  // past 1.0 and clips them to flat white — which loses the colour the whole
  // palette exists for. This is here for the highs to shimmer on, not to light.
  col += C_CREAM * rim * (0.12 + 0.25 * high) * (0.35 + 0.65 * e) * shimmer;

  col *= gate;

  // TPDF dither, applied as a *relative* perturbation rather than a fixed
  // offset. A constant 1/255 added here is added in linear space, and the sRGB
  // encode turns that into as much as 8/255 of visible grain in the darks.
  // Scaling by the value itself tracks the encode curve well enough, and it
  // leaves true black exactly black.
  float d = hash12(gl_FragCoord.xy) + hash12(gl_FragCoord.xy + 17.31) - 1.0;

  gl_FragColor = vec4(max(col * (1.0 + d * 0.012), 0.0), 1.0);
}
`;
