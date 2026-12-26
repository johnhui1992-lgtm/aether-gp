import * as THREE from 'three';
import { CircuitId, SkyCircuit } from './track';
import { IslandWorldInfo, SKY_ISLANDS } from './hangarState';

export interface AirshipInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export interface AirshipTelemetry {
  speedKnots: number;
  headingRad: number;
  autopilotTarget: CircuitId | null;
  nearbyIsland: IslandWorldInfo | null;   // within 275m -> Radar Scout active!
  dockableIsland: IslandWorldInfo | null; // within 138m -> Ready to Dock!
  distances: { island: IslandWorldInfo; distM: number; relAngleRad: number }[];
}

interface LandmarkObstacle {
  worldPos: THREE.Vector3;
  radius: number;
}

interface IslandDockPoint {
  island: IslandWorldInfo;
  dockWorldPos: THREE.Vector3; // Outer tip of the Sky-Port Mooring Pier
  approachDir: THREE.Vector3;  // Outward unit normal pointing away from the pier into open sky
}

/**
 * 3D Sky-Sea World & Pilotable Granblue-Style Airship (騎空艇)
 * - Floating Race Islands display the ACTUAL scaled 3D circuit geometry (road, kerbs, DRS, gantry, landmark)
 *   resting on irregular multi-tiered floating rock formations, each with a dedicated Sky-Port Mooring Pier!
 * - Autopilot, Fast-Travel, and Docking guide the airship cleanly into the outer Mooring Pier (NOT the Sphere).
 * - Smart Auto-Altitude Flyover lifts the airship smoothly when flying over the circuit; hard 3D obstacle guards prevent clipping.
 */
export class AirshipSkyWorld {
  public readonly group = new THREE.Group();
  public readonly shipRoot = new THREE.Group();

  public position = new THREE.Vector3(0, 24, 65);
  public heading = Math.PI; // Facing North (-Z) toward Las Vegas Island Pier at launch
  public speed = 0; // m/s
  public autopilotTarget: CircuitId | null = null;
  public arrivedIslandNotice: IslandWorldInfo | null = null;

  // Free 360° camera orbit offsets (drag mouse to admire the sky-sea!)
  public camYawOffset = 0;
  public camPitchOffset = 0.30;
  public camDistance = 30;

  private readonly propellers: THREE.Object3D[] = [];
  private readonly beacons: THREE.Mesh[] = [];
  private readonly clouds: THREE.Group[] = [];
  private readonly obstacles: LandmarkObstacle[] = [];
  private readonly docks = new Map<CircuitId, IslandDockPoint>();
  private simTime = 0;
  private rollVisual = 0;
  private pitchVisual = 0;
  private lastAutopilotArrivedId: CircuitId | null = null;

  constructor() {
    this.buildSkySeaEnvironment();
    this.buildFloatingRaceIslands();
    this.buildGranblueAirship();
    this.group.add(this.shipRoot);
    this.shipRoot.position.copy(this.position);
    this.shipRoot.rotation.y = this.heading;
  }

  public setAutopilot(targetId: CircuitId | null): void {
    this.autopilotTarget = targetId;
    this.lastAutopilotArrivedId = null;
    this.arrivedIslandNotice = null;
  }

  public warpNearIsland(targetId: CircuitId): void {
    const dock = this.docks.get(targetId);
    if (!dock) return;
    // Moor gracefully right at the Sky-Port Pier berth (22m off the pier head, pier deck height) facing the pier & circuit!
    this.position.set(
      dock.dockWorldPos.x + dock.approachDir.x * 22,
      dock.dockWorldPos.y + 4.5,
      dock.dockWorldPos.z + dock.approachDir.z * 22
    );
    this.heading = Math.atan2(-dock.approachDir.x, -dock.approachDir.z);
    this.speed = 0;
    this.camYawOffset = 0.28;
    this.camPitchOffset = 0.32;
    this.autopilotTarget = null;
    this.arrivedIslandNotice = null;
    this.shipRoot.position.copy(this.position);
    this.shipRoot.rotation.y = this.heading;
  }

