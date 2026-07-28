import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AudioEngine } from './audio/AudioEngine';
import { BorderCanvas } from './scene/BorderCanvas';
import { IntroText } from './intro/IntroText';
import { INTRO_CUES } from './intro/cues';
import { Homepage } from './home/Homepage';
import {
  AUDIO_SOURCE,
  HOLD_INTRO,
  INTRO_DURATION,
  RETRACT_AT,
  SHOW_START_HINT,
  SIM_LEVEL,
  START_HINT_DELAY,
} from './config';

const EASE = [0.22, 1, 0.36, 1] as const;

/** How long the border has to pull back before the homepage takes over. */
const OUTRO_MS = (INTRO_DURATION - RETRACT_AT) * 1000;

type Phase =
  | 'idle' // waiting for the gesture browsers require before any audio
  | 'running' // the ten seconds
  | 'outro' // border retracting, screen going dark
  | 'home';

export default function App() {
  const reducedMotion = useReducedMotion() ?? false;
  const engine = useMemo(() => new AudioEngine(), []);

  /**
   * The border's master reveal. A ref rather than state — GlowBorder eases
   * toward it inside useFrame, so React never needs to know it changed.
   */
  const introTarget = useRef(0);

  const [phase, setPhase] = useState<Phase>('idle');
  const [cue, setCue] = useState(0);
  const [hint, setHint] = useState(false);

  const phaseRef = useRef<Phase>('idle');
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const begin = useCallback(() => {
    setPhase('running');
    phaseRef.current = 'running';
    setHint(false);
    introTarget.current = 1;

    // A denied or unavailable microphone is not a failure state: silence is
    // already a valid input, so the sequence simply plays over black.
    engine.start(AUDIO_SOURCE).catch((error: unknown) => {
      console.warn('[ember-intro] No audio source; the sequence will play over black.', error);
    });
  }, [engine]);

  // Synthetic audio needs no AudioContext and therefore no gesture, so tuning
  // runs start to finish without a click.
  useEffect(() => {
    if (SIM_LEVEL !== null) begin();
  }, [begin]);

  // First interaction starts it; any interaction after that skips it.
  useEffect(() => {
    const advance = () => {
      if (phaseRef.current === 'idle') begin();
      else if (phaseRef.current === 'running' && !HOLD_INTRO) setPhase('outro');
    };

    const onKey = (event: KeyboardEvent) => {
      // Leave browser chrome and keyboard navigation alone.
      if (event.metaKey || event.ctrlKey || event.altKey || event.key === 'Tab') return;
      advance();
    };

    window.addEventListener('pointerdown', advance);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', advance);
      window.removeEventListener('keydown', onKey);
    };
  }, [begin]);

  // The ten-second timeline.
  useEffect(() => {
    if (phase !== 'running') return;

    const timers = INTRO_CUES.slice(1).map((entry, index) =>
      window.setTimeout(() => setCue(index + 1), entry.at * 1000),
    );
    // ?hold parks the intro on its last cue so the border can be watched for
    // as long as it takes to judge it.
    if (!HOLD_INTRO) {
      timers.push(window.setTimeout(() => setPhase('outro'), RETRACT_AT * 1000));
    }

    return () => timers.forEach(window.clearTimeout);
  }, [phase]);

  // Retract, then hand over. Skipping enters here early and gets the same
  // treatment, so there is no path that produces a hard cut.
  useEffect(() => {
    if (phase !== 'outro') return;

    introTarget.current = 0;
    setCue(-1);

    const timer = window.setTimeout(() => setPhase('home'), OUTRO_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (!SHOW_START_HINT || phase !== 'idle') return;

    const timer = window.setTimeout(() => setHint(true), START_HINT_DELAY * 1000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => () => engine.stop(), [engine]);

  return (
    <>
      <AnimatePresence onExitComplete={() => engine.stop()}>
        {phase !== 'home' && (
          <motion.div
            key="intro"
            className="intro"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: EASE }}
          >
            <BorderCanvas engine={engine} introTarget={introTarget} reducedMotion={reducedMotion} />
            <IntroText cue={cue} reducedMotion={reducedMotion} hint={hint && phase === 'idle'} />

            {phase === 'idle' && (
              <p className="visually-hidden">
                Press any key to begin the ten second introduction. Press a key again at any
                point to skip to the main page.
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {phase === 'home' && <Homepage reducedMotion={reducedMotion} />}
    </>
  );
}
