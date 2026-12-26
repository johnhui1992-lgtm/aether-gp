import * as THREE from 'three';
import {
  AERO_PARTS,
  CarSetup,
  CarTelemetry,
  ETHER_PARTS,
  ErsMode,
  InputState,
  SUSPENSION_PARTS,
  SessionMode,
  TYRE_SPECS,
  TyreCompound,
  WeatherMode,
  WeatherState,
  WheelTelemetry,
} from './types';
import { SkyCircuit } from './track';
import { RapierPhysicsWorld } from './rapierWorld';

export type AiDriverTier = 'CHAMPION' | 'MIDFIELD' | 'DEFENDER';

export interface AiRival {
  id: string;
  name: string;
  code: string;
  tier: AiDriverTier;
  color: string;
  primaryHex: number;
  accentHex: number;
  setup: CarSetup;
  t: number;
  lateral: number;
  speed: number;
  lateralVel: number;
  angularVel: number;
  steerNorm: number;
  steerAngle: number;
  lap: number;
  basePace: number;
  preferredLine: number;
  humanPhase: number;
  humanFreq: number;
  position: THREE.Vector3;
  heading: number;
  compound: TyreCompound;
  tyreTemp: number;
  tyreWear: number;
  brakeTemp: number;
  ersBattery: number;
  drsActive: boolean;
  bodyRoll: number;
  bodyPitch: number;
  stuckTimer: number;
  reverseTimer: number;
  totalTime: number;
  finished: boolean;
  pitTimer: number;
}

interface RivalBlueprint {
  id: string;
  name: string;
  code: string;
  tier: AiDriverTier;
  color: string;
  primaryHex: number;
  accentHex: number;
  pace: number; // Always < 0.96 so no human-like AI beats the 1.00 Practice Reference Ghost
  setup: CarSetup;
}

const F1_RIVAL_ROSTER: RivalBlueprint[] = [
  // Frontrunners (Champion tier: 0.915 - 0.945)
  { id: 'r01', name: 'Crimson Valkyrie', code: 'VAL', tier: 'CHAMPION', color: '#ef4444', primaryHex: 0xb91c1c, accentHex: 0xf5c869, pace: 0.945, setup: { aeroWing: 'low-drag', etherCore: 'overdrive', suspension: 'stiff', compound: 'SOFT' } },
  { id: 'r02', name: 'Solaris Crest', code: 'SOL', tier: 'CHAMPION', color: '#f97316', primaryHex: 0xc2410c, accentHex: 0xfde047, pace: 0.938, setup: { aeroWing: 'balanced', etherCore: 'overdrive', suspension: 'stiff', compound: 'SOFT' } },
  { id: 'r03', name: 'Emerald Zephyr', code: 'ZEP', tier: 'CHAMPION', color: '#10b981', primaryHex: 0x0f766e, accentHex: 0xfde68a, pace: 0.932, setup: { aeroWing: 'balanced', etherCore: 'hybrid', suspension: 'track', compound: 'MEDIUM' } },
  { id: 'r04', name: 'Aurelia Wing', code: 'AUR', tier: 'CHAMPION', color: '#eab308', primaryHex: 0xa16207, accentHex: 0xfef3c7, pace: 0.926, setup: { aeroWing: 'low-drag', etherCore: 'hybrid', suspension: 'stiff', compound: 'SOFT' } },
  { id: 'r05', name: 'Crimson Seraph', code: 'SER', tier: 'CHAMPION', color: '#dc2626', primaryHex: 0x991b1b, accentHex: 0xfde68a, pace: 0.920, setup: { aeroWing: 'balanced', etherCore: 'sprint', suspension: 'stiff', compound: 'MEDIUM' } },
  { id: 'r06', name: 'Cobalt Tempest', code: 'TMP', tier: 'CHAMPION', color: '#2563eb', primaryHex: 0x1d4ed8, accentHex: 0x93c5fd, pace: 0.915, setup: { aeroWing: 'high-df', etherCore: 'overdrive', suspension: 'track', compound: 'MEDIUM' } },
  // Midfield battlers (Midfield & Defender tiers: 0.865 - 0.908)
  { id: 'r07', name: 'Amethyst Lance', code: 'LAN', tier: 'DEFENDER', color: '#a855f7', primaryHex: 0x6b21a8, accentHex: 0xe2e8f0, pace: 0.908, setup: { aeroWing: 'high-df', etherCore: 'sprint', suspension: 'track', compound: 'MEDIUM' } },
  { id: 'r08', name: 'Verdant Gale', code: 'GAL', tier: 'MIDFIELD', color: '#14b8a6', primaryHex: 0x115e59, accentHex: 0x99f6e4, pace: 0.902, setup: { aeroWing: 'balanced', etherCore: 'hybrid', suspension: 'track', compound: 'MEDIUM' } },
  { id: 'r09', name: 'Obsidian Drake', code: 'DRK', tier: 'DEFENDER', color: '#64748b', primaryHex: 0x334155, accentHex: 0xf59e0b, pace: 0.896, setup: { aeroWing: 'low-drag', etherCore: 'sprint', suspension: 'stiff', compound: 'HARD' } },
  { id: 'r10', name: 'Celeste Arc', code: 'CEL', tier: 'MIDFIELD', color: '#06b6d4', primaryHex: 0x0e7490, accentHex: 0xf8fafc, pace: 0.891, setup: { aeroWing: 'balanced', etherCore: 'hybrid', suspension: 'track', compound: 'MEDIUM' } },
  { id: 'r11', name: 'Amber Falcon', code: 'FAL', tier: 'MIDFIELD', color: '#f59e0b', primaryHex: 0xb45309, accentHex: 0x1e293b, pace: 0.886, setup: { aeroWing: 'low-drag', etherCore: 'overdrive', suspension: 'track', compound: 'MEDIUM' } },
  { id: 'r12', name: 'Indigo Knight', code: 'KNI', tier: 'DEFENDER', color: '#6366f1', primaryHex: 0x3730a3, accentHex: 0xc7d2fe, pace: 0.881, setup: { aeroWing: 'high-df', etherCore: 'hybrid', suspension: 'soft', compound: 'HARD' } },
  { id: 'r13', name: 'Rose Mirage', code: 'MIR', tier: 'MIDFIELD', color: '#f43f5e', primaryHex: 0xbe123c, accentHex: 0xfecdd3, pace: 0.876, setup: { aeroWing: 'balanced', etherCore: 'sprint', suspension: 'track', compound: 'SOFT' } },
  { id: 'r14', name: 'Silver Halberd', code: 'HAL', tier: 'DEFENDER', color: '#94a3b8', primaryHex: 0x475569, accentHex: 0x38bdf8, pace: 0.871, setup: { aeroWing: 'low-drag', etherCore: 'hybrid', suspension: 'track', compound: 'HARD' } },
  { id: 'r15', name: 'Jade Horizon', code: 'JAD', tier: 'MIDFIELD', color: '#22c55e', primaryHex: 0x15803d, accentHex: 0xd9f99d, pace: 0.866, setup: { aeroWing: 'high-df', etherCore: 'hybrid', suspension: 'soft', compound: 'MEDIUM' } },
  // Backmarkers / Challengers (0.818 - 0.860)
  { id: 'r16', name: 'Nyx Phantom', code: 'NYX', tier: 'DEFENDER', color: '#8b5cf6', primaryHex: 0x4c1d95, accentHex: 0xf472b6, pace: 0.858, setup: { aeroWing: 'balanced', etherCore: 'sprint', suspension: 'soft', compound: 'MEDIUM' } },
  { id: 'r17', name: 'Cinder Wing', code: 'CIN', tier: 'MIDFIELD', color: '#ea580c', primaryHex: 0x9a3412, accentHex: 0xfed7aa, pace: 0.851, setup: { aeroWing: 'low-drag', etherCore: 'hybrid', suspension: 'track', compound: 'HARD' } },
  { id: 'r18', name: 'Lyra Dawn', code: 'LYR', tier: 'MIDFIELD', color: '#ec4899', primaryHex: 0x9d174d, accentHex: 0xfde68a, pace: 0.844, setup: { aeroWing: 'high-df', etherCore: 'hybrid', suspension: 'soft', compound: 'MEDIUM' } },
  { id: 'r19', name: 'Kronos Guard', code: 'KRO', tier: 'DEFENDER', color: '#84cc16', primaryHex: 0x3f6212, accentHex: 0xe2e8f0, pace: 0.836, setup: { aeroWing: 'high-df', etherCore: 'sprint', suspension: 'soft', compound: 'HARD' } },
  { id: 'r20', name: 'Vex Strider', code: 'VEX', tier: 'MIDFIELD', color: '#0ea5e9', primaryHex: 0x0369a1, accentHex: 0xfef08a, pace: 0.828, setup: { aeroWing: 'balanced', etherCore: 'hybrid', suspension: 'soft', compound: 'HARD' } },
  { id: 'r21', name: 'Talon Rookie', code: 'TAL', tier: 'MIDFIELD', color: '#d946ef', primaryHex: 0x86198f, accentHex: 0xf5d0fe, pace: 0.818, setup: { aeroWing: 'high-df', etherCore: 'hybrid', suspension: 'soft', compound: 'MEDIUM' } },
];

export class F1SimcadeEngine {
  public circuit: SkyCircuit;
  public rapierWorld: RapierPhysicsWorld | null = null;
  public onLapCompleted: ((lapTime: number) => void) | null = null;
  public setup: CarSetup;
  public position = new THREE.Vector3();
  public crashQuaternion = new THREE.Quaternion();
  public heading = 0;       // radians, +Z = 0
  public speed = 0;         // m/s (negative = Reverse!)
  public lateralVel = 0;    // m/s lateral slide
  public angularVel = 0;    // rad/s yaw rate
  public steerAngle = 0;    // front wheel angle in radians

  public telemetry: CarTelemetry;
  public rivals: AiRival[] = [];

  // Fixed-timestep accumulator (120 Hz per physics-tuning skill)
  private readonly fixedDt = 1 / 120;
  private accumulator = 0;

  // Vehicle physical constants
  private readonly wheelbase = 3.4;  // meters (real F1/prototype wheelbase)
  private readonly mass = 798;       // kg
  private readonly gravity = 9.81;

  // Progressive steering wheel, pedals & rollover stability state
  private steerNorm = 0;             // -1..1 virtual steering wheel position
  private prevSteerNorm = 0;
  private steerHoldTime = 0;         // seconds holding a direction for progressive ramp
  private throttlePedal = 0;         // 0..1 progressive throttle intensity
  private brakePedal = 0;            // 0..1 progressive brake intensity
  private rollEnergy = 0;            // accumulated rollover instability (0..1+)

