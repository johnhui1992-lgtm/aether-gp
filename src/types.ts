export type AeroWingId = 'low-drag' | 'balanced' | 'high-df';
export type EtherCoreId = 'sprint' | 'hybrid' | 'overdrive';
export type SuspensionId = 'soft' | 'track' | 'stiff';
export type TyreCompound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTER';
export type ErsMode = 'HARVEST' | 'MEDIUM' | 'OVERTAKE';
export type WeatherState = 'DRY' | 'RAIN';
export type WeatherMode = 'DRY' | 'RAIN' | 'DYNAMIC';
export type SessionMode = 'RACE' | 'PRACTICE';
export type GhostSource = 'REFERENCE' | 'PB';

export interface AeroWingPart {
  id: AeroWingId;
  name: string;
  tag: string;
  feel: string;
  pros: string;
  cons: string;
  downforce: number;      // cornering aero grip multiplier
  dragCoeff: number;      // straight-line aero drag
  topSpeedDelta: number;  // m/s shift
  tyreHeatMult: number;
  wingAngleVisual: number; // radians for 3D rear wing pitch
  wingScaleX: number;      // visual width scale
}

export interface EtherCorePart {
  id: EtherCoreId;
  name: string;
  tag: string;
  feel: string;
  pros: string;
  cons: string;
  lowEndAccel: number;    // 1-4 gear punch
  topSpeedBonus: number;  // m/s top-end bonus
  ersHarvestMult: number;
  coreColorHex: number;
  emissiveHex: number;
}

export interface SuspensionPart {
  id: SuspensionId;
  name: string;
  tag: string;
  feel: string;
  pros: string;
  cons: string;
  turnInSnap: number;     // steering agility
  dryGripMult: number;
  rainGripMult: number;
  kerbShakeMult: number;  // camera bump intensity on kerbs
  bodyRollMult: number;   // visible corner lean
  rideHeightOffset: number;
  tyreWearMult: number;
}

export interface TyreSpec {
  id: TyreCompound;
  label: string;
  zhName: string;
  color: string;
  hex: number;
  baseGripDry: number;
  baseGripWet: number;
  wearRate: number;
  optTempMin: number;
  optTempMax: number;
  heatRate: number;
  feel: string;
  pros: string;
  cons: string;
}

export const AERO_PARTS: Record<AeroWingId, AeroWingPart> = {
  'low-drag': {
    id: 'low-drag',
    name: '疾風低阻翼',
    tag: '極速型',
    feel: '大直路極速爆升 +28 km/h，但高速彎車頭明顯較浮，需要提早收油入彎。',
    pros: '長直路尾速稱王、DRS 加速更猛',
    cons: '高速彎抓地較低、容易向外推頭',
    downforce: 0.62,
    dragCoeff: 0.00112,
    topSpeedDelta: 4.5,
    tyreHeatMult: 0.85,
    wingAngleVisual: 0.08,
    wingScaleX: 0.88,
  },
  balanced: {
    id: 'balanced',
    name: '蒼空均衡翼',
    tag: '均衡型',
    feel: '直路與彎道節奏平均，煞車點好預測，最容易練穩標準走線。',
    pros: '過彎與極速平衡、無明顯短板',
    cons: '極速與極限彎速皆略遜專精套件',
    downforce: 1.0,
    dragCoeff: 0.00155,
    topSpeedDelta: 0.0,
    tyreHeatMult: 1.0,
    wingAngleVisual: 0.28,
    wingScaleX: 1.0,
  },
  'high-df': {
    id: 'high-df',
    name: '蒼穹高壓雙翼',
    tag: '彎道型',
    feel: '高速懸崖彎車頭死死咬住地面，煞車點可大幅推遲；長直路尾速明顯偏慢。',
    pros: '彎速極高、過彎極穩定唔易失控',
    cons: '直路極速少 ~16 km/h、輪胎升溫較快',
    downforce: 1.46,
    dragCoeff: 0.00215,
    topSpeedDelta: -4.2,
    tyreHeatMult: 1.24,
    wingAngleVisual: 0.50,
    wingScaleX: 1.14,
  },
};

