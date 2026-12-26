import * as THREE from 'three';

export type CircuitId = 'vegas-strip' | 'sky-coast' | 'aether-canyon';

export interface CircuitMeta {
  id: CircuitId;
  name: string;
  tag: string;
  desc: string;
}

export const CIRCUIT_CATALOG: Record<CircuitId, CircuitMeta> = {
  'vegas-strip': {
    id: 'vegas-strip',
    name: '拉斯維加斯大道 F1 賽道',
    tag: '極速街道',
    desc: '還原拉斯維加斯 F1 路線：超長大道直路、MSG 球體大彎、Koval 直路與 1–4 號連續彎。',
  },
  'sky-coast': {
    id: 'sky-coast',
    name: '碧藍高架高速賽道',
    tag: '高速直路',
    desc: '超長海空大直路＋高速懸崖彎，適合極速低阻與均衡空力配置。',
  },
  'aether-canyon': {
    id: 'aether-canyon',
    name: '浮空峽谷技術賽道',
    tag: '多彎技術',
    desc: '連續 S 彎、髮夾彎與高低起伏石橋，極考驗高下壓力與循跡煞車。',
  },
};

export interface TrackSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3; // right-hand lateral vector in XZ
  curvature: number;     // signed curvature (rad/m)
  elevation: number;
}

export interface TrackZone {
  startT: number;
  endT: number;
}

export interface IdealLineSample {
  lateral: number;
  targetSpeedMs: number;
  brakeIntensity: number; // 0 = full throttle (green), 0.5 = lift/trail (amber), 1 = heavy braking (red)
}

export class SkyCircuit {
  public readonly id: CircuitId;
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly samples: TrackSample[] = [];
  public readonly idealLine: IdealLineSample[] = [];
  public readonly referenceLapSec: number;
  public readonly sampleCount = 960;
  public readonly totalLength: number;
  public readonly trackWidth = 15.5;
  public readonly drsDetectionT = 0.72;
  public readonly drsZone: TrackZone = { startT: 0.74, endT: 0.90 };
  public readonly pitZone: TrackZone = { startT: 0.91, endT: 0.06 };
  public readonly pitBoxT = 0.985;
  public racingLineMesh: THREE.Mesh | null = null;

  constructor(circuitId: CircuitId = 'vegas-strip') {
    this.id = circuitId;

    const controlPoints: THREE.Vector3[] =
      circuitId === 'vegas-strip'
        ? [
            // Authentic Las Vegas F1 Strip layout (Counter-Clockwise: +X = East, -Z = North, +Z = South)
            new THREE.Vector3(40, 2, 340),     // Start/Finish on E. Harmon Ave (heading East)
            new THREE.Vector3(175, 2, 340),    // Approach Turn 14
            new THREE.Vector3(215, 2, 330),    // Turn 14 sweeping left onto Paddock / Sadie Ln
            new THREE.Vector3(255, 2, 265),    // Sadie Ln straight
            new THREE.Vector3(282, 2, 200),    // Turn 1 sharp left hairpin
            new THREE.Vector3(242, 2, 198),    // Turn 2 left-right entry
            new THREE.Vector3(222, 2, 245),    // Turn 3 tight hairpin right
            new THREE.Vector3(178, 2, 244),    // Turn 4 onto Koval Ln (heading North)
            new THREE.Vector3(165, 2, 185),    // Koval Ln South
            new THREE.Vector3(165, 3, 55),     // Koval Ln Mid (Westin)
            new THREE.Vector3(165, 4, -75),    // Turn 5 90-deg right onto Westchester Dr
            new THREE.Vector3(225, 4, -85),    // Westchester Dr East
            new THREE.Vector3(285, 5, -125),   // Turn 6 sweeping left around MSG Sphere (East)
            new THREE.Vector3(268, 5, -195),   // Turn 6 sweeping around MSG Sphere (North-East)
            new THREE.Vector3(190, 4, -225),   // Sands Ave WNW
            new THREE.Vector3(110, 4, -245),   // Turn 7 kink right
            new THREE.Vector3(72, 5, -315),    // Turn 8 fast left sweeper
            new THREE.Vector3(-10, 5, -360),   // Turn 9 sharp left at Spring Mountain Rd / Treasure Island
            new THREE.Vector3(-75, 4, -275),   // Palazzo / Venetian diagonal
            new THREE.Vector3(-135, 3, -175),  // Turn 10 fast left kink onto Las Vegas Blvd (The Strip)
            new THREE.Vector3(-160, 2, -60),   // The Strip North (Harrah's / Linq)
            new THREE.Vector3(-160, 2, 100),   // The Strip Mid (Flamingo / Caesars / Bellagio)
            new THREE.Vector3(-160, 2, 265),   // The Strip South (Cosmopolitan)
            new THREE.Vector3(-150, 2, 312),   // Turn 11 braking left onto W. Harmon Ave
            new THREE.Vector3(-110, 2, 340),   // Turn 12 onto E. Harmon Ave (heading East)
            new THREE.Vector3(-35, 2, 340),    // Turn 13 flat-out toward Start/Finish
          ]
        : circuitId === 'aether-canyon'
          ? [
              // Technical sky-canyon circuit
              new THREE.Vector3(0, 2, 0),
              new THREE.Vector3(135, 3, -2),
              new THREE.Vector3(245, 7, -18),
              new THREE.Vector3(270, 12, -98),
              new THREE.Vector3(175, 16, -125),
              new THREE.Vector3(195, 19, -220),
              new THREE.Vector3(95, 15, -270),
              new THREE.Vector3(20, 10, -190),
              new THREE.Vector3(-65, 13, -255),
              new THREE.Vector3(-170, 17, -230),
              new THREE.Vector3(-140, 12, -135),
              new THREE.Vector3(-255, 8, -110),
              new THREE.Vector3(-270, 4, -22),
              new THREE.Vector3(-140, 2, 0),
            ]
          : [
              // Sweeping coastal cliff circuit (~2.0 km)
              new THREE.Vector3(0, 2, 0),
              new THREE.Vector3(140, 2.5, -4),
              new THREE.Vector3(265, 5, -26),
              new THREE.Vector3(345, 11, -95),
              new THREE.Vector3(355, 15, -195),
              new THREE.Vector3(270, 16, -265),
              new THREE.Vector3(165, 12, -235),
              new THREE.Vector3(105, 9, -170),
              new THREE.Vector3(35, 11, -210),
              new THREE.Vector3(-65, 14, -275),
              new THREE.Vector3(-195, 12, -265),
              new THREE.Vector3(-290, 7, -185),
              new THREE.Vector3(-305, 4, -75),
              new THREE.Vector3(-235, 2, -10),
              new THREE.Vector3(-120, 2, 0),
            ];

    this.curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', circuitId === 'vegas-strip' ? 0.32 : 0.45);
    this.totalLength = this.curve.getLength();

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const normal = new THREE.Vector3().crossVectors(tangent, up).normalize();

      const dt = 1 / this.sampleCount;
      const tPrev = (t - dt + 1) % 1;
      const tNext = (t + dt) % 1;
      const tanPrev = this.curve.getTangentAt(tPrev).normalize();
      const tanNext = this.curve.getTangentAt(tNext).normalize();
      const dTan = new THREE.Vector3().subVectors(tanNext, tanPrev);
      const ds = (2 * this.totalLength) / this.sampleCount;
      // Positive curvature = right turn, negative = left turn
      const curvature = dTan.dot(normal) / ds;

      this.samples.push({
        point,
        tangent,
        normal,
        curvature,
        elevation: point.y,
      });
    }