  public step(dt: number, input: AirshipInput, inBackground = false): AirshipTelemetry {
    this.simTime += dt;

    const maxSpeed = 40; // m/s (~78 knots scenic cruise)
    let steerCmd = 0;
    let throttleCmd = 0;

    // Manual input cancels Autopilot when on deck
    if (!inBackground && (input.left || input.right || input.forward || input.backward)) {
      if (this.autopilotTarget) {
        this.autopilotTarget = null;
      }
      steerCmd = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      throttleCmd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    } else if (this.autopilotTarget) {
      const dock = this.docks.get(this.autopilotTarget);
      if (dock) {
        // Steer directly to the Mooring Pier berth (22m outside the pier tip!)
        const berthX = dock.dockWorldPos.x + dock.approachDir.x * 22;
        const berthZ = dock.dockWorldPos.z + dock.approachDir.z * 22;
        const dx = berthX - this.position.x;
        const dz = berthZ - this.position.z;
        const dist = Math.hypot(dx, dz);
        const desiredHeading = Math.atan2(dx, dz);
        let diff = desiredHeading - this.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        steerCmd = THREE.MathUtils.clamp(diff * 1.8, -1, 1);
        if (dist > 14) {
          throttleCmd = dist > 60 ? 0.94 : 0.45;
        } else {
          // Arrived cleanly at the Sky-Port Mooring Pier!
          throttleCmd = 0;
          this.speed *= Math.max(0, 1 - 2.8 * dt);
          if (this.lastAutopilotArrivedId !== dock.island.id) {
            this.lastAutopilotArrivedId = dock.island.id;
            this.arrivedIslandNotice = dock.island;
          }
          if (this.speed < 1.2) {
            this.autopilotTarget = null;
          }
        }
      }
    }

    // Smooth airship yaw, thrust & drag
    const turnRate = 0.95;
    this.heading += steerCmd * turnRate * dt;
    const accel = throttleCmd > 0 ? 19 : throttleCmd < 0 ? 15 : 0;
    if (throttleCmd !== 0) {
      this.speed = THREE.MathUtils.clamp(this.speed + throttleCmd * accel * dt, -10, maxSpeed);
    } else {
      this.speed *= Math.max(0, 1 - 0.6 * dt);
      if (Math.abs(this.speed) < 0.08) this.speed = 0;
    }

    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;

    // Smart Altitude:
    // - Lower gracefully to pier level (dock.y + 4.5m) when mooring at the Sky-Port Pier!
    // - Climb smoothly to high panoramic flyover (isl.y + 44m) when flying directly over the circuit!
    // - Cruise at y=26 over open clouds.
    let targetAlt = 26;
    let nearPier = false;
    for (const dock of this.docks.values()) {
      const distPier = Math.hypot(this.position.x - dock.dockWorldPos.x, this.position.z - dock.dockWorldPos.z);
      if (distPier < 58) {
        nearPier = true;
        targetAlt = dock.dockWorldPos.y + 4.5;
        break;
      }
    }
    if (!nearPier) {
      for (const isl of SKY_ISLANDS) {
        const distXZ = Math.hypot(this.position.x - isl.x, this.position.z - isl.z);
        if (distXZ < 96) {
          const blend = THREE.MathUtils.clamp((96 - distXZ) / 38, 0, 1);
          targetAlt = Math.max(targetAlt, THREE.MathUtils.lerp(isl.y + 26, isl.y + 44, blend));
        }
      }
    }
    this.position.y += (targetAlt - this.position.y) * Math.min(1, 2.8 * dt);

    // Hard 3D Spherical Anti-Clipping Guard around every Landmark (Aether Sphere, Towers, Gates)
    const shipRadius = 11.5;
    for (const obs of this.obstacles) {
      const dx = this.position.x - obs.worldPos.x;
      const dy = this.position.y - obs.worldPos.y;
      const dz = this.position.z - obs.worldPos.z;
      const dist3D = Math.hypot(dx, dy, dz);
      const minSep = obs.radius + shipRadius;
      if (dist3D > 0.001 && dist3D < minSep) {
        const push = minSep - dist3D;
        this.position.x += (dx / dist3D) * push;
        this.position.y += Math.max(0, (dy / dist3D) * push);
        this.position.z += (dz / dist3D) * push;
        this.speed *= 0.82;
      }
    }

    // Keep within expansive 920m sky-sea radius
    const distFromOrigin = Math.hypot(this.position.x, this.position.z);
    if (distFromOrigin > 920) {
      const scale = 920 / distFromOrigin;
      this.position.x *= scale;
      this.position.z *= scale;
    }

    // Gentle floating buoyancy bob & banking into turns
    const bobY = Math.sin(this.simTime * 1.45) * 0.52;
    const targetRoll = -steerCmd * 0.14;
    const targetPitch = -throttleCmd * 0.055;
    this.rollVisual += (targetRoll - this.rollVisual) * Math.min(1, 3.5 * dt);
    this.pitchVisual += (targetPitch - this.pitchVisual) * Math.min(1, 3.5 * dt);

    this.shipRoot.position.set(this.position.x, this.position.y + bobY, this.position.z);
    this.shipRoot.rotation.set(this.pitchVisual, this.heading, this.rollVisual, 'YXZ');

    // Animate spinning propellers & pulsing island beacons
    const propSpin = (6 + Math.abs(this.speed) * 0.65) * dt;
    for (const p of this.propellers) {
      p.rotation.z += propSpin;
    }
    const pulse = 0.24 + Math.sin(this.simTime * 2.6) * 0.10;
    for (const b of this.beacons) {
      (b.material as THREE.MeshBasicMaterial).opacity = pulse;
    }
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += (0.8 + (i % 3) * 0.35) * dt;
      if (this.clouds[i].position.x > 650) this.clouds[i].position.x = -650;
    }