export const ETHER_PARTS: Record<EtherCoreId, EtherCorePart> = {
  sprint: {
    id: 'sprint',
    name: '爆發加速核',
    tag: '出彎猛',
    feel: '1–4 檔出彎推背感極強，低速彎一踩油即刻彈出，但長直路尾段會較早到頂。',
    pros: '出彎加速極猛、短直路超車犀利',
    cons: '長直路尾速上限較低',
    lowEndAccel: 1.24,
    topSpeedBonus: -3.2,
    ersHarvestMult: 1.0,
    coreColorHex: 0xfde047,
    emissiveHex: 0xf59e0b,
  },
  hybrid: {
    id: 'hybrid',
    name: '均衡混能核',
    tag: '穩定回充',
    feel: '全程輸出線性順滑，重煞時以太電能回充最快，最易掌控 ERS 節奏。',
    pros: '重煞回電 +30%、加速曲線順暢',
    cons: '爆發力略遜專精加速核',
    lowEndAccel: 1.0,
    topSpeedBonus: 0.0,
    ersHarvestMult: 1.32,
    coreColorHex: 0x7dd3fc,
    emissiveHex: 0x0ea5e9,
  },
  overdrive: {
    id: 'overdrive',
    name: '蒼穹極速核',
    tag: '後段狂飆',
    feel: '低速起步較溫和，但 5–8 檔高速段源源不絕，大直路後段越跑越快。',
    pros: '最高尾速 +15 km/h、高速直路無敵',
    cons: '慢彎出彎起步略感重腳',
    lowEndAccel: 0.86,
    topSpeedBonus: 4.4,
    ersHarvestMult: 0.92,
    coreColorHex: 0xc4b5fd,
    emissiveHex: 0x7c3aed,
  },
};

export const SUSPENSION_PARTS: Record<SuspensionId, SuspensionPart> = {
  soft: {
    id: 'soft',
    name: '柔韌濕地懸掛',
    tag: '順滑／雨戰',
    feel: '壓過紅白路肩順滑唔彈跳、落雨抓地極穩；乾地急轉向會見到車身柔和側傾。',
    pros: '雨戰抓地 +16%、保胎耐用、壓路肩唔震',
    cons: '乾地急切彎反應稍微柔和',
    turnInSnap: 0.86,
    dryGripMult: 0.96,
    rainGripMult: 1.16,
    kerbShakeMult: 0.25,
    bodyRollMult: 1.55,
    rideHeightOffset: 0.12,
    tyreWearMult: 0.82,
  },
  track: {
    id: 'track',
    name: '標準競技懸掛',
    tag: '全能平衡',
    feel: '車身反應自然、側傾克制，晴天與雨天都有可靠回饋。',
    pros: '乾濕兼顧、路感清晰易上手',
    cons: '乾地極限略遜剛性懸掛',
    turnInSnap: 1.0,
    dryGripMult: 1.0,
    rainGripMult: 1.0,
    kerbShakeMult: 0.65,
    bodyRollMult: 0.95,
    rideHeightOffset: 0.0,
    tyreWearMult: 1.0,
  },
  stiff: {
    id: 'stiff',
    name: '剛性貼地懸掛',
    tag: '極致乾地',
    feel: '乾地轉向「指邊打邊」零側傾，貼地感極強；但壓路肩會明顯震動，落雨極易滑。',
    pros: '乾地入彎極敏銳 (+18%)、彎中極限高',
    cons: '壓路肩震動強、落雨抓地明顯下降',
    turnInSnap: 1.22,
    dryGripMult: 1.09,
    rainGripMult: 0.84,
    kerbShakeMult: 1.45,
    bodyRollMult: 0.35,
    rideHeightOffset: -0.07,
    tyreWearMult: 1.15,
  },
};

export const TYRE_SPECS: Record<TyreCompound, TyreSpec> = {
  SOFT: {
    id: 'SOFT',
    label: 'SOFT',
    zhName: '軟胎（紅）',
    color: '#ef4444',
    hex: 0xef4444,
    baseGripDry: 1.18,
    baseGripWet: 0.54,
    wearRate: 1.9,
    optTempMin: 86,
    optTempMax: 106,
    heatRate: 1.28,
    feel: '頭兩圈咬地力驚人、煞車距離最短，但第 3 圈開始會明顯過熱變滑。',
    pros: '乾地單圈極限最高 (+18%)',
    cons: '磨損快、連續推車易過熱',
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'MED',
    zhName: '中性胎（黃）',
    color: '#eab308',
    hex: 0xeab308,
    baseGripDry: 1.05,
    baseGripWet: 0.58,
    wearRate: 1.0,
    optTempMin: 82,
    optTempMax: 104,
    heatRate: 1.0,
    feel: '抓地與壽命最均衡，正賽全程手感穩定唔會突然跌崖。',
    pros: '速度與耐久平衡、溫度視窗寬',
    cons: '極限爆發略遜軟胎',
  },
  HARD: {
    id: 'HARD',
    label: 'HARD',
    zhName: '硬胎（白）',
    color: '#e2e8f0',
    hex: 0xe2e8f0,
    baseGripDry: 0.95,
    baseGripWet: 0.60,
    wearRate: 0.55,
    optTempMin: 80,
    optTempMax: 108,
    heatRate: 0.76,
    feel: '頭幾個彎胎溫較涼略偏滑，暖胎後全程穩定耐用、極難過熱。',
    pros: '極低磨損、耐熱唔易衰退',
    cons: '初期升溫慢、單圈極限較低',
  },
  INTER: {
    id: 'INTER',
    label: 'INTER',
    zhName: '半雨胎（綠）',
    color: '#22c55e',
    hex: 0x22c55e,
    baseGripDry: 0.82,
    baseGripWet: 1.08,
    wearRate: 1.15,
    optTempMin: 68,
    optTempMax: 92,
    heatRate: 1.12,
    feel: '雨戰踩落依然穩如乾地；但如果喺大晴天跑會迅速過熱兼抓地大減。',
    pros: '濕地抓地碾壓光頭胎 (+90%)',
    cons: '乾地會迅速過熱、彎速偏慢',
  },
};