  // Cruise / Hold Speed state
  private cruiseActive = false;
  private cruiseTargetSpeed = 0;     // m/s

  // F1 5-Red-Lights Start Sequence
  private startSequenceTimer = 0;
  private readonly startSequenceDuration = 2.85; // 5 lights * 0.50s + brief hold

  private simTime = 0;
  private lastT = 0;
  private drsQualified = true;
  private pitCalledOnLap = -1;
  private prevDrsKey = false;
  private apexCooldown = 0;
  private playerTotalTime = 0;
  private readonly totalLaps = 5;

  constructor(circuit: SkyCircuit, initialSetup: CarSetup) {
    this.circuit = circuit;
    this.setup = { ...initialSetup };
    this.telemetry = this.createInitialTelemetry();
    this.resetRace(initialSetup, 'DRY', false, 'RACE', 20);
  }

  public setCircuit(newCircuit: SkyCircuit): void {
    this.circuit = newCircuit;
  }

  private createInitialTelemetry(): CarTelemetry {
    const makeWheel = (): WheelTelemetry => ({
      surfaceTemp: 76,
      coreTemp: 74,
      wear: 100,
      slip: 0,
    });
    return {
      speedKmh: 0,
      rpm: 4200,
      gear: 1,
      throttle: 0,
      brake: 0,
      steer: 0,
      ersBattery: 92,
      ersMode: 'MEDIUM',
      drsAvailable: false,
      drsActive: false,
      inDrsZone: false,
      slipstream: 0,
      dirtyAir: 0,
      brakeTemp: 300,
      compound: this.setup.compound,
      wheels: [makeWheel(), makeWheel(), makeWheel(), makeWheel()],
      lap: 1,
      totalLaps: this.totalLaps,
      lapTime: 0,
      bestLap: null,
      lastLap: null,
      position: 20,
      totalCars: 22,
      gapAhead: null,
      trackProgress: 0.986,
      lateralOffset: 0,
      offTrack: false,
      onKerb: false,
      inPitLane: false,
      pitPhase: 'NONE',
      pitTimer: 0,
      pitCallActive: false,
      nextPitCompound: this.setup.compound,
      apexFlash: 0,
      trackTemp: 33,
      weather: 'DRY',
      bodyRoll: 0,
      bodyPitch: 0,
      cameraShake: 0,
      slipAudio: 0,
      cruiseActive: false,
      cruiseTargetKmh: 0,
      wheelNorm: 0,
      rollRisk: 0,
      isRolledOver: false,
      crashRecoverTimer: 0,
      carContactFlash: 0,
      longAccel: 0,
      understeerSlip: 0,
      wheelspin: false,
      brakeLockup: false,
      impactTrauma: 0,
      startLights: 0,
      startGoFlash: 0,
      weatherMode: 'DRY',
      rainCountdown: null,
      sessionMode: 'RACE',
      gridPosition: 20,
      raceFinished: false,
      finishOrder: [],
    };
  }

  public resetRace(
    newSetup: CarSetup,
    weatherMode: WeatherMode,
    withStartLights = true,
    sessionMode: SessionMode = 'RACE',
    gridPosition = 20
  ): void {
    this.setup = { ...newSetup };
    this.telemetry = this.createInitialTelemetry();
    this.telemetry.compound = newSetup.compound;
    this.telemetry.nextPitCompound = newSetup.compound;
    this.telemetry.weatherMode = weatherMode;
    this.telemetry.sessionMode = sessionMode;
    const clampedGrid = THREE.MathUtils.clamp(Math.round(gridPosition), 1, 22);
    this.telemetry.gridPosition = sessionMode === 'PRACTICE' ? 1 : clampedGrid;
    this.telemetry.totalCars = sessionMode === 'PRACTICE' ? 1 : 22;
    this.telemetry.position = this.telemetry.gridPosition;

    const initialWeather: WeatherState = weatherMode === 'RAIN' ? 'RAIN' : 'DRY';
    this.telemetry.weather = initialWeather;
    this.telemetry.trackTemp = initialWeather === 'RAIN' ? 21 : 33;
    this.telemetry.rainCountdown = weatherMode === 'DYNAMIC' ? 26.0 : null;

    const useLights = sessionMode === 'RACE' && withStartLights;
    this.startSequenceTimer = useLights ? 0.001 : this.startSequenceDuration + 1;
    this.telemetry.startLights = useLights ? 1 : 0;
    this.telemetry.startGoFlash = 0;

    this.accumulator = 0;
    this.simTime = 0;
    this.playerTotalTime = 0;
    this.pitCalledOnLap = -1;
    this.drsQualified = true;
    this.steerNorm = 0;
    this.prevSteerNorm = 0;
    this.steerHoldTime = 0;
    this.throttlePedal = 0;
    this.brakePedal = 0;
    this.rollEnergy = 0;
    this.cruiseActive = false;
    this.cruiseTargetSpeed = 0;
    this.crashQuaternion.identity();
    this.rapierWorld?.deactivate();

    const poleT = 0.994;
    const slotSpacingT = 8.2 / this.circuit.totalLength; // 8.2m staggered F1 grid spacing

    if (sessionMode === 'PRACTICE') {
      const s = this.circuit.getSampleAt(poleT);
      const il = this.circuit.getIdealLineAt(poleT);
      this.position.copy(s.point).addScaledVector(s.normal, il.lateral);
      this.position.y = s.elevation + 0.35 + SUSPENSION_PARTS[this.setup.suspension].rideHeightOffset;
      this.heading = Math.atan2(s.tangent.x, s.tangent.z);
      this.speed = 0;
      this.lateralVel = 0;
      this.angularVel = 0;
      this.steerAngle = 0;
      this.lastT = poleT;
      this.telemetry.trackProgress = poleT;
      this.rivals = [];
      this.computeStandings();
      return;
    }

    // Build 22-slot F1 staggered grid (P1..P22), placing player at `clampedGrid`
    const playerSlotIdx = clampedGrid - 1; // 0..21
    const playerT = ((poleT - playerSlotIdx * slotSpacingT) % 1 + 1) % 1;
    const playerLat = playerSlotIdx % 2 === 0 ? -2.65 : 2.65;
    const ps = this.circuit.getSampleAt(playerT);
    this.position.copy(ps.point).addScaledVector(ps.normal, playerLat);
    this.position.y = ps.elevation + 0.35 + SUSPENSION_PARTS[this.setup.suspension].rideHeightOffset;
    this.heading = Math.atan2(ps.tangent.x, ps.tangent.z);
    this.speed = 0;
    this.lateralVel = 0;
    this.angularVel = 0;
    this.steerAngle = 0;
    this.lastT = playerT;
    this.telemetry.trackProgress = playerT;

    const rivals: AiRival[] = [];
    let rivalIdx = 0;
    for (let slot = 0; slot < 22; slot++) {
      if (slot === playerSlotIdx) continue;
      const rc = F1_RIVAL_ROSTER[rivalIdx];
      rivalIdx++;
      const rt = ((poleT - slot * slotSpacingT) % 1 + 1) % 1;
      const rLat = slot % 2 === 0 ? -2.65 : 2.65;
      const rs = this.circuit.getSampleAt(rt);
      const comp: TyreCompound = initialWeather === 'RAIN' ? 'INTER' : rc.setup.compound;
      const setup: CarSetup = { ...rc.setup, compound: comp };
      const pos = rs.point.clone().addScaledVector(rs.normal, rLat);
      pos.y = rs.elevation + 0.35 + SUSPENSION_PARTS[setup.suspension].rideHeightOffset;
      rivals.push({
        id: rc.id,
        name: rc.name,
        code: rc.code,
        tier: rc.tier,
        color: rc.color,
        primaryHex: rc.primaryHex,
        accentHex: rc.accentHex,
        setup,
        t: rt,
        lateral: rLat,
        speed: 0,
        lateralVel: 0,
        angularVel: 0,
        steerNorm: 0,
        steerAngle: 0,
        lap: 1,
        basePace: rc.pace,
        preferredLine: (slot % 3 - 1) * 0.75,
        humanPhase: rivalIdx * 1.37,
        humanFreq: 0.32 + (rivalIdx % 5) * 0.08,
        position: pos,
        heading: Math.atan2(rs.tangent.x, rs.tangent.z),
        compound: comp,
        tyreTemp: 76,
        tyreWear: 100,
        brakeTemp: 300,
        ersBattery: 92,
        drsActive: false,
        bodyRoll: 0,
        bodyPitch: 0,
        stuckTimer: 0,
        reverseTimer: 0,
        totalTime: 0,
        finished: false,
        pitTimer: 0,
      });
    }
    this.rivals = rivals;
    this.computeStandings();
  }

  public toggleCruise(): boolean {
    if (this.cruiseActive) {
      this.cruiseActive = false;
      this.telemetry.cruiseActive = false;
      return false;
    }
    // Only engage Hold Speed when moving forward > 25 km/h (7 m/s)
    if (this.speed > 7.0 && this.telemetry.pitPhase !== 'BOX') {
      this.cruiseActive = true;
      this.cruiseTargetSpeed = this.speed;
      this.telemetry.cruiseActive = true;
      this.telemetry.cruiseTargetKmh = Math.round(this.cruiseTargetSpeed * 3.6);
      return true;
    }
    return false;
  }

  public cycleErsMode(): ErsMode {
    const order: ErsMode[] = ['HARVEST', 'MEDIUM', 'OVERTAKE'];
    const idx = (order.indexOf(this.telemetry.ersMode) + 1) % order.length;
    this.telemetry.ersMode = order[idx];
    return this.telemetry.ersMode;
  }

  public togglePitCall(compound?: TyreCompound): void {
    if (compound) this.telemetry.nextPitCompound = compound;
    this.telemetry.pitCallActive = !this.telemetry.pitCallActive;
    if (this.telemetry.pitCallActive) {
      this.pitCalledOnLap = this.telemetry.lap;
    }
  }

  public setNextPitCompound(compound: TyreCompound): void {
    this.telemetry.nextPitCompound = compound;
  }