    // Compute distances, relative compass bearings, radar scout (<240m) & dockable (<64m from Pier!)
    let nearbyIsland: IslandWorldInfo | null = null;
    let dockableIsland: IslandWorldInfo | null = null;
    let closestDist = Infinity;

    const distances = SKY_ISLANDS.map((island) => {
      const dock = this.docks.get(island.id);
      const tx = dock ? dock.dockWorldPos.x : island.x;
      const tz = dock ? dock.dockWorldPos.z : island.z;
      const dx = tx - this.position.x;
      const dz = tz - this.position.z;
      const distM = Math.hypot(dx, dz);
      const bearing = Math.atan2(dx, dz);
      let relAngleRad = bearing - this.heading;
      while (relAngleRad > Math.PI) relAngleRad -= Math.PI * 2;
      while (relAngleRad < -Math.PI) relAngleRad += Math.PI * 2;

      if (distM < closestDist) {
        closestDist = distM;
        if (distM < 245) nearbyIsland = island;
        if (distM < 64) dockableIsland = island;
      }
      return { island, distM, relAngleRad };
    });

    return {
      speedKnots: Math.round(Math.abs(this.speed) * 1.94),
      headingRad: this.heading,
      autopilotTarget: this.autopilotTarget,
      nearbyIsland,
      dockableIsland,
      distances,
    };
  }

  private camLookCurrent = new THREE.Vector3(0, 20, 50);
  private camLookInitialized = false;

  public updateHeroCamera(camera: THREE.PerspectiveCamera, dt: number, mode: 'SPLASH' | 'TITLE', nowMs: number): void {
    const sway = Math.sin(nowMs * 0.00028);
    const cosH = Math.cos(this.heading);
    const sinH = Math.sin(this.heading);
    // Right vector relative to ship heading (+X when heading=PI is left, so compute cross(forward, up))
    // Forward = (sinH, 0, cosH), Right = (-cosH, 0, sinH)
    const rightX = -cosH;
    const rightZ = sinH;

    let desired: THREE.Vector3;
    let lookTarget: THREE.Vector3;
    let targetFov: number;

    if (mode === 'SPLASH') {
      // Sweeping wide hero establishing shot: skyship foreground + Vegas floating island circuit horizon
      desired = new THREE.Vector3(
        this.shipRoot.position.x - sinH * 42 + rightX * (18 + sway * 5),
        this.shipRoot.position.y + 18 + Math.cos(nowMs * 0.00022) * 2.2,
        this.shipRoot.position.z - cosH * 42 + rightZ * (18 + sway * 5)
      );
      lookTarget = new THREE.Vector3(
        this.shipRoot.position.x + sinH * 26,
        this.shipRoot.position.y - 2.5,
        this.shipRoot.position.z + cosH * 26
      );
      targetFov = 50;
    } else {
      // TITLE framing: shifts lookTarget slightly left so the skyship & island compose in the right 68% clear of the left menu column
      desired = new THREE.Vector3(
        this.shipRoot.position.x - sinH * 34 + rightX * (15 + sway * 3.5),
        this.shipRoot.position.y + 14.5 + Math.cos(nowMs * 0.00025) * 1.4,
        this.shipRoot.position.z - cosH * 34 + rightZ * (15 + sway * 3.5)
      );
      lookTarget = new THREE.Vector3(
        this.shipRoot.position.x + sinH * 22 - rightX * 11,
        this.shipRoot.position.y - 1.8,
        this.shipRoot.position.z + cosH * 22 - rightZ * 11
      );
      targetFov = 48;
    }

    if (!this.camLookInitialized) {
      camera.position.copy(desired);
      this.camLookCurrent.copy(lookTarget);
      camera.fov = targetFov;
      this.camLookInitialized = true;
    } else {
      const k = 1 - Math.exp(-3.4 * dt);
      camera.position.lerp(desired, k);
      this.camLookCurrent.lerp(lookTarget, k);
      camera.fov += (targetFov - camera.fov) * k;
    }
    camera.lookAt(this.camLookCurrent);
    camera.updateProjectionMatrix();
  }

  public updateCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    const yaw = this.heading + Math.PI + this.camYawOffset;
    const pitch = THREE.MathUtils.clamp(this.camPitchOffset, 0.08, 0.92);
    const horiz = Math.cos(pitch) * this.camDistance;
    const vert = Math.sin(pitch) * this.camDistance;

    const desired = new THREE.Vector3(
      this.shipRoot.position.x + Math.sin(yaw) * horiz,
      this.shipRoot.position.y + vert + 3.5,
      this.shipRoot.position.z + Math.cos(yaw) * horiz
    );
    const lookTarget = new THREE.Vector3(
      this.shipRoot.position.x + Math.sin(this.heading) * 14,
      this.shipRoot.position.y - 3.5,
      this.shipRoot.position.z + Math.cos(this.heading) * 14
    );

    if (!this.camLookInitialized) {
      camera.position.copy(desired);
      this.camLookCurrent.copy(lookTarget);
      this.camLookInitialized = true;
    } else {
      const k = 1 - Math.exp(-5.2 * dt);
      camera.position.lerp(desired, k);
      this.camLookCurrent.lerp(lookTarget, k);
    }
    camera.lookAt(this.camLookCurrent);
    camera.fov += (54 - camera.fov) * (1 - Math.exp(-5.2 * dt));
    camera.updateProjectionMatrix();
  }

  // --- First-Person Bow Brass-Aether Spyglass Telescope ---
  public telescopeYaw = Math.PI;
  public telescopePitch = -0.06;
  public telescopeZoom = 3.5; // 2.0x -> 12.0x

  public resetTelescopeToForward(): void {
    this.telescopeYaw = this.heading;
    this.telescopePitch = -0.06;
    this.telescopeZoom = 3.5;
  }

  public getTelescopeBearingDeg(): number {
    // North (-Z, yaw = PI) -> 0 deg, East (+X, yaw = PI/2) -> 90 deg, South (+Z, yaw = 0) -> 180 deg
    const deg = (((Math.PI - this.telescopeYaw) * 180) / Math.PI) % 360;
    return (deg + 360) % 360;
  }

  private getBowOrigin(): THREE.Vector3 {
    const sinH = Math.sin(this.heading);
    const cosH = Math.cos(this.heading);
    return new THREE.Vector3(
      this.shipRoot.position.x + sinH * 10.6,
      this.shipRoot.position.y + 5.4,
      this.shipRoot.position.z + cosH * 10.6
    );
  }

  private getTelescopeForwardDir(): THREE.Vector3 {
    const cp = Math.cos(this.telescopePitch);
    return new THREE.Vector3(
      Math.sin(this.telescopeYaw) * cp,
      Math.sin(this.telescopePitch),
      Math.cos(this.telescopeYaw) * cp
    ).normalize();
  }

  public updateTelescopeCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    const origin = this.getBowOrigin();
    const dir = this.getTelescopeForwardDir();
    const lookTarget = origin.clone().addScaledVector(dir, 140);
    const targetFov = THREE.MathUtils.clamp(56 / this.telescopeZoom, 4.6, 28.5);

    const posK = 1 - Math.exp(-9.5 * dt);
    const aimK = 1 - Math.exp(-12.0 * dt);
    const fovK = 1 - Math.exp(-10.5 * dt);

    camera.position.lerp(origin, posK);
    if (!this.camLookInitialized) {
      this.camLookCurrent.copy(lookTarget);
      this.camLookInitialized = true;
    } else {
      this.camLookCurrent.lerp(lookTarget, aimK);
    }
    camera.lookAt(this.camLookCurrent);
    camera.fov += (targetFov - camera.fov) * fovK;
    camera.updateProjectionMatrix();
  }

  public getTelescopeTarget(): { island: IslandWorldInfo; distM: number; angularErrDeg: number } | null {
    const origin = this.getBowOrigin();
    const dir = this.getTelescopeForwardDir();
    let best: { island: IslandWorldInfo; distM: number; angularErrDeg: number } | null = null;
    // Generous optical acquisition cone that tightens gently at higher zoom so aiming feels natural
    const coneHalfDeg = THREE.MathUtils.clamp(16 / Math.sqrt(this.telescopeZoom * 0.6), 5.5, 14.5);

    for (const island of SKY_ISLANDS) {
      const center = new THREE.Vector3(island.x, island.y + 6, island.z);
      const toIsl = center.sub(origin);
      const distM = toIsl.length();
      if (distM < 1) continue;
      const dot = THREE.MathUtils.clamp(dir.dot(toIsl.divideScalar(distM)), -1, 1);
      const angDeg = (Math.acos(dot) * 180) / Math.PI;
      // Also account for the island's visual angular radius (~52m island radius)
      const islandAngularRadiusDeg = (Math.atan2(56, distM) * 180) / Math.PI;
      const effectiveLimit = Math.max(coneHalfDeg, islandAngularRadiusDeg * 1.15);
      if (angDeg <= effectiveLimit && (!best || angDeg < best.angularErrDeg)) {
        best = { island, distM, angularErrDeg: angDeg };
      }
    }
    return best;
  }

  private buildSkySeaEnvironment(): void {
    const seaGeo = new THREE.CircleGeometry(1450, 48);
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      roughness: 0.92,
      metalness: 0.05,
      transparent: true,
      opacity: 0.86,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -58;
    this.group.add(sea);

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
    const puffGeo = new THREE.IcosahedronGeometry(14, 1);
    for (let i = 0; i < 42; i++) {
      const cluster = new THREE.Group();
      const angle = (i / 42) * Math.PI * 2 + (i % 5) * 0.21;
      const dist = 145 + (i % 7) * 95;
      cluster.position.set(
        Math.cos(angle) * dist,
        -38 + (i % 4) * 12,
        Math.sin(angle) * dist
      );
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set((p - 1) * 14, (p % 2) * 4, (p - 1) * 6);
        puff.scale.set(1.5 + (p % 2) * 0.4, 0.55, 1.2);
        cluster.add(puff);
      }
      this.group.add(cluster);
      this.clouds.push(cluster);
    }

    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b6054, roughness: 0.9 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4d9968, roughness: 0.85 });
    const isletCoords: [number, number, number, number][] = [
      [-165, 2, -130, 18],
      [185, 12, -165, 22],
      [170, -6, 15, 16],
      [-190, 8, 45, 20],
      [30, 6, 275, 24],
    ];
    for (const [ix, iy, iz, r] of isletCoords) {
      const g = new THREE.Group();
      g.position.set(ix, iy, iz);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.4, 7), rockMat);
      rock.rotation.x = Math.PI;
      rock.position.y = -r * 0.7;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 0.9, 3.2, 8), grassMat);
      g.add(rock, top);
      this.group.add(g);
    }
  }

  /**
   * Builds each Floating Race Island directly from the ACTUAL SkyCircuit samples:
   * real circuit ribbon, red/white kerbs, glowing blue DRS straight, start gantry,
   * exact landmark placement, and irregular multi-tiered rock formations following the track footprint!
   */
  private buildFloatingRaceIslands(): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c5349, roughness: 0.92 });
    const rockDarkMat = new THREE.MeshStandardMaterial({ color: 0x433b33, roughness: 0.95 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe5c378, roughness: 0.28, metalness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.72, side: THREE.DoubleSide });
    const kerbMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
    const drsMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });

    for (const isl of SKY_ISLANDS) {
      const root = new THREE.Group();
      root.position.set(isl.x, isl.y, isl.z);

      // Compute exact scaled layout of the real circuit (~135m across!)
      const previewCircuit = new SkyCircuit(isl.id);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const s of previewCircuit.samples) {
        if (s.point.x < minX) minX = s.point.x;
        if (s.point.x > maxX) maxX = s.point.x;
        if (s.point.z < minZ) minZ = s.point.z;
        if (s.point.z > maxZ) maxZ = s.point.z;
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const maxSpan = Math.max(maxX - minX, maxZ - minZ, 1);
      const scale = 142 / maxSpan; // Normalize every real circuit to ~142m dramatic island span!

      const deckColor =
        isl.id === 'vegas-strip' ? 0x334155 : isl.id === 'sky-coast' ? 0x3f8f63 : 0x7c5a43;
      const deckMat = new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.82 });

      // 1. Irregular Multi-Tiered Floating Rock Formations following the ACTUAL circuit footprint!
      const rockStep = Math.floor(previewCircuit.sampleCount / 22);
      for (let i = 0; i < previewCircuit.sampleCount; i += rockStep) {
        const s = previewCircuit.samples[i];
        const rx = (s.point.x - cx) * scale;
        const rz = (s.point.z - cz) * scale;
        const ry = (s.elevation - 2) * scale * 1.4;
        const rad = 16 + (i % 3) * 4.5;
        const depth = 26 + (i % 4) * 9;

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.84, 3.6, 7), deckMat);
        cap.position.set(rx, ry - 2.1, rz);
        cap.rotation.y = i * 0.7;
        root.add(cap);

        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(rad * 0.88, depth, 7),
          i % 2 === 0 ? rockMat : rockDarkMat
        );
        spire.rotation.x = Math.PI;
        spire.position.set(rx, ry - 3.8 - depth * 0.5, rz);
        root.add(spire);
      }

      // Central core rock shelf tying the island underside together organically
      const coreRock = new THREE.Mesh(new THREE.ConeGeometry(44, 58, 9), rockDarkMat);
      coreRock.rotation.x = Math.PI;
      coreRock.position.set(0, -32, 0);
      root.add(coreRock);

      // 2. Actual 3D Scaled Circuit Road Ribbon + Red Kerbs + Glowing Cyan DRS Straight
      const buildScaledRibbon = (halfW: number, yLift: number, filterFn?: (t: number) => boolean): THREE.BufferGeometry => {
        const segs = 240;
        const pos: number[] = [];
        const idx: number[] = [];
        let vCount = 0;
        let prevValid = false;
        for (let i = 0; i <= segs; i++) {
          const t = (i % segs) / segs;
          const valid = filterFn ? filterFn(t) : true;
          if (!valid) {
            prevValid = false;
            continue;
          }
          const s = previewCircuit.getSampleAt(t);
          const px = (s.point.x - cx) * scale;
          const py = (s.elevation - 2) * scale * 1.4 + yLift;
          const pz = (s.point.z - cz) * scale;
          const lx = px - s.normal.x * halfW;
          const lz = pz - s.normal.z * halfW;
          const rx = px + s.normal.x * halfW;
          const rz = pz + s.normal.z * halfW;
          pos.push(lx, py, lz, rx, py, rz);
          if (prevValid) {
            const a = vCount - 2;
            const b = vCount - 1;
            const c = vCount;
            const d = vCount + 1;
            idx.push(a, b, c, b, d, c);
          }
          vCount += 2;
          prevValid = true;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
      };

      const kerbGeo = buildScaledRibbon(4.25, 0.15);
      root.add(new THREE.Mesh(kerbGeo, kerbMat));

      const roadGeo = buildScaledRibbon(3.45, 0.28);
      root.add(new THREE.Mesh(roadGeo, roadMat));

      const drsGeo = buildScaledRibbon(1.25, 0.42, (t) => previewCircuit.isInDrsZone(t));
      root.add(new THREE.Mesh(drsGeo, drsMat));

      // Start/Finish Gantry on the actual start line!
      const sStart = previewCircuit.getSampleAt(0);
      const gx = (sStart.point.x - cx) * scale;
      const gy = (sStart.elevation - 2) * scale * 1.4;
      const gz = (sStart.point.z - cz) * scale;
      const gantry = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.4, 1.4), goldMat);
      gantry.position.set(gx, gy + 5.2, gz);
      gantry.rotation.y = Math.atan2(sStart.tangent.x, sStart.tangent.z);
      root.add(gantry);

      // 3. Exact Iconic Landmark Placement + Hard 3D Collision Obstacle Registration (NO docking beacon on Sphere!)
      if (isl.id === 'vegas-strip') {
        // Place Aether Sphere accurately inside Las Vegas Turn 5-6 loop as a pure track landmark
        const sx = (224 - cx) * scale;
        const sz = (-152 - cz) * scale;
        const sphereR = 11.5;
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(sphereR, 24, 18),
          new THREE.MeshStandardMaterial({
            color: 0x6366f1,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.85,
            roughness: 0.2,
            metalness: 0.4,
          })
        );
        sphere.position.set(sx, 12.5, sz);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(sphereR + 3.2, 0.85, 10, 48), goldMat);
        halo.rotation.x = Math.PI / 2.4;
        halo.position.set(sx, 12.5, sz);
        root.add(sphere, halo);

        this.obstacles.push({
          worldPos: new THREE.Vector3(isl.x + sx, isl.y + 12.5, isl.z + sz),
          radius: sphereR + 5.5,
        });
      } else if (isl.id === 'sky-coast') {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 7.2, 34, 8), stoneMat);
        tower.position.set(0, 17, 0);
        const crown = new THREE.Mesh(new THREE.OctahedronGeometry(6.2, 0), goldMat);
        crown.position.set(0, 38, 0);
        root.add(tower, crown);

        this.obstacles.push({
          worldPos: new THREE.Vector3(isl.x, isl.y + 20, isl.z),
          radius: 16,
        });
      } else {
        for (const side of [-12, 12]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(5.5, 30, 5.5), stoneMat);
          pillar.position.set(side, 15, 0);
          root.add(pillar);
        }
        const archTop = new THREE.Mesh(new THREE.BoxGeometry(32, 4.8, 6.5), goldMat);
        archTop.position.set(0, 31, 0);
        root.add(archTop);

        this.obstacles.push({
          worldPos: new THREE.Vector3(isl.x, isl.y + 18, isl.z),
          radius: 18,
        });
      }

      // 4. Dedicated Sky-Port Airship Mooring Pier (浮空島泊艇碼頭) extending cleanly off the island's outer rim!
      // Place pier on the outer rim facing toward the sky-sea origin (0,0) so ships glide right into the pier!
      const outDir = new THREE.Vector3(-isl.x, 0, -isl.z);
      if (outDir.lengthSq() < 1) outDir.set(0, 0, 1);
      outDir.normalize();

      // Find the furthest circuit sample in outDir so the pier connects cleanly to the outer cliff edge
      let maxProj = 0;
      for (const s of previewCircuit.samples) {
        const px = (s.point.x - cx) * scale;
        const pz = (s.point.z - cz) * scale;
        const proj = px * outDir.x + pz * outDir.z;
        if (proj > maxProj) maxProj = proj;
      }

      const pierBaseDist = maxProj + 14;
      const pierLen = 34;
      const pierTipDist = pierBaseDist + pierLen;
      const pierYaw = Math.atan2(outDir.x, outDir.z);

      const pierGroup = new THREE.Group();
      pierGroup.position.set(outDir.x * (pierBaseDist + pierLen * 0.5), 0.2, outDir.z * (pierBaseDist + pierLen * 0.5));
      pierGroup.rotation.y = pierYaw;

      const pierWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.72 });
      const pierStoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const dockCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

      // Pier structural stone foundation + wooden airship berth deck
      const pierUnder = new THREE.Mesh(new THREE.BoxGeometry(15.5, 4.2, pierLen), pierStoneMat);
      pierUnder.position.y = -2.3;
      pierGroup.add(pierUnder);

      const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.7, pierLen + 0.6), pierWoodMat);
      pierDeck.position.y = 0.1;
      pierGroup.add(pierDeck);

      // Golden side trims & glowing runway landing lights along both edges of the pier
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, pierLen), goldMat);
        rail.position.set(side * 7.1, 0.75, 0);
        pierGroup.add(rail);

        for (let z = -pierLen * 0.42; z <= pierLen * 0.42; z += 7.5) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 2.2, 8), goldMat);
          post.position.set(side * 6.8, 1.4, z);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), lampMat);
          bulb.position.set(side * 6.8, 2.65, z);
          pierGroup.add(post, bulb);
        }
      }

      // Ornate Sky-Port Archway Gate at the inner pier entrance leading to the Paddock
      for (const side of [-1, 1]) {
        const gateCol = new THREE.Mesh(new THREE.BoxGeometry(1.6, 10.5, 1.6), stoneMat);
        gateCol.position.set(side * 6.8, 5.2, -pierLen * 0.45);
        pierGroup.add(gateCol);
      }
      const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.8, 2.0), goldMat);
      gateBeam.position.set(0, 10.6, -pierLen * 0.45);
      pierGroup.add(gateBeam);

      // Glowing Cyan Airship Mooring Pad at the Pier Head
      const padStrip = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 1.2), dockCyanMat);
      padStrip.position.set(0, 0.52, pierLen * 0.44);
      pierGroup.add(padStrip);

      // Tall Translucent Sky-Docking Beacon Column rises from the MOORING PIER (NOT the Sphere!)
      const beaconColor =
        isl.id === 'vegas-strip' ? 0xfbbf24 : isl.id === 'sky-coast' ? 0x38bdf8 : 0x34d399;
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 4.8, 130, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: beaconColor,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beacon.position.set(0, 66, pierLen * 0.42);
      pierGroup.add(beacon);
      this.beacons.push(beacon);

      root.add(pierGroup);

      // Register world-space Mooring Pier dock point
      const dockWorldPos = new THREE.Vector3(
        isl.x + outDir.x * pierTipDist,
        isl.y + 0.5,
        isl.z + outDir.z * pierTipDist
      );
      this.docks.set(isl.id, {
        island: isl,
        dockWorldPos,
        approachDir: outDir.clone(),
      });

      this.group.add(root);
    }
  }

  private buildGranblueAirship(): void {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.35, metalness: 0.15 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.62, metalness: 0.1 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1d3b6b, roughness: 0.4, metalness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe5c378, roughness: 0.25, metalness: 0.85 });
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.7, side: THREE.DoubleSide });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 13.5), hullMat);
    this.shipRoot.add(hull);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 12.6), woodMat);
    deck.position.set(0, 1.5, 0);
    this.shipRoot.add(deck);

    const prow = new THREE.Mesh(new THREE.ConeGeometry(2.8, 6.2, 6), navyMat);
    prow.rotation.x = Math.PI / 2;
    prow.scale.set(0.95, 1.0, 0.52);
    prow.position.set(0, 0.2, 9.5);
    this.shipRoot.add(prow);

    const goldKeel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 16.5), goldMat);
    goldKeel.position.set(0, -1.55, 1.2);
    this.shipRoot.add(goldKeel);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 4.0), navyMat);
    bridge.position.set(0, 2.6, -3.6);
    this.shipRoot.add(bridge);

    const bridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.25, 4.2), goldMat);
    bridgeTrim.position.set(0, 3.75, -3.6);
    this.shipRoot.add(bridgeTrim);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 11.5, 10), goldMat);
    mast.position.set(0, 6.8, 1.2);
    this.shipRoot.add(mast);

    const sail = new THREE.Mesh(new THREE.BoxGeometry(8.2, 5.4, 0.14), sailMat);
    sail.position.set(0, 7.6, 1.55);
    this.shipRoot.add(sail);

    const sailEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldMat);
    sailEmblem.scale.set(1, 1.3, 0.2);
    sailEmblem.position.set(0, 7.6, 1.72);
    this.shipRoot.add(sailEmblem);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 3.4), hullMat);
      wing.position.set(side * 5.2, 0.2, -0.8);
      wing.rotation.z = side * 0.1;
      this.shipRoot.add(wing);

      const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.16, 0.35), goldMat);
      wingTrim.position.set(side * 5.2, 0.32, 0.9);
      wingTrim.rotation.z = side * 0.1;
      this.shipRoot.add(wingTrim);

      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 4.4, 12), navyMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 4.2, -0.35, -3.2);
      this.shipRoot.add(pod);

      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), crystalMat);
      crystal.scale.set(0.85, 0.85, 1.6);
      crystal.position.set(side * 4.2, -0.35, -1.0);
      this.shipRoot.add(crystal);

      const propGroup = new THREE.Group();
      propGroup.position.set(side * 4.2, -0.35, -5.65);
      const blade1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.08), goldMat);
      const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.08), goldMat);
      propGroup.add(blade1, blade2);
      this.shipRoot.add(propGroup);
      this.propellers.push(propGroup);
    }
  }
}
