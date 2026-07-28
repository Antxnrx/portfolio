/**
 * Every knob worth turning lives here.
 */

export type AudioSource =
  | { kind: 'mic' }
  | { kind: 'file'; url: string; loop?: boolean; volume?: number };

/**
 * What the border listens to.
 *
 * Microphone for now. When you have the mp3, drop it in `public/audio/` and
 * swap this one line — nothing else in the project needs to change:
 *
 *   export const AUDIO_SOURCE: AudioSource = {
 *     kind: 'file',
 *     url: '/audio/intro.mp3',
 *     volume: 0.9,
 *     loop: false,
 *   };
 */
export const AUDIO_SOURCE: AudioSource = { kind: 'mic' };

// ---------------------------------------------------------------------------
// Intro timing
// ---------------------------------------------------------------------------

/** Total run time, in seconds, from first interaction to the homepage. */
export const INTRO_DURATION = 10;

/** When the border starts pulling back into the edges. */
export const RETRACT_AT = 9;

/** Exponential time constant for the reveal and the retract. Higher is slower. */
export const RETRACT_TAU = 0.42;

// ---------------------------------------------------------------------------
// Border motion
// ---------------------------------------------------------------------------

/**
 * The noise clock, in units per second.
 *
 * The base rate is deliberately near-still — this is the "breathing" the brief
 * asks for, and anything faster starts to read as a screensaver. Mids add on
 * top of it. Rate is accumulated rather than multiplied into uTime so that a
 * change in speed never causes a phase jump.
 */
export const FLOW_BASE_RATE = 0.055;
export const FLOW_MID_RATE = 0.34;

// ---------------------------------------------------------------------------
// Behaviour
// ---------------------------------------------------------------------------

/**
 * Browsers will not start an AudioContext or grant a microphone without a
 * gesture, so the first interaction has to come from the visitor. With no
 * affordance at all the page reads as broken, so a very quiet line appears
 * under the first cue after a few seconds of stillness.
 *
 * Set to false for a pure, unbroken screen if you would rather have that.
 */
export const SHOW_START_HINT = true;

/** How long the screen stays still before the hint fades in, in seconds. */
export const START_HINT_DELAY = 2.5;

// ---------------------------------------------------------------------------
// Development flags, read from the query string
// ---------------------------------------------------------------------------

function readSimLevel(): number | null {
  const raw = new URLSearchParams(window.location.search).get('sim');
  if (raw === null) return null;

  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;
}

/**
 * `?sim=0.65` — drive the border from synthetic audio at that intensity
 * instead of a microphone, and start without waiting for a gesture.
 *
 * Tuning the shader by shouting at a laptop is miserable and not repeatable.
 * This gives a steady, reproducible signal at a known level: 0.15 is a quiet
 * room, 0.45 is conversational, 0.85 is a loud passage.
 */
export const SIM_LEVEL = readSimLevel();

/**
 * `?hold` — freeze the cue timeline so the border keeps running indefinitely.
 * Pairs with `?sim` for tuning; on its own it just parks the intro.
 */
export const HOLD_INTRO = new URLSearchParams(window.location.search).has('hold');

/**
 * `?freeze` — pin the simulated oscillators to a fixed phase so every frame
 * is identical. Without it two captures of the same scene differ, and you
 * cannot tell a real change from the signal having moved underneath you.
 */
export const FREEZE_SIM = new URLSearchParams(window.location.search).has('freeze');
