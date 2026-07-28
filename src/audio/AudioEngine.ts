import { Spring } from './Spring';
import { FREEZE_SIM, SIM_LEVEL, type AudioSource } from '../config';

export interface AudioLevels {
  /** 20-200Hz. */
  bass: number;
  /** 200-2000Hz. Drives how much the inner edge writhes. */
  mid: number;
  /** 2k-16kHz. Drives outer rim brightness and shimmer. */
  high: number;
  /** Audio presence, 0-1. Zero means silence, which means a black screen. */
  gate: number;
  /**
   * Weighted bass+mid blend. This, not bass alone, is what drives how far the
   * border reaches inward.
   *
   * The brief specified bass-only, and for a mastered music track that is the
   * right call. But a voice into a laptop mic carries almost nothing below
   * 200Hz — the fundamental sits around 100-180Hz and the mic's own high-pass
   * takes most of what is left — so bass-only leaves speech barely moving the
   * border. Mid carries the energy that is actually present.
   */
  drive: number;
  /**
   * Slow-following version of `drive`. Used only for feature scale, where the
   * fast spring would make the noise field visibly zoom on every syllable.
   */
  envelope: number;
}

interface BandSpec {
  lo: number;
  hi: number;
  /** Bands do not carry equal energy; highs need far more lift than bass. */
  gain: number;
  /** Subtracted before gain, to keep the analyser's own noise floor out. */
  floor: number;
}

const BANDS: Record<'bass' | 'mid' | 'high', BandSpec> = {
  bass: { lo: 20, hi: 200, gain: 1.95, floor: 0.09 },
  mid: { lo: 200, hi: 2000, gain: 2.55, floor: 0.06 },
  high: { lo: 2000, hi: 16000, gain: 4.3, floor: 0.035 },
};

/**
 * How `drive` is mixed. Deliberately sums past 1.0 so material with both bass
 * and mids saturates, while either one alone still moves the border a long way.
 */
const DRIVE_BASS = 0.6;
const DRIVE_MID = 0.55;

/**
 * Hysteresis on the silence gate. One threshold would chatter on room tone
 * sitting right at the boundary; two means it has to genuinely cross.
 */
const GATE_OPEN = 0.012;
const GATE_CLOSE = 0.006;

const FFT_SIZE = 2048;

export class AudioEngine {
  readonly levels: AudioLevels = { bass: 0, mid: 0, high: 0, gate: 0, drive: 0, envelope: 0 };

  /** True once a source is connected and producing data. */
  get active(): boolean {
    return this.analyser !== null || SIM_LEVEL !== null;
  }

  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private element: HTMLAudioElement | null = null;
  private booting: Promise<void> | null = null;

  private freqData = new Uint8Array(0);
  private timeData = new Uint8Array(0);
  private gateOpen = false;
  private simTime = 0;

  private readonly springs = {
    // A little under critical: bass keeps some push, which reads as physical.
    bass: new Spring(110, 0.85, 55),
    mid: new Spring(55, 1, 35),
    high: new Spring(180, 1, 90),
    // Fast to open, slow to close: the glow blooms on a transient and dies
    // down over roughly half a second rather than cutting out.
    gate: new Spring(200, 1, 26),
    // Very slow on purpose. This one only sets the size of the noise features,
    // and at any faster setting the field visibly zooms on every syllable.
    envelope: new Spring(14, 1, 7),
  };

  /** Idempotent — safe to call from a handler that may fire more than once. */
  start(source: AudioSource): Promise<void> {
    if (SIM_LEVEL !== null) return Promise.resolve(); // synthetic signal, no device
    this.booting ??= this.boot(source);
    return this.booting;
  }

