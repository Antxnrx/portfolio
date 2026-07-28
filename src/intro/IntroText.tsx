import { AnimatePresence, motion } from 'framer-motion';
import { INTRO_CUES } from './cues';
import './IntroText.css';

const EASE = [0.22, 1, 0.36, 1] as const;

interface IntroTextProps {
  /** Index into INTRO_CUES, or -1 for an empty screen. */
  cue: number;
  reducedMotion: boolean;
  hint: boolean;
}

export function IntroText({ cue, reducedMotion, hint }: IntroTextProps) {
  // Opacity only under reduced motion: no blur, no scale, nothing that moves.
  const enter = reducedMotion
    ? { opacity: 1 }
    : { opacity: 1, filter: 'blur(0px)', scale: 1 };
  const rest = reducedMotion
    ? { opacity: 0 }
    : { opacity: 0, filter: 'blur(7px)', scale: 0.98 };

  return (
    <div className="intro-text">
      {/* The cues are the page's actual content, so they are announced. The
          canvas behind them is decorative and aria-hidden. */}
      <div className="intro-text__stage" role="status" aria-live="polite">
        <AnimatePresence>
          {cue >= 0 && (
            <motion.p
              key={cue}
              className="intro-text__cue"
              initial={rest}
              animate={enter}
              // Entering waits for the outgoing line to be most of the way
              // gone. They overlap, but never enough to read as two lines.
              transition={{ duration: reducedMotion ? 0.4 : 0.85, delay: reducedMotion ? 0.2 : 0.3, ease: EASE }}
              exit={{ ...rest, transition: { duration: reducedMotion ? 0.3 : 0.55, ease: EASE } }}
            >
              {INTRO_CUES[cue].text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {hint && (
          <motion.p
            key="hint"
            className="intro-text__hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: EASE }}
          >
            click anywhere
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