    this.referenceLapSec = this.computeIdealRacingLine();
  }

  /**
   * Computes a C2-smooth Outside -> Apex -> Outside racing line and physics-based
   * braking/acceleration speed profile across all 960 cyclic track samples.
   */
  private computeIdealRacingLine(): number {
    const N = this.sampleCount;
    const ds = this.totalLength / N;
    const maxLat = this.trackWidth * 0.36; // ~5.58m inside 7.75m half-width

    // 1. Cyclic Gaussian-smoothed curvature signal
    const smoothCurv = new Float64Array(N);
    const radius = 8;
    for (let i = 0; i < N; i++) {
      let sum = 0;
      let wSum = 0;
      for (let k = -radius; k <= radius; k++) {
        const w = Math.exp(-(k * k) / (2 * 4.0 * 4.0));
        sum += this.samples[(i + k + N) % N].curvature * w;
        wSum += w;
      }
      smoothCurv[i] = sum / wSum;
    }

    // 2. Continuous raw lateral offset: swing outside before/after turns, hug apex at peak curvature
    const aheadStep = Math.round(52 / ds);
    const prevStep = Math.round(42 / ds);
    let lat = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const cHere = smoothCurv[i];
      const cAhead = smoothCurv[(i + aheadStep) % N];
      const cPrev = smoothCurv[(i - prevStep + N) % N];

      const apexPull = Math.sign(cHere) * Math.tanh(Math.abs(cHere) * 95) * maxLat * 1.15;
      const entrySwing = -Math.sign(cAhead) * Math.tanh(Math.abs(cAhead) * 75) * maxLat * 0.78;
      const exitSwing = -Math.sign(cPrev) * Math.tanh(Math.abs(cPrev) * 70) * maxLat * 0.62;

      // Apex pull smoothly dominates at the corner itself, outside swing dominates on approach/exit
      const apexWeight = Math.min(1, Math.abs(cHere) * 125);
      const raw = apexPull * (0.45 + 0.55 * apexWeight) + (entrySwing + exitSwing) * (1 - apexWeight * 0.78);
      lat[i] = THREE.MathUtils.clamp(raw, -maxLat, maxLat);
    }

    // 3. 28 iterations of cyclic Laplacian smoothing for silky-smooth C2 line with zero kinks
    let latTmp = new Float64Array(N);
    for (let iter = 0; iter < 28; iter++) {
      for (let i = 0; i < N; i++) {
        const prev = lat[(i - 1 + N) % N];
        const curr = lat[i];
        const next = lat[(i + 1) % N];
        latTmp[i] = prev * 0.25 + curr * 0.5 + next * 0.25;
      }
      const swap = lat;
      lat = latTmp;
      latTmp = swap;
    }

    // 4. Compute effective path points & curvature along the smoothed racing line
    const linePts: THREE.Vector3[] = new Array(N);
    for (let i = 0; i < N; i++) {
      const s = this.samples[i];
      linePts[i] = s.point.clone().addScaledVector(s.normal, lat[i]);
    }

    // 5. Physics speed profile (forward accel + backward braking passes)
    // Represents the "Perfect Reference Ghost" theoretical lap (faster than all human-like AI!)
    const vTop = 87.5;     // ~315 km/h reference top speed
    const aLatBase = 25.5; // cornering grip + downforce effective lateral accel (m/s^2)
    const aBrake = 29.0;   // carbon brake decel (m/s^2)
    const aAccel = 14.8;   // progressive acceleration (m/s^2)

    const v = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const pPrev = linePts[(i - 2 + N) % N];
      const pCurr = linePts[i];
      const pNext = linePts[(i + 2) % N];
      const v1x = pCurr.x - pPrev.x;
      const v1z = pCurr.z - pPrev.z;
      const v2x = pNext.x - pCurr.x;
      const v2z = pNext.z - pCurr.z;
      const l1 = Math.hypot(v1x, v1z) || 1;
      const l2 = Math.hypot(v2x, v2z) || 1;
      const dot = THREE.MathUtils.clamp((v1x * v2x + v1z * v2z) / (l1 * l2), -1, 1);
      const angle = Math.acos(dot);
      const effCurv = angle / Math.max(0.5, (l1 + l2) * 0.5);
      // Downforce bonus at higher speeds
      const cornerLimit = effCurv > 0.0007 ? Math.sqrt(aLatBase / effCurv) : vTop;
      v[i] = Math.min(vTop, Math.max(18.0, cornerLimit));
    }

    // Two full cyclic backward braking passes
    for (let pass = 0; pass < 2; pass++) {
      for (let i = N - 1; i >= 0; i--) {
        const nextIdx = (i + 1) % N;
        const segLen = linePts[i].distanceTo(linePts[nextIdx]);
        const maxEntryV = Math.sqrt(v[nextIdx] * v[nextIdx] + 2 * aBrake * segLen);
        if (v[i] > maxEntryV) v[i] = maxEntryV;
      }
    }

    // Two full cyclic forward acceleration passes
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < N; i++) {
        const prevIdx = (i - 1 + N) % N;
        const segLen = linePts[prevIdx].distanceTo(linePts[i]);
        const maxExitV = Math.sqrt(v[prevIdx] * v[prevIdx] + 2 * aAccel * segLen);
        if (v[i] > maxExitV) v[i] = maxExitV;
      }
    }

    // 6. Compute smooth braking intensity (0 = green, 0.5 = amber, 1 = red)
    const rawBrake = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const nextIdx = (i + 1) % N;
      const segLen = Math.max(0.5, linePts[i].distanceTo(linePts[nextIdx]));
      const reqDecel = (v[i] * v[i] - v[nextIdx] * v[nextIdx]) / (2 * segLen);
      if (reqDecel > 1.5) {
        rawBrake[i] = THREE.MathUtils.clamp(reqDecel / (aBrake * 0.78), 0, 1);
      } else {
        // Mild amber hint right at tight apexes when speed is near corner limit
        rawBrake[i] = Math.abs(smoothCurv[i]) > 0.011 ? 0.32 : 0;
      }
    }

    let totalTime = 0;
    this.idealLine.length = 0;
    for (let i = 0; i < N; i++) {
      // Smooth brake intensity over ±4 samples for silky color gradients
      let bSum = 0;
      let bW = 0;
      for (let k = -4; k <= 4; k++) {
        const w = 1 - Math.abs(k) / 5;
        bSum += rawBrake[(i + k + N) % N] * w;
        bW += w;
      }
      this.idealLine.push({
        lateral: lat[i],
        targetSpeedMs: v[i],
        brakeIntensity: THREE.MathUtils.clamp(bSum / bW, 0, 1),
      });
      const nextIdx = (i + 1) % N;
      const segLen = linePts[i].distanceTo(linePts[nextIdx]);
      totalTime += segLen / Math.max(10, (v[i] + v[nextIdx]) * 0.5);
    }

    return Math.round(totalTime * 100) / 100;
  }

  public getIdealLineAt(t: number): IdealLineSample {
    const wrapped = ((t % 1) + 1) % 1;
    const fIdx = wrapped * this.sampleCount;
    const i0 = Math.floor(fIdx) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const alpha = fIdx - Math.floor(fIdx);
    const a = this.idealLine[i0];
    const b = this.idealLine[i1];
    return {
      lateral: THREE.MathUtils.lerp(a.lateral, b.lateral, alpha),
      targetSpeedMs: THREE.MathUtils.lerp(a.targetSpeedMs, b.targetSpeedMs, alpha),
      brakeIntensity: THREE.MathUtils.lerp(a.brakeIntensity, b.brakeIntensity, alpha),
    };
  }

  /**
   * Generates a complete [tSec, x, y, z, heading] frame sequence for the Practice Mode
   * Official Reference Ghost Car running the theoretical optimal lap.
   */
  public buildReferenceGhostFrames(): [number, number, number, number, number][] {
    const frames: [number, number, number, number, number][] = [];
    const N = this.sampleCount;
    let timeSec = 0;
    let lastEmit = -1;
    for (let i = 0; i <= N; i++) {
      const idx = i % N;
      const nextIdx = (i + 1) % N;
      const s = this.samples[idx];
      const il = this.idealLine[idx];
      const pos = s.point.clone().addScaledVector(s.normal, il.lateral);

      const sNext = this.samples[nextIdx];
      const ilNext = this.idealLine[nextIdx];
      const posNext = sNext.point.clone().addScaledVector(sNext.normal, ilNext.lateral);

      if (i === 0 || i === N || timeSec - lastEmit >= 0.14) {
        const heading = Math.atan2(posNext.x - pos.x, posNext.z - pos.z);
        frames.push([
          Math.round(timeSec * 100) / 100,
          Math.round(pos.x * 100) / 100,
          Math.round((s.elevation + 0.35) * 100) / 100,
          Math.round(pos.z * 100) / 100,
          Math.round(heading * 1000) / 1000,
        ]);
        lastEmit = timeSec;
      }
      const segLen = pos.distanceTo(posNext);
      timeSec += segLen / Math.max(10, (il.targetSpeedMs + ilNext.targetSpeedMs) * 0.5);
    }
    return frames;
  }

  private refCumTimes: number[] | null = null;

  /**
   * Returns the official reference elapsed lap time (in seconds) at normalized track progress t (0..1).
   */
  public getReferenceTimeAt(t: number): number {
    if (!this.refCumTimes) {
      const N = this.sampleCount;
      const arr = new Array<number>(N + 1);
      let acc = 0;
      arr[0] = 0;
      for (let i = 0; i < N; i++) {
        const nextIdx = (i + 1) % N;
        const s = this.samples[i];
        const il = this.idealLine[i];
        const pos = s.point.clone().addScaledVector(s.normal, il.lateral);
        const sNext = this.samples[nextIdx];
        const ilNext = this.idealLine[nextIdx];
        const posNext = sNext.point.clone().addScaledVector(sNext.normal, ilNext.lateral);
        const segLen = pos.distanceTo(posNext);
        acc += segLen / Math.max(10, (il.targetSpeedMs + ilNext.targetSpeedMs) * 0.5);
        arr[i + 1] = acc;
      }
      this.refCumTimes = arr;
    }
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    const fIdx = clamped * this.sampleCount;
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(this.sampleCount, i0 + 1);
    const alpha = fIdx - i0;
    return THREE.MathUtils.lerp(this.refCumTimes[i0], this.refCumTimes[i1], alpha);
  }

  public getSampleAt(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const fIdx = wrapped * this.sampleCount;
    const i0 = Math.floor(fIdx) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const alpha = fIdx - Math.floor(fIdx);
    const s0 = this.samples[i0];
    const s1 = this.samples[i1];

    const point = new THREE.Vector3().lerpVectors(s0.point, s1.point, alpha);
    const tangent = new THREE.Vector3().lerpVectors(s0.tangent, s1.tangent, alpha).normalize();
    const normal = new THREE.Vector3().lerpVectors(s0.normal, s1.normal, alpha).normalize();
    const curvature = THREE.MathUtils.lerp(s0.curvature, s1.curvature, alpha);
    return { point, tangent, normal, curvature, elevation: point.y };
  }

  public projectPosition(pos: THREE.Vector3, hintT?: number): {
    t: number;
    lateral: number;
    sample: TrackSample;
    distSq: number;
  } {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintT !== undefined) {
      const centerIdx = Math.floor((((hintT % 1) + 1) % 1) * this.sampleCount);
      const window = 28;
      for (let offset = -window; offset <= window; offset++) {
        const idx = (centerIdx + offset + this.sampleCount) % this.sampleCount;
        const p = this.samples[idx].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    // Fallback global search if far from hint
    if (bestDistSq > 900) {
      bestDistSq = Infinity;
      for (let i = 0; i < this.sampleCount; i++) {
        const p = this.samples[i].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    // Refine sub-sample t via projection onto tangent
    const base = this.samples[bestIdx];
    const rel = new THREE.Vector3().subVectors(pos, base.point);
    const along = rel.dot(base.tangent);
    const refinedT = (((bestIdx / this.sampleCount) + along / this.totalLength) % 1 + 1) % 1;
    const sample = this.getSampleAt(refinedT);
    const relRefined = new THREE.Vector3().subVectors(pos, sample.point);
    const lateral = relRefined.dot(sample.normal);

    return {
      t: refinedT,
      lateral,
      sample,
      distSq: relRefined.x * relRefined.x + relRefined.z * relRefined.z,
    };
  }

  public isInDrsZone(t: number): boolean {
    return t >= this.drsZone.startT && t <= this.drsZone.endT;
  }

  public isInPitWindow(t: number): boolean {
    return t >= this.pitZone.startT || t <= this.pitZone.endT;
  }

  public getPitLaneCenterOffset(): number {
    return this.trackWidth * 0.5 + 5.2;
  }

  /** Build the Granblue Fantasy sunlit coastal sky-circuit 3D scenery */
  public buildSceneGroup(): THREE.Group {
    const group = new THREE.Group();

    // 1. Hand-painted stylized road surface with subtle asphalt/stone grain
    const roadTex = this.createRoadTexture();
    const roadGeo = this.createRibbonGeometry(this.trackWidth, 0.0, 380, 0.0);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.72,
      metalness: 0.05,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // 2. Red & white F1 kerbs on both edges
    const kerbTex = this.createKerbTexture();
    const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.65 });
    const leftKerb = new THREE.Mesh(this.createRibbonGeometry(1.3, -this.trackWidth * 0.5 - 0.55, 380, 0.04), kerbMat);
    const rightKerb = new THREE.Mesh(this.createRibbonGeometry(1.3, this.trackWidth * 0.5 + 0.55, 380, 0.04), kerbMat);
    leftKerb.receiveShadow = true;
    rightKerb.receiveShadow = true;
    group.add(leftKerb, rightKerb);

    // 3. Ornate Granblue stone viaduct deck underneath the track
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xd9cbb3,
      roughness: 0.85,
      metalness: 0.04,
    });
    const deckGeo = this.createDeckGeometry(this.trackWidth + 4.4, 2.2, 280);
    const deckMesh = new THREE.Mesh(deckGeo, stoneMat);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    group.add(deckMesh);

    // 4. Pit Lane strip on the right side near start/finish
    const pitMat = new THREE.MeshStandardMaterial({
      color: 0x3f4756,
      roughness: 0.78,
    });
    const pitGeo = this.createPartialRibbonGeometry(
      this.pitZone.startT,
      this.pitZone.endT,
      6.4,
      this.getPitLaneCenterOffset(),
      0.03
    );
    const pitMesh = new THREE.Mesh(pitGeo, pitMat);
    pitMesh.receiveShadow = true;
    group.add(pitMesh);

    // Pit Box glowing gold frame
    const pitBoxSample = this.getSampleAt(this.pitBoxT);
    const pitBoxPos = pitBoxSample.point
      .clone()
      .addScaledVector(pitBoxSample.normal, this.getPitLaneCenterOffset());
    const pitBoxGeo = new THREE.PlaneGeometry(4.2, 8.5);
    const pitBoxMat = new THREE.MeshBasicMaterial({
      color: 0xf5c869,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });
    const pitBoxMesh = new THREE.Mesh(pitBoxGeo, pitBoxMat);
    pitBoxMesh.position.copy(pitBoxPos).add(new THREE.Vector3(0, 0.08, 0));
    pitBoxMesh.rotation.x = -Math.PI / 2;
    pitBoxMesh.rotation.z = -Math.atan2(pitBoxSample.tangent.x, pitBoxSample.tangent.z);
    group.add(pitBoxMesh);

    // 5. Stone Viaduct Pillars & Low Parapet Guardrails (Instanced for high FPS)
    const pillarCount = 48;
    const pillarGeo = new THREE.BoxGeometry(3.2, 58, 3.2);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, stoneMat, pillarCount * 2);
    const dummy = new THREE.Object3D();
    let pIdx = 0;
    for (let i = 0; i < pillarCount; i++) {
      const t = i / pillarCount;
      const s = this.getSampleAt(t);
      for (const side of [-1, 1]) {
        const p = s.point.clone().addScaledVector(s.normal, side * (this.trackWidth * 0.5 + 1.4));
        dummy.position.set(p.x, p.y - 31, p.z);
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
        dummy.updateMatrix();
        pillarInst.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    pillarInst.instanceMatrix.needsUpdate = true;
    group.add(pillarInst);

    // 6. Start/Finish Grand Stone Arch + DRS Zone Cyan Arch
    group.add(this.createGateArch(0.0, 0xd8b46a, 0x1e3a5f, true));
    group.add(this.createGateArch(this.drsZone.startT, 0x38bdf8, 0x0f2942, false));

    // 6b. Toggleable 3D Ideal Racing Line (Green = Gas, Amber = Lift, Red = Brake)
    this.racingLineMesh = this.createIdealRacingLine();
    group.add(this.racingLineMesh);

    // 6c. F1 150m / 100m / 50m Braking Distance Boards & Corner Chevron Arrows
    group.add(this.buildBrakingAndCornerBoards());

    // 6d. Iconic Glowing Aether Sphere Landmark cleanly centered inside Turn 5-6 (Las Vegas Strip)
    if (this.id === 'vegas-strip') {
      const sphereGeo = new THREE.SphereGeometry(22, 28, 20);
      const sphereMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.4,
      });
      const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
      sphereMesh.position.set(224, 24, -152);
      group.add(sphereMesh);

      const ringGeo = new THREE.TorusGeometry(26, 1.1, 10, 48);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf5d896 });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(224, 24, -152);
      ringMesh.rotation.x = Math.PI * 0.42;
      group.add(ringMesh);
    }

    // 7. Granblue Azure Sea & Floating Sky-Islands + Painterly Clouds
    const seaGeo = new THREE.PlaneGeometry(3600, 3600);
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x1d70a2,
      roughness: 0.25,
      metalness: 0.15,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -42;
    group.add(sea);

    // Coastal cliffs & floating islands (strictly cleared from all track road samples!)
    const cliffMat = new THREE.MeshStandardMaterial({ color: 0xb79f7d, roughness: 0.92, flatShading: true });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x5d9c59, roughness: 0.88, flatShading: true });
    const islandSpecs =
      this.id === 'vegas-strip'
        ? [
            { x: 0, y: -22, z: 75, rx: 72, ry: 34, rz: 85 },     // Safe central courtyard island between Strip & Koval
            { x: 470, y: 12, z: -120, rx: 90, ry: 75, rz: 85 },
            { x: -420, y: 18, z: -140, rx: 95, ry: 80, rz: 95 },
            { x: 40, y: 34, z: -560, rx: 110, ry: 65, rz: 85 },
            { x: -380, y: 30, z: 320, rx: 85, ry: 50, rz: 75 },
            { x: 470, y: 36, z: 310, rx: 80, ry: 48, rz: 75 },
            { x: 20, y: 20, z: 540, rx: 100, ry: 55, rz: 80 },
          ]
        : [
            { x: 180, y: -12, z: -135, rx: 68, ry: 42, rz: 58 },
            { x: -135, y: -16, z: -140, rx: 85, ry: 44, rz: 70 },
            { x: 460, y: 12, z: -140, rx: 90, ry: 75, rz: 85 },
            { x: -450, y: 18, z: -190, rx: 95, ry: 80, rz: 95 },
            { x: 50, y: 34, z: -470, rx: 110, ry: 65, rz: 85 },
            { x: -240, y: 42, z: 240, rx: 75, ry: 45, rz: 65 },
            { x: 340, y: 48, z: 230, rx: 70, ry: 38, rz: 60 },
          ];

    for (const isl of islandSpecs) {
      // Safety clearance guard: never place an island if it could clip any road sample
      const safeRadius = Math.max(isl.rx, isl.rz) + 22;
      const safeRadiusSq = safeRadius * safeRadius;
      let clipsTrack = false;
      for (let i = 0; i < this.samples.length; i += 6) {
        const p = this.samples[i].point;
        const dx = p.x - isl.x;
        const dz = p.z - isl.z;
        if (dx * dx + dz * dz < safeRadiusSq && isl.y + isl.ry > p.y - 4) {
          clipsTrack = true;
          break;
        }
      }
      if (clipsTrack) continue;

      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), cliffMat);
      rock.position.set(isl.x, isl.y, isl.z);
      rock.scale.set(isl.rx, isl.ry, isl.rz);
      group.add(rock);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(isl.rx * 0.72, isl.rx * 0.85, 7, 9), grassMat);
      cap.position.set(isl.x, isl.y + isl.ry * 0.72, isl.z);
      group.add(cap);
    }

    // Painterly Granblue Cloud Clusters (Instanced spheres)
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xfff8ec });
    const cloudCount = 72;
    const cloudInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), cloudMat, cloudCount);
    for (let i = 0; i < cloudCount; i++) {
      const angle = (i / cloudCount) * Math.PI * 2;
      const dist = 520 + (i % 5) * 140;
      const cx = Math.cos(angle) * dist + ((i * 73) % 90) - 45;
      const cz = Math.sin(angle) * dist - 120 + ((i * 41) % 90) - 45;
      const cy = 65 + (i % 4) * 28;
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, i * 0.6, 0);
      const sx = 44 + (i % 4) * 18;
      const sy = 16 + (i % 3) * 8;
      dummy.scale.set(sx, sy, sx * 0.75);
      dummy.updateMatrix();
      cloudInst.setMatrixAt(i, dummy.matrix);
    }
    cloudInst.instanceMatrix.needsUpdate = true;
    group.add(cloudInst);

    return group;
  }

  private createGateArch(t: number, trimHex: number, bodyHex: number, isStart: boolean): THREE.Group {
    const arch = new THREE.Group();
    const s = this.getSampleAt(t);
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.6, metalness: 0.25 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: trimHex,
      roughness: 0.35,
      metalness: 0.6,
      emissive: isStart ? 0x221604 : 0x0b4f78,
      emissiveIntensity: 0.55,
    });

    const halfW = this.trackWidth * 0.5 + 1.8;
    const pillarGeo = new THREE.BoxGeometry(1.5, 11, 1.5);
    const leftP = new THREE.Mesh(pillarGeo, bodyMat);
    leftP.position.set(-halfW, 5.5, 0);
    const rightP = new THREE.Mesh(pillarGeo, bodyMat);
    rightP.position.set(halfW, 5.5, 0);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 2.4, 1.6, 1.8), bodyMat);
    beam.position.set(0, 10.6, 0);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 2.6, 0.35, 1.95), trimMat);
    trim.position.set(0, 9.75, 0);

    arch.add(leftP, rightP, beam, trim);
    arch.position.copy(s.point);
    arch.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
    return arch;
  }

  private createRoadTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#474f5c';
    ctx.fillRect(0, 0, 256, 512);

    // Subtle rubbered-in racing groove in the center
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#515a68');
    grad.addColorStop(0.25, '#3b424e');
    grad.addColorStop(0.5, '#464e5b');
    grad.addColorStop(0.75, '#3b424e');
    grad.addColorStop(1, '#515a68');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle painterly stone/asphalt flecks
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,230,0.04)' : 'rgba(15,23,42,0.07)';
      ctx.fillRect((i * 53) % 256, (i * 97) % 512, 3, 6);
    }

    // Crisp white track-limit lines
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, 0, 6, 512);
    ctx.fillRect(240, 0, 6, 512);

    // Faint golden center filigree dashes
    ctx.fillStyle = 'rgba(229, 193, 112, 0.35)';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(126, y, 4, 28);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 140);
    tex.anisotropy = 8;
    return tex;
  }

  private createKerbTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#c83e3b';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 64, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 220);
    return tex;
  }

  private createRibbonGeometry(width: number, lateralOffset: number, segments: number, yOffset: number): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = (i % segments) / segments;
      const s = this.getSampleAt(t);
      const left = s.point.clone().addScaledVector(s.normal, lateralOffset - width * 0.5);
      const right = s.point.clone().addScaledVector(s.normal, lateralOffset + width * 0.5);
      positions.push(left.x, left.y + yOffset, left.z);
      positions.push(right.x, right.y + yOffset, right.z);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, i / segments, 1, i / segments);

      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  private createPartialRibbonGeometry(
    startT: number,
    endT: number,
    width: number,
    lateralOffset: number,
    yOffset: number
  ): THREE.BufferGeometry {
    const span = endT >= startT ? endT - startT : 1 - startT + endT;
    const segments = 40;
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = (startT + (i / segments) * span) % 1;
      const s = this.getSampleAt(t);
      const left = s.point.clone().addScaledVector(s.normal, lateralOffset - width * 0.5);
      const right = s.point.clone().addScaledVector(s.normal, lateralOffset + width * 0.5);
      positions.push(left.x, left.y + yOffset, left.z);
      positions.push(right.x, right.y + yOffset, right.z);
      normals.push(0, 1, 0, 0, 1, 0);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return geo;
  }

  private createDeckGeometry(width: number, thickness: number, segments: number): THREE.BufferGeometry {
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = (i % segments) / segments;
      const s = this.getSampleAt(t);
      const lTop = s.point.clone().addScaledVector(s.normal, -width * 0.5);
      const rTop = s.point.clone().addScaledVector(s.normal, width * 0.5);
      positions.push(
        lTop.x, lTop.y - 0.12, lTop.z,
        rTop.x, rTop.y - 0.12, rTop.z,
        lTop.x, lTop.y - thickness, lTop.z,
        rTop.x, rTop.y - thickness, rTop.z
      );

      if (i < segments) {
        const a = i * 4;
        const n = a + 4;
        // Top (+Y), left side (-normal), right side (+normal)
        indices.push(a, a + 1, n, a + 1, n + 1, n);
        indices.push(a + 2, a, n + 2, a, n, n + 2);
        indices.push(a + 1, a + 3, n + 1, a + 3, n + 3, n + 1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  public setRacingLineVisible(visible: boolean): void {
    if (this.racingLineMesh) {
      this.racingLineMesh.visible = visible;
    }
  }

  /** Colour-coded 3D Ideal Racing Line (Green = Full Gas, Amber = Lift/Trail-Brake, Red = Heavy Brake) */
  private createIdealRacingLine(): THREE.Mesh {
    const segs = 720;
    const halfLineW = 0.52;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const cGreen = new THREE.Color(0x22c55e);
    const cAmber = new THREE.Color(0xf59e0b);
    const cRed = new THREE.Color(0xef4444);
    const tmpCol = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);

    // Precompute smooth 3D center points along the C2 ideal racing line
    const centers: THREE.Vector3[] = new Array(segs);
    const brakes: number[] = new Array(segs);
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const s = this.getSampleAt(t);
      const il = this.getIdealLineAt(t);
      centers[i] = s.point.clone().addScaledVector(s.normal, il.lateral);
      brakes[i] = il.brakeIntensity;
    }

    for (let i = 0; i <= segs; i++) {
      const idx = i % segs;
      const prevIdx = (idx - 1 + segs) % segs;
      const nextIdx = (idx + 1) % segs;
      const center = centers[idx];
      const tangent = new THREE.Vector3().subVectors(centers[nextIdx], centers[prevIdx]).normalize();
      const sideNormal = new THREE.Vector3().crossVectors(tangent, up).normalize();

      // Smooth continuous color gradient: Green (0) -> Amber (0.45) -> Red (0.85+)
      const b = brakes[idx];
      if (b <= 0.45) {
        tmpCol.copy(cGreen).lerp(cAmber, THREE.MathUtils.clamp(b / 0.45, 0, 1));
      } else {
        tmpCol.copy(cAmber).lerp(cRed, THREE.MathUtils.clamp((b - 0.45) / 0.40, 0, 1));
      }

      const left = center.clone().addScaledVector(sideNormal, -halfLineW);
      const right = center.clone().addScaledVector(sideNormal, halfLineW);

      positions.push(left.x, left.y + 0.09, left.z, right.x, right.y + 0.09, right.z);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b, tmpCol.r, tmpCol.g, tmpCol.b);

      if (i < segs) {
        const a = i * 2;
        const bIdx = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, bIdx, c, bIdx, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    return new THREE.Mesh(geo, mat);
  }

  /** Place 150m / 100m / 50m Braking Distance Boards and Corner Chevron Arrows before major turns */
  private buildBrakingAndCornerBoards(): THREE.Group {
    const group = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const postGeo = new THREE.BoxGeometry(0.16, 2.2, 0.16);
    const boardGeo = new THREE.PlaneGeometry(2.1, 1.15);
    const chevronGeo = new THREE.PlaneGeometry(4.4, 1.35);

    const tex150 = this.createSignTexture('150', '#0c1829', '#f5d896', '#d4b06a');
    const tex100 = this.createSignTexture('100', '#0c1829', '#fbbf24', '#f59e0b');
    const tex50 = this.createSignTexture('50', '#450a0a', '#fef08a', '#ef4444');
    const texRight = this.createSignTexture('▶ ▶ ▶', '#0c1829', '#facc15', '#eab308');
    const texLeft = this.createSignTexture('◀ ◀ ◀', '#0c1829', '#facc15', '#eab308');

    const mat150 = new THREE.MeshBasicMaterial({ map: tex150, side: THREE.DoubleSide });
    const mat100 = new THREE.MeshBasicMaterial({ map: tex100, side: THREE.DoubleSide });
    const mat50 = new THREE.MeshBasicMaterial({ map: tex50, side: THREE.DoubleSide });
    const matRight = new THREE.MeshBasicMaterial({ map: texRight, side: THREE.DoubleSide });
    const matLeft = new THREE.MeshBasicMaterial({ map: texLeft, side: THREE.DoubleSide });

    // Detect sharp corner peaks spaced at least 160m apart
    const minSpacingT = 160 / this.totalLength;
    const cornerPeaks: { t: number; dir: number }[] = [];
    for (let i = 0; i < this.sampleCount; i += 4) {
      const t = i / this.sampleCount;
      const c = this.samples[i].curvature;
      if (Math.abs(c) < 0.0095) continue;
      // Check local maximum curvature
      const cPrev = Math.abs(this.samples[(i - 4 + this.sampleCount) % this.sampleCount].curvature);
      const cNext = Math.abs(this.samples[(i + 4) % this.sampleCount].curvature);
      if (Math.abs(c) >= cPrev && Math.abs(c) >= cNext) {
        const tooClose = cornerPeaks.some((p) => {
          const d = Math.min(Math.abs(p.t - t), 1 - Math.abs(p.t - t));
          return d < minSpacingT;
        });
        if (!tooClose) {
          cornerPeaks.push({ t, dir: Math.sign(c) });
        }
      }
    }

    const placeSign = (tPos: number, sideSign: number, geo: THREE.PlaneGeometry, mat: THREE.Material, yLift = 1.9) => {
      const s = this.getSampleAt(tPos);
      const edgeOffset = sideSign * (this.trackWidth * 0.5 + 2.35);
      const pos = s.point.clone().addScaledVector(s.normal, edgeOffset);
      const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(pos.x, pos.y + 1.0, pos.z);
      group.add(post);

      const board = new THREE.Mesh(geo, mat);
      board.position.set(pos.x, pos.y + yLift, pos.z);
      board.rotation.y = yaw;
      group.add(board);
    };

    for (const peak of cornerPeaks) {
      // Outside of the corner is -peak.dir
      const outside = -peak.dir;
      const distSpecs: [number, THREE.Material][] = [
        [150, mat150],
        [100, mat100],
        [50, mat50],
      ];
      for (const [meters, mat] of distSpecs) {
        const tSign = ((peak.t - meters / this.totalLength) % 1 + 1) % 1;
        if (!this.isInPitWindow(tSign) || outside < 0) {
          placeSign(tSign, outside, boardGeo, mat, 1.85);
        }
      }
      // Corner Apex Chevron Board on outside barrier facing oncoming driver
      const tChevron = ((peak.t - 18 / this.totalLength) % 1 + 1) % 1;
      placeSign(tChevron, outside, chevronGeo, peak.dir > 0 ? matRight : matLeft, 2.05);
    }

    return group;
  }

  private createSignTexture(text: string, bg: string, fg: string, border: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = border;
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 244, 116);
    ctx.fillStyle = fg;
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }
}
