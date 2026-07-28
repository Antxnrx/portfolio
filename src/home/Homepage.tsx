import { motion } from 'framer-motion';
import './Homepage.css';

const EASE = [0.22, 1, 0.36, 1] as const;

interface HomepageProps {
  reducedMotion: boolean;
}

/**
 * A deliberate stub. The intro is the deliverable; this exists so the fade has
 * somewhere to land, and so the transition can be judged against real content
 * rather than an empty div. Replace the whole component when the real site
 * arrives — nothing in the intro depends on what is in here.
 */
export function Homepage({ reducedMotion }: HomepageProps) {
  const rise = reducedMotion ? {} : { y: 14 };

  return (
    <motion.main
      className="home"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 1.2, delay: 0.15, ease: EASE }}
    >
      <div className="home__block">
        <motion.h1
          className="home__name"
          initial={{ opacity: 0, ...rise }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.35, ease: EASE }}
        >
          anton raj singh
        </motion.h1>

        <motion.p
          className="home__line"
          initial={{ opacity: 0, ...rise }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.5, ease: EASE }}
        >
          I build interfaces that behave like objects — considered, responsive
          to touch, and quiet until they need to speak.
        </motion.p>

        <motion.nav
          className="home__nav"
          aria-label="Primary"
          initial={{ opacity: 0, ...rise }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.65, ease: EASE }}
        >
          <a className="home__link" href="#work">
            work
          </a>
          <a className="home__link" href="#about">
            about
          </a>
          <a className="home__link" href="mailto:hello@example.com">
            contact
          </a>
        </motion.nav>
      </div>
    </motion.main>
  );
}
