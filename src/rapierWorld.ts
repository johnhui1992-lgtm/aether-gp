import type RAPIERType from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { SkyCircuit } from './track';

/**
 * Dedicated Rapier 3D PhysicsWorld module (per physics-engine-selection.md):
 * - Lazily loads @dimforge/rapier3d-compat in the background so first paint is instant
 * - Builds simplified primitive ground & guardrail colliders along the SkyCircuit spline
 * - Owns a CCD-enabled dynamic RigidBody for the player's car during real 3D rollovers & crashes
 * - Keeps cleanly separated from Three.js rendering; transforms sync in one place.
 */
export class RapierPhysicsWorld {
  public ready = false;
  private rapier: typeof RAPIERType | null = null;
  private world: RAPIERType.World | null = null;
  private carBody: RAPIERType.RigidBody | null = null;
  private isDynamicActive = false;

  public async init(circuit: SkyCircuit): Promise<boolean> {
    try {
      const mod = await import('@dimforge/rapier3d-compat');
      const RAPIER = mod.default;
      await RAPIER.init();
      this.rapier = RAPIER;
      this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
      this.buildCircuitColliders(circuit);
      this.createPlayerBody();
      this.ready = true;
      return true;
    } catch {
      this.ready = false;
      return false;
    }
  }

  private buildCircuitColliders(circuit: SkyCircuit): void {
    const RAPIER = this.rapier;
    if (!this.world || !RAPIER) return;
    const segments = 144;
    const segLen = (circuit.totalLength / segments) * 1.08;
    const roadHalfW = circuit.trackWidth * 0.5 + 3.2;
    const pitHalfExtra = 4.5;
    const q = new THREE.Quaternion();
    const euler = new THREE.Euler();

    for (let i = 0; i < segments; i++) {
      const t = i / segments;
      const s = circuit.getSampleAt(t);
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      euler.set(0, yaw, 0, 'YXZ');
      q.setFromEuler(euler);

      const inPit = circuit.isInPitWindow(t);
      const halfW = inPit ? roadHalfW + pitHalfExtra : roadHalfW;
      const centerOffset = inPit ? pitHalfExtra * 0.5 : 0;
      const center = s.point.clone().addScaledVector(s.normal, centerOffset);

      // Static road deck slab
      const deckDesc = RAPIER.ColliderDesc.cuboid(halfW, 0.5, segLen * 0.5)
        .setTranslation(center.x, center.y - 0.5, center.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setFriction(0.65)
        .setRestitution(0.18);
      this.world.createCollider(deckDesc);

      // Left & Right Stone Guardrails so a tumbling car stays on the sky-viaduct!
      const leftWallPos = s.point.clone().addScaledVector(s.normal, -(circuit.trackWidth * 0.5 + 2.6));
      const rightWallOffset = inPit ? circuit.getPitLaneCenterOffset() + 3.6 : circuit.trackWidth * 0.5 + 2.6;
      const rightWallPos = s.point.clone().addScaledVector(s.normal, rightWallOffset);

      for (const wp of [leftWallPos, rightWallPos]) {
        const wallDesc = RAPIER.ColliderDesc.cuboid(0.55, 2.6, segLen * 0.5)
          .setTranslation(wp.x, wp.y + 1.8, wp.z)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
          .setFriction(0.35)
          .setRestitution(0.32);
        this.world.createCollider(wallDesc);
      }
    }
  }

  private createPlayerBody(): void {
    const RAPIER = this.rapier;
    if (!this.world || !RAPIER) return;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 5, 0)
      .setLinearDamping(0.12)
      .setAngularDamping(0.28)
      .setCcdEnabled(true);
    this.carBody = this.world.createRigidBody(bodyDesc);

    // Simplified chassis box collider (never collide against detailed visual meshes)
    const colliderDesc = RAPIER.ColliderDesc.cuboid(1.05, 0.48, 2.45)
      .setDensity(1.6)
      .setFriction(0.55)
      .setRestitution(0.24);
    this.world.createCollider(colliderDesc, this.carBody);
    this.carBody.sleep();
  }

  /**
   * Hand off control from the 120Hz Bicycle Model to real Rapier 3D rigid-body simulation!
   */
  public triggerRollover(opts: {
    position: THREE.Vector3;
    heading: number;
    bodyRoll: number;
    velWorld: THREE.Vector3;
    rollAngVel: number; // rad/s around car forward axis
    yawAngVel: number;  // rad/s around vertical Y axis
    upwardPop: number;  // m/s upward kerb/trip impulse
  }): void {
    if (!this.world || !this.carBody) return;

    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, opts.heading, opts.bodyRoll, 'YXZ'));
    this.carBody.setTranslation(
      { x: opts.position.x, y: opts.position.y + 0.42, z: opts.position.z },
      true
    );
    this.carBody.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.carBody.setLinvel(
      { x: opts.velWorld.x, y: Math.max(2.2, opts.upwardPop), z: opts.velWorld.z },
      true
    );

    // Convert car-local roll angular velocity into world-space angular velocity vector
    const fwd = new THREE.Vector3(Math.sin(opts.heading), 0, Math.cos(opts.heading));
    const angVel = fwd.multiplyScalar(opts.rollAngVel);
    angVel.y += opts.yawAngVel;
    this.carBody.setAngvel({ x: angVel.x, y: angVel.y, z: angVel.z }, true);
    this.carBody.wakeUp();
    this.isDynamicActive = true;
  }

  public step(fixedDt: number): void {
    if (!this.world || !this.isDynamicActive) return;
    this.world.timestep = fixedDt;
    this.world.step();
  }

  public getTransform(outPos: THREE.Vector3, outQuat: THREE.Quaternion): { linearSpeed: number } {
    if (!this.carBody) return { linearSpeed: 0 };
    const t = this.carBody.translation();
    const r = this.carBody.rotation();
    const v = this.carBody.linvel();
    outPos.set(t.x, t.y, t.z);
    outQuat.set(r.x, r.y, r.z, r.w);
    return { linearSpeed: Math.hypot(v.x, v.y, v.z) };
  }

  public deactivate(): void {
    this.isDynamicActive = false;
    if (this.carBody) {
      this.carBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.carBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.carBody.sleep();
    }
  }
}
