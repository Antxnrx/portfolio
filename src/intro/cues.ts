export interface Cue {
  /** Authored lowercase on purpose — this is copy, not a text-transform. */
  text: string;
  /** Seconds from the first interaction. */
  at: number;
}

/**
 * The ten seconds. Spacing is uneven by design: the opening two land quickly,
 * the middle pair get room to be read, and the name holds longest before the
 * border pulls back.
 */
export const INTRO_CUES: Cue[] = [
  { text: 'hello.', at: 0 },
  { text: 'welcome.', at: 1.85 },
  { text: 'crafted with code.', at: 3.55 },
  { text: 'designed with intention.', at: 5.35 },
  { text: 'anton raj singh', at: 7.3 },
];
