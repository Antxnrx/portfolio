import { AnimatePresence, motion } from 'framer-motion';
import Lenis from 'lenis';
import { useEffect, useRef, useState, useCallback } from 'react';
import gsap from 'gsap';

const INTRO_DURATION = 10;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const easings = {
  intro: [0.22, 1, 0.36, 1] as const,
  exit: [0.55, 0, 0.1, 1] as const,
};

function usePrefersReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  return reducedMotion;
}

function useLenis(enabled: boolean) {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
      lerp: 0.09,
    });

    let frame = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      frame = window.requestAnimationFrame(raf);
    };

    frame = window.requestAnimationFrame(raf);
    return () => {
      window.cancelAnimationFrame(frame);
      lenis.destroy();
    };
  }, [enabled]);
}

function useIntroController(reducedMotion: boolean) {
  const [introComplete, setIntroComplete] = useState(reducedMotion);
  const [introRunning, setIntroRunning] = useState(!reducedMotion);
  const progressRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef(0);
  const timerIdsRef = useRef<number[]>([]);

  useEffect(() => {
    if (reducedMotion) {
      setIntroComplete(true);
      setIntroRunning(false);
    }
  }, [reducedMotion]);

  const stopTimers = useCallback(() => {
    timerIdsRef.current.forEach((timerId) => window.clearTimeout(timerId));
    timerIdsRef.current = [];
  }, []);

  useEffect(() => {
    if (!introRunning) {
      return;
    }

    stopTimers();

    const completeTimer = window.setTimeout(() => {
      setIntroRunning(false);
      setIntroComplete(true);
      progressRef.current = 1;
    }, INTRO_DURATION * 1000);
    timerIdsRef.current.push(completeTimer);

    return () => stopTimers();
  }, [introRunning, stopTimers]);

  const startAudio = useCallback(() => {
    if (audioContextRef.current) {
      return;
    }

    const AudioContextCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      return;
    }

    const context = new AudioContextCtor();
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.86;

    const masterGain = context.createGain();
    masterGain.gain.value = 0;

    const lowFilter = context.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 180;

    const bandFilter = context.createBiquadFilter();
    bandFilter.type = 'bandpass';
    bandFilter.frequency.value = 820;
    bandFilter.Q.value = 0.7;

    const highFilter = context.createBiquadFilter();
    highFilter.type = 'highpass';
    highFilter.frequency.value = 2500;

    const shimmerOsc = context.createOscillator();
    shimmerOsc.type = 'sine';
    shimmerOsc.frequency.value = 420;

    const droneOsc = context.createOscillator();
    droneOsc.type = 'triangle';
    droneOsc.frequency.value = 58;

    const textureOsc = context.createOscillator();
    textureOsc.type = 'sine';
    textureOsc.frequency.value = 125;

    const shimmerGain = context.createGain();
    shimmerGain.gain.value = 0.012;
    const droneGain = context.createGain();
    droneGain.gain.value = 0.04;
    const textureGain = context.createGain();
    textureGain.gain.value = 0.03;

    shimmerOsc.connect(highFilter).connect(shimmerGain).connect(masterGain);
    droneOsc.connect(lowFilter).connect(droneGain).connect(masterGain);
    textureOsc.connect(bandFilter).connect(textureGain).connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(context.destination);

    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < channel.length; index++) {
      const phase = index / channel.length;
      const fade = Math.sin(phase * Math.PI);
      channel[index] = (Math.random() * 2 - 1) * 0.035 * fade;
    }

    const noiseSource = context.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;
    noiseSource.connect(bandFilter);

    shimmerOsc.start();
    droneOsc.start();
    textureOsc.start();
    noiseSource.start();

    audioContextRef.current = context;
    masterGainRef.current = masterGain;
    analyserRef.current = analyser;

    gsap.to(masterGain.gain, { value: 0.45, duration: 1.2, ease: 'power2.out' });
    window.setTimeout(() => {
      gsap.to(masterGain.gain, { value: 0, duration: 1.4, ease: 'power2.in' });
    }, (INTRO_DURATION - 1.5) * 1000);
  }, []);

  useEffect(() => {
    const onUserGesture = () => {
      if (audioContextRef.current?.state === 'suspended') {
        void audioContextRef.current.resume();
      }

      startAudio();
    };

    window.addEventListener('pointerdown', onUserGesture, { passive: true });
    window.addEventListener('keydown', onUserGesture);

    return () => {
      window.removeEventListener('pointerdown', onUserGesture);
      window.removeEventListener('keydown', onUserGesture);
    };
  }, [startAudio]);

  useEffect(() => {
    if (!introRunning) {
      return;
    }

    const tick = (time: number) => {
      if (startedAtRef.current === null) {
        startedAtRef.current = time;
      }

      const elapsed = (time - startedAtRef.current) / 1000;
      progressRef.current = clamp01(elapsed / INTRO_DURATION);

      animationFrameRef.current = window.requestAnimationFrame(tick);
    };

    animationFrameRef.current = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animationFrameRef.current);
  }, [introRunning]);

  const replayIntro = useCallback(() => {
    setIntroComplete(false);
    setIntroRunning(true);
    startedAtRef.current = null;
    progressRef.current = 0;
    stopTimers();

    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
      analyserRef.current = null;
      masterGainRef.current = null;
    }
  }, [stopTimers]);

  const skipIntro = useCallback(() => {
    setIntroRunning(false);
    setIntroComplete(true);
    progressRef.current = 1;
    stopTimers();

    if (masterGainRef.current) {
      gsap.to(masterGainRef.current.gain, { value: 0, duration: 0.45, ease: 'power2.out' });
    }
  }, [stopTimers]);

  return {
    introComplete,
    introRunning,
    progressRef,
    replayIntro,
    skipIntro,
    startAudio,
  };
}