  private async boot(source: AudioSource): Promise<void> {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor({ latencyHint: 'interactive' });
    this.ctx = ctx;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    // The analyser's own smoothing is light; the springs do the real work and
    // stacking too much here just adds latency.
    analyser.smoothingTimeConstant = 0.72;
    analyser.minDecibels = -92;
    analyser.maxDecibels = -18;

    if (source.kind === 'mic') {
      const stream = await navigator.mediaDevices.getUserMedia({
        // All three processors fight the effect: they flatten dynamics, which
        // is exactly the signal the border is reading.
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.stream = stream;
      ctx.createMediaStreamSource(stream).connect(analyser);
      // Deliberately NOT connected to the destination — that is a feedback loop.
    } else {
      const element = new Audio(source.url);
      element.crossOrigin = 'anonymous';
      element.loop = source.loop ?? true;
      element.volume = source.volume ?? 1;
      this.element = element;

      ctx.createMediaElementSource(element).connect(analyser);
      analyser.connect(ctx.destination); // file playback has to be audible
      await element.play();
    }

    await ctx.resume();

    this.freqData = new Uint8Array(analyser.frequencyBinCount);
    this.timeData = new Uint8Array(analyser.fftSize);
    this.analyser = analyser;
  }

  /** Call once per animation frame, before reading `levels`. */
  update(dt: number): void {
    if (SIM_LEVEL !== null) {
      this.updateSimulated(SIM_LEVEL, dt);
      return;
    }

    const { analyser, ctx } = this;

    if (!analyser || !ctx) {
      // No source: everything decays to zero and the screen goes black.
      this.levels.bass = this.springs.bass.update(0, dt);
      this.levels.mid = this.springs.mid.update(0, dt);
      this.levels.high = this.springs.high.update(0, dt);
      this.levels.gate = this.springs.gate.update(0, dt);
      this.deriveDrive(dt);
      return;
    }

    analyser.getByteFrequencyData(this.freqData);
    analyser.getByteTimeDomainData(this.timeData);

    // Silence detection runs on the time domain, not the spectrum. A byte FFT
    // has a floor that never quite reaches zero; RMS of the waveform does.
    let sumSquares = 0;
    for (let i = 0; i < this.timeData.length; i += 1) {
      const sample = (this.timeData[i] - 128) / 128;
      sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / this.timeData.length);

    if (this.gateOpen ? rms < GATE_CLOSE : rms > GATE_OPEN) {
      this.gateOpen = !this.gateOpen;
    }
    const gateTarget = this.gateOpen ? Math.min(1, (rms - GATE_CLOSE) / (GATE_OPEN * 2.2)) : 0;

    const binHz = ctx.sampleRate / analyser.fftSize;
    const gate = this.springs.gate.update(gateTarget, dt);

    this.levels.gate = gate;
    this.levels.bass = this.springs.bass.update(this.band(BANDS.bass, binHz) * gate, dt);
    this.levels.mid = this.springs.mid.update(this.band(BANDS.mid, binHz) * gate, dt);
    this.levels.high = this.springs.high.update(this.band(BANDS.high, binHz) * gate, dt);
    this.deriveDrive(dt);
  }

  /**
   * Bass and mid are already spring-smoothed, so the blend inherits that and
   * needs no smoothing of its own. Only the envelope gets its own, much slower
   * spring.
   */
  private deriveDrive(dt: number): void {
    const drive = Math.min(1, DRIVE_BASS * this.levels.bass + DRIVE_MID * this.levels.mid);
    this.levels.drive = drive;
    this.levels.envelope = this.springs.envelope.update(drive, dt);
  }

  /**
   * Synthetic signal for `?sim=`. Three oscillators on unrelated periods so
   * the bands drift in and out of phase the way real material does, rather
   * than pumping together — which would hide exactly the bugs this is for.
   * Everything still runs through the same springs as live audio.
   */
  private updateSimulated(level: number, dt: number): void {
    this.simTime += dt;
    const t = FREEZE_SIM ? 12 : this.simTime;

    const bass = level * (0.62 + 0.38 * Math.sin(t * 0.9) * Math.sin(t * 0.31 + 1.7));
    const mid = level * (0.55 + 0.45 * Math.sin(t * 1.7 + 0.6));
    const high = level * (0.45 + 0.55 * Math.abs(Math.sin(t * 3.1)));

    this.levels.gate = this.springs.gate.update(level > 0 ? 1 : 0, dt);
    this.levels.bass = this.springs.bass.update(bass, dt);
    this.levels.mid = this.springs.mid.update(mid, dt);
    this.levels.high = this.springs.high.update(high, dt);
    this.deriveDrive(dt);
  }

  /**
   * Mean is stable but mushy; peak is responsive but twitchy. The blend keeps
   * a band alive on a narrow transient without letting one bin drive it.
   */
  private band({ lo, hi, gain, floor }: BandSpec, binHz: number): number {
    const data = this.freqData;
    const start = Math.max(1, Math.floor(lo / binHz));
    const end = Math.min(data.length - 1, Math.ceil(hi / binHz));

    if (end < start) return 0;

    let sum = 0;
    let peak = 0;
    for (let i = start; i <= end; i += 1) {
      const v = data[i];
      sum += v;
      if (v > peak) peak = v;
    }

    const mean = sum / (end - start + 1) / 255;
    const raw = 0.62 * mean + 0.38 * (peak / 255);

    return Math.min(1, Math.max(0, (raw - floor) / (1 - floor)) * gain);
  }

  /** Releases the microphone. Call when the effect is done with. */
  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;

    this.element?.pause();
    this.element = null;

    void this.ctx?.close();
    this.ctx = null;
    this.analyser = null;
    this.booting = null;
    this.gateOpen = false;

    Object.values(this.springs).forEach((spring) => spring.reset());
    this.levels.bass = 0;
    this.levels.mid = 0;
    this.levels.high = 0;
    this.levels.gate = 0;
    this.levels.drive = 0;
    this.levels.envelope = 0;
  }
}
