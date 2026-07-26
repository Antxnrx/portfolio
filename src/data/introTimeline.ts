export type IntroTimelineFrame = {
  time: number;
  bass: number;
  mid: number;
  high: number;
  glow: number;
  retract: number;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const pulse = (time: number, frequency: number, phase: number, power = 1) => {
  const wave = Math.sin(time * frequency + phase) * 0.5 + 0.5;
  return Math.pow(wave, power);
};

const timelineAt = (time: number): IntroTimelineFrame => {
  const intro = clamp01(time / 10);
  const swell = smoothstep(0.1, 2.3, time);
  const decay = 1 - smoothstep(8.2, 10, time);
  const bass = 0.08 + swell * 0.32 + pulse(time, 1.18, 0.2, 3.1) * 0.24 + pulse(time, 0.33, 1.1, 2.2) * 0.12;
  const mid = 0.08 + swell * 0.22 + pulse(time, 0.68, 2.4, 1.6) * 0.18 + Math.sin(time * 2.1 + 0.7) * 0.05;
  const high = 0.04 + intro * 0.1 + pulse(time, 4.3, 0.8, 5.0) * 0.12 + pulse(time, 7.1, 2.2, 6.0) * 0.08;
  const glow = clamp01(0.16 + bass * 0.56 + mid * 0.24);

  return {
    time,
    bass: clamp01(bass),
    mid: clamp01(mid),
    high: clamp01(high),
    glow,
    retract: clamp01(1 - decay),
  };
};

export const introTimeline: IntroTimelineFrame[] = Array.from({ length: 601 }, (_, index) => timelineAt((index / 600) * 10));

export const sampleIntroTimeline = (time: number): IntroTimelineFrame => {
  if (time <= 0) {
    return introTimeline[0];
  }

  if (time >= 10) {
    return introTimeline[introTimeline.length - 1];
  }

  const position = (time / 10) * (introTimeline.length - 1);
  const leftIndex = Math.floor(position);
  const rightIndex = Math.min(introTimeline.length - 1, leftIndex + 1);
  const mix = position - leftIndex;
  const left = introTimeline[leftIndex];
  const right = introTimeline[rightIndex];

  return {
    time,
    bass: left.bass + (right.bass - left.bass) * mix,
    mid: left.mid + (right.mid - left.mid) * mix,
    high: left.high + (right.high - left.high) * mix,
    glow: left.glow + (right.glow - left.glow) * mix,
    retract: left.retract + (right.retract - left.retract) * mix,
  };
};