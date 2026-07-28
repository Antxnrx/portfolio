import type { RefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';
import { GlowBorder } from './GlowBorder';
import type { AudioEngine } from '../audio/AudioEngine';

interface BorderCanvasProps {
  engine: AudioEngine;
  introTarget: RefObject<number>;
  reducedMotion: boolean;
}

export function BorderCanvas({ engine, introTarget, reducedMotion }: BorderCanvasProps) {
  return (
    <Canvas
      aria-hidden="true"
      // R3F's wrapper defaults to position: relative. The glow has to be pinned
      // to the viewport; the text layer stacks over it on --z-text.
      style={{ position: 'absolute', inset: 0 }}
      // There is no geometry to alias here, only a gradient, so MSAA buys
      // nothing. Beyond 2x the extra pixels are invisible and expensive.
      dpr={[1, 2]}
      gl={{
        antialias: false,
        alpha: false,
        stencil: false,
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 1);
        // The ramp is authored in sRGB and must reach the display untouched.
        gl.toneMapping = THREE.NoToneMapping;
      }}
    >
      <GlowBorder engine={engine} introTarget={introTarget} reducedMotion={reducedMotion} />

      {/* Just enough to soften the outer edge into the black. Any more and the
          bloom halo lifts the centre of the screen, which the brief forbids. */}
      <EffectComposer enableNormalPass={false} multisampling={0}>
        <Bloom
          // Restrained on purpose. Bloom adds *cream* light, so any generosity
          // here lifts green across the whole band and quietly converts the
          // ember ramp into mustard — measurably, not just to taste. The high
          // threshold keeps it on the hot rim, which is the only place it helps.
          intensity={0.3}
          luminanceThreshold={0.7}
          luminanceSmoothing={0.25}
          radius={0.3}
          mipmapBlur
        />
      </EffectComposer>
    </Canvas>
  );
}