function HomeSections({ onReplay, introComplete }: { onReplay: () => void; introComplete: boolean }) {
  return (
    <motion.main
      className="home-shell"
      initial={false}
      animate={{ opacity: introComplete ? 1 : 0, y: introComplete ? 0 : 24 }}
      transition={{ duration: 1.1, ease: easings.exit }}
      aria-hidden={!introComplete}
    >
      <header className="top-bar">
        <div className="brand">
          <span>Anton Raj Singh</span>
          <span>Creative Developer</span>
        </div>
        <nav>
          <a href="#work">Work</a>
          <a href="#about">About</a>
          <a href="#contact">Contact</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <p className="eyebrow">Cinematic portfolio intro concept</p>
        <h2>Luxury motion. Minimal interface. A border that feels alive.</h2>
        <p className="hero-copy">
          The opening sequence is timeline-driven, GPU-accelerated, and designed to feel like a concert beginning rather than a website loading.
        </p>
        <div className="hero-actions">
          <a href="#work" className="primary-link">
            View selected work
          </a>
          <button type="button" onClick={onReplay} className="secondary-link">
            Replay Intro
          </button>
        </div>
      </section>

      <section className="content-grid" id="work">
        <article>
          <span>01</span>
          <h3>Border System</h3>
          <p>Organic edge displacement, procedural noise, and bloom tuned to stay elegant on a black field.</p>
        </article>
        <article>
          <span>02</span>
          <h3>Sound Design</h3>
          <p>Ambient synthesis with frequency bands mapped to bloom width, shimmer, and retract timing.</p>
        </article>
        <article>
          <span>03</span>
          <h3>Motion Language</h3>
          <p>Framer Motion and GSAP orchestrate the text sequence and the 10-second exit like a scene change.</p>
        </article>
      </section>

      <section className="about-panel" id="about">
        <p>Designed for premium creative presentations, product launches, and immersive portfolio storytelling.</p>
      </section>

      <footer className="footer" id="contact">
        <span>Available for concept work, art direction, and frontend systems.</span>
        <a href="mailto:hello@example.com">hello@example.com</a>
      </footer>
    </motion.main>
  );
}

export default function App() {
  const reducedMotion = usePrefersReducedMotion();
  const { introComplete, introRunning, progressRef, replayIntro, skipIntro, startAudio } = useIntroController(reducedMotion);

  useLenis(introComplete);

  useEffect(() => {
    if (!reducedMotion) {
      startAudio();
    }
  }, [reducedMotion, startAudio]);

  const showIntro = !introComplete;

  return (
    <div className="app-shell">
      <div className="black-field" />
      {showIntro ? (
        <div className="intro-stage intro-stage--empty">
          <button type="button" className="skip-button" onClick={skipIntro}>
            Skip Intro →
          </button>
        </div>
      ) : null}
      <HomeSections onReplay={replayIntro} introComplete={introComplete} />
    </div>
  );
}