export interface CarSetup {
  aeroWing: AeroWingId;
  etherCore: EtherCoreId;
  suspension: SuspensionId;
  compound: TyreCompound;
}

export const DEFAULT_SETUP: CarSetup = {
  aeroWing: 'balanced',
  etherCore: 'hybrid',
  suspension: 'track',
  compound: 'MEDIUM',
};

export interface WheelTelemetry {
  surfaceTemp: number;
  coreTemp: number;
  wear: number;
  slip: number;
}

export interface CarTelemetry {
  speedKmh: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
  steer: number;
  ersBattery: number;
  ersMode: ErsMode;
  drsAvailable: boolean;
  drsActive: boolean;
  inDrsZone: boolean;
  slipstream: number;
  dirtyAir: number;
  brakeTemp: number;
  compound: TyreCompound;
  wheels: [WheelTelemetry, WheelTelemetry, WheelTelemetry, WheelTelemetry];
  lap: number;
  totalLaps: number;
  lapTime: number;
  bestLap: number | null;
  lastLap: number | null;
  position: number;
  totalCars: number;
  gapAhead: number | null;
  trackProgress: number;
  lateralOffset: number;
  offTrack: boolean;
  onKerb: boolean;
  inPitLane: boolean;
  pitPhase: 'NONE' | 'ENTRY' | 'BOX' | 'EXIT';
  pitTimer: number;
  pitCallActive: boolean;
  nextPitCompound: TyreCompound;
  apexFlash: number;
  trackTemp: number;
  weather: WeatherState;
  bodyRoll: number;     // radians for visible suspension lean
  bodyPitch: number;    // radians for accel squat / brake dive
  cameraShake: number;  // 0..1 tactile kerb/slip rumble
  slipAudio: number;    // 0..1 tyre screech cue
  cruiseActive: boolean;
  cruiseTargetKmh: number;
  wheelNorm: number;    // -1..1 normalized steering wheel position
  rollRisk: number;     // 0..1+ proximity to rollover tipping threshold
  isRolledOver: boolean;
  crashRecoverTimer: number;
  carContactFlash: number;
  longAccel: number;        // m/s^2 for elastic camera accel/brake shift
  understeerSlip: number;   // 0..1+ front tyre scrub / push
  wheelspin: boolean;       // rear traction breakaway
  brakeLockup: boolean;     // front lockup under heavy brake+turn
  impactTrauma: number;     // one-shot trauma impulse consumed by CameraRig
  startLights: number;      // 1..5 red lights on grid, 0 = lights out (racing!)
  startGoFlash: number;     // brief LIGHTS OUT flash timer
  weatherMode: WeatherMode;
  rainCountdown: number | null; // seconds until rain hits in DYNAMIC mode
  sessionMode: SessionMode;
  gridPosition: number;         // 1..22 starting grid slot
  raceFinished: boolean;
  finishOrder: { name: string; code: string; color: string; isPlayer: boolean; totalTime: number }[];
}

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  drsToggle: boolean;
  precisionPedal: boolean; // Hold Shift for 55% fine throttle/brake modulation
  analogThrottle: number;  // 0..1 from Gamepad RT (0 if unused)
  analogBrake: number;     // 0..1 from Gamepad LT (0 if unused)
  analogSteer: number;     // -1..1 from Gamepad Left Stick (0 if unused)
  steerSensitivity: number; // 0.8..1.25 user steering sensitivity multiplier
  pedalRampRate: number;    // keyboard pedal ramp speed (1.35 smooth vs 2.45 fast)
  smartSteer: boolean;      // Smart Corner Soft-Lock: auto-caps held A/D to corner curvature & grip limit
}
