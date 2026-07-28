import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { borderFragmentShader, borderVertexShader } from './shaders/border.glsl';
import type { AudioEngine } from '../audio/AudioEngine';
import { FLOW_BASE_RATE, FLOW_MID_RATE, RETRACT_TAU, SIM_LEVEL } from '../config';

interface GlowBorderProps {
  engine: AudioEngine;
  /** 1 while the intro runs, 0 once it retracts. A ref, so it never re-renders. */
  introTarget: RefObject<number>;
  reducedMotion: boolean;
}

/**
 * Nothing in here touches React state. The audio analyser is pumped and its
 * output written straight into uniforms inside useFrame — a setState per frame
 * would re-render the tree sixty times a second for no reason and would cap
 * the whole thing well below the frame budget.
 *
 * The material is constructed imperatively rather than declared as
 * <shaderMaterial uniforms={...} />, because the declarative form does not
 * hand the GPU the same uniforms object it is given: writes to it land on a
 * copy and every uniform stays at its initial value. Owning the material means
 * material.uniforms is unambiguously the object being mutated below.
 */
export function GlowBorder({ engine, introTarget, reducedMotion }: GlowBorderProps) {
  const size = useThree((state) => state.size);

  const flow = useRef(0);
  const intro = useRef(0);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: borderVertexShader,
        fragmentShader: borderFragmentShader,
        uniforms: {
          uResolution: { value: new THREE.Vector2(1, 1) },
          uFlow: { value: 0 },
          uBass: { value: 0 },
          uMid: { value: 0 },
          uHigh: { value: 0 },
          uDrive: { value: 0 },
          uEnvelope: { value: 0 },
          uGate: { value: 0 },
          uIntro: { value: 0 },
          uReduced: { value: 0 },
        },
        depthTest: false,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  // CSS pixels, not device pixels: the depth constants in the shader are
  // authored in CSS px so the border is the same physical size on any display.
  useEffect(() => {
    material.uniforms.uResolution.value.set(size.width, size.height);
  }, [size.width, size.height, material]);

  useEffect(() => {
    material.uniforms.uReduced.value = reducedMotion ? 1 : 0;
  }, [reducedMotion, material]);

  useFrame((_, delta) => {
    // A tab that has been backgrounded returns one enormous delta; clamping
    // stops it from teleporting the noise field and slamming the springs.
    const dt = Math.min(delta, 0.05);

    engine.update(dt);
    const { bass, mid, high, gate, drive, envelope } = engine.levels;

    if (!reducedMotion) {
      flow.current += dt * (FLOW_BASE_RATE + FLOW_MID_RATE * mid);
    }

    // Exponential ease toward the target. Frame-rate independent, and it can
    // never overshoot — so the retract has no bounce and no hard cut.
    intro.current += (introTarget.current - intro.current) * (1 - Math.exp(-dt / RETRACT_TAU));

    const u = material.uniforms;
    u.uFlow.value = flow.current;
    u.uBass.value = bass;
    u.uMid.value = mid;
    u.uHigh.value = high;
    u.uDrive.value = drive;
    u.uEnvelope.value = envelope;
    u.uGate.value = gate;
    u.uIntro.value = intro.current;

    // Tuning aid: in ?sim mode the live uniform values are readable from the
    // console as `__ember`, which beats guessing at why the border looks wrong.
    if (SIM_LEVEL !== null) {
      (window as unknown as { __ember: unknown }).__ember = u;
    }
  });

  return (
    <mesh frustumCulled={false}>
      {/* 2x2 in clip space — the vertex shader skips projection entirely. */}
      <planeGeometry args={[2, 2]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
