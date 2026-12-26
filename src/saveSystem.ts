import * as THREE from 'three';
import { CircuitId } from './track';

export type GhostFrame = [number, number, number, number, number]; // [tSec, x, y, z, heading]

export interface CircuitRecord {
  bestLapSec: number;
  savedAt: string;
  ghost: GhostFrame[];
}

interface SaveFileV1 {
  version: 1;
  records: Partial<Record<CircuitId, CircuitRecord>>;
}

const SAVE_KEY = 'aether_gp_records_v1';
const BACKUP_KEY = 'aether_gp_records_v1_bak';

/**
 * Versioned Best-Lap & Ghost Save System (per save-systems skill):
 * - Plain JSON data with integer `version`
 * - Backup copy before overwrite + defensive fallback on load
 */
export class RaceSaveSystem {
  private data: SaveFileV1;

  constructor() {
    this.data = this.load();
  }

  public getRecord(circuitId: CircuitId): CircuitRecord | null {
    return this.data.records[circuitId] ?? null;
  }

  public saveBestLap(circuitId: CircuitId, lapTimeSec: number, ghostFrames: GhostFrame[]): boolean {
    const existing = this.data.records[circuitId];
    if (existing && existing.bestLapSec <= lapTimeSec) {
      return false;
    }
    // Round floats to 2-3 decimals so localStorage stays compact (~10-15 KB per lap)
    const compact: GhostFrame[] = ghostFrames.map(([t, x, y, z, h]) => [
      Math.round(t * 100) / 100,
      Math.round(x * 100) / 100,
      Math.round(y * 100) / 100,
      Math.round(z * 100) / 100,
      Math.round(h * 1000) / 1000,
    ]);
    this.data.records[circuitId] = {
      bestLapSec: Math.round(lapTimeSec * 1000) / 1000,
      savedAt: new Date().toISOString(),
      ghost: compact,
    };
    this.persist();
    return true;
  }

  private load(): SaveFileV1 {
    const empty: SaveFileV1 = { version: 1, records: {} };
    for (const key of [SAVE_KEY, BACKUP_KEY]) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Partial<SaveFileV1>;
        if (parsed && parsed.version === 1 && parsed.records && typeof parsed.records === 'object') {
          return { version: 1, records: parsed.records };
        }
      } catch {
        // Try backup key next
      }
    }
    return empty;
  }

  private persist(): void {
    try {
      const prev = localStorage.getItem(SAVE_KEY);
      if (prev) localStorage.setItem(BACKUP_KEY, prev);
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota / private browsing errors
    }
  }
}

/**
 * Translucent Cyan-Gold Aether Ghost Car + Recorder/Playback
 */
export class GhostCarSystem {
  public readonly mesh: THREE.Group;
  private holoMat!: THREE.MeshBasicMaterial;
  private wireMat!: THREE.MeshBasicMaterial;
  private recordedFrames: GhostFrame[] = [];
  private recordTimer = 0;
  private playbackFrames: GhostFrame[] = [];
  private playbackIdx = 0;

  constructor() {
    this.mesh = this.createGhostMesh();
    this.mesh.visible = false;
  }

  public setStyle(isReference: boolean): void {
    if (isReference) {
      this.holoMat.color.setHex(0xfbbf24);
      this.holoMat.opacity = 0.42;
      this.wireMat.color.setHex(0xfef08a);
    } else {
      this.holoMat.color.setHex(0x38bdf8);
      this.holoMat.opacity = 0.34;
      this.wireMat.color.setHex(0xf5d896);
    }
  }

  public loadGhost(frames: GhostFrame[] | null): void {
    this.playbackFrames = frames ? frames : [];
    this.playbackIdx = 0;
    this.mesh.visible = false;
  }

  public startNewLap(): void {
    this.recordedFrames = [];
    this.recordTimer = 0;
    this.playbackIdx = 0;
  }

  public getRecordedFrames(): GhostFrame[] {
    return this.recordedFrames;
  }

  public update(opts: {
    lapTime: number;
    playerPos: THREE.Vector3;
    playerHeading: number;
    recordingActive: boolean;
    showGhost: boolean;
    dt: number;
  }): void {
    const { lapTime, playerPos, playerHeading, recordingActive, showGhost, dt } = opts;

    // 1. Sample current lap at ~7 Hz (0.14s) for compact ghost storage
    if (recordingActive && lapTime >= 0) {
      this.recordTimer += dt;
      if (this.recordedFrames.length === 0 || this.recordTimer >= 0.14) {
        this.recordTimer = 0;
        if (this.recordedFrames.length < 900) {
          this.recordedFrames.push([lapTime, playerPos.x, playerPos.y, playerPos.z, playerHeading]);
        }
      }
    }

    // 2. Smoothly interpolate stored Ghost Car at current lapTime
    if (!showGhost || this.playbackFrames.length < 2 || lapTime < 0) {
      this.mesh.visible = false;
      return;
    }

    const frames = this.playbackFrames;
    const lastFrame = frames[frames.length - 1];
    if (lapTime > lastFrame[0] + 0.5) {
      this.mesh.visible = false;
      return;
    }

    if (this.playbackIdx >= frames.length - 1 || frames[this.playbackIdx][0] > lapTime) {
      this.playbackIdx = 0;
    }
    while (this.playbackIdx < frames.length - 2 && frames[this.playbackIdx + 1][0] < lapTime) {
      this.playbackIdx++;
    }

    const f0 = frames[this.playbackIdx];
    const f1 = frames[this.playbackIdx + 1];
    const span = Math.max(0.001, f1[0] - f0[0]);
    const alpha = THREE.MathUtils.clamp((lapTime - f0[0]) / span, 0, 1);

    this.mesh.position.set(
      THREE.MathUtils.lerp(f0[1], f1[1], alpha),
      THREE.MathUtils.lerp(f0[2], f1[2], alpha) + 0.08,
      THREE.MathUtils.lerp(f0[3], f1[3], alpha)
    );
    const hDiff = Math.atan2(Math.sin(f1[4] - f0[4]), Math.cos(f1[4] - f0[4]));
    this.mesh.rotation.set(0, f0[4] + hDiff * alpha, 0);
    this.mesh.visible = true;
  }

  private createGhostMesh(): THREE.Group {
    const group = new THREE.Group();
    this.holoMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0xf5d896,
      transparent: true,
      opacity: 0.55,
      wireframe: true,
    });

    const bodyGeo = new THREE.BoxGeometry(1.75, 0.58, 4.4);
    const body = new THREE.Mesh(bodyGeo, this.holoMat);
    body.position.set(0, 0.42, 0);
    const wire = new THREE.Mesh(bodyGeo, this.wireMat);
    wire.position.set(0, 0.42, 0);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 0.65), this.holoMat);
    wing.position.set(0, 0.92, -1.95);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.55), this.holoMat);
    nose.position.set(0, 0.22, 2.25);

    group.add(body, wire, wing, nose);
    return group;
  }
}