  public cycleWeatherMode(): WeatherMode {
    const order: WeatherMode[] = ['DRY', 'DYNAMIC', 'RAIN'];
    const next = order[(order.indexOf(this.telemetry.weatherMode) + 1) % order.length];
    this.telemetry.weatherMode = next;
    if (next === 'RAIN') {
      this.telemetry.weather = 'RAIN';
      this.telemetry.trackTemp = 21;
      this.telemetry.rainCountdown = null;
    } else if (next === 'DRY') {
      this.telemetry.weather = 'DRY';
      this.telemetry.trackTemp = 33;
      this.telemetry.rainCountdown = null;
    } else {
      this.telemetry.weather = 'DRY';
      this.telemetry.trackTemp = 30;
      this.telemetry.rainCountdown = 26.0;
    }
    return next;
  }

  public toggleWeather(): WeatherState {
    const next: WeatherState = this.telemetry.weather === 'DRY' ? 'RAIN' : 'DRY';
    this.telemetry.weather = next;
    this.telemetry.weatherMode = next;
    this.telemetry.rainCountdown = null;
    this.telemetry.trackTemp = next === 'RAIN' ? 21 : 33;
    return next;
  }

  /**
   * Frame-rate independent entry point using a clamped 120 Hz fixed-timestep accumulator.
   */
  public step(frameDt: number, input: InputState): void {
    this.accumulator += Math.min(frameDt, 0.08);
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < 10) {
      this.fixedStep(this.fixedDt, input);
      this.accumulator -= this.fixedDt;
      steps++;
    }
  }

  private triggerRolloverCrash(vx: number, vz: number, rollDir: number, upwardPop: number): void {
    if (this.telemetry.isRolledOver) return;
    this.telemetry.isRolledOver = true;
    this.telemetry.crashRecoverTimer = 2.6;
    this.telemetry.rollRisk = 1.0;
    this.telemetry.drsActive = false;
    this.cruiseActive = false;
    this.telemetry.cameraShake = 1.0;
    this.rollEnergy = 0;

    if (this.rapierWorld && this.rapierWorld.ready) {
      this.rapierWorld.triggerRollover({
        position: this.position,
        heading: this.heading,
        bodyRoll: this.telemetry.bodyRoll,
        velWorld: new THREE.Vector3(vx, 0, vz),
        rollAngVel: rollDir * (5.2 + Math.min(4.5, Math.abs(this.speed) * 0.08)),
        yawAngVel: -rollDir * 2.1,
        upwardPop,
      });
    } else {
      // Fallback rotation if WASM unavailable
      this.crashQuaternion.setFromEuler(new THREE.Euler(0.3, this.heading, rollDir * Math.PI, 'YXZ'));
    }
  }

  private recoverFromRollover(): void {
    this.telemetry.isRolledOver = false;
    this.telemetry.crashRecoverTimer = 0;
    this.telemetry.rollRisk = 0;
    this.rollEnergy = 0;
    this.rapierWorld?.deactivate();

    const proj = this.circuit.projectPosition(this.position, this.lastT);
    const susp = SUSPENSION_PARTS[this.setup.suspension];
    this.position.copy(proj.sample.point);
    this.position.y = proj.sample.elevation + 0.35 + susp.rideHeightOffset;
    this.heading = Math.atan2(proj.sample.tangent.x, proj.sample.tangent.z);
    this.crashQuaternion.identity();
    this.speed = 0;
    this.lateralVel = 0;
    this.angularVel = 0;
    this.steerNorm = 0;
    this.steerAngle = 0;
    this.telemetry.bodyRoll = 0;
    this.telemetry.bodyPitch = 0;
  }

  private fixedStep(dt: number, input: InputState): void {
    this.simTime += dt;

    // 0. F1 5-Red-Lights Start Sequence (hold on grid, allow revving engine!)
    if (this.startSequenceTimer > 0 && this.startSequenceTimer < this.startSequenceDuration) {
      this.startSequenceTimer += dt;
      if (this.startSequenceTimer >= this.startSequenceDuration) {
        this.telemetry.startLights = 0;
        this.telemetry.startGoFlash = 1.4;
      } else {
        this.telemetry.startLights = Math.min(5, Math.floor(this.startSequenceTimer / 0.50) + 1);
        const revInput = input.analogThrottle > 0.02 ? input.analogThrottle : input.throttle ? 0.85 : 0;
        this.throttlePedal += (revInput - this.throttlePedal) * Math.min(1, 8 * dt);
        this.telemetry.throttle = this.throttlePedal;
        this.telemetry.rpm = Math.round(4800 + this.throttlePedal * 6400);
        this.telemetry.speedKmh = 0;
        this.telemetry.gear = 1;
        this.computeStandings();
        return;
      }
    }

    if (this.telemetry.startGoFlash > 0) {
      this.telemetry.startGoFlash = Math.max(0, this.telemetry.startGoFlash - dt);
    }

    // 0b. Dynamic Weather Evolution (DRY -> forecast -> RAIN)
    if (this.telemetry.weatherMode === 'DYNAMIC' && this.telemetry.rainCountdown !== null && !this.telemetry.raceFinished) {
      this.telemetry.rainCountdown = Math.max(0, this.telemetry.rainCountdown - dt);
      if (this.telemetry.rainCountdown <= 0) {
        this.telemetry.weather = 'RAIN';
        this.telemetry.trackTemp = 21;
        this.telemetry.rainCountdown = null;
      }
    }

    if (!this.telemetry.raceFinished) {
      this.telemetry.lapTime += dt;
      this.playerTotalTime += dt;
    }
    if (this.apexCooldown > 0) this.apexCooldown -= dt;
    if (this.telemetry.apexFlash > 0) {
      this.telemetry.apexFlash = Math.max(0, this.telemetry.apexFlash - dt * 1.4);
    }
    if (this.telemetry.carContactFlash > 0) {
      this.telemetry.carContactFlash = Math.max(0, this.telemetry.carContactFlash - dt * 1.8);
    }

    // 1. Update AI Rivals
    this.updateRivals(dt);

    // 1b. If Rolled Over / Crashing, let Rapier 3D own the car rigid body!
    if (this.telemetry.isRolledOver) {
      if (this.rapierWorld && this.rapierWorld.ready) {
        this.rapierWorld.step(dt);
        const { linearSpeed } = this.rapierWorld.getTransform(this.position, this.crashQuaternion);
        this.speed = linearSpeed;
        // Count down slightly faster once car slows down
        const speedDecay = linearSpeed < 4 ? 1.35 : 0.85;
        this.telemetry.crashRecoverTimer -= dt * speedDecay;
      } else {
        this.speed = Math.max(0, this.speed - 25 * dt);
        this.telemetry.crashRecoverTimer -= dt;
      }
      this.telemetry.cameraShake = Math.max(0, this.telemetry.cameraShake - dt * 1.2);
      this.telemetry.slipAudio = 0;
      if (this.telemetry.crashRecoverTimer <= 0) {
        this.recoverFromRollover();
      }
      this.updateTelemetryReadouts(input);
      this.computeStandings();
      return;
    }

    // 2. Project Player onto Track
    const proj = this.circuit.projectPosition(this.position, this.lastT);
    const prevT = this.lastT;
    this.lastT = proj.t;
    this.telemetry.trackProgress = proj.t;
    this.telemetry.lateralOffset = proj.lateral;

    // Lap crossing detection (only when moving forward!)
    if (this.speed > 2 && prevT > 0.85 && proj.t < 0.15 && !this.telemetry.raceFinished) {
      if (this.telemetry.lapTime > 12) {
        const finishedLapTime = this.telemetry.lapTime;
        this.telemetry.lastLap = finishedLapTime;
        if (this.telemetry.bestLap === null || finishedLapTime < this.telemetry.bestLap) {
          this.telemetry.bestLap = finishedLapTime;
        }
        this.onLapCompleted?.(finishedLapTime);
      }
      if (this.telemetry.sessionMode === 'RACE' && this.telemetry.lap >= this.totalLaps) {
        this.telemetry.raceFinished = true;
        this.computeStandings();
      } else {
        this.telemetry.lap += 1;
        this.telemetry.lapTime = 0;
      }
    }

    // 3. Free DRS (unrestricted anywhere on track) & Aero Interactions
    const inDrs = this.circuit.isInDrsZone(proj.t);
    this.telemetry.inDrsZone = inDrs;
    const { gapAhead, slipstream, dirtyAir } = this.computeAeroInteractions(proj.t, proj.lateral, proj.sample.curvature);
    this.telemetry.gapAhead = gapAhead;
    this.telemetry.slipstream = slipstream;
    this.telemetry.dirtyAir = dirtyAir;

    this.drsQualified = true;
    this.telemetry.drsAvailable = this.speed > 15 && !this.telemetry.inPitLane;

    if (input.drsToggle && !this.prevDrsKey) {
      if (this.telemetry.drsAvailable) {
        this.telemetry.drsActive = !this.telemetry.drsActive;
      }
    }
    this.prevDrsKey = input.drsToggle;
    if (!this.telemetry.drsAvailable || input.brake || input.analogBrake > 0.15) {
      this.telemetry.drsActive = false;
    }

    // 4. Pit Lane Logic
    const inPitWindow = this.circuit.isInPitWindow(proj.t);
    const pitCenter = this.circuit.getPitLaneCenterOffset();
    const enteredPitLane = inPitWindow && proj.lateral > this.circuit.trackWidth * 0.5 + 1.4;
    this.telemetry.inPitLane = enteredPitLane || this.telemetry.pitPhase === 'BOX';

    if (this.telemetry.pitPhase === 'BOX') {
      this.cruiseActive = false;
      this.speed = 0;
      this.lateralVel = 0;
      this.telemetry.bodyRoll *= 0.9;
      this.telemetry.bodyPitch *= 0.9;
      this.telemetry.cameraShake = 0;
      this.telemetry.slipAudio = 0;
      this.telemetry.pitTimer -= dt;
      if (this.telemetry.pitTimer <= 0) {
        this.telemetry.compound = this.telemetry.nextPitCompound;
        this.setup.compound = this.telemetry.nextPitCompound;
        for (const w of this.telemetry.wheels) {
          w.wear = 100;
          w.surfaceTemp = 82;
          w.coreTemp = 78;
        }
        this.telemetry.pitPhase = 'EXIT';
        this.telemetry.pitCallActive = false;
      }
      this.updateTelemetryReadouts(input);
      this.computeStandings();
      return;
    }

    if (enteredPitLane) {
      if (this.telemetry.pitPhase === 'NONE') this.telemetry.pitPhase = 'ENTRY';
      const distToBox = Math.abs(proj.t - this.circuit.pitBoxT);
      if (this.telemetry.pitPhase === 'ENTRY' && distToBox < 0.012 && this.speed >= 0) {
        this.telemetry.pitPhase = 'BOX';
        const crewReady = this.telemetry.pitCallActive || this.pitCalledOnLap === this.telemetry.lap;
        this.telemetry.pitTimer = crewReady ? 2.2 : 5.0;
        return;
      }
    } else if (this.telemetry.pitPhase === 'EXIT' || this.telemetry.pitPhase === 'ENTRY') {
      this.telemetry.pitPhase = 'NONE';
    }

    // 5. Real Vehicle Dynamics: Progressive Steering Wheel + Bicycle Model + Pacejka Grip
    const aero = AERO_PARTS[this.setup.aeroWing];
    const core = ETHER_PARTS[this.setup.etherCore];
    const susp = SUSPENSION_PARTS[this.setup.suspension];
    const tyreSpec = TYRE_SPECS[this.telemetry.compound];
    const isRain = this.telemetry.weather === 'RAIN';

    // Disengage Hold Speed automatically if player manually presses Gas or Brake
    const hasManualGas = input.throttle || input.analogThrottle > 0.05;
    const hasManualBrake = input.brake || input.analogBrake > 0.05;
    if (hasManualGas || hasManualBrake) {
      this.cruiseActive = false;
    }

    // Progressive Virtual Steering Wheel + Smart Corner Soft-Lock (hold A/D cleanly through corners!)
    const absSpeed = Math.abs(this.speed);
    const speedFrac = THREE.MathUtils.clamp(absSpeed / 82, 0, 1);
    const maxWheelLock = THREE.MathUtils.lerp(0.58, 0.175, Math.pow(speedFrac, 0.78));
    const sens = THREE.MathUtils.clamp(input.steerSensitivity || 1.0, 0.65, 1.45);
    const halfTrack = this.circuit.trackWidth * 0.5;

    if (Math.abs(input.analogSteer) > 0.03) {
      const targetAnalog = THREE.MathUtils.clamp(input.analogSteer * sens, -1, 1);
      this.steerNorm += (targetAnalog - this.steerNorm) * Math.min(1, 16 * dt);
      this.steerHoldTime = 0;
    } else {
      const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      if (steerInput !== 0) {
        const reversingDir = Math.sign(steerInput) !== Math.sign(this.steerNorm) && Math.abs(this.steerNorm) > 0.05;
        if (reversingDir) {
          this.steerHoldTime = 0;
        }
        this.steerHoldTime = Math.min(1.0, this.steerHoldTime + dt * 3.0);

        // Compute Smart Corner Soft-Lock cap when enabled (allows holding A/D without over-turning!)
        let maxNormCap = 1.0;
        if (input.smartSteer && this.speed > 12 && !enteredPitLane) {
          const c0 = proj.sample.curvature;
          const c1 = this.circuit.getSampleAt((proj.t + 0.011) % 1).curvature;
          const c2 = this.circuit.getSampleAt((proj.t + 0.022) % 1).curvature;
          const blendCurv = c0 * 0.45 + c1 * 0.35 + c2 * 0.20;
          const absCurv = Math.abs(blendCurv);

          // In track coords: curvature > 0 = right turn, steerInput < 0 = right turn
          const turningIntoBend = absCurv > 0.0022 && Math.sign(steerInput) === -Math.sign(blendCurv);
          if (turningIntoBend) {
            const idealAngle = Math.atan(this.wheelbase * absCurv);
            const turnSign = Math.sign(blendCurv);
            const insideDist = Math.max(0, halfTrack - turnSign * proj.lateral);
            // Allow diving toward apex when wide; gently ease once hugging the inside kerb
            const apexMargin = THREE.MathUtils.clamp((insideDist / halfTrack) * 0.052, 0.010, 0.062);
            const desiredAngle = idealAngle + apexMargin;
            maxNormCap = THREE.MathUtils.clamp(
              Math.pow(Math.min(1, desiredAngle / maxWheelLock), 1 / 1.15),
              0.24,
              1.0
            );
          } else if (absCurv <= 0.0022 && absSpeed > 34) {
            // On fast straights, gently cap lane-change lock so holding A/D doesn't whip into walls
            maxNormCap = 0.54;
          }
        }

        const targetSteer = steerInput * maxNormCap;
        const baseRate = reversingDir ? 4.4 : 1.75 + this.steerHoldTime * 1.85;
        const turnRate = baseRate * (0.92 + (susp.turnInSnap - 1) * 0.45) * sens;
        const diff = targetSteer - this.steerNorm;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), turnRate * dt);
        this.steerNorm = THREE.MathUtils.clamp(this.steerNorm + step, -1, 1);
      } else {
        this.steerHoldTime = 0;
        const casterRate = 4.4 + Math.min(4.8, absSpeed * 0.075);
        if (Math.abs(this.steerNorm) < casterRate * dt) this.steerNorm = 0;
        else this.steerNorm -= Math.sign(this.steerNorm) * casterRate * dt;
      }
    }

    const shapedSteer = Math.sign(this.steerNorm) * Math.pow(Math.abs(this.steerNorm), 1.15);
    this.steerAngle = shapedSteer * maxWheelLock;

    // Tyre thermal & wear grip multiplier
    let avgGrip = 0;
    for (let i = 0; i < 4; i++) {
      const w = this.telemetry.wheels[i];
      const base = isRain ? tyreSpec.baseGripWet : tyreSpec.baseGripDry;
      let tempFactor = 1.0;
      if (w.surfaceTemp < tyreSpec.optTempMin) {
        tempFactor = Math.max(0.76, 1 - (tyreSpec.optTempMin - w.surfaceTemp) * 0.006);
      } else if (w.surfaceTemp > tyreSpec.optTempMax) {
        tempFactor = Math.max(0.70, 1 - (w.surfaceTemp - tyreSpec.optTempMax) * 0.0085);
      }
      const wearFactor = w.wear > 25 ? 0.85 + (w.wear / 100) * 0.15 : 0.60 + (w.wear / 25) * 0.25;
      avgGrip += base * tempFactor * wearFactor * 0.25;
    }

    const onKerb = !enteredPitLane && Math.abs(proj.lateral) >= halfTrack - 0.5 && Math.abs(proj.lateral) <= halfTrack + 1.1;
    const offTrack = !enteredPitLane && Math.abs(proj.lateral) > halfTrack + 1.1;
    this.telemetry.onKerb = onKerb;
    this.telemetry.offTrack = offTrack;

    let surfaceGrip = offTrack ? 0.58 : 1.0;
    if (isRain && !offTrack && Math.abs(proj.lateral) < 2.2) {
      surfaceGrip *= 0.92;
    }

    // Real Aero Forces: F_down = 0.5 * rho * Cl * A * v^2
    const drsDragFactor = this.telemetry.drsActive ? 0.68 : 1.0;
    const drsDownforceFactor = this.telemetry.drsActive ? 0.78 : 1.0;
    const slipstreamDragFactor = 1 - slipstream * 0.18;
    const dirtyAirFactor = 1 - dirtyAir * 0.22;
    const vSq = this.speed * this.speed;

    const downforceN = 2.65 * aero.downforce * vSq * dirtyAirFactor * drsDownforceFactor;
    const normalLoadG = 1 + downforceN / (this.mass * this.gravity);
    const aeroDragAccel = aero.dragCoeff * drsDragFactor * slipstreamDragFactor * vSq * Math.sign(this.speed);

    // Progressive Throttle & Brake Pedal Intensity (0..1)
    // Keyboard smoothly ramps from 18% -> 100% (or capped at 55% when holding Shift for fine modulation!)
    const pedalCap = input.precisionPedal ? 0.55 : 1.0;
    const rampRate = input.pedalRampRate > 0 ? input.pedalRampRate : 1.42;
    if (input.analogThrottle > 0.02) {
      this.throttlePedal = input.analogThrottle;
    } else if (input.throttle) {
      if (this.throttlePedal < 0.18) this.throttlePedal = 0.18;
      this.throttlePedal = Math.min(pedalCap, this.throttlePedal + rampRate * dt);
    } else {
      this.throttlePedal = Math.max(0, this.throttlePedal - 6.2 * dt);
    }

    if (input.analogBrake > 0.02) {
      this.brakePedal = input.analogBrake;
    } else if (input.brake) {
      if (this.brakePedal < 0.20) this.brakePedal = 0.20;
      this.brakePedal = Math.min(pedalCap, this.brakePedal + (rampRate * 1.12) * dt);
    } else {
      this.brakePedal = Math.max(0, this.brakePedal - 7.5 * dt);
    }

    let throttleCmd = this.throttlePedal;
    let brakeCmd = this.brakePedal;
    let reversing = false;

    if (this.cruiseActive) {
      const speedErr = this.cruiseTargetSpeed - this.speed;
      if (speedErr > 0.15) {
        throttleCmd = THREE.MathUtils.clamp(speedErr * 0.35 + 0.22, 0, 1);
      } else if (speedErr < -0.5) {
        brakeCmd = THREE.MathUtils.clamp(-speedErr * 0.18, 0, 0.5);
      }
      this.throttlePedal = throttleCmd;
      this.brakePedal = brakeCmd;
    }

    const maxSpeedMs = (82 + aero.topSpeedDelta + core.topSpeedBonus) * (this.telemetry.drsActive ? 1.08 : 1.0);
    const maxReverseMs = -15.3; // -55 km/h

    let ersBoost = 0;
    if (this.speed > 1 && throttleCmd > 0.15) {
      if (this.telemetry.ersMode === 'OVERTAKE' && this.telemetry.ersBattery > 1) {
        ersBoost = 7.2 * throttleCmd;
        this.telemetry.ersBattery = Math.max(0, this.telemetry.ersBattery - 9.5 * throttleCmd * dt);
      } else if (this.telemetry.ersMode === 'MEDIUM' && this.telemetry.ersBattery > 5) {
        ersBoost = 2.5 * throttleCmd;
        this.telemetry.ersBattery = Math.max(0, this.telemetry.ersBattery - 2.2 * throttleCmd * dt);
      } else if (this.telemetry.ersMode === 'HARVEST') {
        ersBoost = -1.5;
        this.telemetry.ersBattery = Math.min(100, this.telemetry.ersBattery + 3.6 * core.ersHarvestMult * dt);
      }
    }
    if (brakeCmd > 0.2 && this.speed > 16) {
      this.telemetry.ersBattery = Math.min(100, this.telemetry.ersBattery + 11.5 * brakeCmd * core.ersHarvestMult * dt);
    }

    const suspGrip = isRain ? susp.rainGripMult : susp.dryGripMult;
    const totalMu = avgGrip * suspGrip * surfaceGrip;

    // Trail-Braking vs. Heavy Brake Lock-up (rewarding light-mid brake turn-in without punishing normal cornering)
    const turningHard = Math.abs(this.steerNorm) > 0.35;
    const trailBrakeBoost =
      !reversing && this.speed > 16 && turningHard && brakeCmd >= 0.15 && brakeCmd <= 0.72 ? 1.14 : 1.0;
    const brakeLockup =
      !reversing && this.speed > 38 && turningHard && brakeCmd > 0.88;

    let longAccel = 0;
    let wheelspin = false;

    if (this.speed <= 0.6 && brakeCmd > 0.05 && throttleCmd < 0.05) {
      reversing = true;
      const revForce = -13.5 * brakeCmd * (1 - Math.abs(this.speed) / Math.abs(maxReverseMs));
      longAccel = revForce;
    } else if (this.speed < -0.2 && throttleCmd > 0.05) {
      longAccel = 26.0 * throttleCmd;
    } else {
      const lowGearFactor =
        this.speed < 50
          ? core.lowEndAccel
          : THREE.MathUtils.lerp(core.lowEndAccel, 1.0 + core.topSpeedBonus * 0.04, (this.speed - 50) / 40);
      const engineAccel =
        (24.0 * lowGearFactor + ersBoost) *
        (1 - Math.max(0, (this.speed - maxSpeedMs * 0.62) / (maxSpeedMs * 0.52)) * 0.68);
      const tractionLimit = 19.5 * normalLoadG * totalMu;
      const requestedDrive = throttleCmd * engineAccel;
      const driveForce = Math.min(requestedDrive, tractionLimit);
      // Heavy throttle past traction limit causes wheelspin; smooth 55-70% throttle stays planted!
      wheelspin = throttleCmd > 0.82 && requestedDrive > tractionLimit * 0.94;

      // Strong F1 carbon-brake deceleration + mild natural tire scrub while cornering hard
      const brakeDecel = brakeCmd * (38.0 * normalLoadG * totalMu) * (brakeLockup ? 0.86 : 1.0);
      const cornerScrub = Math.abs(this.angularVel) * absSpeed * 0.045;
      const rollingRes = this.speed > 0.05 ? (offTrack ? this.speed * 0.44 : 0.45 + this.speed * 0.025) : 0;
      longAccel = driveForce - brakeDecel - aeroDragAccel - rollingRes - cornerScrub;
    }

    const speedRatio = Math.min(1.25, absSpeed / 90);
    const brakeCooling = (this.telemetry.brakeTemp - 230) * (0.3 + speedRatio * 0.45);
    const brakeHeating = !reversing ? brakeCmd * absSpeed * 1.5 : 0;
    this.telemetry.brakeTemp = THREE.MathUtils.clamp(
      this.telemetry.brakeTemp + (brakeHeating - brakeCooling) * dt,
      180,
      920
    );

    const prevSpeed = this.speed;
    this.speed = THREE.MathUtils.clamp(this.speed + longAccel * dt, maxReverseMs, maxSpeedMs * 1.06);
    if (prevSpeed > 0.6 && this.speed < 0 && !reversing) this.speed = 0;
    if (Math.abs(this.speed) < 0.08 && throttleCmd < 0.02 && brakeCmd < 0.02 && !this.cruiseActive) this.speed = 0;

    if (enteredPitLane && this.speed > 22.2) {
      this.speed = Math.max(22.2, this.speed - 38 * dt);
    }

    // 6. Ackermann Bicycle Model + F1-Grade Lateral Grip (Linear up to 88% limit, smooth saturation beyond)
    const geometricYaw = (this.speed * Math.tan(this.steerAngle)) / this.wheelbase;
    const maxLatAccel = totalMu * this.gravity * normalLoadG * 2.18 * trailBrakeBoost * (brakeLockup ? 0.86 : 1.0);
    const maxPhysicalYaw = absSpeed > 3.5 ? maxLatAccel / absSpeed : Math.abs(geometricYaw) + 1.5;

    const yawDemandRatio = maxPhysicalYaw > 0.001 ? geometricYaw / maxPhysicalYaw : 0;
    const absDemand = Math.abs(yawDemandRatio);
    const saturatedRatio =
      absDemand <= 0.88
        ? yawDemandRatio
        : Math.sign(yawDemandRatio) * (0.88 + 0.14 * Math.tanh((absDemand - 0.88) * 3.0));
    const targetYaw = maxPhysicalYaw * saturatedRatio;
    const understeerSlip = Math.max(0, absDemand - 0.96) + (brakeLockup ? 0.32 : 0);

    const yawResponse = 12.5 * susp.turnInSnap;
    this.angularVel += (targetYaw - this.angularVel) * Math.min(1, yawResponse * dt);
    this.heading += this.angularVel * dt;

    const lateralG = Math.abs(this.angularVel * this.speed) / this.gravity;
    const targetLatVel =
      (wheelspin ? Math.sign(this.steerAngle) * 1.4 : 0) +
      (understeerSlip > 0 ? -Math.sign(this.angularVel) * Math.min(3.2, understeerSlip * 1.65) : 0);
    this.lateralVel += (targetLatVel - this.lateralVel) * Math.min(1, 8.5 * dt);

    // Real Rollover Stability Physics (only triggers on extreme 205+ km/h violent flicks or high-speed kerb trips!)
    const steerDeltaRate = Math.abs(this.steerNorm - this.prevSteerNorm) / dt;
    this.prevSteerNorm = this.steerNorm;
    const cgHeight = 0.29 + Math.max(0, susp.rideHeightOffset) * 1.4;
    const halfWheelTrack = 1.08;
    const baseTipRatio = (lateralG * cgHeight) / halfWheelTrack;

    const highSpeedTurnSpike =
      absSpeed > 57 && lateralG > 3.1 ? (absSpeed - 57) * 0.014 * (1 + steerDeltaRate * 0.12) : 0;
    const kerbTripBoost = onKerb && absSpeed > 48 && lateralG > 2.4 ? 0.48 * susp.bodyRollMult : 0;
    const instRisk = baseTipRatio * (0.58 + susp.bodyRollMult * 0.22) + highSpeedTurnSpike + kerbTripBoost;

    if (instRisk > 0.78) {
      this.rollEnergy = Math.min(1.2, this.rollEnergy + (instRisk - 0.74) * 1.35 * dt);
    } else {
      this.rollEnergy = Math.max(0, this.rollEnergy - 2.2 * dt);
    }
    this.telemetry.rollRisk = THREE.MathUtils.clamp(Math.max(instRisk * 0.7, this.rollEnergy), 0, 1.1);

    // Visible Body Roll (exaggerates into Two-Wheel Lift when rollRisk > 0.72!) & Longitudinal Pitch
    const liftExtra = this.telemetry.rollRisk > 0.72 ? (this.telemetry.rollRisk - 0.72) * 0.85 : 0;
    const rollSign = -Math.sign(this.angularVel || 1);
    const targetRoll = THREE.MathUtils.clamp(
      -this.angularVel * (this.speed / 55) * 0.085 * susp.bodyRollMult + rollSign * liftExtra,
      -0.36,
      0.36
    );
    const targetPitch = THREE.MathUtils.clamp((-longAccel * 0.0016) * (0.7 + susp.bodyRollMult * 0.35), -0.07, 0.07);
    this.telemetry.bodyRoll += (targetRoll - this.telemetry.bodyRoll) * Math.min(1, 10 * dt);
    this.telemetry.bodyPitch += (targetPitch - this.telemetry.bodyPitch) * Math.min(1, 10 * dt);

    // Tactile Camera Shake & Game-Feel Telemetry (kerbs + stiff suspension + slip)
    this.telemetry.longAccel = longAccel;
    this.telemetry.understeerSlip = understeerSlip;
    this.telemetry.wheelspin = wheelspin;
    this.telemetry.brakeLockup = brakeLockup;

    const kerbBump = onKerb && absSpeed > 15 ? Math.min(1, (absSpeed / 70) * susp.kerbShakeMult) : 0;
    const offTrackBump = offTrack && absSpeed > 10 ? 0.65 : 0;
    const slipBump = Math.min(0.55, understeerSlip * 0.45);
    this.telemetry.cameraShake += (Math.max(kerbBump, offTrackBump, slipBump) - this.telemetry.cameraShake) * Math.min(1, 14 * dt);
    this.telemetry.slipAudio = Math.min(1, (wheelspin ? 0.6 : 0) + understeerSlip * 0.65);

    // 7. Integrate World Velocity + Rollover / Rival Contact / Wall Deflection
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);
    const vx = fwdX * this.speed + rightX * this.lateralVel;
    const vz = fwdZ * this.speed + rightZ * this.lateralVel;

    // Trigger full Rapier 3D Rollover ONLY on extreme high-speed kerb trip!
    if (this.rollEnergy >= 1.0 && onKerb && absSpeed > 52) {
      const flipDir = -Math.sign(this.angularVel || this.steerNorm || 1);
      this.telemetry.impactTrauma = Math.max(this.telemetry.impactTrauma, 0.92);
      this.triggerRolloverCrash(vx, vz, flipDir, 4.8);
      this.updateTelemetryReadouts(input);
      this.computeStandings();
      return;
    }

    this.position.x += vx * dt;
    this.position.z += vz * dt;

    // 7b. Realistic Two-Way Equal-Mass Car-to-Car Collision (bounce + spin-out kick, NO flip!)
    for (const r of this.rivals) {
      const dx = this.position.x - r.position.x;
      const dz = this.position.z - r.position.z;
      const dist = Math.hypot(dx, dz);
      const minSep = 2.65;
      if (dist > 0.001 && dist < minSep) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minSep - dist;
        // Equal-mass separation: both cars push apart equally
        this.position.x += nx * overlap * 0.52;
        this.position.z += nz * overlap * 0.52;
        r.position.x -= nx * overlap * 0.52;
        r.position.z -= nz * overlap * 0.52;

        const rFwdX = Math.sin(r.heading);
        const rFwdZ = Math.cos(r.heading);
        const rRightX = Math.cos(r.heading);
        const rRightZ = -Math.sin(r.heading);
        const rvx = rFwdX * r.speed + rRightX * r.lateralVel;
        const rvz = rFwdZ * r.speed + rRightZ * r.lateralVel;

        // Relative velocity along normal from rival -> player
        const relVx = vx - rvx;
        const relVz = vz - rvz;
        const closing = -(relVx * nx + relVz * nz);

        this.telemetry.carContactFlash = 0.7;
        this.telemetry.cameraShake = Math.max(this.telemetry.cameraShake, 0.8);
        this.telemetry.impactTrauma = Math.max(this.telemetry.impactTrauma, THREE.MathUtils.clamp(closing / 18, 0.35, 0.82));

        if (closing > 0) {
          const heavyImpact = closing > 18;
          const restitution = heavyImpact ? 0.42 : 0.32;
          const j = (1 + restitution) * closing * 0.5;
          const impX = nx * j;
          const impZ = nz * j;

          // Apply impulse + realistic yaw spin kick to Player
          const pNewVx = vx + impX;
          const pNewVz = vz + impZ;
          const damp = heavyImpact ? 0.82 : 0.94;
          this.speed = (pNewVx * fwdX + pNewVz * fwdZ) * damp;
          this.lateralVel = THREE.MathUtils.clamp(pNewVx * rightX + pNewVz * rightZ, -10, 10);
          const pSideHit = nx * rightX + nz * rightZ;
          this.angularVel += pSideHit * THREE.MathUtils.clamp(closing * 0.08, 0, 2.2);

          // Apply equal & opposite impulse to AI Rival
          const rNewVx = rvx - impX;
          const rNewVz = rvz - impZ;
          r.speed = (rNewVx * rFwdX + rNewVz * rFwdZ) * damp;
          r.lateralVel = THREE.MathUtils.clamp(rNewVx * rRightX + rNewVz * rRightZ, -10, 10);
          r.angularVel += (nx * rRightX + nz * rRightZ) * -THREE.MathUtils.clamp(closing * 0.08, 0.35, 2.0);
        }
      }
    }

    const newProj = this.circuit.projectPosition(this.position, proj.t);
    const maxLat = inPitWindow ? pitCenter + 3.2 : halfTrack + 2.3;
    const minLat = -(halfTrack + 2.3);

    if (newProj.lateral > maxLat || newProj.lateral < minLat) {
      const hitRightWall = newProj.lateral > maxLat;
      const clampedLat = hitRightWall ? maxLat - 0.18 : minLat + 0.18;
      this.position.copy(newProj.sample.point).addScaledVector(newProj.sample.normal, clampedLat);

      const tx = newProj.sample.tangent.x;
      const tz = newProj.sample.tangent.z;
      const nx = newProj.sample.normal.x;
      const nz = newProj.sample.normal.z;

      const vTan = vx * tx + vz * tz;
      const vNorm = vx * nx + vz * nz;
      const absVNorm = Math.abs(vNorm);

      // Realistic F1 barrier impact: energy absorption + elastic bounce + spin-out yaw kick + sparks (NO flip!)
      const heavySlam = absVNorm > 16;
      const bounceFactor = heavySlam ? 0.36 : 0.26;
      const slideDamp = heavySlam ? 0.58 : 0.80;
      const bouncedNorm = (hitRightWall ? -absVNorm : absVNorm) * bounceFactor;
      const slidTan = vTan * slideDamp;
      const newVx = tx * slidTan + nx * bouncedNorm;
      const newVz = tz * slidTan + nz * bouncedNorm;

      const trackHeading = Math.atan2(tx, tz);
      let angleDiff = trackHeading - this.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      this.heading += angleDiff * (heavySlam ? 0.18 : 0.28);

      this.speed = Math.sign(this.speed || 1) * Math.hypot(newVx, newVz) * (vTan < -0.5 ? -1 : 1);
      // Heavy wall slam kicks the rear out slightly (spin-out feel) while gentle scrapes keep car aligned
      this.lateralVel = heavySlam ? (hitRightWall ? -1 : 1) * Math.min(7.5, absVNorm * 0.25) : 0;
      this.angularVel = heavySlam
        ? (hitRightWall ? -1 : 1) * THREE.MathUtils.clamp(absVNorm * 0.085, 0.8, 2.4)
        : this.angularVel * 0.3;
      this.telemetry.carContactFlash = Math.max(this.telemetry.carContactFlash, heavySlam ? 0.85 : 0.4);
      this.telemetry.cameraShake = Math.max(this.telemetry.cameraShake, heavySlam ? 0.95 : 0.72);
      this.telemetry.impactTrauma = Math.max(
        this.telemetry.impactTrauma,
        THREE.MathUtils.clamp(absVNorm / 20, 0.28, 0.88)
      );
      this.cruiseActive = false;
    }
    this.position.y = newProj.sample.elevation + 0.35 + susp.rideHeightOffset;

    // 8. Apex Hit Detection
    const absCurv = Math.abs(newProj.sample.curvature);
    if (absCurv > 0.0085 && this.speed > 34 && this.apexCooldown <= 0 && understeerSlip < 0.3) {
      const turnDir = Math.sign(newProj.sample.curvature);
      const onApex = turnDir * newProj.lateral > halfTrack * 0.42 && Math.abs(newProj.lateral) <= halfTrack + 0.4;
      if (onApex) {
        this.telemetry.apexFlash = 1.0;
        this.apexCooldown = 3.0;
        this.telemetry.ersBattery = Math.min(100, this.telemetry.ersBattery + 5.0 * core.ersHarvestMult);
      }
    }

    // 9. Dual-Layer Tyre Temps & Wear
    const ambient = isRain ? 22 : 34;
    for (let i = 0; i < 4; i++) {
      const w = this.telemetry.wheels[i];
      const slipHeat = (wheelspin && i >= 2 ? 18 : 0) + understeerSlip * 12 + lateralG * 4.5 * aero.tyreHeatMult;
      const rainDryPenalty = !isRain && this.telemetry.compound === 'INTER' ? 9.5 : 0;
      const heatIn = (slipHeat + rainDryPenalty + speedRatio * 2.8) * tyreSpec.heatRate;
      const coolOut = (w.surfaceTemp - ambient) * (isRain ? 0.24 : 0.14) * (0.6 + speedRatio * 0.7);
      w.surfaceTemp = THREE.MathUtils.clamp(w.surfaceTemp + (heatIn - coolOut) * dt, ambient, 145);
      w.coreTemp += (w.surfaceTemp - w.coreTemp) * 0.22 * dt;

      const overHeatMult = w.coreTemp > tyreSpec.optTempMax ? 1.85 : 1.0;
      const wearDelta = (0.15 + lateralG * 0.13) * tyreSpec.wearRate * susp.tyreWearMult * overHeatMult * (speedRatio > 0.1 ? 1 : 0);
      w.wear = Math.max(0, w.wear - wearDelta * dt);
      w.slip = Math.min(1, this.telemetry.slipAudio);
    }

    this.updateTelemetryReadouts(input);
    this.computeStandings();
  }

  private updateTelemetryReadouts(_input: InputState): void {
    this.telemetry.speedKmh = Math.round(Math.abs(this.speed) * 3.6);
    this.telemetry.throttle = this.throttlePedal;
    this.telemetry.brake = this.brakePedal;
    this.telemetry.steer = this.steerAngle;
    this.telemetry.wheelNorm = this.steerNorm;
    this.telemetry.cruiseActive = this.cruiseActive;
    this.telemetry.cruiseTargetKmh = Math.round(this.cruiseTargetSpeed * 3.6);

    if (this.speed < -0.25) {
      this.telemetry.gear = -1; // Reverse (R)
      this.telemetry.rpm = Math.round(5200 + (Math.abs(this.speed) / 15.3) * 4800);
      return;
    }

    const kmh = this.telemetry.speedKmh;
    const gearThresholds = [0, 68, 112, 152, 192, 232, 270, 305, 365];
    let gear = 1;
    for (let g = 1; g <= 8; g++) {
      if (kmh >= gearThresholds[g - 1]) gear = g;
    }
    this.telemetry.gear = gear;
    const gMin = gearThresholds[gear - 1];
    const gMax = gearThresholds[gear];
    const frac = THREE.MathUtils.clamp((kmh - gMin) / Math.max(1, gMax - gMin), 0, 1);
    this.telemetry.rpm = Math.round(6200 + frac * 6600);
  }

  /**
   * Unified 120Hz Chassis Physics for AI Rivals:
   * Each AI outputs virtual throttle/brake/steer/DRS commands fed into the EXACT same
   * Ackermann Bicycle Model, Pacejka grip limit, downforce, tyre wear/temp, DRS/ERS,
   * wall deflection, reverse recovery, and two-way car-to-car collisions as the player!
   */
  private updateRivals(dt: number): void {
    const isRain = this.telemetry.weather === 'RAIN';
    const halfTrack = this.circuit.trackWidth * 0.5;
    const pitCenter = this.circuit.getPitLaneCenterOffset();

    for (const r of this.rivals) {
      if (r.finished) continue;
      r.totalTime += dt;

      // 1. Pit Box Stop (same 2.4s tyre change as player)
      if (r.pitTimer > 0) {
        r.pitTimer -= dt;
        r.speed = 0;
        r.lateralVel = 0;
        r.angularVel = 0;
        r.bodyRoll *= 0.9;
        r.bodyPitch *= 0.9;
        if (r.pitTimer <= 0) {
          r.compound = isRain ? 'INTER' : 'MEDIUM';
          r.setup.compound = r.compound;
          r.tyreWear = 100;
          r.tyreTemp = 82;
        }
        continue;
      }

      const proj = this.circuit.projectPosition(r.position, r.t);
      const prevT = r.t;
      r.t = proj.t;
      r.lateral = proj.lateral;

      // Lap crossing
      if (r.speed > 2 && prevT > 0.85 && proj.t < 0.15) {
        if (r.lap >= this.totalLaps) {
          r.finished = true;
          continue;
        } else {
          r.lap += 1;
        }
      }

      const aero = AERO_PARTS[r.setup.aeroWing];
      const core = ETHER_PARTS[r.setup.etherCore];
      const susp = SUSPENSION_PARTS[r.setup.suspension];
      const tyreSpec = TYRE_SPECS[r.compound];

      const inPitWindow = this.circuit.isInPitWindow(proj.t);
      const wantsPit = (isRain && r.compound !== 'INTER') || r.tyreWear < 28;
      const enteredPitLane = inPitWindow && proj.lateral > halfTrack + 1.4;

      if (enteredPitLane && wantsPit && Math.abs(proj.t - this.circuit.pitBoxT) < 0.012 && r.speed >= 0) {
        r.pitTimer = 2.4;
        r.speed = 0;
        continue;
      }

      // 2. Same Tyre Thermal, Wear & Surface Grip calculation as Player
      const baseGrip = isRain ? tyreSpec.baseGripWet : tyreSpec.baseGripDry;
      let tempFactor = 1.0;
      if (r.tyreTemp < tyreSpec.optTempMin) {
        tempFactor = Math.max(0.76, 1 - (tyreSpec.optTempMin - r.tyreTemp) * 0.006);
      } else if (r.tyreTemp > tyreSpec.optTempMax) {
        tempFactor = Math.max(0.70, 1 - (r.tyreTemp - tyreSpec.optTempMax) * 0.0085);
      }
      const wearFactor = r.tyreWear > 25 ? 0.85 + (r.tyreWear / 100) * 0.15 : 0.60 + (r.tyreWear / 25) * 0.25;
      const offTrack = !enteredPitLane && Math.abs(proj.lateral) > halfTrack + 1.1;
      const surfaceGrip = offTrack ? 0.58 : 1.0;
      const suspGrip = isRain ? susp.rainGripMult : susp.dryGripMult;
      const totalMu = baseGrip * tempFactor * wearFactor * suspGrip * surfaceGrip;

      // 3. Tactical Human-Like AI Driver Controller -> outputs (throttleCmd, brakeCmd, targetSteerNorm, drsActive)
      const absSpeed = Math.abs(r.speed);
      const lookDistM = THREE.MathUtils.clamp(15 + absSpeed * 0.30, 15, 40);
      const lookT = (proj.t + lookDistM / this.circuit.totalLength) % 1;
      const sLook = this.circuit.getSampleAt(lookT);
      const idealLook = this.circuit.getIdealLineAt(lookT);

      // Physics-accurate braking look-ahead along the precomputed ideal speed profile
      const brakeLook1 = this.circuit.getIdealLineAt((proj.t + 14 / this.circuit.totalLength) % 1);
      const brakeLook2 = this.circuit.getIdealLineAt((proj.t + 36 / this.circuit.totalLength) % 1);
      const brakeLook3 = this.circuit.getIdealLineAt((proj.t + 68 / this.circuit.totalLength) % 1);
      const sCornerAhead = this.circuit.getSampleAt((proj.t + 42 / this.circuit.totalLength) % 1);
      const peakAheadCurv = Math.max(Math.abs(proj.sample.curvature), Math.abs(sCornerAhead.curvature));

      // Subtle human driver rhythm fluctuation (±3.5% brake/apex imperfection; never beats 1.00 Practice Ghost!)
      const humanWave = Math.sin(this.simTime * r.humanFreq + r.humanPhase);
      const humanApexDrift =
        r.tier === 'CHAMPION'
          ? humanWave * 0.35
          : r.tier === 'DEFENDER'
            ? humanWave * 0.55
            : humanWave * 0.78;
      const humanPaceJitter = 1 + humanWave * (r.tier === 'CHAMPION' ? 0.022 : 0.036);

      let targetLat =
        wantsPit && inPitWindow
          ? pitCenter
          : THREE.MathUtils.clamp(
              idealLook.lateral + r.preferredLine * 0.28 + humanApexDrift,
              -(halfTrack - 1.9),
              halfTrack - 1.9
            );

      // Tactical Slipstream Overtaking, Avoidance & Defensive Inside-Line Positioning
      let inSlipstreamAttack = false;
      if (!(wantsPit && inPitWindow)) {
        let dtPlayer = this.lastT - proj.t;
        if (dtPlayer < -0.5) dtPlayer += 1;
        if (dtPlayer > 0.5) dtPlayer -= 1;
        const distPlayer = dtPlayer * this.circuit.totalLength;

        // Overtake player when approaching from behind
        if (distPlayer > 2.5 && distPlayer < 32 && Math.abs(this.telemetry.lateralOffset - proj.lateral) < 3.4) {
          if (distPlayer > 14 && peakAheadCurv < 0.005) {
            // Pull into slipstream then swing out to pass
            inSlipstreamAttack = true;
          }
          if (distPlayer < 22) {
            const passDir = this.telemetry.lateralOffset > 0 ? -1 : 1;
            targetLat = THREE.MathUtils.clamp(this.telemetry.lateralOffset + passDir * 3.8, -(halfTrack - 1.8), halfTrack - 1.8);
          }
        } else if (
          distPlayer < -2.0 &&
          distPlayer > -18 &&
          (r.tier === 'DEFENDER' || r.tier === 'CHAMPION') &&
          Math.abs(sCornerAhead.curvature) > 0.0055
        ) {
          // Defend the inside apex when player is closing in before a corner!
          const insideDir = Math.sign(sCornerAhead.curvature);
          targetLat = THREE.MathUtils.clamp(targetLat + insideDir * 2.1, -(halfTrack - 1.8), halfTrack - 1.8);
        }

        // Smooth avoidance & slipstream passing around the other 20 AI cars
        let closestAhead = 24;
        for (const other of this.rivals) {
          if (other.id === r.id) continue;
          let dtOther = other.t - proj.t;
          if (dtOther < -0.5) dtOther += 1;
          if (dtOther > 0.5) dtOther -= 1;
          const distOther = dtOther * this.circuit.totalLength;
          if (distOther > 0.8 && distOther < closestAhead && Math.abs(other.lateral - proj.lateral) < 3.0) {
            closestAhead = distOther;
            if (distOther > 11 && peakAheadCurv < 0.005) inSlipstreamAttack = true;
            const passDir = other.lateral > 0 ? -1 : 1;
            targetLat = THREE.MathUtils.clamp(other.lateral + passDir * 3.5, -(halfTrack - 1.8), halfTrack - 1.8);
          }
        }
      }

      // Pure-Pursuit Steering Angle toward smooth ideal-line target
      const aimX = sLook.point.x + sLook.normal.x * targetLat;
      const aimZ = sLook.point.z + sLook.normal.z * targetLat;
      const desiredHeading = Math.atan2(aimX - r.position.x, aimZ - r.position.z);
      let headingErr = desiredHeading - r.heading;
      while (headingErr > Math.PI) headingErr -= Math.PI * 2;
      while (headingErr < -Math.PI) headingErr += Math.PI * 2;

      const speedFrac = THREE.MathUtils.clamp(absSpeed / 82, 0, 1);
      const maxWheelLock = THREE.MathUtils.lerp(0.58, 0.175, Math.pow(speedFrac, 0.78));

      // Detect stuck against wall -> trigger brief Reverse gear recovery (just like player!)
      if (absSpeed < 2.0 && r.totalTime > 3.0) {
        r.stuckTimer += dt;
        if (r.stuckTimer > 1.1) {
          r.reverseTimer = 0.75;
          r.stuckTimer = 0;
        }
      } else {
        r.stuckTimer = Math.max(0, r.stuckTimer - dt * 2);
      }

      let throttleCmd = 0;
      let brakeCmd = 0;
      let targetSteerNorm = THREE.MathUtils.clamp(headingErr * 2.15, -1, 1);

      if (r.reverseTimer > 0) {
        r.reverseTimer -= dt;
        brakeCmd = 0.85; // Reverse gear
        targetSteerNorm = -Math.sign(proj.lateral || 1) * 0.8;
        r.drsActive = false;
      } else {
        // Follow precomputed ideal speed profile scaled by human driver pace & actual wet/wear grip
        const wetPaceScale = isRain && r.compound !== 'INTER' ? 0.74 : isRain ? 0.90 : 1.0;
        const profileSpeed = Math.min(
          brakeLook1.targetSpeedMs,
          brakeLook2.targetSpeedMs * 1.04,
          brakeLook3.targetSpeedMs * 1.12
        );
        const attackBonus = inSlipstreamAttack ? 1.035 : 1.0;
        // Cap effective pace strictly below 0.96 so no human AI beats the 1.00 Practice Reference Ghost
        const effPace = Math.min(0.955, r.basePace * humanPaceJitter * attackBonus) * wetPaceScale;
        let targetSpeed = profileSpeed * effPace;
        if (wantsPit && inPitWindow) targetSpeed = Math.min(targetSpeed, 21.5);
        if (Math.abs(headingErr) > 0.42) targetSpeed = Math.min(targetSpeed, 24);

        const speedDiff = targetSpeed - r.speed;
        if (speedDiff > 1.2) {
          throttleCmd = THREE.MathUtils.clamp(speedDiff * 0.18, 0.25, 1.0);
        } else if (speedDiff < -1.8) {
          brakeCmd = THREE.MathUtils.clamp(-speedDiff * 0.11, 0.15, 0.96);
        } else {
          throttleCmd = 0.42;
        }

        // AI opens DRS on straights (especially during slipstream attack!) and closes on brake / corners
        r.drsActive =
          r.speed > 28 &&
          brakeCmd < 0.05 &&
          brakeLook2.brakeIntensity < 0.18 &&
          peakAheadCurv < 0.0052 &&
          !enteredPitLane;
      }

      // Smooth steering wheel response (same physical rate limits as player)
      r.steerNorm += (targetSteerNorm - r.steerNorm) * Math.min(1, 9.5 * dt);
      const shapedSteer = Math.sign(r.steerNorm) * Math.pow(Math.abs(r.steerNorm), 1.15);
      r.steerAngle = shapedSteer * maxWheelLock;

      // 4. Unified Aero, Engine, ERS & Braking Equations (identical to Player!)
      const drsDragFactor = r.drsActive ? 0.68 : 1.0;
      const drsDownforceFactor = r.drsActive ? 0.78 : 1.0;
      const vSq = r.speed * r.speed;
      const downforceN = 2.65 * aero.downforce * vSq * drsDownforceFactor;
      const normalLoadG = 1 + downforceN / (this.mass * this.gravity);
      const aeroDragAccel = aero.dragCoeff * drsDragFactor * vSq * Math.sign(r.speed);

      const maxSpeedMs = (82 + aero.topSpeedDelta + core.topSpeedBonus) * (r.drsActive ? 1.08 : 1.0);
      const maxReverseMs = -15.3;

      let ersBoost = 0;
      if (r.speed > 1 && throttleCmd > 0.5 && r.ersBattery > 18 && peakAheadCurv < 0.006) {
        ersBoost = 3.2 * throttleCmd;
        r.ersBattery = Math.max(0, r.ersBattery - 3.0 * throttleCmd * dt);
      }
      if (brakeCmd > 0.2 && r.speed > 16) {
        r.ersBattery = Math.min(100, r.ersBattery + 11.5 * brakeCmd * core.ersHarvestMult * dt);
      }

      let longAccel = 0;
      let reversing = false;
      if (r.speed <= 0.6 && brakeCmd > 0.05 && throttleCmd < 0.05) {
        reversing = true;
        longAccel = -13.5 * brakeCmd * (1 - Math.abs(r.speed) / Math.abs(maxReverseMs));
      } else {
        const lowGearFactor =
          r.speed < 50
            ? core.lowEndAccel
            : THREE.MathUtils.lerp(core.lowEndAccel, 1.0 + core.topSpeedBonus * 0.04, (r.speed - 50) / 40);
        const engineAccel =
          (24.0 * lowGearFactor + ersBoost) *
          (1 - Math.max(0, (r.speed - maxSpeedMs * 0.62) / (maxSpeedMs * 0.52)) * 0.68);
        const tractionLimit = 19.5 * normalLoadG * totalMu;
        const driveForce = Math.min(throttleCmd * engineAccel, tractionLimit);
        const brakeDecel = brakeCmd * (38.0 * normalLoadG * totalMu);
        const cornerScrub = Math.abs(r.angularVel) * absSpeed * 0.045;
        const rollingRes = r.speed > 0.05 ? (offTrack ? r.speed * 0.44 : 0.45 + r.speed * 0.025) : 0;
        longAccel = driveForce - brakeDecel - aeroDragAccel - rollingRes - cornerScrub;
      }

      const prevSpeed = r.speed;
      r.speed = THREE.MathUtils.clamp(r.speed + longAccel * dt, maxReverseMs, maxSpeedMs * 1.06);
      if (prevSpeed > 0.6 && r.speed < 0 && !reversing) r.speed = 0;
      if (enteredPitLane && r.speed > 22.2) {
        r.speed = Math.max(22.2, r.speed - 38 * dt);
      }

      // Brake disc thermal glow
      const speedRatio = Math.min(1.25, absSpeed / 90);
      const brakeCooling = (r.brakeTemp - 230) * (0.3 + speedRatio * 0.45);
      const brakeHeating = !reversing ? brakeCmd * absSpeed * 1.5 : 0;
      r.brakeTemp = THREE.MathUtils.clamp(r.brakeTemp + (brakeHeating - brakeCooling) * dt, 180, 920);

      // 5. Unified Ackermann Bicycle Model + Pacejka Lateral Grip Saturation
      const geometricYaw = (r.speed * Math.tan(r.steerAngle)) / this.wheelbase;
      const maxLatAccel = totalMu * this.gravity * normalLoadG * 2.18;
      const maxPhysicalYaw = absSpeed > 3.5 ? maxLatAccel / absSpeed : Math.abs(geometricYaw) + 1.5;

      const yawDemandRatio = maxPhysicalYaw > 0.001 ? geometricYaw / maxPhysicalYaw : 0;
      const absDemand = Math.abs(yawDemandRatio);
      const saturatedRatio =
        absDemand <= 0.88
          ? yawDemandRatio
          : Math.sign(yawDemandRatio) * (0.88 + 0.14 * Math.tanh((absDemand - 0.88) * 3.0));
      const targetYaw = maxPhysicalYaw * saturatedRatio;
      const understeerSlip = Math.max(0, absDemand - 0.96);

      const yawResponse = 12.5 * susp.turnInSnap;
      r.angularVel += (targetYaw - r.angularVel) * Math.min(1, yawResponse * dt);
      r.heading += r.angularVel * dt;

      const lateralG = Math.abs(r.angularVel * r.speed) / this.gravity;
      const targetLatVel =
        understeerSlip > 0 ? -Math.sign(r.angularVel) * Math.min(3.2, understeerSlip * 1.65) : 0;
      r.lateralVel += (targetLatVel - r.lateralVel) * Math.min(1, 8.5 * dt);

      // Visible suspension body roll & pitch
      const targetRoll = THREE.MathUtils.clamp(-r.angularVel * (r.speed / 55) * 0.085 * susp.bodyRollMult, -0.26, 0.26);
      const targetPitch = THREE.MathUtils.clamp((-longAccel * 0.0016) * (0.7 + susp.bodyRollMult * 0.35), -0.07, 0.07);
      r.bodyRoll += (targetRoll - r.bodyRoll) * Math.min(1, 10 * dt);
      r.bodyPitch += (targetPitch - r.bodyPitch) * Math.min(1, 10 * dt);

      // 6. Integrate World Position + Elastic Wall Deflection (identical to Player!)
      const fwdX = Math.sin(r.heading);
      const fwdZ = Math.cos(r.heading);
      const rightX = Math.cos(r.heading);
      const rightZ = -Math.sin(r.heading);
      const vx = fwdX * r.speed + rightX * r.lateralVel;
      const vz = fwdZ * r.speed + rightZ * r.lateralVel;

      r.position.x += vx * dt;
      r.position.z += vz * dt;

      const newProj = this.circuit.projectPosition(r.position, proj.t);
      const maxLat = inPitWindow ? pitCenter + 3.2 : halfTrack + 2.3;
      const minLat = -(halfTrack + 2.3);
      if (newProj.lateral > maxLat || newProj.lateral < minLat) {
        const hitRightWall = newProj.lateral > maxLat;
        const clampedLat = hitRightWall ? maxLat - 0.18 : minLat + 0.18;
        r.position.copy(newProj.sample.point).addScaledVector(newProj.sample.normal, clampedLat);

        const tx = newProj.sample.tangent.x;
        const tz = newProj.sample.tangent.z;
        const nx = newProj.sample.normal.x;
        const nz = newProj.sample.normal.z;
        const vTan = vx * tx + vz * tz;
        const vNorm = vx * nx + vz * nz;
        const bouncedNorm = (hitRightWall ? -Math.abs(vNorm) : Math.abs(vNorm)) * 0.28;
        const slidTan = vTan * 0.80;
        const newVx = tx * slidTan + nx * bouncedNorm;
        const newVz = tz * slidTan + nz * bouncedNorm;

        const trackHeading = Math.atan2(tx, tz);
        let angleDiff = trackHeading - r.heading;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        r.heading += angleDiff * 0.30;
        r.speed = Math.sign(r.speed || 1) * Math.hypot(newVx, newVz) * (vTan < -0.5 ? -1 : 1);
        r.lateralVel = 0;
        r.angularVel *= 0.3;
      }
      r.position.y = newProj.sample.elevation + 0.35 + susp.rideHeightOffset;

      // 7. Tyre Temp & Wear (identical rates to Player!)
      const ambient = isRain ? 22 : 34;
      const slipHeat = understeerSlip * 12 + lateralG * 4.5 * aero.tyreHeatMult;
      const rainDryPenalty = !isRain && r.compound === 'INTER' ? 9.5 : 0;
      const heatIn = (slipHeat + rainDryPenalty + speedRatio * 2.8) * tyreSpec.heatRate;
      const coolOut = (r.tyreTemp - ambient) * (isRain ? 0.24 : 0.14) * (0.6 + speedRatio * 0.7);
      r.tyreTemp = THREE.MathUtils.clamp(r.tyreTemp + (heatIn - coolOut) * dt, ambient, 145);

      const overHeatMult = r.tyreTemp > tyreSpec.optTempMax ? 1.85 : 1.0;
      const wearDelta = (0.15 + lateralG * 0.13) * tyreSpec.wearRate * susp.tyreWearMult * overHeatMult * (speedRatio > 0.1 ? 1 : 0);
      r.tyreWear = Math.max(0, r.tyreWear - wearDelta * dt);
    }

    // 8. Two-Way AI <-> AI Car-to-Car Collisions
    for (let i = 0; i < this.rivals.length; i++) {
      for (let j = i + 1; j < this.rivals.length; j++) {
        const a = this.rivals[i];
        const b = this.rivals[j];
        const dx = a.position.x - b.position.x;
        const dz = a.position.z - b.position.z;
        const dist = Math.hypot(dx, dz);
        const minSep = 2.65;
        if (dist > 0.001 && dist < minSep) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minSep - dist) * 0.5;
          a.position.x += nx * overlap;
          a.position.z += nz * overlap;
          b.position.x -= nx * overlap;
          b.position.z -= nz * overlap;
          a.speed *= 0.96;
          b.speed *= 0.96;
        }
      }
    }
  }

  private computeAeroInteractions(playerT: number, playerLat: number, curv: number): {
    gapAhead: number | null;
    slipstream: number;
    dirtyAir: number;
  } {
    let closestAheadDist = Infinity;
    let slipstream = 0;
    let dirtyAir = 0;

    for (const r of this.rivals) {
      let dt = r.t - playerT;
      if (dt < -0.5) dt += 1;
      if (dt > 0.5) dt -= 1;
      if (dt > 0 && dt < 0.15) {
        const distMeters = dt * this.circuit.totalLength;
        if (distMeters < closestAheadDist) closestAheadDist = distMeters;
        const latDiff = Math.abs(r.lateral - playerLat);
        if (distMeters > 4 && distMeters < 38 && latDiff < 3.4) {
          const proximity = 1 - distMeters / 38;
          if (Math.abs(curv) < 0.0065) slipstream = Math.max(slipstream, proximity);
          else dirtyAir = Math.max(dirtyAir, proximity);
        }
      }
    }

    const gapAhead = closestAheadDist < Infinity ? closestAheadDist / Math.max(25, Math.abs(this.speed)) : null;
    return { gapAhead, slipstream, dirtyAir };
  }

  private computeStandings(): void {
    const playerScore =
      this.telemetry.lap -
      1 +
      (this.telemetry.trackProgress > 0.85 && this.telemetry.lap === 1 && this.playerTotalTime < 8
        ? this.telemetry.trackProgress - 1
        : this.telemetry.trackProgress);
    const list = [
      {
        name: 'Aether-Wing IV (YOU)',
        code: 'YOU',
        color: '#38bdf8',
        isPlayer: true,
        score: this.telemetry.raceFinished ? 100 - this.playerTotalTime * 0.001 : playerScore,
        totalTime: this.playerTotalTime,
      },
      ...this.rivals.map((r) => ({
        name: r.name,
        code: r.code,
        color: r.color,
        isPlayer: false,
        score: r.finished
          ? 100 - r.totalTime * 0.001
          : r.lap - 1 + (r.t > 0.85 && r.lap === 1 && r.totalTime < 8 ? r.t - 1 : r.t),
        totalTime: r.totalTime,
      })),
    ];
    list.sort((a, b) => b.score - a.score);
    this.telemetry.position = list.findIndex((x) => x.isPlayer) + 1;
    this.telemetry.finishOrder = list.map(({ name, code, color, isPlayer, totalTime }) => ({
      name,
      code,
      color,
      isPlayer,
      totalTime,
    }));
  }
}
