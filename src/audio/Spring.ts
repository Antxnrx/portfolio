/**
 * Damped spring integrator.
 *
 * Raw FFT output is jagged — mapping it straight onto a uniform produces the
 * chattering, snapping look of a cheap visualiser. Everything the shader sees
 * passes through one of these first.
 *
 * `dampingRatio` of 1.0 is critical damping: fastest approach with no
 * overshoot. Slightly under 1.0 keeps a little push in the response, which
 * reads as physical rather than mechanical. Above 1.0 is sluggish.
 *
 * Attack and release are separated because rise and fall want different
 * personalities: a transient should bloom quickly and settle slowly.
 */
export class Spring {
  value: number;

  private velocity = 0;
  private readonly attack: number;
  private readonly dampingRatio: number;
  private readonly release: number;

  constructor(attack: number, dampingRatio = 1, release: number = attack, initial = 0) {
    this.attack = attack;
    this.dampingRatio = dampingRatio;
    this.release = release;
    this.value = initial;
  }

  reset(value = 0): void {
    this.value = value;
    this.velocity = 0;
  }

  update(target: number, dt: number): number {
    const stiffness = target < this.value ? this.release : this.attack;
    const damping = 2 * this.dampingRatio * Math.sqrt(stiffness);

    // Sub-step so a dropped frame can't make the integration explode. Stiff
    // springs are only stable when h is small relative to 1/sqrt(k).
    const steps = Math.min(8, Math.max(1, Math.ceil(dt * 240)));
    const h = dt / steps;

    for (let i = 0; i < steps; i += 1) {
      const acceleration = stiffness * (target - this.value) - damping * this.velocity;
      this.velocity += acceleration * h;
      this.value += this.velocity * h;
    }

    return this.value;
  }
}
