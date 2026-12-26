import * as THREE from 'three';
import { CameraComfort } from './inputManager';
import { CarTelemetry } from './types';

export type RacingCamMode = 'CHASE' | 'TCAM';

/**
 * RacingCameraRig (per camera-systems + game-feel skills):
 * - Frame-rate-independent exponential smoothing (1 - exp(-rate * dt))
 * - Elastic longitudinal accel pull-back & brake forward shift
 * - Smooth damped heading & eased corner look-ahead (never whips)
 * - Decoupled Trauma-based decaying shake (trauma^2 * multi-freq sin)
 * - Accessibility comfort modes: DYNAMIC / COMFORT (anti-motion-sickness) / NO_SHAKE
 */
export class RacingCameraRig {
  private camHeading = 0;
  private camLookLead = 0;
  private camLongOffset = 0;
  private camInitialized = false;
  private readonly camTarget = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly camLookCurrent = new THREE.Vector3();

  // Decaying Trauma Shake (game-feel skill)
  private trauma = 0;
  private shakeTime = 0;

  public reset(heading: number): void {
    this.camHeading = heading;
    this.camLookLead = 0;
    this.camLongOffset = 0;
    this.trauma = 0;
    this.camInitialized = false;
  }

  public addTrauma(amount: number): void {
    if (amount <= 0) return;
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  public update(opts: {
    camera: THREE.PerspectiveCamera;
    carPos: THREE.Vector3;
    carHeading: number;
    telemetry: CarTelemetry;
    mode: RacingCamMode;
    comfort: CameraComfort;
    dt: number;
  }): void {
    const { camera, carPos, carHeading, telemetry, mode, comfort, dt } = opts;

    // 1. Consume one-shot impact trauma + continuous small-tier kerb/slip rumble
    if (telemetry.impactTrauma > 0) {
      this.addTrauma(telemetry.impactTrauma);
      telemetry.impactTrauma = 0;
    }
    const continuousRumble = Math.min(0.32, telemetry.cameraShake * 0.28);
    if (continuousRumble > this.trauma) {
      this.trauma = THREE.MathUtils.lerp(this.trauma, continuousRumble, 1 - Math.exp(-12 * dt));
    } else {
      this.trauma = Math.max(0, this.trauma - 1.65 * dt);
    }

    // 2. Smooth yaw follow (car rotates calmly inside frame before camera glides behind)
    const headingRate = mode === 'CHASE' ? (comfort === 'COMFORT' ? 3.2 : 3.9) : 8.5;
    const headingDiff = Math.atan2(
      Math.sin(carHeading - this.camHeading),
      Math.cos(carHeading - this.camHeading)
    );
    this.camHeading += headingDiff * (1 - Math.exp(-headingRate * dt));

    // 3. Elastic longitudinal accel pull-back / brake forward shift
    const elasticScale = comfort === 'COMFORT' ? 0.35 : 1.0;
    const targetLongOffset =
      mode === 'CHASE'
        ? THREE.MathUtils.clamp(telemetry.longAccel * 0.036, -0.7, 0.85) * elasticScale
        : 0;
    this.camLongOffset += (targetLongOffset - this.camLongOffset) * (1 - Math.exp(-4.5 * dt));

    const backX = -Math.sin(this.camHeading);
    const backZ = -Math.cos(this.camHeading);
    const leftX = Math.cos(this.camHeading);
    const leftZ = -Math.sin(this.camHeading);

    const baseDist = mode === 'CHASE' ? 9.2 : 3.2;
    const dist = baseDist + this.camLongOffset;
    const height = mode === 'CHASE' ? 3.45 : 2.1;

    // 4. Compute Trauma^2 sinusoidal shake offset (never mutates base follow state)
    this.shakeTime += dt * 32;
    const shakeStrength = comfort === 'NO_SHAKE' ? 0 : comfort === 'COMFORT' ? 0.35 : 1.0;
    const shakeMag = this.trauma * this.trauma * shakeStrength;
    const shakeLat = Math.sin(this.shakeTime * 1.7) * 0.22 * shakeMag;
    const shakeY = Math.sin(this.shakeTime * 2.3) * 0.16 * shakeMag;

    this.camTarget.set(
      carPos.x + backX * dist + leftX * shakeLat,
      carPos.y + height + shakeY,
      carPos.z + backZ * dist + leftZ * shakeLat
    );

    if (!this.camInitialized) {
      camera.position.copy(this.camTarget);
    } else {
      const posAlpha = 1 - Math.exp(-(mode === 'CHASE' ? 8.5 : 16.0) * dt);
      camera.position.lerp(this.camTarget, posAlpha);
    }

    // 5. Eased corner look-ahead (disabled/reduced in COMFORT mode)
    const leadMax = mode === 'CHASE' ? (comfort === 'COMFORT' ? 0.45 : 1.25) : 0.55;
    const targetLead = telemetry.wheelNorm * leadMax;
    this.camLookLead += (targetLead - this.camLookLead) * (1 - Math.exp(-3.2 * dt));

    this.camLook.set(
      carPos.x - backX * 13 + leftX * this.camLookLead,
      carPos.y + 1.1 + shakeY * 0.4,
      carPos.z - backZ * 13 + leftZ * this.camLookLead
    );

    if (!this.camInitialized) {
      this.camLookCurrent.copy(this.camLook);
      this.camInitialized = true;
    } else {
      this.camLookCurrent.lerp(this.camLook, 1 - Math.exp(-9.5 * dt));
    }
    camera.lookAt(this.camLookCurrent);

    // 6. Dynamic Speed & DRS FOV (reduced in COMFORT mode to prevent motion sickness)
    const fovScale = comfort === 'COMFORT' ? 0.38 : 1.0;
    const targetFov =
      58 +
      (Math.min(18, (telemetry.speedKmh / 315) * 16) + (telemetry.drsActive ? 4.2 : 0)) * fovScale;
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-5.8 * dt));
    camera.updateProjectionMatrix();
  }
}
