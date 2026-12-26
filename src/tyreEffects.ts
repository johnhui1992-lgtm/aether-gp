import * as THREE from 'three';
import { CarTelemetry } from './types';

interface Particle {
  active: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
}

/**
 * Pooled 3D Tyre Smoke & Contact Spark VFX (per game-feel skill):
 * - Zero per-frame allocations (180 pooled particles)
 * - Front tyre smoke on heavy brake lockup / understeer scrub
 * - Rear tyre smoke on traction breakaway / wheelspin
 * - Golden contact sparks on wall scrape or rival collision
 */
export class TyreEffects {
  public readonly points: THREE.Points;
  private readonly count = 180;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly pool: Particle[] = [];
  private cursor = 0;
  private emitTimer = 0;

  constructor() {
    this.positions = new Float32Array(this.count * 3);
    this.colors = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) {
      this.positions[i * 3 + 1] = -9999;
      this.pool.push({
        active: false,
        age: 0,
        maxAge: 0.5,
        vx: 0,
        vy: 0,
        vz: 0,
        r: 1,
        g: 1,
        b: 1,
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const tex = this.createSoftPuffTexture();
    const mat = new THREE.PointsMaterial({
      size: 1.55,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  public clear(): void {
    for (let i = 0; i < this.count; i++) {
      this.pool[i].active = false;
      this.positions[i * 3 + 1] = -9999;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  public update(opts: {
    carPos: THREE.Vector3;
    carHeading: number;
    speed: number;
    telemetry: CarTelemetry;
    rivals?: Array<{ position: THREE.Vector3; heading: number; speed: number }>;
    dt: number;
  }): void {
    const { carPos, carHeading, speed, telemetry, rivals, dt } = opts;

    const fwdX = Math.sin(carHeading);
    const fwdZ = Math.cos(carHeading);
    const rightX = Math.cos(carHeading);
    const rightZ = -Math.sin(carHeading);

    this.emitTimer += dt;
    const absSpeed = Math.abs(speed);

    // Emit tyre smoke / lockup / sparks / wet spray at ~45 Hz max
    if (this.emitTimer >= 0.022 && absSpeed > 8 && !telemetry.isRolledOver) {
      this.emitTimer = 0;

      // Wet-weather rooster-tail spray behind player rear wheels & nearby rival cars!
      if (telemetry.weather === 'RAIN' && absSpeed > 18) {
        const sprayScale = Math.min(1, absSpeed / 75);
        for (const side of [-0.88, 0.88]) {
          this.spawn(
            carPos.x - fwdX * 2.1 + rightX * side,
            carPos.y + 0.35 + Math.random() * 0.25,
            carPos.z - fwdZ * 2.1 + rightZ * side,
            -fwdX * (absSpeed * 0.22) + (Math.random() - 0.5) * 1.4,
            1.6 + sprayScale * 1.9 + Math.random() * 0.8,
            -fwdZ * (absSpeed * 0.22) + (Math.random() - 0.5) * 1.4,
            0.34 + sprayScale * 0.16,
            0.78,
            0.88,
            0.96
          );
        }
        if (rivals) {
          let emitted = 0;
          for (const r of rivals) {
            if (emitted >= 3 || r.speed < 22) continue;
            const dx = r.position.x - carPos.x;
            const dz = r.position.z - carPos.z;
            if (dx * dx + dz * dz < 2200) {
              const rfx = Math.sin(r.heading);
              const rfz = Math.cos(r.heading);
              this.spawn(
                r.position.x - rfx * 2.3 + (Math.random() - 0.5) * 1.2,
                r.position.y + 0.45,
                r.position.z - rfz * 2.3 + (Math.random() - 0.5) * 1.2,
                -rfx * 6.0,
                2.2 + Math.random() * 1.0,
                -rfz * 6.0,
                0.38,
                0.76,
                0.86,
                0.95
              );
              emitted++;
            }
          }
        }
      }

      // Front brake lockup or heavy understeer push -> white/cool-grey front tyre puffs
      if (telemetry.brakeLockup || telemetry.understeerSlip > 0.24) {
        const dense = telemetry.brakeLockup;
        for (const side of [-0.95, 0.95]) {
          this.spawn(
            carPos.x + fwdX * 1.55 + rightX * side,
            carPos.y + 0.16,
            carPos.z + fwdZ * 1.55 + rightZ * side,
            -fwdX * 3.5 + (Math.random() - 0.5) * 1.8,
            1.1 + Math.random() * 0.9,
            -fwdZ * 3.5 + (Math.random() - 0.5) * 1.8,
            dense ? 0.55 : 0.36,
            0.92,
            0.94,
            0.98
          );
        }
      }

      // Rear wheelspin -> warm grey-white rear tyre smoke
      if (telemetry.wheelspin) {
        for (const side of [-0.98, 0.98]) {
          this.spawn(
            carPos.x - fwdX * 1.65 + rightX * side,
            carPos.y + 0.16,
            carPos.z - fwdZ * 1.65 + rightZ * side,
            -fwdX * 5.0 + (Math.random() - 0.5) * 2.0,
            1.3 + Math.random() * 1.0,
            -fwdZ * 5.0 + (Math.random() - 0.5) * 2.0,
            0.48,
            0.88,
            0.90,
            0.92
          );
        }
      }

      // Kerb dust or wall/car contact golden sparks!
      if (telemetry.carContactFlash > 0.25 || telemetry.impactTrauma > 0.25) {
        for (let s = 0; s < 4; s++) {
          this.spawn(
            carPos.x + (Math.random() - 0.5) * 1.8,
            carPos.y + 0.45,
            carPos.z + (Math.random() - 0.5) * 2.2,
            -fwdX * (absSpeed * 0.25) + (Math.random() - 0.5) * 7.5,
            2.4 + Math.random() * 3.0,
            -fwdZ * (absSpeed * 0.25) + (Math.random() - 0.5) * 7.5,
            0.32,
            1.0,
            0.82,
            0.28
          );
        }
      } else if (telemetry.offTrack && absSpeed > 14) {
        for (const side of [-0.95, 0.95]) {
          this.spawn(
            carPos.x - fwdX * 1.6 + rightX * side,
            carPos.y + 0.14,
            carPos.z - fwdZ * 1.6 + rightZ * side,
            -fwdX * 3.0 + (Math.random() - 0.5) * 2.2,
            1.2 + Math.random() * 1.2,
            -fwdZ * 3.0 + (Math.random() - 0.5) * 2.2,
            0.42,
            0.78,
            0.72,
            0.58
          );
        }
      }
    }

    // Integrate active particles
    let anyDirty = false;
    for (let i = 0; i < this.count; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      anyDirty = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.positions[i * 3 + 1] = -9999;
        continue;
      }
      this.positions[i * 3] += p.vx * dt;
      this.positions[i * 3 + 1] += p.vy * dt;
      this.positions[i * 3 + 2] += p.vz * dt;
      p.vy *= 0.96;

      const fade = 1 - p.age / p.maxAge;
      this.colors[i * 3] = p.r * fade;
      this.colors[i * 3 + 1] = p.g * fade;
      this.colors[i * 3 + 2] = p.b * fade;
    }

    if (anyDirty) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    r: number,
    g: number,
    b: number
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    const p = this.pool[i];
    p.active = true;
    p.age = 0;
    p.maxAge = maxAge;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.r = r;
    p.g = g;
    p.b = b;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    this.colors[i * 3] = r;
    this.colors[i * 3 + 1] = g;
    this.colors[i * 3 + 2] = b;
  }

  private createSoftPuffTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }
}
